#!/opt/homebrew/bin/python3
from __future__ import annotations

import functools
import http.server
import os
from pathlib import Path


ROOT = Path("/Users/fuborui1/Desktop/ai-news-morning")
PORT = 6001


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main() -> None:
    handler = functools.partial(NoCacheHandler, directory=os.fspath(ROOT))
    with http.server.ThreadingHTTPServer(("0.0.0.0", PORT), handler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
