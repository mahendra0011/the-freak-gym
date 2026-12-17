import test from "node:test";
import assert from "node:assert/strict";

import {
  toNum,
  round2,
  money,
  qty3,
  clamp,
  fyLabel,
  hashPin,
  verifyPinHash,
  splitGst,
  discountPercent,
} from "../lib/os/store/math.ts";
import { toCsv, neutralizeCell } from "../lib/os/csv.ts";
import {
  stockState,
  discountInfo,
  daysToExpiry,
  expiryState,
  perServingCost,
  uniqueChips,
  pickVariant,
} from "../lib/os/store/card.ts";

test("store: toNum parses numeric strings and falls back safely", () => {
  assert.equal(toNum("123.45"), 123.45);
  assert.equal(toNum(null, 9), 9);
  assert.equal(toNum(undefined, 7), 7);
  assert.equal(toNum("abc", 5), 5);
  assert.equal(toNum(Infinity, 2), 2);
  assert.equal(toNum(0, 9), 0);
});

test("store: money/round2/qty3 round half away from float noise", () => {
  assert.equal(round2(1.005), 1.01);
  assert.equal(round2(10.1 + 20.2), 30.3);
  assert.equal(money(99.999), "100.00");
  assert.equal(money(-0.004), "0.00");
  assert.equal(qty3(1.2345), "1.235");
  assert.equal(qty3(2), "2.000");
});

test("store: clamp bounds values", () => {
  assert.equal(clamp(5, 0, 100), 5);
  assert.equal(clamp(-1, 0, 100), 0);
  assert.equal(clamp(150, 0, 100), 100);
});

test("store: fyLabel uses Indian financial year (Apr–Mar, IST)", () => {
  assert.equal(fyLabel(new Date("2026-04-01T00:00:00+05:30")).fy, "2026-27");
  assert.equal(fyLabel(new Date("2026-03-31T23:00:00+05:30")).fy, "2025-26");
  assert.equal(fyLabel(new Date("2026-12-17T10:00:00+05:30")).fy, "2026-27");
  assert.equal(fyLabel(new Date("2027-01-01T00:00:00+05:30")).fy, "2026-27");
  assert.equal(fyLabel(new Date("2028-04-02T00:00:00+05:30")).fy, "2028-29");
});

test("store: approval PIN hash verifies only the right PIN and rejects malformed hashes", () => {
  const stored = hashPin("4821");
  assert.match(stored, /^scrypt\$[0-9a-f]+\$[0-9a-f]+$/);
  assert.equal(verifyPinHash("4821", stored), true);
  assert.equal(verifyPinHash("4822", stored), false);
  assert.equal(verifyPinHash("4821", null), false);
  assert.equal(verifyPinHash("4821", ""), false);
  assert.equal(verifyPinHash("4821", "plain$abc$def"), false);
  assert.equal(verifyPinHash("4821", "scrypt$onlysalt"), false);
  // Random salt → two hashes of the same PIN differ.
  assert.notEqual(hashPin("4821"), stored);
});

test("store: splitGst handles inclusive, exclusive and zero-tax lines", () => {
  const inc = splitGst(1180, 18, true);
  assert.equal(inc.taxable, 1000);
  assert.equal(inc.tax, 180);
  assert.equal(inc.total, 1180);

  const exc = splitGst(1000, 18, false);
  assert.equal(exc.taxable, 1000);
  assert.equal(exc.tax, 180);
  assert.equal(exc.total, 1180);

  const zero = splitGst(499, 0, true);
  assert.deepEqual(zero, { taxable: 499, tax: 0, total: 499 });

  const neg = splitGst(-50, 18, false);
  assert.deepEqual(neg, { taxable: 0, tax: 0, total: 0 });
});

test("store: discountPercent is capped and safe for zero gross", () => {
  assert.equal(discountPercent(0, 100), 0);
  assert.equal(discountPercent(1000, 150), 15);
  assert.equal(discountPercent(1000, 0), 0);
  assert.equal(discountPercent(1000, -20), 0);
  assert.equal(discountPercent(300, 100), 33.33);
});

test("store: export CSV neutralizes formula-injection cells (product/customer names)", () => {
  assert.equal(neutralizeCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
  assert.equal(neutralizeCell("+919999999999"), "'+919999999999");
  assert.equal(neutralizeCell("Whey Protein"), "Whey Protein");
  const csv = toCsv([
    ["name", "sku", "stock"],
    ["=cmd|' /C calc'!A0", "WP-001", 10],
  ]);
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.split(/\r?\n/).length >= 2);
});

test("store card: stockState green / yellow / red", () => {
  assert.equal(stockState(0, 5), "out");
  assert.equal(stockState(-1, 5), "out");
  assert.equal(stockState(5, 5), "low");
  assert.equal(stockState(2, 5), "low");
  assert.equal(stockState(6, 5), "in");
  assert.equal(stockState(1, 0), "in");
});

test("store card: discountInfo computes % and saving only when price < MRP", () => {
  assert.deepEqual(discountInfo(2199, 2499), { pct: 12, save: 300 });
  assert.deepEqual(discountInfo(3299, 3999), { pct: 17.5, save: 700 });
  assert.deepEqual(discountInfo(1000, 1000), { pct: 0, save: 0 });
  assert.deepEqual(discountInfo(1200, 1000), { pct: 0, save: 0 });
  assert.deepEqual(discountInfo(0, 1000), { pct: 0, save: 0 });
});

test("store card: expiryState flags expired, near expiry (<=60d) and ok", () => {
  assert.equal(daysToExpiry("2026-12-27", "2026-12-17"), 10);
  assert.equal(daysToExpiry(null, "2026-12-17"), null);
  assert.equal(daysToExpiry("not-a-date", "2026-12-17"), null);
  assert.equal(expiryState("2026-12-16", "2026-12-17"), "expired");
  assert.equal(expiryState("2026-12-17", "2026-12-17"), "near");
  assert.equal(expiryState("2027-02-15", "2026-12-17"), "near"); // exactly 60 days
  assert.equal(expiryState("2027-02-16", "2026-12-17"), "ok"); // 61 days
  assert.equal(expiryState(null, "2026-12-17"), "none");
});

test("store card: perServingCost and chip helpers", () => {
  assert.equal(perServingCost(3299, 66), 49.98);
  assert.equal(perServingCost(3299, null), null);
  assert.equal(perServingCost(3299, 0), null);
  const variants = [
    { id: "v1", name: "Chocolate 1 kg", flavour: "Chocolate", size: "1 kg", isActive: true },
    { id: "v2", name: "Chocolate 2 kg", flavour: "Chocolate", size: "2 kg", isActive: true },
    { id: "v3", name: "Vanilla 1 kg", flavour: "Vanilla", size: "1 kg", isActive: true },
    { id: "v4", name: "Old", flavour: "Coffee", size: "4 kg", isActive: false },
  ];
  assert.deepEqual(uniqueChips(variants), { flavours: ["Chocolate", "Vanilla", "Coffee"], sizes: ["1 kg", "2 kg", "4 kg"] });
  assert.equal(pickVariant(variants, "Vanilla", "1 kg")?.id, "v3");
  assert.equal(pickVariant(variants, "Chocolate", "2 kg")?.id, "v2");
  // Only flavour chosen → first active matching flavour.
  assert.equal(pickVariant(variants, "Vanilla", null)?.id, "v3");
  // Only size chosen → first active matching size.
  assert.equal(pickVariant(variants, null, "2 kg")?.id, "v2");
  // Nothing chosen → first active variant.
  assert.equal(pickVariant(variants, null, null)?.id, "v1");
  // Missing combination → null.
  assert.equal(pickVariant(variants, "Vanilla", "2 kg"), null);
  // Inactive-only flavour → null.
  assert.equal(pickVariant(variants, "Coffee", null), null);
});
