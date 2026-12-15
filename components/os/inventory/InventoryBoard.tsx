"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertTriangle, Dumbbell, Lock, Minus, Plus, ShoppingCart } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateIST, formatINR } from "@/lib/os/format";
import {
  adjustStockAction,
  createEquipmentAction,
  createLockerAction,
  createProductAction,
  setEquipmentStatusAction,
} from "@/app/actions/inventory";
import type { EquipmentRow, LockerRow, ProductRow } from "@/lib/os/inventory";
import { cn } from "@/lib/utils";

const EQUIP_STATUS: Record<string, { label: string; style: string }> = {
  ok: { label: "OK", style: "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]" },
  repair: { label: "Repair", style: "border-amber-400/25 bg-amber-400/10 text-amber-300" },
  out_of_order: { label: "Out of order", style: "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]" },
};

function equipmentThumb(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("stair") || n.includes("treadmill") || n.includes("cycle") || n.includes("cardio")) {
    return "/images/gym-stair-climber.webp";
  }
  if (n.includes("dumbbell") || n.includes("rack") || n.includes("bench")) {
    return "/images/gym-dumbbell-rack.webp";
  }
  if (n.includes("press") || n.includes("smith") || n.includes("squat") || n.includes("leg")) {
    return "/images/gym-leg-press.webp";
  }
  return "/images/gym-blue-led.webp";
}

import {
  assignLockerAction,
  createSupplierAction,
  recordPurchaseAction,
  releaseLockerAction,
  sellProductAction,
} from "@/app/actions/ops";
import type { MemberOption } from "@/lib/os/attendance";

export default function InventoryBoard({
  equipment,
  lockers,
  products,
  memberOptions = [],
  suppliers = [],
  demo = false,
  initialTab = "equipment",
}: {
  equipment: EquipmentRow[];
  lockers: LockerRow[];
  products: ProductRow[];
  memberOptions?: MemberOption[];
  suppliers?: { id: string; name: string; phone: string | null }[];
  demo?: boolean;
  initialTab?: "equipment" | "lockers" | "pos";
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [openKind, setOpenKind] = useState<"equipment" | "locker" | "product" | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [lockerMember, setLockerMember] = useState<Record<string, string>>({});
  const [sellFor, setSellFor] = useState<ProductRow | null>(null);
  const [sellQty, setSellQty] = useState("1");
  const [sellMode, setSellMode] = useState<"cash" | "upi" | "card">("cash");
  const [sellMember, setSellMember] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseProduct, setPurchaseProduct] = useState("");
  const [purchaseQty, setPurchaseQty] = useState("10");
  const [purchaseCost, setPurchaseCost] = useState("0");

  type EquipmentValues = {
    name: string;
    brand?: string;
    warrantyEnd?: string;
    serviceDue?: string;
    cost?: number;
  };
  type LockerValues = { number: string; rent: number };
  type ProductValues = {
    name: string;
    sku?: string;
    mrp: number;
    cost: number;
    stock: number;
    lowStockAt?: number;
  };

  const equipForm = useForm<EquipmentValues>({
    resolver: zodResolver(
      z.object({
        name: z.string().min(2, "Enter a name"),
        brand: z.string().optional(),
        warrantyEnd: z.string().optional(),
        serviceDue: z.string().optional(),
        cost: z.coerce.number().min(0).optional(),
      })
    ) as unknown as Resolver<EquipmentValues>,
    defaultValues: { name: "", brand: "", warrantyEnd: "", serviceDue: "", cost: 0 },
  });

  const lockerForm = useForm<LockerValues>({
    resolver: zodResolver(
      z.object({ number: z.string().min(1, "Enter a number"), rent: z.coerce.number().min(0) })
    ) as unknown as Resolver<LockerValues>,
    defaultValues: { number: "", rent: 300 },
  });

  const productForm = useForm<ProductValues>({
    resolver: zodResolver(
      z.object({
        name: z.string().min(2, "Enter a name"),
        sku: z.string().optional(),
        mrp: z.coerce.number().min(0),
        cost: z.coerce.number().min(0),
        stock: z.coerce.number().int().min(0),
        lowStockAt: z.coerce.number().int().min(0).optional(),
      })
    ) as unknown as Resolver<ProductValues>,
    defaultValues: { name: "", sku: "", mrp: 0, cost: 0, stock: 0, lowStockAt: 5 },
  });

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      const res = await fn();
      setBusyId(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Update failed");
    });
  };

  const submitEquipment = async (data: { name: string; brand?: string; warrantyEnd?: string; serviceDue?: string; cost?: number }) => {
    setError(null);
    const res = await createEquipmentAction(data);
    if (res.ok) {
      setOpenKind(null);
      equipForm.reset();
      router.refresh();
    } else setError(res.error ?? "Save failed");
  };

  const submitLocker = async (data: { number: string; rent: number }) => {
    setError(null);
    const res = await createLockerAction(data);
    if (res.ok) {
      setOpenKind(null);
      lockerForm.reset();
      router.refresh();
    } else setError(res.error ?? "Save failed");
  };

  const submitProduct = async (data: { name: string; sku?: string; mrp: number; cost: number; stock: number; lowStockAt?: number }) => {
    setError(null);
    const res = await createProductAction(data);
    if (res.ok) {
      setOpenKind(null);
      productForm.reset();
      router.refresh();
    } else setError(res.error ?? "Save failed");
  };

  const serviceSoon = equipment.filter((e) => e.serviceInDays != null && e.serviceInDays <= 15 && e.serviceInDays >= 0);

  return (
    <>
      <PageHeader
        eyebrow="Floor Ops"
        title="Inventory"
        subtitle="Equipment register, lockers and supplement POS stock."
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}

      {serviceSoon.length > 0 && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-[12px] text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Service due soon:{" "}
            {serviceSoon.map((e) => `${e.name} (${e.serviceInDays}d)`).join(", ")}
          </span>
        </div>
      )}

      <Tabs defaultValue={initialTab} className="mt-5">
        <TabsList>
          <TabsTrigger value="equipment">Equipment ({equipment.length})</TabsTrigger>
          <TabsTrigger value="lockers">Lockers ({lockers.length})</TabsTrigger>
          <TabsTrigger value="pos">POS Stock ({products.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="equipment" className="mt-4">
          <div className="mb-3 flex justify-end">
            <Button size="sm" onClick={() => setOpenKind("equipment")}>
              <Plus className="h-3.5 w-3.5" /> Add equipment
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {equipment.length === 0 ? (
              <p className="px-4 py-10 text-center text-[12px] text-white/30">No equipment registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] md:min-w-[760px]">
                  <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                    <tr className="border-b border-white/[0.05]">
                      <th className="px-4 py-2.5 font-medium">Equipment</th>
                      <th className="hidden px-4 py-2.5 font-medium md:table-cell">Warranty</th>
                      <th className="px-4 py-2.5 font-medium">Service due</th>
                      <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Cost</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {equipment.map((e) => {
                      const s = EQUIP_STATUS[e.status] ?? EQUIP_STATUS.ok;
                      return (
                        <tr key={e.id} className="transition-colors hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={equipmentThumb(e.name)}
                                alt={e.name}
                                className="h-10 w-12 shrink-0 rounded-lg border border-white/10 object-cover"
                              />
                              <div className="min-w-0">
                                <p className="font-medium text-white">{e.name}</p>
                                {e.brand && <p className="text-[10px] text-white/35">{e.brand}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="hidden px-4 py-3 text-white/50 tabular-nums md:table-cell">{e.warrantyEnd ? formatDateIST(e.warrantyEnd) : "—"}</td>
                          <td className="px-4 py-3 tabular-nums">
                            {e.serviceDue ? (
                              <span className={e.serviceInDays != null && e.serviceInDays <= 15 ? "text-amber-300" : "text-white/50"}>
                                {formatDateIST(e.serviceDue)}
                                {e.serviceInDays != null && (
                                  <span className="ml-1 text-[10px] text-white/35">({e.serviceInDays}d)</span>
                                )}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="hidden px-4 py-3 text-white/60 tabular-nums sm:table-cell">{e.cost ? formatINR(Number(e.cost)) : "—"}</td>
                          <td className="px-4 py-3">
                            <select
                              value={e.status}
                              disabled={pending && busyId === e.id}
                              onChange={(ev) => run(e.id, () => setEquipmentStatusAction(e.id, ev.target.value))}
                              className={cn("h-7 rounded-md border px-1.5 text-[11px] focus:outline-none", s.style)}
                            >
                              <option value="ok">OK</option>
                              <option value="repair">Repair</option>
                              <option value="out_of_order">Out of order</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="lockers" className="mt-4">
          <div className="mb-3 flex justify-end">
            <Button size="sm" onClick={() => setOpenKind("locker")}>
              <Plus className="h-3.5 w-3.5" /> Add locker
            </Button>
          </div>
          {lockers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/[0.12] px-4 py-12 text-center text-[12px] text-white/30">No lockers yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {lockers.map((l) => (
                <div
                  key={l.id}
                  className={cn(
                    "rounded-xl border p-3.5 text-center",
                    l.status === "occupied" ? "border-[#0a8cff]/30 bg-[#0a8cff]/[0.06]" : "border-white/[0.07] bg-[#0a0e13]"
                  )}
                >
                  <Lock className={cn("mx-auto h-4 w-4", l.status === "occupied" ? "text-[#0a8cff]" : "text-white/25")} />
                  <p className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em]">{l.number}</p>
                  <p className="truncate text-[10px] text-white/40">{l.memberName ?? "Free"}</p>
                  <p className="text-[10px] text-white/30 tabular-nums">{formatINR(Number(l.rent))}/mo</p>
                  {l.status === "occupied" ? (
                    <button
                      type="button"
                      disabled={pending && busyId === l.id}
                      onClick={() => run(l.id, () => releaseLockerAction(l.id))}
                      className="mt-2 rounded-md border border-white/10 px-2 py-1 text-[9px] font-semibold text-white/55 transition hover:text-white"
                    >
                      Release
                    </button>
                  ) : (
                    <div className="mt-2 flex gap-1">
                      <select
                        value={lockerMember[l.id] ?? ""}
                        onChange={(e) => setLockerMember((m) => ({ ...m, [l.id]: e.target.value }))}
                        aria-label={`Assign ${l.number}`}
                        className="h-6 min-w-0 flex-1 rounded-md border border-white/10 bg-[#05070a] px-1 text-[9px] text-white/60"
                      >
                        <option value="">Member…</option>
                        {memberOptions.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={pending || !lockerMember[l.id]}
                        onClick={() =>
                          run(l.id, () =>
                            assignLockerAction({ lockerId: l.id, memberId: lockerMember[l.id] })
                          )
                        }
                        className="rounded-md border border-[#0a8cff]/40 px-1.5 text-[9px] font-bold text-[#7cc4ff] disabled:opacity-40"
                      >
                        Assign
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="pos" className="mt-4 space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0e13]">
            <img
              src="/images/generated/supplement-whey-store.jpg"
              alt="Supplement and POS store"
              className="h-32 w-full object-cover opacity-55 sm:h-40"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#05070a] via-[#05070a]/75 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-between gap-4 px-5">
              <div>
                <p className="text-[10px] font-bold tracking-[0.18em] text-[#7cc4ff] uppercase">
                  Nutrition &amp; Gear Counter
                </p>
                <p className="mt-1 text-base font-semibold text-white sm:text-lg">
                  Supplements &amp; POS Stock
                </p>
                <p className="mt-0.5 text-[11px] text-white/60">
                  Track whey, creatine, shakers and record instant member sales.
                </p>
              </div>
              <Button size="sm" onClick={() => setOpenKind("product")} className="shrink-0">
                <Plus className="h-3.5 w-3.5" /> Add product
              </Button>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {products.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <ShoppingCart className="h-6 w-6 text-white/20" />
                <p className="mt-3 text-sm font-semibold text-white/55">No products yet</p>
                <p className="mt-1 text-[11px] text-white/30">Protein, shakers, water — add POS stock.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] md:min-w-[700px]">
                  <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                    <tr className="border-b border-white/[0.05]">
                      <th className="px-4 py-2.5 font-medium">Product</th>
                      <th className="hidden px-4 py-2.5 font-medium sm:table-cell">MRP</th>
                      <th className="hidden px-4 py-2.5 font-medium md:table-cell">Cost</th>
                      <th className="px-4 py-2.5 font-medium">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {products.map((p) => (
                      <tr key={p.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src="/images/generated/supplement-whey-store.jpg"
                              alt={p.name}
                              className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover"
                            />
                            <div className="min-w-0">
                              <p className="font-medium text-white">{p.name}</p>
                              {p.sku && <p className="text-[10px] text-white/35">{p.sku}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="hidden px-4 py-3 text-white/60 tabular-nums sm:table-cell">{formatINR(Number(p.mrp))}</td>
                        <td className="hidden px-4 py-3 text-white/60 tabular-nums md:table-cell">{formatINR(Number(p.cost))}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              aria-label="Decrease stock"
                              disabled={pending && busyId === p.id}
                              onClick={() => run(p.id, () => adjustStockAction(p.id, -1))}
                              className="rounded-md border border-white/10 p-1 text-white/60 transition hover:text-white"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className={cn("min-w-[28px] text-center font-semibold tabular-nums", p.low ? "text-[#ff8a8a]" : "text-white")}>
                              {p.stock}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase stock"
                              disabled={pending && busyId === p.id}
                              onClick={() => run(p.id, () => adjustStockAction(p.id, 1))}
                              className="rounded-md border border-white/10 p-1 text-white/60 transition hover:text-white"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            {p.low && (
                              <span className="rounded border border-[#ff4d4d]/25 bg-[#ff4d4d]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#ff8a8a] uppercase">
                                Low
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSellFor(p);
                                setSellQty("1");
                                setSellMode("cash");
                                setSellMember("");
                              }}
                              className="ml-1 rounded-md border border-[#00e676]/30 bg-[#00e676]/10 px-2 py-1 text-[10px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20"
                            >
                              Sell
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Suppliers & purchases (I5) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h3 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            Suppliers ({suppliers.length})
          </h3>
          <div className="mt-3 flex gap-2">
            <Input value={supplierName} onChange={(e) => setSupplierName(e.target.value)} placeholder="Supplier / wholesaler name" />
            <Button
              size="sm"
              disabled={pending || supplierName.trim().length < 2}
              onClick={() =>
                run("supplier", async () => {
                  const r = await createSupplierAction({ name: supplierName });
                  if (r.ok) setSupplierName("");
                  return r;
                })
              }
            >
              Add
            </Button>
          </div>
          <ul className="mt-3 space-y-1.5">
            {suppliers.length === 0 ? (
              <li className="text-[12px] text-white/30">No suppliers yet.</li>
            ) : (
              suppliers.map((s) => (
                <li key={s.id} className="rounded-lg border border-white/[0.06] px-3 py-2 text-[12px] text-white/70">
                  {s.name}
                  {s.phone && <span className="text-white/35"> · {s.phone}</span>}
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h3 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            Purchase entry (stock badhao)
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_80px_110px_auto]">
            <select value={purchaseProduct} onChange={(e) => setPurchaseProduct(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-secondary/60 px-3 text-sm text-foreground" aria-label="Product">
              <option value="">Product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select value={purchaseSupplier} onChange={(e) => setPurchaseSupplier(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-secondary/60 px-3 text-sm text-foreground" aria-label="Supplier">
              <option value="">No supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <Input type="number" min={1} value={purchaseQty} onChange={(e) => setPurchaseQty(e.target.value)} aria-label="Quantity" />
            <Input type="number" min={0} value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} aria-label="Cost per unit" />
            <Button
              size="sm"
              disabled={pending || !purchaseProduct}
              onClick={() =>
                run("purchase", () =>
                  recordPurchaseAction({
                    productId: purchaseProduct,
                    qty: Number(purchaseQty),
                    cost: Number(purchaseCost),
                    ...(purchaseSupplier ? { supplierId: purchaseSupplier } : {}),
                  })
                )
              }
            >
              Purchase
            </Button>
          </div>
          <p className="mt-2 text-[10px] text-white/30">Quantity will be added to stock and per-unit cost updated.</p>
        </div>
      </div>

      {/* Sell dialog */}
      <Dialog open={!!sellFor} onOpenChange={(o) => !o && setSellFor(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Sell — {sellFor?.name}</DialogTitle>
          {sellFor && (
            <p className="mt-1 text-xs text-white/40 tabular-nums">
              MRP {formatINR(Number(sellFor.mrp))} · Stock {sellFor.stock}
            </p>
          )}
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="sell-qty">Quantity</Label>
                <Input id="sell-qty" type="number" min={1} value={sellQty} onChange={(e) => setSellQty(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="sell-mode">Mode</Label>
                <select id="sell-mode" value={sellMode} onChange={(e) => setSellMode(e.target.value as typeof sellMode)} className="flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3 text-sm text-foreground">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="sell-member">Member (optional)</Label>
              <select id="sell-member" value={sellMember} onChange={(e) => setSellMember(e.target.value)} className="flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3 text-sm text-foreground">
                <option value="">Walk-in customer</option>
                {memberOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.memberCode})</option>
                ))}
              </select>
            </div>
            {sellFor && (
              <p className="text-[12px] text-white/50 tabular-nums">
                Total: <span className="font-semibold text-white">{formatINR(Number(sellFor.mrp) * Math.max(1, Number(sellQty) || 1))}</span>
              </p>
            )}
            <Button
              className="w-full bg-[#00e676] text-[#031018] hover:bg-[#33ff9a]"
              size="lg"
              disabled={pending || !sellFor}
              onClick={() => {
                if (!sellFor) return;
                run(sellFor.id, async () => {
                  const r = await sellProductAction({
                    productId: sellFor.id,
                    qty: Number(sellQty),
                    mode: sellMode,
                    memberId: sellMember || undefined,
                  });
                  if (r.ok) setSellFor(null);
                  return r;
                });
              }}
            >
              {pending ? "Selling…" : "Complete sale"}
            </Button>
          </div>
        </DialogModalContent>
      </Dialog>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · real inventory will appear once DATABASE_URL is connected.</p>}

      {/* Equipment dialog */}
      <Dialog open={openKind === "equipment"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Add Equipment</DialogTitle>
          <form onSubmit={equipForm.handleSubmit(submitEquipment)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="eq-name">Name</Label>
                <Input id="eq-name" placeholder="Treadmill #3" {...equipForm.register("name")} />
                {equipForm.formState.errors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{equipForm.formState.errors.name.message as string}</p>}
              </div>
              <div>
                <Label htmlFor="eq-brand">Brand</Label>
                <Input id="eq-brand" placeholder="EVAST" {...equipForm.register("brand")} />
              </div>
              <div>
                <Label htmlFor="eq-cost">Cost (₹)</Label>
                <Input id="eq-cost" type="number" min={0} {...equipForm.register("cost", { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="eq-warranty">Warranty ends</Label>
                <Input id="eq-warranty" type="date" {...equipForm.register("warrantyEnd")} />
              </div>
              <div>
                <Label htmlFor="eq-service">Service due</Label>
                <Input id="eq-service" type="date" {...equipForm.register("serviceDue")} />
              </div>
            </div>
            <Button type="submit" disabled={equipForm.formState.isSubmitting} className="w-full" size="lg">
              {equipForm.formState.isSubmitting ? "Saving…" : "Save equipment"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>

      {/* Locker dialog */}
      <Dialog open={openKind === "locker"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Add Locker</DialogTitle>
          <form onSubmit={lockerForm.handleSubmit(submitLocker)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="lk-number">Number</Label>
                <Input id="lk-number" placeholder="L-01" {...lockerForm.register("number")} />
              </div>
              <div>
                <Label htmlFor="lk-rent">Rent (₹/month)</Label>
                <Input id="lk-rent" type="number" min={0} {...lockerForm.register("rent", { valueAsNumber: true })} />
              </div>
            </div>
            <Button type="submit" disabled={lockerForm.formState.isSubmitting} className="w-full" size="lg">
              {lockerForm.formState.isSubmitting ? "Saving…" : "Save locker"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>

      {/* Product dialog */}
      <Dialog open={openKind === "product"} onOpenChange={(o) => !o && setOpenKind(null)}>
        <DialogModalContent>
          <DialogTitle className="flex items-center gap-2 text-[19px] font-semibold tracking-[-0.02em]">
            <Dumbbell className="h-5 w-5 text-[#0a8cff]" /> Add Product
          </DialogTitle>
          <form onSubmit={productForm.handleSubmit(submitProduct)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="pr-name">Name</Label>
                <Input id="pr-name" placeholder="Whey protein 1kg" {...productForm.register("name")} />
                {productForm.formState.errors.name && <p className="mt-1 text-[11px] text-[#ff8a8a]">{productForm.formState.errors.name.message as string}</p>}
              </div>
              <div>
                <Label htmlFor="pr-sku">SKU / barcode</Label>
                <Input id="pr-sku" placeholder="SKU-001" {...productForm.register("sku")} />
              </div>
              <div>
                <Label htmlFor="pr-stock">Stock</Label>
                <Input id="pr-stock" type="number" min={0} {...productForm.register("stock", { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="pr-mrp">MRP (₹)</Label>
                <Input id="pr-mrp" type="number" min={0} {...productForm.register("mrp", { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="pr-cost">Cost (₹)</Label>
                <Input id="pr-cost" type="number" min={0} {...productForm.register("cost", { valueAsNumber: true })} />
              </div>
            </div>
            <Button type="submit" disabled={productForm.formState.isSubmitting} className="w-full" size="lg">
              {productForm.formState.isSubmitting ? "Saving…" : "Save product"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
