import type { PresenceEnquiryInput } from "@/lib/api/types";
import { describeBuild } from "@/runtimes/realm/integrations/crankhaus/bicycle/spec.js";

export type EnquiryKind = "service" | "custom_build" | "restoration" | "bicycle" | "community";
export interface EnquiryDraft {
  kind: EnquiryKind;
  name: string;
  contactBy: "email" | "phone";
  contact: string;
  message: string;
  bicycle: string;
  timing: string;
  consent: boolean;
  startedAt: number;
  topic?: string;
  reference?: { title: string; workId?: number; serviceId?: number };
  build?: Record<string, string>;
}

export const enquiryTitles: Record<EnquiryKind, string> = {
  service: "Ask about a service", custom_build: "Ask about a custom build", restoration: "Ask about a restoration", bicycle: "Ask about this bicycle", community: "Ask about a ride or event",
};

export type DraftErrors = Partial<Record<"name" | "contact" | "message" | "consent", string>>;
export function checkDraft(draft: EnquiryDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = "Enter your name.";
  if (draft.contactBy === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.contact.trim())) errors.contact = "Enter an email address, such as name@example.com.";
  if (draft.contactBy === "phone" && draft.contact.replace(/\D/g, "").length < 8) errors.contact = "Enter a phone number with at least 8 digits.";
  if (draft.message.trim().length < 10) errors.message = "Add a sentence or two so that the workshop can help.";
  if (!draft.consent) errors.consent = "Tick this box so that the workshop can reply to you.";
  return errors;
}

/** One structured record for every workflow. The message repeats the key facts, because owners read it by email. */
export function toPresenceEnquiry(draft: EnquiryDraft, sourceUrl: string): PresenceEnquiryInput {
  const build = draft.build ? describeBuild(draft.build) : [];
  const lines = [
    draft.topic && `Topic: ${draft.topic}`, draft.reference && `About: ${draft.reference.title}`, draft.bicycle.trim() && `Bicycle: ${draft.bicycle.trim()}`, draft.timing && `Timing: ${draft.timing}`,
    "", draft.message.trim(),
    ...(build.length ? ["", "Provisional build (generic parts, to be confirmed by the workshop):", ...build.map(([label, value]) => `- ${label}: ${value}`)] : []),
  ].filter((line): line is string => typeof line === "string");
  return {
    name: draft.name.trim(), message: lines.join("\n").trim().slice(0, 3000), consent: draft.consent, enquiry_type: draft.kind,
    preferred_contact_method: draft.contactBy, ...(draft.contactBy === "email" ? { email: draft.contact.trim() } : { phone: draft.contact.trim() }),
    timeline: draft.timing || undefined, source_url: sourceUrl, source_type: "crankhaus_place", form_started_at: draft.startedAt,
    metadata: {
      experience: "crankhaus", schema: "crankhaus.enquiry/1", topic: draft.topic ?? null, bicycle: draft.bicycle.trim() || null, reference: draft.reference ?? null,
      provisional_build: draft.build ? { verified: false, parts: draft.build, labels: Object.fromEntries(build) } : null,
    },
  };
}

const SLOTS = ["frame", "bars", "wheels", "tyres", "drivetrain", "saddle", "fittings", "paint", "tape"];
export const encodeBuild = (build: Record<string, string>) => SLOTS.map((slot) => build[slot]).join(".");
export const decodeBuild = (text: string): Record<string, string> | null => {
  const values = text.split(".");
  return values.length === SLOTS.length && values.every((value) => /^[a-z0-9]{1,16}$/i.test(value)) ? Object.fromEntries(SLOTS.map((slot, i) => [slot, values[i]])) : null;
};
