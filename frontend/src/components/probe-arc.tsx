"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import Link from "next/link";

const DWELL_MS = 2500;

const stations = [
  {
    id: "escrow",
    roman: "I",
    label: "Escrow",
    who: "Developer",
    line: "The developer pays for each tester up front, plus a 10% fee. The Pi waits until those testers are paid.",
    href: "/quests/new",
    cta: "Fund a quest",
  },
  {
    id: "probe",
    roman: "II",
    label: "Probe",
    who: "Pioneer",
    line: "A Pioneer takes one open spot and writes what they found. Short or copied reports are not paid.",
    href: "/",
    cta: "See open quests",
  },
  {
    id: "review",
    roman: "III",
    label: "Review",
    who: "Developer",
    line: "The developer approves the report, or 72 hours with no reply does. A short or copied report is never paid.",
    href: "/me",
    cta: "Your standing",
  },
  {
    id: "payout",
    roman: "IV",
    label: "Payout",
    who: "Pioneer",
    line: "That Pioneer is paid in Pi. Each report is paid once.",
    href: "/",
    cta: "Open the board",
  },
  {
    id: "score",
    roman: "V",
    label: "Score",
    who: "Anyone",
    line: "When the test ends, the app gets a public score. The notes stay private.",
    href: "/",
    cta: "Browse quests",
  },
] as const;

export function ProbeArc() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [snap, setSnap] = useState(false);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const station = stations[index] ?? stations[0];
  const running = !paused && !hidden && !reduced;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      setReduced(media.matches);
      if (media.matches) setPaused(true);
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => {
      const next = (index + 1) % stations.length;
      if (next === 0) setSnap(true);
      setIndex(next);
    }, DWELL_MS);
    return () => window.clearTimeout(id);
  }, [index, running]);

  useEffect(() => {
    if (!snap) return;
    const id = window.requestAnimationFrame(() => setSnap(false));
    return () => window.cancelAnimationFrame(id);
  }, [snap]);

  function show(next: number, hold: boolean, moveFocus = false) {
    const clamped = (next + stations.length) % stations.length;
    if (hold) setPaused(true);
    setIndex(clamped);
    if (moveFocus) tabs.current[clamped]?.focus();
  }

  function onRailKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (event.key === "Home") show(0, true, true);
    else if (event.key === "End") show(stations.length - 1, true, true);
    else show(index + (event.key === "ArrowRight" ? 1 : -1), true, true);
  }

  return (
    <section className="space-y-3" aria-label="How PiProbe works">
      <div
        className="rail"
        role="tablist"
        aria-label="Escrow to score"
        data-paused={running ? "false" : "true"}
        data-snap={snap ? "true" : "false"}
        style={{ "--step": index, "--steps": stations.length - 1 } as CSSProperties}
        onKeyDown={onRailKey}
      >
        <span className="rail-track" aria-hidden />
        <span className="rail-fill" aria-hidden />
        {stations.map((item, itemIndex) => (
          <button
            key={item.id}
            ref={(node) => {
              tabs.current[itemIndex] = node;
            }}
            className="orb relative"
            type="button"
            role="tab"
            id={`arc-tab-${item.id}`}
            aria-controls="arc-panel"
            aria-selected={item.id === station.id}
            tabIndex={item.id === station.id ? 0 : -1}
            onClick={() => show(itemIndex, true)}
          >
            <span className="orb-face" aria-hidden>
              <Mark id={item.id} />
            </span>
            <span className="orb-label">
              {item.roman} {item.label}
            </span>
          </button>
        ))}
      </div>
      <div
        key={station.id}
        id="arc-panel"
        role="tabpanel"
        aria-labelledby={`arc-tab-${station.id}`}
        className="tray rise grid items-center gap-3 p-3 sm:grid-cols-[7.5rem_1fr] sm:p-4"
      >
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-[2.5px] border-ink bg-[radial-gradient(circle_at_30%_25%,#fff,#d9fff6_40%,#7ed0c4)] shadow-[0_6px_0_#0c3f3a] sm:h-28 sm:w-28">
          <Mark id={station.id} large />
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">
              {station.roman} · {station.label} · {station.who}
            </p>
            {reduced ? null : (
              <button
                type="button"
                className="text-xs font-semibold tracking-[0.16em] text-moss uppercase"
                aria-pressed={paused}
                onClick={() => setPaused((value) => !value)}
              >
                {paused ? "Play" : "Pause"}
              </button>
            )}
          </div>
          <p className="serif mt-1 text-lg leading-snug sm:text-xl md:text-2xl">{station.line}</p>
          <Link href={station.href} className="key mt-3 text-sm">
            {station.cta}
          </Link>
        </div>
      </div>
    </section>
  );
}

function Mark({ id, large }: { id: (typeof stations)[number]["id"]; large?: boolean }) {
  const size = large ? 48 : 22;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {id === "escrow" ? <Escrow /> : null}
      {id === "probe" ? <Probe /> : null}
      {id === "review" ? <Review /> : null}
      {id === "payout" ? <Payout /> : null}
      {id === "score" ? <Score /> : null}
    </svg>
  );
}

function Escrow() {
  return (
    <g fill="none" stroke="#223D3D" strokeWidth="2.4" strokeLinejoin="round">
      <rect x="22" y="8" width="20" height="48" rx="10" fill="#E7F6F1" />
      <path d="M26 18h12M24 40c4 6 12 6 16 0" stroke="#A16207" />
      <circle cx="32" cy="30" r="7" fill="#F0B429" />
    </g>
  );
}

function Probe() {
  return (
    <g fill="none" stroke="#223D3D" strokeWidth="2.4">
      <circle cx="28" cy="28" r="12" fill="#D9FFF6" />
      <path d="M37 37 L50 50" strokeLinecap="round" />
      <path d="M22 28h12M28 22v12" stroke="#08786A" />
    </g>
  );
}

function Review() {
  return (
    <g fill="none" stroke="#223D3D" strokeWidth="2.4" strokeLinejoin="round">
      <rect x="14" y="10" width="36" height="44" rx="6" fill="#fff" />
      <path d="M22 24h16M22 34h16M22 44h10" />
      <path d="M22 22l2 2 4-5" stroke="#08786A" />
    </g>
  );
}

function Payout() {
  return (
    <g fill="none" stroke="#223D3D" strokeWidth="2.4" strokeLinecap="round">
      <path d="M10 40h28" />
      <path d="M30 32l10 8-10 8" />
      <circle cx="22" cy="22" r="8" fill="#F0B429" />
    </g>
  );
}

function Score() {
  return (
    <g fill="none" stroke="#223D3D" strokeWidth="2.4">
      <circle cx="32" cy="32" r="16" fill="#D9FFF6" />
      <path d="M32 32 L32 20 A12 12 0 0 1 42 36 Z" fill="#08786A" stroke="none" />
      <circle cx="32" cy="32" r="3" fill="#223D3D" />
    </g>
  );
}
