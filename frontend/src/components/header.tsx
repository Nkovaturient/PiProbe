"use client";

import Link from "next/link";
import { useSession } from "./session";

export function Header() {
  const { user, signIn, signOut, error } = useSession();
  return (
    <header className="mb-8 border-b border-line bg-card">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-4">
        <Link href="/" className="serif text-2xl tracking-tight">
          PiProbe
        </Link>
        <nav className="flex flex-1 gap-4 text-sm">
          <Link href="/">Quests</Link>
          <Link href="/quests/new">New quest</Link>
          <Link href="/me">My standing</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          {user?.role.includes("ADMIN") ? <Link href="/admin">Admin</Link> : null}
        </nav>
        {user ? (
          <button className="text-sm" onClick={() => void signOut()} type="button">
            {user.piUsername} · sign out
          </button>
        ) : (
          <button className="bg-ink px-3 py-2 text-sm text-paper" onClick={() => void signIn()} type="button">
            Sign in with Pi
          </button>
        )}
      </div>
      {error ? <p className="mx-auto max-w-5xl px-4 pb-3 text-sm text-copper">{error}</p> : null}
    </header>
  );
}
