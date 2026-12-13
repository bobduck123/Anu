import type { CrankhausContent } from "./content";

const picture = (name: string, alt: string) => ({ src: `/presence/crankhaus/demo/${name}.webp`, alt });

/**
 * Sample content for the owner review. Nothing here describes real stock, prices, jobs, events or people.
 * It is used only when no published Crankhaus Presence is available, and the interface says so.
 */
export const demoContent: CrankhausContent = {
  source: "demo",
  nodeId: null,
  notice: null,
  bicycles: [
    { id: "demo-track", title: "Single-speed city bicycle", status: "Example listing", price: null, build: { frame: "track", paint: "mint", tape: "tan", wheels: "white", saddle: "tan", drivetrain: "single" },
      facts: [["Frame", "Generic steel, horizontal track ends"], ["Gearing", "Single-speed freewheel"], ["Condition", "The workshop describes wear here"], ["Size", "The workshop confirms size here"]],
      description: "Shows how a simple city bicycle could be listed, with its condition, size and photographs.", pictures: [picture("track", "Computer image of a generic mint single-speed bicycle with white rims")] },
    { id: "demo-road", title: "Steel road bicycle", status: "Example listing", price: null, build: { frame: "road", paint: "cobalt", tape: "tan", wheels: "classic", tyres: "tan28" },
      facts: [["Frame", "Generic lugged steel"], ["Gearing", "Double chainset, 10-speed"], ["Condition", "The workshop describes wear here"], ["Size", "The workshop confirms size here"]],
      description: "Shows how a geared road bicycle could be listed. It is the same generic build as the bicycle on the stand.", pictures: [picture("road", "Computer image of a generic blue steel road bicycle")] },
    { id: "demo-commuter", title: "Commuter with rack", status: "Example listing", price: null, build: { frame: "commuter", paint: "heritage", fittings: "tour", tyres: "city35" },
      facts: [["Frame", "Generic commuter with rack mounts"], ["Tyres", "35 mm"], ["Condition", "The workshop describes wear here"], ["Size", "The workshop confirms size here"]],
      description: "Shows how an everyday bicycle could be listed, with mudguards and a rear rack.", pictures: [picture("commuter", "Computer image of a generic green commuter bicycle with mudguards and a rack")] },
  ],
  projects: [
    { id: "demo-restoration", title: "Road frame, stripped and repainted", status: "Example project", price: null, year: null, build: { frame: "road", paint: "red", tape: "white", wheels: "classic" },
      facts: [["Work shown", "Strip, repaint, rebuild"], ["Finish", "Illustrative red"]],
      description: "A mechanic’s note goes here: what came in, what was kept, and what was replaced.", pictures: [],
      before: picture("restoration-before", "Computer image of a generic road bicycle in dull bare metal"), after: picture("restoration-after", "Computer image of the same generic bicycle finished in red with white bar tape") },
    { id: "demo-custom", title: "Commuter, built up from a bare frame", status: "Example project", price: null, year: null, build: { frame: "commuter", paint: "ochre", tyres: "all35", fittings: "guards", saddle: "tan" },
      facts: [["Work shown", "Parts selection and build"], ["Finish", "Illustrative ochre"]],
      description: "A custom build record could list each part with the reason it was chosen.", pictures: [], after: picture("custom", "Computer image of a generic ochre commuter bicycle with mudguards") },
  ],
  community: [
    { id: "demo-ride", title: "Group ride", when: "Day and time set by the workshop", description: "A place for the meeting point, distance and pace of a regular ride." },
    { id: "demo-class", title: "Repair evening", when: "Day and time set by the workshop", description: "A place for a hands-on session, with the number of spots and what to bring." },
    { id: "demo-news", title: "Workshop notice", when: null, description: "A place for changed hours or a short announcement." },
  ],
  artwork: [
    { id: "demo-art", title: "Placeholder prints", when: null, description: "The posters on this wall are original placeholder drawings. The workshop’s own posters and photographs can replace them once their owners agree." },
  ],
  services: [
    { id: "demo-general", title: "General service", description: "A full check and adjustment.", price: null, duration: null },
    { id: "demo-brakes", title: "Brakes and gears", description: "Braking or shifting that does not feel right.", price: null, duration: null },
    { id: "demo-wheels", title: "Wheels and tyres", description: "Punctures, worn tyres, or a wheel that is out of true.", price: null, duration: null },
    { id: "demo-drivetrain", title: "Chain and drivetrain", description: "Skipping, noise or worn parts.", price: null, duration: null },
    { id: "demo-fit", title: "Fit and comfort", description: "Saddle, handlebar or reach.", price: null, duration: null },
    { id: "demo-other", title: "Something else", description: "Describe it and the workshop will advise.", price: null, duration: null },
  ],
};
