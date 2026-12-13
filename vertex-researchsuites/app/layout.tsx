import AuthFetchInstaller from './AuthFetchInstaller'
import AnnouncementTicker from "@/components/AnnouncementTicker";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import BackGuard from "@/components/BackGuard";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vertex ResearchSuite",
  description: "Smarter Research, Better Decisions, Primed for Excellence",
  manifest: "/manifest.json",
  icons: { apple: "/apple-icon.png" },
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
      <body className="min-h-full flex flex-col"><AuthFetchInstaller /><BackGuard /><AnnouncementTicker />{children}</body>
    </html>
  );
}
