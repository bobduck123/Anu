"use client";


import { useState } from "react";
import type { CrankhausContent, Listing, Notice, Project } from "@/lib/presence/crankhaus/content";
import type { Quality } from "./usePlace";
import styles from "./crankhaus.module.css";

const Empty = ({ children }: { children: string }) => <p className={styles.empty}>{children}</p>;
const Facts = ({ item }: { item: Listing }) => item.facts.length > 0 && <dl className={styles.facts}>{item.facts.map(([label, value], i) => <div key={`${label}-${i}`}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
const Status = ({ item }: { item: Listing }) => <p className={styles.status}>{[item.status, item.price].filter(Boolean).join(", ") || "Ask the workshop about availability and price"}</p>;

export function ListingsPanel({ content, has3d, onStand, onEnquire }: { content: CrankhausContent; has3d: boolean; onStand(item: Listing): void; onEnquire(item: Listing): void }) {
  if (!content.bicycles.length) return <Empty>No bicycles are listed at the moment.</Empty>;
  return (
    <>
      <p className={styles.quiet}>{content.source === "demo" ? "These are examples. The bicycles in the 3D room are generic models, not stock." : "The bicycles in the 3D room are generic models. These listings are kept by the workshop."}</p>
      {content.bicycles.map((item) => (
        <article key={item.id} className={styles.card}>
          {item.pictures[0] && <img src={item.pictures[0].src} alt={item.pictures[0].alt} loading="lazy" />}
          <h3>{item.title}</h3><Status item={item} />
          <p>{item.description}</p><Facts item={item} />
          <div className={styles.row}>
            <button type="button" className={styles.primary} onClick={() => onEnquire(item)}>Ask about it</button>
            {has3d && item.build && <button type="button" className={styles.secondary} onClick={() => onStand(item)}>Put a similar one on the stand</button>}
          </div>
        </article>
      ))}
    </>
  );
}

export function ProjectsPanel({ content, has3d, onStand, onEnquire }: { content: CrankhausContent; has3d: boolean; onStand(item: Listing): void; onEnquire(kind: "restoration" | "custom_build", item?: Project): void }) {
  return (
    <>
      {content.source === "demo" && <p className={styles.quiet}>These are example projects. They do not show work done by Crankhaus.</p>}
      {!content.projects.length && <Empty>No projects have been added yet.</Empty>}
      {content.projects.map((item) => (
        <article key={item.id} className={styles.card}>
          {item.before && item.after ? <Compare before={item.before} after={item.after} /> : item.after && <img src={item.after.src} alt={item.after.alt} loading="lazy" />}
          <h3>{item.title}</h3>
          {(item.status || item.year) && <p className={styles.status}>{[item.status, item.year].filter(Boolean).join(", ")}</p>}
          <p>{item.description}</p><Facts item={item} />
          {has3d && item.build && <div className={styles.row}><button type="button" className={styles.secondary} onClick={() => onStand(item)}>Put a similar one on the stand</button></div>}
        </article>
      ))}
      <div className={styles.foot}><div className={styles.row}>
        <button type="button" className={styles.primary} onClick={() => onEnquire("restoration")}>Ask about a restoration</button>
        <button type="button" className={styles.secondary} onClick={() => onEnquire("custom_build")}>Ask about a custom build</button>
      </div></div>
    </>
  );
}

function Compare({ before, after }: { before: { src: string; alt: string }; after: { src: string; alt: string } }) {
  const [split, setSplit] = useState(50);
  return (
    <div className={styles.compare}>
      <div className={styles.comparePictures}>
        <img src={after.src} alt={after.alt} /><img src={before.src} alt={before.alt} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} /><span style={{ left: `${split}%` }} />
      </div>
      <label className={styles.slider}><span>Before</span><input type="range" min={0} max={100} value={split} onChange={(event) => setSplit(Number(event.target.value))} aria-label="Compare before and after" aria-valuetext={`${split} percent before`} /><span>After</span></label>
    </div>
  );
}

export function CommunityPanel({ content, onEnquire }: { content: CrankhausContent; onEnquire(item: Notice): void }) {
  return (
    <>
      {content.notice && <p className={styles.note}>{content.notice}</p>}
      {content.source === "demo" && <p className={styles.quiet}>These are examples. No rides or events are scheduled here.</p>}
      {!content.community.length && <Empty>Nothing is on the noticeboard at the moment.</Empty>}
      {content.community.map((item) => (
        <article key={item.id} className={styles.card}>
          {item.picture && <img src={item.picture.src} alt={item.picture.alt} loading="lazy" />}
          <h3>{item.title}</h3>{item.when && <p className={styles.status}>{item.when}</p>}<p>{item.description}</p>
          <div className={styles.row}>
            <button type="button" className={styles.secondary} onClick={() => onEnquire(item)}>Ask about it</button>
            {item.url && /^https?:/.test(item.url) && <a className={styles.secondary} href={item.url} rel="noopener noreferrer" target="_blank">More details</a>}
          </div>
        </article>
      ))}
    </>
  );
}

export function ArtworkPanel({ content }: { content: CrankhausContent }) {
  if (!content.artwork.length) return <Empty>The prints on this wall are placeholder drawings.</Empty>;
  return <>{content.artwork.map((item) => <article key={item.id} className={styles.card}>{item.picture && <img src={item.picture.src} alt={item.picture.alt} loading="lazy" />}<h3>{item.title}</h3>{item.when && <p className={styles.status}>{item.when}</p>}<p>{item.description}</p></article>)}</>;
}

const LEVELS: [Quality, string, string][] = [["performance", "Light", "For phones and older computers"], ["standard", "Standard", "For most computers"], ["high", "High", "For a recent graphics card"]];
export function HelpPanel({ content, quality, has3d, onQuality, onGo }: { content: CrankhausContent; quality: Quality | null; has3d: boolean; onQuality(level: Quality): void; onGo(view: "forecourt" | "workshop"): void }) {
  return (
    <>
      {has3d && (
        <>
          <dl className={styles.facts}>
            <div><dt>Look</dt><dd>Drag, or swipe</dd></div><div><dt>Walk</dt><dd>W A S D or the arrow keys</dd></div><div><dt>Use something</dt><dd>Select its label, or face it and press E</dd></div><div><dt>Bicycle</dt><dd>Drag to turn, scroll or pinch to move closer</dd></div><div><dt>Close a panel</dt><dd>Escape</dd></div>
          </dl>
          <div className={styles.row}>
            <button type="button" className={styles.secondary} onClick={() => onGo("forecourt")}>Go to the forecourt</button><button type="button" className={styles.secondary} onClick={() => onGo("workshop")}>Go to the workshop</button>
          </div>
          <fieldset>
            <legend>Picture quality</legend>
            {LEVELS.map(([id, label, note]) => <label key={id} className={styles.choice}><input type="radio" name="quality" checked={quality === id} onChange={() => onQuality(id)} /><span><b>{label}</b><small>{note}</small></span></label>)}
          </fieldset>
        </>
      )}
      <h3>About this place</h3>
      <p>The building and room were rebuilt from photographs taken in December 2026. Some sizes are estimates. Posters, products and bicycles are generic stand-ins.</p>
      <h3>For the workshop</h3>
      <p>Bicycles, projects, rides, services and availability are edited in the existing Presence studio. Anything published there replaces the examples here.</p>
      {content.nodeId !== null && <p><a href={`/studio/${content.nodeId}/works`}>Open the studio</a></p>}
    </>
  );
}
