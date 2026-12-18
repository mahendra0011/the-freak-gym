"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Sparkles, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Msg = { role: "user" | "ai"; kind?: "error"; text: string };
type CoachLang = "en" | "hi";

const WELCOME: Record<CoachLang, Msg> = {
  en: {
    role: "ai",
    text: "Hello! I am your Freak Gym AI Coach, available 24x7. Ask me about Indian meals, calories, workouts, recovery or injuries. I can see your targets, recovery score, today's workout and active injury plan.",
  },
  hi: {
    role: "ai",
    text: "नमस्ते! मैं आपका फ्रीक जिम एआई कोच हूं और 24x7 उपलब्ध हूं। भारतीय भोजन, कैलोरी, वर्कआउट, रिकवरी या चोट के बारे में पूछें। मैं आपके लक्ष्य, रिकवरी स्कोर, आज का वर्कआउट और चोट की स्थिति देख सकता हूं।",
  },
};

const STORAGE_KEY = "freak-ai-coach-v2";

const QUICK_PROMPTS: Record<CoachLang, string[]> = {
  en: [
    "Give me a 2000 kcal veg fat-loss Indian diet plan using katori and roti portions",
    "4-day upper/lower muscle gain workout split",
    "100 g protein in Rs.100 per day Indian budget diet",
    "How should I train today based on my recovery score?",
  ],
  hi: [
    "मुझे 2000 कैलोरी वेज फैट लॉस भारतीय डाइट प्लान दें, कटोरी और रोटी के हिसाब से",
    "4 दिन का अपर/लोअर मसल गेन वर्कआउट स्प्लिट बताएं",
    "रोज 100 रुपये में 100 ग्राम प्रोटीन वाला भारतीय डाइट प्लान",
    "मेरे रिकवरी स्कोर के हिसाब से आज ट्रेनिंग कैसे करूं?",
  ],
};

export default function AiCoachPanel({ initialLanguage = "en" }: { initialLanguage?: CoachLang }) {
  const [lang, setLang] = useState<CoachLang>(initialLanguage === "hi" ? "hi" : "en");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME[initialLanguage === "hi" ? "hi" : "en"]]);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const hydrated = useRef(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  // Restore the conversation from this device so refresh doesn't wipe it.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { lang?: CoachLang; messages?: Msg[] };
        if (parsed.messages && Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          setMessages(parsed.messages);
          if (parsed.lang === "hi" || parsed.lang === "en") setLang(parsed.lang);
        }
      }
    } catch {
      // storage unavailable - start fresh
    }
    hydrated.current = true;
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, messages: messages.slice(-40) }));
    } catch {
      // quota/unavailable - conversation still works in-memory
    }
  }, [messages, lang]);

  const switchLang = (next: CoachLang) => {
    setLang(next);
    setMessages((prev) => (prev.length <= 1 ? [WELCOME[next]] : prev));
  };

  const clearConversation = () => {
    setMessages([WELCOME[lang]]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    const history = messages
      .filter((m) => !m.kind && m.role === "user")
      .map((m) => ({ role: "user", text: m.text }))
      .slice(-12);
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setPrompt("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: q, history, language: lang }),
      });
      const data = (await res.json().catch(() => null)) as { reply?: string; error?: string } | null;
      if (!res.ok || !data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            kind: "error",
            text: data?.error || (lang === "hi" ? "एआई कोच अभी उपलब्ध नहीं है। कृपया कुछ देर बाद फिर पूछें।" : "AI coach is unavailable right now. Please try again in a moment."),
          },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: "ai", text: data.reply ?? "" }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "ai", kind: "error", text: lang === "hi" ? "नेटवर्क समस्या। कृपया फिर कोशिश करें।" : "Network error. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onend: (() => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
      rec.continuous = false;
      rec.interimResults = true;
      let finalText = "";
      rec.onresult = (e) => {
        let text = "";
        for (let i = 0; i < e.results.length; i++) text += String(e.results[i]?.[0]?.transcript ?? "");
        finalText = text.trim();
        setPrompt(finalText);
      };
      rec.onend = () => {
        setListening(false);
        if (finalText.length > 2) void send(finalText);
      };
      rec.onerror = () => setListening(false);
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const tr = (en: string, hi: string) => (lang === "hi" ? hi : en);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/images/generated/ai-coach-avatar.jpg"
            alt="Freak Gym AI Coach"
            className="h-11 w-11 rounded-xl border border-os-accent/40 object-cover shadow-lg"
          />
          <div>
            <h1 className="text-2xl font-bold text-os-text">{tr("AI Coach (24x7)", "एआई कोच (24x7)")}</h1>
            <p className="mt-0.5 text-xs text-os-muted">
              {tr("English or Hindi only - grounded in your targets, recovery, workout and injury plan", "केवल अंग्रेज़ी या हिंदी - आपके लक्ष्य, रिकवरी, वर्कआउट और चोट की जानकारी के साथ")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-os-line bg-os-surface p-0.5">
            {(["en", "hi"] as CoachLang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => switchLang(l)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                  lang === l ? "bg-os-accent text-[#031018]" : "text-os-muted hover:text-os-text"
                )}
              >
                {l === "en" ? "English" : "हिंदी"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={clearConversation}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-os-line px-2.5 py-1.5 text-[11px] font-medium text-os-secondary transition hover:text-os-text"
          >
            <Trash2 className="h-3 w-3" /> {tr("Clear chat", "चैट साफ करें")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS[lang].map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => void send(q)}
            className="rounded-full border border-os-line bg-os-surface px-3 py-1.5 text-left text-[11px] font-medium text-os-secondary hover:border-os-accent/40 hover:text-os-text"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-2xl border border-os-line bg-os-surface p-4">
        {messages.map((m, i) => (
          <div
            key={i}
            className={cn(
              "whitespace-pre-wrap rounded-xl p-3 text-xs leading-relaxed",
              m.role === "user"
                ? "ml-auto max-w-[85%] bg-os-accent text-white"
                : m.kind === "error"
                  ? "mr-auto max-w-[90%] border border-os-danger/30 bg-os-danger/10 text-os-danger"
                  : "mr-auto max-w-[92%] bg-os-inset text-os-text"
            )}
          >
            {m.role === "ai" && !m.kind && (
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-os-accent">
                <Sparkles className="h-3 w-3" /> Freak Gym AI
              </div>
            )}
            {m.text}
          </div>
        ))}
        {loading && <div className="text-xs text-os-muted">{tr("Thinking...", "सोच रहा है...")}</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(prompt);
        }}
        className="flex gap-2"
      >
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={tr("Ask about Indian diet, calories, workouts or recovery...", "भारतीय भोजन, कैलोरी, वर्कआउट या रिकवरी के बारे में पूछें...")}
          className="h-10 flex-1 rounded-xl border border-os-line bg-os-surface px-3 text-xs text-os-text outline-none focus:border-os-accent/50"
        />
        {voiceSupported && (
          <button
            type="button"
            onClick={toggleMic}
            title={listening ? tr("Stop listening", "सुनना बंद करें") : tr("Speak your question", "अपना सवाल बोलें")}
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-xl border transition",
              listening ? "border-os-success/50 bg-os-success/10 text-os-success" : "border-os-line bg-os-surface text-os-secondary hover:text-os-text"
            )}
          >
            {listening ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" /> {tr("Send", "भेजें")}
        </button>
      </form>
      <p className="text-[10.5px] leading-relaxed text-os-muted">
        {tr(
          "The AI coach is not a doctor. For chest pain, severe injury, fainting or thoughts of self-harm, contact a doctor or emergency services (112 in India) right away.",
          "एआई कोच डॉक्टर नहीं है। सीने में दर्द, गंभीर चोट, बेहोशी या खुद को नुकसान पहुंचाने के विचार हों तो तुरंत डॉक्टर या आपातकालीन सेवा (भारत में 112) से संपर्क करें।"
        )}
      </p>
    </div>
  );
}
