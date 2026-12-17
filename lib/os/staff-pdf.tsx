/**
 * Staff payslip PDF (@react-pdf/renderer). Server-only: call from a Route
 * Handler or Server Action, never from a client component.
 */
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

const s = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9, color: "#1e293b", padding: 30 },
  header: {
    backgroundColor: "#070b12",
    borderRadius: 8,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  brand: { fontSize: 15, fontWeight: "bold", color: "#ffffff", letterSpacing: 0.6 },
  tagline: { fontSize: 7.5, color: "#7cc4ff", marginTop: 2 },
  badge: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#031018",
    backgroundColor: "#38bdf8",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 4,
    letterSpacing: 0.8,
  },
  metaGrid: { flexDirection: "row", gap: 10, marginBottom: 12 },
  card: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 10,
    backgroundColor: "#f8fafc",
  },
  label: { fontSize: 7, fontWeight: "bold", color: "#64748b", letterSpacing: 0.8, marginBottom: 5 },
  name: { fontSize: 12, fontWeight: "bold", color: "#0f172a", marginBottom: 3 },
  kv: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2.5 },
  k: { fontSize: 8, color: "#64748b" },
  v: { fontSize: 8, fontWeight: "bold", color: "#0f172a" },
  table: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 6, overflow: "hidden", marginBottom: 12 },
  thead: {
    flexDirection: "row",
    backgroundColor: "#0f172a",
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  th: { fontSize: 7.5, fontWeight: "bold", color: "#e2e8f0", letterSpacing: 0.5 },
  tr: {
    flexDirection: "row",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  trAlt: { backgroundColor: "#f8fafc" },
  td: { fontSize: 8.5, color: "#0f172a" },
  tdBold: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a" },
  totals: {
    width: 250,
    alignSelf: "flex-end",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    overflow: "hidden",
  },
  totalsBody: { padding: 10, gap: 4 },
  tLine: { flexDirection: "row", justifyContent: "space-between" },
  tKey: { fontSize: 8.5, color: "#475569" },
  tVal: { fontSize: 8.5, fontWeight: "bold", color: "#0f172a" },
  grand: {
    backgroundColor: "#070b12",
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  grandKey: { fontSize: 9.5, fontWeight: "bold", color: "#e2e8f0" },
  grandVal: { fontSize: 12, fontWeight: "bold", color: "#38bdf8" },
  footer: {
    marginTop: 18,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: "#64748b",
  },
});

function money(n: number): string {
  return `Rs. ${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0)}`;
}

export type PayslipPdfData = {
  gymName: string;
  gymAddress?: string | null;
  month: string;
  staffName: string;
  employeeId: string | null;
  role: string;
  status: string;
  baseSalary: number;
  perDaySalary: number;
  workingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  overtimeHours: number;
  overtimePay: number;
  ptEarnings: number;
  commissionAmount: number;
  bonus: number;
  lateDeduction: number;
  absentDeduction: number;
  advanceRecovery: number;
  otherDeduction: number;
  gross: number;
  deductions: number;
  net: number;
  paidAmount: number;
};

export function buildPayslipPdf(d: PayslipPdfData) {
  const earningLines = [
    { label: "Base salary", amount: d.baseSalary },
    { label: `Overtime (${d.overtimeHours} h)`, amount: d.overtimePay },
    { label: "PT / session earnings", amount: d.ptEarnings },
    { label: "Commission", amount: d.commissionAmount },
    { label: "Bonus / incentive", amount: d.bonus },
  ].filter((l) => l.amount !== 0);
  const deductionLines = [
    { label: "Absent / unpaid days", amount: d.absentDeduction },
    { label: "Late deduction", amount: d.lateDeduction },
    { label: "Advance recovery", amount: d.advanceRecovery },
    { label: "Other deduction", amount: d.otherDeduction },
  ].filter((l) => l.amount !== 0);

  return (
    <Document title={`Payslip ${d.staffName} ${d.month}`}>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.brand}>{d.gymName.toUpperCase()}</Text>
            <Text style={s.tagline}>{d.gymAddress || "Staff Salary Statement"}</Text>
          </View>
          <Text style={s.badge}>PAYSLIP · {d.month}</Text>
        </View>

        <View style={s.metaGrid}>
          <View style={s.card}>
            <Text style={s.label}>EMPLOYEE</Text>
            <Text style={s.name}>{d.staffName}</Text>
            <View style={s.kv}><Text style={s.k}>Employee ID</Text><Text style={s.v}>{d.employeeId ?? "—"}</Text></View>
            <View style={s.kv}><Text style={s.k}>Role</Text><Text style={s.v}>{d.role}</Text></View>
          </View>
          <View style={s.card}>
            <Text style={s.label}>PAY PERIOD</Text>
            <Text style={s.name}>{d.month}</Text>
            <View style={s.kv}><Text style={s.k}>Working days</Text><Text style={s.v}>{d.workingDays}</Text></View>
            <View style={s.kv}><Text style={s.k}>Per-day salary</Text><Text style={s.v}>{money(d.perDaySalary)}</Text></View>
          </View>
          <View style={s.card}>
            <Text style={s.label}>ATTENDANCE</Text>
            <View style={s.kv}><Text style={s.k}>Present</Text><Text style={s.v}>{d.presentDays}</Text></View>
            <View style={s.kv}><Text style={s.k}>Paid leave</Text><Text style={s.v}>{d.paidLeaveDays}</Text></View>
            <View style={s.kv}><Text style={s.k}>Unpaid leave</Text><Text style={s.v}>{d.unpaidLeaveDays}</Text></View>
            <View style={s.kv}><Text style={s.k}>Absent</Text><Text style={s.v}>{d.absentDays}</Text></View>
          </View>
        </View>

        <View style={s.table}>
          <View style={s.thead}>
            <Text style={[s.th, { flex: 1 }]}>EARNINGS</Text>
            <Text style={[s.th, { width: 100, textAlign: "right" }]}>AMOUNT</Text>
          </View>
          {earningLines.length === 0 ? (
            <View style={s.tr}><Text style={[s.td, { flex: 1 }]}>No earnings</Text><Text style={[s.td, { width: 100, textAlign: "right" }]}>{money(0)}</Text></View>
          ) : (
            earningLines.map((l, i) => (
              <View key={l.label} style={i % 2 === 1 ? [s.tr, s.trAlt] : s.tr}>
                <Text style={[s.td, { flex: 1 }]}>{l.label}</Text>
                <Text style={[s.tdBold, { width: 100, textAlign: "right" }]}>{money(l.amount)}</Text>
              </View>
            ))
          )}
          <View style={s.thead}>
            <Text style={[s.th, { flex: 1 }]}>DEDUCTIONS</Text>
            <Text style={[s.th, { width: 100, textAlign: "right" }]}>AMOUNT</Text>
          </View>
          {deductionLines.length === 0 ? (
            <View style={s.tr}><Text style={[s.td, { flex: 1 }]}>No deductions</Text><Text style={[s.td, { width: 100, textAlign: "right" }]}>{money(0)}</Text></View>
          ) : (
            deductionLines.map((l, i) => (
              <View key={l.label} style={i % 2 === 1 ? [s.tr, s.trAlt] : s.tr}>
                <Text style={[s.td, { flex: 1 }]}>{l.label}</Text>
                <Text style={[s.tdBold, { width: 100, textAlign: "right", color: "#b91c1c" }]}>- {money(l.amount)}</Text>
              </View>
            ))
          )}
        </View>

        <View style={s.totals}>
          <View style={s.totalsBody}>
            <View style={s.tLine}><Text style={s.tKey}>Gross earnings</Text><Text style={s.tVal}>{money(d.gross)}</Text></View>
            <View style={s.tLine}><Text style={s.tKey}>Total deductions</Text><Text style={[s.tVal, { color: "#b91c1c" }]}>- {money(d.deductions)}</Text></View>
            <View style={s.tLine}><Text style={s.tKey}>Paid so far</Text><Text style={[s.tVal, { color: "#15803d" }]}>{money(d.paidAmount)}</Text></View>
          </View>
          <View style={s.grand}>
            <Text style={s.grandKey}>NET PAY</Text>
            <Text style={s.grandVal}>{money(d.net)}</Text>
          </View>
        </View>

        <View style={s.footer}>
          <Text>Status: {d.status.toUpperCase()} · Generated by FREAK OS</Text>
          <Text>Computer-generated payslip · No signature required</Text>
        </View>
      </Page>
    </Document>
  );
}
