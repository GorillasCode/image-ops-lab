import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ImageOps Lab",
  description: "Batch image processing MVP for learning async pipelines",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen antialiased bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50`}
      >
        <div className="border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
          <nav className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
            <Link
              href="/batches"
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-50"
            >
              ImageOps Lab
            </Link>
            <span className="text-xs text-zinc-500">MVP · local only</span>
          </nav>
        </div>
        {children}
      </body>
    </html>
  );
}
