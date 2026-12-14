"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "./session";

const links = [
  { href: "/", label: "Quests", on: (path: string) => path === "/" || (path.startsWith("/quests/") && path !== "/quests/new") },
  { href: "/quests/new", label: "New quest", on: (path: string) => path.startsWith("/quests/new") },
  { href: "/me", label: "Profile", on: (path: string) => path === "/me" },
];

export function Header() {
  const path = usePathname();
  const router = useRouter();
  const { user, loading, busy, signIn, signOut, error } = useSession();
  return (
    <header className="topbar">
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-3 py-2 md:grid-cols-[1fr_auto_1fr] md:px-5">
        <div className="flex items-center gap-2">
          {path !== "/" ? (
            <button
              className="nav-pill grid h-9 w-9 shrink-0 place-items-center"
              type="button"
              aria-label="Back"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.push("/");
              }}
            >
              <BackIcon />
            </button>
          ) : null}
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative block h-14 w-[4.55rem] shrink-0 overflow-hidden rounded-2xl border-[2.5px] border-ink bg-white shadow-[0_3px_0_#0c3f3a] md:h-16 md:w-[5.2rem]">
            <img
              src="/logo.jpg"
              alt=""
              className="absolute left-1/2 top-0 w-[121%] max-w-none -translate-x-1/2 -translate-y-[12.6%]"
            />
          </span>
          <span className="serif text-xl leading-none">PiProbe</span>
        </Link>
        </div>
        <nav
          className="col-span-2 flex items-center justify-center gap-2 md:col-span-1 md:col-start-2 md:row-start-1"
          aria-label="Primary"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.on(path) ? "page" : undefined}
              className="nav-pill px-3 py-1.5 text-sm"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {loading ? (
          <span className="skel skel-round h-9 w-28 justify-self-end md:col-start-3" aria-label="Checking session" />
        ) : user ? (
          <button
            className="nav-pill flex max-w-[11rem] items-center gap-2 justify-self-end px-3 py-1.5 text-sm md:col-start-3"
            onClick={() => void signOut()}
            type="button"
            title="Sign out"
            aria-label={`Sign out ${user.piUsername}`}
          >
            <span className="truncate">{user.piUsername}</span>
            <span className="flex items-center gap-1 border-l border-line pl-2 text-xs font-semibold text-moss">
              <LogoutIcon />
              Out
            </span>
          </button>
        ) : (
          <button className="key justify-self-end text-sm md:col-start-3" onClick={() => void signIn()} type="button" disabled={busy}>
            {busy ? "Opening Pi…" : "Sign in with Pi"}
          </button>
        )}
      </div>
      {error ? <p className="px-5 pb-2 text-sm text-copper">{error}</p> : null}
    </header>
  );
}

function BackIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="shrink-0">
      <path fill="currentColor" d="M7.8 2.3 2.1 8l5.7 5.7 1.1-1.1L5.1 8.8H14V7.2H5.1l3.8-3.8-1.1-1.1z" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className="shrink-0">
      <path
        fill="currentColor"
        d="M6 2H3.5A1.5 1.5 0 0 0 2 3.5v9A1.5 1.5 0 0 0 3.5 14H6v-1.25H3.5a.25.25 0 0 1-.25-.25v-9c0-.138.112-.25.25-.25H6V2zm6.53 3.97.88-.88 2.65 2.65-2.65 2.65-.88-.88 1.4-1.4H8v-1.25h5.93l-1.4-1.4z"
      />
    </svg>
  );
}
