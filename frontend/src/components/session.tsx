"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PublicUser } from "@piprobe/shared";
import { api } from "@/lib/api";
import { signInWithPi } from "@/lib/pi";

type SessionValue = {
  user: PublicUser | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const data = await api<{ user: PublicUser | null }>("/api/auth/me");
    setUser(data.user);
  }

  useEffect(() => {
    refresh()
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function signIn() {
    setError(null);
    setBusy(true);
    try {
      const session = await signInWithPi();
      setUser(session.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setError(null);
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      setError("Sign-out failed on the server. Local view cleared.");
    } finally {
      setUser(null);
    }
  }

  return (
    <SessionContext.Provider value={{ user, loading, busy, error, refresh, signIn, signOut }}>{children}</SessionContext.Provider>
  );
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Session missing");
  return value;
}
