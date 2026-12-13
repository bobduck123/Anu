"""Disposable loopback proof. No external mail, hosted auth or persistent visitor data."""
import json
import os
import subprocess
import sys
import threading
from pathlib import Path
from werkzeug.serving import make_server, WSGIRequestHandler
from werkzeug.wrappers import Response

HERE = Path(__file__).resolve().parent
BACKEND = HERE.parents[3] / "flora-fauna/backend"
sys.path[:0] = [str(BACKEND / "tests"), str(BACKEND)]
from test_presence_setup_request_lifecycle import _build_app, _seed_control_user, _headers as control
from test_presence_g2_draft_links import _seed_users, _headers, _put

SLUG = "hyde-park-proof"
PUBLIC = "/api/presence/public/" + SLUG
OWNER = "/api/presence/owner"


def offline(event, args):
    if event == "socket.connect" and args[1][0] not in {"127.0.0.1", "::1"}:
        raise RuntimeError("Offline pilot")


class Quiet(WSGIRequestHandler):
    def log(self, *args, **kwargs):
        pass


def main():
    sys.addaudithook(offline)
    app = _build_app()
    app.config.update(MAIL_SUPPRESS_SEND=True, MAIL_USERNAME=None, MAIL_PASSWORD=None)
    _seed_control_user(app)
    _seed_users(app)
    from manara_backend_app.models import Notification, PresenceNode, PresenceEnquiry
    from manara_backend_app.services.presence_service import public_presence_node_by_slug

    a, b = [_headers(app, "g2-owner-" + letter) for letter in "ab"]
    client = app.test_client()
    def start(slug, headers):
        created = client.post(OWNER + "/beta/start", headers=headers, json={
            "display_name": "Hyde Park rehearsal" if headers is a else "Control",
            "presence_type": "venue_collective", "desired_slug": slug, "primary_cta": "viewing"})
        assert created.status_code == 201, created.status_code
        return created.json["data"]["id"]
    node_id = start(SLUG, a)
    other_id = start("private-control", b)
    root = f"{OWNER}/nodes/{node_id}"
    other_root = f"{OWNER}/nodes/{other_id}"
    def control_state():
        assert client.get("/api/presence/public/private-control").status_code == 404
        return client.get(other_root + "/links", headers=b).json["data"]
    before = control_state()
    assert client.post("/api/presence/public/private-control/enquiries", json={}).status_code == 404
    draft = root + "/links"
    links = [{"label": "Visit the ballroom", "url": "https://example.org/visit"},
             {"label": "Draft only", "url": "https://example.org/internal", "is_visible": False}]
    assert _put(client, draft, {"links": links}, a).status_code == 200
    saved = app.test_client().get(draft, headers=a).json["data"]
    assert [x["label"] for x in saved] == [x["label"] for x in links]
    assert client.get(PUBLIC).status_code == 404
    assert client.get(draft, headers=b).status_code == 403
    assert client.post(PUBLIC + "/enquiries", json={}).status_code == 404
    assert client.post(root + "/publish", headers=a).status_code == 200
    public = client.get(PUBLIC).json["data"]
    assert public["id"] == node_id and [item["label"] for item in public["links"]] == ["Visit the ballroom"]
    assert "Draft only" not in json.dumps(public)
    locked = _put(client, draft, {"links": [{"label": "Excluded edit", "url": "https://example.org/edit"}]}, a)
    assert locked.json["error"]["code"] == "draft_only"
    assert client.get(PUBLIC).json["data"]["links"] == public["links"]
    with app.app_context():
        owner = PresenceNode.query.get(node_id).owner_user_id
        assert owner
    # The test gateway exposes only the specific pilot and owner API. Publication
    # and the operator session remain in the Flask test client, outside HTTP.
    studio = "--studio" in sys.argv and "--demo" not in sys.argv

    def owner_route(method, path):
        if not studio:
            return False
        if method == "GET":
            return path in {root, root + "/enquiries"}
        if method == "PATCH":
            with app.app_context():
                item = PresenceEnquiry.query.filter_by(node_id=node_id).one_or_none()
                return item is not None and path == f"{OWNER}/enquiries/{item.id}"
        return False

    def gateway(env, respond):
        path = env["PATH_INFO"]
        if path == PUBLIC + "/enquiries" and env["REQUEST_METHOD"] == "POST":
            with app.app_context():
                pilot = public_presence_node_by_slug(SLUG)
                if (not pilot or pilot.id != node_id or pilot.owner_user_id != owner
                        or env.get("HTTP_X_PILOT_NODE") != str(node_id) or env.get("HTTP_AUTHORIZATION")
                        or env.get("HTTP_COOKIE") or env.get("QUERY_STRING")):
                    return Response(status=404)(env, respond)
        elif not owner_route(env["REQUEST_METHOD"], path):
            return Response(status=404)(env, respond)
        return app(env, respond)

    server = make_server("127.0.0.1", 0, gateway, request_handler=Quiet)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        config = dict(nodeId=node_id, slug=SLUG, port=server.server_port, owner=a if studio else None,
                      demo="--demo" in sys.argv, studio=studio,
                      events="--events" in sys.argv or "--connections" in sys.argv,
                      connections="--connections" in sys.argv,
                      fallback="--fallback" in sys.argv)
        result = subprocess.run(["node", str(HERE / "walkthrough-proof.mjs")],
                                cwd=HERE.parent, input=json.dumps(config), text=True)
        assert result.returncode == 0, "Browser proof did not complete"
        if config["demo"]:
            return
        inbox = root + "/enquiries"
        rows = client.get(inbox, headers=a).json["data"]
        assert len(rows) == 1 and rows[0]["enquiry_type"] == "viewing"
        record = rows[0]
        assert record["source_type"] == "realm_doltone" and record["delivery_status"] == "logged_fallback"
        assert client.get(inbox, headers=b).status_code == 403
        update = f'{OWNER}/enquiries/{record["id"]}'
        assert client.patch(update, headers=b, json={"status": "spam"}).status_code == 403
        if not config["studio"]:
            assert record["status"] == "new"
            assert client.patch(update, headers=a, json={"status": "read"}).status_code == 200
        state = "replied" if config["studio"] else "read"
        assert app.test_client().get(inbox, headers=a).json["data"][0]["status"] == state
        operator = client.get(f"/api/control/presence/nodes/{node_id}/enquiries?enquiry_type=viewing",
                              headers=control(app), base_url="http://control.test")
        assert operator.status_code == 200 and [r["id"] for r in operator.json["data"]] == [record["id"]]
        with app.app_context():
            assert PresenceEnquiry.query.count() == 1
            assert Notification.query.filter_by(user_id=owner).filter(Notification.message.like("New viewing%")).count() == 1
        assert control_state() == before
        assert client.get(other_root + "/enquiries", headers=b).json["data"] == []
        assert client.get(PUBLIC).json["data"]["links"] == public["links"]
        assert "visitor@example.test" not in json.dumps(client.get(PUBLIC).json)
        assert client.post(root + "/unpublish", headers=a).status_code == 200
        assert client.get(PUBLIC).status_code == client.post(PUBLIC + "/enquiries", json={}).status_code == 404
        assert len(client.get(inbox, headers=a).json["data"]) == 1
        print(json.dumps(dict(draftReload=True, privateBeforePublish=True, intendedPublicLinks=1, operatorRows=1,
                              ownerRows=1, notifications=1, otherRead=403, otherWrite=403, persisted=state,
                              source="realm_doltone", delivery="logged_fallback", lockedUpdate=True, controlRows=0, rollback=404, controlUnchanged=True)))
    finally:
        server.shutdown()
        server.server_close()
        thread.join(5)


if __name__ == "__main__":
    main()
