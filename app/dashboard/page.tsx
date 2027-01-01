"use client";

import { useCallback, useEffect, useState } from "react";

interface Watch {
  id: string;
  url: string;
  selector: string;
  condition: string;
  cadenceMin: number;
  render: boolean;
  status: string;
  lastValue: string | null;
  lastCheckedAt: number | null;
}

interface Run {
  id: string;
  startedAt: number;
  status: string;
  newValue: string | null;
  diffJson: string | null;
  screenshotUrl: string | null;
  errorCode: string | null;
}

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  sentAt: number;
}

export default function Dashboard() {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [url, setUrl] = useState("");
  const [selector, setSelector] = useState("");
  const [condition, setCondition] = useState("changed");
  const [cadenceMin, setCadenceMin] = useState("360");
  const [render, setRender] = useState(false);
  const [sessionCookies, setSessionCookies] = useState("");
  const [message, setMessage] = useState("");
  const [authed, setAuthed] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/watchlists", { cache: "no-store" });
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    const data = await res.json();
    setWatches(data.watches ?? []);
    setAuthed(true);
    const nres = await fetch("/api/notifications", { cache: "no-store" });
    if (nres.ok) setNotifications((await nres.json()).notifications ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadRuns = useCallback(async (id: string) => {
    setSelected(id);
    const res = await fetch(`/api/watchlists/${id}`, { cache: "no-store" });
    if (res.ok) setRuns((await res.json()).runs ?? []);
  }, []);

  async function addWatch(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/watchlists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url, selector, condition,
        cadenceMin: Number(cadenceMin) || 360,
        render,
        sessionCookies: sessionCookies || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setMessage(`watch created (${data.id})`);
      setUrl(""); setSelector(""); setSessionCookies("");
      load();
    } else {
      setMessage(data.error ?? `failed (${res.status})`);
    }
  }

  async function runNow(id: string) {
    setMessage("checking…");
    const res = await fetch("/api/checks/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ watchlistId: id }),
    });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? `run finished: ${data.status}` : data.error ?? `failed (${res.status})`);
    if (selected === id) loadRuns(id);
    load();
  }

  async function togglePause(w: Watch) {
    await fetch(`/api/watchlists/${w.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: w.status === "paused" ? "active" : "paused" }),
    });
    load();
  }

  async function remove(id: string) {
    await fetch(`/api/watchlists/${id}`, { method: "DELETE" });
    load();
  }

  if (authed === null) return <main className="mx-auto max-w-3xl px-6 py-20 text-zinc-400">loading…</main>;
  if (!authed) {
    return (
      <main className="mx-auto max-w-md px-6 py-20">
        <p className="text-zinc-400">Please sign in.</p>
        <a href="/login" className="mt-4 inline-block rounded-lg bg-emerald-600 px-4 py-2 text-white">Sign in</a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Watchlists</h1>
        <button
          onClick={async () => { await fetch("/api/auth/login", { method: "DELETE" }); location.href = "/"; }}
          className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-400 hover:text-white"
        >
          Sign out
        </button>
      </div>

      <form onSubmit={addWatch} className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 p-4 sm:grid-cols-2">
        <input placeholder="https://example.com/product" value={url} onChange={(e) => setUrl(e.target.value)} required
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 sm:col-span-2" />
        <input placeholder="CSS selector (.price)" value={selector} onChange={(e) => setSelector(e.target.value)} required
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2" />
        <input placeholder="condition (contains:In stock | price-below:49.99 | changed)" value={condition}
          onChange={(e) => setCondition(e.target.value)} className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2" />
        <input type="number" min={60} placeholder="cadence (minutes, ≥60)" value={cadenceMin} onChange={(e) => setCadenceMin(e.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2" />
        <label className="flex items-center gap-2 text-sm text-zinc-400">
          <input type="checkbox" checked={render} onChange={(e) => setRender(e.target.checked)} /> real-browser render (screenshot)
        </label>
        <textarea placeholder="optional session cookies (name=value; …) — encrypted at rest" value={sessionCookies}
          onChange={(e) => setSessionCookies(e.target.value)} rows={2}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 sm:col-span-2" />
        <button className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500 sm:col-span-2">
          Add watch
        </button>
      </form>
      {message && <p className="mt-3 text-sm text-zinc-400">{message}</p>}

      <div className="mt-10 space-y-3">
        {watches.map((w) => (
          <div key={w.id} className={`rounded-xl border p-4 ${selected === w.id ? "border-emerald-700" : "border-zinc-800"}`}>
            <div className="flex items-start justify-between gap-3">
              <button onClick={() => loadRuns(w.id)} className="text-left">
                <div className="font-medium break-all">{w.url}</div>
                <div className="text-xs text-zinc-500">
                  {w.selector} · {w.condition} · every {w.cadenceMin}m · {w.render ? "browser" : "fetch"} ·{" "}
                  <span className={w.status === "active" ? "text-emerald-400" : w.status === "blocked_by_captcha" ? "text-amber-400" : "text-zinc-400"}>{w.status}</span>
                </div>
                {w.lastValue && <div className="mt-1 text-sm text-zinc-300">last: {w.lastValue.slice(0, 120)}</div>}
              </button>
              <div className="flex flex-col gap-1 text-xs">
                <button onClick={() => runNow(w.id)} className="rounded border border-zinc-700 px-2 py-1 hover:text-white">run now</button>
                <button onClick={() => togglePause(w)} className="rounded border border-zinc-700 px-2 py-1 hover:text-white">
                  {w.status === "paused" ? "resume" : "pause"}
                </button>
                <button onClick={() => remove(w.id)} className="rounded border border-red-900 px-2 py-1 text-red-400 hover:bg-red-950">remove</button>
              </div>
            </div>
          </div>
        ))}
        {watches.length === 0 && <p className="text-zinc-500">no watches yet — add one above</p>}
      </div>

      {selected && (
        <div className="mt-10">
          <h2 className="text-lg font-medium">Runs</h2>
          <div className="mt-3 space-y-2 text-sm">
            {runs.map((r) => (
              <div key={r.id} className="rounded-lg border border-zinc-800 p-3">
                <div className="flex justify-between text-xs text-zinc-500">
                  <span>{new Date(r.startedAt).toLocaleString()}</span>
                  <span className={r.status === "ok" ? "text-zinc-400" : "text-emerald-400"}>{r.status}{r.errorCode ? ` (${r.errorCode})` : ""}</span>
                </div>
                {r.newValue && <div className="mt-1 text-zinc-300">value: {r.newValue.slice(0, 200)}</div>}
                {r.diffJson && <div className="mt-1 text-xs text-amber-400">{r.diffJson.slice(0, 200)}</div>}
                {r.screenshotUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.screenshotUrl} alt="run screenshot" className="mt-2 max-h-48 rounded" />
                )}
              </div>
            ))}
            {runs.length === 0 && <p className="text-zinc-500">no runs yet</p>}
          </div>
        </div>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-medium">Notifications</h2>
        <div className="mt-3 space-y-2 text-sm">
          {notifications.map((n) => (
            <div key={n.id} className="rounded-lg border border-zinc-800 p-3">
              <div className="text-xs text-zinc-500">{new Date(n.sentAt).toLocaleString()}</div>
              <div className="font-medium">{n.title}</div>
              <div className="text-zinc-400 whitespace-pre-line">{n.body}</div>
            </div>
          ))}
          {notifications.length === 0 && <p className="text-zinc-500">nothing yet</p>}
        </div>
      </div>
    </main>
  );
}
