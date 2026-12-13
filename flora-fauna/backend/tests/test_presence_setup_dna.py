"""Exercise the setup-to-owner vocabulary through the existing control routes."""
import pytest

import test_presence_setup_request_lifecycle as lifecycle


@pytest.fixture
def pilot():
    app = lifecycle._build_app()
    lifecycle._seed_control_user(app)
    return app, app.test_client(), lifecycle._headers(app)


@pytest.mark.parametrize("archetype,field,mode", [
    ("artist", "visual_art", None), ("dj", "music", "performance"),
    ("maker", None, "craft"), ("practitioner", None, "service"),
    ("consultant", "consulting", "advisory"), ("organisation", None, None),
    ("local_business", None, "service"), ("sound", "music", "performance"),
    ("venue", None, None),
])
def test_preview_resolves_only_known_facts(pilot, archetype, field, mode):
    app, client, headers = pilot
    from manara_backend_app.models import PresenceBetaApplication, PresenceNode

    slug = "proof-" + archetype.replace("_", "-")
    key = lifecycle._submit_setup_request(
        client, desired_slug=slug, email=slug + "@example.com", archetype=archetype,
        room_world=None, motion_profile=None, engagement_dynamic=None,
        object_skin_pack=None, atmosphere_pack=None,
    )
    path = f"/api/presence/admin/setup-requests/{key}"
    control = dict(headers=headers, base_url="http://control.test")
    before = client.get(path, **control).json["data"]["customisation"]
    result = client.post(path + "/create-preview", **control)
    assert result.status_code == 201, result.json.get("error")
    preview = result.json["data"]["preview"]
    assert client.get(path, **control).json["data"]["customisation"] == before
    assert before["selected_raw"]["archetype"] == archetype
    for _ in range(2):
        read = app.test_client().get("/api/presence/preview/" + preview["preview_token"], base_url="http://public.test")
        assert read.json["data"]["room_graph"]["roomWorld"] == before["resolved"]["room_world"]
    assert client.get("/api/presence/public/" + slug, base_url="http://public.test").status_code == 404
    with app.app_context():
        row = PresenceBetaApplication.query.filter_by(id=key).one()
        node = PresenceNode.query.filter_by(id=row.presence_node_id).one()
        assert node.visibility == "private"
        dna = node.node_metadata["presence_dna"]
        assert dna["practice"].get("field") == field
        assert dna["practice"].get("practice_mode") == mode
        assert dna["goal"] == {"primary_goal": "enquiries", "conversion_style": "soft"}
        assert "setup_request" not in node.node_metadata


@pytest.mark.parametrize("purpose,cta,goal,style", [
    ("portfolio", "commission_request", "commissions", "direct"),
    ("gallery", "viewing", "enquiries", "direct"),
    ("professional_profile", "conversation", "enquiries", "soft"),
    ("service_profile", "quote_request", "enquiries", "direct"),
    ("other", "other", None, None), ("portfolio", None, "credibility", None),
])
def test_intake_goals(pilot, purpose, cta, goal, style):
    from types import SimpleNamespace
    from manara_backend_app.api.presence import _preview_presence_dna
    from manara_backend_app.services.presence_service import normalize_presence_dna

    row = SimpleNamespace(customisation_snapshot=None, display_name="Fixture", archetype="artist",
                          primary_cta=cta, primary_purpose=purpose)
    dna = normalize_presence_dna(_preview_presence_dna(row, {}))
    assert dna["goal"].get("primary_goal") == goal
    assert dna["goal"].get("conversion_style") == style


def test_control_pilot_stays_private_and_invalid_input_rejected(pilot):
    _, client, headers = pilot
    control = lifecycle._submit_setup_request(client, desired_slug="control-artist")
    path = f"/api/presence/admin/setup-requests/{control}/create-preview"
    assert client.post(path, headers=headers, base_url="http://control.test").status_code == 201
    public = dict(base_url="http://public.test")
    for item in [{"archetype": "unknown"}, {"archetype": "dj", "room_world": "rooms-gallery-painter"},
                 {"primary_cta": "unknown"}, {"primary_purpose": "unrecognised"}]:
        result = client.post("/api/presence/setup-requests", json={
            "display_name": "Control", "email": "control@example.com", **item}, **public)
        assert result.status_code == 422
    assert client.get("/api/presence/public/control-artist", **public).status_code == 404
