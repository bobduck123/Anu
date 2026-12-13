"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CrankhausContent, Listing } from "@/lib/presence/crankhaus/content";
import { decodeBuild, type EnquiryKind } from "@/lib/presence/crankhaus/enquiry";
import { resolveBuild } from "@/runtimes/realm/integrations/crankhaus/bicycle/spec.js";
import { hero } from "@/runtimes/realm/integrations/crankhaus/layout.js";
import { stations } from "@/runtimes/realm/integrations/crankhaus/world.js";
import { BicyclePanel } from "./BicyclePanel";
import { EnquiryForm } from "./EnquiryForm";
import { FeedbackForm } from "./FeedbackForm";
import { ArtworkPanel, CommunityPanel, HelpPanel, ListingsPanel, ProjectsPanel } from "./panels";
import { usePlace, type Mark, type Quality } from "./usePlace";
import styles from "./crankhaus.module.css";

export type Entry = "forecourt" | "workshop" | "inspect" | "service" | "build" | "bicycles";
export type Build = Record<string, string>;
export type Panel = "bicycle" | "bicycles" | "service" | "projects" | "community" | "artwork" | "enquiry" | "feedback" | "help" | null;
export interface EnquiryTarget { kind: EnquiryKind; reference?: { title: string; workId?: number; serviceId?: number }; build?: Build }

const SAVED = "presence:crankhaus:build";
const STATION_PANEL: Record<string, Panel> = { bicycle: "bicycle", display: "bicycles", service: "service", restoration: "projects", community: "community", artwork: "artwork" };
const PANEL_STATION: Partial<Record<NonNullable<Panel>, string>> = { bicycles: "display", service: "service", projects: "restoration", community: "community", artwork: "artwork" };
const TITLES: Record<NonNullable<Panel>, string> = {
  bicycle: "Bicycle on the stand", bicycles: "Bicycles", service: "Ask about a service", projects: "Restorations and builds", community: "Rides and workshops", artwork: "Poster wall", enquiry: "Enquiry", feedback: "Owner feedback", help: "Getting around",
};

export default function CrankhausExperience({ content, entry, sharedBuild, quality }: { content: CrankhausContent; entry: Entry; sharedBuild: string | null; quality: Quality | null }) {
  const host = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const marks = useRef(new Map<string, HTMLButtonElement>());
  const returnTo = useRef<HTMLElement | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [arrived, setArrived] = useState(false);
  const [build, setBuild] = useState<Build>(() => resolveBuild((sharedBuild && decodeBuild(sharedBuild)) || hero.build).build as Build);
  const [notes, setNotes] = useState<string[]>([]);
  const [component, setComponent] = useState<string | null>(null);
  const [target, setTarget] = useState<EnquiryTarget>({ kind: "service" });
  const [saved, setSaved] = useState<Build | null>(null);

  const positionMarks = useCallback((list: Mark[]) => {
    for (const mark of list) {
      const button = marks.current.get(mark.id);
      if (!button) continue;
      const shown = mark.visible ? "true" : "false";
      if (button.dataset.shown !== shown) { button.dataset.shown = shown; button.tabIndex = mark.visible ? 0 : -1; }
      if (mark.visible) button.style.transform = `translate(${mark.x.toFixed(1)}px, ${mark.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }, []);
  const openStation = useRef<(id: string) => void>(() => {});
  const { place, state, progress, quality: active, setQuality } = usePlace(host, {
    quality, build, onFrame: positionMarks,
    onSelect: useCallback((id: string | null) => { if (id) openStation.current(id); }, []),
    onComponent: useCallback((id: string) => setComponent(id), []),
  });
  const flat = state === "unavailable";

  const open = useCallback((next: Panel, enquiry?: EnquiryTarget) => {
    if (document.activeElement instanceof HTMLElement && !panelRef.current?.contains(document.activeElement)) returnTo.current = document.activeElement;
    if (enquiry) setTarget(enquiry);
    setArrived(true);
    setPanel(next);
    if (next === "bicycle") { setComponent(null); place?.enterInspection(); return; }
    // Keep the bicycle in view while its enquiry is written.
    if (next === "enquiry" && place?.inspecting) return;
    if (place?.inspecting) place.leaveInspection();
    const station = next && stations.find((item) => item.id === PANEL_STATION[next]);
    if (station) void place?.go(station.view);
  }, [place]);
  const close = useCallback(() => {
    setPanel(null); setComponent(null);
    if (place?.inspecting) place.leaveInspection();
    const back = returnTo.current;
    if (back?.isConnected && back.tabIndex >= 0) back.focus(); else place?.place.canvas.focus({ preventScroll: true });
  }, [place]);
  useEffect(() => { openStation.current = (id) => open(STATION_PANEL[id] ?? null); }, [open]);

  const changeBuild = useCallback((next: Record<string, string>) => {
    const result = resolveBuild(next);
    setBuild(result.build as Build);
    setNotes(result.changed.map((item) => item.slot));
    place?.fit(result.build);
  }, [place]);
  const showOnStand = useCallback((item: Listing) => { if (item.build) changeBuild(item.build as Build); open("bicycle"); }, [changeBuild, open]);

  // A direct link opens the matching part of the workshop once the place is ready. Without 3D the panel opens at once.
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || (state !== "ready" && !flat)) return;
    entered.current = true;
    const at = entry === "inspect" || entry === "build" ? "bicycle" : entry === "service" ? "service" : entry === "bicycles" ? "bicycles" : null;
    if (at) open(at);
    else if (entry === "workshop") { setArrived(true); void place?.go(place.views.workshop); }
  }, [state, flat, entry, open, place]);

  useEffect(() => { try { const text = localStorage.getItem(SAVED), parts = text && decodeBuild(text); if (parts) setSaved(resolveBuild(parts).build as Build); } catch { /* storage can be blocked */ } }, []);
  useEffect(() => { if (panel) panelRef.current?.focus({ preventScroll: true }); }, [panel]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape" && panel) { event.preventDefault(); close(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [panel, close]);

  // Centre the bicycle in the space that the panel leaves.
  const inspecting = panel === "bicycle";
  useEffect(() => {
    const element = panelRef.current;
    if (!place || !element || !panel) return;
    const measure = () => {
      const wide = window.matchMedia("(min-width: 760px)").matches, box = element.getBoundingClientRect();
      place.offset(wide ? box.width : 0, wide ? 0 : box.height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [place, panel]);

  const navigation = useMemo(() => ([["bicycle", "Inspect a bicycle"], ["bicycles", "Bicycles"], ["service", "Servicing"], ["projects", "Restorations"], ["community", "Community"]] as const), []);

  return (
    <main className={styles.root} data-flat={flat} data-panel={panel ?? "none"}>
      <div ref={host} className={styles.stage} hidden={flat} />
      {!flat && state !== "ready" && (
        <div className={styles.loading} role="status">
          <p className={styles.wordmark}>Crankhaus</p>
          <div className={styles.track}><span style={{ transform: `scaleX(${Math.max(0.03, progress)})` }} /></div>
          <p>Opening the workshop</p>
        </div>
      )}
      {!flat && state === "ready" && (
        <div className={styles.marks} aria-label="Things to use in the workshop">
          {stations.map((station) => (
            <button key={station.id} type="button" className={styles.mark} data-shown="false" tabIndex={-1}
              ref={(node) => { if (node) marks.current.set(station.id, node); else marks.current.delete(station.id); }} onClick={() => open(STATION_PANEL[station.id])}>
              {station.short}
            </button>
          ))}
        </div>
      )}

      <header className={styles.bar}>
        <h1 className={styles.wordmark}>Crankhaus</h1>
        <nav className={styles.nav} aria-label="Workshop">
          {navigation.map(([id, label]) => <button key={id} type="button" aria-current={panel === id ? "true" : undefined} onClick={() => open(id)}>{label}</button>)}
        </nav>
        <button type="button" className={styles.helpButton} onClick={() => open("help")}>Help and settings</button>
      </header>

      {!arrived && state === "ready" && (
        <section className={styles.arrival} aria-labelledby="arrival-title">
          <h2 id="arrival-title">The old Rising Sun service station, now a bicycle workshop.</h2>
          <p className={styles.forKeys}>Drag to look around. Walk with W A S D or the arrow keys.</p>
          <p className={styles.forTouch}>Drag to look around. Use the labels and the menu to move.</p>
          <div className={styles.row}>
            <button type="button" className={styles.primary} onClick={() => { setArrived(true); void place?.go(place.views.workshop); }}>Walk in</button>
            <button type="button" className={styles.secondary} onClick={() => open("bicycle")}>Inspect the bicycle on the stand</button>
          </div>
        </section>
      )}

      <p className={styles.preview}>
        Owner preview.{content.source === "demo" ? " Listings are examples and enquiries are not sent." : ""}{" "}
        <button type="button" onClick={() => open("feedback")}>Give feedback</button>
      </p>

      {flat && !panel && (
        <section className={styles.flat}>
          <h2>The 3D workshop is not available in this browser.</h2>
          <p>You can still plan a build, browse bicycles and write an enquiry.</p>
          <div className={styles.row}>{navigation.map(([id, label]) => <button key={id} type="button" className={styles.secondary} onClick={() => open(id)}>{id === "bicycle" ? "Plan a build" : label}</button>)}</div>
        </section>
      )}

      {panel && (
        <section ref={panelRef} className={styles.panel} data-kind={panel} tabIndex={-1} aria-labelledby="panel-title">
          <div className={styles.panelHead}>
            <h2 id="panel-title">{TITLES[panel]}</h2>
            <button type="button" className={styles.close} onClick={close}>Close</button>
          </div>
          <div className={styles.panelBody}>
            {panel === "bicycle" && (
              <BicyclePanel place={place} build={build} replaced={notes} component={component} onComponent={setComponent} onBuild={changeBuild} saved={saved}
                onSave={(text) => { try { localStorage.setItem(SAVED, text); setSaved(build); return true; } catch { return false; } }}
                onEnquire={(kind) => open("enquiry", { kind, build })} startOnBuild={entry === "build"} />
            )}
            {panel === "bicycles" && <ListingsPanel content={content} has3d={!flat} onStand={showOnStand} onEnquire={(item) => open("enquiry", { kind: "bicycle", reference: { title: item.title, workId: item.workId } })} />}
            {panel === "projects" && <ProjectsPanel content={content} has3d={!flat} onStand={showOnStand} onEnquire={(kind, item) => open("enquiry", { kind, reference: item && { title: item.title, workId: item.workId } })} />}
            {panel === "community" && <CommunityPanel content={content} onEnquire={(item) => open("enquiry", { kind: "community", reference: { title: item.title, workId: item.workId } })} />}
            {panel === "artwork" && <ArtworkPanel content={content} />}
            {panel === "service" && <EnquiryForm key="service" content={content} target={{ kind: "service" }} />}
            {panel === "enquiry" && <EnquiryForm key={`${target.kind}-${target.reference?.title ?? ""}`} content={content} target={target} />}
            {panel === "feedback" && <FeedbackForm />}
            {panel === "help" && <HelpPanel content={content} quality={active} onQuality={setQuality} has3d={!flat} onGo={(view) => { close(); void place?.go(place.views[view]); }} />}
          </div>
        </section>
      )}
      <span className={styles.srOnly} aria-live="polite">{inspecting ? "Inspecting the bicycle. Drag or use the arrow keys to turn it." : ""}</span>
    </main>
  );
}
