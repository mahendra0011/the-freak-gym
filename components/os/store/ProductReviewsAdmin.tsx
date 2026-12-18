"use client";

import { Star, Trash2 } from "lucide-react";
import { deleteProductReviewAction } from "@/app/actions/store";
import type { AdminProductReview } from "@/lib/os/store/products";
import { formatDateTimeIST } from "@/lib/os/format";
import { Banner, Btn, useRunner } from "./kit";

/** Admin moderation list of member reviews for a product (delete abusive / spam reviews). */
export default function ProductReviewsAdmin({ items }: { items: AdminProductReview[] }) {
  const r = useRunner();

  async function remove(rev: AdminProductReview) {
    const ok = confirm(
      `Delete this ${rev.rating}-star review by ${rev.memberName}?\n\nIt will be removed from the member app immediately. This cannot be undone.`
    );
    if (!ok) return;
    await r.run(() => deleteProductReviewAction(rev.id), { success: "Review deleted" });
  }

  return (
    <div>
      <div className="px-4 pt-3">
        <Banner error={r.error} note={r.note} />
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-[12px] text-os-muted">No member reviews for this product yet.</p>
      ) : (
        <ul className="divide-y divide-os-line/70">
          {items.map((rev) => (
            <li key={rev.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-os-text">
                  {rev.memberName}
                  <span className="inline-flex items-center gap-0.5 text-amber-400" aria-label={`${rev.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-3 w-3 ${i < rev.rating ? "fill-current" : "text-os-line"}`} />
                    ))}
                  </span>
                  <span className="text-[10.5px] font-normal text-os-muted">{formatDateTimeIST(rev.createdAt)}</span>
                  {rev.orderId && (
                    <span className="rounded-full border border-os-line bg-os-raised px-1.5 py-0.5 text-[9.5px] font-semibold text-os-secondary uppercase">
                      Verified order
                    </span>
                  )}
                </p>
                {rev.comment ? <p className="mt-1 text-[12px] whitespace-pre-wrap text-os-secondary">{rev.comment}</p> : null}
              </div>
              <Btn variant="ghost" size="sm" disabled={r.busy} title="Delete review" onClick={() => void remove(rev)}>
                <Trash2 className="h-3.5 w-3.5 text-os-danger" />
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
