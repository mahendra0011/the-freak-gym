"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ImagePlus, ListPlus, Plus, Star, Trash2, Upload, Zap } from "lucide-react";
import { createProductAction, updateProductAction } from "@/app/actions/store";
import ProductDeleteButton from "./ProductDeleteButton";
import type { CategoryRow, BrandRow } from "@/lib/os/store/catalog";
import type { ProductDetail, ProductInput } from "@/lib/os/store/products";
import { FOOD_TYPES, GOAL_TAGS } from "@/lib/os/store/card";
import { Banner, Btn, Field, SectionCard, inputCls, num, selectCls, useRunner } from "./kit";

type VariantDraft = {
  _key: string;
  id?: string;
  name: string;
  flavour: string;
  size: string;
  sku: string;
  barcode: string;
  mrp: string;
  price: string;
  costPrice: string;
  stock: string;
  reorderLevel: string;
};

const UNITS = ["pcs", "kg", "g", "packet", "bottle", "box", "pair", "set"] as const;
const GST_OPTIONS = ["0", "5", "12", "18", "28"];

/** Smart defaults (mirrors the server helpers) — supplements 18%, apparel 5%, others 12%. */
function defaultGst(categoryName: string | null | undefined): number {
  const n = (categoryName ?? "").toLowerCase();
  if (!n.trim()) return 0;
  if (/protein|creatine|vitamin|supplement|nutrition|amino|pre.?workout|mass|gainer|bcaa|omega|fish oil|fat burner/.test(n)) return 18;
  if (/apparel|clothing|t.?shirt|shoe|footwear|wear|cloth/.test(n)) return 5;
  return 12;
}
function defaultTrackExpiry(categoryName: string | null | undefined): boolean {
  const n = (categoryName ?? "").toLowerCase();
  return /protein|creatine|vitamin|supplement|nutrition|amino|pre.?workout|mass|gainer|bcaa|omega|fish oil|fat burner/.test(n);
}

function attrsOf(v: { attributesJson?: Record<string, unknown> } | undefined): { flavour: string; size: string } {
  const a = v?.attributesJson ?? {};
  return {
    flavour: typeof a.flavour === "string" ? a.flavour : typeof a.flavor === "string" ? (a.flavor as string) : "",
    size: typeof a.size === "string" ? a.size : "",
  };
}

/** Generate a valid EAN-13 barcode (GS1 India prefix 890 + random body + check digit). */
function generateEan13(): string {
  const base = "890" + Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join("");
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  return base + check;
}

export default function ProductForm({
  mode,
  product,
  categories,
  brands,
  canCost,
  defaults,
}: {
  mode: "create" | "edit";
  product?: ProductDetail;
  categories: CategoryRow[];
  brands: BrandRow[];
  canCost: boolean;
  defaults: { taxInclusive: boolean; allowNegativeStock: boolean; reorderLevel: number };
}) {
  const router = useRouter();
  const r = useRunner();
  const [view, setView] = useState<"quick" | "full">(mode === "create" ? "quick" : "full");
  const [gstTouched, setGstTouched] = useState(mode === "edit");
  const [expiryTouched, setExpiryTouched] = useState(mode === "edit");

  const [f, setF] = useState({
    name: product?.name ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    categoryId: product?.categoryId ?? "",
    brandId: product?.brandId ?? "",
    unit: (product?.unit ?? "pcs") as NonNullable<ProductInput["unit"]>,
    mrp: product?.mrp != null ? String(product.mrp) : "",
    sellingPrice: product?.sellingPrice != null ? String(product.sellingPrice) : "",
    costPrice: canCost ? (product?.costPrice != null ? String(product.costPrice) : "") : "",
    gstPercent: String(product?.gstPercent ?? 0),
    hsnCode: product?.hsnCode ?? "",
    openingOn: false,
    stock: "",
    reorderLevel: String(product?.reorderLevel ?? defaults.reorderLevel),
    batchNo: "",
    expiryDate: "",
    description: product?.description ?? "",
    taxInclusive: product?.taxInclusive ?? defaults.taxInclusive,
    trackExpiry: product?.trackExpiry ?? false,
    trackBatch: product?.trackBatch ?? false,
    allowNegativeStock: product?.allowNegativeStock ?? defaults.allowNegativeStock,
    maxDiscount: product?.maxDiscount != null ? String(product.maxDiscount) : "",
    trainerCommission: String(product?.trainerCommission ?? 0),
    memberPrice: product?.memberPrice != null ? String(product.memberPrice) : "",
    keyInfo: product?.keyInfo ?? "",
    foodType: product?.foodType ?? "na",
    servings: product?.servingsPerContainer != null ? String(product.servingsPerContainer) : "",
    isBestSeller: product?.isBestSeller ?? false,
    isAuthentic: product?.isAuthentic ?? false,
    isCombo: product?.isCombo ?? false,
    verifyUrl: product?.verifyUrl ?? "",
    showInMemberApp: product?.showInMemberApp ?? true,
    isFreeWithPlan: product?.isFreeWithPlan ?? false,
    status: (product?.status ?? "active") as "active" | "inactive",
  });
  const [goalTags, setGoalTags] = useState<string[]>(product?.goalTags ?? []);
  const [imageSlots, setImageSlots] = useState<[string, string, string, string]>(() => {
    const existing = (product?.images ?? []).map((i) => i.url);
    return [existing[0] ?? "", existing[1] ?? "", existing[2] ?? "", existing[3] ?? ""];
  });
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const slotInputRefs = useRef<(HTMLInputElement | null)[]>([null, null, null, null]);
  const [variantsOn, setVariantsOn] = useState((product?.variants ?? []).length > 0);
  const [bulkFlavours, setBulkFlavours] = useState("");
  const [bulkSizes, setBulkSizes] = useState("");
  const addAnotherRef = useRef(false);
  const [variants, setVariants] = useState<VariantDraft[]>(
    (product?.variants ?? []).map((v) => {
      const a = attrsOf(v);
      return {
        _key: v.id,
        id: v.id,
        name: v.name,
        flavour: a.flavour,
        size: a.size,
        sku: v.sku ?? "",
        barcode: v.barcode ?? "",
        mrp: String(v.mrp),
        price: String(v.price),
        costPrice: canCost ? String(v.costPrice) : "",
        stock: "0",
        reorderLevel: String(v.reorderLevel),
      };
    })
  );

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const activeCategories = useMemo(() => categories.filter((c) => c.isActive), [categories]);
  const activeBrands = useMemo(() => brands.filter((b) => b.isActive), [brands]);
  const gstOptions = useMemo(() => (GST_OPTIONS.includes(f.gstPercent) ? GST_OPTIONS : [...GST_OPTIONS, f.gstPercent]), [f.gstPercent]);

  function onCategoryChange(id: string) {
    const cat = activeCategories.find((c) => c.id === id);
    setF((prev) => {
      const next = { ...prev, categoryId: id };
      if (!gstTouched) next.gstPercent = String(defaultGst(cat?.name));
      if (!expiryTouched) next.trackExpiry = defaultTrackExpiry(cat?.name);
      return next;
    });
  }

  function addVariant() {
    setVariants((p) => [
      ...p,
      {
        _key: `new-${Date.now()}-${p.length}`,
        name: "",
        flavour: "",
        size: "",
        sku: "",
        barcode: "",
        mrp: f.mrp || "0",
        price: f.sellingPrice || f.mrp || "0",
        costPrice: f.costPrice || "0",
        stock: "0",
        reorderLevel: f.reorderLevel || String(defaults.reorderLevel),
      },
    ]);
  }

  function updVariant(key: string, patch: Partial<VariantDraft>) {
    setVariants((p) => p.map((v) => (v._key === key ? { ...v, ...patch } : v)));
  }

  /** Bulk add: flavours × sizes ke saare combinations ek click in. */
  function bulkAddVariants() {
    const fl = bulkFlavours.split(",").map((s) => s.trim()).filter(Boolean);
    const sz = bulkSizes.split(",").map((s) => s.trim()).filter(Boolean);
    if (fl.length === 0 && sz.length === 0) return r.setError("Flavours ya sizes add (comma se separate)");
    const combos: { flavour: string; size: string }[] = [];
    if (fl.length && sz.length) {
      for (const a of fl) for (const b of sz) combos.push({ flavour: a, size: b });
    } else if (fl.length) {
      for (const a of fl) combos.push({ flavour: a, size: "" });
    } else {
      for (const b of sz) combos.push({ flavour: "", size: b });
    }
    const stamp = Date.now();
    setVariants((p) => [
      ...p,
      ...combos.map((c, i) => ({
        _key: `bulk-${stamp}-${i}`,
        name: "",
        flavour: c.flavour,
        size: c.size,
        sku: "",
        barcode: "",
        mrp: f.mrp || "0",
        price: f.sellingPrice || f.mrp || "0",
        costPrice: canCost ? f.costPrice || "0" : "0",
        stock: "0",
        reorderLevel: f.reorderLevel || String(defaults.reorderLevel),
      })),
    ]);
    setBulkFlavours("");
    setBulkSizes("");
  }

  function toggleVariants(on: boolean) {
    setVariantsOn(on);
    if (on && variants.length === 0) addVariant();
  }

  function addImageUrl() {
    const raw = imageUrl.trim();
    if (!raw) return;
    if (!/^https?:\/\//i.test(raw) && !raw.startsWith("/")) return r.setError("Image URL must start with https://");
    if (imageSlots.includes(raw)) return r.setError("This image is already added");
    const emptyIdx = imageSlots.findIndex((s) => !s.trim());
    if (emptyIdx === -1) return r.setError("Limit reached - 1 Main + 3 extra images (4 total)");
    setImageSlots((p) => {
      const next = [...p] as [string, string, string, string];
      next[emptyIdx] = raw;
      return next;
    });
    setImageUrl("");
  }

  function removeImageSlot(idx: number) {
    setImageSlots((p) => {
      const next = [...p] as [string, string, string, string];
      next[idx] = "";
      return next;
    });
  }

  function makeMainImage(idx: number) {
    if (idx === 0) return;
    setImageSlots((p) => {
      const url = p[idx];
      if (!url) return p;
      const next = [...p] as [string, string, string, string];
      next[idx] = p[0];
      next[0] = url;
      return next;
    });
  }

  async function uploadToSlot(file: File, targetIdx: number) {
    if (!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)) {
      r.setError("Upload PNG, JPG, WEBP or AVIF images only");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      r.setError("Image must be 4 MB or smaller");
      return;
    }
    setUploadingSlot(targetIdx);
    r.setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("Could not read the file"));
        fr.readAsDataURL(file);
      });
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, kind: "product-image", folder: "freak-gym/store/products" }),
      });
      const payload = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !payload.url) throw new Error(payload.message || "Upload failed");
      setImageSlots((p) => {
        const next = [...p] as [string, string, string, string];
        next[targetIdx] = payload.url as string;
        return next;
      });
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Image upload failed");
    } finally {
      setUploadingSlot(null);
    }
  }

  async function uploadMultipleFiles(files: FileList, startSlot: number) {
    const list = Array.from(files);
    if (!list.length) return;
    if (list.length === 1) {
      await uploadToSlot(list[0], startSlot);
      return;
    }
    let idx = startSlot;
    for (const file of list) {
      if (idx > 3) break;
      await uploadToSlot(file, idx);
      idx += 1;
    }
  }

  function toggleGoal(value: string) {
    setGoalTags((p) => (p.includes(value) ? p.filter((x) => x !== value) : [...p, value]));
  }

  /** Create mode: form ko agle product for ready do (category/GST defaults carry forward). */
  function resetForNext() {
    setF((p) => ({
      ...p,
      name: "",
      sku: "",
      barcode: "",
      mrp: "",
      sellingPrice: "",
      costPrice: "",
      hsnCode: "",
      openingOn: false,
      stock: "",
      batchNo: "",
      expiryDate: "",
      description: "",
      keyInfo: "",
      servings: "",
      memberPrice: "",
      maxDiscount: "",
      verifyUrl: "",
    }));
    setGoalTags([]);
    setImageSlots(["", "", "", ""]);
    setVariantsOn(false);
    setVariants([]);
    setView("quick");
  }

  async function submit() {
    r.setError(null);
    // Mandatory fields
    if (!f.name.trim()) return r.setError("Product name required");
    if (!f.categoryId) return r.setError("Select a category");
    if (!f.unit) return r.setError("Select a unit");
    const mrp = num(f.mrp, NaN);
    if (f.mrp.trim() === "" || !Number.isFinite(mrp) || mrp < 0) return r.setError("Enter a valid MRP");
    const selling = f.sellingPrice.trim() === "" ? mrp : num(f.sellingPrice, NaN);
    if (!Number.isFinite(selling) || selling < 0) return r.setError("Enter a valid selling price");
    const gst = num(f.gstPercent, NaN);
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) return r.setError("GST % must be between 0 and 100");

    const cost = canCost ? Math.max(0, num(f.costPrice, 0)) : (product?.costPrice ?? 0);
    const memberPrice = f.memberPrice.trim() === "" ? null : num(f.memberPrice, NaN);
    if (memberPrice != null && (!Number.isFinite(memberPrice) || memberPrice < 0)) return r.setError("Enter a valid member price");
    const servings = f.servings.trim() === "" ? null : num(f.servings, NaN);
    if (servings != null && (!Number.isFinite(servings) || servings <= 0)) return r.setError("Servings per container must be greater than 0");

    // Variants (only when the toggle is ON)
    const cleanVariants = variantsOn
      ? variants
          .map((v) => {
            const flavour = v.flavour.trim();
            const size = v.size.trim();
            const name = v.name.trim() || [flavour, size].filter(Boolean).join(" ");
            return { v, flavour, size, name };
          })
          .filter((x) => x.name)
          .map(({ v, flavour, size, name }) => ({
            id: v.id,
            name,
            attributesJson: {
              ...(flavour ? { flavour } : {}),
              ...(size ? { size } : {}),
            },
            sku: v.sku.trim() || null,
            barcode: v.barcode.trim() || null,
            mrp: num(v.mrp, mrp),
            price: num(v.price, selling),
            costPrice: canCost ? num(v.costPrice, cost) : undefined,
            stock: Math.max(0, num(v.stock, 0)),
            reorderLevel: num(v.reorderLevel, defaults.reorderLevel),
          }))
      : [];
    if (variantsOn) {
      const filledRows = variants.filter((v) => v.flavour.trim() || v.size.trim() || v.name.trim());
      if (filledRows.length === 0) return r.setError("Add at least one variant (flavour or size), or turn Variants off");
      if (cleanVariants.length !== filledRows.length) return r.setError("Add a flavour/size or name for every variant");
      if (cleanVariants.length !== variants.length) return r.setError("Remove empty variant rows or fill flavour/size");
      if (cleanVariants.some((v) => !Number.isFinite(v.price) || v.price < 0)) return r.setError("Every variant needs a valid selling price");
    }

    // Opening stock (create only)
    let openingStock = 0;
    if (mode === "create" && !variantsOn && f.openingOn) {
      openingStock = num(f.stock, NaN);
      if (!Number.isFinite(openingStock) || openingStock <= 0) return r.setError("Opening stock quantity must be greater than 0");
    }
    const anyVariantStock = cleanVariants.some((v) => (v.stock ?? 0) > 0);
    const addingStock = openingStock > 0 || anyVariantStock;

    // Conditional mandatory: batch no. + expiry date when expiry tracking is ON and stock is being added
    if (mode === "create" && f.trackExpiry && addingStock) {
      if (!f.batchNo.trim()) return r.setError("Batch no. is required when Track expiry is on and opening stock is added");
      if (!f.expiryDate) return r.setError("Expiry date is required when Track expiry is on and opening stock is added");
    }
    if (mode === "edit" && newVariantsStock() > 0 && f.trackExpiry) {
      if (!f.batchNo.trim()) return r.setError("Batch no. is required for new-variant opening stock");
      if (!f.expiryDate) return r.setError("Expiry date is required for new-variant opening stock");
    }

    const payload: ProductInput = {
      name: f.name.trim(),
      sku: f.sku.trim() || null,
      barcode: f.barcode.trim() || null,
      categoryId: f.categoryId || null,
      brandId: f.brandId || null,
      unit: f.unit,
      mrp,
      sellingPrice: selling,
      costPrice: cost,
      gstPercent: gst,
      hsnCode: f.hsnCode.trim() || null,
      stock: openingStock,
      reorderLevel: Math.max(0, num(f.reorderLevel, defaults.reorderLevel)),
      batchNo: f.batchNo.trim() || null,
      expiryDate: f.expiryDate || null,
      description: f.description.trim() || null,
      taxInclusive: f.taxInclusive,
      trackExpiry: f.trackExpiry,
      trackBatch: f.trackBatch,
      allowNegativeStock: f.allowNegativeStock,
      maxDiscount: f.maxDiscount.trim() === "" ? null : Math.min(100, Math.max(0, num(f.maxDiscount, 0))),
      trainerCommission: Math.max(0, num(f.trainerCommission, 0)),
      memberPrice,
      goalTags,
      foodType: f.foodType,
      servingsPerContainer: servings,
      keyInfo: f.keyInfo.trim() || null,
      isBestSeller: f.isBestSeller,
      isAuthentic: f.isAuthentic,
      isCombo: f.isCombo,
      verifyUrl: f.verifyUrl.trim() || null,
      showInMemberApp: f.showInMemberApp,
      isFreeWithPlan: f.isFreeWithPlan,
      status: f.status,
      images: imageSlots.map((u) => u.trim()).filter(Boolean),
      variants: mode === "edit" ? cleanVariants : variantsOn ? cleanVariants : undefined,
    };
    if (mode === "create") {
      await r.run(() => createProductAction(payload), {
        success: "Product created",
        refresh: false,
        onOk: () => {
          if (addAnotherRef.current) {
            resetForNext();
            r.setNote("Product created - add the next product");
          } else {
            router.push("/owner/store/products");
          }
        },
      });
    } else if (product) {
      await r.run(() => updateProductAction(product.id, payload), {
        success: "Product updated",
        refresh: false,
        onOk: () => router.push("/owner/store/products"),
      });
    }
  }

  /** Opening stock being added for brand-new variant rows in edit mode. */
  function newVariantsStock(): number {
    return variants.filter((v) => !v.id).reduce((s, v) => s + Math.max(0, num(v.stock, 0)), 0);
  }

  const isQuick = view === "quick" && mode === "create";
  const submitLabel = r.busy ? "Saving…" : mode === "create" ? "Create product" : "Save changes";

  /* --------------------------- shared field blocks --------------------------- */
  const nameField = (
    <Field label="Product name *" className="sm:col-span-2">
      <input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Whey Protein Chocolate 1kg" className={inputCls} />
    </Field>
  );
  const categoryField = (
    <Field label="Category *" hint={activeCategories.length === 0 ? "create a category first" : "GST and expiry defaults are set from this"}>
      <select value={f.categoryId} onChange={(e) => onCategoryChange(e.target.value)} className={selectCls}>
        <option value="">— Select category —</option>
        {activeCategories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.parentName ? `${c.parentName} › ` : ""}
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const unitField = (
    <Field label="Unit *">
      <select value={f.unit} onChange={(e) => set("unit", e.target.value as typeof f.unit)} className={selectCls}>
        {UNITS.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
    </Field>
  );
  const mrpField = (
    <Field label="MRP (₹) *">
      <input value={f.mrp} onChange={(e) => set("mrp", e.target.value)} inputMode="decimal" placeholder="2499" className={inputCls} />
    </Field>
  );
  const sellingField = (
    <Field label="Selling price (₹) *" hint="Leave empty to use MRP">
      <input value={f.sellingPrice} onChange={(e) => set("sellingPrice", e.target.value)} inputMode="decimal" placeholder="2199" className={inputCls} />
    </Field>
  );
  const gstField = (
    <Field label="GST % *" hint="Auto-set from the category">
      <select
        value={f.gstPercent}
        onChange={(e) => {
          setGstTouched(true);
          set("gstPercent", e.target.value);
        }}
        className={selectCls}
      >
        {gstOptions.map((g) => (
          <option key={g} value={g}>
            {g}%
          </option>
        ))}
      </select>
    </Field>
  );
  const costField = canCost ? (
    <Field label="Purchase price / cost (₹)" hint="Optional - used for profit reports">
      <input value={f.costPrice} onChange={(e) => set("costPrice", e.target.value)} inputMode="decimal" placeholder="0" className={inputCls} />
    </Field>
  ) : null;

  const imagesSection = (
    <SectionCard
      title="Product images (1 Main + 3 Gallery)"
      desc="Upload 1 Main image on top (POS & card cover), then 3 extra images below (angle, nutrition label, scoop)."
    >
      <div className="space-y-4 p-4">
        {/* Main Image (Slot 0) */}
        <div>
          <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-os-muted uppercase">Main image (Cover)</p>
          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-os-line bg-os-surface-inset/40 p-3 sm:flex-row sm:items-center">
            <div
              onClick={() => uploadingSlot === null && slotInputRefs.current[0]?.click()}
              className="group relative flex h-40 w-full shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-os-line bg-white sm:w-44"
            >
              {imageSlots[0] ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageSlots[0]} alt="Main product image" className="h-full w-full object-contain p-1.5" />
                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[9.5px] font-semibold text-white uppercase">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> Main
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-3 text-center text-neutral-500">
                  <ImagePlus className="h-7 w-7 text-neutral-400" />
                  <span className="text-[11px] font-semibold text-neutral-700">
                    {uploadingSlot === 0 ? "Uploading…" : "Upload Main Photo"}
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <p className="text-[12px] text-os-secondary">
                PNG, JPG or WebP (max 4 MB). Select multiple files at once to auto-fill Main + the 3 slots below.
              </p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" size="sm" onClick={() => slotInputRefs.current[0]?.click()} disabled={uploadingSlot !== null}>
                  <Upload className="h-3.5 w-3.5" /> {uploadingSlot === 0 ? "Uploading…" : imageSlots[0] ? "Change Main" : "Upload Main"}
                </Btn>
                {imageSlots[0] && (
                  <Btn variant="danger" size="sm" onClick={() => removeImageSlot(0)}>
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </Btn>
                )}
              </div>
              <input
                ref={(el) => {
                  slotInputRefs.current[0] = el;
                }}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/avif"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void uploadMultipleFiles(e.target.files, 0);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </div>

        {/* 3 Sub-images directly underneath Main Image (Slots 1, 2, 3) */}
        <div>
          <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-os-muted uppercase">
            3 More Images (gallery below)
          </p>
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map((slotIdx) => {
              const url = imageSlots[slotIdx];
              const isUploading = uploadingSlot === slotIdx;
              return (
                <div
                  key={slotIdx}
                  className="flex flex-col overflow-hidden rounded-xl border border-os-line bg-os-surface-inset/30"
                >
                  <div
                    onClick={() => uploadingSlot === null && slotInputRefs.current[slotIdx]?.click()}
                    className="group relative flex h-28 cursor-pointer items-center justify-center bg-white"
                  >
                    {url ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Product image ${slotIdx + 1}`} className="h-full w-full object-contain p-1.5" />
                        <span className="absolute top-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                          #{slotIdx + 1}
                        </span>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-center text-neutral-500">
                        <Upload className="h-5 w-5 text-neutral-400" />
                        <span className="text-[10.5px] font-medium text-neutral-600">
                          {isUploading ? "Uploading…" : `Image ${slotIdx + 1}`}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 border-t border-os-line px-2 py-1.5">
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => slotInputRefs.current[slotIdx]?.click()}
                      className="text-[10.5px] font-semibold text-os-accent hover:underline disabled:opacity-50"
                    >
                      {url ? "Replace" : "Upload"}
                    </button>
                    <div className="flex items-center gap-1.5">
                      {url && (
                        <button
                          type="button"
                          onClick={() => makeMainImage(slotIdx)}
                          title="Make Main Image"
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-os-secondary hover:text-os-text"
                        >
                          <ArrowUpRight className="h-3 w-3" /> Main
                        </button>
                      )}
                      {url && (
                        <button
                          type="button"
                          onClick={() => removeImageSlot(slotIdx)}
                          title="Remove image"
                          aria-label={`Remove image ${slotIdx + 1}`}
                          className="text-os-danger hover:opacity-80"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    ref={(el) => {
                      slotInputRefs.current[slotIdx] = el;
                    }}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) void uploadMultipleFiles(e.target.files, slotIdx);
                      e.target.value = "";
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Paste URL fallback */}
        <div className="flex flex-wrap items-end gap-2 border-t border-os-line pt-3">
          <Field label="Or paste an image URL (adds to the next empty slot)" className="min-w-[240px] flex-1">
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addImageUrl();
                }
              }}
              placeholder="https://.../whey-chocolate.jpg"
              className={inputCls}
            />
          </Field>
          <Btn variant="secondary" onClick={addImageUrl} disabled={imageSlots.every((s) => Boolean(s.trim()))}>
            <Plus className="h-3.5 w-3.5" /> Add URL
          </Btn>
        </div>
      </div>
    </SectionCard>
  );

  /* ---------------------------------- quick ---------------------------------- */
  if (isQuick) {
    return (
      <div className="space-y-4">
        <Banner error={r.error} note={r.note} />
        <SectionCard
          title="Quick add"
          desc="Only the required fields + Main & 3 gallery images - product ready in 10 seconds. Add variants/batches from Full details."
          action={
            <Btn variant="secondary" size="sm" onClick={() => setView("full")}>
              <ListPlus className="h-3.5 w-3.5" /> Full details
            </Btn>
          }
        >
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {nameField}
            {categoryField}
            {unitField}
            {mrpField}
            {sellingField}
            {gstField}
            {costField}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-os-line px-4 py-3">
            <Toggle label="Show in member app" checked={f.showInMemberApp} onChange={(v) => set("showInMemberApp", v)} />
            <span className="text-[11px] text-os-muted">
              {f.showInMemberApp
                ? f.status === "active"
                  ? "Members can see and order this product in the member app."
                  : "Visibility is on, but status is Inactive so members cannot see it yet."
                : "Hidden from the member app. You can turn this on anytime."}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-os-line px-4 py-3">
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => { addAnotherRef.current = false; void submit(); }}>
              <Zap className="h-3.5 w-3.5" /> {submitLabel}
            </Btn>
            <Btn variant="secondary" size="md" disabled={r.busy} onClick={() => { addAnotherRef.current = true; void submit(); }}>
              Save & add another
            </Btn>
            <Btn variant="secondary" size="md" onClick={() => router.push("/owner/store/products")}>
              Cancel
            </Btn>
            {activeCategories.length === 0 && (
              <Link href="/owner/store/catalog" className="text-[11.5px] font-semibold text-os-accent hover:underline">
                Create a category first →
              </Link>
            )}
            <span className="ml-auto text-[11px] text-os-muted">SKU auto-generates · Status Active · Opening stock 0 · Reorder {defaults.reorderLevel}</span>
          </div>
        </SectionCard>
        {imagesSection}
        <p className="text-center text-[11px] text-os-muted">
          All fields are shown in edit mode. Quick add is the default when creating a new product.
        </p>
      </div>
    );
  }

  /* ---------------------------------- full ---------------------------------- */
  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />
      {mode === "create" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-line bg-os-surface px-4 py-2.5">
          <p className="text-[12px] text-os-secondary">
            <span className="font-semibold text-os-text">Full details</span> — all optional fields, variants, batches and card badges.
          </p>
          <Btn variant="secondary" size="sm" onClick={() => setView("quick")}>
            <Zap className="h-3.5 w-3.5" /> Quick add
          </Btn>
        </div>
      )}

      <SectionCard title="Basic info" desc="Fields marked * are required; everything else is optional.">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {nameField}
          {categoryField}
          {unitField}
          <Field label="Brand">
            <select value={f.brandId} onChange={(e) => set("brandId", e.target.value)} className={selectCls}>
              <option value="">— None —</option>
              {activeBrands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="SKU" hint="Leave empty to auto-generate">
            <input value={f.sku} onChange={(e) => set("sku", e.target.value)} placeholder="Auto (e.g. WP-7K2QX)" className={inputCls} />
          </Field>
          <Field label="Barcode (EAN/UPC)" hint="Scan do, type do ya auto-generate">
            <div className="flex items-center gap-1.5">
              <input value={f.barcode} onChange={(e) => set("barcode", e.target.value)} placeholder="Optional" className={inputCls} />
              <Btn variant="secondary" size="md" onClick={() => set("barcode", generateEan13())}>
                Generate
              </Btn>
            </div>
          </Field>
          <Field label="HSN code">
            <input value={f.hsnCode} onChange={(e) => set("hsnCode", e.target.value)} placeholder="21061000" className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={f.status} onChange={(e) => set("status", e.target.value as "active" | "inactive")} className={selectCls}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <Field label="Description" className="sm:col-span-2 lg:col-span-3">
            <textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={2} className={inputCls} />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Pricing & tax">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {mrpField}
          {sellingField}
          {gstField}
          {costField}
          <Field label="Member price (₹)" hint="Optional - members pay this price, walk-ins pay selling price">
            <input value={f.memberPrice} onChange={(e) => set("memberPrice", e.target.value)} inputMode="decimal" placeholder="Optional" className={inputCls} />
          </Field>
          <Field label="Max discount % (product cap)" hint="Empty = no cap">
            <input value={f.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} inputMode="decimal" placeholder="Optional" className={inputCls} />
          </Field>
          <Field label="Trainer commission %">
            <input value={f.trainerCommission} onChange={(e) => set("trainerCommission", e.target.value)} inputMode="decimal" className={inputCls} />
          </Field>
          <div className="flex flex-col justify-end gap-2 text-[12px] text-os-secondary">
            <Toggle label="Tax inclusive pricing" checked={f.taxInclusive} onChange={(v) => set("taxInclusive", v)} />
            <Toggle
              label="Free with gym plan"
              checked={f.isFreeWithPlan}
              onChange={(v) => set("isFreeWithPlan", v)}
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Product card details" desc="These fields appear on the product card (POS + Products grid).">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Key info (one line)" className="sm:col-span-2">
            <input value={f.keyInfo} onChange={(e) => set("keyInfo", e.target.value)} placeholder="e.g. 24g protein per scoop" className={inputCls} />
          </Field>
          <Field label="Food type">
            <select value={f.foodType} onChange={(e) => set("foodType", e.target.value)} className={selectCls}>
              {FOOD_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Servings per container" hint="Per-serving cost is shown on the card">
            <input value={f.servings} onChange={(e) => set("servings", e.target.value)} inputMode="decimal" placeholder="e.g. 66" className={inputCls} />
          </Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-os-muted uppercase">Goal tags</p>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_TAGS.map((g) => {
                const active = goalTags.includes(g.value);
                return (
                  <button
                    key={g.value}
                    type="button"
                    onClick={() => toggleGoal(g.value)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      active ? "border-blue-400 bg-blue-500/15 text-blue-300" : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
                    }`}
                    aria-pressed={active}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
          <Field label="Authenticity verify URL" className="sm:col-span-2">
            <input value={f.verifyUrl} onChange={(e) => set("verifyUrl", e.target.value)} placeholder="https://brand.com/verify?code=..." className={inputCls} />
          </Field>
          <div className="flex flex-col justify-end gap-2 text-[12px] text-os-secondary">
            <Toggle label="Badge: Best seller" checked={f.isBestSeller} onChange={(v) => set("isBestSeller", v)} />
            <Toggle label="Badge: Combo / bundle" checked={f.isCombo} onChange={(v) => set("isCombo", v)} />
          </div>
          <div className="flex flex-col justify-end gap-2 text-[12px] text-os-secondary">
            <Toggle label="Badge: Authentic" checked={f.isAuthentic} onChange={(v) => set("isAuthentic", v)} />
            <Toggle label="Show in member app" checked={f.showInMemberApp} onChange={(v) => set("showInMemberApp", v)} />
          </div>
        </div>
      </SectionCard>

      {imagesSection}

      <SectionCard
        title="Inventory"
        desc={mode === "edit" ? "To change stock, use Inventory → Adjustments / Stock Count." : "Opening stock defaults to 0. If Track expiry is on and you add stock, batch no. and expiry date are required."}
      >
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Reorder level (low stock alert)" hint={`Default store setting: ${defaults.reorderLevel}`}>
            <input value={f.reorderLevel} onChange={(e) => set("reorderLevel", e.target.value)} inputMode="decimal" className={inputCls} />
          </Field>
          <div className="flex flex-col justify-end gap-2 text-[12px] text-os-secondary">
            <Toggle
              label="Track expiry (batches)"
              checked={f.trackExpiry}
              onChange={(v) => {
                setExpiryTouched(true);
                set("trackExpiry", v);
              }}
            />
            <Toggle label="Track batch no." checked={f.trackBatch} onChange={(v) => set("trackBatch", v)} />
          </div>
          <div className="flex flex-col justify-end gap-2 text-[12px] text-os-secondary">
            <Toggle label="Allow negative stock" checked={f.allowNegativeStock} onChange={(v) => set("allowNegativeStock", v)} />
          </div>
        </div>

        {mode === "create" && !variantsOn && (
          <div className="space-y-3 border-t border-os-line px-4 py-3">
            <Toggle label="Add opening stock" checked={f.openingOn} onChange={(v) => set("openingOn", v)} />
            {f.openingOn && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Opening stock qty *">
                  <input value={f.stock} onChange={(e) => set("stock", e.target.value)} inputMode="decimal" placeholder="e.g. 10" className={inputCls} />
                </Field>
                <Field label={`Batch no.${f.trackExpiry ? " *" : ""}`} hint={f.trackExpiry ? "Track expiry ON — required" : "Optional"}>
                  <input value={f.batchNo} onChange={(e) => set("batchNo", e.target.value)} className={inputCls} />
                </Field>
                <Field label={`Expiry date${f.trackExpiry ? " *" : ""}`} hint={f.trackExpiry ? "Track expiry ON — required" : "Optional"}>
                  <input type="date" value={f.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} className={inputCls} />
                </Field>
              </div>
            )}
            {!f.openingOn && <p className="text-[11px] text-os-muted">Opening stock stays 0 - add stock later via purchase or adjustment.</p>}
          </div>
        )}

        {mode === "create" && variantsOn && f.trackExpiry && (
          <div className="grid gap-3 border-t border-os-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Opening batch no. *" hint="Applied to variant opening stock (when stock > 0)">
              <input value={f.batchNo} onChange={(e) => set("batchNo", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Opening expiry date *" hint="Applied to variant opening stock (when stock > 0)">
              <input type="date" value={f.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} className={inputCls} />
            </Field>
          </div>
        )}

        {mode === "edit" && f.trackExpiry && (
          <div className="grid gap-3 border-t border-os-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Batch no. (for new variant opening stock)">
              <input value={f.batchNo} onChange={(e) => set("batchNo", e.target.value)} className={inputCls} />
            </Field>
            <Field label="Expiry date (for new variant opening stock)">
              <input type="date" value={f.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} className={inputCls} />
            </Field>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Variants"
        desc="Turn on when the product has flavour / size options. POS then lets you pick a variant via flavour + size chips."
        action={
          <Toggle
            label={variantsOn ? "Variants ON" : "Variants OFF"}
            checked={variantsOn}
            onChange={toggleVariants}
          />
        }
      >
        {!variantsOn ? (
          <p className="px-4 py-5 text-[12px] text-os-muted">
            No variants - it will be sold as a simple product.
            {mode === "edit" && (product?.variants.length ?? 0) > 0 && (
              <span className="mt-1 block font-semibold text-os-warning">Warning: turning this off and saving will remove existing variants.</span>
            )}
          </p>
        ) : (
          <div className="space-y-3 p-4">
            <div className="rounded-xl border border-dashed border-os-line bg-os-surface-inset/40 p-3">
              <p className="mb-2 text-[11.5px] font-semibold text-os-secondary">Bulk add variants</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]">
                <Field label="Flavours (comma separated)">
                  <input value={bulkFlavours} onChange={(e) => setBulkFlavours(e.target.value)} placeholder="Chocolate, Vanilla" className={inputCls} />
                </Field>
                <Field label="Sizes (comma separated)">
                  <input value={bulkSizes} onChange={(e) => setBulkSizes(e.target.value)} placeholder="500 g, 1 kg" className={inputCls} />
                </Field>
                <div className="flex items-end">
                  <Btn variant="secondary" size="md" onClick={bulkAddVariants}>
                    <Plus className="h-3.5 w-3.5" /> Add combos
                  </Btn>
                </div>
              </div>
            </div>
            {variants.map((v) => (
              <div key={v._key} className="rounded-xl border border-os-line p-3">
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Flavour / option">
                    <input value={v.flavour} onChange={(e) => updVariant(v._key, { flavour: e.target.value })} placeholder="e.g. Chocolate" className={inputCls} />
                  </Field>
                  <Field label="Size / pack">
                    <input value={v.size} onChange={(e) => updVariant(v._key, { size: e.target.value })} placeholder="e.g. 1 kg" className={inputCls} />
                  </Field>
                  <Field label="Display name" hint="Leave empty to build from Flavour + Size">
                    <input value={v.name} onChange={(e) => updVariant(v._key, { name: e.target.value })} placeholder={[v.flavour, v.size].filter(Boolean).join(" ") || "Chocolate 1 kg"} className={inputCls} />
                  </Field>
                  <Field label="SKU">
                    <input value={v.sku} onChange={(e) => updVariant(v._key, { sku: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Barcode">
                    <input value={v.barcode} onChange={(e) => updVariant(v._key, { barcode: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="MRP (₹)">
                    <input value={v.mrp} onChange={(e) => updVariant(v._key, { mrp: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Selling price (₹) *">
                    <input value={v.price} onChange={(e) => updVariant(v._key, { price: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  {canCost && (
                    <Field label="Cost (₹)">
                      <input value={v.costPrice} onChange={(e) => updVariant(v._key, { costPrice: e.target.value })} inputMode="decimal" className={inputCls} />
                    </Field>
                  )}
                  <Field
                    label={mode === "create" ? "Opening stock" : "Opening stock (new variant)"}
                    hint={mode === "edit" && v.id ? "Existing variant stock is changed from Inventory" : undefined}
                  >
                    <input
                      value={v.stock}
                      onChange={(e) => updVariant(v._key, { stock: e.target.value })}
                      inputMode="decimal"
                      disabled={mode === "edit" && !!v.id}
                      className={`${inputCls} disabled:opacity-50`}
                    />
                  </Field>
                  <Field label="Reorder level">
                    <input value={v.reorderLevel} onChange={(e) => updVariant(v._key, { reorderLevel: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                </div>
                <div className="mt-2 flex justify-end">
                  <Btn variant="danger" size="sm" onClick={() => setVariants((p) => p.filter((x) => x._key !== v._key))}>
                    <Trash2 className="h-3.5 w-3.5" /> Remove variant
                  </Btn>
                </div>
              </div>
            ))}
            <Btn variant="secondary" onClick={addVariant}>
              <Plus className="h-3.5 w-3.5" /> Add variant
            </Btn>
          </div>
        )}
      </SectionCard>

      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" size="md" disabled={r.busy} onClick={() => { addAnotherRef.current = false; void submit(); }}>
          {submitLabel}
        </Btn>
        {mode === "create" && (
          <Btn variant="secondary" size="md" disabled={r.busy} onClick={() => { addAnotherRef.current = true; void submit(); }}>
            Save & add another
          </Btn>
        )}
        <Btn variant="secondary" size="md" onClick={() => router.push("/owner/store/products")}>
          Cancel
        </Btn>
        {mode === "edit" && product && (
          <ProductDeleteButton
            id={product.id}
            name={product.name}
            label
            variant="danger"
            redirectTo="/owner/store/products"
            className="ml-auto"
          />
        )}
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--os-accent)]" />
      <span>{label}</span>
    </label>
  );
}
