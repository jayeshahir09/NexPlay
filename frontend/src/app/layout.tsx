import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Card Arena — Mindi & Black Three Multiplayer",
  description:
    "Play four-player real-time online Mindi (Dehla Pakad) and Black Three (Kali Teeli) with friends or smart bots.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col overflow-x-hidden">
        <AuthProvider>
          <Suspense fallback={<header className="h-14 border-b border-emerald-800/50 bg-slate-950/75" />}>
            <Navbar />
          </Suspense>
          <div className="flex-1">{children}</div>
        </AuthProvider>
      </body>
    </html>
  );
}
