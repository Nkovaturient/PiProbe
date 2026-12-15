"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { missingPaymentKeyMessage, networkForSession, type QuestView, type SubStatus } from "@piprobe/shared";
import { questKindLabel } from "@piprobe/shared/models";
import { StatusMark } from "@/components/status-mark";
import { api } from "@/lib/api";
import { httpUrl } from "@/lib/http-url";
import { fundQuest, piSandboxMode } from "@/lib/pi";
import { useSession } from "@/components/session";

type Payload = { quest: QuestView; mySubmission: { id: string; status: SubStatus } | null };

export default function QuestPage() {
  const params = useParams<{ id: string }>();
  const { user } = useSession();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [received, setReceived] = useState(false);

  function load() {
    api<Payload>(`/api/quests/${params.id}`)
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load quest"));
  }

  useEffect(() => {
    load();
  }, [params.id]);

  useEffect(() => {
    if (!user || !data) return;
    const quest = data.quest;
    if (user.id !== quest.developerId) return;
    if (quest.status !== "DRAFT" && quest.status !== "FUNDING") return;
    const sandbox = piSandboxMode();
    if (quest.network === networkForSession(sandbox)) return;
    api<{ quest: QuestView }>(`/api/quests/${quest.id}/network`, {
      method: "POST",
      body: JSON.stringify({ sandbox }),
    })
      .then((body) => {
        if (body.quest.network === quest.network) return;
        setData({ ...data, quest: body.quest });
      })
      .catch((err: unknown) => setMessage(err instanceof Error ? err.message : "Could not set the payment network"));
  }, [user, data]);

  if (error) return <p className="text-copper">{error}</p>;
  if (!data) return <p>Loading quest…</p>;
  const { quest } = data;
  const mine = user?.id === quest.developerId;
  const funded = quest.status === "FUNDED" || quest.status === "ACTIVE" || quest.status === "CLOSED";

  return (
    <article className="viewport-page mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl break-words sm:text-3xl">{quest.title}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/apps/${quest.appId}`} className="glass-pill">
            <span>App</span>
            {quest.appName}
          </Link>
          <p className="glass-pill">
            <span>Type</span>
            {questKindLabel(quest.category)}
          </p>
          <p className="glass-pill">
            <span>Pay</span>
            {quest.rewardPerSlot} Pi each
          </p>
        </div>
        <p className="mt-2 text-sm">
          {quest.slotsTaken} of {quest.slots} testers · paid after approval, or after 72 hours
        </p>
        <AppLink name={quest.appName} url={quest.appUrl} />
        {quest.fundingConfigured ? null : <p className="mt-1 text-sm text-copper">{missingPaymentKeyMessage(quest.network)}</p>}
      </header>
      <p className="tray whitespace-pre-wrap p-4 text-sm leading-6">{quest.instructions}</p>
      {message ? <p className="text-sm text-copper">{message}</p> : null}
      {mine && (quest.status === "DRAFT" || quest.status === "FUNDING") ? (
        <div className="flex flex-wrap gap-3">
          {quest.status === "DRAFT" ? (
            <Link className="nav-pill px-4 py-2 text-sm" href={`/quests/${quest.id}/edit`}>
              Edit
            </Link>
          ) : null}
          <button
            className="key"
            type="button"
            onClick={() => {
              setMessage(null);
              fundQuest(quest)
                .then(() => {
                  setMessage("Funding completed.");
                  load();
                })
                .catch((err: unknown) => setMessage(err instanceof Error ? err.message : "Payment failed"));
            }}
          >
            Fund {quest.totalFunded} Pi
          </button>
          <button
            className="nav-pill px-4 py-2"
            type="button"
            onClick={() => {
              api(`/api/quests/${quest.id}/cancel`, { method: "POST" })
                .then(() => load())
                .catch((err: unknown) => setMessage(err instanceof Error ? err.message : "Cancel failed"));
            }}
          >
            Delete
          </button>
        </div>
      ) : null}
      {mine && funded ? (
        <div className="space-y-2">
          <p className="text-sm">Testers file their report on this page. Review submissions shows what they sent.</p>
          <Link className="key text-sm" href={`/quests/${quest.id}/review`}>
            Review submissions
          </Link>
        </div>
      ) : null}
      {quest.status === "ACTIVE" && !mine ? (
        <section id="report" className="space-y-2">
          <h2 className="text-xl">Report</h2>
          {received ? <p className="text-base font-semibold text-ink">Submission received.</p> : null}
          <p className="text-sm">Write what you tested. A short or copied report is never paid.</p>
          {user ? (
            <SubmissionForm
              questId={quest.id}
              existing={data.mySubmission?.status ?? null}
              onDone={() => {
                setMessage(null);
                setReceived(true);
                load();
              }}
            />
          ) : (
            <p className="text-sm">Sign in with Pi to file this report.</p>
          )}
        </section>
      ) : null}
      {mine && quest.status === "ACTIVE" ? (
        <button
          className="nav-pill px-4 py-2 text-sm"
          type="button"
          onClick={() => {
            api(`/api/quests/${quest.id}/close`, { method: "POST" })
              .then(() => load())
              .catch((err: unknown) => setMessage(err instanceof Error ? err.message : "Close failed"));
          }}
        >
          Close quest
        </button>
      ) : null}
    </article>
  );
}

function AppLink({ name, url }: { name: string; url: string }) {
  const href = httpUrl(url);
  if (!href) return null;
  return (
    <a className="nav-pill mt-3 inline-flex max-w-full px-4 py-2 text-sm break-all" href={href} target="_blank" rel="noopener noreferrer">
      Open {name} · {url}
    </a>
  );
}

function SubmissionForm({
  questId,
  existing,
  onDone,
}: {
  questId: string;
  existing: SubStatus | null;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  if (existing) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm">
        Your report
        <StatusMark status={existing} />
      </p>
    );
  }
  return (
    <form
      className="tray space-y-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        api(`/api/quests/${questId}/submissions`, {
          method: "POST",
          body: JSON.stringify({
            stepsDone: form.get("stepsDone"),
            issuesFound: form.get("issuesFound"),
            rating: Number(form.get("rating")),
            freeText: form.get("freeText"),
          }),
        })
          .then(() => onDone())
          .catch((err: unknown) => setError(err instanceof Error ? err.message : "Submit failed"));
      }}
    >
      <textarea className="w-full border border-line bg-paper p-2" name="stepsDone" placeholder="Steps you followed" required rows={3} />
      <textarea className="w-full border border-line bg-paper p-2" name="issuesFound" placeholder="Issues you found" required rows={3} />
      <input className="w-full border border-line bg-paper p-2" name="freeText" placeholder="Anything else" />
      <label className="block text-sm">
        Rating 1–5
        <input className="mt-1 w-24 border border-line bg-paper p-2" name="rating" type="number" min={1} max={5} defaultValue={3} required />
      </label>
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      <button className="key" type="submit">
        Submit
      </button>
    </form>
  );
}
