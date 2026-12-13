import type { PresenceCollection, PresenceNode, PresenceWork } from "@/lib/api/types";

export const CRANKHAUS_SLUG = "crankhaus";

export type BuildInput = Partial<Record<"frame" | "bars" | "wheels" | "tyres" | "drivetrain" | "saddle" | "fittings" | "paint" | "tape", string>>;
export interface Picture { src: string; alt: string }
export interface Listing {
  id: string;
  workId?: number;
  title: string;
  status: string | null;
  price: string | null;
  facts: [string, string][];
  description: string;
  pictures: Picture[];
  /** A generic build that can be put on the 3D stand. */
  build?: BuildInput;
}
export interface Project extends Listing { before?: Picture; after?: Picture; year: string | null }
export interface Notice { id: string; workId?: number; title: string; when: string | null; description: string; picture?: Picture; url?: string | null }
export interface ServiceKind { id: string; serviceId?: number; title: string; description: string; price: string | null; duration: string | null }

export interface CrankhausContent {
  /** live: published Presence records. demo: labelled sample content, with nothing sent anywhere. */
  source: "live" | "demo";
  nodeId: number | null;
  notice: string | null;
  bicycles: Listing[];
  projects: Project[];
  community: Notice[];
  artwork: Notice[];
  services: ServiceKind[];
}

type Section = "bicycles" | "projects" | "community" | "artwork";
const SECTION_WORDS: [Section, RegExp][] = [
  ["projects", /restor|custom|build|project/i],
  ["community", /ride|event|communit|news|announce|class|workshop day/i],
  ["artwork", /art|poster|print/i],
  ["bicycles", /bicycle|bike|for sale|catalog/i],
];

/** The collection title decides where an owner's work appears. `medium` is the fallback. */
export function sectionFor(work: Pick<PresenceWork, "medium" | "collection_id">, collections: PresenceCollection[]): Section | null {
  const collection = collections.find((item) => item.id !== undefined && item.id === work.collection_id);
  for (const label of [collection?.title, work.medium]) {
    const match = label ? SECTION_WORDS.find(([, words]) => words.test(label)) : undefined;
    if (match) return match[0];
  }
  return null;
}

/** "Size: 54 cm; Wheels: 700c" becomes rows. Anything else is kept whole. */
export function factsFrom(text: string | null | undefined): [string, string][] {
  return (text ?? "").split(/[;\n]/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const split = part.indexOf(":");
    return split > 0 ? [part.slice(0, split).trim(), part.slice(split + 1).trim()] : ["Details", part];
  });
}

const STATUS: Record<string, string> = { available: "Available", reserved: "Reserved", sold: "Sold", on_request: "Ask the workshop", commission: "By commission", not_for_sale: "Not for sale" };
export const statusLabel = (value: string | null | undefined) => (value ? STATUS[value] ?? value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) : null);

function pictures(work: PresenceWork): Picture[] {
  const urls = [work.image_url ?? work.thumbnail_url, ...(work.gallery_images ?? [])].filter((url): url is string => Boolean(url));
  return [...new Set(urls)].map((src, index) => ({ src, alt: index ? `${work.title}, photo ${index + 1}` : work.title }));
}

export function contentFromNode(node: PresenceNode): CrankhausContent {
  const collections = (node.collections ?? []).filter((item) => item.is_visible !== false);
  const hidden = new Set((node.collections ?? []).filter((item) => item.is_visible === false).map((item) => item.id));
  const works = (node.works ?? node.gallery_items ?? [])
    .filter((work) => work.is_visible !== false && !(work.collection_id && hidden.has(work.collection_id)))
    .toSorted((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const inSection = (section: Section) => works.filter((work) => sectionFor(work, collections) === section);
  const listing = (work: PresenceWork): Listing => ({
    id: `work-${work.id ?? work.slug ?? work.title}`, workId: work.id, title: work.title, status: statusLabel(work.availability_status),
    price: work.price_label ?? null, facts: factsFrom(work.dimensions), description: work.description ?? "", pictures: pictures(work),
  });
  const notice = (work: PresenceWork): Notice => ({
    id: `work-${work.id ?? work.slug ?? work.title}`, workId: work.id, title: work.title, when: work.year ?? null, description: work.description ?? "", picture: pictures(work)[0], url: work.external_url,
  });
  return {
    source: "live", nodeId: node.id, notice: node.featured_notice ?? null,
    bicycles: inSection("bicycles").map(listing),
    // An owner adds the "before" photo first and the finished photo second.
    projects: inSection("projects").map((work) => {
      const item = listing(work), [first, second] = item.pictures;
      return { ...item, year: work.year ?? null, before: second ? first : undefined, after: second ?? first };
    }),
    community: inSection("community").map(notice),
    artwork: inSection("artwork").map(notice),
    services: (node.services ?? []).filter((service) => service.is_visible !== false).map((service) => ({
      id: `service-${service.id ?? service.title}`, serviceId: service.id, title: service.title, description: service.description ?? "", price: service.price_label ?? null, duration: service.duration_label ?? null,
    })),
  };
}

/** Owner review only: on in development, otherwise only when the deployment sets this server variable. */
export const crankhausPreviewEnabled = (env: Record<string, string | undefined> = process.env) =>
  env.PRESENCE_CRANKHAUS_PREVIEW === "1" || (env.NODE_ENV === "development" && env.PRESENCE_CRANKHAUS_PREVIEW !== "0");
