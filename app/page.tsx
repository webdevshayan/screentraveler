import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20">
      <h1 className="text-4xl font-semibold tracking-tight">ScreenTraveler</h1>
      <p className="mt-4 text-lg text-zinc-400">
        A real-browser agent that watches pages for you: scheduled checks, text
        diff detection, captcha-aware (reported, never bypassed), and session
        profiles that survive cold starts — encrypted at rest.
      </p>
      <ul className="mt-6 space-y-2 text-sm text-zinc-400">
        <li>• Watch any URL + CSS selector on a cadence you set</li>
        <li>• Conditions: contains / not-contains / equals / price-below / price-above / regex / changed</li>
        <li>• Optional real-browser (Chromium) renders with screenshots</li>
        <li>• In-app notifications on change, condition met, or captcha block</li>
      </ul>
      <div className="mt-10 flex gap-3">
        <Link href="/signup" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500">
          Create account
        </Link>
        <Link href="/login" className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:text-white">
          Sign in
        </Link>
      </div>
    </main>
  );
}
