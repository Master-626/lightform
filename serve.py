#!/usr/bin/env python3
"""Serve this exhibition locally, including shaders and binary fields."""
import sys
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

class Static(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      '.mjs': 'text/javascript', '.glsl': 'text/plain',
                      '.frag': 'text/plain', '.gz': 'application/octet-stream'}

    def handle(self):
        try:
            super().handle()
        except (ConnectionResetError, BrokenPipeError):
            pass  # Normal when leaving a preview before its movie finishes.

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = partial(Static, directory=Path(__file__).resolve().parent)
    with ThreadingHTTPServer(('127.0.0.1', port), handler) as server:
        print(f'Lightform on http://127.0.0.1:{port}/', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
