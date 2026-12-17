"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "./session";

export function Footer() {
  const path = usePathname();
  const { user } = useSession();
  const links = [
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
    ...(user?.role.includes("ADMIN") ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <footer className="footbar flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-xs md:px-5">
      <a href="https://sandbox.minepi.com/mobile-app-ui/app/piprobe-kjvv">Open in the Pi Sandbox</a>
      <nav className="flex flex-wrap items-center gap-x-3 gap-y-1" aria-label="Legal">
        <a href="mailto:piprobe29@gmail.com" className="underline decoration-teal underline-offset-2">
          piprobe29@gmail.com
        </a>
        {links.map((link) => (
          <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined} className="underline decoration-teal underline-offset-2">
            {link.label}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
