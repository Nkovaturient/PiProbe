"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { QuestView } from "@piprobe/shared";
import { QUEST_CATEGORIES, questKindLabel } from "@piprobe/shared/models";
import { api } from "@/lib/api";
import { piSandboxMode } from "@/lib/pi";
import { useSession } from "@/components/session";

type AppRow = { id: string; name: string; url: string };

const steps = ["App", "Brief", "Escrow"] as const;

export function QuestDraftForm({ questId }: { questId?: string }) {
  const router = useRouter();
  const { user } = useSession();
  const editing = Boolean(questId);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(!editing);
  const [appId, setAppId] = useState("");
  const [appName, setAppName] = useState("");
  const [appUrl, setAppUrl] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [category, setCategory] = useState<string>(QUEST_CATEGORIES[0]);
  const [slots, setSlots] = useState("3");
  const [rewardPerSlot, setReward] = useState("0.5");
  const [deadline, setDeadline] = useState("");

  useEffect(() => {
    if (!user || editing) return;
    api<{ apps: AppRow[] }>("/api/apps")
      .then((data) => setApps(data.apps))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load apps"));
  }, [editing, user]);

  useEffect(() => {
    if (!editing || !user || !questId) return;
    Promise.all([api<{ quest: QuestView }>(`/api/quests/${questId}`), api<{ apps: AppRow[] }>("/api/apps")])
      .then(([questBody, appBody]) => {
        const quest = questBody.quest;
        if (quest.developerId !== user.id || quest.status !== "DRAFT") {
          router.replace(`/quests/${quest.id}`);
          return;
        }
        const match = appBody.apps.find((app) => app.id === quest.appId);
        setApps(appBody.apps);
        setAppId(quest.appId);
        setAppName(match?.name ?? quest.appName);
        setAppUrl(match?.url ?? "");
        setTitle(quest.title);
        setInstructions(quest.instructions);
        setCategory(quest.category);
        setSlots(String(quest.slots));
        setReward(quest.rewardPerSlot);
        setDeadline(localDeadline(quest.deadline));
        setReady(true);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load the draft"));
  }, [editing, questId, router, user]);

  if (!user) return <p className="viewport-page">Sign in with Pi before posting a quest.</p>;
  if (!ready) return <p className="viewport-page">{error ?? "Loading draft…"}</p>;

  const slotsN = Number(slots);
  const rewardN = Number(rewardPerSlot);
  const quote = Number.isFinite(slotsN) && Number.isFinite(rewardN) ? ((slotsN * rewardN * 110) / 100).toFixed(4) : "—";

  function validAppUrl(value: string) {
    try {
      const url = new URL(value.trim());
      return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
    } catch {
      return false;
    }
  }

  function next() {
    if (step === 0 && !appId && !validAppUrl(appUrl)) {
      setError("Enter a full app URL, such as https://example.pinet.com. The https:// hint is not a URL.");
      return;
    }
    if (step === 0 && !appId && !appName.trim()) {
      setError("Enter the app name.");
      return;
    }
    if (step === 1 && (!title.trim() || !instructions.trim())) {
      setError("Title and instructions are required.");
      return;
    }
    setError(null);
    setStep((value) => Math.min(value + 1, 2));
  }

  async function onSubmit() {
    if (!deadline) {
      setError("Set a deadline.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      let chosen = appId;
      if (!chosen) {
        const created = await api<{ app: AppRow }>("/api/apps", {
          method: "POST",
          body: JSON.stringify({ name: appName, url: appUrl }),
        });
        chosen = created.app.id;
      } else {
        const current = apps.find((app) => app.id === chosen);
        if (current && (current.name !== appName.trim() || current.url !== appUrl.trim())) {
          await api(`/api/apps/${chosen}`, { method: "PATCH", body: JSON.stringify({ name: appName, url: appUrl }) });
        }
      }
      const body = JSON.stringify({
        appId: chosen,
        title,
        instructions,
        category,
        slots: slotsN,
        rewardPerSlot,
        deadline: new Date(deadline).toISOString(),
        sandbox: piSandboxMode(),
      });
      const saved = editing
        ? await api<{ quest: { id: string } }>(`/api/quests/${questId}`, { method: "PATCH", body })
        : await api<{ quest: { id: string } }>("/api/quests", { method: "POST", body });
      router.push(`/quests/${saved.quest.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : editing ? "Could not update the draft" : "Could not create the quest");
      setPending(false);
    }
  }

  return (
    <form
      className="viewport-page tray mx-auto flex w-full max-w-xl flex-col gap-4 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (step < 2) next();
        else void onSubmit();
      }}
    >
      <div>
        <p className="text-xs font-semibold tracking-[0.16em] text-moss uppercase">{editing ? "Edit draft" : "New quest"}</p>
        <h1 className="text-2xl">{steps[step]}</h1>
      </div>
      <div className="meter" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label="Quest form progress">
        <span style={{ width: `${((step + 1) / 3) * 100}%` }} />
      </div>
      <ol className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        {steps.map((label, index) => (
          <li key={label} className={index === step ? "font-semibold text-moss" : "text-ink/70"}>
            {index + 1}. {label}
          </li>
        ))}
      </ol>
      {step === 0 ? (
        <div className="space-y-3">
          <label className="block text-sm">
            Existing app
            <select
              value={appId}
              onChange={(event) => {
                const next = event.target.value;
                setAppId(next);
                const match = apps.find((app) => app.id === next);
                if (match) {
                  setAppName(match.name);
                  setAppUrl(match.url);
                }
              }}
            >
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
            <input value={appName} onChange={(event) => setAppName(event.target.value)} />
          </label>
          <label className="block text-sm">
            App URL
            <input value={appUrl} onChange={(event) => setAppUrl(event.target.value)} placeholder="https://" />
          </label>
        </div>
      ) : null}
      {step === 1 ? (
        <div className="space-y-3">
          <label className="block text-sm">
            Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} required />
          </label>
          <label className="block text-sm">
            Instructions
            <textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} required rows={4} />
          </label>
          <label className="block text-sm">
            Quest type
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {QUEST_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {questKindLabel(item)}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      {step === 2 ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Tester spots
              <input value={slots} onChange={(event) => setSlots(event.target.value)} type="number" min={1} max={50} required />
              <span className="mt-1 block text-xs font-normal">One spot pays one tester.</span>
            </label>
            <label className="text-sm">
              Pi paid to each tester
              <input value={rewardPerSlot} onChange={(event) => setReward(event.target.value)} required />
            </label>
          </div>
          <label className="block text-sm">
            Deadline
            <input value={deadline} onChange={(event) => setDeadline(event.target.value)} type="datetime-local" required />
          </label>
          <p className="text-sm">You pay {quote} Pi to open these spots. The 10% fee is included.</p>
        </div>
      ) : null}
      {error ? <p className="text-sm text-copper">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {step > 0 ? (
          <button className="nav-pill px-4 py-2 text-sm" type="button" onClick={() => setStep((value) => value - 1)}>
            Back
          </button>
        ) : null}
        <button className="key text-sm" disabled={pending} type="submit">
          {step < 2 ? "Continue" : pending ? "Saving…" : editing ? "Save draft" : "Create draft"}
        </button>
      </div>
    </form>
  );
}

function localDeadline(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
