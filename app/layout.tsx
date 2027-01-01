import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScreenTraveler — price watches, form autofill, daily check-ins",
  description:
    "A real-browser agent that watches pages for you: scheduled checks, text/pixel diff detection, captcha-aware, sessions that survive cold starts.",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "ScreenTraveler",
      url: "https://screentraveler.vercel.app",
      description:
        "A real-browser agent that watches pages for you: scheduled checks, diff detection, captcha-aware.",
    },
    {
      "@type": "SoftwareApplication",
      name: "ScreenTraveler",
      url: "https://screentraveler.vercel.app",
      description:
        "Price watches, form autofill and daily check-ins: scheduled page checks with encrypted session profiles that survive cold starts.",
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="antialiased">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}
