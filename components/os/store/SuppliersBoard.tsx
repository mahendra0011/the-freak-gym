"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IndianRupee, Pencil, Plus, Trash2 } from "lucide-react";
import {
  createSupplierAction,
  createSupplierPaymentAction,
  deleteSupplierAction,
  updateSupplierAction,
} from "@/app/actions/store";
import type { SupplierListRow, SupplierPaymentRow } from "@/lib/os/store/purchases";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, inputCls, money2, num, selectCls, todayInput, useRunner } from "./kit";

const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online"] as const;
type PayMode = (typeof PAY_MODES)[number];

type Draft = {
  name: string;
  company: string;
  phone: string;
  email: string;
  gstin: string;
  stateCode: string;
  address: string;
  paymentTermsDays: string;
  openingBalance: string;
  notes: string;
  isActive: boolean;
};

const EMPTY: Draft = { name: "", company: "", phone: "", email: "", gstin: "", stateCode: "", address: "", paymentTermsDays: "0", openingBalance: "0", notes: "", isActive: true };

function toDraft(s: SupplierListRow): Draft {
  return {
    name: s.name,
    company: s.company ?? "",
    phone: s.phone ?? "",
    email: s.email ?? "",
    gstin: s.gstin ?? "",
    stateCode: s.stateCode ?? "",
    address: s.address ?? "",
    paymentTermsDays: String(s.paymentTermsDays),
    openingBalance: String(s.openingBalance),
    notes: s.notes ?? "",
    isActive: s.isActive,
  };
}

function payloadOf(d: Draft) {
  return {
    name: d.name.trim(),
    company: d.company.trim() || null,
    phone: d.phone.trim() || null,
    email: d.email.trim() || null,
    gstin: d.gstin.trim().toUpperCase() || null,
    stateCode: d.stateCode.trim() || null,
    address: d.address.trim() || null,
    paymentTermsDays: Math.max(0, Math.round(num(d.paymentTermsDays, 0))),
    openingBalance: Math.max(0, num(d.openingBalance, 0)),
    notes: d.notes.trim() || null,
    isActive: d.isActive,
  };
}

export default function SuppliersBoard({
  suppliers,
  payments,
}: {
  suppliers: SupplierListRow[];
  payments: SupplierPaymentRow[];
}) {
  const router = useRouter();
  const r = useRunner();
  const [q, setQ] = useState("");
  const [dueOnly, setDueOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);

  const [payFor, setPayFor] = useState<SupplierListRow | null>(null);
  const [pay, setPay] = useState({ amount: "", mode: "cash" as PayMode, paidOn: todayInput(), reference: "", note: "" });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (dueOnly && s.outstanding <= 0.005) return false;
      if (!term) return true;
      return [s.name, s.company, s.phone, s.gstin].some((v) => (v ?? "").toLowerCase().includes(term));
    });
  }, [suppliers, q, dueOnly]);

  function openNew() {
    setEditId(null);
    setD(EMPTY);
    r.setError(null);
    setFormOpen(true);
  }

  function openEdit(s: SupplierListRow) {
    setEditId(s.id);
    setD(toDraft(s));
    r.setError(null);
    setFormOpen(true);
  }

  async function save() {
    if (d.name.trim().length < 2) return r.setError("Supplier name required");
    const payload = payloadOf(d);
    const res = await r.run(
      () => (editId ? updateSupplierAction(editId, payload) : createSupplierAction(payload)),
      { success: editId ? "Supplier update ho gaya" : "Supplier add ho gaya", refresh: false }
    );
    if (res !== null || !r.error) {
      setFormOpen(false);
      if (!r.error) router.refresh();
    }
  }

  async function remove(s: SupplierListRow) {
    if (!confirm(`Supplier "${s.name}" delete karna hai?`)) return;
    const res = await r.run(() => deleteSupplierAction(s.id), { success: "Supplier delete ho gaya", refresh: false });
    if (res !== null || !r.error) router.refresh();
  }

  function openPay(s: SupplierListRow) {
    setPayFor(s);
    setPay({ amount: String(Math.max(0, s.outstanding)), mode: "cash", paidOn: todayInput(), reference: "", note: "" });
    r.setError(null);
    r.setNote(null);
  }

  async function submitPay() {
    if (!payFor) return;
    const amount = num(pay.amount, 0);
    if (!(amount > 0)) return r.setError("Amount 0 se zyada hona chahiye");
    const res = await r.run(
      () =>
        createSupplierPaymentAction({
          supplierId: payFor.id,
          amount,
          mode: pay.mode,
          paidOn: pay.paidOn || undefined,
          reference: pay.reference.trim() || null,
          note: pay.note.trim() || null,
        }),
      { success: "Supplier payment record ho gaya", refresh: false }
    );
    if (res) {
      setPayFor(null);
      router.refresh();
    }
  }

  const totalDue = suppliers.reduce((s, x) => s + x.due, 0);
  const totalAdv = suppliers.reduce((s, x) => s + x.advance, 0);

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <div className="flex flex-wrap items-end gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Supplier / company / phone / GSTIN" className="os-input w-64" />
        <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} className="h-3.5 w-3.5" /> Payable only
        </label>
        <span className="ml-auto text-[12px] text-os-muted">
          Payable <span className="font-semibold text-os-warning tabular-nums">{formatINR(totalDue)}</span> · Advances{" "}
          <span className="font-semibold text-os-text tabular-nums">{formatINR(totalAdv)}</span>
        </span>
        <Btn variant="primary" size="md" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add supplier
        </Btn>
      </div>

      <SectionCard title={`Suppliers (${filtered.length})`}>
        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-os-muted">
            {suppliers.length === 0 ? "Koi supplier nahi — pehla supplier add karo (e.g. local supplement distributor)." : "Koi supplier match nahi hua."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Supplier</th>
                  <th className="px-4 py-2 font-semibold">Contact</th>
                  <th className="px-4 py-2 font-semibold">GSTIN</th>
                  <th className="px-4 py-2 text-right font-semibold">Purchases</th>
                  <th className="px-4 py-2 text-right font-semibold">Due</th>
                  <th className="px-4 py-2 text-right font-semibold">Advance</th>
                  <th className="px-4 py-2 text-right font-semibold">Outstanding</th>
                  <th className="px-4 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {filtered.map((s) => (
                  <tr key={s.id} className={`hover:bg-os-raised/50 ${!s.isActive ? "opacity-60" : ""}`}>
                    <td className="px-4 py-2.5">
                      <Link href={`/owner/store/suppliers/${s.id}`} className="font-semibold text-os-text hover:text-os-accent hover:underline">
                        {s.name}
                        {!s.isActive ? " · inactive" : ""}
                      </Link>
                      <p className="text-[10.5px] text-os-muted">{s.company ?? "—"}{s.paymentTermsDays > 0 ? ` · terms ${s.paymentTermsDays}d` : ""}{s.lastPurchase ? ` · last ${s.lastPurchase}` : ""}</p>
                    </td>
                    <td className="px-4 py-2.5 text-os-secondary">
                      {s.phone ?? "—"}
                      <p className="text-[10.5px] text-os-muted">{s.email ?? ""}</p>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-os-muted tabular-nums">{s.gstin ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">
                      {s.purchasesCount}
                      <p className="text-[10.5px] text-os-muted">{formatINR(s.purchasesTotal)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{s.due > 0 ? money2(s.due) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{s.advance > 0 ? money2(s.advance) : "—"}</td>
                    <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${s.outstanding > 0.005 ? "text-os-warning" : s.outstanding < -0.005 ? "text-os-success" : "text-os-muted"}`}>
                      {s.outstanding !== 0 ? money2(s.outstanding) : "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <Btn variant="success" title="Record payment" onClick={() => openPay(s)}>
                          <IndianRupee className="h-3.5 w-3.5" /> Pay
                        </Btn>
                        <Btn variant="ghost" title="Edit" onClick={() => openEdit(s)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Btn>
                        <Btn variant="ghost" title="Delete" onClick={() => void remove(s)}>
                          <Trash2 className="h-3.5 w-3.5 text-os-danger" />
                        </Btn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent supplier payments" desc="Payments yahan se record hote hain; purchase bill ke against allocation automated FIFO hai (unallocated advance ban jaata hai).">
        {payments.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi supplier payment nahi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Payment no</th>
                  <th className="px-4 py-2 font-semibold">Supplier</th>
                  <th className="px-4 py-2 font-semibold">Date</th>
                  <th className="px-4 py-2 font-semibold">Mode</th>
                  <th className="px-4 py-2 font-semibold">Reference</th>
                  <th className="px-4 py-2 text-right font-semibold">Amount</th>
                  <th className="px-4 py-2 text-right font-semibold">Unallocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-medium text-os-text">{p.paymentNo}</td>
                    <td className="px-4 py-2.5 text-os-secondary">{p.supplierName}</td>
                    <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{p.paidOn}</td>
                    <td className="px-4 py-2.5 text-[11px] text-os-secondary uppercase">{p.mode}</td>
                    <td className="px-4 py-2.5 text-[11px] text-os-muted">{p.reference ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{money2(p.amount)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{p.unallocatedAmount > 0.005 ? money2(p.unallocatedAmount) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* supplier form modal */}
      <Modal
        open={formOpen}
        title={editId ? "Edit supplier" : "Add supplier"}
        onClose={() => setFormOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setFormOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void save()}>{r.busy ? "Saving…" : editId ? "Save changes" : "Add supplier"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier name *">
              <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="e.g. Sharma Nutrition Distributors" className={inputCls} />
            </Field>
            <Field label="Company / firm">
              <input value={d.company} onChange={(e) => setD({ ...d, company: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Phone">
              <input value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} inputMode="tel" className={inputCls} />
            </Field>
            <Field label="Email">
              <input value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} inputMode="email" className={inputCls} />
            </Field>
            <Field label="GSTIN" hint="15-char GSTIN (optional) — inter-state IGST ke liye state code bhi daalo">
              <input value={d.gstin} onChange={(e) => setD({ ...d, gstin: e.target.value.toUpperCase() })} placeholder="27ABCDE1234F1Z5" className={inputCls} />
            </Field>
            <Field label="State code" hint="e.g. 27 = Maharashtra, 07 = Delhi">
              <input value={d.stateCode} onChange={(e) => setD({ ...d, stateCode: e.target.value })} placeholder="27" className={inputCls} />
            </Field>
            <Field label="Payment terms (days)">
              <input value={d.paymentTermsDays} onChange={(e) => setD({ ...d, paymentTermsDays: e.target.value })} inputMode="numeric" className={inputCls} />
            </Field>
            <Field label="Opening balance (payable ₹)">
              <input value={d.openingBalance} onChange={(e) => setD({ ...d, openingBalance: e.target.value })} inputMode="decimal" className={inputCls} />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <textarea value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} rows={2} className={inputCls} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <input value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-[12px] text-os-secondary">
            <input type="checkbox" checked={d.isActive} onChange={(e) => setD({ ...d, isActive: e.target.checked })} className="h-3.5 w-3.5" /> Active supplier
          </label>
        </div>
      </Modal>

      {/* payment modal */}
      <Modal
        open={!!payFor}
        title={payFor ? `Record payment — ${payFor.name}` : ""}
        onClose={() => setPayFor(null)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setPayFor(null)}>Close</Btn>
            <Btn variant="success" size="md" disabled={r.busy} onClick={() => void submitPay()}>{r.busy ? "Saving…" : "Save payment"}</Btn>
          </>
        }
      >
        {payFor && (
          <div className="space-y-3">
            <Banner error={r.error} note={r.note} />
            <p className="text-[11.5px] text-os-muted">
              Due <span className="font-semibold text-os-warning">{money2(payFor.due)}</span> · Advance {money2(payFor.advance)} · Net outstanding{" "}
              <span className="font-semibold text-os-text">{money2(payFor.outstanding)}</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Amount (₹) *">
                <input value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} inputMode="decimal" className={inputCls} />
              </Field>
              <Field label="Mode">
                <select value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value as PayMode })} className={selectCls}>
                  {PAY_MODES.map((m) => (
                    <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                  ))}
                </select>
              </Field>
              <Field label="Paid on">
                <input type="date" value={pay.paidOn} onChange={(e) => setPay({ ...pay, paidOn: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Reference (UTR / cheque no)">
                <input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Note" className="sm:col-span-2">
                <input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} className={inputCls} />
              </Field>
            </div>
            <p className="text-[11px] text-os-muted">
              Payment pehle purane due bills mein automatically allocate hoti hai; extra amount supplier advance ban jaati hai.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
