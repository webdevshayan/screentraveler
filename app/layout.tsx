import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScreenTraveler — price watches, form autofill, daily check-ins",
  description:
    "A real-browser agent that watches pages for you: scheduled checks, text/pixel diff detection, captcha-aware, sessions that survive cold starts.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="antialiased">
      <body className="min-h-screen bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}
