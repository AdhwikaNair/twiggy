"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useState, type FormEvent } from "react";

const field = "w-full rounded border border-gray-400 bg-transparent px-3 py-2";
const button = "rounded bg-orange-600 px-4 py-2 font-medium text-white disabled:opacity-50";

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(localStorage.getItem("token")), []);
  const save = (t: string | null) => {
    if (t) localStorage.setItem("token", t);
    else localStorage.removeItem("token");
    setToken(t);
  };
  return token ? <Chat token={token} logout={() => save(null)} /> : <Auth onToken={save} />;
}

function Auth({ onToken }: { onToken: (t: string) => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = signup
      ? {
          email: f.get("email"), password: f.get("password"), diet: f.get("diet"), city: f.get("city"),
          address: f.get("address") || undefined, budget: Number(f.get("budget")),
          allergens: String(f.get("allergens")).split(",").filter((a) => a.trim()),
        }
      : { email: f.get("email"), password: f.get("password") };
    const res = await fetch(`/api/auth/${signup ? "signup" : "login"}`, { method: "POST", body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) onToken(data.token);
    else setError(typeof data.error === "string" ? data.error : "Check your details");
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-12 flex max-w-sm flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold">Twiggy Genie</h1>
      <input name="email" type="email" placeholder="Email" required className={field} />
      <input name="password" type="password" placeholder="Password (8+ characters)" minLength={8} required className={field} />
      {signup && (
        <>
          <select name="city" className={field}>
            {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map((c) => <option key={c} className="text-black">{c}</option>)}
          </select>
          <select name="diet" className={field}>
            {["veg", "jain", "eggetarian", "nonveg"].map((d) => <option key={d} className="text-black">{d}</option>)}
          </select>
          <input name="allergens" placeholder="Allergens, comma separated (e.g. peanut, dairy)" className={field} />
          <input name="address" placeholder="Delivery address" className={field} />
          <input name="budget" type="number" defaultValue={500} min={1} aria-label="Budget in rupees" className={field} />
        </>
      )}
      <button className={button}>{signup ? "Sign up" : "Log in"}</button>
      <button type="button" onClick={() => { setSignup(!signup); setError(""); }} className="text-sm underline">
        {signup ? "I have an account" : "Create an account"}
      </button>
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </form>
  );
}

type Cart = { restaurant_name: string | null; total: number; warnings: string[]; items: { dish_id: string; name: string; quantity: number; line_total: number }[] };

type Recognition = {
  lang: string; start: () => void;
  onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
};

function Chat({ token, logout }: { token: string; logout: () => void }) {
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<Cart | null>(null);
  const [transport] = useState(() => new DefaultChatTransport({ api: "/api/chat", headers: { Authorization: `Bearer ${token}` } }));
  const { messages, sendMessage, status, error } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";

  const refresh = useCallback(async () => {
    const res = await fetch("/api/cart", { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) logout();
    else if (res.ok) setCart(await res.json());
  }, [token, logout]);

  // Refresh after every finished tool call so the panel updates live.
  const toolsDone = messages.flatMap((m) => m.parts).filter((p) => "state" in p && p.state === "output-available").length;
  useEffect(() => { void refresh(); }, [toolsDone, status === "ready"]); // eslint-disable-line react-hooks/exhaustive-deps

  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [lang, setLang] = useState<"en-IN" | "hi-IN">("en-IN");

  function listen() {
    const w = window as unknown as Record<string, new () => Recognition>;
    const Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Speech) return alert("Voice input needs Chrome or Edge");
    speechSynthesis.cancel(); // stop reading before we start listening
    const rec = new Speech();
    rec.lang = lang;
    rec.onresult = (e) => void sendMessage({ text: e.results[0][0].transcript });
    rec.onend = () => setListening(false);
    rec.onerror = (e) => alert(`Voice error: ${e.error}`);
    setListening(true);
    rec.start();
  }

  // Read the finished reply aloud when the toggle is on.
  useEffect(() => {
    const last = messages.at(-1);
    if (!speak || status !== "ready" || last?.role !== "assistant") return;
    const said = messages.findLast((m) => m.role === "user")?.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ") ?? "";
    const voiceLang = /[\u0900-\u097F]|\b(hai|nahi|haan|chahiye|karo|kar do|dikhao|mujhe|kuch|khana)\b/i.test(said) ? "hi-IN" : "en-IN";
    const utterance = new SpeechSynthesisUtterance(
      last.parts.map((p) => (p.type === "text" ? p.text.replaceAll("**", "") : "")).join(" "),
    );
    utterance.lang = voiceLang;
    utterance.voice = speechSynthesis.getVoices().find((v) => v.lang === voiceLang) ?? null;
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  function send(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    speechSynthesis.cancel();
    void sendMessage({ text: input });
    setInput("");
  }

  return (
    <main className="mx-auto flex h-dvh max-w-5xl flex-col gap-4 p-4 md:flex-row">
      <section className="flex min-h-0 flex-1 flex-col">
        <header className="flex justify-between pb-2">
          <h1 className="text-xl font-bold">Twiggy Genie</h1>
          <div className="flex gap-3">
            <button onClick={() => { setSpeak(!speak); speechSynthesis.cancel(); }} className="text-sm underline">
              Voice replies: {speak ? "on" : "off"}
            </button>
            <button onClick={logout} className="text-sm underline">Log out</button>
          </div>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto">
          {messages.map((m) => (
            <div key={m.id} className={m.role === "user" ? "text-right" : ""}>
              {m.parts.map((p, i) => {
                if (p.type === "text") return <p key={i} className="whitespace-pre-wrap">{p.text.replaceAll("**", "")}</p>;
                if (p.type === "dynamic-tool") {
                  return (
                    <details key={i} className="text-xs text-gray-500">
                      <summary>🔧 {p.toolName} · {p.state === "output-available" ? "done" : p.state === "output-error" ? "failed" : "running"}</summary>
                      <pre className="overflow-x-auto">{JSON.stringify({ input: p.input, output: "output" in p ? p.output : undefined }, null, 1)}</pre>
                    </details>
                  );
                }
                return null;
              })}
            </div>
          ))}
          {status === "submitted" && <p className="text-gray-500">Thinking…</p>}
          {error && <p role="alert" className="text-red-500">{error.message}</p>}
        </div>
        <form onSubmit={send} className="flex gap-2 pt-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Something spicy under ₹300…" className={field} />
          <button type="button" onClick={() => setLang(lang === "en-IN" ? "hi-IN" : "en-IN")} aria-label="Voice input language" className={field.replace("w-full", "")}>
            {lang === "en-IN" ? "EN" : "हिं"}
          </button>
          <button type="button" onClick={() => speechSynthesis.cancel()} aria-label="Stop reading" className={field.replace("w-full", "")}>
            ⏹
          </button>
          <button type="button" onClick={listen} disabled={busy || listening} aria-label="Speak your order" className={button}>
            {listening ? "…" : "🎤"}
          </button>
          <button disabled={busy} className={button}>Send</button>
        </form>
      </section>
      <aside className="rounded border border-gray-400 p-3 md:w-72">
        <h2 className="font-bold">Cart</h2>
        {!cart?.items.length ? <p className="text-gray-500">Empty</p> : (
          <>
            <p className="text-sm text-gray-500">{cart.restaurant_name}</p>
            {cart.items.map((i) => (
              <p key={i.dish_id} className="flex justify-between gap-2"><span>{i.quantity} × {i.name}</span><span>₹{i.line_total}</span></p>
            ))}
            <p className="mt-2 flex justify-between border-t pt-2 font-bold"><span>Total</span><span>₹{cart.total}</span></p>
            {cart.warnings.map((w) => <p key={w} className="text-sm text-amber-500">{w}</p>)}
          </>
        )}
      </aside>
    </main>
  );
}
