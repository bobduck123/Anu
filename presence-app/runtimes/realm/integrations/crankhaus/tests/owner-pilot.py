"""Disposable proof that the owner's existing Presence records drive the Crankhaus place.

Runs the real Flask routes on a temporary database, on loopback only, with mail off. Nothing is kept.
  python tests/owner-pilot.py           checks the API path and exits
  python tests/owner-pilot.py --serve   then serves http://127.0.0.1:5000 so the page shows live records
"""
import json, os, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[5] / "flora-fauna/backend"
sys.path[:0] = [str(BACKEND / "tests"), str(BACKEND)]
os.environ["CORS_ORIGINS"] = "http://localhost:3017,http://127.0.0.1:3017"
from test_presence_setup_request_lifecycle import _build_app
from test_presence_g2_draft_links import _seed_users, _headers
from werkzeug.serving import make_server

PUBLIC, OWNER = "/api/presence/public/crankhaus", "/api/presence/owner"


def offline(event, args):
    if event == "socket.connect" and args[1][0] not in {"127.0.0.1", "::1"}:
        raise RuntimeError("Offline pilot")


def main():
    sys.addaudithook(offline)
    app = _build_app()
    app.config.update(MAIL_SUPPRESS_SEND=True, MAIL_USERNAME=None, MAIL_PASSWORD=None, CORS_ORIGINS=os.environ["CORS_ORIGINS"].split(","))
    _seed_users(app)
    client = app.test_client()
    owner, stranger = _headers(app, "g2-owner-a"), _headers(app, "g2-owner-b")

    def call(method, path, body=None, headers=owner, want=(200, 201)):
        reply = client.open(path, method=method, headers=headers, json=body)
        assert reply.status_code in want, (method, path, reply.status_code, reply.get_data(as_text=True)[:300])
        return (reply.json or {}).get("data")

    node = call("POST", OWNER + "/beta/start", {"display_name": "Crankhaus rehearsal", "presence_type": "venue_collective", "desired_slug": "crankhaus", "primary_cta": "viewing"})["id"]
    root = f"{OWNER}/nodes/{node}"
    collection = {name: call("POST", root + "/collections", {"title": name})["id"] for name in ("Bicycles", "Restorations", "Rides and events")}
    bicycle = call("POST", root + "/works", {"collection_id": collection["Bicycles"], "title": "Rehearsal bicycle", "dimensions": "Frame: Test record; Size: Test record", "description": "A temporary record from the rehearsal database.", "availability_status": "available"})["id"]
    call("POST", root + "/works", {"collection_id": collection["Bicycles"], "title": "Hidden draft bicycle", "is_visible": False})
    call("POST", root + "/works", {"collection_id": collection["Restorations"], "title": "Rehearsal restoration", "description": "A temporary project record."})
    call("POST", root + "/works", {"collection_id": collection["Rides and events"], "title": "Rehearsal ride", "year": "Test date"})
    call("POST", root + "/services", {"title": "Rehearsal service", "description": "A temporary service record."})
    call("GET", PUBLIC, headers={}, want=(404,))  # nothing is public before the owner publishes
    call("POST", root + "/publish")

    shown = call("GET", PUBLIC, headers={})
    assert "Hidden draft bicycle" not in json.dumps(shown)
    assert {w["title"] for w in shown["works"]} == {"Rehearsal bicycle", "Rehearsal restoration", "Rehearsal ride"}
    assert [s["title"] for s in shown["services"]] == ["Rehearsal service"]

    # The owner changes availability in the studio. The next visit shows it. Another owner cannot.
    call("PATCH", f"{OWNER}/works/{bicycle}", {"availability_status": "sold"}, headers=stranger, want=(403,))
    call("PATCH", f"{OWNER}/works/{bicycle}", {"availability_status": "reserved"})
    assert next(w for w in call("GET", PUBLIC, headers={})["works"] if w["id"] == bicycle)["availability_status"] == "reserved"

    enquiry = {"name": "Test Rider", "email": "rider@example.com", "preferred_contact_method": "email", "message": "Rehearsal enquiry", "consent": True, "enquiry_type": "custom_build",
               "source_type": "crankhaus_place", "form_started_at": 1, "metadata": {"schema": "crankhaus.enquiry/1", "provisional_build": {"verified": False, "parts": {"frame": "commuter"}}}}
    sent = call("POST", PUBLIC + "/enquiries", enquiry, headers={})
    assert sent["delivery_status"] != "sent", "mail must stay off"
    call("GET", root + "/enquiries", headers=stranger, want=(403,))
    row = call("GET", root + "/enquiries")[0]
    assert row["enquiry_type"] == "custom_build" and row["source_type"] == "crankhaus_place"
    print("owner path ok:", json.dumps({"delivery_status": sent["delivery_status"], "metadata_returned_to_owner": bool(row.get("metadata")), "keys": sorted(row)}))

    if "--serve" in sys.argv:
        print("serving on http://127.0.0.1:5000", flush=True)
        original = app.wsgi_app

        def gateway(env, respond):  # only what a visitor can use
            if not env["PATH_INFO"].startswith(PUBLIC):
                respond("404 Not Found", [("Content-Length", "0")]); return [b""]
            return original(env, respond)
        app.wsgi_app = gateway
        try:
            make_server("127.0.0.1", 5000, app, threaded=False).serve_forever()
        finally:
            app.wsgi_app = original


main()
