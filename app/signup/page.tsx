"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) router.push("/dashboard");
    else setError((await res.json().catch(() => ({}))).error ?? `signup failed (${res.status})`);
  }

  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-2xl font-semibold">Create account</h1>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <input type="email" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2" />
        <input type="password" placeholder="password (min 10 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required
          minLength={10} className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2" />
        <button className="w-full rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500">
          Create account
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </main>
  );
}
