"""Flowingo MCP over Streamable HTTP (stateless, JSON responses) for Claude custom connectors. Vercel Python function.
Auth: header `Authorization: Bearer <MCP_TOKEN>` (or `?key=<MCP_TOKEN>` if a client can't send headers).
No MCP_TOKEN set = every request refused. Same tools and prompts as mcp_server.py; nothing posts to Instagram.
"""
import hmac, json, os, sys, urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import mcp_server  # noqa: E402


def authorized(headers, path):
    want = os.environ.get('MCP_TOKEN', '').strip()
    if not want:
        return False
    got = (headers.get('Authorization') or '').removeprefix('Bearer ').strip()
    got = got or urllib.parse.parse_qs(urllib.parse.urlsplit(path).query).get('key', [''])[0]
    return hmac.compare_digest(got.encode(), want.encode())


def respond(body):
    """Parsed JSON-RPC body (one message or a batch) -> (status, reply or None)."""
    if isinstance(body, list):
        out = [r for r in map(mcp_server.rpc, body) if r is not None]
        return (200, out) if out else (202, None)
    r = mcp_server.rpc(body)
    return (200, r) if r is not None else (202, None)


class handler(BaseHTTPRequestHandler):
    def send(self, status, obj=None):
        data = b'' if obj is None else json.dumps(obj, ensure_ascii=False, default=str).encode()
        self.send_response(status)
        if obj is not None:
            self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if not authorized(self.headers, self.path):
            return self.send(401, {'error': 'unauthorized'})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'null')
        except json.JSONDecodeError:
            return self.send(400, {'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Parse error'}})
        if not isinstance(body, (dict, list)):
            return self.send(400, {'jsonrpc': '2.0', 'id': None, 'error': {'code': -32600, 'message': 'Invalid request'}})
        self.send(*respond(body))

    def do_GET(self):  # no server-initiated stream in stateless mode
        self.send(405, {'error': 'use POST'})

    def do_DELETE(self):
        self.send(405, {'error': 'stateless server, no session'})


if __name__ == '__main__':  # self-check, no network
    os.environ['MCP_TOKEN'] = 't0k'
    assert authorized({'Authorization': 'Bearer t0k'}, '/mcp') and authorized({}, '/mcp?key=t0k')
    assert not authorized({'Authorization': 'Bearer nope'}, '/mcp') and not authorized({}, '/mcp')
    os.environ['MCP_TOKEN'] = ''
    assert not authorized({'Authorization': 'Bearer '}, '/mcp')  # unset token refuses all
    s, r = respond({'jsonrpc': '2.0', 'id': 1, 'method': 'tools/list'})
    assert s == 200 and len(r['result']['tools']) == len(mcp_server.TOOLS)
    assert respond({'jsonrpc': '2.0', 'method': 'notifications/initialized'}) == (202, None)
    s, r = respond([{'jsonrpc': '2.0', 'id': 2, 'method': 'ping'}, {'jsonrpc': '2.0', 'method': 'notifications/x'}])
    assert s == 200 and r == [{'jsonrpc': '2.0', 'id': 2, 'result': {}}]
    print('api/mcp self-check OK')
