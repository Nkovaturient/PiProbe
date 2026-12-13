import type { ReactNode } from "react";
import { Fraunces, Outfit } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { PiScript } from "@/components/pi-script";
import { SessionProvider } from "@/components/session";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata = {
  title: "PiProbe",
  description: "Paid testing quests for Pi apps.",
  icons: { icon: "/logo.jpg", apple: "/logo.jpg" },
  openGraph: {
    title: "PiProbe",
    description: "Paid testing quests for Pi apps.",
    images: ["/logo.jpg"],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={`${outfit.variable} ${fraunces.variable} h-dvh`}>
        <SessionProvider>
          <PiScript />
          <div className="flex h-dvh flex-col">
            <Header />
            <main className="min-h-0 flex-1 overflow-hidden px-3 py-3 md:px-5">{children}</main>
            <Footer />
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
