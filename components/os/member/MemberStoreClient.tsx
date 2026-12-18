"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Heart,
  Minus,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Upload,
  X,
  XCircle,
} from "lucide-react";

/* ------------------------------ types ------------------------------ */

type Variant = { id: string; name: string; price: number; mrp: number; stock: number };
type StoreProduct = {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  mrp: number;
  sellingPrice: number;
  memberPrice: number | null;
  gstPercent: number;
  stock: number;
  categoryName: string | null;
  brandName: string | null;
  hasVariants: boolean;
  variants: Variant[];
  wished: boolean;
  notifyRequested: boolean;
  freeWithPlan?: boolean;
  ratingAvg: number | null;
  ratingCount: number;
};
type ReviewRow = { id: string; name: string; rating: number; comment: string | null; createdAt: string };
type OrderItem = { id: string; productId: string; variantId: string | null; name: string; variantName: string | null; qty: number; price: number; tax: number; lineTotal: number };
type OrderPayment = { id: string; amount: number; utr: string | null; paidAt: string | null; proofUrl: string | null; proofType: string; status: string; note: string | null; createdAt: string };
type OrderHistory = { status: string; note: string | null; createdAt: string };
type MemberOrder = {
  id: string;
  orderNo: string;
  status: string;
  paymentStatus: string;
  fulfillmentType: string;
  deliveryAddress: string | null;
  deliveryCharge: number;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountPaid: number;
  pickupCode: string | null;
  note: string | null;
  adminNote: string | null;
  rejectionReason: string | null;
  reservedUntil: string | null;
  invoiceNo: string | null;
  createdAt: string;
  confirmedAt: string | null;
  readyAt: string | null;
  completedAt: string | null;
  items: OrderItem[];
  payments: OrderPayment[];
  history: OrderHistory[];
};

type CartLine = {
  key: string;
  productId: string;
  variantId: string | null;
  name: string;
  variantName: string | null;
  price: number;
  qty: number;
  maxStock: number;
};

const CART_KEY = "freak-gym-cart-v1";
type StoreTab = "products" | "cart" | "orders" | "wishlist";

/* ----------------------- online gateway (Razorpay) ----------------------- */

type RazorpayInstance = { open: () => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}
const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Checkout failed to load")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Checkout failed to load"));
    document.body.appendChild(script);
  });
}

const STEPS = [
  { id: "payment_pending", label: "Order placed" },
  { id: "payment_submitted", label: "Payment submitted" },
  { id: "confirmed", label: "Confirmed" },
  { id: "ready_for_pickup", label: "Ready" },
  { id: "completed", label: "Completed" },
];

function stepIndex(status: string): number {
  if (status === "need_correction") return 1;
  const i = STEPS.findIndex((s) => s.id === status);
  return i < 0 ? 0 : i;
}

function statusMeta(status: string): { label: string; cls: string; icon: React.ReactNode } {
  const base = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold";
  switch (status) {
    case "confirmed":
    case "ready_for_pickup":
    case "completed":
      return { label: status.replace(/_/g, " "), cls: `${base} bg-emerald-500/15 text-emerald-400`, icon: <CheckCircle2 className="h-3 w-3" /> };
    case "rejected":
    case "cancelled":
      return { label: status, cls: `${base} bg-rose-500/15 text-rose-400`, icon: <XCircle className="h-3 w-3" /> };
    case "need_correction":
      return { label: "Need correction", cls: `${base} bg-amber-500/15 text-amber-300`, icon: <Clock className="h-3 w-3" /> };
    case "payment_submitted":
      return { label: "Payment submitted", cls: `${base} bg-sky-500/15 text-sky-300`, icon: <Clock className="h-3 w-3" /> };
    default:
      return { label: "Payment pending", cls: `${base} bg-amber-500/15 text-amber-300`, icon: <Clock className="h-3 w-3" /> };
  }
}

function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as CartLine[]).filter((l) => l && l.productId && l.qty > 0) : [];
  } catch {
    return [];
  }
}

export default function MemberStoreClient({
  initialTab = "products",
}: {
  initialTab?: StoreTab;
}) {
  const [tab, setTab] = useState<StoreTab>(initialTab);
  const [items, setItems] = useState<StoreProduct[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [payment, setPayment] = useState<{ storeName: string; upiId: string; upiQrUrl: string }>({ storeName: "Gym Store", upiId: "", upiQrUrl: "" });
  const [orders, setOrders] = useState<MemberOrder[]>([]);
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [sort, setSort] = useState("name");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // cart
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartReady, setCartReady] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderNote, setOrderNote] = useState("");
  const [fulfillment, setFulfillment] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [loyalty, setLoyalty] = useState<{ enabled: boolean; balance: number; pointsPerRupee: number }>({ enabled: false, balance: 0, pointsPerRupee: 0 });
  const [account, setAccount] = useState<{ allowDue: boolean; creditLimit: number; used: number; available: number | null }>({ allowDue: false, creditLimit: 0, used: 0, available: null });
  const [payMethod, setPayMethod] = useState<"upi" | "due">("upi");
  const [redeemInput, setRedeemInput] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  // product detail
  const [viewProduct, setViewProduct] = useState<StoreProduct | null>(null);
  const [selVariant, setSelVariant] = useState<string>("");
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<{ avg: number | null; count: number; items: ReviewRow[] }>({ avg: null, count: 0, items: [] });
  const [reviewTarget, setReviewTarget] = useState<{ productId: string; orderId: string; name: string } | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // payment modal
  const [payOrder, setPayOrder] = useState<{ id: string; orderNo: string; total: number } | null>(null);
  const [proofDataUrl, setProofDataUrl] = useState("");
  const [proofIsPdf, setProofIsPdf] = useState(false);
  const [utr, setUtr] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [payNote, setPayNote] = useState("");
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    setCart(loadCart());
    setCartReady(true);
  }, []);
  useEffect(() => {
    if (!cartReady) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* ignore */
    }
  }, [cart, cartReady]);

  const loadCatalog = useCallback(async () => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (categoryId) sp.set("categoryId", categoryId);
    if (brandId) sp.set("brandId", brandId);
    if (sort) sp.set("sort", sort);
    const res = await fetch(`/api/v1/member/store/catalog?${sp.toString()}`);
    if (!res.ok) throw new Error("Catalog failed to load");
    const d = (await res.json()) as {
      items?: StoreProduct[];
      categories?: { id: string; name: string }[];
      brands?: { id: string; name: string }[];
      payment?: { storeName: string; upiId: string; upiQrUrl: string };
      loyalty?: { enabled: boolean; balance: number; pointsPerRupee: number };
      account?: { allowDue: boolean; creditLimit: number; used: number; available: number | null };
    };
    setItems(d.items ?? []);
    setCategories(d.categories ?? []);
    setBrands(d.brands ?? []);
    if (d.payment) setPayment(d.payment);
    if (d.loyalty) setLoyalty(d.loyalty);
    if (d.account) setAccount(d.account);
  }, [q, categoryId, brandId, sort]);

  const loadOrders = useCallback(async () => {
    const res = await fetch("/api/v1/member/store/orders");
    if (!res.ok) return;
    const d = (await res.json()) as { items?: MemberOrder[] };
    setOrders(d.items ?? []);
  }, []);

  useEffect(() => {
    setLoading(true);
    loadCatalog()
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Catalog failed to load"))
      .finally(() => setLoading(false));
  }, [loadCatalog]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const cartTotal = useMemo(() => Math.round(cart.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100, [cart]);

  function addToCart(p: StoreProduct, variant: Variant | null, count: number) {
    setError(null);
    const maxStock = variant ? variant.stock : p.stock;
    if (maxStock <= 0) return setError("This item is out of stock.");
    const price = p.freeWithPlan ? 0 : variant ? variant.price : p.memberPrice ?? p.sellingPrice;
    const key = `${p.id}:${variant?.id ?? ""}`;
    setCart((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, qty: Math.min(maxStock, l.qty + count), maxStock } : l));
      }
      return [...prev, { key, productId: p.id, variantId: variant?.id ?? null, name: p.name, variantName: variant?.name ?? null, price, qty: Math.min(maxStock, count), maxStock }];
    });
    setNote(`${p.name}${variant ? ` - ${variant.name}` : ""} added to cart`);
    setViewProduct(null);
  }

  function setLineQty(key: string, next: number) {
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(l.maxStock, next)) } : l)));
  }

  async function placeOrder() {
    if (!cart.length) return;
    setPlacing(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/member/store/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.productId, variantId: l.variantId, qty: l.qty })),
          note: orderNote || null,
          fulfillmentType: fulfillment,
          deliveryAddress: fulfillment === "delivery" ? deliveryAddress.trim() || null : null,
          couponCode: appliedCoupon?.code ?? null,
          redeemPoints: Number(redeemInput) || 0,
          payLater: payMethod === "due",
        }),
      });
      const d = (await res.json()) as { ok?: boolean; message?: string; order?: { id: string; orderNo: string; total: number } };
      if (!res.ok || !d.order) throw new Error(d.message ?? "Order could not be placed");
      setCart([]);
      setCheckoutOpen(false);
      setOrderNote("");
      setCouponInput("");
      setAppliedCoupon(null);
      setCouponError(null);
      setRedeemInput("");
      await loadOrders();
      setTab("orders");
      if (payMethod === "due") {
        setNote("Order added to your account. Admin will confirm it - amount will show in your store dues.");
      } else {
        openPayment(d.order);
      }
      setPayMethod("upi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Order could not be placed");
    } finally {
      setPlacing(false);
    }
  }

  async function applyCoupon() {
    if (!couponInput.trim()) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const res = await fetch("/api/v1/member/store/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput.trim(), amount: cartTotal }),
      });
      const d = (await res.json()) as { code?: string; discount?: number; message?: string };
      if (!res.ok) throw new Error(d.message ?? "Coupon could not be applied");
      setAppliedCoupon({ code: d.code ?? couponInput.trim().toUpperCase(), discount: Number(d.discount ?? 0) });
    } catch (e) {
      setAppliedCoupon(null);
      setCouponError(e instanceof Error ? e.message : "Coupon could not be applied");
    } finally {
      setCouponBusy(false);
    }
  }

  function openPayment(o: { id: string; orderNo: string; total: number }) {
    setPayOrder(o);
    setProofDataUrl("");
    setProofIsPdf(false);
    setUtr("");
    setPaidAmount(String(o.total));
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setPaidAt(now.toISOString().slice(0, 16));
    setPayNote("");
    setPayError(null);
  }

  async function handleProof(file: File) {
    setPayError(null);
    if (file.size > 4 * 1024 * 1024) return setPayError("File must be 4 MB or smaller.");
    if (file.type === "application/pdf") {
      const reader = new FileReader();
      reader.onload = () => {
        setProofDataUrl(String(reader.result));
        setProofIsPdf(true);
      };
      reader.readAsDataURL(file);
      return;
    }
    if (!file.type.startsWith("image/")) return setPayError("Upload an image or PDF only.");
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setProofDataUrl(canvas.toDataURL("image/jpeg", 0.8));
      setProofIsPdf(false);
    } catch {
      setPayError("Could not read the screenshot - upload JPG/PNG/PDF.");
    }
  }

  async function payOnline() {
    if (!payOrder) return;
    setPayBusy(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/v1/member/store/orders/${payOrder.id}/pay`, { method: "POST" });
      const d = (await res.json().catch(() => null)) as
        | { data?: { orderId: string; amount: number; currency: string; key: string; orderNo: string }; message?: string; error?: string }
        | null;
      if (!res.ok || !d?.data) throw new Error(d?.message ?? d?.error ?? "Could not start payment");
      const rz = d.data;
      await loadCheckout();
      if (!window.Razorpay) throw new Error("Payment gateway unavailable");
      const checkout = new window.Razorpay({
        key: rz.key,
        order_id: rz.orderId,
        amount: rz.amount,
        currency: rz.currency,
        name: payment.storeName || "THE FREAK GYM",
        description: `Store order ${rz.orderNo}`,
        theme: { color: "#0a8cff" },
        modal: { ondismiss: () => setPayBusy(false) },
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const vr = await fetch(`/api/v1/member/store/orders/${payOrder.id}/pay/verify`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
              }),
            });
            const vj = (await vr.json().catch(() => null)) as { data?: { ok?: boolean }; message?: string; error?: string } | null;
            if (!vr.ok) throw new Error(vj?.message ?? vj?.error ?? "Payment could not be confirmed");
            setPayOrder(null);
            setNote("Online payment received. Admin will confirm your order.");
            await loadOrders();
          } catch (e) {
            setPayError(
              e instanceof Error
                ? `${e.message}. If money was debited, contact reception with your receipt.`
                : "Payment could not be confirmed"
            );
          } finally {
            setPayBusy(false);
          }
        },
      });
      checkout.open();
    } catch (e) {
      setPayBusy(false);
      setPayError(e instanceof Error ? e.message : "Could not start payment");
    }
  }

  async function submitProof() {    if (!payOrder) return;
    if (!proofDataUrl) return setPayError("Upload a payment screenshot / PDF.");
    if (!utr.trim()) return setPayError("Enter the UTR / Transaction ID.");
    setPayBusy(true);
    setPayError(null);
    try {
      const res = await fetch(`/api/v1/member/store/orders/${payOrder.id}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          utr: utr.trim(),
          amount: Number(paidAmount || payOrder.total),
          paidAt: paidAt ? new Date(paidAt).toISOString() : null,
          proofDataUrl,
          note: payNote || null,
        }),
      });
      const d = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(d.message ?? "Payment proof could not be submitted");
      setPayOrder(null);
      setNote("Payment proof submitted. Admin will verify and confirm your order.");
      await loadOrders();
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Payment proof could not be submitted");
    } finally {
      setPayBusy(false);
    }
  }

  async function cancelOrder(id: string) {
    if (!window.confirm("Cancel this order? The reserved stock will be released.")) return;
    const res = await fetch(`/api/v1/member/store/orders/${id}/cancel`, { method: "POST" });
    const d = (await res.json()) as { message?: string };
    if (!res.ok) return setError(d.message ?? "Order could not be cancelled");
    setNote("Order cancelled.");
    await loadOrders();
  }

  function reorder(o: MemberOrder) {
    const lines: CartLine[] = [];
    for (const it of o.items) {
      const p = items.find((x) => x.id === it.productId);
      if (!p) continue;
      const v = it.variantId ? p.variants.find((x) => x.id === it.variantId) : null;
      const maxStock = v ? v.stock : p.stock;
      if (maxStock <= 0) continue;
      lines.push({
        key: `${it.productId}:${it.variantId ?? ""}`,
        productId: it.productId,
        variantId: it.variantId,
        name: it.name,
        variantName: it.variantName,
        price: v ? v.price : p.memberPrice ?? p.sellingPrice,
        qty: Math.min(it.qty, maxStock),
        maxStock,
      });
    }
    if (!lines.length) return setError("These items are no longer available.");
    setCart(lines);
    setTab("cart");
  }

  async function toggleWish(p: StoreProduct) {
    const res = await fetch("/api/v1/member/store/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: p.id }),
    });
    const d = (await res.json()) as { wished?: boolean; message?: string };
    if (!res.ok) return setError(d.message ?? "Wishlist could not be updated");
    setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, wished: !!d.wished } : x)));
    setViewProduct((v) => (v && v.id === p.id ? { ...v, wished: !!d.wished } : v));
  }

  async function toggleNotify(p: StoreProduct) {
    const res = await fetch("/api/v1/member/store/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: p.id }),
    });
    const d = (await res.json()) as { notify?: boolean; message?: string };
    if (!res.ok) return setError(d.message ?? "Notify request could not be saved");
    setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, notifyRequested: !!d.notify } : x)));
    setViewProduct((v) => (v && v.id === p.id ? { ...v, notifyRequested: !!d.notify } : v));
    setNote(d.notify ? "We will notify you when it is back in stock." : "Notify request removed.");
  }

  async function loadReviews(productId: string) {
    const res = await fetch(`/api/v1/member/store/reviews?productId=${productId}`);
    if (!res.ok) return;
    setReviews((await res.json()) as { avg: number | null; count: number; items: ReviewRow[] });
  }

  async function submitReview() {
    if (!reviewTarget) return;
    setReviewBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/member/store/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: reviewTarget.productId,
          orderId: reviewTarget.orderId,
          rating: reviewStars,
          comment: reviewText || null,
        }),
      });
      const d = (await res.json()) as { message?: string };
      if (!res.ok) throw new Error(d.message ?? "Review could not be saved");
      setNote("Review submitted. Thank you!");
      setReviewTarget(null);
      setReviewText("");
      setReviewStars(5);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review could not be saved");
    } finally {
      setReviewBusy(false);
    }
  }

  function stars(n: number) {
    return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
  }

  const selectedVariant = viewProduct?.variants.find((v) => v.id === selVariant) ?? null;
  const maxQty = selectedVariant ? selectedVariant.stock : viewProduct?.stock ?? 1;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-os-text">
            {tab === "cart" ? "Cart" : tab === "orders" ? "My Orders" : tab === "wishlist" ? "Wishlist" : "Gym Store"}
          </h1>
          <p className="text-xs text-os-muted">
            {tab === "cart"
              ? "Review your items and place the order."
              : tab === "orders"
                ? "Your store orders, payments and pickup codes."
                : tab === "wishlist"
                  ? "Saved products - buy them any time."
                  : "Supplements, shakers & gear - order, pay via UPI, pick up at the gym."}
          </p>
        </div>
        {tab === "products" && (
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search products…"
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text sm:w-64"
          />
        )}
      </div>

      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{error}</p>}
      {note && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <span>{note}</span>
          <button type="button" onClick={() => setNote(null)}><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* ------------------------------- products ------------------------------- */}
      {tab === "products" && (
        <>
          <div className="flex flex-wrap gap-2">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-8 rounded-lg border border-os-line bg-os-inset px-2 text-[11px] text-os-text">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="h-8 rounded-lg border border-os-line bg-os-inset px-2 text-[11px] text-os-text">
              <option value="">All brands</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 rounded-lg border border-os-line bg-os-inset px-2 text-[11px] text-os-text">
              <option value="name">Sort: Name</option>
              <option value="price_asc">Price: Low → High</option>
              <option value="price_desc">Price: High → Low</option>
              <option value="new">Newest</option>
            </select>
          </div>
          {loading ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">Loading store catalog…</div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
              <ShoppingBag className="mx-auto mb-2 h-8 w-8 text-os-muted/60" /> No products available right now.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((p) => (
                <div key={p.id} className="flex flex-col justify-between rounded-2xl border border-os-line bg-os-surface p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-os-accent/10 text-os-accent"><Package className="h-4 w-4" /></span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void toggleWish(p)}
                          aria-label={p.wished ? "Remove from wishlist" : "Add to wishlist"}
                          className={`rounded-lg border p-1.5 transition ${p.wished ? "border-rose-500/40 bg-rose-500/10 text-rose-400" : "border-os-line text-os-muted hover:text-rose-400"}`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${p.wished ? "fill-current" : ""}`} />
                        </button>
                        {p.stock > 0 ? (
                          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">In stock ({Math.floor(p.stock)})</span>
                        ) : (
                          <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-400">Out of stock</span>
                        )}
                      </div>
                    </div>
                    <h2 className="mt-3 text-sm font-semibold text-os-text">{p.name}</h2>
                    <p className="mt-0.5 text-[11px] text-os-muted">{[p.brandName, p.categoryName].filter(Boolean).join(" · ") || "Supplement"}</p>
                    {p.ratingCount > 0 && (
                      <p className="mt-1 text-[10.5px] text-amber-400">
                        {stars(Math.round(p.ratingAvg ?? 0))} <span className="text-os-muted">({p.ratingCount})</span>
                      </p>
                    )}
                    {p.description && <p className="mt-2 line-clamp-2 text-[11.5px] text-os-secondary">{p.description}</p>}
                    {p.hasVariants && <p className="mt-1 text-[10px] text-os-muted">{p.variants.length} flavour/size options</p>}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-os-line pt-3">
                    <div>
                      {p.freeWithPlan ? (
                        <span className="text-base font-bold text-emerald-400">
                          FREE <span className="rounded bg-emerald-500/10 px-1 text-[9px] font-semibold">WITH PLAN</span>
                        </span>
                      ) : (
                        <>
                          <span className="text-base font-bold text-os-text">₹{p.memberPrice ?? p.sellingPrice}</span>
                          {p.mrp > (p.memberPrice ?? p.sellingPrice) && <span className="ml-1.5 text-[11px] text-os-muted line-through">₹{p.mrp}</span>}
                          {p.memberPrice != null && <span className="ml-1 rounded bg-emerald-500/10 px-1 text-[9px] font-semibold text-emerald-400">MEMBER</span>}
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setViewProduct(p);
                        setSelVariant(p.variants[0]?.id ?? "");
                        setQty(1);
                        setReviews({ avg: null, count: 0, items: [] });
                        void loadReviews(p.id);
                      }}
                      className="rounded-lg bg-os-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-os-accent-strong"
                    >
                      {p.stock > 0 ? "View / Buy" : p.notifyRequested ? "Notified ✓" : "Notify me"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* --------------------------------- cart --------------------------------- */}
      {tab === "cart" && (
        <div className="rounded-2xl border border-os-line bg-os-surface p-4">
          {cart.length === 0 ? (
            <p className="p-6 text-center text-xs text-os-muted">Cart is empty - add items from the Products tab.</p>
          ) : (
            <>
              <div className="divide-y divide-os-line/70">
                {cart.map((l) => (
                  <div key={l.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-sm font-semibold text-os-text">{l.name}{l.variantName ? ` - ${l.variantName}` : ""}</p>
                      <p className="text-[11px] text-os-muted">₹{l.price} × {l.qty} = ₹{Math.round(l.price * l.qty * 100) / 100} · max {l.maxStock}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setLineQty(l.key, l.qty - 1)} className="rounded-lg border border-os-line p-1.5 text-os-muted hover:text-os-text"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-8 text-center text-xs font-semibold text-os-text">{l.qty}</span>
                      <button type="button" onClick={() => setLineQty(l.key, l.qty + 1)} className="rounded-lg border border-os-line p-1.5 text-os-muted hover:text-os-text"><Plus className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setCart((prev) => prev.filter((x) => x.key !== l.key))} className="ml-1 rounded-lg border border-rose-500/30 p-1.5 text-rose-400"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-os-line pt-3">
                <div>
                  <p className="text-xs text-os-muted">Items total (GST is added on the invoice)</p>
                  <p className="text-lg font-bold text-os-text">₹{cartTotal}</p>
                </div>
                <button type="button" onClick={() => setCheckoutOpen(true)} className="rounded-xl bg-os-accent px-4 py-2.5 text-xs font-bold text-white hover:bg-os-accent-strong">
                  Proceed to Checkout
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* -------------------------------- orders -------------------------------- */}
      {tab === "orders" && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">No orders yet.</div>
          ) : (
            orders.map((o) => {
              const meta = statusMeta(o.status);
              const idx = stepIndex(o.status);
              const latestPay = o.payments[0];
              return (
                <div key={o.id} className="rounded-2xl border border-os-line bg-os-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-os-text">{o.orderNo}</p>
                      <p className="text-[11px] text-os-muted">{new Date(o.createdAt).toLocaleString("en-IN")}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-os-text">₹{o.total}</span>
                      <span className={meta.cls}>{meta.icon}{meta.label}</span>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-os-line/70 bg-os-inset/40 px-3 py-2 text-[11.5px] text-os-secondary">
                    {o.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between gap-2">
                        <span>{it.name}{it.variantName ? ` - ${it.variantName}` : ""} × {it.qty}</span>
                        <span className="flex items-center gap-2 tabular-nums">
                          ₹{it.lineTotal}
                          {o.status === "completed" && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget({ productId: it.productId, orderId: o.id, name: it.name });
                                setReviewStars(5);
                                setReviewText("");
                              }}
                              className="text-[10px] font-semibold text-os-accent hover:underline"
                            >
                              Rate
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                  {o.fulfillmentType === "delivery" && o.deliveryAddress && (
                    <p className="mt-1 text-[11px] text-os-muted">Delivery: {o.deliveryAddress}</p>
                  )}

                  {!["rejected", "cancelled"].includes(o.status) && (
                    <div className="mt-3 flex flex-wrap items-center gap-1">
                      {STEPS.map((s, i) => (
                        <div key={s.id} className="flex items-center gap-1">
                          <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${i <= idx ? "bg-emerald-500/15 text-emerald-400" : "bg-os-inset text-os-muted"}`}>{s.label}</span>
                          {i < STEPS.length - 1 && <span className={`h-px w-3 ${i < idx ? "bg-emerald-500/50" : "bg-os-line"}`} />}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-os-muted">
                    {latestPay?.utr ? <span>UTR: <span className="font-mono">{latestPay.utr}</span></span> : null}
                    {o.pickupCode ? <span>Pickup code: <span className="font-mono text-sm font-bold text-os-text">{o.pickupCode}</span></span> : null}
                    {o.invoiceNo ? <span>Invoice: {o.invoiceNo}</span> : null}
                    {o.rejectionReason ? <span className="text-os-danger">{o.rejectionReason}</span> : null}
                    {o.adminNote ? <span className="text-os-warning">{o.adminNote}</span> : null}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {o.status === "payment_pending" && (
                      <>
                        <button type="button" onClick={() => openPayment({ id: o.id, orderNo: o.orderNo, total: o.total })} className="rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-white">Pay now</button>
                        <button type="button" onClick={() => void cancelOrder(o.id)} className="rounded-lg border border-os-line px-3 py-1.5 text-[11px] text-os-muted hover:text-os-danger">Cancel order</button>
                      </>
                    )}
                    {o.status === "need_correction" && (
                      <button type="button" onClick={() => openPayment({ id: o.id, orderNo: o.orderNo, total: o.total })} className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-semibold text-black">Re-upload proof</button>
                    )}
                    {(o.status === "confirmed" || o.status === "ready_for_pickup" || o.status === "completed") && o.invoiceNo && (
                      <a href={`/api/v1/member/store/orders/${o.id}/invoice`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-os-line px-3 py-1.5 text-[11px] text-os-text hover:border-os-accent/50">
                        <FileText className="h-3 w-3" /> Invoice PDF
                      </a>
                    )}
                    {latestPay?.proofUrl && (
                      <a href={latestPay.proofUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-os-line px-3 py-1.5 text-[11px] text-os-muted hover:text-os-text">View proof</a>
                    )}
                    {(o.status === "completed" || o.status === "rejected" || o.status === "cancelled") && (
                      <button type="button" onClick={() => reorder(o)} className="inline-flex items-center gap-1 rounded-lg border border-os-line px-3 py-1.5 text-[11px] text-os-text hover:border-os-accent/50">
                        <RotateCcw className="h-3 w-3" /> Reorder
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* -------------------------------- wishlist -------------------------------- */}
      {tab === "wishlist" && (
        <div className="space-y-2">
          {items.filter((p) => p.wished).length === 0 ? (
            <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
              No saved items yet - tap the heart on any product to save it here.
            </div>
          ) : (
            items
              .filter((p) => p.wished)
              .map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-os-line bg-os-surface p-4">
                  <div>
                    <p className="text-sm font-semibold text-os-text">{p.name}</p>
                    <p className="text-[11px] text-os-muted">
                      {p.hasVariants ? `${p.variants.length} flavour/size options` : p.unit} ·{" "}
                      {p.stock > 0 ? `In stock (${p.stock})` : "Out of stock"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-os-text">₹{p.memberPrice ?? p.sellingPrice}</span>
                    <button
                      type="button"
                      onClick={() => void toggleWish(p)}
                      aria-label="Remove from wishlist"
                      className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-1.5 text-rose-400"
                    >
                      <Heart className="h-3.5 w-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewProduct(p);
                        setSelVariant(p.variants[0]?.id ?? "");
                        setQty(1);
                        setReviews({ avg: null, count: 0, items: [] });
                        void loadReviews(p.id);
                      }}
                      className="rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-white"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))
          )}
        </div>
      )}

      {/* --------------------------- product detail modal --------------------------- */}
      {viewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setViewProduct(null)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-os-line bg-os-surface p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-os-text">{viewProduct.name}</h3>
                <p className="text-[11px] text-os-muted">{[viewProduct.brandName, viewProduct.categoryName].filter(Boolean).join(" · ")}</p>
                {reviews.count > 0 && (
                  <p className="mt-1 text-[10.5px] text-amber-400">
                    {stars(Math.round(reviews.avg ?? 0))} <span className="text-os-muted">{reviews.avg} ({reviews.count} reviews)</span>
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleWish(viewProduct)}
                  className={`rounded-lg border p-1.5 ${viewProduct.wished ? "border-rose-500/40 bg-rose-500/10 text-rose-400" : "border-os-line text-os-muted"}`}
                >
                  <Heart className={`h-3.5 w-3.5 ${viewProduct.wished ? "fill-current" : ""}`} />
                </button>
                <button type="button" onClick={() => setViewProduct(null)} className="text-os-muted hover:text-os-text"><X className="h-4 w-4" /></button>
              </div>
            </div>
            {viewProduct.description && <p className="text-[11.5px] text-os-secondary">{viewProduct.description}</p>}
            {viewProduct.hasVariants && (
              <div>
                <p className="mb-1 text-[11px] font-semibold text-os-muted">Flavour / Size</p>
                <div className="flex flex-wrap gap-1.5">
                  {viewProduct.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      disabled={v.stock <= 0}
                      onClick={() => { setSelVariant(v.id); setQty(1); }}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${selVariant === v.id ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line text-os-secondary"} disabled:opacity-40`}
                    >
                      {v.name} · ₹{v.price}{v.stock <= 0 ? " (out)" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} className="rounded-lg border border-os-line p-1.5"><Minus className="h-3.5 w-3.5" /></button>
                <span className="w-8 text-center font-semibold text-os-text">{qty}</span>
                <button type="button" onClick={() => setQty((n) => Math.min(maxQty, n + 1))} className="rounded-lg border border-os-line p-1.5"><Plus className="h-3.5 w-3.5" /></button>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-os-muted">Max {maxQty} available</p>
                <p className="text-base font-bold text-os-text">
                  {viewProduct.freeWithPlan
                    ? "FREE (with your plan)"
                    : `₹${Math.round((selectedVariant ? selectedVariant.price : viewProduct.memberPrice ?? viewProduct.sellingPrice) * qty * 100) / 100}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={maxQty > 0}
              onClick={() => void toggleNotify(viewProduct)}
              className={`w-full rounded-xl py-2.5 text-xs font-bold disabled:hidden ${viewProduct.notifyRequested ? "border border-os-line text-os-muted" : "border border-os-accent/40 text-os-accent"}`}
            >
              {viewProduct.notifyRequested ? "Notify request active ✓ (remove)" : "Notify me when back in stock"}
            </button>
            <button
              type="button"
              disabled={maxQty <= 0}
              onClick={() => addToCart(viewProduct, selectedVariant, qty)}
              className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white hover:bg-os-accent-strong disabled:opacity-40"
            >
              Add to Cart
            </button>
            {reviews.items.length > 0 && (
              <div className="space-y-2 border-t border-os-line pt-2">
                <p className="text-[11px] font-semibold text-os-muted">Reviews</p>
                {reviews.items.slice(0, 4).map((rv) => (
                  <div key={rv.id} className="rounded-lg bg-os-inset/50 px-2.5 py-1.5">
                    <p className="text-[10.5px] text-amber-400">{stars(rv.rating)} <span className="text-os-muted">{rv.name}</span></p>
                    {rv.comment && <p className="text-[11px] text-os-secondary">{rv.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------ checkout modal ------------------------------ */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setCheckoutOpen(false)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-os-line bg-os-surface p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-os-text">Checkout</h3>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setFulfillment("pickup")}
                className={`flex-1 rounded-lg border px-3 py-2 text-[11px] font-semibold ${fulfillment === "pickup" ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line text-os-secondary"}`}
              >
                Pickup at gym
              </button>
              <button
                type="button"
                onClick={() => setFulfillment("delivery")}
                className={`flex-1 rounded-lg border px-3 py-2 text-[11px] font-semibold ${fulfillment === "delivery" ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line text-os-secondary"}`}
              >
                Home delivery
              </button>
            </div>
            {fulfillment === "delivery" ? (
              <label className="block text-xs">
                <span className="text-os-muted">Delivery address *</span>
                <textarea
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  rows={2}
                  placeholder="House / street, area, city, PIN"
                  className="mt-1 w-full rounded-lg border border-os-line bg-os-inset px-3 py-2 text-os-text"
                />
              </label>
            ) : (
              <p className="text-[11px] text-os-muted">{cart.length} line(s) · ₹{cartTotal} · Collect from the gym</p>
            )}
            <div className="text-xs">
              <span className="text-os-muted">Coupon code (optional)</span>
              <div className="mt-1 flex gap-1.5">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="WELCOME10"
                  className="h-9 flex-1 rounded-lg border border-os-line bg-os-inset px-3 text-os-text"
                />
                <button
                  type="button"
                  onClick={() => void applyCoupon()}
                  disabled={couponBusy || !couponInput.trim()}
                  className="rounded-lg border border-os-line px-3 text-[11px] font-semibold text-os-text disabled:opacity-50"
                >
                  {couponBusy ? "…" : "Apply"}
                </button>
              </div>
              {couponError && <p className="mt-1 text-[11px] text-rose-400">{couponError}</p>}
              {appliedCoupon && (
                <p className="mt-1 text-[11px] text-emerald-400">
                  {appliedCoupon.code} applied: -₹{appliedCoupon.discount} · Payable ₹
                  {Math.max(0, Math.round((cartTotal - appliedCoupon.discount) * 100) / 100)}
                </p>
              )}
            </div>
            {loyalty.enabled && loyalty.balance > 0 && (
              <div className="text-xs">
                <span className="text-os-muted">Use loyalty points (balance {loyalty.balance} · 1 point = ₹1)</span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={loyalty.balance}
                    value={redeemInput}
                    onChange={(e) => setRedeemInput(e.target.value)}
                    placeholder="0"
                    className="h-9 flex-1 rounded-lg border border-os-line bg-os-inset px-3 text-os-text"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setRedeemInput(
                        String(
                          Math.max(
                            0,
                            Math.min(loyalty.balance, Math.floor(cartTotal - (appliedCoupon?.discount ?? 0)))
                          )
                        )
                      )
                    }
                    className="rounded-lg border border-os-line px-3 text-[11px] font-semibold text-os-text"
                  >
                    Use max
                  </button>
                </div>
                {Number(redeemInput) > 0 && (
                  <p className="mt-1 text-[11px] text-emerald-400">
                    Discount with points: -₹{Math.min(Number(redeemInput) || 0, loyalty.balance)}
                  </p>
                )}
              </div>
            )}
            <div className="text-xs">
              <span className="text-os-muted">Payment method</span>
              <div className="mt-1 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPayMethod("upi")}
                  className={`flex-1 rounded-lg border px-3 py-2 text-[11px] font-semibold ${payMethod === "upi" ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line text-os-secondary"}`}
                >
                  UPI (upload proof)
                </button>
                {account.allowDue && (
                  <button
                    type="button"
                    onClick={() => setPayMethod("due")}
                    className={`flex-1 rounded-lg border px-3 py-2 text-[11px] font-semibold ${payMethod === "due" ? "border-os-accent bg-os-accent/10 text-os-accent" : "border-os-line text-os-secondary"}`}
                  >
                    Add to my account{account.available != null ? ` (₹${account.available} available)` : ""}
                  </button>
                )}
              </div>
              {payMethod === "due" && (
                <p className="mt-1 text-[10.5px] text-os-muted">
                  The amount will be due on your store account. Admin will confirm the order.
                </p>
              )}
            </div>
            <label className="block text-xs">
              <span className="text-os-muted">Order note (optional)</span>
              <input value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder="Pickup time, flavour…" className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text" />
            </label>
            <p className="rounded-lg bg-os-inset/60 px-3 py-2 text-[10.5px] text-os-muted">Stock is reserved for 45 minutes after placing an order. Upload payment proof within this time.</p>
            <button type="button" disabled={placing} onClick={() => void placeOrder()} className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {placing ? "Placing order…" : "Place Order"}
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------ payment modal ------------------------------ */}
      {payOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4">
          <div className="my-8 w-full max-w-md space-y-3 rounded-2xl border border-os-line bg-os-surface p-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-os-text">Pay for {payOrder.orderNo}</h3>
                <p className="text-[11px] text-os-muted">Amount: ₹{payOrder.total}</p>
              </div>
              <button type="button" onClick={() => setPayOrder(null)} className="text-os-muted hover:text-os-text"><X className="h-4 w-4" /></button>
            </div>

            <button
              type="button"
              onClick={() => void payOnline()}
              disabled={payBusy}
              className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/10 py-2.5 text-xs font-bold text-emerald-400 disabled:opacity-50"
            >
              {payBusy ? "Opening secure checkout…" : `Pay ₹${payOrder.total} online (UPI / card / netbanking)`}
            </button>
            <div className="flex items-center gap-2 text-[10px] text-os-muted">
              <span className="h-px flex-1 bg-os-line" /> or pay via UPI QR <span className="h-px flex-1 bg-os-line" />
            </div>

            <div className="flex flex-col items-center gap-2 rounded-xl border border-os-line bg-white p-3">
              {payment.upiQrUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={payment.upiQrUrl} alt="UPI QR" className="h-40 w-40 object-contain" />
              ) : (
                <p className="py-6 text-[11px] text-black/60">UPI QR is not set - pay at the reception.</p>
              )}
              <div className="flex items-center gap-2 text-[11px] text-black/70">
                <span className="font-mono">{payment.upiId || "UPI ID not set"}</span>
                {payment.upiId && (
                  <button type="button" onClick={() => void navigator.clipboard?.writeText(payment.upiId)} className="rounded border border-black/20 px-1.5 py-0.5"><Copy className="h-3 w-3" /></button>
                )}
              </div>
              {payment.upiQrUrl && (
                <a href={payment.upiQrUrl} download={`upi-qr-${payOrder.orderNo}.png`} className="inline-flex items-center gap-1 text-[10.5px] text-black/60 underline">
                  <Download className="h-3 w-3" /> Download QR
                </a>
              )}
              {payment.upiId && (
                <a href={`upi://pay?pa=${encodeURIComponent(payment.upiId)}&pn=${encodeURIComponent(payment.storeName)}&am=${payOrder.total}&cu=INR`} className="rounded-lg bg-black px-3 py-1.5 text-[11px] font-semibold text-white">
                  Pay with UPI app
                </a>
              )}
            </div>

            <div className="text-xs">
              <span className="mb-1 block text-os-muted">Payment Screenshot / PDF *</span>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-os-line bg-os-inset px-4 py-3 text-xs font-medium text-os-text hover:border-os-accent/50">
                <Upload className="h-4 w-4 text-os-accent" />
                {proofDataUrl ? (proofIsPdf ? "PDF attached ✓ (Change)" : "Screenshot attached ✓ (Change)") : "Upload Screenshot or PDF"}
                <input type="file" accept="image/*,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleProof(f); e.target.value = ""; }} className="hidden" />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="block">
                <span className="text-os-muted">UTR / Transaction ID *</span>
                <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="12-digit UTR" className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text" />
              </label>
              <label className="block">
                <span className="text-os-muted">Amount paid *</span>
                <input type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="block">
                <span className="text-os-muted">Payment date & time</span>
                <input type="datetime-local" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-2 text-os-text" />
              </label>
              <label className="block">
                <span className="text-os-muted">Note (optional)</span>
                <input value={payNote} onChange={(e) => setPayNote(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text" />
              </label>
            </div>

            {payError && <p className="text-xs text-rose-400">{payError}</p>}
            <button type="button" disabled={payBusy} onClick={() => void submitProof()} className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {payBusy ? "Submitting…" : "Submit Payment Proof"}
            </button>
            <p className="text-center text-[10px] text-os-muted">Admin will verify and confirm the order. You will get a pickup code once confirmed.</p>
          </div>
        </div>
      )}

      {/* ------------------------------ review modal ------------------------------ */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setReviewTarget(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-2xl border border-os-line bg-os-surface p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-os-text">Rate {reviewTarget.name}</h3>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewStars(n)}
                  className={`text-xl ${n <= reviewStars ? "text-amber-400" : "text-os-muted"}`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="How was the product? (optional)"
              rows={3}
              className="w-full rounded-lg border border-os-line bg-os-inset px-3 py-2 text-xs text-os-text"
            />
            <button type="button" disabled={reviewBusy} onClick={() => void submitReview()} className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {reviewBusy ? "Saving…" : "Submit Review"}
            </button>
          </div>
        </div>
      )}

      <div>
        <Link href="/member/dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-os-accent hover:underline">
          <ArrowLeft className="h-3 w-3" /> Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
