import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "FIUU + Next.js payments example",
    template: "%s | FIUU + Next.js example",
  },
  description:
    "Unofficial example of FIUU hosted payment page integration with Touch 'n Go eWallet, FPX and cards in Next.js.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-50 font-sans text-zinc-900 antialiased">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
            <Link href="/" className="font-semibold tracking-tight">
              FIUU + Next.js
            </Link>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">
              Example store
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-10">{children}</main>
        <footer className="mx-auto max-w-2xl px-4 pb-10 text-xs text-zinc-500">
          Unofficial example. Not affiliated with, endorsed by, or supported by FIUU.
        </footer>
      </body>
    </html>
  );
}
