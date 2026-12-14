/**
 * FREAK OS · PDF generation (invoices, membership cards)
 *
 * Uses @react-pdf/renderer for server-side PDF generation.
 * Call from Server Actions or Route Handlers only (not client components).
 */

import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import { formatINR, formatMoney, formatDateIST } from "./format";

const invoiceStyles = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 10, color: "#333", padding: 40 },
  header: { flexDirection: "row", justifyContent: "space-between", mb: 20 },
  title: { fontSize: 18, fontWeight: "bold", color: "#0a8cff" },
  subtitle: { fontSize: 10, color: "#666" },
  meta: { flexDirection: "row", justifyContent: "space-between", mb: 20 },
  metaCol: { flex: 1 },
  label: { fontSize: 8, fontWeight: "bold", color: "#666", mb: 2 },
  value: { fontSize: 10, mb: 4 },
  table: { width: "100%", borderBottomWidth: 1, borderColor: "#ccc", mb: 20 },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#f5f5f5",
    pb: 6,
    pt: 6,
    fontSize: 9,
    fontWeight: "bold",
    color: "#333",
  },
  tableCell: {
    flex: 1,
    pb: 6,
    pt: 6,
    fontSize: 9,
    color: "#333",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderColor: "#eee",
    pb: 6,
    pt: 6,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    mt: 10,
    borderTopWidth: 1,
    borderColor: "#333",
    pt: 8,
  },
  totalLabel: { fontSize: 10, fontWeight: "bold", mr: 10 },
  totalValue: { fontSize: 12, fontWeight: "bold", color: "#0a8cff" },
  footer: { mt: 30, fontSize: 8, color: "#999", borderTopWidth: 0.5, borderColor: "#ddd", pt: 10 },
});

export function buildInvoicePdf({
  invoiceNo,
  gymName,
  memberName,
  memberPhone,
  items,
  subtotal,
  discount,
  gst,
  total,
  status,
  issuedAt,
  currency = "INR",
}: {
  invoiceNo: string;
  gymName: string;
  memberName: string;
  memberPhone: string | null;
  items: { desc: string; amount: number }[];
  subtotal: number;
  discount: number;
  gst: number;
  total: number;
  status: string;
  issuedAt: string;
  currency?: string;
}) {
  return (
    <Document>
      <Page size="A4" style={invoiceStyles.page}>
        <View style={invoiceStyles.header}>
          <View>
            <Text style={invoiceStyles.title}>{gymName}</Text>
            <Text style={invoiceStyles.subtitle}>GST Invoice</Text>
          </View>
          <View>
            <Text style={invoiceStyles.subtitle}>Invoice No: {invoiceNo}</Text>
            <Text style={invoiceStyles.subtitle}>Date: {formatDateIST(issuedAt)}</Text>
          </View>
        </View>

        <View style={invoiceStyles.meta}>
          <View style={invoiceStyles.metaCol}>
            <Text style={invoiceStyles.label}>Bill To</Text>
            <Text style={invoiceStyles.value}>{memberName}</Text>
            {memberPhone && <Text style={invoiceStyles.value}>{memberPhone}</Text>}
          </View>
          <View style={invoiceStyles.metaCol}>
            <Text style={invoiceStyles.label}>Status</Text>
            <Text style={invoiceStyles.value}>{status}</Text>
          </View>
        </View>

        <View style={invoiceStyles.table}>
          <View style={invoiceStyles.tableHeader}>
            <Text style={invoiceStyles.tableCell}>Description</Text>
            <Text style={[invoiceStyles.tableCell, { textAlign: "right" }]}>Amount</Text>
          </View>
          {items.map((item, i) => (
            <View key={i} style={invoiceStyles.tableRow}>
              <Text style={invoiceStyles.tableCell}>{item.desc}</Text>
              <Text style={[invoiceStyles.tableCell, { textAlign: "right" }]}>{formatMoney(item.amount, currency)}</Text>
            </View>
          ))}
        </View>

        <View style={invoiceStyles.totalRow}>
          <Text style={invoiceStyles.totalLabel}>Subtotal:</Text>
          <Text style={invoiceStyles.totalValue}>{formatMoney(subtotal, currency)}</Text>
        </View>
        {discount > 0 && (
          <View style={invoiceStyles.totalRow}>
            <Text style={invoiceStyles.totalLabel}>Discount:</Text>
            <Text style={invoiceStyles.totalValue}>- {formatMoney(discount, currency)}</Text>
          </View>
        )}
        <View style={invoiceStyles.totalRow}>
          <Text style={invoiceStyles.totalLabel}>GST:</Text>
          <Text style={invoiceStyles.totalValue}>{formatMoney(gst, currency)}</Text>
        </View>
        <View style={invoiceStyles.totalRow}>
          <Text style={invoiceStyles.totalLabel}>Total:</Text>
          <Text style={invoiceStyles.totalValue}>{formatMoney(total, currency)}</Text>
        </View>

        <View style={invoiceStyles.footer}>
          <Text>This is a computer-generated invoice. No signature required.</Text>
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
    margin: 40,
    alignItems: "center",
  },
  header: { flexDirection: "row", justifyContent: "space-between", mb: 12 },
  gymName: { fontSize: 12, fontWeight: "bold", color: "#0a8cff" },
  memberName: { fontSize: 14, fontWeight: "bold", color: "#fff", mt: 4 },
  memberCode: { fontSize: 10, color: "#7cc4ff", fontWeight: "bold", mt: 2 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", mt: 6 },
  detailLabel: { fontSize: 8, color: "#666" },
  detailValue: { fontSize: 10, color: "#ccc" },
  qrPlaceholder: { mt: 10, fontSize: 8, color: "#666" },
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
      <Page size={[300, 260]} style={cardStyles.page}>
        <View style={cardStyles.card}>
          <View style={cardStyles.header}>
            <Text style={cardStyles.gymName}>{gymName}</Text>
            <Text style={cardStyles.header}>MEMBER CARD</Text>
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