import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";

export type StoreDocPdf = {
  title: string;
  docNo: string;
  storeName: string;
  storeAddress?: string | null;
  storeGstin?: string | null;
  storePhone?: string | null;
  meta: { label: string; value: string }[];
  columns: { key: string; label: string; width?: number; align?: "left" | "right" }[];
  rows: Record<string, string | number>[];
  totals: { label: string; value: string }[];
  footer?: string | null;
};

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#111827" },
  header: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#111827", paddingBottom: 8, marginBottom: 10 },
  storeName: { fontSize: 15, fontFamily: "Helvetica-Bold" },
  title: { fontSize: 13, fontFamily: "Helvetica-Bold", textAlign: "right" },
  docNo: { fontSize: 10, textAlign: "right", marginTop: 2 },
  small: { fontSize: 8, color: "#4b5563", marginTop: 1 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 8 },
  metaItem: { width: "50%", flexDirection: "row", marginBottom: 3 },
  metaLabel: { color: "#4b5563", width: 90 },
  tableHead: { flexDirection: "row", backgroundColor: "#f3f4f6", borderTopWidth: 0.5, borderBottomWidth: 0.5, borderColor: "#9ca3af", paddingVertical: 4 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb", paddingVertical: 4 },
  cell: { paddingHorizontal: 3 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8 },
  right: { textAlign: "right" },
  totals: { marginTop: 10, alignSelf: "flex-end", width: "45%" },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  totalStrong: { flexDirection: "row", justifyContent: "space-between", paddingTop: 4, marginTop: 3, borderTopWidth: 1, borderTopColor: "#111827", fontFamily: "Helvetica-Bold", fontSize: 10 },
  footer: { marginTop: 16, paddingTop: 8, borderTopWidth: 0.5, borderTopColor: "#9ca3af", fontSize: 8, color: "#4b5563" },
});

/** Server-side A4 PDF for store documents (invoices, purchase orders, purchase bills). */
export async function renderStoreDocPdf(opts: StoreDocPdf): Promise<Buffer> {
  const doc = (
    <Document>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View style={{ maxWidth: "60%" }}>
            <Text style={s.storeName}>{opts.storeName || "THE FREAK GYM"}</Text>
            {opts.storeAddress ? <Text style={s.small}>{opts.storeAddress}</Text> : null}
            {opts.storePhone ? <Text style={s.small}>Phone: {opts.storePhone}</Text> : null}
            {opts.storeGstin ? <Text style={s.small}>GSTIN: {opts.storeGstin}</Text> : null}
          </View>
          <View>
            <Text style={s.title}>{opts.title}</Text>
            <Text style={s.docNo}>{opts.docNo}</Text>
          </View>
        </View>

        <View style={s.metaRow}>
          {opts.meta.map((m, i) => (
            <View key={i} style={s.metaItem}>
              <Text style={s.metaLabel}>{m.label}</Text>
              <Text>{m.value}</Text>
            </View>
          ))}
        </View>

        <View style={s.tableHead}>
          {opts.columns.map((c) => (
            <Text key={c.key} style={[s.cell, s.th, { width: `${c.width ?? 100 / opts.columns.length}%` }, c.align === "right" ? s.right : {}]}>
              {c.label}
            </Text>
          ))}
        </View>
        {opts.rows.map((r, ri) => (
          <View key={ri} style={s.tableRow} wrap={false}>
            {opts.columns.map((c) => (
              <Text key={c.key} style={[s.cell, { width: `${c.width ?? 100 / opts.columns.length}%` }, c.align === "right" ? s.right : {}]}>
                {String(r[c.key] ?? "")}
              </Text>
            ))}
          </View>
        ))}

        <View style={s.totals}>
          {opts.totals.map((t, i) => (
            <View key={i} style={i === opts.totals.length - 1 ? s.totalStrong : s.totalRow}>
              <Text>{t.label}</Text>
              <Text>{t.value}</Text>
            </View>
          ))}
        </View>

        {opts.footer ? (
          <View style={s.footer}>
            <Text>{opts.footer}</Text>
          </View>
        ) : null}
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}

export function pdfResponse(buf: Buffer, filename: string, inline = true): Response {
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
    },
  });
}
