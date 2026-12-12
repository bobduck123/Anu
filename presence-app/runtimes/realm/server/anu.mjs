import {RealmError, requireCondition} from "./operations.mjs";

// Operator config binds each installed lot to its actual ANU Presence node. A browser
// cannot set a node ID or a tenant. Only the existing authenticated owner endpoint grants edits.
export function createAnuAuthority({baseURL, nodeIds, fetchImpl = fetch}) {
  const origin = new URL(baseURL);
  if (origin.username || origin.password || origin.search || origin.hash || origin.pathname !== "/" ||
      !(origin.protocol === "https:" || (origin.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(origin.hostname)))) {
    throw new Error("ANU origin must use HTTPS or a local test server.");
  }
  const lookup = new Map(Object.entries(nodeIds));
  for (const nodeId of lookup.values()) if (!Number.isSafeInteger(nodeId) || nodeId < 1) throw new Error("Invalid mapped ANU node ID.");
  async function get(route, bearer) {
    let result;
    try {
      result = await fetchImpl(new URL(route, origin), {headers: {Authorization: `Bearer ${bearer}`, Accept:"application/json"}, redirect:"error", signal:AbortSignal.timeout(4000)});
    } catch { throw new RealmError(503, "AUTHORITY_UNAVAILABLE", "ANU is unavailable."); }
    if ([401,403,404].includes(result.status)) return null;
    requireCondition(result.ok, "ANU is unavailable.", 503, "AUTHORITY_UNAVAILABLE");
    try {
      const body = await result.json();
      requireCondition(body.ok === true && body.data && typeof body.data === "object", "ANU returned an invalid response.", 503, "AUTHORITY_UNAVAILABLE");
      return body.data;
    } catch { throw new RealmError(503, "AUTHORITY_UNAVAILABLE", "Invalid ANU response."); }
  }
  return {
    async identify(bearer) {
      const profile = (await get("/api/profiles/me", bearer))?.profile;
      requireCondition(Number.isSafeInteger(profile?.id) && profile.id > 0, "Sign in to ANU.", 401, "UNAUTHENTICATED");
      // The owner's real name, email, profile and roles remain private to ANU.
      return {id: `anu-${profile.id}`, name: `Member ${profile.id}`};
    },
    async canEdit(worldId, bearer) {
      const id = lookup.get(worldId);
      if (!id || !bearer) return false;
      const node = await get(`/api/presence/owner/nodes/${id}`, bearer);
      return node?.id === id;
    },
  };
}
