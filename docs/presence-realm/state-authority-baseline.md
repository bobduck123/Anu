# World state authority baseline

Reviewed against ANU `1a65f0df2a6f73038386054a11ba179dbb4fd6ec` on 12 December 2026. The November [shared-object specification](C:/Dev/artifacts/presence-world-vertical-slice-2026-11-20/SPEC.md) describes a proposed Falak integration. It contains no deployed world-object service or independent acceptance evidence.

| Question | Owning source and observation |
|---|---|
| How does Presence receive an existing identity? | `presence-app/components/studio/ownerSession.ts` reads an existing Supabase access token. `flora-fauna/backend/app/api/profiles.py` returns the authenticated ANU user ID from `GET /api/profiles/me`. |
| How can an installed lot verify an owner? | `flora-fauna/backend/app/api/presence_owner.py` applies `alpha_jwt_required` and `_require_owner_node_access` to `GET /api/presence/owner/nodes/<id>`. The authoritative node ID must be in operator configuration. Only the numeric identity and allow/deny outcome should reach the runtime. |
| What does the Falak session resolve? | `services/impact-service/src/falak/routes/registerFalakRoutes.ts` provides `GET /v1/falak/session`. `src/falak/auth/actorIdentity.ts` verifies JWT claims, looks up the tenant actor and distinguishes verified identities from development overrides. |
| What remains to enable Falak mutation? | `src/falak/services/policyEngine.ts` evaluates roles and static region lists. The proposed `lot_occupant` predicate against the *target object's parent* remains a design requirement. `registerFalakRoutes.ts` exposes expected-version node updates. Submitting arbitrary target identifiers or trusting a client-supplied role would circumvent the proposed boundary. |
| What constitutes an identity or permission proof? | Exercise the source-owned services with separately authenticated users and operator-mapped lots. An injected HTTP test can establish request/response handling and fail-closed behavior. A local invite fixture can establish editing, isolation and durable restart behavior. Neither is evidence of a live ANU deployment. |

## Verification conditions fixed before implementation

- A new visitor may inspect a public lot and submit a bounded pose. Editors have distinct identities. A private lot response omits content and membership information for other actors.
- Confirm an edit yields exactly one increasing revision, updates both browsers and survives a complete server process restart. The SQLite database belongs to the local installation and lives outside served files. Poses and open connections are transient.
- With concurrent edits to the same revision, commit one and return a conflict to the other. Replaying the same request after a lost acknowledgement must avoid a second modification. Reusing its ID for a different mutation is an error.
- Apply batches atomically, validate object IDs, dimensions, transforms, permissions and collision before write. Refuse changes to immutable seed metadata. Check undo, redo and restore after conflicting edits.
- Resolve donor, member, guest and authorisation data at the owner service. The browser must never receive another user's bearer token, raw membership proof or private design link through a presence event.
- Reconnect by reading server state, expire disconnected avatars and limit transport buffers. An anonymous participant, a disallowed origin and an initially authorised actor who lost ANU node access must all fail closed on edits.

## Recorded outcomes

The realm validates the original ANU manifest during CLI startup. All 15 existing ANU v1 contract tests passed. The new [contract proof](server-manifest-tests.txt) also covered rehashed incompatible candidates and a normal CLI startup against a modified seed.

The [server suite](server-tests.txt) exercised independent clients, editor privileges, a private draft, explicit local walkthrough approval and reversal, networked poses, a stale write, a retry, a failed multi-edit transaction, two-way voice consent and disconnection. The [forced process restart](server-process-restart.json) retained private revision 21, separate public revision 2 and the designer’s fixture identity. Its 20 local command round trips included the full Doltone document response. P50 was 7.89 ms and p95 was 16.11 ms.

The [ANU integration run](server-anu.log) used the actual Flask routes and JWT validator with two synthetic identities in an in-memory ANU database. It authorized the owner, denied the other identity a private lot and read back the accepted change. Separate existing ANU owner-read tests passed for an owning actor, another actor and an invalid token.

The [private photo browser run](private-photo/private-photo-result.json) exercised the existing GigOS consent, approval, read and deletion routes with a synthetic guest postcard. The [captured private surface](private-photo/private-approved-photo.jpg) shows the approved image on a specific table. Removal cleared the live texture and made the source bytes unavailable.

These checks exercised a single loopback realm server. Hosted services, distributed fan-out, physical mobile performance and subjective voice quality require separate verification.
