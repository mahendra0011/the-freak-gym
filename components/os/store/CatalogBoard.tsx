"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  createBrandAction,
  createCategoryAction,
  deleteBrandAction,
  deleteCategoryAction,
  updateBrandAction,
  updateCategoryAction,
} from "@/app/actions/store";
import type { BrandRow, CategoryRow } from "@/lib/os/store/catalog";
import { Banner, Btn, SectionCard, inputCls, num, selectCls, useRunner } from "./kit";

export default function CatalogBoard({ categories, brands }: { categories: CategoryRow[]; brands: BrandRow[] }) {
  const r = useRunner();

  // category form
  const [catName, setCatName] = useState("");
  const [catParent, setCatParent] = useState("");
  const [catOrder, setCatOrder] = useState("0");
  // brand form
  const [brandName, setBrandName] = useState("");
  const [brandLogo, setBrandLogo] = useState("");

  // inline edit
  const [editCat, setEditCat] = useState<string | null>(null);
  const [ecName, setEcName] = useState("");
  const [ecParent, setEcParent] = useState("");
  const [ecOrder, setEcOrder] = useState("0");
  const [editBrand, setEditBrand] = useState<string | null>(null);
  const [ebName, setEbName] = useState("");
  const [ebLogo, setEbLogo] = useState("");

  async function addCategory() {
    if (!catName.trim()) return r.setError("Category name required");
    await r.run(
      () => createCategoryAction({ name: catName.trim(), parentId: catParent || null, sortOrder: num(catOrder, 0) }),
      { success: "Category add ho gayi", refresh: false, onOk: () => { setCatName(""); setCatParent(""); setCatOrder("0"); r.setNote("Category add ho gayi — list refresh ke liye page reload ho raha hai"); } }
    );
    window.location.reload();
  }

  async function addBrand() {
    if (!brandName.trim()) return r.setError("Brand name required");
    await r.run(() => createBrandAction({ name: brandName.trim(), logoUrl: brandLogo.trim() || null }), { success: "Brand add ho gaya", refresh: false });
    window.location.reload();
  }

  async function saveCat(id: string) {
    await r.run(() => updateCategoryAction(id, { name: ecName.trim(), parentId: ecParent || null, sortOrder: num(ecOrder, 0) }), { success: "Category update ho gayi", refresh: false });
    window.location.reload();
  }

  async function saveBrand(id: string) {
    await r.run(() => updateBrandAction(id, { name: ebName.trim(), logoUrl: ebLogo.trim() || null }), { success: "Brand update ho gaya", refresh: false });
    window.location.reload();
  }

  async function toggleCat(c: CategoryRow) {
    await r.run(() => updateCategoryAction(c.id, { isActive: !c.isActive }), { refresh: false });
    window.location.reload();
  }

  /** Swap sortOrder with the previous/next category in the displayed list. */
  async function moveCat(c: CategoryRow, dir: -1 | 1) {
    const idx = categories.findIndex((x) => x.id === c.id);
    const other = categories[idx + dir];
    if (!other) return;
    await r.run(
      async () => {
        const a = await updateCategoryAction(c.id, { sortOrder: other.sortOrder });
        if (!a.ok) return a;
        return updateCategoryAction(other.id, { sortOrder: c.sortOrder });
      },
      { refresh: false }
    );
    window.location.reload();
  }

  async function toggleBrand(b: BrandRow) {
    await r.run(() => updateBrandAction(b.id, { isActive: !b.isActive }), { refresh: false });
    window.location.reload();
  }

  async function removeCat(c: CategoryRow) {
    if (!confirm(`Category "${c.name}" delete karni hai?`)) return;
    await r.run(() => deleteCategoryAction(c.id), { refresh: false });
    window.location.reload();
  }

  async function removeBrand(b: BrandRow) {
    if (!confirm(`Brand "${b.name}" delete karna hai?`)) return;
    await r.run(() => deleteBrandAction(b.id), { refresh: false });
    window.location.reload();
  }

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Categories" desc="Sub-categories ke liye parent select karo.">
          <div className="flex flex-wrap items-end gap-2 border-b border-os-line p-3">
            <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New category name" className={`${inputCls} min-w-[160px] flex-1`} />
            <select value={catParent} onChange={(e) => setCatParent(e.target.value)} className={`${selectCls} w-40`}>
              <option value="">No parent</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input value={catOrder} onChange={(e) => setCatOrder(e.target.value)} inputMode="numeric" title="Sort order" className="os-input w-16" />
            <Btn variant="primary" disabled={r.busy} onClick={() => void addCategory()}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Btn>
          </div>
          {categories.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi category nahi — pehli category add karo (e.g. Supplements, Accessories).</p>
          ) : (
            <ul className="divide-y divide-os-line/70">
              {categories.map((c) => (
                <li key={c.id} className="px-3 py-2.5">
                  {editCat === c.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input value={ecName} onChange={(e) => setEcName(e.target.value)} className={`${inputCls} w-40 flex-1`} />
                      <select value={ecParent} onChange={(e) => setEcParent(e.target.value)} className={`${selectCls} w-32`}>
                        <option value="">No parent</option>
                        {categories.filter((x) => x.id !== c.id).map((x) => (
                          <option key={x.id} value={x.id}>{x.name}</option>
                        ))}
                      </select>
                      <input value={ecOrder} onChange={(e) => setEcOrder(e.target.value)} className="os-input w-14" />
                      <Btn variant="primary" disabled={r.busy} onClick={() => void saveCat(c.id)}>Save</Btn>
                      <Btn variant="ghost" onClick={() => setEditCat(null)}><X className="h-3.5 w-3.5" /></Btn>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-os-text">
                          {c.parentName ? <span className="text-os-muted">{c.parentName} › </span> : null}
                          {c.name}
                          {!c.isActive && <span className="ml-1.5 text-[10px] font-semibold text-os-danger uppercase">inactive</span>}
                        </p>
                        <p className="text-[10.5px] text-os-muted">{c.productCount} products · order {c.sortOrder}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Btn variant="ghost" title="Move up" onClick={() => void moveCat(c, -1)}>
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Btn>
                        <Btn variant="ghost" title="Move down" onClick={() => void moveCat(c, 1)}>
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Btn>
                        <Btn variant="ghost" title="Edit" onClick={() => { setEditCat(c.id); setEcName(c.name); setEcParent(c.parentId ?? ""); setEcOrder(String(c.sortOrder)); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Btn>
                        <Btn variant="ghost" title={c.isActive ? "Deactivate" : "Activate"} onClick={() => void toggleCat(c)}>
                          {c.isActive ? "Off" : "On"}
                        </Btn>
                        <Btn variant="ghost" title="Delete" onClick={() => void removeCat(c)}>
                          <Trash2 className="h-3.5 w-3.5 text-os-danger" />
                        </Btn>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Brands">
          <div className="flex flex-wrap items-end gap-2 border-b border-os-line p-3">
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="New brand name" className={`${inputCls} min-w-[160px] flex-1`} />
            <input value={brandLogo} onChange={(e) => setBrandLogo(e.target.value)} placeholder="Logo URL (optional)" className="os-input w-44" />
            <Btn variant="primary" disabled={r.busy} onClick={() => void addBrand()}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Btn>
          </div>
          {brands.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi brand nahi — e.g. Optimum Nutrition, MuscleBlaze add karo.</p>
          ) : (
            <ul className="divide-y divide-os-line/70">
              {brands.map((b) => (
                <li key={b.id} className="px-3 py-2.5">
                  {editBrand === b.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input value={ebName} onChange={(e) => setEbName(e.target.value)} className={`${inputCls} w-40 flex-1`} />
                      <input value={ebLogo} onChange={(e) => setEbLogo(e.target.value)} placeholder="Logo URL" className="os-input w-44" />
                      <Btn variant="primary" disabled={r.busy} onClick={() => void saveBrand(b.id)}>Save</Btn>
                      <Btn variant="ghost" onClick={() => setEditBrand(null)}><X className="h-3.5 w-3.5" /></Btn>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-os-text">
                          {b.name}
                          {!b.isActive && <span className="ml-1.5 text-[10px] font-semibold text-os-danger uppercase">inactive</span>}
                        </p>
                        <p className="text-[10.5px] text-os-muted">{b.productCount} products</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Btn variant="ghost" title="Edit" onClick={() => { setEditBrand(b.id); setEbName(b.name); setEbLogo(b.logoUrl ?? ""); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Btn>
                        <Btn variant="ghost" title={b.isActive ? "Deactivate" : "Activate"} onClick={() => void toggleBrand(b)}>
                          {b.isActive ? "Off" : "On"}
                        </Btn>
                        <Btn variant="ghost" title="Delete" onClick={() => void removeBrand(b)}>
                          <Trash2 className="h-3.5 w-3.5 text-os-danger" />
                        </Btn>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
