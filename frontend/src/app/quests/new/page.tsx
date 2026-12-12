"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { QUEST_CATEGORIES } from "@piprobe/shared/models";
import { api } from "@/lib/api";
import { useSession } from "@/components/session";

type AppRow = { id: string; name: string; url: string };

export default function NewQuestPage() {
  const router = useRouter();
  const { user } = useSession();
  const [apps, setApps] = useState<AppRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!user) return;
    api<{ apps: AppRow[] }>("/api/apps")
      .then((data) => setApps(data.apps))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load apps"));
  }, [user]);

  async function onSubmit(form: FormData) {
    setPending(true);
    setError(null);
    try {
      let appId = String(form.get("appId") ?? "");
      if (!appId) {
        const created = await api<{ app: AppRow }>("/api/apps", {
          method: "POST",
          body: JSON.stringify({ name: form.get("appName"), url: form.get("appUrl") }),
        });
        appId = created.app.id;
      }
      const quest = await api<{ quest: { id: string } }>("/api/quests", {
        method: "POST",
        body: JSON.stringify({
          appId,
          title: form.get("title"),
          instructions: form.get("instructions"),
          category: form.get("category"),
          slots: Number(form.get("slots")),
          rewardPerSlot: String(form.get("rewardPerSlot")),
          deadline: new Date(String(form.get("deadline"))).toISOString(),
        }),
      });
      router.push(`/quests/${quest.quest.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the quest");
      setPending(false);
    }
  }

  if (!user) return <p>Sign in with Pi before posting a quest.</p>;

  return (
    <form
      className="max-w-xl space-y-4 border border-line bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(new FormData(event.currentTarget));
      }}
    >
      <h1 className="text-3xl">New quest</h1>
      <label className="block text-sm">
        Existing app
        <select className="mt-1 w-full border border-line bg-paper p-2" name="appId" defaultValue="">
          <option value="">Create one below</option>
          {apps.map((app) => (
            <option key={app.id} value={app.id}>
              {app.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        App name
        <input className="mt-1 w-full border border-line bg-paper p-2" name="appName" />
      </label>
      <label className="block text-sm">
        App URL
        <input className="mt-1 w-full border border-line bg-paper p-2" name="appUrl" placeholder="https://" />
      </label>
      <label className="block text-sm">
        Title
        <input className="mt-1 w-full border border-line bg-paper p-2" name="title" required />
      </label>
      <label className="block text-sm">
        Instructions
        <textarea className="mt-1 w-full border border-line bg-paper p-2" name="instructions" required rows={5} />
      </label>
      <label className="block text-sm">
        Category
        <select className="mt-1 w-full border border-line bg-paper p-2" name="category">
          {QUEST_CATEGORIES.map((category) => (
            <option key={category}>{category}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">
          Slots
          <input className="mt-1 w-full border border-line bg-paper p-2" name="slots" type="number" min={1} max={50} defaultValue={3} required />
        </label>
        <label className="text-sm">
          Pi per slot
          <input className="mt-1 w-full border border-line bg-paper p-2" name="rewardPerSlot" defaultValue="0.5" required />
        </label>
      </div>
      <label className="block text-sm">
        Deadline
        <input className="mt-1 w-full border border-line bg-paper p-2" name="deadline" type="datetime-local" required />
      </label>
      <p className="text-sm text-moss">The charge is slots × reward × 1.10. You pay that total from your Pi wallet.</p>
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      <button className="bg-copper px-4 py-2 text-paper" disabled={pending} type="submit">
        {pending ? "Creating…" : "Create draft"}
      </button>
    </form>
  );
}
