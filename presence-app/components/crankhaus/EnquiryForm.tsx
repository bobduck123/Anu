"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { submitEnquiry } from "@/lib/api/public";
import { CRANKHAUS_SLUG, type CrankhausContent } from "@/lib/presence/crankhaus/content";
import { checkDraft, enquiryTitles, toPresenceEnquiry, type DraftErrors, type EnquiryDraft } from "@/lib/presence/crankhaus/enquiry";
import { describeBuild } from "@/runtimes/realm/integrations/crankhaus/bicycle/spec.js";
import type { EnquiryTarget } from "./CrankhausExperience";
import styles from "./crankhaus.module.css";

const PROMPTS: Record<EnquiryDraft["kind"], string> = {
  service: "What is happening, and when did it start?", custom_build: "How and where will you ride it?", restoration: "What do you have, and what would you like it to become?", bicycle: "What would you like to know?", community: "What would you like to know?",
};
type Outcome = { kind: "sent"; message: string; id: number } | { kind: "demo"; summary: string } | { kind: "failed"; message: string };

export function EnquiryForm({ content, target }: { content: CrankhausContent; target: EnquiryTarget }) {
  const { kind } = target;
  const [draft, setDraft] = useState<EnquiryDraft>({ kind, name: "", contactBy: "email", contact: "", message: "", bicycle: "", timing: "", consent: false, startedAt: 0, reference: target.reference, build: target.build });
  const [errors, setErrors] = useState<DraftErrors>({});
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const form = useRef<HTMLFormElement>(null), result = useRef<HTMLDivElement>(null);
  useEffect(() => { setDraft((now) => ({ ...now, startedAt: Date.now() })); }, []);
  useEffect(() => { if (outcome && outcome.kind !== "failed") result.current?.focus(); }, [outcome]);
  const set = <K extends keyof EnquiryDraft>(key: K, value: EnquiryDraft[K]) => { setDraft((now) => ({ ...now, [key]: value })); setErrors((now) => ({ ...now, [key]: undefined })); };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const found = checkDraft(draft);
    setErrors(found); setOutcome(null);
    if (Object.keys(found).length) {
      [...(form.current?.querySelectorAll<HTMLInputElement>("[name]") ?? [])].find((field) => field.name in found)?.focus();
      return;
    }
    const payload = toPresenceEnquiry(draft, `/p/${CRANKHAUS_SLUG}`);
    if (content.source === "demo") { setOutcome({ kind: "demo", summary: payload.message }); return; }
    setSending(true);
    try {
      const sent = await submitEnquiry(CRANKHAUS_SLUG, payload);
      setOutcome({ kind: "sent", id: sent.id, message: sent.message ?? "Your enquiry has been received." });
    } catch {
      setOutcome({ kind: "failed", message: "The enquiry was not sent. Your answers are still here, so you can try again." });
    } finally { setSending(false); }
  }

  if (outcome && outcome.kind !== "failed") return (
    <div ref={result} tabIndex={-1} className={styles.result}>
      {outcome.kind === "sent" ? (
        <><h3>Enquiry received</h3><p>{outcome.message}</p><p>Reference {outcome.id}. This is not a booking. The workshop will confirm any dates and prices with you.</p></>
      ) : (
        <><h3>Demonstration complete. Nothing was sent.</h3><p>With a live Crankhaus Presence, the workshop would receive this in its enquiries list:</p><pre>{outcome.summary}</pre></>
      )}
      <button type="button" className={styles.secondary} onClick={() => setOutcome(null)}>Back to the form</button>
    </div>
  );

  return (
    <form ref={form} className={styles.form} onSubmit={submit} noValidate>
      {kind !== "service" && <h3>{enquiryTitles[kind]}</h3>}
      {target.reference && <p className={styles.fitted}>{target.reference.title}</p>}
      {target.build && (
        <details className={styles.summary}>
          <summary>Your provisional build is included</summary>
          <dl>{describeBuild(target.build).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>
      )}
      {kind === "service" && content.services.length > 0 && (
        <fieldset>
          <legend>What does it need?</legend>
          {content.services.map((service) => (
            <label key={service.id} className={styles.choice}>
              <input type="radio" name="topic" checked={draft.topic === service.title} onChange={() => setDraft((now) => ({ ...now, topic: service.title, reference: { title: service.title, serviceId: service.serviceId } }))} />
              <span><b>{service.title}</b>{service.description && <small>{service.description}</small>}{(service.price || service.duration) && <small>{[service.price, service.duration].filter(Boolean).join(", ")}</small>}</span>
            </label>
          ))}
        </fieldset>
      )}
      {(kind === "service" || kind === "restoration") && (
        <label className={styles.field}><span>Your bicycle <small>optional</small></span><input name="bicycle" value={draft.bicycle} onChange={(event) => set("bicycle", event.target.value)} maxLength={160} placeholder="Type, colour, rough age" /></label>
      )}
      <label className={styles.field}>
        <span>{PROMPTS[kind]}</span>
        <textarea name="message" rows={4} value={draft.message} maxLength={2000} onChange={(event) => set("message", event.target.value)} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "error-message" : undefined} />
        {errors.message && <em id="error-message">{errors.message}</em>}
      </label>
      {kind !== "community" && (
        <label className={styles.field}><span>When suits you? <small>optional</small></span>
          <select name="timing" value={draft.timing} onChange={(event) => set("timing", event.target.value)}>
            <option value="">No preference</option><option>As soon as possible</option><option>In the next few weeks</option><option>Just planning</option>
          </select>
        </label>
      )}
      <label className={styles.field}>
        <span>Name</span><input name="name" autoComplete="name" value={draft.name} maxLength={160} onChange={(event) => set("name", event.target.value)} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "error-name" : undefined} />
        {errors.name && <em id="error-name">{errors.name}</em>}
      </label>
      <fieldset className={styles.inline}>
        <legend>Reply by</legend>
        {(["email", "phone"] as const).map((way) => <label key={way}><input type="radio" name="contactBy" checked={draft.contactBy === way} onChange={() => setDraft((now) => ({ ...now, contactBy: way, contact: "" }))} /> {way === "email" ? "Email" : "Phone"}</label>)}
      </fieldset>
      <label className={styles.field}>
        <span>{draft.contactBy === "email" ? "Email address" : "Phone number"}</span>
        <input name="contact" type={draft.contactBy === "email" ? "email" : "tel"} autoComplete={draft.contactBy === "email" ? "email" : "tel"} value={draft.contact} maxLength={180} onChange={(event) => set("contact", event.target.value)} aria-invalid={Boolean(errors.contact)} aria-describedby={errors.contact ? "error-contact" : undefined} />
        {errors.contact && <em id="error-contact">{errors.contact}</em>}
      </label>
      <label className={styles.check}>
        <input name="consent" type="checkbox" checked={draft.consent} onChange={(event) => set("consent", event.target.checked)} aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? "error-consent" : undefined} />
        <span>Crankhaus may use these details to reply to me.{errors.consent && <em id="error-consent">{errors.consent}</em>}</span>
      </label>
      {outcome?.kind === "failed" && <p role="alert" className={styles.alert}>{outcome.message}</p>}
      <button type="submit" className={styles.primary} disabled={sending}>{sending ? "Sending" : content.source === "demo" ? "Try a demonstration enquiry" : "Send enquiry"}</button>
      <p className={styles.quiet}>This asks a question. It does not book a time or agree a price. The workshop can ask for photos when it replies.</p>
    </form>
  );
}
