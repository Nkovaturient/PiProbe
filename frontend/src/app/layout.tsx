import type { ReactNode } from "react";
import { Fraunces, Outfit } from "next/font/google";
import { Header } from "@/components/header";
import { PiScript } from "@/components/pi-script";
import { SessionProvider } from "@/components/session";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata = {
  title: "PiProbe",
  description: "Paid testing quests for Pi apps.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} ${fraunces.variable} min-h-screen`}>
        <SessionProvider>
          <PiScript />
          <Header />
          <main className="mx-auto max-w-5xl px-4 pb-16">{children}</main>
        </SessionProvider>
      </body>
    </html>
  );
}
