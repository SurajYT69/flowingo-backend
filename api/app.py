"""Flowingo dashboard on Vercel: server.py's Flask app (/api, /img, /webhooks). Login = Supabase Auth, invite-only."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

app = server.app  # Vercel serves this WSGI app
