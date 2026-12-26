"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Anton, Playfair_Display } from "next/font/google";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

const display = Anton({ weight: "400", subsets: ["latin"] });
const serif = Playfair_Display({ subsets: ["latin"] });

const field = "w-full rounded-xl border-2 border-[#282c20] bg-white px-4 py-2 text-[#282c20] placeholder:text-[#282c20]/50 focus:outline-4 focus:outline-[#d8ff4f]";
const button = "rounded-xl border-2 border-[#282c20] bg-[#d8ff4f] px-4 py-2 font-bold uppercase text-[#282c20] transition hover:-translate-y-0.5 hover:shadow-[3px_3px_0_#282c20] disabled:opacity-50";
const chip = "rounded-full border-2 border-[#282c20] bg-white px-4 py-1.5 text-sm font-medium transition hover:-rotate-2 hover:bg-[#d8ff4f] disabled:opacity-50";
const card = "rounded-2xl border-2 border-[#282c20] bg-white p-4 shadow-[4px_4px_0_#282c20]";
const page = "bg-[#f4f4ee] text-[#282c20]";
// Wavy contour lines, drawn inline so there is no image to load.
const contours = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400' fill='none' stroke='%23282c20' stroke-opacity='0.1' stroke-width='1.5'%3E%3Cpath d='M0 60C100 0 200 140 320 80S500 20 600 60M0 160C120 90 210 250 340 180S520 110 600 160M0 280C90 220 230 360 360 290S520 230 600 280M0 370C150 310 250 430 390 370S540 340 600 370'/%3E%3C/svg%3E")`,
};

function Brand({ big = false }: { big?: boolean }) {
  return (
    <h1 className={`uppercase leading-[0.9] ${big ? "text-7xl" : "text-3xl"}`}>
      <span className={display.className}>Twiggy </span>
      <span className={serif.className}>Genie</span>
    </h1>
  );
}

const SUGGESTIONS = ["Something spicy under ₹300", "A light veg lunch in 40 minutes", "Dessert under ₹150, no nuts", "kuch teekha khana hai"];
const TOOL_LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Updating your cart",
  view_cart: "Checking your cart", preview_order: "Preparing your preview", place_order: "Placing your order",
  track_order: "Tracking your order", cancel_order: "Cancelling your order",
};

type Preview = {
  restaurant_name: string; items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  total: number; address: string; eta_minutes: number; warnings: string[];
};
const asPreview = (p: unknown) => {
  const part = p as { toolName?: string; output?: { structuredContent?: Preview } };
  return part.toolName === "preview_order" ? part.output?.structuredContent : undefined;
};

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
    <div style={contours} className={`${page} flex min-h-dvh flex-wrap items-center justify-center gap-12 p-6`}>
    <div className="max-w-md">
      <Brand big />
      <p className={`${display.className} mt-6 text-4xl uppercase`}>Hungry? Just say it.</p>
      <p className="mt-2 text-lg">Type it, speak it, Hinglish it. Genie finds food that fits your diet and always asks before ordering.</p>
      <p className="mt-6 flex gap-4 text-6xl" aria-hidden>
        <span className="-rotate-12">🍕</span><span className="rotate-6">🍜</span><span className="-rotate-6">🌶️</span><span className="rotate-12">🍩</span>
      </p>
    </div>
    <form onSubmit={submit} className={`${card} flex w-full max-w-sm flex-col gap-3`}>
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
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
    </div>
  );
}

type Cart = { restaurant_name: string | null; total: number; warnings: string[]; items: { dish_id: string; name: string; quantity: number; line_total: number }[] };

type Recognition = {
  lang: string; start: () => void;
  onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
};

const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

function Tracker({ orderId, token }: { orderId: string; token: string }) {
  const [state, setState] = useState("PLACED");
  useEffect(() => {
    const abort = new AbortController();
    (async () => {
      // fetch instead of EventSource, so the token can go in a header
      const res = await fetch(`/api/orders/${orderId}/stream`, { headers: { Authorization: `Bearer ${token}` }, signal: abort.signal });
      if (!res.ok || !res.body) return;
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const events = (buffer + value).split("\n\n");
        buffer = events.pop() ?? "";
        for (const e of events) setState(JSON.parse(e.slice(6)).status);
      }
    })().catch(() => {});
    return () => abort.abort();
  }, [orderId, token]);

  const at = STAGES.indexOf(state);
  return (
    <div className={`${card} mt-2`} aria-live="polite">
      <p className="font-semibold">{state === "CANCELLED" ? "Order cancelled" : "Live order status"}</p>
      {state !== "CANCELLED" && STAGES.map((s, i) => (
        <p key={s} className={i <= at ? "font-bold text-green-700" : "text-[#282c20]/60"}>
          {i < at ? "✓" : i === at ? "●" : "○"} {s.replaceAll("_", " ").toLowerCase()}
        </p>
      ))}
    </div>
  );
}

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

  // Reload the cart only when it can have changed.
  const cartChanges = messages.flatMap((m) => m.parts).filter(
    (p) => p.type === "dynamic-tool" && p.state === "output-available" && ["add_to_cart", "place_order"].includes(p.toolName),
  ).length;
  useEffect(() => { void refresh(); }, [refresh, cartChanges]);

  const [usual, setUsual] = useState<{ name: string; restaurant_name: string; price: number } | null>(null);
  useEffect(() => {
    fetch("/api/usual", { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUsual(d?.usual ?? null))
      .catch(() => {});
  }, [token]);

  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, status]);

  function ask(text: string) {
    if (busy) return;
    speechSynthesis.cancel();
    void sendMessage({ text });
  }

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
      last.parts.map((p) => {
        if (p.type === "text") return p.text.replaceAll("**", "");
        const preview = asPreview(p);
        return preview ? `Total ${preview.total} rupees, arriving in ${preview.eta_minutes} minutes. Say yes to order.` : "";
      }).join(" "),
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
    <div style={contours} className={page}>
    <main className="mx-auto flex h-dvh max-w-6xl flex-col gap-4 p-4 md:flex-row">
      <section className="flex min-h-0 flex-1 flex-col">
        <header className="flex justify-between pb-2">
          <Brand />
          <div className="flex gap-3">
            <button onClick={() => { setSpeak(!speak); speechSynthesis.cancel(); }} className="text-sm underline">
              Voice replies: {speak ? "on" : "off"}
            </button>
            <button onClick={logout} className="text-sm underline">Log out</button>
          </div>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          {!messages.length && (
            <div className="mt-10 text-center">
              <p className="flex justify-center gap-4 text-5xl" aria-hidden>
                <span className="-rotate-12">🍔</span><span className="rotate-6">🍛</span><span className="-rotate-6">🍨</span>
              </p>
              <p className={`${display.className} mt-4 text-5xl uppercase leading-none sm:text-6xl`}>What are we</p>
              <p className={`${serif.className} text-5xl uppercase sm:text-6xl`}>craving?</p>
              <p className="mt-2">Type or speak. I always check with you before ordering.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {usual && (
                  <button onClick={() => ask("Order my usual")} className={`${chip} !bg-[#d8ff4f]`}>
                    ⭐ Your usual: {usual.name} from {usual.restaurant_name} (₹{usual.price})
                  </button>
                )}
                {SUGGESTIONS.map((t) => <button key={t} onClick={() => ask(t)} className={chip}>{t}</button>)}
              </div>
            </div>
          )}
          {messages.map((m, index) => (
            <div key={m.id} className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}>
              {m.parts.map((p, i) => {
                if (p.type === "text" && p.text) {
                  return (
                    <p key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ${m.role === "user" ? "bg-[#282c20] text-[#f4f4ee]" : "border-2 border-[#282c20] bg-white"}`}>
                      {p.text.replaceAll("**", "")}
                    </p>
                  );
                }
                if (p.type !== "dynamic-tool") return null;
                const preview = asPreview(p);
                const latest = index === messages.length - 1;
                return (
                  <div key={i} className="w-full max-w-md">
                    <details className="text-xs text-[#282c20]/60">
                      <summary className="cursor-pointer">
                        {p.state === "output-available" ? "✓" : p.state === "output-error" ? "✕" : "…"} {TOOL_LABELS[p.toolName] ?? p.toolName}
                      </summary>
                      <pre className="overflow-x-auto">{JSON.stringify({ tool: p.toolName, input: p.input, output: "output" in p ? p.output : undefined }, null, 1)}</pre>
                    </details>
                    {p.toolName === "place_order" && (() => {
                      const id = (p.output as { structuredContent?: { order_id: string } } | undefined)?.structuredContent?.order_id;
                      return id ? <Tracker orderId={id} token={token} /> : null;
                    })()}
                    {preview && (
                      <div className={`${card} mt-2`}>
                        <p className="font-semibold">Order preview · {preview.restaurant_name}</p>
                        {preview.items.map((item) => (
                          <p key={item.dish_id} className="flex justify-between gap-2"><span>{item.quantity} × {item.name}</span><span>₹{item.line_total}</span></p>
                        ))}
                        <p className="mt-2 flex justify-between border-t border-[#282c20]/30 pt-2 font-bold"><span>Total</span><span>₹{preview.total}</span></p>
                        <p className="text-sm text-[#282c20]/60">About {preview.eta_minutes} min · {preview.address}</p>
                        {preview.warnings.map((w) => <p key={w} className="text-sm text-amber-700">{w}</p>)}
                        {latest && (
                          <div className="mt-3 flex gap-2">
                            <button onClick={() => ask("Yes, place it")} disabled={busy} className={button}>Yes, order</button>
                            <button onClick={() => ask("No, don't order yet")} disabled={busy} className={chip}>Not yet</button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {status === "submitted" && <p className="animate-pulse text-[#282c20]/60">Genie is thinking…</p>}
          {error && <p role="alert" className="text-red-700">{error.message}</p>}
          <div ref={end} />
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
      <aside className={`${card} max-h-48 overflow-y-auto md:max-h-none md:w-80`}>
        <h2 className={`${display.className} -rotate-1 rounded-lg bg-[#d8ff4f] px-3 py-1 text-2xl uppercase`}>🛒 Your cart</h2>
        {!cart?.items.length ? <p className="text-sm text-[#282c20]/60">Nothing here yet. Ask Genie for a dish.</p> : (
          <>
            <p className="text-sm text-[#282c20]/60">{cart.restaurant_name}</p>
            {cart.items.map((i) => (
              <p key={i.dish_id} className="flex justify-between gap-2"><span>{i.quantity} × {i.name}</span><span>₹{i.line_total}</span></p>
            ))}
            <p className="mt-2 flex justify-between border-t pt-2 font-bold"><span>Total</span><span>₹{cart.total}</span></p>
            {cart.warnings.map((w) => <p key={w} className="text-sm text-amber-700">{w}</p>)}
            <button onClick={() => ask("Preview my order")} disabled={busy} className={`${button} mt-3 w-full`}>Review order</button>
          </>
        )}
      </aside>
    </main>
    </div>
  );
}