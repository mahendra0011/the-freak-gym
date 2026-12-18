"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Barcode, Camera, ChefHat, Loader2, Mic, MicOff, Plus, Search, Sparkles } from "lucide-react";
import {
  logAiFoodAction,
  logCustomFoodAction,
  logFoodAction,
  lookupBarcodeAction,
  searchFoodsAction,
  type BarcodeProduct,
} from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";

type Food = { id: string; name: string; kcal: number; protein: string; servingUnit: string };
type AiItem = { name: string; qty: number; kcal: number; protein: number };

async function downscaleImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("decode failed"));
    el.src = dataUrl;
  });

  const max = 1024;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function FoodLogPanel() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [pending, startTransition] = useTransition();

  const [aiBusy, setAiBusy] = useState(false);
  const [aiItems, setAiItems] = useState<AiItem[] | null>(null);
  const [aiSource, setAiSource] = useState<"photo" | "voice" | "text">("text");
  const [aiText, setAiText] = useState("");
  const [listening, setListening] = useState(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  const [barcode, setBarcode] = useState("");
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [barcodeProduct, setBarcodeProduct] = useState<BarcodeProduct | null>(null);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [recipeName, setRecipeName] = useState("");
  const [recipeKcal, setRecipeKcal] = useState("");
  const [recipeProtein, setRecipeProtein] = useState("");
  const [recipeQty, setRecipeQty] = useState("1");

  const search = () => {
    const q = query.trim();
    startTransition(async () => {
      const rows = await searchFoodsAction(q);
      setResults(rows);
      setSearched(true);
    });
  };

  const add = (food: Food, qty = 1) => {
    setError(null);
    startTransition(async () => {
      const res = await logFoodAction({ label: food.name, qty, source: "search" });
      if (res.ok) router.refresh();
      else setError(res.error ?? "Food could not be logged");
    });
  };

  const runAi = async (payload: { image?: string; mimeType?: string; transcript?: string }, source: "photo" | "voice" | "text") => {
    setError(null);
    setAiItems(null);
    setAiBusy(true);
    setAiSource(source);
    try {
      const res = await fetch("/api/v1/ai/food-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { items?: AiItem[]; error?: string };
      if (!res.ok) {
        setError(data.error ?? "AI food log failed");
        return;
      }
      setAiItems(data.items ?? []);
    } catch {
      setError("Could not connect to AI. Try again.");
    } finally {
      setAiBusy(false);
    }
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file only");
      return;
    }
    try {
      const dataUrl = await downscaleImage(file);
      await runAi({ image: dataUrl, mimeType: "image/jpeg" }, "photo");
    } catch {
      setError("Could not read the photo. Try another one.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError("Voice is not supported in this browser — type instead.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event: SpeechRecognitionEventLike) => {
      const text = event.results?.[0]?.[0]?.transcript ?? "";
      setListening(false);
      if (text.trim()) void runAi({ transcript: text }, "voice");
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  const addAiAll = () => {
    if (!aiItems?.length) return;
    startTransition(async () => {
      const res = await logAiFoodAction({ items: aiItems, source: aiSource });
      if (res.ok) {
        setAiItems(null);
        router.refresh();
      } else setError(res.error ?? "Food could not be logged");
    });
  };

  const addAiOne = (item: AiItem) => {
    startTransition(async () => {
      const res = await logAiFoodAction({ items: [item], source: aiSource });
      if (res.ok) {
        setAiItems((prev) => (prev ? prev.filter((i) => i !== item) : prev));
        router.refresh();
      } else setError(res.error ?? "Food could not be logged");
    });
  };

  const lookupBarcode = async () => {
    const clean = barcode.replace(/\D/g, "");
    if (clean.length < 6) {
      setError("Enter a valid 6-14 digit barcode");
      return;
    }
    setError(null);
    setBarcodeProduct(null);
    setBarcodeBusy(true);
    try {
      const res = await lookupBarcodeAction(clean);
      if (res.ok && res.product) setBarcodeProduct(res.product);
      else setError(res.error ?? "Product not found");
    } catch {
      setError("Barcode lookup failed. Try again.");
    } finally {
      setBarcodeBusy(false);
    }
  };

  const addBarcode = () => {
    if (!barcodeProduct) return;
    setError(null);
    startTransition(async () => {
      const label = `${barcodeProduct.brand ? `${barcodeProduct.brand} ` : ""}${barcodeProduct.name}`.trim();
      const res = await logCustomFoodAction({
        label,
        qty: 1,
        kcal: barcodeProduct.kcal,
        protein: barcodeProduct.protein,
        source: "barcode",
      });
      if (res.ok) {
        setBarcodeProduct(null);
        setBarcode("");
        router.refresh();
      } else setError(res.error ?? "Food could not be logged");
    });
  };

  const saveRecipe = () => {
    const name = recipeName.trim();
    const kcal = Number(recipeKcal);
    const protein = Number(recipeProtein) || 0;
    const qty = Number(recipeQty) || 1;
    if (name.length < 2) return setError("Enter a recipe name");
    if (!Number.isFinite(kcal) || kcal <= 0) return setError("Enter calories for one serving");
    setError(null);
    startTransition(async () => {
      const res = await logCustomFoodAction({ label: name, qty, kcal, protein, source: "recipe" });
      if (res.ok) {
        setRecipeName("");
        setRecipeKcal("");
        setRecipeProtein("");
        setRecipeQty("1");
        setRecipeOpen(false);
        router.refresh();
      } else setError(res.error ?? "Recipe could not be logged");
    });
  };

  return (
    <div className="space-y-3">
      {/* AI quick actions */}
      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void onPhoto(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => fileRef.current?.click()}
          disabled={aiBusy}
        >
          {aiBusy && aiSource === "photo" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5" />
          )}
          Log from photo
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={toggleVoice}
          disabled={aiBusy}
          className={listening ? "ring-2 ring-os-accent" : undefined}
        >
          {aiBusy && aiSource === "voice" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : listening ? (
            <MicOff className="h-3.5 w-3.5" />
          ) : (
            <Mic className="h-3.5 w-3.5" />
          )}
          {listening ? "Listening…" : "Log by voice"}
        </Button>
        <span className="inline-flex items-center gap-1 self-center text-[10px] text-os-muted">
          <Sparkles className="h-3 w-3 text-os-accent" /> AI estimate
        </span>
      </div>

      {/* AI text description */}
      <div className="flex gap-2">
        <input
          value={aiText}
          onChange={(e) => setAiText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && aiText.trim().length >= 3) {
              e.preventDefault();
              void runAi({ transcript: aiText.trim() }, "text");
            }
          }}
          placeholder="Or type: 2 roti, 1 katori dal, 1 glass chaas"
          className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => void runAi({ transcript: aiText.trim() }, "text")}
          disabled={aiBusy || aiText.trim().length < 3}
        >
          {aiBusy && aiSource === "text" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          AI log
        </Button>
      </div>

      {aiItems && aiItems.length > 0 && (
        <div className="rounded-xl border border-os-accent/30 bg-os-accent/5 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-os-text">
              AI detected this ({aiSource})
            </p>
            <Button size="sm" onClick={addAiAll} disabled={pending}>
              <Plus className="h-3 w-3" /> Add all
            </Button>
          </div>
          <div className="divide-y divide-os-line/60">
            {aiItems.map((i, idx) => (
              <div key={`${i.name}-${idx}`} className="flex items-center justify-between gap-2 py-1.5">
                <div>
                  <p className="text-[12px] text-os-text">{i.name}</p>
                  <p className="text-[10px] text-os-muted">
                    ×{i.qty} · {Math.round(i.kcal * i.qty)} kcal · {(i.protein * i.qty).toFixed(1)} g protein
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => addAiOne(i)} disabled={pending}>
                  Add
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-[11.5px] text-os-danger">{error}</p>}

      {/* Search */}
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
          placeholder="Or search: dal, paneer, roti…"
          className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
        />
        <Button type="button" onClick={search} disabled={pending || query.trim().length < 2}>
          <Search className="h-3.5 w-3.5" /> Search
        </Button>
      </div>

      {searched && results.length === 0 && (
        <p className="text-[11.5px] text-os-muted">Nothing found. Try another name.</p>
      )}
      {results.length > 0 && (
        <div className="divide-y divide-os-line/70 rounded-xl border border-os-line bg-os-raised">
          {results.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div>
                <p className="text-[12.5px] font-medium text-os-text">{f.name}</p>
                <p className="text-[10.5px] text-os-muted">
                  {f.kcal} kcal · {Number(f.protein)} g protein · 1 {f.servingUnit}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => add(f)} disabled={pending}>
                <Plus className="h-3 w-3" /> Add
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Barcode + custom recipe */}
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
          <p className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-os-secondary">
            <Barcode className="h-3.5 w-3.5 text-os-accent" /> Barcode
          </p>
          <div className="flex gap-1.5">
            <input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void lookupBarcode();
                }
              }}
              inputMode="numeric"
              placeholder="Scan or type barcode number"
              className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[12px] text-os-text outline-none focus:border-os-accent/50"
            />
            <Button type="button" variant="secondary" onClick={() => void lookupBarcode()} disabled={barcodeBusy || barcode.trim().length < 6}>
              {barcodeBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Look up
            </Button>
          </div>
          {barcodeProduct && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-os-accent/30 bg-os-accent/5 px-2.5 py-2">
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-os-text">
                  {barcodeProduct.brand ? `${barcodeProduct.brand} · ` : ""}
                  {barcodeProduct.name}
                </p>
                <p className="text-[10.5px] text-os-muted">
                  {barcodeProduct.kcal} kcal · {barcodeProduct.protein} g protein · {barcodeProduct.servingLabel}
                </p>
              </div>
              <Button size="sm" onClick={addBarcode} disabled={pending}>
                <Plus className="h-3 w-3" /> Add
              </Button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-os-line bg-os-surface p-2.5">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-os-secondary">
              <ChefHat className="h-3.5 w-3.5 text-emerald-400" /> Custom recipe
            </p>
            <button
              type="button"
              onClick={() => setRecipeOpen((v) => !v)}
              className="text-[11px] font-semibold text-os-accent"
            >
              {recipeOpen ? "Close" : "Add recipe"}
            </button>
          </div>
          {recipeOpen ? (
            <div className="mt-2 space-y-2">
              <input
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                placeholder="Recipe name (e.g. paneer bhurji wrap)"
                className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[12px] text-os-text outline-none focus:border-os-accent/50"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <label className="block">
                  <span className="mb-0.5 block text-[9.5px] text-os-muted">Kcal / serving</span>
                  <input
                    value={recipeKcal}
                    onChange={(e) => setRecipeKcal(e.target.value)}
                    inputMode="numeric"
                    placeholder="350"
                    className="h-8 w-full rounded-lg border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[9.5px] text-os-muted">Protein (g)</span>
                  <input
                    value={recipeProtein}
                    onChange={(e) => setRecipeProtein(e.target.value)}
                    inputMode="decimal"
                    placeholder="20"
                    className="h-8 w-full rounded-lg border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[9.5px] text-os-muted">Servings</span>
                  <input
                    value={recipeQty}
                    onChange={(e) => setRecipeQty(e.target.value)}
                    inputMode="decimal"
                    className="h-8 w-full rounded-lg border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
                  />
                </label>
              </div>
              <Button size="sm" onClick={saveRecipe} disabled={pending}>
                <Plus className="h-3 w-3" /> Log recipe
              </Button>
            </div>
          ) : (
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-os-muted">
              Log a home-cooked dish or your own mix — enter calories and protein per serving.
            </p>
          )}
        </div>
      </div>

      <p className="text-[10.5px] text-os-muted">
        Portions are per serving — ate 2 roti? Add twice. AI estimates are approximate.
      </p>
    </div>
  );
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (event: SpeechRecognitionEventLike) => void;
  onerror: () => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  results?: { [index: number]: { [index: number]: { transcript: string } } };
};
