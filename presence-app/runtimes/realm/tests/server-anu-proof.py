"""Run the real ANU Flask owner routes against an in-memory test DB and the realm service."""
import json
import subprocess
import sys
import threading
from pathlib import Path

from werkzeug.serving import make_server

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[3] / "flora-fauna/backend"
sys.path.insert(0, str(BACKEND / "tests"))
sys.path.insert(0, str(BACKEND))

from test_presence_g2_draft_links import _app, _headers, _seed_users


def main():
    app = _app()
    _seed_users(app)
    headers = [_headers(app, "g2-owner-a"), _headers(app, "g2-owner-b")]
    created = app.test_client().post(
        "/api/presence/owner/beta/start",
        json={"display_name": "Realm proof", "desired_slug": "realm-proof"},
        headers=headers[0],
    )
    assert created.status_code == 201, created.status_code
    node_id = created.get_json()["data"]["id"]
    anu = make_server("127.0.0.1", 0, app)
    thread = threading.Thread(target=anu.serve_forever, daemon=True)
    thread.start()
    try:
        data = {"origin": f"http://127.0.0.1:{anu.server_port}", "nodeId": node_id,
                "headers": [item["Authorization"] for item in headers]}
        # Synthetic JWTs travel via stdin, never through a command argument or output log.
        subprocess.run(["node", str(HERE / "server-anu-client.mjs")], input=json.dumps(data),
                       text=True, timeout=45, check=True)
    finally:
        anu.shutdown()
        anu.server_close()
        thread.join(5)


if __name__ == "__main__":
    main()
