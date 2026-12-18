"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Barcode, Camera, Minus, PauseCircle, Plus, Search, ShoppingCart, Trash2, UserRound, X } from "lucide-react";
import {
  barcodeLookupAction,
  checkoutAction,
  deleteHeldBillAction,
  listCreditNotesAction,
  listHeldBillsAction,
  posCatalogSearchAction,
  saveHeldBillAction,
  searchPosCustomersAction,
} from "@/app/actions/store";
import type { HeldBillRow, PosCatalogRow, PosCustomerOption, SaleDetail } from "@/lib/os/store/pos";
import { collectPaymentAction } from "@/app/actions/billing";
import type { ProductDetail } from "@/lib/os/store/products";
import { formatINR } from "@/lib/os/format";
import { pickVariant, uniqueChips } from "@/lib/os/store/card";
import ProductCard, { type ProductCardData } from "./ProductCard";
import { Banner, Btn, Field, Modal, inputCls, money2, num, selectCls, todayInput, useRunner } from "./kit";

export type PosCatalogItem = PosCatalogRow;

type PosCatalogVariant = PosCatalogRow["variants"][number];

/** Map a scanned/looked-up product (ProductDetail) to the POS catalog card shape. */
function toCatalogItem(p: ProductDetail, includeCost: boolean): PosCatalogItem {
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    price: p.sellingPrice || p.mrp,
    mrp: p.mrp,
    memberPrice: p.memberPrice,
    gstPercent: p.gstPercent,
    taxInclusive: p.taxInclusive,
    stock: p.stock,
    reorderLevel: p.reorderLevel,
    unit: p.unit,
    categoryName: p.categoryName,
    brandName: p.brandName,
    imageUrl: p.imageUrl,
    imageUrls: p.imageUrls,
    keyInfo: p.keyInfo,
    foodType: p.foodType,
    goalTags: p.goalTags,
    servingsPerContainer: p.servingsPerContainer,
    isBestSeller: p.isBestSeller,
    isAuthentic: p.isAuthentic,
    isCombo: p.isCombo,
    verifyUrl: p.verifyUrl,
    expiryDate: p.earliestExpiry,
    batchNo: p.earliestBatchNo,
    maxDiscount: p.maxDiscount,
    cost: includeCost ? p.avgCost || p.costPrice : null,
    variants: p.cardVariants,
  };
}

function toCardData(p: PosCatalogItem): ProductCardData {
  return {
    id: p.id,
    name: p.name,
    brandName: p.brandName,
    categoryName: p.categoryName,
    imageUrl: p.imageUrl,
    imageUrls: p.imageUrls,
    keyInfo: p.keyInfo,
    price: p.price,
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
    expiryDate: p.expiryDate,
    batchNo: p.batchNo,
    cost: p.cost,
    variants: p.variants,
  };
}

type CartLine = {
  key: string;
  productId: string;
  variantId: string | null;
  name: string;
  price: number;
  /** Walk-in / shelf price (restored when customer is not a member). */
  listPrice?: number;
  /** Product-level member price when applicable (simple products only). */
  memberPrice?: number | null;
  mrp: number;
  gstPercent: number;
  taxInclusive: boolean;
  qty: number;
  discountPercent: number;
  maxDiscount: number | null;
  stock: number;
};

type PayRow = { mode: "cash" | "upi" | "card" | "netbanking" | "cheque" | "online"; amount: string; reference: string };

type HeldCart = {
  lines: CartLine[];
  customer: PosCustomerOption | null;
  walkName: string;
  walkPhone: string;
  billDiscType: "amount" | "percent";
  billDiscValue: string;
  notes: string;
};

type Settings = {
  payModes: Record<string, boolean>;
  roundOff: boolean;
  taxEnabled: boolean;
  upiId: string;
  upiQrUrl?: string;
  invoiceAutoPrint?: boolean;
  invoiceTemplate?: string;
};

function calcTotals(lines: CartLine[], billDiscType: "amount" | "percent", billDiscValue: number, settings: Settings) {
  let gross = 0;
  let lineDiscount = 0;
  let totalBefore = 0;
  const perLine = lines.map((l) => {
    const grossL = l.price * l.qty;
    const d = Math.round(grossL * (l.discountPercent / 100) * 100) / 100;
    const net = Math.round((grossL - d) * 100) / 100;
    const gst = settings.taxEnabled ? l.gstPercent : 0;
    let taxableL: number;
    let taxL: number;
    let lineTotal: number;
    if (l.taxInclusive) {
      taxableL = Math.round((net / (1 + gst / 100)) * 100) / 100;
      taxL = Math.round((net - taxableL) * 100) / 100;
      lineTotal = net;
    } else {
      taxableL = net;
      taxL = Math.round(net * (gst / 100) * 100) / 100;
      lineTotal = Math.round((net + taxL) * 100) / 100;
    }
    gross += grossL;
    lineDiscount += d;
    totalBefore += lineTotal;
    return { taxableL, taxL, lineTotal };
  });
  let billDisc = 0;
  if (billDiscValue > 0 && totalBefore > 0) {
    billDisc =
      billDiscType === "percent"
        ? Math.round(totalBefore * (Math.min(100, Math.max(0, billDiscValue)) / 100) * 100) / 100
        : Math.round(Math.min(billDiscValue, totalBefore) * 100) / 100;
  }
  const factor = totalBefore > 0 ? (totalBefore - billDisc) / totalBefore : 1;
  let taxable = 0;
  let tax = 0;
  let rawTotal = 0;
  for (const p of perLine) {
    taxable += p.taxableL * factor;
    tax += p.taxL * factor;
    rawTotal += p.lineTotal * factor;
  }
  rawTotal = Math.round(rawTotal * 100) / 100;
  taxable = Math.round(taxable * 100) / 100;
  tax = Math.round((rawTotal - taxable) * 100) / 100;
  const total = settings.roundOff ? Math.round(rawTotal) : rawTotal;
  const roundOff = Math.round((total - rawTotal) * 100) / 100;
  const effectiveDiscPct = gross > 0 ? ((gross - (totalBefore - billDisc)) / gross) * 100 : 0;
  return { gross, lineDiscount, billDisc, taxable, tax, rawTotal, total, roundOff, effectiveDiscPct };
}

export default function PosClient({
  initialCatalog,
  initialHeld,
  settings,
  actor,
  customerId: initialCustomerId,
  productId: initialProductId,
  canDiscount,
  canCost = false,
  canEdit = false,
}: {
  initialCatalog: PosCatalogItem[];
  initialHeld: HeldBillRow[];
  settings: Settings;
  actor: { role: "owner" | "staff"; discountLimit: number };
  customerId?: string | null;
  productId?: string | null;
  canDiscount: boolean;
  canCost?: boolean;
  canEdit?: boolean;
}) {
  const router = useRouter();
  const r = useRunner();
  const scanRef = useRef<HTMLInputElement>(null);
  const [online, setOnline] = useState(true);

  const [catalog, setCatalog] = useState(initialCatalog);
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<CartLine[]>([]);
  const [variantPick, setVariantPick] = useState<PosCatalogItem | null>(null);

  const [customer, setCustomer] = useState<PosCustomerOption | null>(null);
  const [custQuery, setCustQuery] = useState("");
  const [custResults, setCustResults] = useState<PosCustomerOption[] | null>(null);
  const [custTab, setCustTab] = useState<"all" | "member" | "walk_in">("all");
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");

  const [billDiscType, setBillDiscType] = useState<"amount" | "percent">("amount");
  const [billDiscValue, setBillDiscValue] = useState("");
  const [notes, setNotes] = useState("");
  const [payRows, setPayRows] = useState<PayRow[]>([{ mode: "cash", amount: "", reference: "" }]);
  const [dueDate, setDueDate] = useState("");
  const [cashGiven, setCashGiven] = useState("");

  const [creditNotes, setCreditNotes] = useState<{ id: string; creditNoteNo: string; balance: number; expiresAt: string | null }[]>([]);
  const [creditNoteId, setCreditNoteId] = useState("");
  const [pendingInvoices, setPendingInvoices] = useState<{ invoiceId: string; invoiceNo: string; remaining: number }[]>([]);
  const [linkInvoiceId, setLinkInvoiceId] = useState("");
  const [linkPayAmount, setLinkPayAmount] = useState("");
  const [linkPayMode, setLinkPayMode] = useState<PayRow["mode"]>("cash");
  const [linkPayBusy, setLinkPayBusy] = useState(false);

  const [pin, setPin] = useState("");
  const [needPin, setNeedPin] = useState(false);
  const [lastSale, setLastSale] = useState<SaleDetail | null>(null);

  const [heldOpen, setHeldOpen] = useState(false);
  const [held, setHeld] = useState<HeldBillRow[]>(initialHeld);
  const [holdLabel, setHoldLabel] = useState("");
  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!camOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    (async () => {
      setCamError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError("Camera access is not supported in this browser.");
        return;
      }
      const BD = (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => { detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]> } }).BarcodeDetector;
      if (!BD) {
        setCamError("Camera barcode detection is supported in Chrome / Edge / Android.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new BD({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
        const tick = async () => {
          if (cancelled) return;
          if (videoRef.current && videoRef.current.readyState >= 2) {
            try {
              const codes = await detector.detect(videoRef.current);
              const hit = codes.find((c) => c.rawValue)?.rawValue?.trim();
              if (hit) {
                setCamOpen(false);
                setQ(hit);
                const res = await barcodeLookupAction(hit).catch(() => null);
                if (res && res.ok && res.data?.product) {
                  addProduct(toCatalogItem(res.data.product, canCost));
                  setQ("");
                }
                return;
              }
            } catch {
              // ignore frame errors
            }
          }
          rafId = requestAnimationFrame(() => void tick());
        };
        rafId = requestAnimationFrame(() => void tick());
      } catch {
        setCamError("Camera permission denied or no camera found.");
      }
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camOpen]);

  const enabledModes = useMemo(
    () => (["cash", "upi", "card", "netbanking", "cheque", "online"] as const).filter((m) => settings.payModes?.[m] !== false),
    [settings.payModes]
  );

  // online/offline indicator + POS keyboard shortcuts
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        scanRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (lines.length > 0 && !r.busy) void holdBill();
      } else if (e.key === "F8") {
        e.preventDefault();
        if (lines.length > 0 && !r.busy) void submitCheckout();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // restore customer from query param (e.g. from dues page "New bill")
  useEffect(() => {
    if (!initialCustomerId) return;    let cancel = false;
    (async () => {
      const res = await searchPosCustomersAction("");
      if (cancel || !res.ok) return;
      const found = res.data.find((c) => c.id === initialCustomerId);
      if (found) setCustomer(found);
    })();
    return () => {
      cancel = true;
    };
  }, [initialCustomerId]);

  // pre-add product from query param (e.g. from Products page "Add to bill")
  const preaddedProductRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialProductId || preaddedProductRef.current === initialProductId) return;
    const found = initialCatalog.find((p) => p.id === initialProductId);
    if (!found) return;
    preaddedProductRef.current = initialProductId;
    if (found.variants.length > 1) {
      setVariantPick(found);
    } else if (found.variants.length === 1) {
      addProduct(found, found.variants[0]);
    } else {
      addProduct(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialProductId, initialCatalog]);

  // credit notes for selected customer
  useEffect(() => {
    setCreditNoteId("");
    if (!customer) {
      setCreditNotes([]);
      return;
    }
    let cancel = false;
    (async () => {
      const res = await listCreditNotesAction(customer.id ?? undefined);
      if (cancel || !res.ok) return;
      const list = res.data.filter((c) => !customer.id || c.customerId === customer.id);
      setCreditNotes(list.map((c) => ({ id: c.id, creditNoteNo: c.creditNoteNo, balance: c.balance, expiresAt: c.expiresAt })));
    })();
    return () => {
      cancel = true;
    };
  }, [customer]);

  // pending membership invoices for member-linked customer (combined bill link)
  useEffect(() => {
    setLinkInvoiceId("");
    if (!customer?.id || !customer.memberId) {
      setPendingInvoices([]);
      return;
    }
    let cancel = false;
    (async () => {
      try {
        const resp = await fetch(`/api/v1/store/customers/${customer.id}/pending-invoices`);
        if (!resp.ok) return;
        const data = (await resp.json()) as { items?: { invoiceId: string; invoiceNo: string; remaining: number }[] };
        if (!cancel) setPendingInvoices(data.items ?? []);
      } catch {
        if (!cancel) setPendingInvoices([]);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [customer]);

  // debounce product search when not scanning
  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setCatalog(initialCatalog);
      return;
    }
    const t = setTimeout(async () => {
      const res = await posCatalogSearchAction(term).catch(() => null);
      if (res && res.ok) setCatalog(res.data);
    }, 220);
    return () => clearTimeout(t);
  }, [q, initialCatalog]);

  const billDiscNum = num(billDiscValue, 0);
  const totals = useMemo(() => calcTotals(lines, billDiscType, billDiscNum, settings), [lines, billDiscType, billDiscNum, settings]);
  const tendered = Math.round(payRows.reduce((s, p) => s + num(p.amount, 0), 0) * 100) / 100;
  const creditBalance = creditNotes.find((c) => c.id === creditNoteId)?.balance ?? 0;
  const creditApplied = Math.round(Math.min(creditBalance, Math.max(0, totals.total - tendered)) * 100) / 100;
  const due = Math.round(Math.max(0, totals.total - tendered - creditApplied) * 100) / 100;
  const discountActive = totals.lineDiscount + totals.billDisc > 0.004;
  const overLimit = actor.role !== "owner" && totals.effectiveDiscPct > actor.discountLimit + 0.001;

  /* ------------------------------ cart ops ------------------------------ */

  const customerIsMember = !!customer && (customer.type === "member" || !!customer.memberId);

  // Re-price simple-product lines when a member / walk-in customer is selected.
  useEffect(() => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.memberPrice == null) return l;
        const list = l.listPrice ?? l.price;
        const next = customerIsMember ? l.memberPrice : list;
        return next === l.price ? l : { ...l, price: next };
      })
    );
  }, [customerIsMember]);

  function addProduct(p: PosCatalogItem, variant?: PosCatalogItem["variants"][number]) {
    const vid = variant?.id ?? null;
    const key = `${p.id}:${vid ?? ""}`;
    const listPrice = variant ? variant.price : p.price;
    const memberPrice = !variant && p.memberPrice != null && p.memberPrice > 0 ? p.memberPrice : null;
    const price = customerIsMember && memberPrice != null ? memberPrice : listPrice;
    const stock = variant ? variant.stock : p.stock;
    setLines((prev) => {
      const found = prev.find((l) => l.key === key);
      if (found) {
        return prev.map((l) => (l.key === key ? { ...l, qty: Math.round((l.qty + 1) * 1000) / 1000 } : l));
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          variantId: vid,
          name: variant ? `${p.name} — ${variant.name}` : p.name,
          price,
          listPrice,
          memberPrice,
          mrp: variant ? variant.mrp : p.mrp,
          gstPercent: p.gstPercent,
          taxInclusive: p.taxInclusive,
          qty: 1,
          discountPercent: 0,
          maxDiscount: p.maxDiscount,
          stock,
        },
      ];
    });
  }

  function setQty(key: string, qty: number) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: qty > 0 ? qty : 0 } : l)));
  }

  function setLineDisc(key: string, pct: number) {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const max = l.maxDiscount != null ? Math.min(100, l.maxDiscount) : 100;
        return { ...l, discountPercent: Math.min(max, Math.max(0, pct)) };
      })
    );
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  function clearCart() {
    setLines([]);
    setCustomer(null);
    setCustQuery("");
    setCustResults(null);
    setWalkName("");
    setWalkPhone("");
    setBillDiscValue("");
    setNotes("");
    setPayRows([{ mode: enabledModes[0] ?? "cash", amount: "", reference: "" }]);
    setCreditNoteId("");
    setPin("");
    setNeedPin(false);
    setLastSale(null);
    r.setError(null);
    r.setNote(null);
    scanRef.current?.focus();
  }

  async function handleScan() {
    const code = q.trim();
    if (!code) return;
    const res = await r.run(() => barcodeLookupAction(code), { refresh: false });
    if (res) {
      const item = toCatalogItem(res.product, canCost);
      if (res.variantId) {
        const v = item.variants.find((x) => x.id === res.variantId);
        if (v) addProduct(item, v);
      } else if (item.variants.length > 0) {
        setVariantPick(item);
      } else {
        addProduct(item);
      }
      setQ("");
      setCatalog(initialCatalog);
    }
  }

  /** Save an out-of-stock "notify me" request locally (shown as a note at the counter). */
  function notifyProduct(p: PosCatalogItem) {
    try {
      const raw = localStorage.getItem("store_notify_list");
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.push({ productId: p.id, name: p.name, at: new Date().toISOString() });
      localStorage.setItem("store_notify_list", JSON.stringify(list.slice(-200)));
    } catch {
      /* ignore storage errors */
    }
    r.setNote(`"${p.name}" stock aane par notify do is — request note is done.`);
  }

  async function searchCustomers() {
    const res = await searchPosCustomersAction(custQuery.trim());
    if (res.ok) setCustResults(res.data);
    else r.setError(res.error);
  }

  function setPayAmount(index: number, amount: string) {
    setPayRows((prev) => prev.map((p, i) => (i === index ? { ...p, amount } : p)));
  }

  function addPayRow() {
    setPayRows((prev) => [...prev, { mode: enabledModes[0] ?? "cash", amount: "", reference: "" }]);
  }

  function fillRemaining(index: number) {
    const others = payRows.reduce((s, p, i) => (i === index ? s : s + num(p.amount, 0)), 0);
    const rem = Math.round(Math.max(0, totals.total - others - creditApplied) * 100) / 100;
    setPayAmount(index, String(rem));
  }

  function quickPay(mode: PayRow["mode"]) {
    setPayRows([{ mode, amount: String(totals.total), reference: "" }]);
  }

  /** Cash change calculator: the cashier enters the cash given and the applied amount is auto-capped. */
  function applyCashGiven(v: string) {
    setCashGiven(v);
    const given = num(v, 0);
    if (given <= 0) return;
    const cashInRows = payRows.filter((p) => p.mode === "cash").reduce((s, p) => s + num(p.amount, 0), 0);
    const nonCash = payTotal - cashInRows;
    const needed = Math.max(0, Math.round((totals.total - creditApplied - nonCash) * 100) / 100);
    const applied = Math.min(given, needed);
    setPayRows((prev) => {
      const idx = prev.findIndex((p) => p.mode === "cash");
      if (idx === -1) return [...prev, { mode: "cash", amount: String(applied), reference: "" }];
      return prev.map((p, i) => (i === idx ? { ...p, amount: String(applied) } : p));
    });
  }

  function buildPayload() {
    const payments = payRows
      .filter((p) => num(p.amount, 0) > 0)
      .map((p) => ({ mode: p.mode, amount: num(p.amount, 0), reference: p.reference.trim() || null }));
    let clientUuid: string | null = null;
    try {
      clientUuid = sessionStorage.getItem("store_pos_uuid");
      if (!clientUuid) {
        clientUuid = crypto.randomUUID();
        sessionStorage.setItem("store_pos_uuid", clientUuid);
      }
    } catch {
      clientUuid = crypto.randomUUID();
    }
    return {
      clientUuid,
      customer: customer
        ? { customerId: customer.id, memberId: customer.id ? null : customer.memberId, name: customer.name, phone: customer.phone }
        : walkName.trim() || walkPhone.trim()
          ? { name: walkName.trim() || null, phone: walkPhone.trim() || null }
          : null,
      items: lines.map((l) => ({
        productId: l.productId,
        variantId: l.variantId,
        qty: l.qty,
        discountPercent: l.discountPercent,
      })),
      billDiscount: billDiscNum > 0 ? { type: billDiscType, value: billDiscNum } : null,
      payments,
      credit: due > 0 ? { amount: due, dueDate: dueDate || null } : null,
      creditNoteId: creditNoteId || null,
      approval: pin.trim() ? { pin: pin.trim() } : null,
      notes: notes.trim() || null,
      linkInvoiceId: linkInvoiceId || null,
    };
  }

  async function submitCheckout() {
    if (lines.length === 0) return r.setError("Cart is empty");
    if (lines.some((l) => !(l.qty > 0))) return r.setError("Every item quantity must be greater than 0");
    r.setError(null);
    r.setNote(null);
    const res = await checkoutAction(buildPayload());
    if (!res.ok) {
      if (res.code === "DISCOUNT_LIMIT_EXCEEDED" || (res.details as { requiredApproval?: boolean } | undefined)?.requiredApproval) {
        setNeedPin(true);
      }
      r.setError(res.error);
      return;
    }
    try {
      sessionStorage.removeItem("store_pos_uuid");
    } catch {
      /* ignore */
    }
    setLastSale(res.data);
    if (settings.invoiceAutoPrint) {
      window.open(`/api/v1/store/sales/${res.data.id}/invoice?format=thermal&print=1`, "_blank");
    }
    setLines([]);
    setPayRows([{ mode: enabledModes[0] ?? "cash", amount: "", reference: "" }]);
    setBillDiscValue("");
    setNotes("");
    setPin("");
    setNeedPin(false);
    setCustomer(null);
    setWalkName("");
    setWalkPhone("");
    setCreditNoteId("");
    setLinkInvoiceId("");
    setDueDate("");
    router.refresh();
  }

  async function shareSale(channel: "whatsapp" | "sms") {
    if (!lastSale) return;
    const w = window.open("", "_blank");
    r.setError(null);
    try {
      const res = await fetch(`/api/v1/store/sales/${lastSale.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const payload = (await res.json()) as { data?: { link?: string }; message?: string };
      if (!res.ok || !payload.data?.link) throw new Error(payload.message || "Share link ban not paya");
      if (w) w.location.href = payload.data.link;
      else window.open(payload.data.link, "_blank");
    } catch (e) {
      w?.close();
      r.setError(e instanceof Error ? e.message : "Could not share the receipt");
    }
  }

  async function collectMembership() {
    if (!linkInvoiceId) return;
    const inv = pendingInvoices.find((x) => x.invoiceId === linkInvoiceId);
    const amount = num(linkPayAmount, 0);
    if (!(amount > 0)) return r.setError("Membership payment amount add");
    if (inv && amount > inv.remaining + 0.01) return r.setError(`Cannot exceed the remaining ${money2(inv.remaining)}`);
    setLinkPayBusy(true);
    r.setError(null);
    try {
      const res = await collectPaymentAction({ invoiceId: linkInvoiceId, amount, mode: linkPayMode });
      if (!res.ok) throw new Error(res.error || "Could not collect the membership payment");
      r.setNote(`Membership payment collect is done${res.invoiceNo ? ` (${res.invoiceNo})` : ""}`);
      setLinkPayAmount("");
      if (customer?.id) {
        const resp = await fetch(`/api/v1/store/customers/${customer.id}/pending-invoices`);
        if (resp.ok) {
          const data = (await resp.json()) as { items?: { invoiceId: string; invoiceNo: string; remaining: number }[] };
          setPendingInvoices(data.items ?? []);
        }
      }
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Could not collect the membership payment");
    } finally {
      setLinkPayBusy(false);
    }
  }

  async function holdBill() {
    if (lines.length === 0) return r.setError("Cart is empty");
    const cart: HeldCart = {
      lines,
      customer,
      walkName,
      walkPhone,
      billDiscType,
      billDiscValue,
      notes,
    };
    const saved = await r.run(
      () =>
        saveHeldBillAction({
          label: holdLabel.trim() || customer?.name || walkName.trim() || walkPhone.trim() || `Bill ${new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`,
          customerId: customer?.id ?? null,
          cartJson: cart,
        }),
      { success: "Bill hold is done", refresh: false, onOk: () => setHoldLabel("") }
    );
    // Hold fail done (DB/offline) to cart mat udaao.
    if (saved === null) return;
    const res = await listHeldBillsAction();
    if (res.ok) setHeld(res.data);
    setLines([]);
    setCustomer(null);
    setWalkName("");
    setWalkPhone("");
    setBillDiscValue("");
    setNotes("");
  }

  function restoreHeld(h: HeldBillRow) {
    const c = (h.cartJson ?? {}) as Partial<HeldCart>;
    setLines(Array.isArray(c.lines) ? c.lines : []);
    setCustomer(c.customer ?? null);
    setWalkName(c.walkName ?? "");
    setWalkPhone(c.walkPhone ?? "");
    setBillDiscType(c.billDiscType ?? "amount");
    setBillDiscValue(c.billDiscValue ?? "");
    setNotes(c.notes ?? "");
    setHeldOpen(false);
    // Resume = consume: the held bill is deleted, so the same bill can never be billed twice.
    void (async () => {
      const res = await deleteHeldBillAction(h.id);
      if (res.ok) setHeld((prev) => prev.filter((x) => x.id !== h.id));
    })();
  }

  async function openHeld() {
    setHeldOpen(true);
    const res = await listHeldBillsAction();
    if (res.ok) setHeld(res.data);
  }

  async function removeHeld(id: string) {
    await r.run(() => deleteHeldBillAction(id), { refresh: false });
    setHeld((prev) => prev.filter((h) => h.id !== id));
  }

  const payTotal = tendered + creditApplied;

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_430px]">
      {/* ------------------------------- catalog ------------------------------- */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-os-muted" />
            <input
              ref={scanRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleScan();
                }
              }}
              placeholder="Search products or scan barcode, then press Enter (F2)"
              className="os-input w-full pl-9"
              autoFocus
            />
          </div>
          <Btn variant="secondary" size="md" onClick={() => setCamOpen(true)}>
            <Camera className="h-4 w-4" /> Scan
          </Btn>
          <Btn variant="secondary" size="md" onClick={() => void openHeld()}>
            <PauseCircle className="h-4 w-4" /> Held bills ({held.length})
          </Btn>
          <span
            className={`inline-flex items-center gap-1.5 self-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              online ? "border-os-success/30 bg-os-success-soft text-os-success" : "border-os-danger/30 bg-os-danger-soft text-os-danger"
            }`}
            title={online ? "Internet connected" : "Offline — billing save not will be"}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-os-success" : "bg-os-danger"}`} /> {online ? "Online" : "Offline"}
          </span>
        </div>

        <Banner error={r.error} note={r.note} />
        {needPin || (overLimit && discountActive) ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-os-warning/30 bg-os-warning-soft px-3 py-2 text-[12px] text-os-warning">
            <span>
              Discount {totals.effectiveDiscPct.toFixed(1)}% your limit {actor.discountLimit}% is over — enter Manager PIN:
            </span>
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="4–6 digit PIN"
              inputMode="numeric"
              className="os-input w-32 text-center tracking-[0.3em]"
            />
          </div>
        ) : discountActive && canDiscount && actor.role !== "owner" ? (
          <p className="text-[11px] text-os-muted">
            Your discount limit is {actor.discountLimit}% · current discount {totals.effectiveDiscPct.toFixed(1)}%
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {catalog.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-os-line px-4 py-10 text-center text-[12.5px] text-os-muted">
              No active product found. {q.trim() ? "Try a different search term." : "add a product from Products first."}
            </div>
          ) : (
            catalog.map((p) => (
              <ProductCard
                key={p.id}
                product={toCardData(p)}
                mode="pos"
                canCost={canCost}
                canEdit={canEdit}
                memberActive={customerIsMember}
                onPick={() => {
                  if (p.variants.length > 0) setVariantPick(p);
                  else addProduct(p);
                }}
                onNotify={() => notifyProduct(p)}
              />
            ))
          )}
        </div>
      </div>

      {/* --------------------------------- cart --------------------------------- */}
      <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
        {lastSale ? (
          <div className="rounded-2xl border border-os-success/30 bg-os-success-soft p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[13px] font-bold text-os-success">Bill complete — {lastSale.invoiceNo}</p>
                <p className="mt-0.5 text-[12px] text-os-text">
                  Total {money2(lastSale.total)} · Paid {money2(lastSale.paid)}
                  {lastSale.due > 0 ? ` · Due ${money2(lastSale.due)}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setLastSale(null)} className="text-os-muted hover:text-os-text">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn variant="primary" onClick={() => router.push(`/owner/store/sales/${lastSale.id}?print=1`)}>
                View / Print Invoice
              </Btn>
              <a
                href={`/api/v1/store/sales/${lastSale.id}/invoice?format=pdf`}
                target="_blank"
                rel="noreferrer"
                className="os-btn os-btn-secondary os-btn-sm"
              >
                PDF
              </a>
              <Btn variant="secondary" onClick={() => void shareSale("whatsapp")}>
                WhatsApp
              </Btn>
              <Btn variant="secondary" onClick={() => void shareSale("sms")}>
                SMS
              </Btn>
              <Btn variant="secondary" onClick={() => setLastSale(null)}>
                Next bill
              </Btn>
            </div>
          </div>
        ) : null}

        <section className="rounded-2xl border border-os-line bg-os-surface">
          {/* customer */}
          <div className="space-y-2 border-b border-os-line p-3">
            {customer ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-os-accent/30 bg-os-accent-soft px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-os-text">
                    {customer.name} {customer.type === "member" ? "· Member" : "· Walk-in"}
                  </p>
                  <p className="text-[10.5px] text-os-muted">
                    {customer.phone ?? "No phone"}
                    {customer.outstanding > 0 ? ` · Outstanding ${money2(customer.outstanding)}` : ""}
                    {customer.creditLimit > 0 ? ` · Credit limit ${money2(customer.creditLimit)}` : " · No credit limit"}
                  </p>
                </div>
                <button type="button" onClick={() => setCustomer(null)} className="text-os-muted hover:text-os-text">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                <div className="flex gap-1">
                  {(["all", "member", "walk_in"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCustTab(t)}
                      className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition ${
                        custTab === t ? "border-os-accent/50 bg-os-accent-soft text-os-accent" : "border-os-line text-os-secondary hover:bg-os-raised"
                      }`}
                    >
                      {t === "all" ? "All" : t === "member" ? "Member" : "Walk-in"}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={custQuery}
                    onChange={(e) => setCustQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void searchCustomers();
                      }
                    }}
                    placeholder="Customer / member search (naam ya phone)"
                    className={inputCls}
                  />
                  <Btn variant="secondary" onClick={() => void searchCustomers()}>
                    <UserRound className="h-3.5 w-3.5" /> Find
                  </Btn>
                </div>
                {custResults &&
                  (() => {
                    const filtered = custResults.filter((c) =>
                      custTab === "all" ? true : custTab === "member" ? c.type === "member" : c.type === "walk_in"
                    );
                    if (filtered.length === 0) {
                      return <p className="text-[11px] text-os-muted">Koi {custTab === "member" ? "member" : custTab === "walk_in" ? "walk-in" : "customer"} found - you can create a walk-in bill by name/phone.</p>;
                    }
                    return (
                      <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-os-line p-1">
                        {filtered.map((c) => (
                          <button
                            key={`${c.id ?? "m"}:${c.memberId ?? ""}`}
                            type="button"
                            onClick={() => {
                              setCustomer(c);
                              setCustResults(null);
                              setCustQuery("");
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-os-raised"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-os-text">{c.name}</span>
                              <span className="block text-[10.5px] text-os-muted">
                                {c.phone ?? "No phone"} · {c.type === "member" ? "Member" : "Walk-in"}
                                {!c.id ? " · (pehli baar store customer banega)" : ""}
                              </span>
                            </span>
                            {c.outstanding > 0 && <span className="text-[11px] font-semibold text-os-warning tabular-nums">{money2(c.outstanding)}</span>}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                {(custTab === "walk_in" || !custResults) && (
                  <div className="grid grid-cols-2 gap-2">
                    <input value={walkName} onChange={(e) => setWalkName(e.target.value)} placeholder="Walk-in naam (optional)" className={inputCls} />
                    <input value={walkPhone} onChange={(e) => setWalkPhone(e.target.value)} placeholder="Phone (optional)" className={inputCls} />
                  </div>
                )}
              </>
            )}
            {customer && pendingInvoices.length > 0 && (() => {
              const sel = pendingInvoices.find((x) => x.invoiceId === linkInvoiceId);
              return (
                <div className="rounded-xl border border-os-line bg-os-raised/40 px-3 py-2">
                  <label className="block text-[10.5px] font-semibold tracking-wide text-os-muted uppercase">
                    Link a membership invoice (combined bill reference)
                  </label>
                  <select
                    value={linkInvoiceId}
                    onChange={(e) => {
                      setLinkInvoiceId(e.target.value);
                      const inv = pendingInvoices.find((x) => x.invoiceId === e.target.value);
                      setLinkPayAmount(inv ? String(inv.remaining) : "");
                    }}
                    className="os-select mt-1 w-full"
                  >
                    <option value="">— Link not do —</option>
                    {pendingInvoices.map((inv) => (
                      <option key={inv.invoiceId} value={inv.invoiceId}>
                        {inv.invoiceNo} — pending {money2(inv.remaining)}
                      </option>
                    ))}
                  </select>
                  {sel && (
                    <div className="mt-2 space-y-2">
                      <p className="text-[10.5px] text-os-muted">
                        Store bill {sel.invoiceNo} ({money2(sel.remaining)} membership due) will be linked. You can collect the membership payment here.
                      </p>
                      <div className="flex items-center gap-1.5">
                        <input
                          value={linkPayAmount}
                          onChange={(e) => setLinkPayAmount(e.target.value)}
                          inputMode="decimal"
                          placeholder="Amount"
                          className="w-24 rounded-md border border-os-line bg-os-surface-inset px-2 py-1 text-[12px] tabular-nums"
                        />
                        <select
                          value={linkPayMode}
                          onChange={(e) => setLinkPayMode(e.target.value as PayRow["mode"])}
                          className="os-select w-24 text-[11px]"
                        >
                          {enabledModes.map((m) => (
                            <option key={m} value={m}>{m === "netbanking" ? "Netbanking" : m === "upi" ? "UPI" : m[0].toUpperCase() + m.slice(1)}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={linkPayBusy}
                          onClick={() => void collectMembership()}
                          className="os-btn os-btn-success os-btn-sm disabled:opacity-50"
                        >
                          {linkPayBusy ? "Collecting…" : "Collect membership"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* cart lines */}
          <div className="max-h-[38vh] overflow-y-auto">
            {lines.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <ShoppingCart className="mx-auto h-6 w-6 text-os-muted" />
                <p className="mt-2 text-[12px] text-os-muted">Cart is empty — left se product click do ya barcode scan do.</p>
              </div>
            ) : (
              <ul className="divide-y divide-os-line/70">
                {lines.map((l) => (
                  <li key={l.key} className="px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-os-text">{l.name}</p>
                        <p className="text-[10.5px] text-os-muted">
                          {money2(l.price)} × {l.qty} · GST {l.gstPercent}% {l.taxInclusive ? "(incl.)" : "(extra)"}
                          {l.stock > 0 && l.qty > l.stock ? <span className="ml-1 font-semibold text-os-warning">· only {l.stock} in stock</span> : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setQty(l.key, Math.round((l.qty - 1) * 1000) / 1000)} className="rounded-md border border-os-line p-1 text-os-secondary hover:bg-os-raised">
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          value={l.qty}
                          onChange={(e) => setQty(l.key, num(e.target.value, 0))}
                          inputMode="decimal"
                          className="w-12 rounded-md border border-os-line bg-os-surface-inset px-1 py-0.5 text-center text-[12px] tabular-nums"
                        />
                        <button type="button" onClick={() => setQty(l.key, l.qty + 1)} className="rounded-md border border-os-line p-1 text-os-secondary hover:bg-os-raised">
                          <Plus className="h-3 w-3" />
                        </button>
                        <button type="button" onClick={() => removeLine(l.key)} className="ml-1 rounded-md p-1 text-os-danger hover:bg-os-danger-soft">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[10.5px] text-os-muted">
                        Disc %
                        <input
                          value={l.discountPercent}
                          onChange={(e) => setLineDisc(l.key, num(e.target.value, 0))}
                          inputMode="decimal"
                          disabled={!canDiscount && actor.role !== "owner" && actor.discountLimit <= 0}
                          className="w-14 rounded-md border border-os-line bg-os-surface-inset px-1.5 py-0.5 text-center text-[11px] tabular-nums disabled:opacity-50"
                        />
                        {l.maxDiscount != null ? <span>(max {l.maxDiscount}%)</span> : null}
                      </label>
                      <span className="text-[12.5px] font-semibold text-os-text tabular-nums">{money2(l.price * l.qty * (1 - l.discountPercent / 100))}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {lines.length > 0 && (
            <div className="space-y-2.5 border-t border-os-line p-3">
              {/* totals */}
              <div className="space-y-1 text-[12px]">
                <Row label="Subtotal" value={money2(totals.gross)} />
                {totals.lineDiscount > 0 && <Row label="Item discount" value={`− ${money2(totals.lineDiscount)}`} />}
                {totals.billDisc > 0 && <Row label="Bill discount" value={`− ${money2(totals.billDisc)}`} />}
                <Row label="Taxable value" value={money2(totals.taxable)} muted />
                <Row label="GST" value={money2(totals.tax)} muted />
                {totals.roundOff !== 0 && <Row label="Round off" value={money2(totals.roundOff)} muted />}
                <div className="flex items-center justify-between border-t border-os-line pt-1.5 text-[15px] font-bold text-os-text">
                  <span>Total</span>
                  <span className="tabular-nums">{money2(totals.total)}</span>
                </div>
              </div>

              {/* bill discount */}
              <div className="flex items-end gap-2">
                <Field label="Bill discount" className="flex-1">
                  <div className="flex gap-1">
                    <select value={billDiscType} onChange={(e) => setBillDiscType(e.target.value as "amount" | "percent")} className="os-select w-20">
                      <option value="amount">₹</option>
                      <option value="percent">%</option>
                    </select>
                    <input value={billDiscValue} onChange={(e) => setBillDiscValue(e.target.value)} inputMode="decimal" placeholder="0" className={inputCls} />
                  </div>
                </Field>
                <Field label="Notes" className="flex-1">
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={inputCls} />
                </Field>
              </div>

              {/* credit notes */}
              {customer && creditNotes.length > 0 && (
                <Field label="Credit note use do">
                  <select value={creditNoteId} onChange={(e) => setCreditNoteId(e.target.value)} className={selectCls}>
                    <option value="">any not</option>
                    {creditNotes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.creditNoteNo} · balance {money2(c.balance)}
                        {c.expiresAt ? ` · exp ${c.expiresAt}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {/* payments */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold tracking-wide text-os-muted uppercase">Payment split</p>
                  <div className="flex gap-1">
                    {enabledModes.slice(0, 3).map((m) => (
                      <button key={m} type="button" onClick={() => quickPay(m)} className="rounded-md border border-os-line px-2 py-0.5 text-[10px] font-semibold text-os-secondary uppercase hover:bg-os-raised">
                        {m} full
                      </button>
                    ))}
                  </div>
                </div>
                {payRows.map((p, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <select
                      value={p.mode}
                      onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, mode: e.target.value as PayRow["mode"] } : x)))}
                      className="os-select w-28"
                    >
                      {enabledModes.map((m) => (
                        <option key={m} value={m}>
                          {m === "netbanking" ? "Netbanking" : m === "upi" ? "UPI" : m[0].toUpperCase() + m.slice(1)}
                        </option>
                      ))}
                    </select>
                    <input value={p.amount} onChange={(e) => setPayAmount(i, e.target.value)} inputMode="decimal" placeholder="Amount" className={inputCls} />
                    <input
                      value={p.reference}
                      onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, reference: e.target.value } : x)))}
                      placeholder="Ref (optional)"
                      className="os-input w-28"
                    />
                    <button type="button" onClick={() => fillRemaining(i)} title="Remaining amount fill" className="os-btn os-btn-secondary os-btn-sm">
                      =
                    </button>
                    {payRows.length > 1 && (
                      <button type="button" onClick={() => setPayRows((prev) => prev.filter((_, idx) => idx !== i))} className="rounded-md p-1 text-os-danger hover:bg-os-danger-soft">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <button type="button" onClick={addPayRow} className="text-[11px] font-semibold text-os-accent hover:underline">
                    + Split payment row
                  </button>
                  <span className="text-[11px] text-os-muted tabular-nums">
                    Paid {money2(payTotal)}
                    {creditApplied > 0 ? ` (incl. credit ${money2(creditApplied)})` : ""}
                  </span>
                </div>
              </div>

              {/* cash change calculator */}
              {(() => {
                const cashInRows = payRows.filter((p) => p.mode === "cash").reduce((s, p) => s + num(p.amount, 0), 0);
                const nonCash = Math.round((payTotal - cashInRows) * 100) / 100;
                const cashNeeded = Math.max(0, Math.round((totals.total - creditApplied - nonCash) * 100) / 100);
                const change = Math.max(0, Math.round((num(cashGiven, 0) - cashInRows) * 100) / 100);
                return (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-os-line bg-os-raised/40 px-2.5 py-2">
                    <label className="text-[10.5px] font-semibold tracking-wide text-os-muted uppercase">
                      Cash given
                      <input
                        value={cashGiven}
                        onChange={(e) => applyCashGiven(e.target.value)}
                        inputMode="decimal"
                        placeholder="0"
                        className="mt-0.5 block w-24 rounded-md border border-os-line bg-os-surface px-2 py-1 text-[12px] tabular-nums"
                      />
                    </label>
                    <div className="text-[10.5px] leading-relaxed text-os-muted">
                      <p>Cash is required: <span className="font-semibold text-os-text tabular-nums">{money2(cashNeeded)}</span></p>
                      <p>Change back: <span className={`font-semibold tabular-nums ${change > 0 ? "text-os-success" : "text-os-muted"}`}>{money2(change)}</span></p>
                    </div>
                  </div>
                );
              })()}

              {/* UPI QR */}
              {payRows.some((p) => p.mode === "upi") && (settings.upiQrUrl || settings.upiId) && (
                <div className="flex items-center gap-3 rounded-xl border border-os-line bg-os-raised/40 p-2">
                  {settings.upiQrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={settings.upiQrUrl} alt="UPI QR" className="h-20 w-20 rounded bg-white object-contain p-1" />
                  ) : null}
                  <div className="min-w-0 text-[10.5px] text-os-muted">
                    <p className="font-semibold text-os-secondary">UPI se payment lo</p>
                    {settings.upiId && <p className="truncate">{settings.upiId}</p>}
                    <p>
                      Amount:{" "}
                      <span className="font-semibold text-os-text tabular-nums">
                        {money2(payRows.filter((p) => p.mode === "upi").reduce((s, p) => s + num(p.amount, 0), 0))}
                      </span>
                    </p>
                  </div>
                </div>
              )}

              {due > 0 && (
                <div className="rounded-xl border border-os-warning/30 bg-os-warning-soft px-3 py-2">
                  <div className="flex items-center justify-between text-[12.5px] font-semibold text-os-warning">
                    <span>Udhaar / Due</span>
                    <span className="tabular-nums">{money2(due)}</span>
                  </div>
                  {customer ? (
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="text-[10.5px] text-os-muted">Due date</span>
                      <input type="date" value={dueDate} min={todayInput()} onChange={(e) => setDueDate(e.target.value)} className="os-input w-40" />
                      <span className="text-[10.5px] text-os-muted">
                        {customer.creditLimit > 0 ? `Limit ${money2(customer.creditLimit)}` : "Credit limit not set - cannot save"}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[10.5px] text-os-muted">Udhaar for upar se customer/member select.</p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Btn variant="success" size="md" className="flex-1 justify-center" disabled={r.busy} onClick={() => void submitCheckout()}>
                  {r.busy ? "Saving…" : `Charge ${money2(totals.total)}`}
                </Btn>
                <Btn variant="secondary" size="md" disabled={r.busy} onClick={() => void holdBill()}>
                  <PauseCircle className="h-4 w-4" /> Hold
                </Btn>
                <Btn variant="ghost" size="md" disabled={r.busy} onClick={clearCart}>
                  Clear
                </Btn>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* variant picker (flavour / size chips popup) */}
      {variantPick && (
        <VariantPickerModal
          product={variantPick}
          onClose={() => setVariantPick(null)}
          onAdd={(v) => {
            addProduct(variantPick, v);
            setVariantPick(null);
          }}
        />
      )}
      {/* held bills */}
      <Modal open={heldOpen} title="Held bills" onClose={() => setHeldOpen(false)} wide>
        {held.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-os-muted">No held bills.</p>
        ) : (
          <ul className="space-y-2">
            {held.map((h) => {
              const c = (h.cartJson ?? {}) as Partial<HeldCart>;
              const count = Array.isArray(c.lines) ? c.lines.length : 0;
              return (
                <li key={h.id} className="flex items-center justify-between gap-2 rounded-xl border border-os-line px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-semibold text-os-text">{h.label ?? "Held bill"}</p>
                    <p className="text-[10.5px] text-os-muted">
                      {count} items · {new Date(h.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" })}
                      {c.customer ? ` · ${c.customer.name}` : c.walkName ? ` · ${c.walkName}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Btn variant="primary" onClick={() => restoreHeld(h)}>
                      Resume
                    </Btn>
                    <Btn variant="danger" onClick={() => void removeHeld(h.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Modal>
      <Modal open={camOpen} onClose={() => setCamOpen(false)} title="Scan Product Barcode">
        <div className="space-y-3">
          {camError ? (
            <div className="space-y-2">
              <p className="rounded-xl border border-os-danger/30 bg-os-danger-soft px-3 py-2 text-xs text-os-danger">{camError}</p>
              <div className="flex gap-2">
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCamOpen(false);
                      void handleScan();
                    }
                  }}
                  placeholder="Type or paste barcode and press Enter…"
                  className="os-input flex-1"
                  autoFocus
                />
                <Btn
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setCamOpen(false);
                    void handleScan();
                  }}
                >
                  Add
                </Btn>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-os-line bg-black">
              <video ref={videoRef} playsInline muted className="h-64 w-full object-cover" />
            </div>
          )}
          <p className="text-[11px] text-os-muted">Point your camera at the product barcode — it will auto-add to the bill.</p>
        </div>
      </Modal>
      <Modal open={camOpen} onClose={() => setCamOpen(false)} title="Scan Product Barcode">
        <div className="space-y-3">
          {camError ? (
            <div className="space-y-2">
              <p className="rounded-xl border border-os-danger/30 bg-os-danger-soft px-3 py-2 text-xs text-os-danger">{camError}</p>
              <div className="flex gap-2">
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setCamOpen(false);
                      void handleScan();
                    }
                  }}
                  placeholder="Type or paste barcode and press Enter…"
                  className="os-input flex-1"
                  autoFocus
                />
                <Btn
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setCamOpen(false);
                    void handleScan();
                  }}
                >
                  Add
                </Btn>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-os-line bg-black">
              <video ref={videoRef} playsInline muted className="h-64 w-full object-cover" />
            </div>
          )}
          <p className="text-[11px] text-os-muted">Point your camera at the product barcode — it will auto-add to the bill.</p>
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${muted ? "text-[11.5px] text-os-muted" : "text-os-secondary"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** POS popup: pick flavour / size chips for a variant product, then add to bill. */
function VariantPickerModal({
  product,
  onClose,
  onAdd,
}: {
  product: PosCatalogItem;
  onClose: () => void;
  onAdd: (variant: PosCatalogVariant) => void;
}) {
  const variants = product.variants;
  const { flavours, sizes } = useMemo(() => uniqueChips(variants), [variants]);
  const first = variants[0] ?? null;
  const [flavour, setFlavour] = useState<string | null>(first?.flavour ?? null);
  const [size, setSize] = useState<string | null>(first?.size ?? null);
  const v = pickVariant(variants, flavour, size);

  function chooseFlavour(fl: string) {
    const match = variants.find((x) => x.flavour === fl && (size ? x.size === size : true)) ?? variants.find((x) => x.flavour === fl);
    setFlavour(fl);
    if (match?.size) setSize(match.size);
  }
  function chooseSize(sz: string) {
    const match = variants.find((x) => x.size === sz && (flavour ? x.flavour === flavour : true)) ?? variants.find((x) => x.size === sz);
    setSize(sz);
    if (match?.flavour) setFlavour(match.flavour);
  }

  const chipCls = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
      active ? "border-blue-400 bg-blue-500/15 text-blue-300" : "border-os-line bg-os-raised text-os-secondary hover:border-blue-400/50"
    }`;

  return (
    <Modal open title={`Variant choose do — ${product.name}`} onClose={onClose}>
      <div className="space-y-3">
        {product.brandName && <p className="text-[10.5px] font-semibold tracking-wide text-os-muted uppercase">{product.brandName}</p>}
        {flavours.length > 0 && (
          <div>
            <p className="mb-1.5 text-[10px] font-semibold tracking-wide text-os-muted uppercase">Flavour</p>
            <div className="flex flex-wrap gap-1.5">
              {flavours.map((fl) => (
                <button key={fl} type="button" onClick={() => chooseFlavour(fl)} className={chipCls(flavour === fl)}>
                  {fl}
                </button>
              ))}
            </div>
          </div>
        )}
        {sizes.length > 0 && (
          <div>
            <p className="mb-1.5 text-[10px] font-semibold tracking-wide text-os-muted uppercase">Size</p>
            <div className="flex flex-wrap gap-1.5">
              {sizes.map((sz) => (
                <button key={sz} type="button" onClick={() => chooseSize(sz)} className={chipCls(size === sz)}>
                  {sz}
                </button>
              ))}
            </div>
          </div>
        )}
        {v ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-os-line bg-os-raised/40 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold text-os-text">{v.name}</p>
              <p className={`text-[10.5px] font-semibold ${v.stock <= 0 ? "text-os-danger" : "text-os-success"}`}>
                {v.stock <= 0 ? "Out of stock" : `Stock ${v.stock}`}
                {v.barcode ? <span className="ml-1 font-normal text-os-muted">· {v.barcode}</span> : null}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[15px] font-bold tabular-nums text-os-text">{formatINR(v.price)}</p>
              {v.mrp > v.price && <p className="text-[10.5px] tabular-nums text-os-muted line-through">{formatINR(v.mrp)}</p>}
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-os-line px-3 py-3 text-center text-[12px] text-os-danger">
            This flavour + size combination is not available.
          </p>
        )}
        <Btn variant="primary" size="md" className="w-full justify-center" disabled={!v || v.stock <= 0} onClick={() => v && onAdd(v)}>
          {v ? (v.stock <= 0 ? "Out of stock" : `Add to bill — ${formatINR(v.price)}`) : "Variant choose do"}
        </Btn>
      </div>
    </Modal>
  );
}