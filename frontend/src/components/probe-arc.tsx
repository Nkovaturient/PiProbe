"use client";

import { useState } from "react";
import Link from "next/link";

const stations = [
  {
    id: "escrow",
    roman: "I",
    label: "Escrow",
    line: "A developer funds slots × reward × 1.10. The pool sits in the app wallet.",
    href: "/quests/new",
    cta: "Fund a quest",
  },
  {
    id: "probe",
    roman: "II",
    label: "Probe",
    line: "One Pioneer, one structured finding. Thin or duplicate reports stay flagged.",
    href: "/",
    cta: "See open quests",
  },
  {
    id: "review",
    roman: "III",
    label: "Review",
    line: "Approval pays the slot. Silence for 72 hours pays it too. A flag never auto-pays.",
    href: "/me",
    cta: "Your standing",
  },
  {
    id: "payout",
    roman: "IV",
    label: "Payout",
    line: "The payout row is written first. Pi is sent only after that row exists.",
    href: "/",
    cta: "Open the board",
  },
  {
    id: "score",
    roman: "V",
    label: "Score",
    line: "A closed quest becomes themes and a public health score. Notes stay private.",
    href: "/",
    cta: "Browse quests",
  },
] as const;

export function ProbeArc() {
  const [id, setId] = useState<(typeof stations)[number]["id"]>("escrow");
  const station = stations.find((item) => item.id === id) ?? stations[0];
  return (
    <section className="space-y-3" aria-label="Probe arc">
      <div className="rail">
        {stations.map((item) => (
          <button key={item.id} className="orb relative" type="button" aria-pressed={item.id === station.id} onClick={() => setId(item.id)}>
            <span className="orb-face" aria-hidden>
              <Mark id={item.id} />
            </span>
            <span className="orb-label">
              {item.roman} {item.label}
            </span>
          </button>
        ))}
      </div>
      <div key={station.id} className="tray rise grid items-center gap-3 p-3 sm:grid-cols-[7.5rem_1fr]">
        <div className="mx-auto grid h-28 w-28 place-items-center rounded-full border-[2.5px] border-ink bg-[radial-gradient(circle_at_30%_25%,#fff,#d9fff6_40%,#7ed0c4)] shadow-[0_6px_0_#0c3f3a]">
          <Mark id={station.id} large />
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">
            {station.roman} · {station.label}
          </p>
          <p className="serif mt-1 text-xl leading-snug md:text-2xl">{station.line}</p>
          <Link href={station.href} className="key mt-3 text-sm">
            {station.cta}
          </Link>
        </div>
      </div>
    </section>
  );
}

function Mark({ id, large }: { id: (typeof stations)[number]["id"]; large?: boolean }) {
  const size = large ? 64 : 28;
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
