from http.server import BaseHTTPRequestHandler, HTTPServer
import time
class H(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200); self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Access-Control-Allow-Headers','*'); self.end_headers()
    def do_POST(self):
        n=int(self.headers['Content-Length']); d=self.rfile.read(n)
        open(f'/app/memory/tmp/{self.path.strip("/") or "f"}.pdf','wb').write(d)
        self.send_response(200); self.send_header('Access-Control-Allow-Origin','*'); self.end_headers()
HTTPServer(('0.0.0.0',8999),H).serve_forever()
