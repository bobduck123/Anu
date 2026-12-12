// Hyde Park Ballroom provisional geometry profile.
//
// Everything here is a DEMO ASSUMPTION for an unapproved pitch pilot. Areas in the public
// marketing sources conflict (R06 552 m², R07 617 m²) and neither is a surveyed plan. The
// profile is parametric so that a certified plan can replace it without breaking designs:
// designs reference `venueId` + `revision` and store positions in metres in this frame.
//
// Coordinate frame (shared with GigOS scene format v1 conventions):
//   origin  = centre of the main hall floor, y = 0 at finished carpet level
//   +x      = east, towards the Hyde Park window wall
//   +z      = south, towards the South section / main arrival end
//   +y      = up; heading in degrees, counter-clockwise seen from above, 0 = facing +z.

export const VENUE_ID = "doltone-hyde-park-ballroom";
export const VENUE_SCHEMA = "gigos.venue/1";

// Default provisional parameter set "P1-midpoint". Each value carries a confidence note.
export const defaultParams = Object.freeze({
  hallWidth: 12.6,        // E-W, inferred from R06 schematic proportion + photo perspective. LOW confidence
  hallLength: 36.0,       // N-S, inferred from R06 schematic proportion. LOW confidence
  nwWidth: 10.4,          // North West extension E-W. LOW confidence
  nwDepth: 13.0,          // North West extension N-S. LOW confidence
  ceilingHeight: 5.0,     // R01 published "five-metre ceiling". MEDIUM confidence (finish/datum unknown)
  soffitHeight: 4.55,     // Perimeter bulkhead, read from photos. LOW confidence
  soffitDepth: 1.35,
  windowBays: 9,          // Exterior photo shows a run of arched Level 3 windows; count not confirmed. LOW
  windowWidth: 2.45,
  windowSill: 0.42,
  windowSpring: 3.15,     // springing line of the arched head
  southDepth: 14.0,       // section split, illustrative only (R06/R07 areas): South
  midDepth: 7.0,          // Mid
});

export const sourceRefs = {
  R01: "Official ballroom page — five-metre ceiling, arched windows, black/gold, monochrome arch carpet, capacities",
  R06: "Original dinner brochure p.1 — schematic plan: South/Mid along park side, North + North West at northern end",
  R07: "Alternative capacity chart — conflicting areas (617 m² ballroom)",
  R08: "HeadBox fact sheet — non-scale diagram",
  R11: "mySmart C-Bus case study — switched chandeliers, DALI dimmable house lighting, 4 scenes, motorised sheer/blackout",
  R12: "Alland Group case study — original LED lighting and motorised blinds",
};

const round = (n, p = 3) => Math.round(n * 10 ** p) / 10 ** p;

export function buildVenue(params = defaultParams) {
  const p = {...defaultParams, ...params};
  const W = p.hallWidth, L = p.hallLength, hw = W / 2, hl = L / 2;
  const nwX0 = -hw - p.nwWidth, nwZ1 = -hl + p.nwDepth;
  // Public ballroom footprint, counter-clockwise in (x, z).
  const footprint = [
    [nwX0, -hl], [hw, -hl], [hw, hl], [-hw, hl], [-hw, nwZ1], [nwX0, nwZ1],
  ].map(([x, z]) => [round(x), round(z)]);
  const zS0 = hl - p.southDepth, zM0 = zS0 - p.midDepth;
  const zones = [
    {id: "south", label: "South", polygon: [[-hw, zS0], [hw, zS0], [hw, hl], [-hw, hl]]},
    {id: "mid", label: "Mid", polygon: [[-hw, zM0], [hw, zM0], [hw, zS0], [-hw, zS0]]},
    {id: "north", label: "North", polygon: [[-hw, -hl], [hw, -hl], [hw, zM0], [-hw, zM0]]},
    {id: "north-west", label: "North West", polygon: [[nwX0, -hl], [-hw, -hl], [-hw, nwZ1], [nwX0, nwZ1]]},
  ].map(z => ({...z, areaM2: round(polygonArea(z.polygon), 1), boundaryStatus: "illustrative — partition lines not confirmed"}));

  // Window bays on the east wall, evenly spaced along the hall.
  const pitch = L / p.windowBays;
  const windows = Array.from({length: p.windowBays}, (_, i) => ({
    id: `window-${i + 1}`, x: hw, z: round(-hl + pitch * (i + .5)), width: p.windowWidth,
    sill: p.windowSill, spring: p.windowSpring, top: round(p.windowSpring + p.windowWidth / 2),
  }));
  const pilasters = Array.from({length: p.windowBays + 1}, (_, i) => ({id: `pilaster-${i}`, z: round(-hl + pitch * i), width: round(pitch - p.windowWidth - .1)}));

  const doors = [
    {id: "door-south", wall: "west", x: -hw, z: round(hl - 4.2), width: 2.2, height: 3.0, label: "Arrival doors (provisional)"},
    {id: "door-mid", wall: "west", x: -hw, z: round(zM0 + p.midDepth / 2 + .6), width: 2.2, height: 3.0, label: "Foyer doors (provisional)"},
    {id: "door-nw", wall: "nw-south", x: round(nwX0 + p.nwWidth / 2), z: nwZ1, width: 2.0, height: 2.8, label: "North West doors (provisional)"},
  ];
  const fireplace = {id: "fireplace-north", x: 0, z: -hl, width: 2.6, height: 1.75, depth: .45, label: "Sandstone fireplace (position read from photos)"};

  // House chandeliers. Positions are PROVISIONAL readings of photographs; count not confirmed.
  const chandeliers = [];
  const bowlZ = [round(zS0 + p.southDepth / 2 - .5), round(zM0 + p.midDepth / 2), round(-hl + (hl + zM0) / 2 - 3)];
  bowlZ.forEach((z, i) => chandeliers.push({id: `chandelier-bowl-${i + 1}`, type: "bowl", x: 0, z, group: "house-chandeliers"}));
  for (let i = 0; i < 9; i++) {
    const z = round(-hl + 2 + i * ((L - 4) / 8));
    for (const x of [-3.35, 3.35]) chandeliers.push({id: `chandelier-cone-${x < 0 ? "w" : "e"}${i + 1}`, type: "cone", x, z, group: "house-chandeliers"});
  }
  chandeliers.push({id: "chandelier-bowl-nw", type: "bowl", x: round(nwX0 + p.nwWidth / 2), z: round(-hl + p.nwDepth / 2), group: "house-chandeliers"});
  for (const dz of [-3.6, 3.6]) chandeliers.push({id: `chandelier-cone-nw${dz < 0 ? "n" : "s"}`, type: "cone", x: round(nwX0 + p.nwWidth / 2), z: round(-hl + p.nwDepth / 2 + dz), group: "house-chandeliers"});

  // Coffers: one per section, provisional.
  const inset = p.soffitDepth;
  const coffers = [
    {id: "coffer-south", x0: -hw + inset, x1: hw - inset, z0: zS0 + .3, z1: hl - inset},
    {id: "coffer-mid", x0: -hw + inset, x1: hw - inset, z0: zM0 + .3, z1: zS0 - .3},
    {id: "coffer-north", x0: -hw + inset, x1: hw - inset, z0: -hl + inset, z1: zM0 - .3},
    {id: "coffer-nw", x0: nwX0 + inset, x1: -hw - .3, z0: -hl + inset, z1: nwZ1 - inset},
  ].map(c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === "number" ? round(v) : v])));

  const fixtureGroups = [
    {id: "house-chandeliers", label: "Crystal chandeliers", control: "switch", evidence: "R11 switched feature chandeliers; R12; photographs", positions: "provisional"},
    {id: "house-downlights", label: "Recessed downlights", control: "dim", evidence: "R11 DALI dimmable house lighting", positions: "provisional"},
    {id: "house-cove", label: "Coffer cove / gold trim accent", control: "dim", evidence: "R01 and photographs", positions: "provisional"},
    {id: "house-wallwash", label: "Decorative wall wash", control: "dim", evidence: "photographs", positions: "provisional"},
    {id: "house-shades", label: "Motorised sheer / blackout shades", control: "open|sheer|blackout", evidence: "R01, R11", positions: "per window bay, provisional"},
  ];

  const anchors = [
    {id: "arrival", label: "Arrival — south end", position: [1.2, 1.6, hl - 1.2], target: [-.6, 1.7, -hl]},
    // Matched-comparison anchors: camera poses estimated by eye from each reference photograph (R-gallery I01–I08).
    {id: "ref-i01", label: "Match I01 — empty room down the long axis", position: [-.3, 1.5, hl - 2.2], target: [.3, 2.25, -hl]},
    {id: "ref-i04", label: "Match I04 — daylight banquet toward the south", position: [-2.4, 1.5, -12.5], target: [1.6, 1.75, 14]},
    {id: "ref-i09", label: "Match I09 — warm banquet", position: [-5.4, 1.6, -12.6], target: [1.2, 1.95, 16]},
    {id: "ref-i07", label: "Match I07 — theatre toward the stage", position: [1.4, 1.5, 6], target: [-.4, 1.7, -hl]},
    {id: "ref-i08", label: "Match I08 — red gala illumination", position: [-2.2, 1.65, -12.4], target: [1.8, 1.55, 12]},
    {id: "south-axis", label: "Banquet axis from the south", position: [-1.5, 1.5, hl - 1.5], target: [.8, 2.0, -hl]},
    {id: "ref-i03", label: "Match I03 — coloured cocktail toward the window bays", position: [-5.2, 1.55, 4], target: [5.8, 2.1, -6]},
    {id: "window-bay", label: "Window bay close-up", position: [3.2, 1.7, 4.4], target: [hw, 2.6, 1.2]},
    {id: "chandelier", label: "Chandelier close-up", position: [1.5, 2.1, 3.9], target: [3.35, 3.7, 0]},
    {id: "bridal", label: "Bridal table", position: [0, 1.5, -6], target: [0, 1.1, -14.5]},
    {id: "dance-floor", label: "Dance floor", position: [4.5, 1.7, -3.5], target: [-1, 1, -10]},
    {id: "fireplace", label: "Fireplace", position: [0, 1.6, -11], target: [0, 1.4, -hl]},
    {id: "north-west", label: "North West extension", position: [-7.4, 1.6, -6.5], target: [nwX0 + 1, 1.5, -hl + 1]},
    {id: "table", label: "Table close-up", position: [1.4, 1.35, 4.2], target: [0, .8, 2.3]},
    {id: "overview", label: "Overview (cutaway)", position: [22, 26, 30], target: [-2, 0, -2], mode: "orbit"},
  ];

  const area = polygonArea(footprint);
  return {
    schema: VENUE_SCHEMA, id: VENUE_ID, revision: 1, profile: "P1-midpoint",
    title: "Hyde Park Ballroom — provisional pitch model",
    measuredStatus: "provisional — not surveyed; not certified; adjustable parameters",
    units: "m", params: p,
    bounds: {minX: nwX0, maxX: hw, minZ: -hl, maxZ: hl, height: p.ceilingHeight},
    footprint, areaM2: round(area, 1),
    areaComparison: {modelM2: round(area, 1), R06: 552, R07: 617, note: "Marketing areas conflict by ~12%; model sits between them."},
    zones, windows, pilasters, doors, fireplace, chandeliers, coffers, fixtureGroups, anchors, sourceRefs,
    // Keep-out zones for advisory placement (doorway swing, hearth).
    keepOut: [
      ...doors.map(d => d.wall === "west"
        ? {id: d.id, label: d.label, x: d.x + .9, z: d.z, w: 1.8, d: d.width + .6}
        : {id: d.id, label: d.label, x: d.x, z: d.z - .9, w: d.width + .6, d: 1.8}),
      {id: "hearth", label: "Fireplace hearth", x: 0, z: -hl + .6, w: fireplace.width + .6, d: 1.2},
    ],
  };
}

export function polygonArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

export function pointInPolygon([x, z], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function zoneAt(venue, x, z) {
  return venue.zones.find(zone => pointInPolygon([x, z], zone.polygon))?.id ?? null;
}

export const venue = buildVenue();
