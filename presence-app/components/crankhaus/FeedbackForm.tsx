"use client";

import { useState } from "react";
import styles from "./crankhaus.module.css";

const SCALE = ["Not at all", "A little", "Mostly", "Yes"];
const QUESTIONS: [string, string][] = [
  ["accuracy", "Does this feel like your premises?"], ["quality", "Is the picture quality good enough to show customers?"], ["inspection", "Would the bicycle inspection and build tool help your customers?"],
  ["workflows", "Would the enquiry forms give you what you need to reply?"], ["admin", "Would this save you time on messages or admin?"], ["use", "Would you use this for the business?"],
];
const OPEN: [string, string][] = [["wrong", "What is wrong or missing in the building or room?"], ["value", "Which part is most useful, and which is not?"], ["pay", "What would make it worth paying for, and roughly how much?"]];

/** Answers stay in this browser until the owner chooses to save the file. */
export function FeedbackForm() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const set = (id: string, value: string) => { setSaved(false); setAnswers((now) => ({ ...now, [id]: value })); };
  const answered = Object.values(answers).some((value) => value.trim());
  function download() {
    const text = ["Crankhaus owner feedback", new Date().toISOString().slice(0, 10), "", ...[...QUESTIONS, ...OPEN].flatMap(([id, question]) => [question, answers[id]?.trim() || "(no answer)", ""])].join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); link.download = "crankhaus-feedback.txt"; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000); setSaved(true);
  }
  return (
    <div className={styles.form}>
      <p>For the Crankhaus owner. Answer as much as you like. Nothing is sent: you save a file and share it yourself.</p>
      {QUESTIONS.map(([id, question]) => (
        <fieldset key={id} className={styles.scale}>
          <legend>{question}</legend>
          {SCALE.map((label) => <label key={label}><input type="radio" name={`feedback-${id}`} checked={answers[id] === label} onChange={() => set(id, label)} /><span>{label}</span></label>)}
        </fieldset>
      ))}
      {OPEN.map(([id, question]) => <label key={id} className={styles.field}><span>{question}</span><textarea rows={3} value={answers[id] ?? ""} onChange={(event) => set(id, event.target.value)} /></label>)}
      <button type="button" className={styles.primary} disabled={!answered} onClick={download}>Save answers as a file</button>
      {saved && <p role="status" className={styles.note}>Saved as crankhaus-feedback.txt.</p>}
    </div>
  );
}
