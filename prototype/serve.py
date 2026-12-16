#!/usr/bin/env python3
"""Throwaway local server for the cy-ecommerce-web UI prototype."""
import http.server
import os
import urllib.parse

PROTO_DIR = "/Users/jeterchan/Desktop/cy-ecommerce-web/prototype"
EDM_DIR = "/Users/jeterchan/Desktop/駿英EDM"
PORT = 8765


class PrototypeHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        parsed = urllib.parse.urlparse(path).path
        decoded = urllib.parse.unquote(parsed)
        if decoded.startswith("/edm/"):
            rel = decoded[len("/edm/"):].lstrip("/")
            return os.path.join(EDM_DIR, rel)
        rel = decoded.lstrip("/") or "catalog-prototype.html"
        return os.path.join(PROTO_DIR, rel)

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    os.chdir(PROTO_DIR)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), PrototypeHandler)
    print(f"Prototype running at http://localhost:{PORT}/catalog-prototype.html?variant=A")
    server.serve_forever()
