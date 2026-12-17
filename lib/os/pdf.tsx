/**
 * FREAK OS · PDF generation (invoices, payment receipts, membership cards)
 *
 * Uses @react-pdf/renderer for server-side PDF generation.
 * Call from Server Actions or Route Handlers only (not client components).
 */

import fs from "node:fs";
import path from "node:path";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDateIST, formatDateTimeIST } from "./format";

let cachedLogo: string | null | undefined;
function getLogoDataUri(): string | null {
  if (cachedLogo !== undefined) return cachedLogo;
  try {
    const file = path.join(process.cwd(), "public", "images", "logo.jpg");
    const buf = fs.readFileSync(file);
    cachedLogo = `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    cachedLogo = null;
  }
  return cachedLogo;
}

/** Helvetica in @react-pdf lacks the Unicode ₹ glyph; render crisp ASCII prefix. */
function pdfMoney(amount: number, currency = "INR"): string {
  const code = (currency?.trim().toUpperCase() || "INR").slice(0, 3);
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return code === "INR" ? `Rs. ${formatted}` : `${code} ${formatted}`;
}

function safeDate(iso: string): string {
  try {
    return formatDateIST(iso.slice(0, 10));
  } catch {
    return iso.slice(0, 10);
  }
}

function safeDateTime(iso: string): string {
  try {
    return formatDateTimeIST(iso);
  } catch {
    return safeDate(iso);
  }
}

function amountInWords(amount: number): string {
  const n = Math.round(Math.max(0, amount));
  if (n === 0) return "Rupees Zero Only";
  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "NineTeen".replace("T", "t"),
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x] ?? "";
    const t = Math.floor(x / 10);
    const o = x % 10;
    return `${tens[t]}${o ? ` ${ones[o]}` : ""}`.trim();
  };
  const threeDigits = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? `${ones[h]} Hundred` : ""}${rem ? `${h ? " " : ""}${twoDigits(rem)}` : ""}`.trim();
  };
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1_000);
  const rest = n % 1_000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return `Rupees ${parts.join(" ").trim()} Only`;
}

function statusColors(status: string): { bg: string; fg: string; border: string; label: string } {
  const s = status.toLowerCase();
  if (s === "paid") return { bg: "#dcfce7", fg: "#166534", border: "#86efac", label: "PAID IN FULL" };
  if (s === "partially_paid") return { bg: "#fef3c7", fg: "#92400e", border: "#fcd34d", label: "PARTIALLY PAID" };
  if (s === "void" || s === "refunded") return { bg: "#fee2e2", fg: "#991b1b", border: "#fca5a5", label: s.toUpperCase() };
  return { bg: "#dbeafe", fg: "#1e40af", border: "#93c5fd", label: s.toUpperCase() };
}

function normalizeItemDesc(item: Record<string, unknown>): string {
  return (
    (typeof item.desc === "string" && item.desc.trim()) ||
    (typeof item.label === "string" && item.label.trim()) ||
    (typeof item.name === "string" && item.name.trim()) ||
    (typeof item.title === "string" && item.title.trim()) ||
    "Gym Membership & Fitness Plan"
  );
}

/* ------------------------------------------------------------------ */
/* Shared executive document styles                                   */
/* ------------------------------------------------------------------ */

const docStyles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: "#1e293b",
    backgroundColor: "#ffffff",
    padding: 0,
    flexDirection: "column",
  },
  header: {
    backgroundColor: "#070b12",
    paddingHorizontal: 36,
    paddingVertical: 22,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 3.5,
  },
  brandWrap: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoWrap: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#1e293b",
    padding: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  logo: { width: 40, height: 40, borderRadius: 7 },
  gymName: { fontSize: 16.5, fontWeight: "bold", color: "#ffffff", letterSpacing: 0.7 },
  gymTagline: { fontSize: 8, color: "#7cc4ff", marginTop: 2, letterSpacing: 0.3 },
  gymSub: { fontSize: 7.5, color: "#94a3b8", marginTop: 2 },
  docRight: { alignItems: "flex-end" },
  docBadge: {
    fontSize: 8,
    fontWeight: "bold",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
    letterSpacing: 1.1,
  },
  docCode: { fontSize: 12, fontWeight: "bold", color: "#ffffff", marginTop: 7 },
  docDate: { fontSize: 8, color: "#94a3b8", marginTop: 2 },

  body: {
    flex: 1,
    paddingHorizontal: 36,
    paddingTop: 22,
    paddingBottom: 24,
    justifyContent: "space-between",
  },

  metaGrid: { flexDirection: "row", gap: 14, marginBottom: 18 },
  metaCardAccent: {
    flex: 1.05,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderLeftWidth: 3.5,
    borderRadius: 6,
    padding: 13,
  },
  metaCard: {
    flex: 0.95,
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 13,
  },
  sectionLabel: {
    fontSize: 7.5,
    fontWeight: "bold",
    color: "#64748b",
    letterSpacing: 0.9,
    marginBottom: 7,
  },
  personName: { fontSize: 12, fontWeight: "bold", color: "#0f172a", marginBottom: 4 },
  kvRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 3.5 },
  kvKey: { fontSize: 8.5, color: "#64748b" },
  kvVal: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a" },
  statusPill: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 4,
    borderWidth: 0.75,
    fontSize: 7.5,
    fontWeight: "bold",
    marginTop: 5,
    letterSpacing: 0.6,
  },

  table: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 18,
  },
  thead: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  th: { fontSize: 8, fontWeight: "bold", color: "#e2e8f0", letterSpacing: 0.6 },
  tr: {
    flexDirection: "row",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    alignItems: "center",
  },
  trAlt: { backgroundColor: "#f8fafc" },
  td: { fontSize: 9.5, color: "#0f172a" },

  lowerGrid: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  leftCol: { flex: 1.05, gap: 10 },
  infoPanel: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 12,
  },
  wordsText: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a", lineHeight: 1.35 },
  totalsPanel: {
    width: 242,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
  },
  totalsBody: { padding: 12, gap: 5 },
  tLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tKey: { fontSize: 8.5, color: "#475569" },
  tVal: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a" },
  grandBand: {
    backgroundColor: "#070b12",
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  grandKey: { fontSize: 9.5, fontWeight: "bold", color: "#e2e8f0" },
  grandVal: { fontSize: 12, fontWeight: "bold", color: "#38bdf8" },
  totalsFoot: {
    backgroundColor: "#f8fafc",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    gap: 4,
  },

  heroBanner: {
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
    borderLeftWidth: 4,
    borderLeftColor: "#10b981",
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 15,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  heroLabel: { fontSize: 8, fontWeight: "bold", color: "#047857", letterSpacing: 1 },
  heroAmt: { fontSize: 22, fontWeight: "bold", color: "#064e3b", marginTop: 3 },
  heroWords: { fontSize: 8, color: "#065f46", marginTop: 3 },
  heroStamp: {
    borderWidth: 1.5,
    borderColor: "#059669",
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#d1fae5",
  },
  heroStampTxt: { fontSize: 8.5, fontWeight: "bold", color: "#065f46", letterSpacing: 0.9 },

  bottomWrap: { marginTop: 20 },
  signGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 13,
    marginBottom: 12,
  },
  termsCol: { flex: 1, paddingRight: 18 },
  termsTxt: { fontSize: 7.5, color: "#64748b", lineHeight: 1.4 },
  signCol: { width: 155, alignItems: "flex-end" },
  signBadge: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderStyle: "dashed",
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 5,
    backgroundColor: "#ffffff",
  },
  signBadgeTxt: { fontSize: 7.5, fontWeight: "bold", color: "#0a8cff", letterSpacing: 0.5 },
  signOwner: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a" },
  signSub: { fontSize: 7, color: "#64748b", marginTop: 1 },

  footerBar: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: "#64748b",
  },
});

/* ------------------------------------------------------------------ */
/* GST Invoice PDF                                                    */
/* ------------------------------------------------------------------ */

export function buildInvoicePdf({
  invoiceNo,
  gymName,
  gymAddress,
  gymGstNo,
  memberName,
  memberCode,
  memberPhone,
  items,
  subtotal,
  discount,
  gst,
  total,
  paid = 0,
  status,
  issuedAt,
  payments = [],
  currency = "INR",
}: {
  invoiceNo: string;
  gymName: string;
  gymAddress?: string | null;
  gymGstNo?: string | null;
  memberName: string;
  memberCode?: string | null;
  memberPhone: string | null;
  items: { desc?: string; label?: string; name?: string; amount: number }[];
  subtotal: number;
  discount: number;
  gst: number;
  total: number;
  paid?: number;
  status: string;
  issuedAt: string;
  payments?: { amount: string; mode: string; paidAt: string }[];
  currency?: string;
}) {
  const logo = getLogoDataUri();
  const badge = statusColors(status);
  const balance = Math.max(0, total - paid);
  const halfGst = gst > 0 ? Math.round((gst / 2) * 100) / 100 : 0;
  const safeItems =
    items.length > 0
      ? items.map((it) => ({
          desc: normalizeItemDesc(it as unknown as Record<string, unknown>),
          amount: Number(it.amount ?? 0),
        }))
      : [{ desc: "Gym Membership Plan", amount: subtotal }];

  return (
    <Document title={`Invoice ${invoiceNo}`}>
      <Page size="A4" style={docStyles.page}>
        <View style={[docStyles.header, { borderBottomColor: "#0a8cff" }]}>
          <View style={docStyles.brandWrap}>
            {logo && (
              <View style={docStyles.logoWrap}>
                <Image src={logo} style={docStyles.logo} />
              </View>
            )}
            <View>
              <Text style={docStyles.gymName}>{gymName.toUpperCase()}</Text>
              <Text style={docStyles.gymTagline}>STRENGTH · CONDITIONING · NUTRITION</Text>
              <Text style={docStyles.gymSub}>
                {gymAddress || "Sadar Cantt, Jabalpur, Madhya Pradesh"}
                {gymGstNo ? `  |  GSTIN: ${gymGstNo}` : ""}
              </Text>
            </View>
          </View>
          <View style={docStyles.docRight}>
            <Text style={[docStyles.docBadge, { backgroundColor: "#0a8cff", color: "#ffffff" }]}>
              TAX INVOICE
            </Text>
            <Text style={docStyles.docCode}>{invoiceNo}</Text>
            <Text style={docStyles.docDate}>Issued on {safeDate(issuedAt)}</Text>
          </View>
        </View>

        <View style={docStyles.body}>
          <View>
            <View style={docStyles.metaGrid}>
              <View style={[docStyles.metaCardAccent, { borderLeftColor: "#0a8cff" }]}>
                <Text style={docStyles.sectionLabel}>BILLED TO</Text>
                <Text style={docStyles.personName}>{memberName}</Text>
                {memberCode && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Member ID</Text>
                    <Text style={docStyles.kvVal}>{memberCode}</Text>
                  </View>
                )}
                {memberPhone && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Phone</Text>
                    <Text style={docStyles.kvVal}>{memberPhone}</Text>
                  </View>
                )}
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Place of Supply</Text>
                  <Text style={docStyles.kvVal}>Madhya Pradesh (23)</Text>
                </View>
              </View>

              <View style={docStyles.metaCard}>
                <Text style={docStyles.sectionLabel}>INVOICE SUMMARY</Text>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Invoice Number</Text>
                  <Text style={docStyles.kvVal}>{invoiceNo}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Invoice Date</Text>
                  <Text style={docStyles.kvVal}>{safeDate(issuedAt)}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Amount Paid</Text>
                  <Text style={[docStyles.kvVal, { color: "#15803d" }]}>
                    {pdfMoney(paid, currency)}
                  </Text>
                </View>
                <Text
                  style={[
                    docStyles.statusPill,
                    { backgroundColor: badge.bg, color: badge.fg, borderColor: badge.border },
                  ]}
                >
                  {badge.label}
                </Text>
              </View>
            </View>

            <View style={docStyles.table}>
              <View style={docStyles.thead}>
                <Text style={[docStyles.th, { width: 26 }]}>#</Text>
                <Text style={[docStyles.th, { flex: 1 }]}>PARTICULARS</Text>
                <Text style={[docStyles.th, { width: 64 }]}>SAC</Text>
                <Text style={[docStyles.th, { width: 42, textAlign: "center" }]}>QTY</Text>
                <Text style={[docStyles.th, { width: 105, textAlign: "right" }]}>AMOUNT</Text>
              </View>
              {safeItems.map((item, i) => (
                <View
                  key={i}
                  style={i % 2 === 1 ? [docStyles.tr, docStyles.trAlt] : docStyles.tr}
                >
                  <Text style={[docStyles.td, { width: 26, color: "#64748b" }]}>{i + 1}</Text>
                  <Text style={[docStyles.td, { flex: 1, fontWeight: "bold" }]}>{item.desc}</Text>
                  <Text style={[docStyles.td, { width: 64, color: "#64748b", fontSize: 8.5 }]}>
                    999723
                  </Text>
                  <Text style={[docStyles.td, { width: 42, textAlign: "center", color: "#475569" }]}>
                    1
                  </Text>
                  <Text style={[docStyles.td, { width: 105, textAlign: "right", fontWeight: "bold" }]}>
                    {pdfMoney(item.amount, currency)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={docStyles.lowerGrid}>
              <View style={docStyles.leftCol}>
                <View style={docStyles.infoPanel}>
                  <Text style={docStyles.sectionLabel}>AMOUNT IN WORDS</Text>
                  <Text style={docStyles.wordsText}>{amountInWords(total)}</Text>
                </View>

                <View style={docStyles.infoPanel}>
                  <Text style={docStyles.sectionLabel}>PAYMENT TRANSACTIONS</Text>
                  {payments.length === 0 ? (
                    <Text style={docStyles.kvKey}>No payments recorded against this invoice yet.</Text>
                  ) : (
                    payments.map((p, idx) => (
                      <View key={idx} style={[docStyles.kvRow, { marginBottom: 3 }]}>
                        <Text style={docStyles.kvKey}>
                          {safeDate(p.paidAt)} · {p.mode.toUpperCase()}
                        </Text>
                        <Text style={[docStyles.kvVal, { color: "#15803d" }]}>
                          {pdfMoney(Number(p.amount), currency)}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </View>

              <View style={docStyles.totalsPanel}>
                <View style={docStyles.totalsBody}>
                  <View style={docStyles.tLine}>
                    <Text style={docStyles.tKey}>Taxable Subtotal</Text>
                    <Text style={docStyles.tVal}>{pdfMoney(subtotal, currency)}</Text>
                  </View>
                  {discount > 0 && (
                    <View style={docStyles.tLine}>
                      <Text style={docStyles.tKey}>Discount</Text>
                      <Text style={[docStyles.tVal, { color: "#15803d" }]}>
                        - {pdfMoney(discount, currency)}
                      </Text>
                    </View>
                  )}
                  {gst > 0 ? (
                    <>
                      <View style={docStyles.tLine}>
                        <Text style={docStyles.tKey}>CGST (9%)</Text>
                        <Text style={docStyles.tVal}>{pdfMoney(halfGst, currency)}</Text>
                      </View>
                      <View style={docStyles.tLine}>
                        <Text style={docStyles.tKey}>SGST (9%)</Text>
                        <Text style={docStyles.tVal}>{pdfMoney(gst - halfGst, currency)}</Text>
                      </View>
                    </>
                  ) : (
                    <View style={docStyles.tLine}>
                      <Text style={docStyles.tKey}>GST / Tax</Text>
                      <Text style={docStyles.tVal}>{pdfMoney(0, currency)}</Text>
                    </View>
                  )}
                </View>

                <View style={docStyles.grandBand}>
                  <Text style={docStyles.grandKey}>GRAND TOTAL</Text>
                  <Text style={docStyles.grandVal}>{pdfMoney(total, currency)}</Text>
                </View>

                <View style={docStyles.totalsFoot}>
                  <View style={docStyles.tLine}>
                    <Text style={docStyles.tKey}>Total Paid</Text>
                    <Text style={[docStyles.tVal, { color: "#15803d" }]}>
                      {pdfMoney(paid, currency)}
                    </Text>
                  </View>
                  <View style={docStyles.tLine}>
                    <Text style={docStyles.tKey}>Balance Due</Text>
                    <Text
                      style={[
                        docStyles.tVal,
                        { color: balance > 0 ? "#b45309" : "#15803d" },
                      ]}
                    >
                      {pdfMoney(balance, currency)}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          <View style={docStyles.bottomWrap}>
            <View style={docStyles.signGrid}>
              <View style={docStyles.termsCol}>
                <Text style={docStyles.sectionLabel}>TERMS &amp; CONDITIONS</Text>
                <Text style={docStyles.termsTxt}>
                  1. Gym membership &amp; PT packages are non-refundable and non-transferable unless approved by management.{"\n"}
                  2. Please carry your digital QR pass for daily entry &amp; attendance verification.{"\n"}
                  3. Subject to Jabalpur jurisdiction.
                </Text>
              </View>
              <View style={docStyles.signCol}>
                <View style={docStyles.signBadge}>
                  <Text style={docStyles.signBadgeTxt}>VERIFIED DIGITAL INVOICE</Text>
                </View>
                <Text style={docStyles.signOwner}>For {gymName}</Text>
                <Text style={docStyles.signSub}>Authorized Signatory</Text>
              </View>
            </View>

            <View style={docStyles.footerBar}>
              <Text>{gymName} · Official Tax Invoice</Text>
              <Text>Generated via FREAK OS · No physical signature required</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/* ------------------------------------------------------------------ */
/* Payment Receipt PDF                                                */
/* ------------------------------------------------------------------ */

export function buildReceiptPdf({
  receiptNo,
  gymName,
  gymAddress,
  gymGstNo,
  memberName,
  memberCode,
  memberPhone,
  amount,
  mode,
  status,
  paidAt,
  txnId,
  invoiceNo,
  invoiceTotal,
  invoicePaid,
  items = [],
  currency = "INR",
}: {
  receiptNo: string;
  gymName: string;
  gymAddress?: string | null;
  gymGstNo?: string | null;
  memberName: string;
  memberCode: string;
  memberPhone: string | null;
  amount: number;
  mode: string;
  status: string;
  paidAt: string;
  txnId?: string | null;
  invoiceNo?: string | null;
  invoiceTotal?: number | null;
  invoicePaid?: number | null;
  items?: { desc?: string; label?: string; name?: string; amount: number }[];
  currency?: string;
}) {
  const logo = getLogoDataUri();
  const balance =
    invoiceTotal != null && invoicePaid != null ? Math.max(0, invoiceTotal - invoicePaid) : null;
  const safeItems = items.map((it) => ({
    desc: normalizeItemDesc(it as unknown as Record<string, unknown>),
    amount: Number(it.amount ?? 0),
  }));

  return (
    <Document title={`Payment Receipt ${receiptNo}`}>
      <Page size="A4" style={docStyles.page}>
        <View style={[docStyles.header, { borderBottomColor: "#10b981" }]}>
          <View style={docStyles.brandWrap}>
            {logo && (
              <View style={docStyles.logoWrap}>
                <Image src={logo} style={docStyles.logo} />
              </View>
            )}
            <View>
              <Text style={docStyles.gymName}>{gymName.toUpperCase()}</Text>
              <Text style={[docStyles.gymTagline, { color: "#6ee7b7" }]}>
                STRENGTH · CONDITIONING · NUTRITION
              </Text>
              <Text style={docStyles.gymSub}>
                {gymAddress || "Sadar Cantt, Jabalpur, Madhya Pradesh"}
                {gymGstNo ? `  |  GSTIN: ${gymGstNo}` : ""}
              </Text>
            </View>
          </View>
          <View style={docStyles.docRight}>
            <Text style={[docStyles.docBadge, { backgroundColor: "#10b981", color: "#052e16" }]}>
              PAYMENT RECEIPT
            </Text>
            <Text style={docStyles.docCode}>{receiptNo}</Text>
            <Text style={docStyles.docDate}>{safeDateTime(paidAt)}</Text>
          </View>
        </View>

        <View style={docStyles.body}>
          <View>
            <View style={docStyles.heroBanner}>
              <View style={{ flex: 1, paddingRight: 14 }}>
                <Text style={docStyles.heroLabel}>AMOUNT RECEIVED</Text>
                <Text style={docStyles.heroAmt}>{pdfMoney(amount, currency)}</Text>
                <Text style={docStyles.heroWords}>{amountInWords(amount)}</Text>
              </View>
              <View style={docStyles.heroStamp}>
                <Text style={docStyles.heroStampTxt}>
                  {status.toLowerCase() === "paid" ? "PAYMENT CONFIRMED" : status.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={docStyles.metaGrid}>
              <View style={[docStyles.metaCardAccent, { borderLeftColor: "#10b981" }]}>
                <Text style={docStyles.sectionLabel}>RECEIVED FROM</Text>
                <Text style={docStyles.personName}>{memberName}</Text>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Member ID</Text>
                  <Text style={docStyles.kvVal}>{memberCode}</Text>
                </View>
                {memberPhone && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Phone</Text>
                    <Text style={docStyles.kvVal}>{memberPhone}</Text>
                  </View>
                )}
              </View>

              <View style={docStyles.metaCard}>
                <Text style={docStyles.sectionLabel}>PAYMENT DETAILS</Text>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Receipt No</Text>
                  <Text style={docStyles.kvVal}>{receiptNo}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Payment Mode</Text>
                  <Text style={docStyles.kvVal}>{mode.toUpperCase()}</Text>
                </View>
                {invoiceNo && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Against Invoice</Text>
                    <Text style={docStyles.kvVal}>{invoiceNo}</Text>
                  </View>
                )}
                {txnId && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Transaction Ref</Text>
                    <Text style={docStyles.kvVal}>{txnId}</Text>
                  </View>
                )}
                {balance != null && (
                  <View style={docStyles.kvRow}>
                    <Text style={docStyles.kvKey}>Remaining Balance</Text>
                    <Text
                      style={[
                        docStyles.kvVal,
                        { color: balance > 0 ? "#b45309" : "#15803d" },
                      ]}
                    >
                      {balance === 0 ? "Settled (Rs. 0.00)" : pdfMoney(balance, currency)}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <View style={docStyles.table}>
              <View style={docStyles.thead}>
                <Text style={[docStyles.th, { width: 26 }]}>#</Text>
                <Text style={[docStyles.th, { flex: 1 }]}>PAYMENT FOR / PARTICULARS</Text>
                <Text style={[docStyles.th, { width: 80 }]}>MODE</Text>
                <Text style={[docStyles.th, { width: 110, textAlign: "right" }]}>AMOUNT</Text>
              </View>
              {(safeItems.length > 0
                ? safeItems
                : [{ desc: "Gym Membership Fee Payment", amount }]
              ).map((it, i) => (
                <View
                  key={i}
                  style={i % 2 === 1 ? [docStyles.tr, docStyles.trAlt] : docStyles.tr}
                >
                  <Text style={[docStyles.td, { width: 26, color: "#64748b" }]}>{i + 1}</Text>
                  <Text style={[docStyles.td, { flex: 1, fontWeight: "bold" }]}>{it.desc}</Text>
                  <Text style={[docStyles.td, { width: 80, color: "#475569", fontSize: 8.5 }]}>
                    {mode.toUpperCase()}
                  </Text>
                  <Text style={[docStyles.td, { width: 110, textAlign: "right", fontWeight: "bold" }]}>
                    {pdfMoney(it.amount, currency)}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={docStyles.bottomWrap}>
            <View style={docStyles.signGrid}>
              <View style={docStyles.termsCol}>
                <Text style={docStyles.sectionLabel}>ACKNOWLEDGEMENT</Text>
                <Text style={docStyles.termsTxt}>
                  Thank you for training with {gymName}. This official receipt confirms payment of{" "}
                  {pdfMoney(amount, currency)} received via {mode.toUpperCase()} on {safeDate(paidAt)}.{"\n"}
                  Keep this receipt for membership verification and tax records.
                </Text>
              </View>
              <View style={docStyles.signCol}>
                <View style={[docStyles.signBadge, { borderColor: "#10b981" }]}>
                  <Text style={[docStyles.signBadgeTxt, { color: "#059669" }]}>
                    VERIFIED RECEIPT
                  </Text>
                </View>
                <Text style={docStyles.signOwner}>For {gymName}</Text>
                <Text style={docStyles.signSub}>Authorized Signatory</Text>
              </View>
            </View>

            <View style={docStyles.footerBar}>
              <Text>{gymName} · Official Payment Receipt</Text>
              <Text>Generated via FREAK OS · Valid without physical signature</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/* ------------------------------------------------------------------ */
/* P&L Summary PDF                                                    */
/* ------------------------------------------------------------------ */

export function buildPnlPdf({
  gymName,
  gymAddress,
  gymGstNo,
  periodLabel,
  fromDate,
  toDate,
  collection,
  expenses,
  profit,
  duesPending,
  activeMembers,
  newJoins,
  byMode,
  expenseByCategory,
  planBreakdown,
  currency = "INR",
}: {
  gymName: string;
  gymAddress?: string | null;
  gymGstNo?: string | null;
  periodLabel: string;
  fromDate: string;
  toDate: string;
  collection: number;
  expenses: number;
  profit: number;
  duesPending: number;
  activeMembers: number;
  newJoins: number;
  byMode: { label: string; amount: number }[];
  expenseByCategory: { category: string; amount: number; count: number }[];
  planBreakdown: { name: string; members: number; revenue: number }[];
  currency?: string;
}) {
  const logo = getLogoDataUri();
  const margin = collection > 0 ? Math.round((profit / collection) * 100) : 0;

  return (
    <Document title={`P&L Report (${periodLabel})`}>
      <Page size="A4" style={docStyles.page}>
        <View style={[docStyles.header, { borderBottomColor: "#0a8cff" }]}>
          <View style={docStyles.brandWrap}>
            {logo && (
              <View style={docStyles.logoWrap}>
                <Image src={logo} style={docStyles.logo} />
              </View>
            )}
            <View>
              <Text style={docStyles.gymName}>{gymName.toUpperCase()}</Text>
              <Text style={docStyles.gymTagline}>PROFIT &amp; LOSS STATEMENT</Text>
              <Text style={docStyles.gymSub}>
                {gymAddress || "Sadar Cantt, Jabalpur, Madhya Pradesh"}
                {gymGstNo ? `  |  GSTIN: ${gymGstNo}` : ""}
              </Text>
            </View>
          </View>
          <View style={docStyles.docRight}>
            <Text style={[docStyles.docBadge, { backgroundColor: "#0a8cff", color: "#ffffff" }]}>
              FINANCIAL REPORT
            </Text>
            <Text style={docStyles.docCode}>{periodLabel.toUpperCase()}</Text>
            <Text style={docStyles.docDate}>
              {safeDate(fromDate)} – {safeDate(toDate)}
            </Text>
          </View>
        </View>

        <View style={docStyles.body}>
          <View>
            <View style={docStyles.metaGrid}>
              <View style={[docStyles.metaCardAccent, { borderLeftColor: profit >= 0 ? "#10b981" : "#ef4444" }]}>
                <Text style={docStyles.sectionLabel}>NET PROFIT / LOSS</Text>
                <Text style={[docStyles.heroAmt, { fontSize: 18, color: profit >= 0 ? "#065f46" : "#b91c1c" }]}>
                  {pdfMoney(profit, currency)}
                </Text>
                <Text style={docStyles.kvKey}>Profit Margin: {margin}%</Text>
              </View>
              <View style={docStyles.metaCard}>
                <Text style={docStyles.sectionLabel}>PERIOD SUMMARY</Text>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Total Collection</Text>
                  <Text style={[docStyles.kvVal, { color: "#15803d" }]}>{pdfMoney(collection, currency)}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Total Expenses</Text>
                  <Text style={[docStyles.kvVal, { color: "#b91c1c" }]}>{pdfMoney(expenses, currency)}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Dues Pending</Text>
                  <Text style={docStyles.kvVal}>{pdfMoney(duesPending, currency)}</Text>
                </View>
                <View style={docStyles.kvRow}>
                  <Text style={docStyles.kvKey}>Members / New Joins</Text>
                  <Text style={docStyles.kvVal}>{activeMembers} active · {newJoins} new</Text>
                </View>
              </View>
            </View>

            <View style={docStyles.table}>
              <View style={docStyles.thead}>
                <Text style={[docStyles.th, { flex: 1 }]}>EXPENSE CATEGORY</Text>
                <Text style={[docStyles.th, { width: 70, textAlign: "center" }]}>ENTRIES</Text>
                <Text style={[docStyles.th, { width: 110, textAlign: "right" }]}>AMOUNT</Text>
              </View>
              {(expenseByCategory.length > 0 ? expenseByCategory : [{ category: "No expenses in period", count: 0, amount: 0 }]).map((e, i) => (
                <View key={i} style={i % 2 === 1 ? [docStyles.tr, docStyles.trAlt] : docStyles.tr}>
                  <Text style={[docStyles.td, { flex: 1, fontWeight: "bold" }]}>{e.category}</Text>
                  <Text style={[docStyles.td, { width: 70, textAlign: "center" }]}>{e.count}</Text>
                  <Text style={[docStyles.td, { width: 110, textAlign: "right", fontWeight: "bold" }]}>
                    {pdfMoney(e.amount, currency)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={docStyles.lowerGrid}>
              <View style={[docStyles.infoPanel, { flex: 1 }]}>
                <Text style={docStyles.sectionLabel}>COLLECTION BY MODE</Text>
                {byMode.length === 0 ? (
                  <Text style={docStyles.kvKey}>No collections in period.</Text>
                ) : (
                  byMode.map((m, i) => (
                    <View key={i} style={docStyles.kvRow}>
                      <Text style={docStyles.kvKey}>{m.label.toUpperCase()}</Text>
                      <Text style={docStyles.kvVal}>{pdfMoney(m.amount, currency)}</Text>
                    </View>
                  ))
                )}
              </View>
              <View style={[docStyles.infoPanel, { flex: 1 }]}>
                <Text style={docStyles.sectionLabel}>PLAN-WISE REVENUE</Text>
                {planBreakdown.length === 0 ? (
                  <Text style={docStyles.kvKey}>No plan subscriptions in period.</Text>
                ) : (
                  planBreakdown.slice(0, 6).map((p, i) => (
                    <View key={i} style={docStyles.kvRow}>
                      <Text style={docStyles.kvKey}>{p.name} ({p.members})</Text>
                      <Text style={docStyles.kvVal}>{pdfMoney(p.revenue, currency)}</Text>
                    </View>
                  ))
                )}
              </View>
            </View>
          </View>

          <View style={docStyles.bottomWrap}>
            <View style={docStyles.footerBar}>
              <Text>{gymName} · Financial Summary ({periodLabel})</Text>
              <Text>Generated via FREAK OS</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

/* ------------------------------------------------------------------ */
/* Membership card PDF                                                */
/* ------------------------------------------------------------------ */

const cardStyles = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 10, backgroundColor: "#05070a", color: "#fff", padding: 0 },
  card: {
    width: 300,
    height: 180,
    backgroundColor: "#0a0e13",
    borderWidth: 1,
    borderColor: "#0a8cff",
    borderRadius: 12,
    padding: 16,
    margin: 16,
    alignItems: "center",
  },
  header: { width: "100%", flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  headerBadge: { fontSize: 8, color: "#94a3b8", fontWeight: "bold", letterSpacing: 1 },
  gymName: { fontSize: 12, fontWeight: "bold", color: "#0a8cff" },
  memberName: { fontSize: 14, fontWeight: "bold", color: "#fff", marginTop: 4 },
  memberCode: { fontSize: 10, color: "#7cc4ff", fontWeight: "bold", marginTop: 2, marginBottom: 6 },
  detailRow: { width: "100%", flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  detailLabel: { fontSize: 8, color: "#666" },
  detailValue: { fontSize: 10, color: "#ccc" },
  qrPlaceholder: { marginTop: 10, fontSize: 8, color: "#666" },
});

export function buildMembershipCardPdf({
  memberCode,
  memberName,
  planName,
  validTill,
  gymName,
}: {
  memberCode: string;
  memberName: string;
  planName: string;
  validTill: string;
  gymName: string;
}) {
  return (
    <Document>
      <Page size={[340, 230]} style={cardStyles.page}>
        <View style={cardStyles.card}>
          <View style={cardStyles.header}>
            <Text style={cardStyles.gymName}>{gymName}</Text>
            <Text style={cardStyles.headerBadge}>MEMBER CARD</Text>
          </View>
          <Text style={cardStyles.memberName}>{memberName}</Text>
          <Text style={cardStyles.memberCode}>{memberCode}</Text>
          <View style={cardStyles.detailRow}>
            <Text style={cardStyles.detailLabel}>Plan</Text>
            <Text style={cardStyles.detailValue}>{planName}</Text>
          </View>
          <View style={cardStyles.detailRow}>
            <Text style={cardStyles.detailLabel}>Valid till</Text>
            <Text style={cardStyles.detailValue}>{validTill}</Text>
          </View>
          <Text style={cardStyles.qrPlaceholder}>
            [QR Code - scan at gate for check-in]
          </Text>
        </View>
      </Page>
    </Document>
  );
}
