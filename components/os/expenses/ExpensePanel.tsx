"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Wallet } from "lucide-react";
import { Dialog, DialogModalContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/os/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { createExpenseAction } from "@/app/actions/expenses";
import { EXPENSE_CATEGORIES, type ExpenseRow } from "@/lib/os/expense-types";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const schema = z.object({
  category: z.string().min(1, "Category select karo"),
  amount: z.coerce.number().positive("Amount 0 se zyada hona chahiye"),
  date: z.string().optional(),
  mode: z.enum(["cash", "upi", "card", "netbanking", "cheque"]),
  vendor: z.string().optional(),
  notes: z.string().optional(),
  recurringRule: z.string().optional(),
});

export default function ExpensePanel({
  expenses,
  monthTotal,
  byCategory,
  demo = false,
}: {
  expenses: ExpenseRow[];
  monthTotal: number;
  byCategory: { category: string; amount: number }[];
  demo?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema) as unknown as Resolver<z.infer<typeof schema>>,
    defaultValues: { category: "Rent", mode: "cash", amount: 0, date: "", vendor: "", notes: "", recurringRule: "" },
  });

  const submit = async (data: z.infer<typeof schema>) => {
    setError(null);
    const res = await createExpenseAction(data);
    if (res.ok) {
      setOpen(false);
      reset();
      router.refresh();
    } else setError(res.error ?? "Expense save nahi hua");
  };

  const maxCat = Math.max(1, ...byCategory.map((c) => c.amount));

  return (
    <>
      <PageHeader
        eyebrow="Kharcha"
        title="Expenses"
        subtitle={
          <>
            Is mahine: <span className="font-semibold text-white">{formatINR(monthTotal)}</span>
          </>
        }
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Add expense
          </Button>
        }
      />

      {error && (
        <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3.5 py-2.5 text-xs text-[#ff8a8a]">{error}</p>
      )}

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
          <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
            Is mahine category-wise
          </h2>
          <div className="mt-4 space-y-3">
            {byCategory.length === 0 ? (
              <p className="text-[12px] text-white/30">Is mahine koi expense nahi.</p>
            ) : (
              byCategory.map((c) => (
                <div key={c.category}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-white/60">{c.category}</span>
                    <span className="font-semibold text-white tabular-nums">{formatINR(c.amount)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-[#0a8cff]"
                      style={{ width: `${Math.round((c.amount / maxCat) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
          <div className="border-b border-white/[0.07] px-5 py-4">
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
              Recent expenses
            </h2>
          </div>
          {expenses.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <Wallet className="h-6 w-6 text-white/20" />
              <p className="mt-3 text-sm font-semibold text-white/55">Koi expense nahi</p>
              <p className="mt-1 text-[11px] text-white/30">Pehla expense add karo.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] md:min-w-[640px]">
                <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                  <tr className="border-b border-white/[0.05]">
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="hidden px-4 py-2.5 font-medium md:table-cell">Vendor</th>
                    <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Date</th>
                    <th className="px-4 py-2.5 font-medium">Mode</th>
                    <th className="px-4 py-2.5 font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {expenses.map((e) => (
                    <tr key={e.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-white">
                        {e.category}
                        {e.recurringRule && (
                          <span className="ml-2 rounded border border-[#0a8cff]/25 bg-[#0a8cff]/10 px-1.5 py-0.5 text-[9px] text-[#7cc4ff] uppercase">
                            {e.recurringRule}
                          </span>
                        )}
                      </td>
                      <td className="hidden px-4 py-3 text-white/50 md:table-cell">{e.vendor ?? "—"}</td>
                      <td className="hidden px-4 py-3 text-white/45 tabular-nums sm:table-cell">{formatDateIST(e.date)}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] uppercase text-white/50">{e.mode}</span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#ff8a8a] tabular-nums">−{formatINR(Number(e.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {demo && <p className="mt-3 text-[10px] text-white/30">Demo data · DATABASE_URL connect hone par real expenses dikhenge.</p>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">New Expense</DialogTitle>
          <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="exp-category">Category</Label>
                <select id="exp-category" className={SELECT_CLASS} {...register("category")}>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="exp-amount">Amount (₹)</Label>
                <Input id="exp-amount" type="number" min={0} {...register("amount", { valueAsNumber: true })} />
                {errors.amount && <p className="mt-1 text-[11px] text-[#ff8a8a]">{errors.amount.message}</p>}
              </div>
              <div>
                <Label htmlFor="exp-date">Date</Label>
                <Input id="exp-date" type="date" {...register("date")} />
              </div>
              <div>
                <Label htmlFor="exp-mode">Mode</Label>
                <select id="exp-mode" className={SELECT_CLASS} {...register("mode")}>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="netbanking">Net banking</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
              <div>
                <Label htmlFor="exp-vendor">Vendor</Label>
                <Input id="exp-vendor" placeholder="Vendor ka naam" {...register("vendor")} />
              </div>
              <div>
                <Label htmlFor="exp-recurring">Recurring?</Label>
                <Input id="exp-recurring" placeholder="monthly" {...register("recurringRule")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="exp-notes">Notes</Label>
                <Textarea id="exp-notes" rows={2} placeholder="Details…" {...register("notes")} />
              </div>
            </div>
            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">{error}</p>
            )}
            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              {isSubmitting ? "Saving…" : "Save expense"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}
