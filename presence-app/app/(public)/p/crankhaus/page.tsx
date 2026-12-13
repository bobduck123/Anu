import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CrankhausExperience, { type Entry } from "@/components/crankhaus/CrankhausExperience";
import type { Quality } from "@/components/crankhaus/usePlace";
import { fetchPublicNode } from "@/lib/api/public";
import { CRANKHAUS_SLUG, contentFromNode, crankhausPreviewEnabled } from "@/lib/presence/crankhaus/content";
import { demoContent } from "@/lib/presence/crankhaus/demo";

// Owner review only. The page stays closed unless the server switches the preview on, and it is never indexed.
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Crankhaus owner preview",
  robots: { index: false, follow: false, nocache: true },
};

const ENTRIES: Entry[] = ["forecourt", "workshop", "inspect", "service", "build", "bicycles"];
const LEVELS: Quality[] = ["performance", "standard", "high"];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function CrankhausPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!crankhausPreviewEnabled()) notFound();
  const query = await searchParams;
  const content = await fetchPublicNode(CRANKHAUS_SLUG).then(contentFromNode, () => demoContent);
  return (
    <CrankhausExperience
      content={content}
      entry={ENTRIES.find((item) => item === one(query.view)) ?? "forecourt"}
      quality={LEVELS.find((item) => item === one(query.quality)) ?? null}
      sharedBuild={one(query.build) ?? null}
    />
  );
}
