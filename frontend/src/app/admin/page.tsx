"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Overview = {
  ledger: Array<{ id: string; title: string; status: string; balanced: boolean; funded: string; held: string; paid: string; refunded: string; fee: string }>;
  payouts: Array<{ id: string; status: string; paymentId: string | null; txid: string | null; amount: string; username: string }>;
  refunds: Array<{ id: string; questId: string; status: string; paymentId: string | null; amount: string }>;
  flagged: Array<{ id: string; questId: string }>;
};

export default function AdminPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Overview>("/api/admin/overview")
      .then(setData)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Admin unavailable"));
  }, []);

  if (error) return <p className="text-copper">{error}</p>;
  if (!data) return <p>Loading admin…</p>;
  return (
    <div className="viewport-page space-y-6 text-sm break-words">
      <h1 className="text-2xl">Admin</h1>
      <section>
        <h2 className="text-2xl">Ledger</h2>
        <ul className="mt-2 space-y-2">
          {data.ledger.map((row) => (
            <li key={row.id} className="tray p-3">
              {row.title} · {row.status} · {row.balanced ? "balanced" : "UNBALANCED"} · funded {row.funded} · held {row.held} ·
              paid {row.paid} · refunded {row.refunded} · fee {row.fee}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-2xl">Payouts still open</h2>
        <ul className="mt-2 space-y-2">
          {data.payouts.map((row) => (
            <li key={row.id} className="border border-line p-3">
              {row.username} · {row.amount} Pi · {row.status} · {row.paymentId ?? "no payment id"}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-2xl">Refunds still open</h2>
        <ul className="mt-2 space-y-2">
          {data.refunds.map((row) => (
            <li key={row.id} className="border border-line p-3">
              quest {row.questId} · {row.amount} Pi · {row.status}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-2xl">Flagged submissions</h2>
        <ul className="mt-2 space-y-2">
          {data.flagged.map((row) => (
            <li key={row.id}>
              {row.id} on quest {row.questId}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
