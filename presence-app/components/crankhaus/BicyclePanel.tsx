"use client";

import { useEffect, useRef, useState } from "react";
import { encodeBuild } from "@/lib/presence/crankhaus/enquiry";
import { PROVISIONAL, components, conflict, frames, options, paints, partOption, standard, tapes } from "@/runtimes/realm/integrations/crankhaus/bicycle/spec.js";
import type { Build } from "./CrankhausExperience";
import type { PlaceApi } from "./usePlace";
import styles from "./crankhaus.module.css";

type ComponentId = keyof typeof components;
type Slot = keyof typeof options;
interface Part { id: string; label: string; note?: string }
interface ComponentNote { label: string; group: string; text: string; slot?: Slot }
const notes = components as Record<string, ComponentNote>;
const SLOT_LABELS: Record<Slot, string> = { bars: "Handlebar", wheels: "Wheels", tyres: "Tyres", drivetrain: "Gearing", saddle: "Saddle", fittings: "Fittings" };
const GROUPS = [...new Set(Object.values(notes).map((item) => item.group))];

export function BicyclePanel({ place, build, replaced, component, saved, startOnBuild, onComponent, onBuild, onSave, onEnquire }: {
  place: PlaceApi | null; build: Build; replaced: string[]; component: string | null; saved: Build | null; startOnBuild: boolean;
  onComponent(id: string | null): void; onBuild(build: Build): void; onSave(text: string): boolean; onEnquire(kind: "custom_build" | "restoration"): void;
}) {
  const [tab, setTab] = useState<"parts" | "build">(startOnBuild || !place ? "build" : "parts");
  const [spread, setSpread] = useState(0);
  const [turning, setTurning] = useState(false);
  const [message, setMessage] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const available = place?.bicycle.components ?? Object.keys(components);
  const selected = component && available.includes(component) ? notes[component] : null;

  useEffect(() => { place?.explode(spread); }, [place, spread]);
  useEffect(() => { place?.spin(turning); return () => place?.spin(false); }, [place, turning]);
  useEffect(() => { if (component) setTab("parts"); }, [component]);

  const choose = (id: string | null) => { onComponent(id); place?.select(id); };
  const change = (patch: Partial<Build>) => { setMessage(""); onBuild({ ...build, ...patch } as Build); };
  const save = () => setMessage(onSave(encodeBuild(build)) ? "Saved in this browser." : "This browser blocks saving. Copy the link instead.");
  const share = async () => {
    const url = new URL(window.location.href);
    url.search = ""; url.searchParams.set("view", "build"); url.searchParams.set("build", encodeBuild(build));
    try { await navigator.clipboard.writeText(url.href); setMessage("Link copied."); } catch { setMessage(url.href); }
  };

  return (
    <>
      {place && <div className={styles.controls}>
        <label className={styles.slider}>
          <span>Take apart</span>
          <input type="range" min={0} max={100} value={Math.round(spread * 100)} onChange={(event) => setSpread(Number(event.target.value) / 100)} aria-valuetext={spread === 0 ? "Assembled" : `${Math.round(spread * 100)} percent apart`} />
        </label>
        <div className={styles.row}>
          <button type="button" className={styles.small} onClick={() => setSpread(spread > 0 ? 0 : 1)}>{spread > 0 ? "Put back together" : "Take fully apart"}</button>
          <button type="button" className={styles.small} aria-pressed={turning} onClick={() => setTurning(!turning)}>Turn the pedals</button>
          <button type="button" className={styles.small} onClick={() => place?.turn(Math.PI)}>See other side</button>
          <button type="button" className={styles.small} onClick={() => choose(null)}>Whole bicycle</button>
        </div>
      </div>}

      <div className={styles.tabs} role="tablist" aria-label="Bicycle">
        {([["parts", "Parts"], ["build", "Change the build"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="bicycle-tab" onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      <div id="bicycle-tab" role="tabpanel" aria-labelledby={`tab-${tab}`} ref={list}>
        {tab === "parts" && (
          <>
            {selected && component ? (
              <div className={styles.detail} aria-live="polite">
                <h3>{selected.label}</h3>
                <p>{selected.text}</p>
                {selected.slot && (
                  <>
                    <p className={styles.fitted}>Fitted: {partOption(selected.slot, build[selected.slot]).label}</p>
                    <PartChoice slot={selected.slot} build={build} onChange={change} compare />
                  </>
                )}
              </div>
            ) : <p>{place ? "Select a part on the bicycle or in this list." : "Select a part to read about it."}</p>}
            {GROUPS.map((group) => {
              const ids = (Object.keys(components) as ComponentId[]).filter((id) => available.includes(id) && notes[id].group === group);
              return ids.length > 0 && (
                <div key={group} className={styles.group}>
                  <h4>{group}</h4>
                  <div className={styles.chips}>
                    {ids.map((id) => (
                      <button key={id} type="button" aria-pressed={component === id} onClick={() => choose(component === id ? null : id)} onPointerEnter={() => place?.hover(id)} onPointerLeave={() => place?.hover(null)}>{notes[id].label}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === "build" && (
          <div className={styles.builder}>
            <fieldset>
              <legend>Frame</legend>
              {Object.entries(frames).map(([id, frame]) => (
                <label key={id} className={styles.choice}>
                  <input type="radio" name="frame" checked={build.frame === id} onChange={() => onBuild({ ...(standard as Record<string, Build>)[id], paint: build.paint, tape: build.tape })} />
                  <span><b>{frame.label}</b><small>{frame.note}</small></span>
                </label>
              ))}
            </fieldset>
            <fieldset className={styles.swatches}>
              <legend>Paint</legend>
              {paints.map((paint) => (
                <label key={paint.id} title={paint.label}>
                  <input type="radio" name="paint" checked={build.paint === paint.id} onChange={() => change({ paint: paint.id })} />
                  <span style={{ background: paint.color }} /><em>{paint.label}</em>
                </label>
              ))}
            </fieldset>
            <p className={styles.quiet}>Colours are illustrations, not paint codes.</p>
            <fieldset className={styles.swatches}>
              <legend>Tape and grips</legend>
              {tapes.map((tape) => (
                <label key={tape.id} title={tape.label}>
                  <input type="radio" name="tape" checked={build.tape === tape.id} onChange={() => change({ tape: tape.id })} />
                  <span style={{ background: tape.color }} /><em>{tape.label}</em>
                </label>
              ))}
            </fieldset>
            {(Object.keys(options) as Slot[]).map((slot) => <PartChoice key={slot} slot={slot} build={build} onChange={change} />)}
            {replaced.length > 0 && <p role="status" className={styles.note}>Changed to fit this frame: {replaced.map((slot) => SLOT_LABELS[slot as Slot].toLowerCase()).join(", ")}.</p>}
          </div>
        )}
      </div>

      <div className={styles.foot}>
        {message && <p role="status" className={styles.note}>{message}</p>}
        <p className={styles.quiet}>{PROVISIONAL}</p>
        <div className={styles.row}>
          <button type="button" className={styles.primary} onClick={() => onEnquire("custom_build")}>Ask about this build</button>
          <button type="button" className={styles.secondary} onClick={save}>Save build</button>
          <button type="button" className={styles.secondary} onClick={share}>Copy link</button>
          {saved && encodeBuild(saved) !== encodeBuild(build) && <button type="button" className={styles.secondary} onClick={() => onBuild(saved)}>Load saved build</button>}
        </div>
      </div>
    </>
  );
}

function PartChoice({ slot, build, compare = false, onChange }: { slot: Slot; build: Build; compare?: boolean; onChange(patch: Partial<Build>): void }) {
  return (
    <fieldset>
      <legend>{compare ? "Compare alternatives" : SLOT_LABELS[slot]}</legend>
      {(options[slot] as Part[]).map((part) => {
        const reason = conflict(build.frame, slot, part.id);
        return (
          <label key={part.id} className={styles.choice} data-blocked={Boolean(reason)}>
            <input type="radio" name={`${compare ? "compare" : "slot"}-${slot}`} checked={build[slot] === part.id} disabled={Boolean(reason)} onChange={() => onChange({ [slot]: part.id })} />
            <span><b>{part.label}</b>{(reason || part.note) && <small>{reason ?? part.note}</small>}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
