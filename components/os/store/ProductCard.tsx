"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Package, Pencil, QrCode, RefreshCw, BellRing } from "lucide-react";
import ProductDeleteButton from "./ProductDeleteButton";
import MemberVisibilityToggle from "./MemberVisibilityToggle";
import { formatINR } from "@/lib/os/format";
import {
  GOAL_LABELS,
  daysToExpiry,
  discountInfo,
  expiryState,
  perServingCost,
  pickVariant,
  stockState,
  uniqueChips,
} from "@/lib/os/store/card";

export type CardVariant = {
  id: string;
  name: string;
  flavour: string | null;
  size: string | null;
  price: number;
  mrp: number;
  stock: number;
  barcode?: string | null;
};

export type ProductCardData = {
  id: string;
  name: string;
  brandName?: string | null;
  categoryName?: string | null;
  imageUrl?: string | null;
  imageUrls?: string[];
  keyInfo?: string | null;
  price: number;
  mrp: number;
  memberPrice?: number | null;
  stock: number;
  reorderLevel?: number | null;
  unit?: string | null;
  foodType?: string | null;
  goalTags?: string[];
  servingsPerContainer?: number | null;
  isBestSeller?: boolean;
  isAuthentic?: boolean;
  isCombo?: boolean;
  verifyUrl?: string | null;
  expiryDate?: string | null;
  batchNo?: string | null;
  /** Avg / purchase cost — only pass when staff has `store.cost.view`. */
  cost?: number | null;
  variants?: CardVariant[];
  isNew?: boolean;
  status?: "active" | "inactive";
  showInMemberApp?: boolean;
};

function todayIst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function formatExpiry(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function stockDotClass(state: "out" | "low" | "in"): string {
  return state === "out" ? "bg-os-danger" : state === "low" ? "bg-os-warning" : "bg-os-success";
}

function stockTextClass(state: "out" | "low" | "in"): string {
  return state === "out" ? "text-os-danger" : state === "low" ? "text-os-warning" : "text-os-success";
}

function FoodDot({ foodType }: { foodType?: string | null }) {
  if (!foodType || foodType === "na") return null;
  const color = foodType === "veg" ? "bg-[#00b84a]" : foodType === "egg" ? "bg-amber-400" : "bg-[#e53935]";
  return (
    <span
      title={foodType === "veg" ? "Veg" : foodType === "egg" ? "Contains egg" : "Non-veg"}
      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-current text-neutral-400"
    >
      <span className={`h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}

export default function ProductCard({
  product,
  mode = "full",
  canEdit = false,
  canCost = false,
  memberActive = false,
  onPick,
  onNotify,
}: {
  product: ProductCardData;
  mode?: "full" | "pos";
  canEdit?: boolean;
  canCost?: boolean;
  memberActive?: boolean;
  onPick?: (product: ProductCardData, variant: CardVariant | null) => void;
  onNotify?: (product: ProductCardData) => void;
}) {
  const variants = useMemo(() => product.variants ?? [], [product.variants]);
  const { flavours, sizes } = useMemo(() => uniqueChips(variants), [variants]);
  const first = variants[0] ?? null;
  const [flavour, setFlavour] = useState<string | null>(first?.flavour ?? null);
  const [size, setSize] = useState<string | null>(first?.size ?? null);
  const gallery = useMemo(() => {
    const urls = (product.imageUrls ?? []).filter((u): u is string => Boolean(u && u.trim()));
    if (urls.length > 0) return urls.slice(0, 4);
    return product.imageUrl ? [product.imageUrl] : [];
  }, [product.imageUrls, product.imageUrl]);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const safeImgIdx = activeImgIdx < gallery.length ? activeImgIdx : 0;
  const shownImg = gallery[safeImgIdx] ?? product.imageUrl ?? null;

  const variant = variants.length ? pickVariant(variants, flavour, size) : null;
  const effPrice = variant ? variant.price : product.price;
  const effMrp = variant ? variant.mrp || product.mrp : product.mrp;
  const effStock = variant ? variant.stock : product.stock;
  const reorder = product.reorderLevel ?? 0;
  const st = stockState(effStock, reorder);
  const disc = discountInfo(effPrice, effMrp);

  // Member price is a product-level override (simple products); variants keep their own price.
  const memberPrice = product.memberPrice != null && product.memberPrice > 0 ? product.memberPrice : null;
  const memberApplies = memberPrice != null && !variant;
  const priceShown = memberActive && memberApplies ? memberPrice : effPrice;

  const today = todayIst();
  const expState = expiryState(product.expiryDate, today);
  const expDays = daysToExpiry(product.expiryDate, today);
  const isNew = product.isNew ?? false;

  const margin =
    canCost && product.cost != null && product.cost > 0 && effPrice > 0
      ? Math.round(((effPrice - product.cost) / effPrice) * 100)
      : null;
  const perServing = perServingCost(priceShown, product.servingsPerContainer);

  function chooseFlavour(fl: string) {
    const match = variants.find((v) => v.flavour === fl && (size ? v.size === size : true)) ?? variants.find((v) => v.flavour === fl);
    setFlavour(fl);
    if (match?.size) setSize(match.size);
  }
  function chooseSize(sz: string) {
    const match = variants.find((v) => v.size === sz && (flavour ? v.flavour === flavour : true)) ?? variants.find((v) => v.size === sz);
    setSize(sz);
    if (match?.flavour) setFlavour(match.flavour);
  }

  /* ------------------------------- badges ------------------------------- */
  const leftBadges: { text: string; cls: string }[] = [];
  if (st === "out") leftBadges.push({ text: expState === "expired" ? "Expired" : "Out of stock", cls: "bg-[#e53935] text-white" });
  else if (expState === "expired") leftBadges.push({ text: "Expired", cls: "bg-[#e53935] text-white" });
  else if (disc.pct > 0) leftBadges.push({ text: `${disc.pct}% OFF`, cls: "bg-[#00c853] text-[#04120a]" });
  else if (st === "low") leftBadges.push({ text: "Low stock", cls: "bg-amber-400 text-[#1a1200]" });
  else if (isNew) leftBadges.push({ text: "New", cls: "bg-sky-500 text-white" });

  const rightBadge = product.isCombo
    ? { text: "Combo", cls: "bg-violet-500 text-white" }
    : product.isBestSeller
      ? { text: "Best seller", cls: "bg-orange-500 text-white" }
      : product.isAuthentic
        ? { text: "Authentic", cls: "bg-teal-600 text-white" }
        : null;

  const posOut = st === "out";

  function handlePosClick() {
    if (posOut) {
      onNotify?.(product);
      return;
    }
    onPick?.(product, variant);
  }

  /* ------------------------------- POS card ------------------------------- */
  if (mode === "pos") {
    return (
      <button
        type="button"
        onClick={handlePosClick}
        title={posOut ? "Out of stock — Notify me" : `Add ${product.name}`}
        className={`group relative flex flex-col overflow-hidden rounded-2xl border border-os-line bg-os-surface text-left transition hover:border-os-accent/50 hover:bg-os-raised ${
          posOut ? "opacity-80" : ""
        }`}
      >
        <div className="relative h-24 w-full overflow-hidden bg-white">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-contain p-1" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-os-raised">
              <Package className="h-7 w-7 text-os-muted" />
            </div>
          )}
          <div className="absolute top-1.5 left-1.5 flex max-w-[75%] flex-wrap gap-1">
            {leftBadges.slice(0, 1).map((b) => (
              <span key={b.text} className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase shadow ${b.cls}`}>
                {b.text}
              </span>
            ))}
          </div>
          {rightBadge && (
            <span className={`absolute top-1.5 right-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase shadow ${rightBadge.cls}`}>
              {rightBadge.text}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-2.5">
          <div className="flex items-center gap-1">
            <FoodDot foodType={product.foodType} />
            <p className="truncate text-[9.5px] font-semibold tracking-wide text-os-muted uppercase">{product.brandName ?? product.categoryName ?? "Store"}</p>
          </div>
          <p className="line-clamp-2 text-[12px] leading-snug font-semibold text-os-text">{product.name}</p>
          <div className="mt-auto flex items-end justify-between gap-1.5 pt-1">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold tabular-nums text-os-text">{formatINR(priceShown)}</p>
              {disc.pct > 0 && <p className="text-[10px] text-os-muted line-through tabular-nums">{formatINR(effMrp)}</p>}
            </div>
            {posOut ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-os-danger-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-os-danger">
                <BellRing className="h-2.5 w-2.5" /> Notify
              </span>
            ) : (
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-os-raised px-1.5 py-0.5 text-[9.5px] font-semibold ${stockTextClass(st)}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${stockDotClass(st)}`} />
                {variants.length > 0 ? `${variants.length} opt` : `${effStock} ${product.unit ?? ""}`.trim()}
              </span>
            )}
          </div>
          {memberApplies && memberPrice != null && memberPrice < effPrice && (
            <p className="text-[9.5px] font-semibold text-os-success">Member price {formatINR(memberPrice)}</p>
          )}
        </div>
      </button>
    );
  }

  /* ------------------------------ full card ------------------------------ */
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-os-line bg-os-surface transition hover:border-os-accent/40">
      {/* image area */}
      <div className="relative h-40 w-full overflow-hidden bg-white">
        {shownImg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shownImg}
            alt={product.name}
            loading="lazy"
            className={`h-full w-full object-contain p-2 ${gallery.length > 1 ? "pb-9" : ""}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-os-raised">
            <Package className="h-10 w-10 text-os-muted" />
          </div>
        )}
        {gallery.length > 1 ? (
          <div className="absolute bottom-1.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-black/10 bg-white/95 px-1.5 py-1 shadow-sm backdrop-blur">
            {gallery.map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setActiveImgIdx(idx)}
                aria-label={`View image ${idx + 1}`}
                className={`h-6 w-6 overflow-hidden rounded border transition ${
                  idx === safeImgIdx
                    ? "border-os-accent ring-1 ring-os-accent"
                    : "border-black/15 opacity-75 hover:opacity-100"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full bg-white object-contain p-0.5" />
              </button>
            ))}
          </div>
        ) : null}
        <div className="absolute top-2 left-2 flex max-w-[70%] flex-wrap gap-1">
          {leftBadges.map((b) => (
            <span key={b.text} className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase shadow ${b.cls}`}>
              {b.text}
            </span>
          ))}
          {expState === "near" && (
            <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#1a1200] uppercase shadow">
              Near expiry
            </span>
          )}
          {product.status === "inactive" && (
            <span className="rounded-full bg-neutral-700 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase shadow">Inactive</span>
          )}
        </div>
        {rightBadge && (
          <span className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase shadow ${rightBadge.cls}`}>
            {rightBadge.text}
          </span>
        )}
      </div>

      {/* body */}
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold tracking-[0.12em] text-os-muted uppercase">
              {product.brandName ?? product.categoryName ?? "Store"}
            </p>
            <div className="mt-0.5 flex items-start gap-1.5">
              <FoodDot foodType={product.foodType} />
              <p className="line-clamp-2 text-[13.5px] leading-snug font-semibold text-os-text">{product.name}</p>
            </div>
            {product.keyInfo && <p className="mt-0.5 line-clamp-1 text-[11px] text-os-secondary">{product.keyInfo}</p>}
          </div>
          {canEdit && (
            <div className="flex shrink-0 items-center gap-1">
              <MemberVisibilityToggle
                id={product.id}
                name={product.name}
                showInMemberApp={product.showInMemberApp ?? false}
                active={product.status !== "inactive"}
              />
              <Link
                href={`/owner/store/products/${product.id}/edit`}
                title="Edit product"
                aria-label={`Edit ${product.name}`}
                className="shrink-0 rounded-lg border border-os-line p-1.5 text-os-secondary transition hover:border-os-accent/50 hover:text-os-accent"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Link>
              <ProductDeleteButton id={product.id} name={product.name} className="border border-os-line p-1.5" />
            </div>
          )}
        </div>

        {/* flavour + size chips */}
        {variants.length > 0 && (
          <div className="space-y-1.5">
            {flavours.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-[9.5px] font-semibold tracking-wide text-os-muted uppercase">Flavour</span>
                {flavours.map((fl) => {
                  const active = flavour === fl;
                  return (
                    <button
                      key={fl}
                      type="button"
                      onClick={() => chooseFlavour(fl)}
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                        active
                          ? "border-blue-400 bg-blue-500/15 text-blue-300"
                          : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
                      }`}
                    >
                      {fl}
                    </button>
                  );
                })}
              </div>
            )}
            {sizes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-[9.5px] font-semibold tracking-wide text-os-muted uppercase">Size</span>
                {sizes.map((sz) => {
                  const active = size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => chooseSize(sz)}
                      className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                        active
                          ? "border-blue-400 bg-blue-500/15 text-blue-300"
                          : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            )}
            {!variant && <p className="text-[10.5px] font-semibold text-os-danger">Ye combination is not available</p>}
          </div>
        )}

        {/* price */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[18px] leading-none font-bold tabular-nums text-os-text">{formatINR(priceShown)}</span>
          {disc.pct > 0 && (
            <>
              <span className="text-[12px] tabular-nums text-os-muted line-through">{formatINR(effMrp)}</span>
              <span className="text-[11px] font-semibold text-os-success">Save {formatINR(disc.save)}</span>
            </>
          )}
        </div>
        {memberApplies && memberPrice != null && (
          <p className={`text-[11px] font-semibold ${memberActive ? "text-os-success" : "text-os-secondary"}`}>
            Member price {formatINR(memberPrice)}
            {memberPrice < effPrice ? <span className="ml-1 font-normal text-os-muted">(members only)</span> : null}
          </p>
        )}

        {/* stock + expiry */}
        <div className="space-y-1 text-[11px]">
          <p className={`flex items-center gap-1.5 font-semibold ${stockTextClass(st)}`}>
            <span className={`h-2 w-2 rounded-full ${stockDotClass(st)}`} />
            {st === "out" ? "Out of stock" : st === "low" ? `Low stock — ${effStock} ${product.unit ?? ""}`.trim() : `In stock — ${effStock} ${product.unit ?? ""}`.trim()}
            {variant && <span className="font-normal text-os-muted">· {variant.name}</span>}
          </p>
          {product.expiryDate && (
            <p className={`flex flex-wrap items-center gap-1.5 ${expState === "expired" ? "text-os-danger" : expState === "near" ? "text-os-warning" : "text-os-muted"}`}>
              <span>
                Expiry {formatExpiry(product.expiryDate)}
                {expDays != null && expDays >= 0 && expState !== "ok" ? ` (${expDays}d)` : ""}
              </span>
              {expState === "near" && <span className="font-semibold">· Near expiry - consider a discount</span>}
            </p>
          )}
          {product.servingsPerContainer != null && product.servingsPerContainer > 0 && (
            <p className="text-os-muted">
              {product.servingsPerContainer} servings
              {perServing != null ? ` · ${formatINR(perServing)}/serving` : ""}
            </p>
          )}
        </div>

        {/* goal tags */}
        {product.goalTags && product.goalTags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {product.goalTags.map((g) => (
              <span key={g} className="rounded-full border border-os-line bg-os-raised px-1.5 py-0.5 text-[9.5px] font-semibold text-os-secondary">
                {GOAL_LABELS[g] ?? g}
              </span>
            ))}
          </div>
        )}

        {/* authenticity */}
        {(product.isAuthentic || product.batchNo || product.verifyUrl) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-os-line bg-os-raised/50 px-2 py-1.5 text-[10.5px] text-os-secondary">
            <span className="inline-flex items-center gap-1 font-semibold text-os-text">
              <QrCode className="h-3.5 w-3.5" />
              {product.batchNo ? `Batch ${product.batchNo}` : "Authenticity"}
            </span>
            {product.verifyUrl ? (
              <a href={product.verifyUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-os-accent hover:underline">
                Scan to verify
              </a>
            ) : (
              <span className="text-os-muted">Verify at counter</span>
            )}
          </div>
        )}

        {/* cost & margin (owner / manager only) */}
        {canCost && product.cost != null && product.cost > 0 && (
          <p className="text-[10.5px] text-os-muted">
            Cost {formatINR(product.cost)}
            {margin != null ? ` · Margin ${margin}%` : ""}
          </p>
        )}

        {/* actions */}
        <div className="mt-auto flex items-center gap-2 pt-1">
          {st === "out" ? (
            <Link href={`/owner/store/purchases/new?productId=${product.id}`} className="os-btn os-btn-secondary os-btn-sm flex-1 justify-center">
              <RefreshCw className="h-3.5 w-3.5" /> Reorder
            </Link>
          ) : (
            <Link
              href={`/owner/store/pos?productId=${encodeURIComponent(product.id)}`}
              className="os-btn os-btn-primary os-btn-sm flex-1 justify-center"
            >
              Add to bill
            </Link>
          )}
          {canEdit && (
            <Link
              href={`/owner/store/products/${product.id}/edit`}
              className="os-btn os-btn-secondary os-btn-sm"
              aria-label={`Edit ${product.name}`}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
