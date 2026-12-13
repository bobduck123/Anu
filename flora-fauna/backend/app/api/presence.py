from __future__ import annotations

import json
import re
import secrets

from flask import Blueprint, Response, current_app, g, jsonify, request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..models import (
    PresenceBetaApplication,
    PresenceCollection,
    PresenceConnection,
    PresenceEnquiry,
    PresenceInvoiceSupport,
    PresenceNfcTag,
    PresenceNode,
    PresenceProcurementProfile,
    PresenceProofItem,
    PresenceQuote,
    PresenceService,
    PresenceTemplate,
    PresenceVariation,
    PresenceWork,
    PresenceWorkHandover,
)
from ..security.alpha import alpha_jwt_required
from ..security.control_plane import control_plane_required, log_control_event
from ..security.control_tenant_scope import resolve_effective_control_managed_node_ids
from ..security.policy import get_current_user
from ..services.presence_customisation_manifest import (
    MANIFEST_SCHEMA_VERSION,
    archetypes as presence_customisation_archetypes,
    customisation_manifest,
    normalize_customisation_selection,
    preview_seed_from_selection,
    preview_seed_from_setup_request,
    recommendations_for_archetype,
    room_worlds as presence_customisation_room_worlds,
)
from ..services.presence_owner_identity import (
    resolve_or_provision_presence_owner as resolve_or_provision_presence_user,
)
from ..services.presence_service import (
    PRESENCE_ANALYTICS_EVENTS,
    PRESENCE_NODE_STATUSES,
    PresenceValidationError,
    analytics_summary,
    create_presence_connection,
    create_presence_collection,
    create_presence_enquiry,
    create_presence_handover,
    create_presence_interaction,
    create_presence_invoice_support,
    create_presence_nfc_tag,
    create_presence_node,
    create_presence_proof_item,
    create_presence_quote,
    create_presence_quote_request,
    create_presence_service,
    create_presence_variation,
    create_presence_work,
    finalize_presence_enquiry_delivery,
    normalize_slug,
    public_url_for_node,
    pseudo_qr_svg,
    public_presence_node_by_slug,
    public_presence_nodes,
    serialize_public_card,
    publish_presence_node,
    record_presence_source_hit,
    record_presence_event,
    seed_presence_templates,
    serialize_collection,
    serialize_connection,
    serialize_enquiry,
    serialize_handover,
    serialize_invoice_support,
    serialize_interaction,
    serialize_nfc_tag,
    serialize_presence_node,
    serialize_procurement_profile,
    serialize_proof_item,
    serialize_quote,
    serialize_service,
    serialize_variation,
    serialize_work,
    source_tag_for_node,
    transition_presence_node,
    update_presence_connection,
    update_presence_collection,
    update_enquiry_status,
    update_presence_handover,
    update_presence_invoice_support,
    update_presence_nfc_tag,
    update_presence_node,
    update_presence_proof_item,
    update_presence_quote,
    update_presence_service,
    update_presence_variation,
    update_presence_work,
    upsert_procurement_profile,
    presence_vcard,
)
from ..time_utils import now_utc
from .utils import error, ok


presence_bp = Blueprint("presence", __name__, url_prefix="/presence")
control_presence_bp = Blueprint("control_presence", __name__, url_prefix="/control/presence")


def _validation_error(exc: PresenceValidationError):
    return error("validation_error", str(exc), 400, details=getattr(exc, "details", None) or None)


def _current_control_scope():
    user = get_current_user()
    claims = get_jwt() or {}
    allowed_node_ids = resolve_effective_control_managed_node_ids(user=user, claims=claims)
    return user, claims, allowed_node_ids


def _presence_query_for_control():
    user, _claims, allowed_node_ids = _current_control_scope()
    query = PresenceNode.query
    if allowed_node_ids is None:
        return query

    filters = []
    if allowed_node_ids:
        filters.append(PresenceNode.tenant_id.in_(sorted(allowed_node_ids)))
    if user:
        filters.append(PresenceNode.owner_user_id == user.id)
    if not filters:
        return query.filter(False)
    return query.filter(or_(*filters))


def _require_node_control_access(node: PresenceNode, *, allow_owner: bool = True):
    user, _claims, allowed_node_ids = _current_control_scope()
    if allowed_node_ids is None:
        return None
    if node.tenant_id and node.tenant_id in allowed_node_ids:
        return None
    if allow_owner and user and node.owner_user_id == user.id:
        return None
    return error(
        "tenant_scope_forbidden",
        "Cross-tenant Presence Node access is not allowed for this operator.",
        403,
        details={"requested_tenant_id": node.tenant_id, "allowed_node_ids": sorted(allowed_node_ids or [])},
    )


def _require_payload_tenant_scope(data: dict):
    user, _claims, allowed_node_ids = _current_control_scope()
    if allowed_node_ids is None:
        return None
    requested_tenant_id = data.get("tenant_id")
    if requested_tenant_id is None and user:
        requested_tenant_id = user.node_id
    try:
        requested_tenant_id = int(requested_tenant_id) if requested_tenant_id is not None else None
    except (TypeError, ValueError):
        requested_tenant_id = None
    if requested_tenant_id and requested_tenant_id in allowed_node_ids:
        return None
    if requested_tenant_id is None and user:
        return None
    return error(
        "tenant_scope_forbidden",
        "Cross-tenant Presence Node writes are not allowed for this operator.",
        403,
        details={"requested_tenant_id": requested_tenant_id, "allowed_node_ids": sorted(allowed_node_ids or [])},
    )


@presence_bp.route("/public/nodes", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def list_public_presence_nodes():
    """Public, paginated list of published Presence nodes (gallery feed).

    Filters draft / private / unlisted / suspended / archived rows out at the
    query level. Returns owner-safe card payloads only — never owner_user_id,
    tenant_id, organisation_id, private contact, or admin metadata.
    """
    args = request.args
    try:
        limit = int(args.get("limit", 24))
    except (TypeError, ValueError):
        limit = 24
    try:
        offset = int(args.get("offset", 0))
    except (TypeError, ValueError):
        offset = 0

    presence_type = (args.get("presence_type") or args.get("node_type") or "").strip() or None
    display_mode = (args.get("display_mode") or "").strip() or None
    plan_type = (args.get("plan_type") or "").strip() or None
    search_raw = (args.get("search") or args.get("q") or "").strip()
    search = search_raw[:80] or None

    rows, total = public_presence_nodes(
        limit=limit,
        offset=offset,
        presence_type=presence_type,
        display_mode=display_mode,
        plan_type=plan_type,
        search=search,
    )
    return ok({
        "items": [serialize_public_card(n) for n in rows],
        "total": total,
        "limit": min(max(int(limit or 24), 1), 50),
        "offset": max(int(offset or 0), 0),
    })


@presence_bp.route("/public/<string:slug>", methods=["GET"])
@limiter.limit("240 per hour")
def get_public_presence_node(slug):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    try:
        record_presence_event(
            node,
            "node_viewed",
            metadata={"source": "public_route"},
            anonymous_session_id=request.args.get("sid"),
        )
        db.session.commit()
    except Exception:
        current_app.logger.warning("Presence public analytics write failed", exc_info=True)
        db.session.rollback()
    return ok(serialize_presence_node(node, public=True))


@presence_bp.route("/public/<string:slug>/works/<int:work_id>", methods=["GET"])
@limiter.limit("240 per hour")
def get_public_presence_work(slug, work_id):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    work = next((w for w in node.works if w.id == work_id), None)
    if not work or not work.is_visible:
        return error("not_found", "Work not found", 404)
    collection = None
    if work.collection_id:
        collection = next((c for c in node.collections if c.id == work.collection_id and c.is_visible), None)
    try:
        record_presence_event(
            node,
            "portfolio_item_clicked",
            metadata={"source": "public_work_detail", "work_id": work_id},
            anonymous_session_id=request.args.get("sid"),
        )
        db.session.commit()
    except Exception:
        current_app.logger.warning("Presence work analytics write failed", exc_info=True)
        db.session.rollback()
    return ok(
        {
            "node": serialize_presence_node(node, public=True, include_children=False),
            "work": serialize_work(work),
            "collection": serialize_collection(collection, include_admin=False) if collection else None,
        }
    )


@presence_bp.route("/public/<string:slug>/collections/<int:collection_id>", methods=["GET"])
@limiter.limit("240 per hour")
def get_public_presence_collection(slug, collection_id):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    collection = next((c for c in node.collections if c.id == collection_id), None)
    if not collection or not collection.is_visible:
        return error("not_found", "Collection not found", 404)
    works = [
        serialize_work(w)
        for w in sorted(node.works, key=lambda row: (row.sort_order or 0, row.id or 0))
        if w.collection_id == collection.id and w.is_visible
    ]
    try:
        record_presence_event(
            node,
            "portfolio_item_clicked",
            metadata={"source": "public_collection_detail", "collection_id": collection_id},
            anonymous_session_id=request.args.get("sid"),
        )
        db.session.commit()
    except Exception:
        current_app.logger.warning("Presence collection analytics write failed", exc_info=True)
        db.session.rollback()
    return ok(
        {
            "node": serialize_presence_node(node, public=True, include_children=False),
            "collection": serialize_collection(collection, include_admin=False),
            "works": works,
        }
    )


@presence_bp.route("/public/<string:slug>/enquiries", methods=["POST"])
@limiter.limit("8 per minute; 40 per hour")
def submit_public_presence_enquiry(slug):
    """Submit a public enquiry against a published Presence Node.

    Anonymous visitors are fully supported (no auth required). When the
    visitor IS authenticated as an ANU user - by attaching their Supabase
    bearer token - the resulting PresenceEnquiry links back to their User
    row via ``submitter_user_id``. This enables future internal-message
    threading without changing the public submission contract.
    """
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    # Optional auth: try to verify a bearer token without requiring one.
    submitter_user = None
    try:
        from flask_jwt_extended import verify_jwt_in_request
        verify_jwt_in_request(optional=True)
        submitter_user = get_current_user()
        if not submitter_user and get_jwt():
            # Reuse the least-privilege ANU identity bridge: a valid Supabase
            # visitor can be linked to a local User row without gaining owner,
            # admin, or control-plane privileges.
            submitter_user = resolve_or_provision_presence_user()
    except Exception:
        submitter_user = None
    try:
        enquiry = create_presence_enquiry(
            node,
            request.get_json(silent=True) or {},
            submitter_user=submitter_user,
        )
        db.session.commit()
        try:
            enquiry = PresenceEnquiry.query.get(enquiry.id) or enquiry
            finalize_presence_enquiry_delivery(node, enquiry, request.get_json(silent=True) or {})
            db.session.commit()
        except Exception:
            current_app.logger.exception(
                "Presence enquiry post-capture delivery finalization failed",
                extra={"node_id": node.id, "slug": node.slug, "enquiry_id": getattr(enquiry, "id", None)},
            )
            db.session.rollback()
            try:
                enquiry = PresenceEnquiry.query.get(enquiry.id) or enquiry
                if getattr(enquiry, "delivery_status", None) not in {"sent", "logged_fallback", "unrouted"}:
                    enquiry.delivery_status = "logged_fallback"
                    db.session.commit()
            except Exception:
                current_app.logger.exception(
                    "Presence enquiry fallback status update failed",
                    extra={"node_id": node.id, "slug": node.slug, "enquiry_id": getattr(enquiry, "id", None)},
                )
                db.session.rollback()
                return _enquiry_failed_response()
        return ok(
            {
                "id": enquiry.id,
                "status": enquiry.status,
                "submitter_linked": enquiry.submitter_user_id is not None,
                "delivery_status": enquiry.delivery_status,
                "message": _enquiry_delivery_message(enquiry.delivery_status),
            },
            201,
        )
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence enquiry submission failed")
        db.session.rollback()
        return _enquiry_failed_response()


def _enquiry_delivery_message(delivery_status: str | None) -> str:
    if delivery_status == "sent":
        return "Thanks. Your enquiry has been sent."
    if delivery_status == "logged_fallback":
        return "Thanks. Your enquiry has been received."
    if delivery_status == "unrouted":
        return "This room is not currently accepting enquiries."
    return "We could not submit your enquiry. Please try again or contact the organisation directly."


def _enquiry_failed_response():
    delivery_status = "failed"
    message = _enquiry_delivery_message(delivery_status)
    return (
        jsonify(
            {
                "ok": False,
                "data": {
                    "status": "failed",
                    "delivery_status": delivery_status,
                    "message": message,
                },
                "error": {
                    "code": "service_unavailable",
                    "message": message,
                    "details": {"delivery_status": delivery_status},
                },
                "request_id": getattr(g, "request_id", None),
            }
        ),
        503,
    )


@presence_bp.route("/customisation/manifest", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def get_presence_customisation_manifest():
    return ok(customisation_manifest())


@presence_bp.route("/customisation/archetypes", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def get_presence_customisation_archetypes():
    return ok({"schema_version": MANIFEST_SCHEMA_VERSION, "items": presence_customisation_archetypes()})


@presence_bp.route("/customisation/room-worlds", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def get_presence_customisation_room_worlds():
    return ok({"schema_version": MANIFEST_SCHEMA_VERSION, "items": presence_customisation_room_worlds()})


@presence_bp.route("/customisation/recommendations", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def get_presence_customisation_recommendations():
    archetype = _clean_str(request.args.get("archetype"), 80)
    result = recommendations_for_archetype(archetype)
    if not result.get("archetype"):
        return error("validation_error", "Unsupported archetype.", 422, details=result)
    return ok(result)


@presence_bp.route("/customisation/preview-seed", methods=["POST"])
@limiter.limit("30 per minute; 120 per hour")
def create_presence_customisation_preview_seed():
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return error("validation_error", "JSON object payload is required", 422)
    preview = preview_seed_from_selection(payload)
    if preview.get("needs_review"):
        return error("validation_error", "Unsupported customisation combination.", 422, details=preview)
    return ok(preview)


@presence_bp.route("/public/<string:slug>/nfc-hit", methods=["POST"])
@limiter.limit("60 per minute; 300 per hour")
def submit_public_presence_nfc_hit(slug):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    try:
        data = request.get_json(silent=True) or {}
        result = record_presence_source_hit(node, data)
        db.session.commit()
        tag = result.get("source_tag")
        return ok(
            {
                "captured": True,
                "event_type": result.get("event_type"),
                "source_tag_id": getattr(tag, "id", None),
            },
            201,
        )
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence NFC hit capture failed")
        db.session.rollback()
        return error("service_unavailable", "Source tracking temporarily unavailable", 503)


@presence_bp.route("/public/<string:slug>/quote-request", methods=["POST"])
@limiter.limit("6 per minute; 30 per hour")
def submit_public_presence_quote_request(slug):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    try:
        result = create_presence_quote_request(node, request.get_json(silent=True) or {})
        db.session.commit()
        return ok(
            {
                "enquiry_id": result["enquiry"].id,
                "connection_id": result["connection"].id,
                "quote_id": result["quote"].id,
                "status": result["enquiry"].status,
                "message": "Quote request submitted.",
            },
            201,
        )
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence quote request submission failed")
        db.session.rollback()
        return error("service_unavailable", "Quote request temporarily unavailable", 503)


# ---------------------------------------------------------------------------
# Public setup-request persistence
#
# Anonymous/public visitors can submit a setup request via /api/presence/setup-
# applications. This is *intent only* — it does not create a PresenceNode and
# does not assign ownership. Studio reviews these and provisions a real draft
# node manually (or via a future safe `POST /owner/beta/start` endpoint).
#
# Public routes never expose these records.
# ---------------------------------------------------------------------------

_ALLOWED_BETA_PRESENCE_TYPES = {
    "artist", "practitioner", "venue_collective", "organisation",
    "creative_professional", "consultant", "service_professional", "other",
}
_ALLOWED_BETA_PURPOSES = {
    "portfolio", "gallery", "practitioner_profile", "venue_collective",
    "organisation", "professional_profile", "service_profile", "other",
}
_ALLOWED_BETA_CTAS = {
    "contact", "conversation", "viewing", "work_enquiry",
    "commission_request", "quote_request", "visit_partner_support", "other",
}
_ALLOWED_BETA_TEMPLATES = {
    "minimal_artist_portal", "gallery_wall", "editorial_portfolio",
    "studio_practice", "practitioner_pathway", "venue_collective_node", "unsure",
}
_ALLOWED_BETA_MOODS = {
    "nocturne", "gallery_white", "warm_studio", "editorial_paper",
    "care_path", "public_noticeboard", "institutional_dusk", "signal_field",
}
_ALLOWED_BETA_MODES = {"setup_request", "studio_assisted", "draft_self_build"}
_SETUP_REQUEST_STATUSES = {
    "submitted", "reviewing", "needs_assets", "preview_ready",
    "approved", "published", "archived",
}
_SETUP_PRESENCE_STATUSES = {"setup_request", "preview", "published", "archived"}
_ROOMGRAPH_SCHEMA_VERSION = "presence-roomgraph-v1"
_SETUP_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_SETUP_JSON_MAX_BYTES = 16 * 1024
_SETUP_ARCHETYPES_TO_NODE_TYPE = {
    "artist": "artist",
    "dj": "creative",
    "maker": "creative",
    "practitioner": "practitioner",
    "consultant": "consultant",
    "organisation": "organisation",
    "local_business": "custom",
}
_SETUP_ROOM_WORLD_TO_ROOM_TYPE = {
    "rooms-gallery-painter": "artist_studio",
    "rooms-underground-dj": "performer_music",
    "rooms-material-carpenter": "minimal_card",
}
_SETUP_ROOM_WORLD_TO_THEME = {
    "rooms-gallery-painter": "gallery_white",
    "rooms-underground-dj": "neon_night",
    "rooms-material-carpenter": "warm_earth",
}
_SETUP_ROOM_WORLD_TO_ACCENT = {
    "rooms-gallery-painter": "#111111",
    "rooms-underground-dj": "#00d5ff",
    "rooms-material-carpenter": "#a45a2a",
}


def _clean_str(value, max_len: int):
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    return text[:max_len]


def _setup_json_value(value, *, max_items: int = 20):
    if value is None:
        return None
    if isinstance(value, str):
        text = _clean_str(value, 1000)
        return [text] if text else None
    if isinstance(value, list):
        cleaned = []
        for item in value[:max_items]:
            if isinstance(item, str):
                text = _clean_str(item, 1000)
                if text:
                    cleaned.append(text)
            elif isinstance(item, dict):
                obj = {}
                for key, item_value in item.items():
                    cleaned_key = _clean_str(key, 80)
                    if not cleaned_key:
                        continue
                    obj[cleaned_key] = (
                        _clean_str(item_value, 1000)
                        if not isinstance(item_value, (dict, list))
                        else item_value
                    )
                if obj:
                    cleaned.append(obj)
        return cleaned or None
    if isinstance(value, dict):
        return value
    return None


def _setup_json_object(value):
    if value is None:
        return None
    if not isinstance(value, dict):
        raise PresenceValidationError("RoomGraph-ready JSON fields must be objects.")
    try:
        encoded = json.dumps(value, ensure_ascii=True)
    except (TypeError, ValueError) as exc:
        raise PresenceValidationError("RoomGraph-ready JSON fields must be JSON-serialisable.") from exc
    if len(encoded.encode("utf-8")) > _SETUP_JSON_MAX_BYTES:
        raise PresenceValidationError(f"RoomGraph-ready JSON fields must be under {_SETUP_JSON_MAX_BYTES} bytes.")
    return value


def _setup_studio_metadata(payload: dict, *, links, customisation_snapshot: dict) -> dict:
    references = payload.get("references")
    if references is None:
        references = payload.get("reference_links")
    building = (
        payload.get("what_they_are_building")
        or payload.get("what_youre_building")
        or payload.get("building")
        or payload.get("project_description")
    )
    studio_intake = {
        "phone": _clean_str(payload.get("phone"), 80),
        "what_they_are_building": _clean_str(building, 4000),
        "do_not_wants": _setup_json_value(payload.get("do_not_wants") or payload.get("do_not_want"), max_items=20),
        "references": _setup_json_value(references, max_items=20),
        "consent_to_contact": bool(payload.get("consent_to_contact")) if "consent_to_contact" in payload else None,
        "contact_style": _clean_str(payload.get("contact_style"), 80),
        "copy_tone": _clean_str(payload.get("copy_tone"), 200),
        "submitted_customisation_manifest_version": _clean_str(payload.get("customisation_manifest_version"), 120),
        "submitted_customisation_snapshot": payload.get("customisation_snapshot")
        if isinstance(payload.get("customisation_snapshot"), dict)
        else None,
        "backend_customisation_snapshot_schema": customisation_snapshot.get("schema_version") if isinstance(customisation_snapshot, dict) else None,
    }
    if links:
        studio_intake["links_count"] = len(links)
    return {key: value for key, value in studio_intake.items() if value is not None}


def _optional_setup_requester_identity():
    auth_header = request.headers.get("Authorization")
    if not auth_header:
        return None, None
    try:
        verify_jwt_in_request(optional=True)
        claims = get_jwt() or {}
        subject = get_jwt_identity() or claims.get("sub")
        email = claims.get("email")
        return (_clean_str(subject, 80), _clean_str(email, 180))
    except Exception:
        current_app.logger.info("Ignoring invalid optional auth on public Presence setup request")
        return None, None


def _setup_actor_payload() -> dict:
    user = get_current_user()
    claims = get_jwt() or {}
    return {
        "user_id": getattr(user, "id", None),
        "username": getattr(user, "username", None),
        "role": claims.get("role") or getattr(user, "role", None),
    }


def _append_setup_request_audit(
    app: "PresenceBetaApplication",
    *,
    action: str,
    previous_status: str | None = None,
    new_status: str | None = None,
    note: str | None = None,
    metadata: dict | None = None,
):
    history = list(app.lifecycle_audit or [])
    history.append(
        {
            "action": action,
            "previous_status": previous_status if previous_status is not None else app.status,
            "new_status": new_status if new_status is not None else app.status,
            "actor": _setup_actor_payload(),
            "note": _clean_str(note, 1200),
            "metadata": metadata or {},
            "created_at": now_utc().isoformat(),
        }
    )
    app.lifecycle_audit = history[-100:]


def _ensure_setup_preview_token(app: "PresenceBetaApplication") -> str:
    if app.preview_token:
        return app.preview_token
    while True:
        token = secrets.token_urlsafe(24)
        if not PresenceBetaApplication.query.filter_by(preview_token=token).first():
            app.preview_token = token
            return token


def _setup_request_query_for_control():
    user, _claims, allowed_node_ids = _current_control_scope()
    query = PresenceBetaApplication.query
    if allowed_node_ids is None:
        return query
    if not allowed_node_ids and not user:
        return query.filter(False)
    query = query.outerjoin(PresenceNode, PresenceBetaApplication.presence_node_id == PresenceNode.id)
    filters = []
    if allowed_node_ids:
        filters.append(PresenceNode.tenant_id.in_(sorted(allowed_node_ids)))
    if user:
        filters.append(PresenceNode.owner_user_id == user.id)
    if not filters:
        return query.filter(False)
    return query.filter(or_(*filters))


def _setup_request_by_id_for_control(request_id: int):
    app = _setup_request_query_for_control().filter(PresenceBetaApplication.id == request_id).first()
    if not app:
        return None, error("not_found", "Setup request not found", 404)
    return app, None


def _setup_request_next_step(status: str | None) -> str:
    if status == "submitted":
        return "review"
    if status in {"reviewing", "needs_assets"}:
        return "create_preview"
    if status in {"preview_ready", "approved"}:
        return "publish"
    if status == "published":
        return "published"
    if status == "archived":
        return "archived"
    return "review"


def _serialize_beta_application(app: "PresenceBetaApplication", *, include_private: bool = False) -> dict:
    payload = {
        "id": app.id,
        "display_name": app.display_name,
        "desired_slug": app.desired_slug,
        "contact_name": app.contact_name,
        "presence_type": app.presence_type,
        "archetype": app.archetype,
        "room_preference": app.room_preference,
        "primary_purpose": app.primary_purpose,
        "primary_cta": app.primary_cta,
        "template_direction": app.template_direction,
        "visual_mood": app.visual_mood,
        "location_label": app.location_label,
        "headline": app.headline,
        "short_bio": app.short_bio,
        "description": app.description,
        "beta_mode": app.beta_mode,
        "status": app.status,
        "presence_status": app.presence_status,
        "schema_version": app.schema_version,
        "room_world": app.room_world,
        "engagement_dynamic": app.engagement_dynamic,
        "motion_profile": app.motion_profile,
        "object_skin_pack": app.object_skin_pack,
        "atmosphere_pack": app.atmosphere_pack,
        "customisation_manifest_version": app.customisation_manifest_version,
        "customisation": app.customisation_snapshot,
        "presence_node_id": app.presence_node_id if include_private else None,
        "next_step": _setup_request_next_step(app.status),
        "created_at": app.created_at.isoformat() if app.created_at else None,
        "updated_at": app.updated_at.isoformat() if app.updated_at else None,
    }
    if not include_private:
        payload.pop("presence_node_id", None)
        return payload
    payload.update(
        {
            "email": app.email,
            "user_id": app.user_id,
            "source_origin": app.source_origin,
            "services_offerings": app.services_offerings,
            "links": app.links,
            "notes": app.notes,
            "internal_notes": app.internal_notes,
            "preview_token": app.preview_token,
            "metadata": app.metadata_json or {},
            "presence_dna": app.presence_dna,
            "room_graph": app.room_graph,
            "lifecycle_audit": app.lifecycle_audit or [],
        }
    )
    return payload


def _preview_presence_dna(app: "PresenceBetaApplication", preview_seed: dict) -> dict:
    snapshot = preview_seed.get("customisation_snapshot") or app.customisation_snapshot or {}
    resolved = snapshot.get("resolved") if isinstance(snapshot, dict) else {}
    resolved = resolved if isinstance(resolved, dict) else {}
    # The manifest describes presentation. Only project facts supported by
    # the owner DNA vocabulary. A venue, service or maker has no single field.
    archetype = resolved.get("archetype") or app.archetype
    entity = {"public_name": app.display_name}
    practice = {}
    if archetype == "artist":
        practice["field"] = "visual_art"
    elif archetype == "dj":
        practice.update(field="music", practice_mode="performance")
        entity["relationship_to_work"] = "performer"
    elif archetype == "consultant":
        practice.update(field="consulting", practice_mode="advisory")
    elif archetype == "maker":
        practice["practice_mode"] = "craft"
        entity["relationship_to_work"] = "maker"
    elif archetype in {"local_business", "practitioner"}:
        practice["practice_mode"] = "service"
    elif archetype == "organisation":
        entity["entity_type"] = "organisation"

    goal = {}
    if app.primary_cta == "commission_request":
        goal.update(primary_goal="commissions", conversion_style="direct")
    elif app.primary_cta in {"contact", "conversation", "viewing", "work_enquiry", "quote_request"}:
        goal.update(primary_goal="enquiries", conversion_style="soft" if app.primary_cta == "conversation" else "direct")
    elif app.primary_purpose in {"portfolio", "gallery", "professional_profile", "practitioner_profile"}:
        goal["primary_goal"] = "credibility"
    elif not app.primary_purpose and not app.primary_cta:
        # The generated preview has an Enquire action.
        goal.update(primary_goal="enquiries", conversion_style="soft")

    return {"source": "backend_persisted", "entity": entity, "practice": practice, "goal": goal}


def _preview_services(app: "PresenceBetaApplication") -> list[dict]:
    rows = app.services_offerings if isinstance(app.services_offerings, list) else []
    services = []
    for index, item in enumerate(rows[:8]):
        if isinstance(item, str):
            services.append({"title": item, "description": None, "sort_order": index})
        elif isinstance(item, dict):
            title = _clean_str(item.get("title") or item.get("label") or item.get("name"), 160)
            if not title:
                continue
            services.append(
                {
                    "title": title,
                    "description": _clean_str(item.get("description") or item.get("body"), 2400),
                    "price_label": _clean_str(item.get("price_label") or item.get("price"), 100),
                    "duration_label": _clean_str(item.get("duration_label") or item.get("duration"), 100),
                    "sort_order": index,
                }
            )
    return services


def _preview_links(app: "PresenceBetaApplication") -> list[dict]:
    rows = app.links if isinstance(app.links, list) else []
    links = []
    for index, item in enumerate(rows[:12]):
        if not isinstance(item, dict):
            continue
        url = _clean_str(item.get("url") or item.get("href"), 700)
        label = _clean_str(item.get("label") or item.get("title") or url, 120)
        if not url or not label:
            continue
        links.append(
            {
                "label": label,
                "url": url,
                "link_type": _clean_str(item.get("link_type") or item.get("type"), 80) or "website",
                "sort_order": index,
            }
        )
    return links


def _preview_node_payload(app: "PresenceBetaApplication", preview_seed: dict) -> dict:
    room_world = preview_seed.get("selected_room_world") or app.room_world or app.selected_room_world
    archetype = preview_seed["customisation_snapshot"]["resolved"]["archetype"]
    display_name = app.display_name or "Untitled Presence"
    preview_dna = _preview_presence_dna(app, preview_seed)
    metadata = {
        "presence_dna": preview_dna,
        "room_graph": preview_seed.get("room_graph"),
        "customisation_snapshot": preview_seed.get("customisation_snapshot") or app.customisation_snapshot,
        "preview_seed": preview_seed,
    }
    payload = {
        "slug": app.desired_slug or display_name,
        "display_name": display_name,
        "headline": app.headline or app.short_bio,
        "bio": app.description or app.short_bio,
        "node_type": _SETUP_ARCHETYPES_TO_NODE_TYPE.get(archetype, "custom"),
        "display_mode": "showcase",
        "room_type": _SETUP_ROOM_WORLD_TO_ROOM_TYPE.get(room_world, "minimal_card"),
        "theme_preset": _SETUP_ROOM_WORLD_TO_THEME.get(room_world, "clean_light"),
        "accent_color": _SETUP_ROOM_WORLD_TO_ACCENT.get(room_world),
        "plan_type": "premium",
        "status": "draft",
        "visibility": "private",
        "public_status": "private",
        "hero_title": app.headline or display_name,
        "hero_subtitle": app.short_bio,
        "short_bio": app.short_bio,
        "long_story": app.description,
        "location_label": app.location_label,
        "primary_cta_label": "Enquire",
        "metadata": metadata,
        "presence_dna": preview_dna,
        "services": _preview_services(app),
        "links": _preview_links(app),
    }
    return payload


def _serialize_setup_preview(app: "PresenceBetaApplication", node: PresenceNode | None = None) -> dict:
    node = node or (PresenceNode.query.get(app.presence_node_id) if app.presence_node_id else None)
    preview_seed = preview_seed_from_setup_request(app)
    payload = {
        "setup_request_id": app.id,
        "preview_token": app.preview_token,
        "presence_node_id": getattr(node, "id", None),
        "slug": getattr(node, "slug", None) or app.desired_slug,
        "display_name": getattr(node, "display_name", None) or app.display_name,
        "status": getattr(node, "status", None),
        "visibility": getattr(node, "visibility", None),
        "public_status": getattr(node, "public_status", None),
        "presence_status": app.presence_status,
        "request_status": app.status,
        "archetype": app.archetype,
        "room_world": preview_seed.get("selected_room_world") or app.room_world,
        "engagement_dynamic": preview_seed.get("engagement_dynamic") or app.engagement_dynamic,
        "atmosphere_pack": preview_seed.get("atmosphere_pack") or app.atmosphere_pack,
        "motion_profile": preview_seed.get("motion_profile") or app.motion_profile,
        "object_skin_pack": preview_seed.get("object_skin_pack") or app.object_skin_pack,
        "presence_dna": preview_seed.get("presence_dna") or app.presence_dna,
        "room_graph": preview_seed.get("room_graph") or app.room_graph,
        "schema_version": app.schema_version,
        "customisation": preview_seed.get("customisation_snapshot") or app.customisation_snapshot,
        "public_url": public_url_for_node(node) if node and node.public_status == "public" else None,
    }
    return payload


@presence_bp.route("/setup-requests", methods=["POST"])
@presence_bp.route("/beta/applications", methods=["POST"])
@limiter.limit("6 per minute; 30 per hour")
def submit_beta_application():
    """Persist a public Presence setup request.

    This endpoint is public concierge intake. It creates a submitted review
    record only; it never creates, previews, publishes, or assigns a
    PresenceNode. If a valid bearer token is present, it is linked server-side,
    but owner auth is not required.
    """
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        return error("validation_error", "JSON object payload is required", 422)
    if _clean_str(payload.get("website") or payload.get("company_website"), 120):
        return error("validation_error", "Spam protection rejected the setup request.", 400)

    presence_type = _clean_str(payload.get("presence_type"), 80)
    primary_purpose = _clean_str(payload.get("primary_purpose"), 80)
    primary_cta = _clean_str(payload.get("primary_cta"), 80)
    template_direction = _clean_str(payload.get("template_direction"), 80)
    visual_mood = _clean_str(payload.get("visual_mood"), 80)
    beta_mode = _clean_str(payload.get("beta_mode"), 40) or "setup_request"
    schema_version = _clean_str(payload.get("schema_version"), 80) or _ROOMGRAPH_SCHEMA_VERSION

    # Whitelist enum-like fields. Reject unknown values rather than store junk.
    if presence_type and presence_type not in _ALLOWED_BETA_PRESENCE_TYPES:
        return error("validation_error", f"Unsupported presence_type: {presence_type}", 422)
    if primary_purpose and primary_purpose not in _ALLOWED_BETA_PURPOSES:
        return error("validation_error", f"Unsupported primary_purpose: {primary_purpose}", 422)
    if primary_cta and primary_cta not in _ALLOWED_BETA_CTAS:
        return error("validation_error", f"Unsupported primary_cta: {primary_cta}", 422)
    if template_direction and template_direction not in _ALLOWED_BETA_TEMPLATES:
        return error("validation_error", f"Unsupported template_direction: {template_direction}", 422)
    if visual_mood and visual_mood not in _ALLOWED_BETA_MOODS:
        return error("validation_error", f"Unsupported visual_mood: {visual_mood}", 422)
    if beta_mode not in _ALLOWED_BETA_MODES:
        return error("validation_error", f"Unsupported beta_mode: {beta_mode}", 422)
    if schema_version != _ROOMGRAPH_SCHEMA_VERSION:
        return error("validation_error", f"Unsupported schema_version: {schema_version}", 422)

    display_name = _clean_str(payload.get("display_name"), 160)
    if not display_name:
        return error("validation_error", "display_name is required", 422)
    email = _clean_str(payload.get("email"), 180)
    if not email:
        return error("validation_error", "email is required", 422)
    if not _SETUP_EMAIL_RE.match(email):
        return error("validation_error", "email must be a valid email address", 422)

    desired_slug = _clean_str(payload.get("desired_slug"), 160)
    if desired_slug:
        try:
            desired_slug = normalize_slug(desired_slug)
        except PresenceValidationError as exc:
            return _validation_error(exc)

    try:
        services_offerings = _setup_json_value(
            payload.get("services") if "services" in payload else payload.get("offerings")
        )
        links = _setup_json_value(payload.get("links"))
        references = _setup_json_value(payload.get("references") or payload.get("reference_links"))
        presence_dna = _setup_json_object(payload.get("presence_dna"))
        room_graph = _setup_json_object(payload.get("room_graph") or payload.get("roomGraph"))
    except PresenceValidationError as exc:
        return _validation_error(exc)

    customisation = normalize_customisation_selection(payload)
    if not customisation["valid"]:
        return error(
            "validation_error",
            "Unsupported customisation combination.",
            422,
            details={
                "schema_version": MANIFEST_SCHEMA_VERSION,
                "errors": customisation["errors"],
                "correction_hints": [item["hint"] for item in customisation["errors"]],
                "snapshot": customisation["snapshot"],
            },
        )
    resolved_customisation = customisation["resolved"]
    customisation_snapshot = customisation["snapshot"]
    preview_seed = preview_seed_from_selection(resolved_customisation)
    if presence_dna is None:
        presence_dna = preview_seed.get("presence_dna")
    if room_graph is None:
        room_graph = preview_seed.get("room_graph")

    user_id_str, _auth_email = _optional_setup_requester_identity()
    source_origin = (
        _clean_str(payload.get("source_origin"), 300)
        or _clean_str(request.headers.get("Origin"), 300)
        or _clean_str(request.referrer, 300)
    )
    studio_metadata = _setup_studio_metadata(payload, links=links, customisation_snapshot=customisation_snapshot)
    if references and not links:
        links = references
    description = (
        _clean_str(payload.get("description"), 4000)
        or studio_metadata.get("what_they_are_building")
    )

    application = PresenceBetaApplication(
        user_id=user_id_str,
        email=email,
        contact_name=_clean_str(payload.get("contact_name") or payload.get("name"), 160),
        display_name=display_name,
        desired_slug=desired_slug,
        presence_type=presence_type,
        archetype=resolved_customisation["archetype"],
        room_preference=_clean_str(payload.get("room_preference"), 120),
        primary_purpose=primary_purpose,
        primary_cta=primary_cta,
        template_direction=template_direction,
        visual_mood=visual_mood,
        location_label=_clean_str(payload.get("location_label"), 160),
        headline=_clean_str(payload.get("headline"), 280),
        short_bio=_clean_str(payload.get("short_bio"), 4000),
        description=description,
        services_offerings=services_offerings,
        links=links,
        source_origin=source_origin,
        beta_mode=beta_mode,
        status="submitted",
        room_world=resolved_customisation["room_world"],
        selected_room_world=resolved_customisation["room_world"],
        engagement_dynamic=resolved_customisation["engagement_dynamic"],
        motion_profile=resolved_customisation["motion_profile"],
        object_skin_pack=resolved_customisation["object_skin_pack"],
        atmosphere_pack=resolved_customisation["atmosphere_pack"],
        atmosphere=_clean_str(payload.get("atmosphere") or visual_mood, 120) or resolved_customisation["atmosphere_pack"],
        presence_dna=presence_dna,
        room_graph=room_graph,
        schema_version=schema_version,
        customisation_manifest_version=MANIFEST_SCHEMA_VERSION,
        customisation_snapshot=customisation_snapshot,
        presence_status="setup_request",
        notes=_clean_str(payload.get("notes"), 4000),
        lifecycle_audit=[
            {
                "action": "submitted",
                "previous_status": None,
                "new_status": "submitted",
                "actor": {"source": "public_intake", "user_id": user_id_str},
                "note": None,
                "metadata": {"source_origin": source_origin},
                "created_at": now_utc().isoformat(),
            }
        ],
        metadata_json={
            "source_path": _clean_str(payload.get("source_path"), 300),
            "lifecycle_states": sorted(_SETUP_REQUEST_STATUSES),
            "presence_statuses": sorted(_SETUP_PRESENCE_STATUSES),
            "studio_intake": studio_metadata,
        },
    )
    db.session.add(application)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        current_app.logger.exception("PresenceBetaApplication insert failed")
        return error("service_unavailable", "Setup request temporarily unavailable", 503)
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Presence setup request insert failed")
        return error("service_unavailable", "Setup request temporarily unavailable", 503)

    return ok(_serialize_beta_application(application), 201)


@presence_bp.route("/admin/setup-requests", methods=["GET"])
@control_presence_bp.route("/setup-requests", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
@limiter.limit("60 per minute; 300 per hour")
def list_admin_presence_setup_requests():
    status = _clean_str(request.args.get("status"), 40)
    query = _setup_request_query_for_control()
    if status:
        if status not in _SETUP_REQUEST_STATUSES:
            return error("validation_error", "Unsupported setup request status", 422, details={"allowed": sorted(_SETUP_REQUEST_STATUSES)})
        query = query.filter(PresenceBetaApplication.status == status)
    try:
        limit = min(max(int(request.args.get("limit", 50) or 50), 1), 100)
        offset = max(int(request.args.get("offset", 0) or 0), 0)
    except (TypeError, ValueError):
        return error("validation_error", "limit and offset must be integers", 422)
    total = query.count()
    rows = (
        query.order_by(PresenceBetaApplication.created_at.desc(), PresenceBetaApplication.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return ok(
        {
            "items": [_serialize_beta_application(row, include_private=True) for row in rows],
            "total": total,
            "limit": limit,
            "offset": offset,
        }
    )


@presence_bp.route("/admin/setup-requests/<int:request_id>", methods=["GET"])
@control_presence_bp.route("/setup-requests/<int:request_id>", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
@limiter.limit("120 per minute; 600 per hour")
def get_admin_presence_setup_request(request_id):
    application, access_error = _setup_request_by_id_for_control(request_id)
    if access_error:
        return access_error
    return ok(_serialize_beta_application(application, include_private=True))


@presence_bp.route("/admin/setup-requests/<int:request_id>", methods=["PATCH"])
@control_presence_bp.route("/setup-requests/<int:request_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.node.update"])
@limiter.limit("60 per minute; 300 per hour")
def update_admin_presence_setup_request(request_id):
    application, access_error = _setup_request_by_id_for_control(request_id)
    if access_error:
        return access_error
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return error("validation_error", "JSON object payload is required", 422)
    previous_status = application.status
    requested_status = _clean_str(data.get("status"), 40)
    if requested_status:
        if requested_status not in _SETUP_REQUEST_STATUSES:
            return error("validation_error", "Unsupported setup request status", 422, details={"allowed": sorted(_SETUP_REQUEST_STATUSES)})
        if requested_status == "published":
            return error("validation_error", "Use the publish action to publish a setup request.", 422)
        if requested_status == "preview_ready" and not application.presence_node_id:
            return error("validation_error", "Use create-preview before marking a setup request preview_ready.", 422)
        application.status = requested_status
        if requested_status == "archived":
            application.presence_status = "archived"
        elif requested_status in {"submitted", "reviewing", "needs_assets"}:
            application.presence_status = "setup_request"
        elif requested_status in {"preview_ready", "approved"}:
            application.presence_status = "preview"
    note = _clean_str(data.get("internal_notes") or data.get("note"), 4000)
    if note is not None:
        application.internal_notes = note
    _append_setup_request_audit(
        application,
        action="status_updated" if requested_status else "notes_updated",
        previous_status=previous_status,
        new_status=application.status,
        note=_clean_str(data.get("reason") or data.get("note"), 1200),
    )
    db.session.commit()
    return ok(_serialize_beta_application(application, include_private=True))


@presence_bp.route("/admin/setup-requests/<int:request_id>/create-preview", methods=["POST"])
@control_presence_bp.route("/setup-requests/<int:request_id>/create-preview", methods=["POST"])
@control_plane_required(scopes=["presence.node.create"])
@limiter.limit("30 per minute; 120 per hour")
def create_admin_presence_setup_preview(request_id):
    application, access_error = _setup_request_by_id_for_control(request_id)
    if access_error:
        return access_error
    if application.status == "archived":
        return error("validation_error", "Archived setup requests cannot create previews.", 422)
    if application.status == "published":
        return error("validation_error", "Published setup requests already have a public Presence.", 422)

    previous_status = application.status
    preview_seed = preview_seed_from_setup_request(application)
    if preview_seed.get("needs_review"):
        application.status = "needs_assets"
        application.presence_status = "setup_request"
        _append_setup_request_audit(
            application,
            action="preview_blocked",
            previous_status=previous_status,
            new_status=application.status,
            note="Stored customisation snapshot could not be converted safely.",
            metadata={"errors": preview_seed.get("errors") or []},
        )
        db.session.commit()
        return error("validation_error", "Stored customisation snapshot needs review before preview.", 422, details=preview_seed)

    actor = get_current_user()
    node = PresenceNode.query.get(application.presence_node_id) if application.presence_node_id else None
    if node and node.status == "published":
        return error("validation_error", "Published preview nodes cannot be regenerated here.", 422)

    payload = _preview_node_payload(application, preview_seed)
    try:
        if node:
            update_presence_node(node, payload)
        else:
            node = create_presence_node(payload, actor=actor)
        node.status = "draft"
        node.visibility = "private"
        node.public_status = "private"
        application.presence_node_id = node.id
        application.presence_dna = preview_seed.get("presence_dna")
        application.room_graph = preview_seed.get("room_graph")
        application.status = "preview_ready"
        application.presence_status = "preview"
        _ensure_setup_preview_token(application)
        _append_setup_request_audit(
            application,
            action="preview_created",
            previous_status=previous_status,
            new_status=application.status,
            note=_clean_str((request.get_json(silent=True) or {}).get("note"), 1200),
            metadata={"presence_node_id": node.id, "preview_token_created": bool(application.preview_token)},
        )
        db.session.commit()
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence setup preview creation failed")
        db.session.rollback()
        return error("service_unavailable", "Preview creation temporarily unavailable.", 503)

    return ok(
        {
            "setup_request": _serialize_beta_application(application, include_private=True),
            "preview": _serialize_setup_preview(application, node),
        },
        201,
    )


@presence_bp.route("/preview/<string:preview_token>", methods=["GET"])
@limiter.limit("120 per minute; 600 per hour")
def get_presence_setup_preview(preview_token):
    token = _clean_str(preview_token, 120)
    if not token:
        return error("not_found", "Preview not found", 404)
    application = PresenceBetaApplication.query.filter_by(preview_token=token).first()
    if not application or application.status == "archived":
        return error("not_found", "Preview not found", 404)
    node = PresenceNode.query.get(application.presence_node_id) if application.presence_node_id else None
    if not node:
        return error("not_found", "Preview not found", 404)
    return ok(_serialize_setup_preview(application, node))


@presence_bp.route("/admin/presences/<int:node_id>/preview", methods=["GET"])
@control_presence_bp.route("/presences/<int:node_id>/preview", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
@limiter.limit("120 per minute; 600 per hour")
def get_admin_presence_preview_by_node(node_id):
    application = _setup_request_query_for_control().filter(PresenceBetaApplication.presence_node_id == node_id).first()
    if not application:
        return error("not_found", "Preview Presence not found", 404)
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Preview Presence not found", 404)
    return ok(_serialize_setup_preview(application, node))


@presence_bp.route("/admin/setup-requests/<int:request_id>/publish", methods=["POST"])
@control_presence_bp.route("/setup-requests/<int:request_id>/publish", methods=["POST"])
@control_plane_required(scopes=["presence.node.publish"])
@limiter.limit("30 per minute; 120 per hour")
def publish_admin_presence_setup_request(request_id):
    application, access_error = _setup_request_by_id_for_control(request_id)
    if access_error:
        return access_error
    if application.status not in {"preview_ready", "approved"}:
        return error(
            "validation_error",
            "Setup request must be preview_ready or approved before publishing.",
            422,
            details={"current_status": application.status},
        )
    node = PresenceNode.query.get(application.presence_node_id) if application.presence_node_id else None
    if not node:
        return error("validation_error", "A private preview Presence must exist before publishing.", 422)
    preview_seed = preview_seed_from_setup_request(application)
    if preview_seed.get("needs_review"):
        return error("validation_error", "Stored customisation snapshot needs review before publishing.", 422, details=preview_seed)

    previous_status = application.status
    try:
        node.visibility = "public"
        node.public_status = "public"
        publish_presence_node(node)
        application.status = "published"
        application.presence_status = "published"
        _append_setup_request_audit(
            application,
            action="published",
            previous_status=previous_status,
            new_status=application.status,
            note=_clean_str((request.get_json(silent=True) or {}).get("note"), 1200),
            metadata={"presence_node_id": node.id, "public_url": public_url_for_node(node)},
        )
        db.session.commit()
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence setup publish failed")
        db.session.rollback()
        return error("service_unavailable", "Publish temporarily unavailable.", 503)
    return ok(
        {
            "setup_request": _serialize_beta_application(application, include_private=True),
            "public": {
                "presence_node_id": node.id,
                "slug": node.slug,
                "public_url": public_url_for_node(node),
                "status": node.status,
                "visibility": node.visibility,
                "public_status": node.public_status,
            },
        }
    )


@presence_bp.route("/admin/setup-requests/<int:request_id>/archive", methods=["POST"])
@control_presence_bp.route("/setup-requests/<int:request_id>/archive", methods=["POST"])
@control_plane_required(scopes=["presence.node.archive"])
@limiter.limit("30 per minute; 120 per hour")
def archive_admin_presence_setup_request(request_id):
    application, access_error = _setup_request_by_id_for_control(request_id)
    if access_error:
        return access_error
    data = request.get_json(silent=True) or {}
    previous_status = application.status
    node = PresenceNode.query.get(application.presence_node_id) if application.presence_node_id else None
    try:
        if node and bool(data.get("unpublish_presence", True)):
            transition_presence_node(node, "archived")
        application.status = "archived"
        application.presence_status = "archived"
        _append_setup_request_audit(
            application,
            action="archived",
            previous_status=previous_status,
            new_status=application.status,
            note=_clean_str(data.get("reason") or data.get("note"), 1200),
            metadata={"presence_node_id": getattr(node, "id", None), "presence_archived": bool(node and data.get("unpublish_presence", True))},
        )
        db.session.commit()
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except Exception:
        current_app.logger.exception("Presence setup archive failed")
        db.session.rollback()
        return error("service_unavailable", "Archive temporarily unavailable.", 503)
    return ok(_serialize_beta_application(application, include_private=True))


@presence_bp.route("/public/<string:slug>/vcard", methods=["GET"])
@limiter.limit("120 per hour")
def get_public_presence_vcard(slug):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    try:
        record_presence_event(node, "vcard_downloaded", metadata={"source": "public_route"}, anonymous_session_id=request.args.get("sid"))
        db.session.commit()
    except Exception:
        db.session.rollback()
    return Response(
        presence_vcard(node),
        mimetype="text/vcard",
        headers={"Content-Disposition": f'attachment; filename="{normalize_slug(node.slug)}.vcf"'},
    )


@presence_bp.route("/public/<string:slug>/qr", methods=["GET"])
@limiter.limit("120 per hour")
def get_public_presence_qr(slug):
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    try:
        record_presence_event(node, "qr_viewed", metadata={"source": "public_route"}, anonymous_session_id=request.args.get("sid"))
        db.session.commit()
    except Exception:
        db.session.rollback()
    return Response(
        pseudo_qr_svg(node),
        mimetype="image/svg+xml",
    )


@presence_bp.route("/analytics/event", methods=["POST"])
@limiter.limit("120 per minute")
def capture_presence_analytics_event():
    data = request.get_json(silent=True) or {}
    event_type = str(data.get("event_type") or "").strip()
    if event_type not in PRESENCE_ANALYTICS_EVENTS:
        return error("validation_error", "Unsupported analytics event type", 400)
    slug = normalize_slug(data.get("slug"))
    node = public_presence_node_by_slug(slug)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    record_presence_event(
        node,
        event_type,
        metadata=data.get("metadata") if isinstance(data.get("metadata"), dict) else {},
        anonymous_session_id=data.get("anonymous_session_id"),
    )
    db.session.commit()
    return ok({"captured": True})


@control_presence_bp.route("/nodes", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_nodes():
    query = _presence_query_for_control()
    status = request.args.get("status")
    if status:
        query = query.filter(PresenceNode.status == status)
    node_type = request.args.get("node_type") or request.args.get("type")
    if node_type:
        query = query.filter(PresenceNode.node_type == node_type)
    display_mode = request.args.get("display_mode")
    if display_mode:
        query = query.filter(PresenceNode.display_mode == display_mode)
    tenant_id = request.args.get("tenant_id", type=int)
    if tenant_id:
        query = query.filter(PresenceNode.tenant_id == tenant_id)
    organisation_id = request.args.get("organisation_id", type=int)
    if organisation_id:
        query = query.filter(PresenceNode.organisation_id == organisation_id)
    owner_user_id = request.args.get("owner_user_id", type=int)
    if owner_user_id:
        query = query.filter(PresenceNode.owner_user_id == owner_user_id)
    template_id = request.args.get("template_id", type=int)
    if template_id:
        query = query.filter(PresenceNode.template_id == template_id)

    nodes = query.order_by(PresenceNode.updated_at.desc(), PresenceNode.id.desc()).limit(200).all()
    return ok([serialize_presence_node(node, include_children=False, include_admin=True) for node in nodes])


@control_presence_bp.route("/nodes", methods=["POST"])
@control_plane_required(scopes=["presence.node.create"])
def create_control_presence_node():
    data = request.get_json(silent=True) or {}
    scope_error = _require_payload_tenant_scope(data)
    if scope_error:
        return scope_error
    actor = get_current_user()
    try:
        node = create_presence_node(data, actor=actor)
        db.session.commit()
        log_control_event("presence.node.create", getattr(actor, "id", None), "presence_node", str(node.id), {"slug": node.slug})
        return ok(serialize_presence_node(node, include_admin=True), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "Presence Node slug already exists", 409)


@control_presence_bp.route("/nodes/<int:node_id>", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def get_control_presence_node(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    return ok(
        {
            **serialize_presence_node(node, include_admin=True),
            "analytics": analytics_summary(node),
        }
    )


@control_presence_bp.route("/nodes/<int:node_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.node.update"])
def update_control_presence_node(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    data = request.get_json(silent=True) or {}
    if "tenant_id" in data:
        scope_error = _require_payload_tenant_scope(data)
        if scope_error:
            return scope_error
    actor = get_current_user()
    try:
        update_presence_node(node, data)
        db.session.commit()
        log_control_event("presence.node.update", getattr(actor, "id", None), "presence_node", str(node.id), {"slug": node.slug})
        return ok(serialize_presence_node(node, include_admin=True))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "Presence Node slug already exists", 409)


@control_presence_bp.route("/nodes/<int:node_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.node.delete"])
def delete_control_presence_node(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    transition_presence_node(node, "archived")
    db.session.commit()
    log_control_event("presence.node.delete", getattr(actor, "id", None), "presence_node", str(node.id), {"slug": node.slug})
    return ok(serialize_presence_node(node, include_admin=True))


@control_presence_bp.route("/nodes/<int:node_id>/publish", methods=["POST"])
@control_plane_required(scopes=["presence.node.publish"])
def publish_control_presence_node(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    publish_presence_node(node)
    db.session.commit()
    log_control_event("presence.node.publish", getattr(actor, "id", None), "presence_node", str(node.id), {"slug": node.slug})
    return ok(serialize_presence_node(node, include_admin=True))


def _status_transition_route(node_id: int, status: str, action: str):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    transition_presence_node(node, status)
    db.session.commit()
    log_control_event(action, getattr(actor, "id", None), "presence_node", str(node.id), {"slug": node.slug, "status": status})
    return ok(serialize_presence_node(node, include_admin=True))


@control_presence_bp.route("/nodes/<int:node_id>/unpublish", methods=["POST"])
@control_plane_required(scopes=["presence.node.publish"])
def unpublish_control_presence_node(node_id):
    return _status_transition_route(node_id, "unpublished", "presence.node.unpublish")


@control_presence_bp.route("/nodes/<int:node_id>/suspend", methods=["POST"])
@control_plane_required(scopes=["presence.node.suspend"])
def suspend_control_presence_node(node_id):
    return _status_transition_route(node_id, "suspended", "presence.node.suspend")


@control_presence_bp.route("/nodes/<int:node_id>/archive", methods=["POST"])
@control_plane_required(scopes=["presence.node.archive"])
def archive_control_presence_node(node_id):
    return _status_transition_route(node_id, "archived", "presence.node.archive")


@control_presence_bp.route("/nodes/<int:node_id>/enquiries", methods=["GET"])
@control_plane_required(scopes=["presence.enquiry.read"])
def list_control_presence_enquiries(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    query = PresenceEnquiry.query.filter_by(node_id=node.id)
    status = request.args.get("status")
    if status:
        query = query.filter(PresenceEnquiry.status == status)
    enquiry_type = request.args.get("enquiry_type")
    if enquiry_type:
        query = query.filter(PresenceEnquiry.enquiry_type == enquiry_type)
    enquiries = query.order_by(PresenceEnquiry.created_at.desc()).limit(200).all()
    return ok([serialize_enquiry(item) for item in enquiries])


@control_presence_bp.route("/enquiries/<int:enquiry_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.enquiry.update"])
def update_control_presence_enquiry(enquiry_id):
    enquiry = PresenceEnquiry.query.get(enquiry_id)
    if not enquiry:
        return error("not_found", "Presence enquiry not found", 404)
    node = PresenceNode.query.get(enquiry.node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_enquiry_status(enquiry, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event(
            "presence.enquiry.update",
            getattr(actor, "id", None),
            "presence_enquiry",
            str(enquiry.id),
            {"status": enquiry.status, "node_id": node.id},
        )
        return ok(serialize_enquiry(enquiry))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/collections", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_collections(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    collections = PresenceCollection.query.filter_by(node_id=node.id).order_by(PresenceCollection.sort_order.asc(), PresenceCollection.id.asc()).all()
    return ok([serialize_collection(item, include_admin=True) for item in collections])


@control_presence_bp.route("/nodes/<int:node_id>/collections", methods=["POST"])
@control_plane_required(scopes=["presence.collection.manage"])
def create_control_presence_collection(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        collection = create_presence_collection(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.collection.create", getattr(actor, "id", None), "presence_collection", str(collection.id), {"node_id": node.id})
        return ok(serialize_collection(collection, include_admin=True), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/collections/<int:collection_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.collection.manage"])
def update_control_presence_collection(collection_id):
    collection = PresenceCollection.query.get(collection_id)
    if not collection:
        return error("not_found", "Presence collection not found", 404)
    node = PresenceNode.query.get(collection.node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_collection(collection, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.collection.update", getattr(actor, "id", None), "presence_collection", str(collection.id), {"node_id": node.id})
        return ok(serialize_collection(collection, include_admin=True))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/collections/<int:collection_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.collection.manage"])
def delete_control_presence_collection(collection_id):
    collection = PresenceCollection.query.get(collection_id)
    if not collection:
        return error("not_found", "Presence collection not found", 404)
    node = PresenceNode.query.get(collection.node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    PresenceWork.query.filter_by(collection_id=collection.id).update({"collection_id": None})
    db.session.delete(collection)
    db.session.commit()
    log_control_event("presence.collection.delete", getattr(actor, "id", None), "presence_collection", str(collection_id), {"node_id": node.id})
    return ok({"deleted": True, "id": collection_id})


@control_presence_bp.route("/nodes/<int:node_id>/works", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_works(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    works = PresenceWork.query.filter_by(node_id=node.id).order_by(PresenceWork.sort_order.asc(), PresenceWork.id.asc()).all()
    return ok([serialize_work(item) for item in works])


@control_presence_bp.route("/nodes/<int:node_id>/works", methods=["POST"])
@control_plane_required(scopes=["presence.work.manage"])
def create_control_presence_work(node_id):
    node = PresenceNode.query.get(node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        work = create_presence_work(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.work.create", getattr(actor, "id", None), "presence_work", str(work.id), {"node_id": node.id})
        return ok(serialize_work(work), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "Presence work slug already exists for this node", 409)


@control_presence_bp.route("/works/<int:work_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.work.manage"])
def update_control_presence_work(work_id):
    work = PresenceWork.query.get(work_id)
    if not work:
        return error("not_found", "Presence work not found", 404)
    node = PresenceNode.query.get(work.node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_work(work, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.work.update", getattr(actor, "id", None), "presence_work", str(work.id), {"node_id": node.id})
        return ok(serialize_work(work))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "Presence work slug already exists for this node", 409)


@control_presence_bp.route("/works/<int:work_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.work.manage"])
def delete_control_presence_work(work_id):
    work = PresenceWork.query.get(work_id)
    if not work:
        return error("not_found", "Presence work not found", 404)
    node = PresenceNode.query.get(work.node_id)
    if not node:
        return error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return access_error
    actor = get_current_user()
    db.session.delete(work)
    db.session.commit()
    log_control_event("presence.work.delete", getattr(actor, "id", None), "presence_work", str(work_id), {"node_id": node.id})
    return ok({"deleted": True, "id": work_id})


def _control_node_by_id(node_id: int):
    node = PresenceNode.query.get(node_id)
    if not node:
        return None, error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return None, access_error
    return node, None


def _resource_node(resource, label: str):
    if not resource:
        return None, error("not_found", f"{label} not found", 404)
    node = PresenceNode.query.get(resource.node_id)
    if not node:
        return None, error("not_found", "Presence Node not found", 404)
    access_error = _require_node_control_access(node)
    if access_error:
        return None, access_error
    return node, None


@control_presence_bp.route("/nodes/<int:node_id>/services", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_services(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    rows = PresenceService.query.filter_by(node_id=node.id).order_by(PresenceService.sort_order.asc(), PresenceService.id.asc()).all()
    return ok([serialize_service(item) for item in rows])


@control_presence_bp.route("/nodes/<int:node_id>/services", methods=["POST"])
@control_plane_required(scopes=["presence.service.manage"])
def create_control_presence_service(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        item = create_presence_service(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.service.create", getattr(actor, "id", None), "presence_service", str(item.id), {"node_id": node.id})
        return ok(serialize_service(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/services/<int:service_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.service.manage"])
def update_control_presence_service(service_id):
    item = PresenceService.query.get(service_id)
    node, access_error = _resource_node(item, "Presence service")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_service(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.service.update", getattr(actor, "id", None), "presence_service", str(item.id), {"node_id": node.id})
        return ok(serialize_service(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/services/<int:service_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.service.manage"])
def delete_control_presence_service(service_id):
    item = PresenceService.query.get(service_id)
    node, access_error = _resource_node(item, "Presence service")
    if access_error:
        return access_error
    actor = get_current_user()
    db.session.delete(item)
    db.session.commit()
    log_control_event("presence.service.delete", getattr(actor, "id", None), "presence_service", str(service_id), {"node_id": node.id})
    return ok({"deleted": True, "id": service_id})


@control_presence_bp.route("/nodes/<int:node_id>/proof", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_proof(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    rows = PresenceProofItem.query.filter_by(node_id=node.id).order_by(PresenceProofItem.sort_order.asc(), PresenceProofItem.id.asc()).all()
    return ok([serialize_proof_item(item) for item in rows])


@control_presence_bp.route("/nodes/<int:node_id>/proof", methods=["POST"])
@control_plane_required(scopes=["presence.proof.manage"])
def create_control_presence_proof(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        item = create_presence_proof_item(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.proof.create", getattr(actor, "id", None), "presence_proof_item", str(item.id), {"node_id": node.id})
        return ok(serialize_proof_item(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/proof/<int:proof_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.proof.manage"])
def update_control_presence_proof(proof_id):
    item = PresenceProofItem.query.get(proof_id)
    node, access_error = _resource_node(item, "Presence proof item")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_proof_item(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.proof.update", getattr(actor, "id", None), "presence_proof_item", str(item.id), {"node_id": node.id})
        return ok(serialize_proof_item(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/proof/<int:proof_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.proof.manage"])
def delete_control_presence_proof(proof_id):
    item = PresenceProofItem.query.get(proof_id)
    node, access_error = _resource_node(item, "Presence proof item")
    if access_error:
        return access_error
    actor = get_current_user()
    db.session.delete(item)
    db.session.commit()
    log_control_event("presence.proof.delete", getattr(actor, "id", None), "presence_proof_item", str(proof_id), {"node_id": node.id})
    return ok({"deleted": True, "id": proof_id})


@control_presence_bp.route("/nodes/<int:node_id>/procurement", methods=["GET", "POST", "PATCH"])
@control_plane_required(scopes=["presence.procurement.manage"])
def manage_control_presence_procurement(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    if request.method == "GET":
        profile = PresenceProcurementProfile.query.filter_by(node_id=node.id).first()
        return ok(serialize_procurement_profile(profile) if profile else None)
    actor = get_current_user()
    try:
        profile = upsert_procurement_profile(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.procurement.upsert", getattr(actor, "id", None), "presence_procurement_profile", str(profile.id), {"node_id": node.id})
        return ok(serialize_procurement_profile(profile), 201 if request.method == "POST" else 200)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/nfc-tags", methods=["GET"])
@control_plane_required(scopes=["presence.connection.read"])
def list_control_presence_nfc_tags(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    rows = PresenceNfcTag.query.filter_by(node_id=node.id).order_by(PresenceNfcTag.created_at.desc(), PresenceNfcTag.id.desc()).all()
    return ok([serialize_nfc_tag(item) for item in rows])


@control_presence_bp.route("/nodes/<int:node_id>/nfc-tags", methods=["POST"])
@control_plane_required(scopes=["presence.nfc.manage"])
def create_control_presence_nfc_tag(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        item = create_presence_nfc_tag(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.nfc.create", getattr(actor, "id", None), "presence_nfc_tag", str(item.id), {"node_id": node.id})
        return ok(serialize_nfc_tag(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "NFC source code already exists for this node", 409)


@control_presence_bp.route("/nfc-tags/<int:tag_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.nfc.manage"])
def update_control_presence_nfc_tag(tag_id):
    item = PresenceNfcTag.query.get(tag_id)
    node, access_error = _resource_node(item, "Presence NFC tag")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_nfc_tag(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.nfc.update", getattr(actor, "id", None), "presence_nfc_tag", str(item.id), {"node_id": node.id})
        return ok(serialize_nfc_tag(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
    except IntegrityError:
        db.session.rollback()
        return error("conflict", "NFC source code already exists for this node", 409)


@control_presence_bp.route("/nfc-tags/<int:tag_id>", methods=["DELETE"])
@control_plane_required(scopes=["presence.nfc.manage"])
def delete_control_presence_nfc_tag(tag_id):
    item = PresenceNfcTag.query.get(tag_id)
    node, access_error = _resource_node(item, "Presence NFC tag")
    if access_error:
        return access_error
    actor = get_current_user()
    item.is_active = False
    db.session.commit()
    log_control_event("presence.nfc.deactivate", getattr(actor, "id", None), "presence_nfc_tag", str(tag_id), {"node_id": node.id})
    return ok(serialize_nfc_tag(item))


@control_presence_bp.route("/nodes/<int:node_id>/connections", methods=["GET"])
@control_plane_required(scopes=["presence.connection.read"])
def list_control_presence_connections(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    status = request.args.get("status")
    query = PresenceConnection.query.filter_by(node_id=node.id)
    if status:
        query = query.filter(PresenceConnection.status == status)
    rows = query.order_by(PresenceConnection.last_interaction_at.desc(), PresenceConnection.id.desc()).limit(200).all()
    return ok([serialize_connection(item) for item in rows])


@control_presence_bp.route("/nodes/<int:node_id>/connections", methods=["POST"])
@control_plane_required(scopes=["presence.connection.update"])
def create_control_presence_connection(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        item = create_presence_connection(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.connection.create", getattr(actor, "id", None), "presence_connection", str(item.id), {"node_id": node.id})
        return ok(serialize_connection(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/connections/<int:connection_id>", methods=["GET"])
@control_plane_required(scopes=["presence.connection.read"])
def get_control_presence_connection(connection_id):
    item = PresenceConnection.query.get(connection_id)
    node, access_error = _resource_node(item, "Presence connection")
    if access_error:
        return access_error
    return ok(serialize_connection(item, include_interactions=True))


@control_presence_bp.route("/connections/<int:connection_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.connection.update"])
def update_control_presence_connection(connection_id):
    item = PresenceConnection.query.get(connection_id)
    node, access_error = _resource_node(item, "Presence connection")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_connection(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.connection.update", getattr(actor, "id", None), "presence_connection", str(item.id), {"node_id": node.id})
        return ok(serialize_connection(item, include_interactions=True))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/connections/<int:connection_id>/interactions", methods=["POST"])
@control_plane_required(scopes=["presence.connection.update"])
def create_control_presence_connection_interaction(connection_id):
    connection = PresenceConnection.query.get(connection_id)
    node, access_error = _resource_node(connection, "Presence connection")
    if access_error:
        return access_error
    actor = get_current_user()
    data = request.get_json(silent=True) or {}
    try:
        item = create_presence_interaction(
            node,
            data.get("interaction_type") or "manual_note",
            connection_id=connection.id,
            source_type=data.get("source_type") or connection.source_type,
            source_tag_id=data.get("source_tag_id") or connection.source_tag_id,
            metadata=data.get("metadata") if isinstance(data.get("metadata"), dict) else {},
        )
        db.session.commit()
        log_control_event("presence.interaction.create", getattr(actor, "id", None), "presence_interaction", str(item.id), {"node_id": node.id})
        return ok(serialize_interaction(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/quotes", methods=["GET", "POST"])
@control_plane_required(scopes=["presence.quote.manage"])
def list_or_create_control_presence_quotes(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    if request.method == "GET":
        rows = PresenceQuote.query.filter_by(node_id=node.id).order_by(PresenceQuote.updated_at.desc(), PresenceQuote.id.desc()).limit(200).all()
        return ok([serialize_quote(item) for item in rows])
    actor = get_current_user()
    try:
        item = create_presence_quote(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.quote.create", getattr(actor, "id", None), "presence_quote", str(item.id), {"node_id": node.id})
        return ok(serialize_quote(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/quotes/<int:quote_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.quote.manage"])
def update_control_presence_quote(quote_id):
    item = PresenceQuote.query.get(quote_id)
    node, access_error = _resource_node(item, "Presence quote")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_quote(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.quote.update", getattr(actor, "id", None), "presence_quote", str(item.id), {"node_id": node.id, "status": item.status})
        return ok(serialize_quote(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/quotes/<int:quote_id>/variations", methods=["GET", "POST"])
@control_plane_required(scopes=["presence.variation.manage"])
def list_or_create_control_presence_quote_variations(quote_id):
    quote = PresenceQuote.query.get(quote_id)
    node, access_error = _resource_node(quote, "Presence quote")
    if access_error:
        return access_error
    if request.method == "GET":
        rows = PresenceVariation.query.filter_by(quote_id=quote.id, node_id=node.id).order_by(PresenceVariation.updated_at.desc(), PresenceVariation.id.desc()).all()
        return ok([serialize_variation(item) for item in rows])
    actor = get_current_user()
    try:
        item = create_presence_variation(node, {**(request.get_json(silent=True) or {}), "quote_id": quote.id})
        db.session.commit()
        log_control_event("presence.variation.create", getattr(actor, "id", None), "presence_variation", str(item.id), {"node_id": node.id})
        return ok(serialize_variation(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/variations", methods=["GET"])
@control_plane_required(scopes=["presence.variation.manage"])
def list_control_presence_node_variations(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    rows = PresenceVariation.query.filter_by(node_id=node.id).order_by(PresenceVariation.updated_at.desc(), PresenceVariation.id.desc()).limit(200).all()
    return ok([serialize_variation(item) for item in rows])


@control_presence_bp.route("/variations/<int:variation_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.variation.manage"])
def update_control_presence_variation(variation_id):
    item = PresenceVariation.query.get(variation_id)
    node, access_error = _resource_node(item, "Presence variation")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_variation(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.variation.update", getattr(actor, "id", None), "presence_variation", str(item.id), {"node_id": node.id, "status": item.status})
        return ok(serialize_variation(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/invoice-support", methods=["GET", "POST"])
@control_plane_required(scopes=["presence.quote.manage"])
def list_or_create_control_presence_invoice_support(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    if request.method == "GET":
        rows = PresenceInvoiceSupport.query.filter_by(node_id=node.id).order_by(PresenceInvoiceSupport.updated_at.desc(), PresenceInvoiceSupport.id.desc()).limit(200).all()
        return ok([serialize_invoice_support(item) for item in rows])
    actor = get_current_user()
    try:
        item = create_presence_invoice_support(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.invoice_support.create", getattr(actor, "id", None), "presence_invoice_support", str(item.id), {"node_id": node.id})
        return ok(serialize_invoice_support(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/invoice-support/<int:invoice_support_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.quote.manage"])
def update_control_presence_invoice_support(invoice_support_id):
    item = PresenceInvoiceSupport.query.get(invoice_support_id)
    node, access_error = _resource_node(item, "Presence invoice support record")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_invoice_support(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.invoice_support.update", getattr(actor, "id", None), "presence_invoice_support", str(item.id), {"node_id": node.id})
        return ok(serialize_invoice_support(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/nodes/<int:node_id>/handovers", methods=["GET", "POST"])
@control_plane_required(scopes=["presence.handover.manage"])
def list_or_create_control_presence_handovers(node_id):
    node, access_error = _control_node_by_id(node_id)
    if access_error:
        return access_error
    if request.method == "GET":
        rows = PresenceWorkHandover.query.filter_by(node_id=node.id).order_by(PresenceWorkHandover.updated_at.desc(), PresenceWorkHandover.id.desc()).limit(200).all()
        return ok([serialize_handover(item) for item in rows])
    actor = get_current_user()
    try:
        item = create_presence_handover(node, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.handover.create", getattr(actor, "id", None), "presence_handover", str(item.id), {"node_id": node.id})
        return ok(serialize_handover(item), 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/handovers/<int:handover_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.handover.manage"])
def update_control_presence_handover(handover_id):
    item = PresenceWorkHandover.query.get(handover_id)
    node, access_error = _resource_node(item, "Presence handover")
    if access_error:
        return access_error
    actor = get_current_user()
    try:
        update_presence_handover(item, request.get_json(silent=True) or {})
        db.session.commit()
        log_control_event("presence.handover.update", getattr(actor, "id", None), "presence_handover", str(item.id), {"node_id": node.id})
        return ok(serialize_handover(item))
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/templates", methods=["GET"])
@control_plane_required(scopes=["presence.node.read"])
def list_control_presence_templates():
    seed_presence_templates()
    db.session.commit()
    templates = PresenceTemplate.query.order_by(PresenceTemplate.is_premium, PresenceTemplate.name).all()
    return ok(
        [
            {
                "id": template.id,
                "name": template.name,
                "description": template.description,
                "node_type": template.node_type,
                "display_mode": template.display_mode,
                "preview_image_url": template.preview_image_url,
                "theme_schema": template.theme_schema or {},
                "layout_schema": template.layout_schema or {},
                "section_schema": template.section_schema or {},
                "supports_landing_portal": bool(template.supports_landing_portal),
                "supports_collections": bool(template.supports_collections),
                "supports_business_functions": bool(template.supports_business_functions),
                "supports_tradie_functions": bool(template.supports_tradie_functions),
                "supports_professional_contract": bool(template.supports_professional_contract),
                "is_active": bool(template.is_active),
                "is_premium": bool(template.is_premium),
                "created_at": template.created_at.isoformat() if template.created_at else None,
                "updated_at": template.updated_at.isoformat() if template.updated_at else None,
            }
            for template in templates
        ]
    )


def _template_payload_from_request(data: dict, *, partial: bool = False):
    if not partial and not str(data.get("name") or "").strip():
        raise PresenceValidationError("name is required")
    payload = {}
    for key in ("name", "description", "node_type", "display_mode", "preview_image_url"):
        if key in data:
            payload[key] = str(data.get(key) or "").strip() or None
    if payload.get("node_type") and payload["node_type"] not in {
        "practitioner",
        "artist",
        "creative",
        "founder",
        "consultant",
        "fractional_executive",
        "advisor",
        "tradie",
        "field_service",
        "venue",
        "organisation",
        "project",
        "event_organiser",
        "community_worker",
        "coach",
        "custom",
    }:
        raise PresenceValidationError("Unsupported template node_type")
    if payload.get("display_mode") and payload["display_mode"] not in {
        "profile_card",
        "opportunity_profile",
        "premium_profile",
        "professional_contract",
        "artist_gallery",
        "minimal_portal",
        "gallery_portal",
        "practitioner_profile",
        "tradie_profile",
        "field_service_profile",
        "venue_profile",
        "organisation_profile",
        "white_label_network_entry",
    }:
        raise PresenceValidationError("Unsupported template display_mode")
    for key in ("theme_schema", "layout_schema", "section_schema"):
        if key in data:
            payload[key] = data.get(key) if isinstance(data.get(key), dict) else {}
    for key in (
        "is_active",
        "is_premium",
        "supports_landing_portal",
        "supports_collections",
        "supports_business_functions",
        "supports_tradie_functions",
        "supports_professional_contract",
    ):
        if key in data:
            payload[key] = bool(data.get(key))
    return payload


@control_presence_bp.route("/templates", methods=["POST"])
@control_plane_required(scopes=["presence.template.manage"])
def create_control_presence_template():
    actor = get_current_user()
    try:
        payload = _template_payload_from_request(request.get_json(silent=True) or {})
        template = PresenceTemplate(**payload)
        db.session.add(template)
        db.session.commit()
        log_control_event("presence.template.create", getattr(actor, "id", None), "presence_template", str(template.id), {})
        return ok({"id": template.id, **payload}, 201)
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)


@control_presence_bp.route("/templates/<int:template_id>", methods=["PATCH"])
@control_plane_required(scopes=["presence.template.manage"])
def update_control_presence_template(template_id):
    template = PresenceTemplate.query.get(template_id)
    if not template:
        return error("not_found", "Presence template not found", 404)
    actor = get_current_user()
    try:
        payload = _template_payload_from_request(request.get_json(silent=True) or {}, partial=True)
        for key, value in payload.items():
            setattr(template, key, value)
        db.session.commit()
        log_control_event("presence.template.update", getattr(actor, "id", None), "presence_template", str(template.id), {})
        return ok(
            {
                "id": template.id,
                "name": template.name,
                "description": template.description,
                "node_type": template.node_type,
                "display_mode": template.display_mode,
                "preview_image_url": template.preview_image_url,
                "theme_schema": template.theme_schema or {},
                "layout_schema": template.layout_schema or {},
                "section_schema": template.section_schema or {},
                "supports_landing_portal": bool(template.supports_landing_portal),
                "supports_collections": bool(template.supports_collections),
                "supports_business_functions": bool(template.supports_business_functions),
                "supports_tradie_functions": bool(template.supports_tradie_functions),
                "supports_professional_contract": bool(template.supports_professional_contract),
                "is_active": bool(template.is_active),
                "is_premium": bool(template.is_premium),
            }
        )
    except PresenceValidationError as exc:
        db.session.rollback()
        return _validation_error(exc)
