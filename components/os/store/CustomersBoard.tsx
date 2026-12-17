"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, ShoppingCart } from "lucide-react";
import { createCustomerAction, updateCustomerAction } from "@/app/actions/store";
import type { CustomerRow } from "@/lib/os/store/pos";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, inputCls, money2, num, selectCls, useRunner } from "./kit";

type Draft = { name: string; phone: string; email: string; creditLimit: string; creditDays: string; notes: string };
const EMPTY: Draft = { name: "", phone: "", email: "", creditLimit: "0", creditDays: "30", notes: "" };

export default function CustomersBoard({ customers }: { customers: CustomerRow[] }) {
  const router = useRouter();
  const r = useRunner();
  const [q, setQ] = useState("");
  const [type, setType] = useState<"" | "member" | "walk_in">("");
  const [dueOnly, setDueOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return customers.filter((c) => {
      if (type && c.customerType !== type) return false;
      if (dueOnly && c.outstanding <= 0.005) return false;
      if (!term) return true;
      return [c.name, c.phone, c.email].some((v) => (v ?? "").toLowerCase().includes(term));
    });
  }, [customers, q, type, dueOnly]);

  function openNew() {
    setEditId(null);
    setD(EMPTY);
    r.setError(null);
    setOpen(true);
  }

  function openEdit(c: CustomerRow) {
    setEditId(c.id);
    setD({
      name: c.name,
      phone: c.phone ?? "",
      email: c.email ?? "",
      creditLimit: String(c.creditLimit),
      creditDays: String(c.creditDays),
      notes: c.notes ?? "",
    });
    r.setError(null);
    setOpen(true);
  }

  async function save() {
    if (!d.name.trim()) return r.setError("Customer name required");
    const payload = {
      name: d.name.trim(),
      phone: d.phone.trim() || null,
      email: d.email.trim() || null,
      creditLimit: Math.max(0, num(d.creditLimit, 0)),
      creditDays: Math.max(0, Math.round(num(d.creditDays, 30))),
      notes: d.notes.trim() || null,
    };
    const res = await r.run(
      () => (editId ? updateCustomerAction(editId, payload) : createCustomerAction(payload)),
      { success: editId ? "Customer update ho gaya" : "Customer add ho gaya", refresh: false }
    );
    if (res !== null) {
      setOpen(false);
      router.refresh();
    }
  }

  const totalOut = customers.reduce((s, c) => s + c.outstanding, 0);
  const withOut = customers.filter((c) => c.outstanding > 0.005).length;

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <div className="flex flex-wrap items-end gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Naam / phone / email" className="os-input w-60" />
        <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="os-select w-36">
          <option value="">All types</option>
          <option value="member">Members</option>
          <option value="walk_in">Walk-in</option>
        </select>
        <label className="inline-flex items-center gap-1.5 text-[12px] text-os-secondary">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} className="h-3.5 w-3.5" /> Udhaar wale
        </label>
        <span className="ml-auto text-[12px] text-os-muted">
          {customers.length} customers · <span className="font-semibold text-os-warning tabular-nums">{formatINR(totalOut)}</span> outstanding ({withOut})
        </span>
        <Btn variant="primary" size="md" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add customer
        </Btn>
      </div>

      <SectionCard title={`Store customers (${filtered.length})`} desc="Members bill ke waqt automatically store customer ban jaate hain. Walk-in customers yahan se add karo ya edit karo.">
        {filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12.5px] text-os-muted">
            {customers.length === 0 ? "Abhi koi store customer nahi. POS par customer link karne par yahan dikhega." : "Koi customer match nahi hua."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Customer</th>
                  <th className="px-4 py-2 font-semibold">Type</th>
                  <th className="px-4 py-2 text-right font-semibold">Bills</th>
                  <th className="px-4 py-2 text-right font-semibold">Purchases</th>
                  <th className="px-4 py-2 text-right font-semibold">Outstanding</th>
                  <th className="px-4 py-2 text-right font-semibold">Credit limit</th>
                  <th className="px-4 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {filtered.map((c) => {
                  const over = c.creditLimit > 0 && c.outstanding > c.creditLimit;
                  return (
                    <tr key={c.id} className="hover:bg-os-raised/50">
                      <td className="px-4 py-2.5">
                        <Link href={`/owner/store/customers/${c.id}`} className="font-semibold text-os-text hover:text-os-accent hover:underline">
                          {c.name}
                        </Link>
                        <p className="text-[10.5px] text-os-muted">{c.phone ?? "No phone"}{c.email ? ` · ${c.email}` : ""}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${c.customerType === "member" ? "border-os-accent/30 bg-os-accent-soft text-os-accent" : "border-os-line bg-os-raised text-os-secondary"}`}>
                          {c.customerType === "member" ? "Member" : "Walk-in"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{c.billCount}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{money2(c.totalPurchases)}</td>
                      <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${c.outstanding > 0.005 ? (over ? "text-os-danger" : "text-os-warning") : "text-os-muted"}`}>
                        {c.outstanding > 0.005 ? money2(c.outstanding) : "—"}
                        {over && <span className="block text-[9.5px] font-semibold uppercase">over limit</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">
                        {c.creditLimit > 0 ? money2(c.creditLimit) : "—"}
                        <p className="text-[10px] text-os-muted">{c.creditLimit > 0 ? `${c.creditDays} days` : "no credit"}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/owner/store/pos?customerId=${c.id}`} className="os-btn os-btn-secondary os-btn-sm" title="New bill">
                            <ShoppingCart className="h-3.5 w-3.5" /> Bill
                          </Link>
                          <Btn variant="ghost" title="Edit" onClick={() => openEdit(c)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Btn>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={open}
        title={editId ? "Edit customer" : "Add customer"}
        onClose={() => setOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void save()}>{r.busy ? "Saving…" : editId ? "Save changes" : "Add customer"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <Field label="Name *">
            <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} className={inputCls} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone">
              <input value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} inputMode="tel" className={inputCls} />
            </Field>
            <Field label="Email">
              <input value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} inputMode="email" className={inputCls} />
            </Field>
            <Field label="Credit limit (₹)" hint="0 = udhaar allowed nahi">
              <input value={d.creditLimit} onChange={(e) => setD({ ...d, creditLimit: e.target.value })} inputMode="decimal" className={inputCls} />
            </Field>
            <Field label="Credit days" hint="Bill date se kitne din mein payment">
              <input value={d.creditDays} onChange={(e) => setD({ ...d, creditDays: e.target.value })} inputMode="numeric" className={inputCls} />
            </Field>
          </div>
          <Field label="Notes">
            <textarea value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} rows={2} className={inputCls} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
