"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { QuestView, Scorecard } from "@piprobe/shared";
import { QUEST_CATEGORIES, questKindLabel } from "@piprobe/shared/models";
import { ProbeArc } from "@/components/probe-arc";
import { useSession } from "@/components/session";
import { api } from "@/lib/api";
import { fundQuest } from "@/lib/pi";

type SubmissionRow = {
  id: string;
  status: string;
  rating: number;
  tester: { piUsername: string };
};

export default function HomePage() {
  const { user } = useSession();
  const [category, setCategory] = useState("all");
  const [quests, setQuests] = useState<QuestView[]>([]);
  const [drafts, setDrafts] = useState<QuestView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsFor, setStatsFor] = useState<QuestView | null>(null);

  function load(initial: boolean) {
    if (initial) setLoading(true);
    const query = category === "all" ? "" : `?category=${category}`;
    const open = api<{ quests: QuestView[] }>(`/api/quests${query}`);
    const mine = user
      ? api<{ quests: QuestView[] }>("/api/quests/mine").catch(() => ({ quests: [] as QuestView[] }))
      : Promise.resolve({ quests: [] as QuestView[] });
    Promise.all([open, mine])
      .then(([board, owned]) => {
        setQuests(board.quests);
        setDrafts(owned.quests);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load quests"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load(true);
    function onShow() {
      if (document.visibilityState === "visible") load(false);
    }
    document.addEventListener("visibilitychange", onShow);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load(false);
    }, 20000);
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.clearInterval(timer);
    };
  }, [category, user]);

  useEffect(() => {
    if (window.location.hash === "#drafts") {
      document.getElementById("drafts")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [drafts, loading]);

  const visibleDrafts = drafts.filter((quest) => matchesCategory(quest, category));
  const visibleQuests = quests.filter((quest) => matchesCategory(quest, category));

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4">
      <ProbeArc />
      <section className="tray p-3 sm:p-4">
        <div className="flex flex-wrap gap-2">
          <Filter current={category} value="all" onChange={setCategory} />
          {QUEST_CATEGORIES.map((value) => (
            <Filter key={value} current={category} value={value} onChange={setCategory} />
          ))}
        </div>
        <div className="mt-3" aria-busy={loading}>
          {loading ? (
            <ul className="grid gap-2 md:grid-cols-2" aria-label="Loading quests">
              {["a", "b", "c", "d"].map((id) => (
                <li key={id} className="skel h-[4.25rem]" />
              ))}
            </ul>
          ) : null}
          {error ? <p className="text-sm text-copper">{error}</p> : null}
          {user ? (
            <section id="drafts" className="mb-4" aria-labelledby="draft-quests">
              <h2 id="draft-quests" className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">
                Draft quests
              </h2>
              {visibleDrafts.length === 0 ? (
                <p className="mt-2 text-sm">{category === "all" ? "No drafts." : "No drafts in this type."}</p>
              ) : null}
              <ul className="mt-2 grid gap-2">
                {visibleDrafts.map((quest) => (
                  <DraftCard key={quest.id} quest={quest} onChange={() => load(false)} />
                ))}
              </ul>
            </section>
          ) : null}
          <h2 className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">Open quests</h2>
          {!loading && !error && visibleQuests.length === 0 ? <p className="mt-2 text-sm">No open quests yet.</p> : null}
          {!loading ? (
            <ul className="mt-2 grid gap-2 md:grid-cols-2">
              {visibleQuests.map((quest) => (
                <li key={quest.id} className="rounded-2xl border-2 border-ink bg-white shadow-[0_4px_0_#0c3f3a]">
                  <Link href={`/quests/${quest.id}`} className="block px-3 py-2">
                    <span className="flex items-start justify-between gap-2">
                      <span className="serif min-w-0 text-lg break-words">{quest.title}</span>
                      <span className="shrink-0 text-xs">{quest.rewardPerSlot} Pi each</span>
                    </span>
                    <span className="mt-1 block text-xs text-moss">
                      {quest.appName} · {questKindLabel(quest.category)} · {quest.slotsTaken} of {quest.slots} testers
                    </span>
                  </Link>
                  {user?.id === quest.developerId ? (
                    <div className="px-3 pb-2">
                      <button className="nav-pill px-3 py-1 text-sm" type="button" onClick={() => setStatsFor(quest)}>
                        View stats
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
      {statsFor ? <StatsDialog quest={statsFor} onClose={() => setStatsFor(null)} /> : null}
    </div>
  );
}

function DraftCard({ quest, onChange }: { quest: QuestView; onChange: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <li className="rounded-2xl border-2 border-ink bg-white p-3">
      <p className="serif text-lg">{quest.title}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <p className="glass-pill">
          <span>App</span>
          {quest.appName}
        </p>
        <p className="glass-pill">
          <span>Type</span>
          {questKindLabel(quest.category)}
        </p>
        <p className="glass-pill">
          <span>Pay</span>
          {quest.rewardPerSlot} Pi each
        </p>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{quest.instructions}</p>
      <p className="mt-2 text-sm">
        {quest.slots} testers · you pay {quest.totalFunded} Pi
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {quest.status === "DRAFT" ? (
          <Link className="nav-pill px-4 py-2 text-sm" href={`/quests/${quest.id}/edit`}>
            Edit
          </Link>
        ) : null}
        <button
          className="key text-sm"
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setMessage(null);
            fundQuest(quest)
              .then(() => onChange())
              .catch((err: unknown) => {
                setMessage(err instanceof Error ? err.message : "Payment failed");
                setBusy(false);
              });
          }}
        >
          Fund {quest.totalFunded} Pi
        </button>
        <button
          className="nav-pill px-4 py-2 text-sm"
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setMessage(null);
            api(`/api/quests/${quest.id}/cancel`, { method: "POST" })
              .then(() => onChange())
              .catch((err: unknown) => {
                setMessage(err instanceof Error ? err.message : "Failed to delete draft");
                setBusy(false);
              });
          }}
        >
          Delete
        </button>
      </div>
      {message ? <p className="mt-2 text-sm text-copper">{message}</p> : null}
    </li>
  );
}

function StatsDialog({ quest, onClose }: { quest: QuestView; onClose: () => void }) {
  const [health, setHealth] = useState<number | null>(null);
  const [rows, setRows] = useState<SubmissionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    function load() {
      Promise.all([
        api<Scorecard>(`/api/apps/${quest.appId}`),
        api<{ submissions: SubmissionRow[] }>(`/api/quests/${quest.id}/submissions`),
      ])
        .then(([card, body]) => {
          if (stop) return;
          setHealth(card.app.healthScore);
          setRows(body.submissions);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!stop) setError(err instanceof Error ? err.message : "Could not load stats");
        });
    }
    load();
    const timer = window.setInterval(load, 15000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [quest.appId, quest.id]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const counts = countStatuses(rows ?? []);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-[rgba(34,61,61,0.35)] p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-title"
        className="tray max-h-[80dvh] w-full max-w-lg overflow-auto p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="stats-title" className="text-2xl">
            {quest.title}
          </h2>
          <button className="nav-pill px-3 py-1 text-sm" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="mt-3 text-sm">
          Public health {health === null ? "…" : health.toFixed(0)} · {quest.slotsTaken} of {quest.slots} testers
        </p>
        <p className="mt-1 text-sm">
          {counts.pending} waiting · {counts.approved} paid · {counts.rejected} rejected · {counts.flagged} flagged
        </p>
        {error ? <p className="mt-2 text-sm text-copper">{error}</p> : null}
        <ul className="mt-3 grid gap-2">
          {(rows ?? []).map((row) => (
            <li key={row.id} className="text-sm">
              {row.tester.piUsername} · {row.status} · rating {row.rating}
            </li>
          ))}
        </ul>
        {rows && rows.length === 0 ? <p className="mt-2 text-sm">No submissions yet.</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link className="key text-sm" href={`/quests/${quest.id}/review`}>
            Review submissions
          </Link>
          <Link className="nav-pill px-3 py-1.5 text-sm" href={`/apps/${quest.appId}`}>
            Public health
          </Link>
        </div>
      </div>
    </div>
  );
}

function countStatuses(rows: SubmissionRow[]) {
  const counts = { pending: 0, approved: 0, rejected: 0, flagged: 0 };
  for (const row of rows) {
    switch (row.status) {
      case "PENDING":
        counts.pending += 1;
        break;
      case "APPROVED":
      case "AUTO_APPROVED":
        counts.approved += 1;
        break;
      case "REJECTED":
        counts.rejected += 1;
        break;
      case "FLAGGED":
        counts.flagged += 1;
        break;
      default:
        break;
    }
  }
  return counts;
}

function matchesCategory(quest: QuestView, category: string) {
  return category === "all" || quest.category === category;
}

function Filter({ current, value, onChange }: { current: string; value: string; onChange: (value: string) => void }) {
  return (
    <button className="chip" aria-pressed={current === value} onClick={() => onChange(value)} type="button">
      {value}
    </button>
  );
}
