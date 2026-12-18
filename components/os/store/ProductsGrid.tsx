"use client";

import { useMemo, useState } from "react";
import { LayoutGrid, List } from "lucide-react";
import type { ProductListRow } from "@/lib/os/store/products";
import { GOAL_TAGS } from "@/lib/os/store/card";
import ProductCard, { type ProductCardData } from "./ProductCard";
import ProductsTable from "./ProductsTable";

type FoodFilter = "all" | "veg" | "nonveg";

export default function ProductsGrid({
  items,
  canCost,
  canEdit,
  categories = [],
  brands = [],
}: {
  items: ProductListRow[];
  canCost: boolean;
  canEdit: boolean;
  categories?: { id: string; name: string }[];
  brands?: { id: string; name: string }[];
}) {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [goal, setGoal] = useState<string>("all");
  const [food, setFood] = useState<FoodFilter>("all");
  const now = Date.now();

  const filtered = useMemo(() => {
    return items.filter((p) => {
      if (goal !== "all" && !p.goalTags.includes(goal)) return false;
      if (food === "veg" && p.foodType !== "veg") return false;
      if (food === "nonveg" && p.foodType !== "nonveg" && p.foodType !== "egg") return false;
      return true;
    });
  }, [items, goal, food]);

  const cards: ProductCardData[] = useMemo(
    () =>
      filtered.map((p) => ({
        id: p.id,
        name: p.name,
        brandName: p.brandName,
        categoryName: p.categoryName,
        imageUrl: p.imageUrl,
        imageUrls: p.imageUrls,
        keyInfo: p.keyInfo,
        price: p.sellingPrice || p.mrp,
        mrp: p.mrp,
        memberPrice: p.memberPrice,
        stock: p.stock,
        reorderLevel: p.reorderLevel,
        unit: p.unit,
        foodType: p.foodType,
        goalTags: p.goalTags,
        servingsPerContainer: p.servingsPerContainer,
        isBestSeller: p.isBestSeller,
        isAuthentic: p.isAuthentic,
        isCombo: p.isCombo,
        verifyUrl: p.verifyUrl,
        expiryDate: p.earliestExpiry,
        batchNo: p.earliestBatchNo,
        cost: canCost ? p.avgCost || p.costPrice : null,
        variants: p.cardVariants,
        isNew: now - new Date(p.createdAt).getTime() < 30 * 86_400_000,
        status: p.status,
        showInMemberApp: p.showInMemberApp,
      })),
    [filtered, canCost, now]
  );

  return (
    <div>
      {/* view + filter toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-os-line px-4 py-3">
        <div className="inline-flex overflow-hidden rounded-lg border border-os-line">
          <button
            type="button"
            onClick={() => setView("grid")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
              view === "grid" ? "bg-os-accent-soft text-os-accent" : "text-os-secondary hover:bg-os-raised"
            }`}
            aria-pressed={view === "grid"}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Grid
          </button>
          <button
            type="button"
            onClick={() => setView("list")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-semibold transition ${
              view === "list" ? "bg-os-accent-soft text-os-accent" : "text-os-secondary hover:bg-os-raised"
            }`}
            aria-pressed={view === "list"}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[10px] font-semibold tracking-wide text-os-muted uppercase">Goal</span>
          <button
            type="button"
            onClick={() => setGoal("all")}
            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
              goal === "all" ? "border-blue-400 bg-blue-500/15 text-blue-300" : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
            }`}
          >
            All
          </button>
          {GOAL_TAGS.map((g) => (
            <button
              key={g.value}
              type="button"
              onClick={() => setGoal(g.value)}
              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                goal === g.value ? "border-blue-400 bg-blue-500/15 text-blue-300" : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[10px] font-semibold tracking-wide text-os-muted uppercase">Food</span>
          {(
            [
              ["all", "All"],
              ["veg", "Veg"],
              ["nonveg", "Non-veg"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFood(val)}
              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition ${
                food === val ? "border-blue-400 bg-blue-500/15 text-blue-300" : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(goal !== "all" || food !== "all") && (
          <button
            type="button"
            onClick={() => {
              setGoal("all");
              setFood("all");
            }}
            className="text-[11px] font-semibold text-os-accent hover:underline"
          >
            Clear filters ({filtered.length}/{items.length})
          </button>
        )}
      </div>

      {view === "list" ? (
        <ProductsTable items={items} canCost={canCost} canEdit={canEdit} categories={categories} brands={brands} />
      ) : cards.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12px] text-os-muted">
          {items.length === 0 ? "No products found - add a new product or reset the filters." : "No products match this goal/food filter."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4">
          {cards.map((c) => (
            <ProductCard key={c.id} product={c} mode="full" canEdit={canEdit} canCost={canCost} />
          ))}
        </div>
      )}
    </div>
  );
}
