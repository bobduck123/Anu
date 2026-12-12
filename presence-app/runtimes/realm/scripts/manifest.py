"""Export local draft packets or resolve installed lots using the owning ANU v1 validator."""
import argparse
import hashlib
import html
import importlib.util
import json
import math
import re
import sys
from pathlib import Path

from marshmallow import ValidationError

HERE = Path(__file__).resolve().parents[1]
OWNER = HERE.parents[2] / "flora-fauna/backend/app/services/presence_experience_manifest.py"
spec = importlib.util.spec_from_file_location("realm_owner_manifest", OWNER)
v1 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(v1)


def need(condition, message):
    if not condition:
        raise ValidationError(message)


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def floor_plan(world):
    """A usable offline plan of the installed geometry when WebGL is unavailable."""
    left, right, top, bottom = world["bounds"]
    w, h = right - left, bottom - top
    need(w > 0 and h > 0, "Invalid lot bounds")
    footprint = world.get("footprint") or [[left, top], [right, top], [right, bottom], [left, bottom]]
    title = html.escape(world["title"])
    rows = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{left-1} {top-1} {w+2} {h+2}" role="img">',
        f'<title>{title} — schematic floor plan</title>',
        '<desc>Plan of the installed model, including furniture. Model dimensions are provisional.</desc>',
        f'<rect x="{left-1}" y="{top-1}" width="{w+2}" height="{h+2}" fill="#171a18"/>',
        '<polygon points="' + " ".join(f"{x},{z}" for x,z in footprint) + '" fill="#d2c6ad" stroke="#f4ecdc" stroke-width=".12"/>',
    ]
    for e in world["entities"]:
        if e["kind"] not in ["wall", "table", "bench", "chair", "stage", "door", "cabinet"]:
            continue
        x, _, z = e["position"]
        width, _, depth = e["size"]
        color = {"wall":"#38342e","table":"#fff7e8","chair":"#8e7865","stage":"#514d46"}.get(e["kind"],"#998b76")
        rows.append(f'<rect x="{-width/2:.3f}" y="{-depth/2:.3f}" width="{width:.3f}" height="{depth:.3f}" '
                    f'transform="translate({x:.3f} {z:.3f}) rotate({-math.degrees(e["rotation"]):.2f})" '
                    f'fill="{color}" stroke="#584e43" stroke-width=".035"/>')
    rows.append("</svg>")
    return "\n".join(rows) + "\n"


def verify_install(world, registration, lot):
    need(re.fullmatch("[a-z][a-z0-9-]{0,63}", lot), "Invalid lot ID")
    need(world.get("id") == lot and world.get("realmId") == registration["realmId"], "Lot or realm differs from installation")
    need(type(world.get("ownerTenantId")) is int and world["ownerTenantId"] == registration["ownerTenantId"], "Tenant differs from installation")
    need(world.get("schemaVersion") == 1 and world.get("seedRevision", 1) == registration["seedRevision"], "Unsupported seed revision")
    need(world.get("units") == "m" and world.get("coordinateSystem") == "right-handed-y-up", "Unsupported coordinate frame")


def candidate(world, registration, registry, fallback):
    lot = world["id"]
    payload = {
        "schema_version": v1.SCHEMA_VERSION,
        "experience": {"room_id": registration["roomId"], "slug": lot, "owner_tenant_id": registration["ownerTenantId"], "experience_type": "spatial"},
        # v1 requires this literal on a candidate. The containing envelope is always an offline draft.
        "publication": {"status": "published", "config_version": registration["seedRevision"], "published_at": "1970-01-01T00:00:00Z"},
        "scene": {"module_id": registry["module"], "module_version": registry["moduleVersion"],
                  "runtime": {"min_version":"1.0.0","max_version_exclusive":"2.0.0"}, "parameter_schema_id": registry["parameterSchema"],
                  "parameters": {"realm_id": world["realmId"], "lot_id": lot, "seed_schema":1,
                                 "seed_revision": registration["seedRevision"], "seed_sha256":sha(canonical(world)), "units":"m"}},
        "assets":[{"id":"floor_plan","version":"1.0.0","uri":f"https://presence.example.test/realm/{lot}/floor-plan.svg",
                   "media_type":"image/svg+xml","byte_size":len(fallback),"sha256":sha(fallback),"role":"fallback"}],
        "bindings":[],
        "navigation":{"initial_scene":"lot","scenes":[{"id":"lot","label":world["title"]}],"transitions":[]},
        "interactions":[{"event":"presence.entity.entered","state_scope":"transient"},
                        {"event":"experience.selection.changed","state_scope":"session"}],
        "initial_state":{"scene_id":"lot","selected_line_id":None,"selected_station_id":None},
        "performance":{"target_fps":60,"max_texture_mb":256,"max_draw_calls":1600},
        "fallbacks":{"reduced_motion":"minimal","no_webgl":"static_asset","static_asset_id":"floor_plan"},
    }
    payload["publication"]["content_sha256"] = v1.canonical_manifest_digest(payload)
    return payload


def resolve(envelope, world, registry, lot, fallback):
    registration = registry["installations"].get(lot)
    need(registration is not None, "Lot is not installed")
    verify_install(world, registration, lot)
    need(set(envelope) == {"envelope","status","candidate"} and envelope["status"] == "DRAFT_NOT_PUBLISHED"
         and envelope["envelope"] == "presence.local-realm-draft/1", "Expected a local-only draft packet")
    expected = candidate(world, registration, registry, fallback)

    def validate_parameters(schema, params):
        need(schema == "presence_world_realm_v1" and canonical(params) == canonical(expected["scene"]["parameters"]),
             "Invalid or unregistered seed, realm, lot or revision")

    value = envelope["candidate"]
    v1.validate_experience_manifest(value, parameter_validator=validate_parameters)
    need(value["scene"]["module_id"] == "presence.world.realm" and value["scene"]["module_version"] == "1.0.0",
         "Unsupported scene implementation")
    # Source-owned validation establishes v1 shape and digest; the local registry grants only
    # the declared assets, empty bindings, local identity, runtime range and published-shape stub.
    need(canonical(value) == canonical(expected), "Candidate does not match this authorized local installation")
    private_design = registration.get("privateDesign")
    if private_design:
        need(re.fullmatch("[a-z][a-z0-9-]{0,63}", private_design) and private_design not in registry["installations"], "Invalid private design registration")
        need(world["visibility"] == "public", "A private design requires an explicit public target")
    return {"world":world,"fallback":fallback.decode("utf-8"),"digest":value["publication"]["content_sha256"],"privateDesign":private_design}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["export","verify","resolve"])
    parser.add_argument("--worlds", type=Path, default=HERE / "worlds")
    parser.add_argument("--contracts", type=Path, default=HERE / "contracts")
    parser.add_argument("--lot")
    args = parser.parse_args()
    registry = load(args.contracts / "registry.json")
    seed_paths = sorted(args.worlds.glob("*.json"))
    installed = []
    for seed in seed_paths:
        world = load(seed)
        if not isinstance(world, dict) or "realmId" not in world:
            continue
        lot = seed.stem
        if args.lot and args.lot != lot:
            continue
        registration = registry["installations"].get(lot)
        need(registration is not None, "Unregistered lot")
        verify_install(world, registration, lot)
        fallback = floor_plan(world).encode("utf-8")
        packet = args.contracts / f"{lot}.draft.json"
        if args.mode == "export":
            envelope = {"envelope":"presence.local-realm-draft/1","status":"DRAFT_NOT_PUBLISHED",
                        "candidate":candidate(world, registration, registry, fallback)}
            resolve(envelope, world, registry, lot, fallback)
            packet.write_text(json.dumps(envelope, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        installed.append(resolve(load(packet),world,registry,lot,fallback))
    need(installed, "No installed world matched")
    payload = installed if args.mode == "resolve" else [{"lot":e["world"]["id"],"draftDigest":e["digest"]} for e in installed]
    sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False).encode("utf-8") + b"\n")


if __name__ == "__main__":
    try:
        main()
    except (ValidationError, ValueError, KeyError, OSError) as exc:
        sys.exit(f"Realm manifest rejected: {exc}")
