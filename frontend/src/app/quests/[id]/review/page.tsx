"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Row = {
  id: string;
  status: string;
  stepsDone: string;
  issuesFound: string;
  rating: number;
  freeText: string;
  tester: { piUsername: string; reputation: number; level: number };
  payout: { status: string; paymentId: string | null; txid: string | null } | null;
};

export default function ReviewPage() {
  const params = useParams<{ id: string }>();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api<{ submissions: Row[] }>(`/api/quests/${params.id}/submissions`)
      .then((data) => setRows(data.submissions))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load submissions"));
  }

  useEffect(() => {
    load();
  }, [params.id]);

  return (
    <div className="viewport-page mx-auto max-w-3xl space-y-3">
      <h1 className="text-2xl">Review</h1>
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      {rows.length === 0 ? <p className="text-sm">No submissions yet.</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="tray space-y-2 p-4 text-sm break-words">
          <p>
            {row.tester.piUsername} · level {row.tester.level} · rep {row.tester.reputation} · {row.status} · rating {row.rating}
          </p>
          <p className="whitespace-pre-wrap">{row.stepsDone}</p>
          <p className="whitespace-pre-wrap">{row.issuesFound}</p>
          <p className="whitespace-pre-wrap">{row.freeText}</p>
          {row.payout ? (
            <p className="break-all">
              Payout {row.payout.status}
              {row.payout.txid ? ` · ${row.payout.txid}` : ""}
            </p>
          ) : null}
          {row.status === "PENDING" || row.status === "FLAGGED" ? (
            <div className="flex flex-wrap gap-2">
              <button className="key text-sm" type="button" onClick={() => decide(row.id, "approve", load, setError)}>
                Approve and pay
              </button>
              <button className="nav-pill px-3 py-1 text-sm" type="button" onClick={() => decide(row.id, "reject", load, setError)}>
                Reject
              </button>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function decide(id: string, decision: "approve" | "reject", load: () => void, setError: (value: string | null) => void) {
  api(`/api/submissions/${id}/review`, { method: "POST", body: JSON.stringify({ decision }) })
    .then(() => {
      setError(null);
      load();
    })
    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Review failed"));
}
