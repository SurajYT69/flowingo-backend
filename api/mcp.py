"""Flowingo MCP over Streamable HTTP (stateless, JSON responses) for Claude custom connectors. Vercel Python function.
Auth: header `Authorization: Bearer <MCP_TOKEN>` (or `?key=<MCP_TOKEN>` if a client can't send headers).
No MCP_TOKEN set = every request refused. Same tools and prompts as mcp_server.py; nothing posts to Instagram.
"""
import hmac, json, os, sys, urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import mcp_server  # noqa: E402


def _raw_token(headers, path):
    got = (headers.get('Authorization') or '').removeprefix('Bearer ').strip()
    return got or urllib.parse.parse_qs(urllib.parse.urlsplit(path).query).get('key', [''])[0]


def auth_context(headers, path):
    """Return auth_ctx dict (OAuth 2.1 token OR legacy static MCP_TOKEN), or None."""
    got = _raw_token(headers, path)
    if not got:
        return None
    if got.startswith('fg_mcp_'):
        try:
            from modules import mcp_oauth
            return mcp_oauth.verify_access_token(got)
        except Exception:
            return None
    want = os.environ.get('MCP_TOKEN', '').strip()
    if want and hmac.compare_digest(got.encode(), want.encode()):
        return {'ws': int(os.environ.get('MCP_WORKSPACE') or 1), 'uid': 'mcp', 'role': 'owner', 'scope': 'read write', 'auth': 'static'}
    return None


def authorized(headers, path):
    return auth_context(headers, path) is not None


def respond(body, auth_ctx=None):
    """Parsed JSON-RPC body (one message or a batch) -> (status, reply or None)."""
    if isinstance(body, list):
        out = [r for r in (mcp_server.rpc(m, auth_ctx=auth_ctx) for m in body) if r is not None]
        return (200, out) if out else (202, None)
    r = mcp_server.rpc(body, auth_ctx=auth_ctx)
    return (200, r) if r is not None else (202, None)


class handler(BaseHTTPRequestHandler):
    def send(self, status, obj=None, extra_headers=None):
        data = b'' if obj is None else json.dumps(obj, ensure_ascii=False, default=str).encode()
        self.send_response(status)
        if obj is not None:
            self.send_header('Content-Type', 'application/json')
        for k, v in (extra_headers or {}).items():
            self.send_header(k, v)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _resource_meta_header(self):
        host = self.headers.get('Host') or 'flowingo-ten.vercel.app'
        proto = self.headers.get('X-Forwarded-Proto') or ('http' if 'localhost' in host or '127.0.0.1' in host else 'https')
        base = os.environ.get('PUBLIC_URL', '').rstrip('/') or f'{proto}://{host}'
        return {'WWW-Authenticate': f'Bearer resource_metadata="{base}/.well-known/oauth-protected-resource"'}

    def do_POST(self):
        ctx = auth_context(self.headers, self.path)
        if not ctx:
            return self.send(401, {'error': 'unauthorized'}, extra_headers=self._resource_meta_header())
        try:
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'null')
        except json.JSONDecodeError:
            return self.send(400, {'jsonrpc': '2.0', 'id': None, 'error': {'code': -32700, 'message': 'Parse error'}})
        if not isinstance(body, (dict, list)):
            return self.send(400, {'jsonrpc': '2.0', 'id': None, 'error': {'code': -32600, 'message': 'Invalid request'}})
        self.send(*respond(body, auth_ctx=ctx))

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
    assert all('annotations' in t and 'readOnlyHint' in t['annotations'] for t in r['result']['tools'])
    assert mcp_server.can_call('metrics_overview', 'viewer', 'read')[0]
    assert not mcp_server.can_call('automation_rule_create', 'viewer', 'read')[0]
    assert not mcp_server.can_call('automation_rule_create', 'member', 'read')[0]
    assert mcp_server.can_call('automation_rule_create', 'member', 'read write')[0]
    assert not mcp_server.can_call('automation_rule_delete', 'member', 'read write')[0]
    assert mcp_server.can_call('automation_rule_delete', 'admin', 'read write')[0]
    assert respond({'jsonrpc': '2.0', 'method': 'notifications/initialized'}) == (202, None)
    s, r = respond([{'jsonrpc': '2.0', 'id': 2, 'method': 'ping'}, {'jsonrpc': '2.0', 'method': 'notifications/x'}])
    assert s == 200 and r == [{'jsonrpc': '2.0', 'id': 2, 'result': {}}]
    print('api/mcp self-check OK')
