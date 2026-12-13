import assert from "node:assert/strict";
import { test } from "node:test";
import type { PresenceNode } from "@/lib/api/types";
import { contentFromNode, crankhausPreviewEnabled, factsFrom } from "./content";
import { demoContent } from "./demo";
import { checkDraft, decodeBuild, encodeBuild, toPresenceEnquiry, type EnquiryDraft } from "./enquiry";
import { conflict, options, frames, resolveBuild, standard } from "@/runtimes/realm/integrations/crankhaus/bicycle/spec.js";

const node = {
  id: 7, slug: "crankhaus", display_name: "Crankhaus", node_type: "venue", display_mode: "x", status: "published", visibility: "public",
  collections: [{ id: 1, title: "Bicycles" }, { id: 2, title: "Restorations" }, { id: 3, title: "Private bikes", is_visible: false }],
  works: [
    { id: 11, collection_id: 1, title: "B", sort_order: 2, dimensions: "Size: 54 cm; Wheels: 700c", availability_status: "available", image_url: "/a.jpg" },
    { id: 12, collection_id: 1, title: "A", sort_order: 1 },
    { id: 13, collection_id: 2, title: "R", image_url: "/before.jpg", gallery_images: ["/after.jpg"] },
    { id: 14, medium: "Community ride", title: "Ride" },
    { id: 15, collection_id: 1, title: "Hidden", is_visible: false },
    { id: 16, collection_id: 3, title: "Unlisted" },
    { id: 17, title: "Unsorted" },
  ],
  services: [{ id: 5, title: "Service" }, { id: 6, title: "Off", is_visible: false }],
} as unknown as PresenceNode;
const draft: EnquiryDraft = { kind: "custom_build", name: "Test Rider", contactBy: "email", contact: "rider@example.com", message: "Something for daily riding.", bicycle: "", timing: "", consent: true, startedAt: 1, build: resolveBuild({ frame: "commuter" }).build };

test("owner records fill each section, in order, and hidden records stay hidden", () => {
  const content = contentFromNode(node);
  assert.deepEqual(content.bicycles.map((item) => item.title), ["A", "B"]);
  assert.deepEqual(content.bicycles[1].facts, [["Size", "54 cm"], ["Wheels", "700c"]]);
  assert.equal(content.bicycles[1].status, "Available");
  assert.equal(content.projects[0].before?.src, "/before.jpg");
  assert.equal(content.projects[0].after?.src, "/after.jpg");
  assert.deepEqual(content.community.map((item) => item.title), ["Ride"]);
  assert.deepEqual(content.services.map((item) => item.title), ["Service"]);
  assert.doesNotMatch(JSON.stringify(content), /Hidden|Unlisted/);
});
test("free-text details survive", () => assert.deepEqual(factsFrom("Lovely old thing"), [["Details", "Lovely old thing"]]));
test("demo content carries no price and never claims availability", () => {
  for (const item of [...demoContent.bicycles, ...demoContent.projects]) { assert.equal(item.price, null); assert.match(item.status ?? "", /^Example/); }
  for (const item of demoContent.services) assert.equal(item.price, null);
});
test("the preview is closed unless it is switched on", () => {
  assert.equal(crankhausPreviewEnabled({ NODE_ENV: "production" }), false);
  assert.equal(crankhausPreviewEnabled({ NODE_ENV: "production", PRESENCE_CRANKHAUS_PREVIEW: "1" }), true);
  assert.equal(crankhausPreviewEnabled({ NODE_ENV: "development", PRESENCE_CRANKHAUS_PREVIEW: "0" }), false);
});
test("an enquiry records the provisional build and says that it is unverified", () => {
  assert.deepEqual(checkDraft(draft), {});
  const sent = toPresenceEnquiry(draft, "/p/crankhaus");
  assert.equal(sent.email, "rider@example.com");
  assert.match(sent.message, /Provisional build[\s\S]*Commuter frame/);
  assert.equal((sent.metadata?.provisional_build as { verified: boolean }).verified, false);
});
test("missing details are explained", () => assert.deepEqual(Object.keys(checkDraft({ ...draft, name: " ", contact: "x", message: "", consent: false })), ["name", "contact", "message", "consent"]));
test("builds survive a link, and altered links are refused", () => {
  const build = resolveBuild(standard.track).build as Record<string, string>;
  assert.deepEqual(decodeBuild(encodeBuild(build)), build);
  assert.equal(decodeBuild("road.<script>"), null);
  assert.equal(resolveBuild({ frame: "constructor", tyres: "__proto__" }).build.frame, "road");
});
test("a resolved build never contains a declared conflict", () => {
  for (const frame of Object.keys(frames)) for (const [slot, list] of Object.entries(options)) for (const part of list) {
    const { build } = resolveBuild({ frame, [slot]: part.id });
    for (const key of Object.keys(options)) assert.equal(conflict(frame, key, (build as Record<string, string>)[key]), null);
  }
});
