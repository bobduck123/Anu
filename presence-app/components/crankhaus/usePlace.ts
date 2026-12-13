"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type Quality = "performance" | "standard" | "high";
export interface Mark { id: string; visible: boolean; x: number; y: number; distance: number }
interface View { position: number[]; target: number[] }
/** The part of the shared Presence room that this interface uses. */
export interface PlaceApi {
  place: { canvas: HTMLCanvasElement; destroy(): void };
  views: Record<"forecourt" | "entrance" | "workshop" | "floor", View>;
  readonly inspecting: boolean;
  readonly bicycle: { components: string[]; spread: number; selected: string | null };
  fit(build: object): { components: string[] };
  go(view: View): Promise<void>;
  enterInspection(): void;
  leaveInspection(): void;
  select(id: string | null, move?: boolean): void;
  hover(id: string | null): void;
  explode(amount: number): void;
  spin(on: boolean): void;
  turn(yaw: number): void;
  zoom(factor: number): void;
  reset(): void;
  offset(right: number, bottom: number): void;
  stats(): Record<string, unknown>;
}

const KEY = "presence:crankhaus:quality";
const LEVELS: Quality[] = ["performance", "standard", "high"];

function startingQuality(): Quality {
  try { const stored = localStorage.getItem(KEY) as Quality | null; if (stored && LEVELS.includes(stored)) return stored; } catch { /* storage can be blocked */ }
  return window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4 ? "performance" : "standard";
}

export function usePlace(host: RefObject<HTMLDivElement | null>, options: {
  quality: Quality | null; build: object; onFrame(marks: Mark[]): void; onSelect(id: string | null): void; onComponent(id: string): void;
}) {
  const { onFrame, onSelect, onComponent } = options;
  const build = useRef(options.build);
  useEffect(() => { build.current = options.build; });
  const [place, setPlace] = useState<PlaceApi | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [progress, setProgress] = useState(0);
  const [quality, choose] = useState<Quality | null>(options.quality);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let closed = false, room: { destroy(): void } | null = null;
    const level = quality ?? startingQuality();
    if (!quality) { choose(level); return; }
    setState("loading"); setPlace(null); setProgress(0);
    (async () => {
      const { openCrankhaus } = await import("@/runtimes/realm/integrations/crankhaus/room.js");
      if (closed) return;
      const opened = openCrankhaus(element, {
        quality: level, build: build.current, onFrame, onProgress: (value: number) => { if (!closed) setProgress((now) => Math.max(now, value)); },
        select: onSelect, component: onComponent, act: () => opened.place.select(...centreOf(element)),
      } as Parameters<typeof openCrankhaus>[1]);
      room = opened.place;
      const api = (await opened.ready) as unknown as PlaceApi;
      if (closed) return;
      setPlace(api); setState("ready");
      // The capture and benchmark script (integrations/crankhaus/tests/views.mjs) uses this handle.
      (window as unknown as { crankhaus?: PlaceApi }).crankhaus = api;
    })().catch((error: unknown) => {
      if (closed) return;
      console.error("Crankhaus place did not open", error);
      setState("unavailable");
    });
    return () => { closed = true; room?.destroy(); };
  }, [host, quality, onFrame, onSelect, onComponent]);

  const setQuality = useCallback((next: Quality) => { try { localStorage.setItem(KEY, next); } catch { /* keep it for this visit */ } choose(next); }, []);
  return { place, state, progress, quality, setQuality };
}
function centreOf(element: HTMLElement): [number, number] { const box = element.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; }
