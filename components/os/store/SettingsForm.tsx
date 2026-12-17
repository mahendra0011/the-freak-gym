"use client";

import { useRef, useState } from "react";
import { KeyRound, Printer, Save, Trash2, Upload } from "lucide-react";
import {
  clearApprovalPinAction,
  setApprovalPinAction,
  setStaffDiscountLimitAction,
  updateStoreSettingsAction,
} from "@/app/actions/store";
import type { StoreSettings } from "@/lib/os/store/core";
import { Banner, Btn, Field, SectionCard, inputCls, num, selectCls, useRunner } from "./kit";

const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online", "store_credit"] as const;
const ROLE_KEYS = ["owner", "manager", "receptionist", "trainer", "accountant"] as const;

export type StaffLimitRow = {
  staffId: string;
  name: string;
  email: string | null;
  presetRole: string;
  storeDiscountLimit: number;
  hasPin: boolean;
};

export default function SettingsForm({
  settings,
  isOwner,
  staffRows,
  myStaffId,
  hasMyPin,
}: {
  settings: StoreSettings;
  isOwner: boolean;
  staffRows: StaffLimitRow[];
  myStaffId: string | null;
  hasMyPin: boolean;
}) {
  const r = useRunner();
  const [f, setF] = useState<StoreSettings>(settings);
  const [limits, setLimits] = useState<Record<string, string>>(() =>
    Object.fromEntries(staffRows.map((s) => [s.staffId, String(s.storeDiscountLimit)]))
  );
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [uploading, setUploading] = useState<"logo" | "qr" | null>(null);
  const logoRef = useRef<HTMLInputElement | null>(null);
  const qrRef = useRef<HTMLInputElement | null>(null);

  const set = <K extends keyof StoreSettings>(k: K, v: StoreSettings[K]) => setF((p) => ({ ...p, [k]: v }));

  async function uploadImage(file: File, target: "logoUrl" | "upiQrUrl") {
    setUploading(target === "logoUrl" ? "logo" : "qr");
    r.setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("File read nahi hui"));
        fr.readAsDataURL(file);
      });
      const res = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, kind: "store-image", folder: "freak-gym/store" }),
      });
      const payload = (await res.json()) as { url?: string; message?: string };
      if (!res.ok || !payload.url) throw new Error(payload.message || "Upload failed");
      set(target, payload.url);
      r.setNote("Image upload ho gayi — Save settings dabana na bhoolo");
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(null);
    }
  }

  async function testPrint() {
    r.setError(null);
    r.setNote(null);
    try {
      const res = await fetch("/api/v1/store/settings/test-print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: f.invoiceTemplate }),
      });
      const payload = (await res.json()) as { data?: TestPrintPayload; message?: string };
      if (!res.ok || !payload.data) throw new Error(payload.message || "Test print failed");
      printSample(payload.data);
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Test print failed");
    }
  }

  async function save() {
    if (f.gstin.trim() && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(f.gstin.trim().toUpperCase())) {
      return r.setError("GSTIN format galat hai (e.g. 27ABCDE1234F1Z5)");
    }
    if (num(f.taxDefaultPercent, -1) < 0 || num(f.taxDefaultPercent, 200) > 28) return r.setError("Default GST 0–28% ke beech hona chahiye");
    if (num(f.defaultReorderLevel, -1) < 0) return r.setError("Default reorder level 0+ hona chahiye");
    if (num(f.largeAdjustmentQty, -1) < 0) return r.setError("Large adjustment threshold 0+ hona chahiye");
    const patch: Partial<Record<keyof StoreSettings, unknown>> = {
      name: f.name.trim(),
      logoUrl: f.logoUrl.trim(),
      phone: f.phone.trim(),
      address: f.address.trim(),
      gstin: f.gstin.trim().toUpperCase(),
      stateCode: f.stateCode.trim(),
      invoiceFooter: f.invoiceFooter.trim(),
      invoiceTerms: f.invoiceTerms.trim(),
      invoiceTemplate: f.invoiceTemplate,
      invoiceLogoOn: f.invoiceLogoOn,
      invoiceAutoPrint: f.invoiceAutoPrint,
      invoiceShowHsn: f.invoiceShowHsn,
      roundOff: f.roundOff,
      taxEnabled: f.taxEnabled,
      taxDefaultPercent: num(f.taxDefaultPercent, 0),
      taxInclusiveDefault: f.taxInclusiveDefault,
      compositionNote: f.compositionNote.trim(),
      defaultReorderLevel: num(f.defaultReorderLevel, 5),
      allowNegativeStock: f.allowNegativeStock,
      largeAdjustmentQty: Math.round(num(f.largeAdjustmentQty, 10)),
      lowStockAlert: f.lowStockAlert,
      upiId: f.upiId.trim(),
      upiQrUrl: f.upiQrUrl.trim(),
      prefixSale: f.prefixSale.trim() || "GYM-S",
      prefixPurchase: f.prefixPurchase.trim() || "GYM-P",
      prefixPo: f.prefixPo.trim() || "GYM-PO",
      prefixSaleReturn: f.prefixSaleReturn.trim() || "GYM-R",
      prefixCreditNote: f.prefixCreditNote.trim() || "GYM-CN",
      prefixPurchaseReturn: f.prefixPurchaseReturn.trim() || "GYM-PR",
      prefixAdjustment: f.prefixAdjustment.trim() || "GYM-ADJ",
      prefixCount: f.prefixCount.trim() || "GYM-CNT",
      prefixSupplierPayment: f.prefixSupplierPayment.trim() || "GYM-SP",
    };
    if (isOwner) {
      patch.payModes = f.payModes;
      patch.discountMaxByRole = f.discountMaxByRole;
    }
    const res = await r.run(() => updateStoreSettingsAction(patch), { success: "Settings save ho gayi" });
    if (res) setF(res);
  }

  async function saveLimit(s: StaffLimitRow) {
    const lim = num(limits[s.staffId] ?? "", NaN);
    if (!Number.isFinite(lim) || lim < 0 || lim > 100) return r.setError("Discount limit 0–100% ke beech hona chahiye");
    await r.run(() => setStaffDiscountLimitAction(s.staffId, lim), { success: `${s.name} ki discount limit ${lim}% set ho gayi` });
  }

  async function savePin() {
    if (!/^\d{4,6}$/.test(pin)) return r.setError("PIN 4 se 6 digits ka hona chahiye");
    if (pin !== pin2) return r.setError("Dono PIN match nahi kar rahe");
    const res = await r.run(() => setApprovalPinAction(pin), { success: "Approval PIN set ho gaya" });
    if (res !== null) {
      setPin("");
      setPin2("");
    }
  }

  async function clearPin() {
    if (!confirm("Approval PIN remove karna hai? Iske baad aap discount/cancel approval ke liye eligible nahi rahoge.")) return;
    await r.run(() => clearApprovalPinAction(), { success: "Approval PIN clear ho gaya" });
  }

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <SectionCard title="Store profile" desc="Invoice header par ye details print hoti hain.">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Store name" hint="Khali chhodo to gym ka naam use hoga">
            <input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="THE FREAK GYM Store" className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={f.phone} onChange={(e) => set("phone", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Logo" hint="Invoice header par dikhta hai">
            <div className="flex items-center gap-2">
              <input value={f.logoUrl} onChange={(e) => set("logoUrl", e.target.value)} placeholder="URL ya image upload karo" className={inputCls} />
              <Btn variant="secondary" size="md" onClick={() => logoRef.current?.click()} disabled={uploading !== null}>
                <Upload className="h-4 w-4" /> {uploading === "logo" ? "Uploading…" : "Upload"}
              </Btn>
              <input
                ref={logoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadImage(file, "logoUrl");
                  e.target.value = "";
                }}
              />
            </div>
            {f.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.logoUrl} alt="Logo preview" className="mt-2 h-10 w-auto rounded border border-os-line object-contain" />
            )}
          </Field>
          <Field label="GSTIN">
            <input value={f.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} placeholder="27ABCDE1234F1Z5" className={inputCls} />
          </Field>
          <Field label="State code" hint="Supplier ke state se match nahi hua to IGST lagega">
            <input value={f.stateCode} onChange={(e) => set("stateCode", e.target.value)} placeholder="27" className={inputCls} />
          </Field>
          <Field label="Address" className="lg:col-span-3">
            <textarea value={f.address} onChange={(e) => set("address", e.target.value)} rows={2} className={inputCls} />
          </Field>
        </div>
      </SectionCard>

      <SectionCard title="Tax & invoice">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Invoice template">
            <select value={f.invoiceTemplate} onChange={(e) => set("invoiceTemplate", e.target.value as StoreSettings["invoiceTemplate"])} className={selectCls}>
              <option value="a4">A4 full page</option>
              <option value="thermal_80">Thermal 80mm</option>
              <option value="thermal_58">Thermal 58mm</option>
            </select>
          </Field>
          <div className="flex items-end">
            <Btn variant="secondary" size="md" onClick={() => void testPrint()}>
              <Printer className="h-4 w-4" /> Test print
            </Btn>
          </div>
          <Field label="Default GST %">
            <select value={String(f.taxDefaultPercent)} onChange={(e) => set("taxDefaultPercent", num(e.target.value, 18))} className={selectCls}>
              {["0", "5", "12", "18", "28"].map((g) => (
                <option key={g} value={g}>{g}%</option>
              ))}
            </select>
          </Field>
          <Field label="UPI ID" hint="QR / invoice par dikhane ke liye">
            <input value={f.upiId} onChange={(e) => set("upiId", e.target.value)} placeholder="gym@upi" className={inputCls} />
          </Field>
          <Field label="UPI QR image">
            <div className="flex items-center gap-2">
              <input value={f.upiQrUrl} onChange={(e) => set("upiQrUrl", e.target.value)} placeholder="URL ya QR image upload karo" className={inputCls} />
              <Btn variant="secondary" size="md" onClick={() => qrRef.current?.click()} disabled={uploading !== null}>
                <Upload className="h-4 w-4" /> {uploading === "qr" ? "Uploading…" : "Upload"}
              </Btn>
              <input
                ref={qrRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadImage(file, "upiQrUrl");
                  e.target.value = "";
                }}
              />
            </div>
            {f.upiQrUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.upiQrUrl} alt="UPI QR preview" className="mt-2 h-16 w-16 rounded border border-os-line object-contain" />
            )}
          </Field>
          <Field label="Invoice footer">
            <input value={f.invoiceFooter} onChange={(e) => set("invoiceFooter", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Invoice terms" className="sm:col-span-2">
            <input value={f.invoiceTerms} onChange={(e) => set("invoiceTerms", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Composition scheme note" hint="GST composition dealer ho to invoice par note">
            <input value={f.compositionNote} onChange={(e) => set("compositionNote", e.target.value)} placeholder="e.g. Composition taxable person, not eligible to collect tax" className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 text-[12px] text-os-secondary sm:col-span-2 lg:col-span-4">
            <Check label="GST enabled" checked={f.taxEnabled} onChange={(v) => set("taxEnabled", v)} />
            <Check label="Prices tax-inclusive by default" checked={f.taxInclusiveDefault} onChange={(v) => set("taxInclusiveDefault", v)} />
            <Check label="Round off totals" checked={f.roundOff} onChange={(v) => set("roundOff", v)} />
            <Check label="Show HSN on invoice" checked={f.invoiceShowHsn} onChange={(v) => set("invoiceShowHsn", v)} />
            <Check label="Show logo on invoice" checked={f.invoiceLogoOn} onChange={(v) => set("invoiceLogoOn", v)} />
            <Check label="Auto-print after checkout" checked={f.invoiceAutoPrint} onChange={(v) => set("invoiceAutoPrint", v)} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Inventory rules">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Default reorder level">
            <input value={String(f.defaultReorderLevel)} onChange={(e) => set("defaultReorderLevel", num(e.target.value, 0))} inputMode="numeric" className={inputCls} />
          </Field>
          <Field label="Large adjustment threshold (qty)" hint="Isse zyada qty ka adjustment staff ke liye approval par jaata hai">
            <input value={String(f.largeAdjustmentQty)} onChange={(e) => set("largeAdjustmentQty", num(e.target.value, 10))} inputMode="numeric" className={inputCls} />
          </Field>
          <Field label="Cost method" hint="Weighted average recommended for supplements">
            <select value={f.costMethod} onChange={(e) => set("costMethod", e.target.value as StoreSettings["costMethod"])} className={selectCls}>
              <option value="weighted_avg">Weighted average</option>
              <option value="last">Last purchase cost</option>
            </select>
          </Field>
          <Field label="Expiry alert days" hint="Comma separated (e.g. 30, 60, 90)">
            <input
              value={f.expiryAlertDays.join(", ")}
              onChange={(e) => set("expiryAlertDays", e.target.value.split(",").map((x) => Math.max(0, Math.round(num(x, 0)))).filter((x) => x > 0))}
              className={inputCls}
            />
          </Field>
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-[12px] text-os-secondary sm:col-span-2 lg:col-span-4">
            <Check label="Allow negative stock (billing stock khatam hone par bhi)" checked={f.allowNegativeStock} onChange={(v) => set("allowNegativeStock", v)} />
            <Check label="Low stock alerts on dashboard" checked={f.lowStockAlert} onChange={(v) => set("lowStockAlert", v)} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Document number prefixes" desc="Invoice / purchase / return numbers ka prefix. Agla number automatic badhta hai.">
        <div className="grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ["prefixSale", "Sale invoice"],
              ["prefixPurchase", "Purchase"],
              ["prefixPo", "Purchase order"],
              ["prefixSaleReturn", "Sale return"],
              ["prefixCreditNote", "Credit note"],
              ["prefixPurchaseReturn", "Purchase return"],
              ["prefixAdjustment", "Stock adjustment"],
              ["prefixCount", "Stock count"],
              ["prefixSupplierPayment", "Supplier payment"],
            ] as [keyof StoreSettings, string][]
          ).map(([k, label]) => (
            <Field key={k} label={label}>
              <input value={String(f[k])} onChange={(e) => set(k, e.target.value as never)} className={inputCls} />
            </Field>
          ))}
        </div>
      </SectionCard>

      <SectionCard title={isOwner ? "Payment modes & discount limits" : "Payment modes & discount limits (owner only)"} desc="Kaunse payment modes POS par dikhein aur role-wise maximum discount kitna ho.">
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-os-secondary">
            {PAY_MODES.map((m) => (
              <Check
                key={m}
                label={m === "upi" ? "UPI" : m === "store_credit" ? "Store credit / credit note" : m[0].toUpperCase() + m.slice(1)}
                checked={f.payModes[m] !== false}
                disabled={!isOwner}
                onChange={(v) => set("payModes", { ...f.payModes, [m]: v })}
              />
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {ROLE_KEYS.map((role) => (
              <Field key={role} label={`${role} max discount %`}>
                <input
                  value={String(f.discountMaxByRole[role] ?? 0)}
                  disabled={!isOwner}
                  onChange={(e) => set("discountMaxByRole", { ...f.discountMaxByRole, [role]: Math.min(100, Math.max(0, num(e.target.value, 0))) })}
                  inputMode="decimal"
                  className={inputCls}
                />
              </Field>
            ))}
          </div>
          <p className="text-[11px] text-os-muted">
            Owner ka limit 100% fix rehta hai. Staff ke liye niche per-staff override set kar sakte ho — 0 ka matlab preset role limit use hogi. Limit se zyada discount par POS manager approval PIN maangta hai.
          </p>
        </div>
      </SectionCard>

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-os-line bg-os-surface/95 px-4 py-3 shadow-lg backdrop-blur">
        <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void save()}>
          <Save className="h-4 w-4" /> {r.busy ? "Saving…" : "Save settings"}
        </Btn>
        <span className="text-[11px] text-os-muted">Changes turant sabhi POS terminals par apply ho jaate hain.</span>
      </div>

      {isOwner && (
        <SectionCard title="Staff discount limits" desc="Har staff member ki maximum discount limit (0–100%).">
          {staffRows.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12px] text-os-muted">Koi staff account nahi.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-[12px]">
                <thead>
                  <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                    <th className="px-4 py-2 font-semibold">Staff</th>
                    <th className="px-4 py-2 font-semibold">Preset role</th>
                    <th className="px-4 py-2 font-semibold">Approval PIN</th>
                    <th className="px-4 py-2 font-semibold">Max discount %</th>
                    <th className="px-4 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-os-line/70">
                  {staffRows.map((s) => (
                    <tr key={s.staffId}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-os-text">{s.name}{s.staffId === myStaffId ? " (you)" : ""}</p>
                        <p className="text-[10.5px] text-os-muted">{s.email ?? "—"}</p>
                      </td>
                      <td className="px-4 py-2.5 text-os-secondary capitalize">{s.presetRole}</td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${s.hasPin ? "border-os-success/30 bg-os-success-soft text-os-success" : "border-os-line bg-os-raised text-os-muted"}`}>
                          {s.hasPin ? "PIN set" : "No PIN"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          value={limits[s.staffId] ?? ""}
                          onChange={(e) => setLimits((prev) => ({ ...prev, [s.staffId]: e.target.value }))}
                          inputMode="decimal"
                          className="os-input w-24"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Btn variant="secondary" disabled={r.busy} onClick={() => void saveLimit(s)}>Save</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard
        title="My manager approval PIN"
        desc="Discount limit se zyada discount, sale cancel ya large stock adjustment approve karne ke liye staff apna 4–6 digit PIN yahan set karta hai. Owner ko PIN ki zaroorat nahi."
      >
        <div className="space-y-3 p-4">
          {!myStaffId ? (
            <p className="text-[12px] text-os-muted">Aapka account owner hai — aapke paas full approval authority hai, PIN ki zaroorat nahi.</p>
          ) : (
            <>
              <div className="flex items-center gap-2 text-[12px] text-os-secondary">
                <KeyRound className="h-4 w-4 text-os-accent" />
                Current status: <span className="font-semibold text-os-text">{hasMyPin ? "PIN set hai" : "PIN set nahi hai"}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="New PIN (4–6 digits)">
                  <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" type="password" autoComplete="new-password" className={inputCls} />
                </Field>
                <Field label="Confirm PIN">
                  <input value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" type="password" autoComplete="new-password" className={inputCls} />
                </Field>
                <div className="flex items-end gap-2">
                  <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void savePin()}>{hasMyPin ? "Change PIN" : "Set PIN"}</Btn>
                  {hasMyPin && (
                    <Btn variant="danger" size="md" disabled={r.busy} onClick={() => void clearPin()}>
                      <Trash2 className="h-4 w-4" /> Clear
                    </Btn>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-os-muted">3 galat attempts ke baad PIN 15 minute ke liye lock ho jaata hai.</p>
            </>
          )}
        </div>
      </SectionCard>
    </div>
  );
}

function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-2 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--os-accent)]" />
      <span>{label}</span>
    </label>
  );
}

type TestPrintPayload = {
  template: string;
  store: { name: string; address: string; phone: string; gstin: string; logoUrl: string; footer: string; terms: string };
  invoice: {
    invoiceNo: string;
    date: string;
    customerName: string;
    customerPhone: string;
    items: { name: string; qty: number; price: number; gstPercent: number; lineTotal: number }[];
    subtotal: number;
    discount: number;
    tax: number;
    roundOff: number;
    total: number;
    paid: number;
    due: number;
    paymentMode: string;
  };
  note?: string;
};

function escHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Render the sample invoice in a popup and trigger the browser print dialog. */
function printSample(p: TestPrintPayload) {
  const thermal = p.template !== "a4";
  const width = p.template === "thermal_58" ? "56mm" : p.template === "thermal_80" ? "76mm" : "190mm";
  const rows = p.invoice.items
    .map((i) => `<tr><td>${escHtml(i.name)}</td><td class="r">${i.qty}</td><td class="r">${i.price.toFixed(2)}</td><td class="r">${i.lineTotal.toFixed(2)}</td></tr>`)
    .join("");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Test print</title><style>
    body{font-family:Arial,Helvetica,sans-serif;font-size:${thermal ? "11px" : "13px"};width:${width};margin:0 auto;padding:8px;color:#111}
    h1{font-size:${thermal ? "14px" : "20px"};margin:0 0 2px} .muted{color:#555;font-size:${thermal ? "10px" : "12px"}}
    .head{text-align:${thermal ? "center" : "left"};border-bottom:1px solid #111;padding-bottom:6px;margin-bottom:8px}
    table{width:100%;border-collapse:collapse;margin-top:6px} th,td{padding:3px 2px;border-bottom:1px solid #ddd;text-align:left} th{border-bottom:1px solid #111;font-size:${thermal ? "10px" : "12px"}}
    .r{text-align:right} .tot{margin-top:8px} .tot div{display:flex;justify-content:space-between;padding:1px 0} .tot .b{font-weight:bold;border-top:1px solid #111;padding-top:3px}
    .foot{margin-top:10px;border-top:1px dashed #999;padding-top:5px;font-size:${thermal ? "9px" : "11px"};color:#444;white-space:pre-line;text-align:center}
    @media print{body{margin:0;padding:0}}
  </style></head><body>
  <div class="head">
    ${p.store.logoUrl ? `<img src="${escHtml(p.store.logoUrl)}" style="max-height:36px;margin-bottom:4px" alt="" />` : ""}
    <h1>${escHtml(p.store.name || "STORE")}</h1>
    ${p.store.address ? `<div class="muted">${escHtml(p.store.address)}</div>` : ""}
    ${p.store.phone ? `<div class="muted">Ph: ${escHtml(p.store.phone)}</div>` : ""}
    ${p.store.gstin ? `<div class="muted">GSTIN: ${escHtml(p.store.gstin)}</div>` : ""}
  </div>
  <div><strong>TEST INVOICE</strong> <span class="muted">${escHtml(p.invoice.invoiceNo)} · ${escHtml(p.invoice.date)}</span></div>
  <div class="muted">Customer: ${escHtml(p.invoice.customerName)} (${escHtml(p.invoice.customerPhone)})</div>
  <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="tot">
    <div><span>Subtotal</span><span>${p.invoice.subtotal.toFixed(2)}</span></div>
    <div><span>Discount</span><span>-${p.invoice.discount.toFixed(2)}</span></div>
    <div><span>Tax</span><span>${p.invoice.tax.toFixed(2)}</span></div>
    <div><span>Round off</span><span>${p.invoice.roundOff.toFixed(2)}</span></div>
    <div class="b"><span>Total</span><span>${p.invoice.total.toFixed(2)}</span></div>
    <div><span>Paid (${escHtml(p.invoice.paymentMode)})</span><span>${p.invoice.paid.toFixed(2)}</span></div>
    <div><span>Due</span><span>${p.invoice.due.toFixed(2)}</span></div>
  </div>
  ${p.store.footer || p.store.terms ? `<div class="foot">${escHtml([p.store.footer, p.store.terms].filter(Boolean).join("\n"))}</div>` : ""}
  <div class="foot">${escHtml(p.note ?? "Test print")}</div>
  <script>window.addEventListener("load",function(){window.print();});</script>
  </body></html>`;
  const w = window.open("", "_blank", "width=460,height=680");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
}
