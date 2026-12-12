"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { QuestView, SubStatus } from "@piprobe/shared";
import { api } from "@/lib/api";
import { fundQuest } from "@/lib/pi";
import { useSession } from "@/components/session";

type Payload = { quest: QuestView; mySubmission: { id: string; status: SubStatus } | null };

export default function QuestPage() {
  const params = useParams<{ id: string }>();
  const { user } = useSession();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function load() {
    api<Payload>(`/api/quests/${params.id}`)
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load quest"));
  }

  useEffect(() => {
    load();
  }, [params.id]);

  if (error) return <p className="text-copper">{error}</p>;
  if (!data) return <p>Loading quest…</p>;
  const { quest } = data;
  const mine = user?.id === quest.developerId;

  return (
    <article className="space-y-6">
      <header>
        <p className="text-sm text-moss">
          <Link href={`/apps/${quest.appId}`}>{quest.appName}</Link> · {quest.category}
        </p>
        <h1 className="text-4xl">{quest.title}</h1>
        <p className="mt-2 text-sm">
          {quest.status} · {quest.rewardPerSlot} Pi per slot · {quest.slotsTaken}/{quest.slots} · fee {quest.platformFee} Pi ·
          total {quest.totalFunded} Pi
        </p>
      </header>
      <p className="whitespace-pre-wrap border border-line bg-card p-4 text-sm leading-6">{quest.instructions}</p>
      {message ? <p className="text-sm text-copper">{message}</p> : null}
      {mine && (quest.status === "DRAFT" || quest.status === "FUNDING") ? (
        <div className="flex gap-3">
          <button
            className="bg-ink px-4 py-2 text-paper"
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
            className="border border-ink px-4 py-2"
            type="button"
            onClick={() => {
              api(`/api/quests/${quest.id}/cancel`, { method: "POST" })
                .then(() => load())
                .catch((err: unknown) => setMessage(err instanceof Error ? err.message : "Cancel failed"));
            }}
          >
            Cancel
          </button>
        </div>
      ) : null}
      {mine ? (
        <Link className="text-sm underline" href={`/quests/${quest.id}/review`}>
          Review submissions
        </Link>
      ) : null}
      {user && !mine && quest.status === "ACTIVE" ? (
        <SubmissionForm
          questId={quest.id}
          existing={data.mySubmission?.status ?? null}
          onDone={() => {
            setMessage("Submission received.");
            load();
          }}
        />
      ) : null}
      {mine && quest.status === "ACTIVE" ? (
        <button
          className="border border-ink px-4 py-2 text-sm"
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
  if (existing) return <p className="text-sm">Your submission is {existing}.</p>;
  return (
    <form
      className="space-y-3 border border-line bg-card p-4"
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
      <h2 className="text-2xl">Submit findings</h2>
      <textarea className="w-full border border-line bg-paper p-2" name="stepsDone" placeholder="Steps you followed" required rows={3} />
      <textarea className="w-full border border-line bg-paper p-2" name="issuesFound" placeholder="Issues you found" required rows={3} />
      <input className="w-full border border-line bg-paper p-2" name="freeText" placeholder="Anything else" />
      <label className="block text-sm">
        Rating 1–5
        <input className="mt-1 w-24 border border-line bg-paper p-2" name="rating" type="number" min={1} max={5} defaultValue={3} required />
      </label>
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      <button className="bg-moss px-4 py-2 text-paper" type="submit">
        Submit
      </button>
    </form>
  );
}
