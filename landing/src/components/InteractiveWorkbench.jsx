"use client";

import { useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  AlignLeft,
  Link2,
  BookOpen,
  Layers,
  CheckCircle2,
  Search,
  Bot,
  ArrowRight,
} from "lucide-react";
import { appHref } from "@/lib/appUrl";
import styles from "./InteractiveWorkbench.module.css";

const INPUT_SOURCES = [
  {
    id: "pdf",
    label: "PDF / Slides",
    icon: FileText,
    file: "Cell_Biology_Ch4.pdf",
    meta: "14 pages · Extracted cleanly",
    excerptHeading: "4.2 The Chemiosmotic Coupling Hypothesis",
    excerptBody:
      "During cellular respiration, high-energy electrons transit through Complexes I–IV, driving proton translocation across the inner mitochondrial membrane.",
    highlight:
      "Key excerpt: The electrochemical proton gradient powers ATP Synthase (F₀F₁) phosphorylation of ADP into ATP.",
  },
  {
    id: "image",
    label: "Image / Notes",
    icon: ImageIcon,
    file: "Lecture_Whiteboard_Photo.jpg",
    meta: "OCR Extracted · Math & text",
    excerptHeading: "Handwritten Lecture Capture",
    excerptBody:
      "Rate-limiting step in glycolysis: PFK-1 catalyzes Fructose-6-P -> Fructose-1,6-bisphosphate, inhibited by high ATP and citrate.",
    highlight:
      "OCR anchor: Reaction pathway and allosteric regulators extracted into clean text.",
  },
  {
    id: "text",
    label: "Paste Notes",
    icon: AlignLeft,
    file: "Macroeconomics_Unit2_Notes.txt",
    meta: "1,180 words · Ready",
    excerptHeading: "Monetary Policy & Interest Channels",
    excerptBody:
      "Central bank open-market purchases expand bank reserves, lowering short-term nominal interest rates and stimulating investment.",
    highlight:
      "Source passage: IS-LM equilibrium shifts outward as borrowing costs decline.",
  },
  {
    id: "link",
    label: "Web Topic",
    icon: Link2,
    file: "Topic Prompt: Constitutional Law",
    meta: "Syllabus outline · Structured",
    excerptHeading: "Judicial Review & Separation of Powers",
    excerptBody:
      "Focus on landmark doctrinal tests, burden of proof standards, and comparing strict vs. intermediate scrutiny.",
    highlight:
      "Topic scope: Structured around exam-tested legal doctrines and comparisons.",
  },
];

const OUTPUT_MODES = [
  {
    id: "notes",
    label: "AI Notes",
    icon: BookOpen,
    badge: "Structured Outline",
    title: "Executive Cognitive Takeaway",
    summary:
      "ATP synthesis relies on proton-motive force generated across the inner mitochondrial membrane rather than direct substrate phosphorylation alone.",
    items: [
      "1. Proton Motive Force (PMF): Electrical + chemical H+ gradient (ΔpH).",
      "2. Stoichiometry: ~4 H+ ions pass through ATP Synthase per ATP molecule.",
      "3. Regulation: Uncouplers collapse the gradient and release energy as heat.",
    ],
    ctaPath: "/register",
    ctaText: "Generate Notes Free",
  },
  {
    id: "flashcards",
    label: "Flashcards",
    icon: Layers,
    badge: "SM-2 Active Recall",
    title: "What enzyme harnesses the proton gradient to synthesize ATP?",
    summary:
      "Answer: ATP Synthase (Complex V / F₀F₁ complex) embedded in the inner mitochondrial membrane.",
    items: [
      "Again (1m) — Missed concept, review right away",
      "Hard (10m) — Hesitated on recall",
      "Good (1d) · Easy (4d) — Spaced out automatically",
    ],
    ctaPath: "/flashcards/create",
    ctaText: "Create Flashcards Free",
  },
  {
    id: "quiz",
    label: "Smart Quiz",
    icon: CheckCircle2,
    badge: "Practice Question",
    title: "If an uncoupler makes the inner membrane permeable to H+, what happens?",
    summary:
      "Correct choice: B) Electron transport continues while ATP synthesis drops sharply.",
    items: [
      "A) Electron transport stops immediately",
      "B) Proton gradient dissipates as heat; ATP output drops (Correct)",
      "C) Glycolysis reverses into gluconeogenesis",
    ],
    ctaPath: "/quiz/create",
    ctaText: "Generate Practice Quiz",
  },
  {
    id: "notebook",
    label: "Cited Notebook",
    icon: Search,
    badge: "Vector RAG",
    title: "Grounded Answer From Your Uploaded Chapter",
    summary:
      "Based on your indexed Cell_Biology_Ch4 document chunks, Mitchell's chemiosmotic model pairs redox electron flow with mechanical rotation of the F₁ rotor.",
    items: [
      "Namespace isolated to your user account",
      "Answers stay anchored in your uploaded PDF text",
      "Ask follow-ups without leaving the chapter context",
    ],
    ctaPath: "/notebook",
    ctaText: "Open Cited Notebook",
  },
  {
    id: "tutor",
    label: "AI Tutor",
    icon: Bot,
    badge: "Guided Explanation",
    title: "Tutor Check-In: Can You Predict the Gradient Effect?",
    summary:
      "Think of the intermembrane space like water behind a dam. Before jumping to the answer, what happens if you poke a hole in the dam wall?",
    items: [
      "Guides you step-by-step instead of just dumping answers",
      "Adapts explanations to your course level",
      "Supports KaTeX math and chemical equations",
    ],
    ctaPath: "/register",
    ctaText: "Study With AI Tutor",
  },
];

export default function InteractiveWorkbench() {
  const [sourceId, setSourceId] = useState("pdf");
  const [modeId, setModeId] = useState("notes");

  const activeSource =
    INPUT_SOURCES.find((item) => item.id === sourceId) || INPUT_SOURCES[0];
  const activeMode =
    OUTPUT_MODES.find((item) => item.id === modeId) || OUTPUT_MODES[0];

  return (
    <div className={styles.workbench} data-testid="interactive-workbench">
      <div className={styles.topBar}>
        <div className={styles.group} role="tablist" aria-label="Input formats">
          <span className={styles.groupLabel}>Input</span>
          {INPUT_SOURCES.map((src) => {
            const Icon = src.icon;
            const selected = src.id === sourceId;
            return (
              <button
                key={src.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSourceId(src.id)}
                className={`${styles.chip} ${selected ? styles.chipActive : ""}`}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{src.label}</span>
              </button>
            );
          })}
        </div>

        <div className={styles.group} role="tablist" aria-label="Study output modes">
          <span className={styles.groupLabel}>Output</span>
          {OUTPUT_MODES.map((mode) => {
            const Icon = mode.icon;
            const selected = mode.id === modeId;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setModeId(mode.id)}
                className={`${styles.modeBtn} ${
                  selected ? styles.modeBtnActive : ""
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.panes}>
        <div className={styles.sourcePane}>
          <div className={styles.fileHeader}>
            <div>
              <div
                style={{
                  fontSize: "13.5px",
                  fontWeight: 700,
                  color: "var(--ink-heading)",
                }}
              >
                {activeSource.file}
              </div>
              <div style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                {activeSource.meta}
              </div>
            </div>
            <span className="pill-badge mono-tag" style={{ fontSize: "11px" }}>
              Source Ready
            </span>
          </div>

          <div
            style={{
              fontSize: "15px",
              fontWeight: 700,
              color: "var(--ink-heading)",
              marginBottom: "8px",
            }}
          >
            {activeSource.excerptHeading}
          </div>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-body)" }}>
            {activeSource.excerptBody}
          </p>
          <div className={styles.excerptBox}>{activeSource.highlight}</div>
        </div>

        <div className={styles.outputPane}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <span className="pill-badge mono-tag">{activeMode.badge}</span>
            <span className="mono-tag" style={{ color: "var(--ink-muted)" }}>
              StudeQ Preview
            </span>
          </div>

          <h2
            style={{
              fontSize: "17px",
              fontWeight: 700,
              color: "var(--ink-heading)",
              marginBottom: "8px",
            }}
          >
            {activeMode.title}
          </h2>
          <p
            style={{
              margin: "0 0 14px",
              fontSize: "14px",
              color: "var(--ink-body)",
            }}
          >
            {activeMode.summary}
          </p>

          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {activeMode.items.map((line) => (
              <li
                key={line}
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "var(--bg-canvas)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "13.5px",
                  color: "var(--ink-heading)",
                }}
              >
                {line}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.bottomBar}>
        <span style={{ fontSize: "13px", color: "var(--ink-muted)" }}>
          Sample preview · Upload your own PDF, notes, or image inside StudeQ
        </span>
        <a
          href={appHref(activeMode.ctaPath)}
          className="btn-primary"
          style={{ padding: "10px 18px", fontSize: "14px" }}
        >
          <span>{activeMode.ctaText}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
