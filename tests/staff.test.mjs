import test from "node:test";
import assert from "node:assert/strict";

import {
  computePayslip,
  hoursBetween,
  leaveDaysBetween,
  workingDaysInMonth,
  round2,
} from "../lib/os/staff-payroll.ts";
import { decryptField, encryptField, maskSecret } from "../lib/os/field-crypto.ts";

test("staff payroll: full attendance pays the full monthly salary", () => {
  const p = computePayslip({
    monthlySalary: 30000,
    workingDays: 26,
    presentDays: 26,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    absentDays: 0,
    overtimeHours: 0,
    overtimeRate: 0,
    perSessionEarnings: 0,
    commissionAmount: 0,
    bonus: 0,
    lateDeduction: 0,
    advanceRecovery: 0,
    otherDeduction: 0,
  });
  assert.equal(p.net, 30000);
  assert.equal(p.absentDeduction, 0);
});

test("staff payroll: unpaid leave and absences are deducted per day", () => {
  const p = computePayslip({
    monthlySalary: 26000,
    workingDays: 26,
    presentDays: 23,
    paidLeaveDays: 1,
    unpaidLeaveDays: 1,
    absentDays: 1,
    overtimeHours: 0,
    overtimeRate: 0,
    perSessionEarnings: 0,
    commissionAmount: 0,
    bonus: 0,
    lateDeduction: 0,
    advanceRecovery: 0,
    otherDeduction: 0,
  });
  // ₹1000/day × (1 absent + 1 unpaid leave)
  assert.equal(p.perDaySalary, 1000);
  assert.equal(p.absentDeduction, 2000);
  assert.equal(p.net, 24000);
});

test("staff payroll: overtime, PT, commission and bonus add up; advance recovers", () => {
  const p = computePayslip({
    monthlySalary: 20000,
    workingDays: 25,
    presentDays: 25,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    absentDays: 0,
    overtimeHours: 5,
    overtimeRate: 200,
    perSessionEarnings: 4000,
    commissionAmount: 1500,
    bonus: 500,
    lateDeduction: 100,
    advanceRecovery: 2000,
    otherDeduction: 0,
  });
  assert.equal(p.overtimePay, 1000);
  assert.equal(p.gross, 27000);
  assert.equal(p.deductions, 2100);
  assert.equal(p.net, 24900);
});

test("staff payroll: net never goes negative", () => {
  const p = computePayslip({
    monthlySalary: 5000,
    workingDays: 26,
    presentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    absentDays: 26,
    overtimeHours: 0,
    overtimeRate: 0,
    perSessionEarnings: 0,
    commissionAmount: 0,
    bonus: 0,
    lateDeduction: 0,
    advanceRecovery: 4000,
    otherDeduction: 0,
  });
  assert.equal(p.net, 0);
});

test("staff payroll: zero working days never divides by zero", () => {
  const p = computePayslip({
    monthlySalary: 10000,
    workingDays: 0,
    presentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    absentDays: 0,
    overtimeHours: 0,
    overtimeRate: 0,
    perSessionEarnings: 0,
    commissionAmount: 0,
    bonus: 0,
    lateDeduction: 0,
    advanceRecovery: 0,
    otherDeduction: 0,
  });
  assert.equal(p.perDaySalary, 0);
});

test("staff payroll: leave days are inclusive and invalid ranges are 0", () => {
  assert.equal(leaveDaysBetween("2026-12-01", "2026-12-01"), 1);
  assert.equal(leaveDaysBetween("2026-12-01", "2026-12-05"), 5);
  assert.equal(leaveDaysBetween("2026-12-05", "2026-12-01"), 0);
  assert.equal(leaveDaysBetween("junk", "2026-12-01"), 0);
});

test("staff payroll: hours between punches clamp negatives", () => {
  assert.equal(hoursBetween("2026-12-01T09:00:00.000Z", "2026-12-01T17:30:00.000Z"), 8.5);
  assert.equal(hoursBetween("2026-12-01T17:00:00.000Z", "2026-12-01T09:00:00.000Z"), 0);
});

test("staff payroll: working days exclude weekly offs", () => {
  // Dec 2026 has 31 days and 4 Sundays (6, 13, 20, 27)
  assert.equal(workingDaysInMonth("2026-12", [0]), 27);
  assert.equal(workingDaysInMonth("2026-12", []), 31);
  assert.equal(workingDaysInMonth("junk", []), 0);
});

test("staff payroll: round2 avoids float noise", () => {
  assert.equal(round2(0.1 + 0.2), 0.3);
  assert.equal(round2(1234.567), 1234.57);
});

test("field crypto: encrypt/decrypt roundtrip and tamper rejection", () => {
  const plain = "1234 5678 9012";
  const enc = encryptField(plain);
  assert.ok(enc.startsWith("v1:"));
  assert.notEqual(enc, plain);
  assert.equal(decryptField(enc), plain);
  assert.equal(decryptField(enc.slice(0, -2) + "xx"), null);
  assert.equal(decryptField("plain-text"), null);
  assert.equal(decryptField(null), null);
});

test("field crypto: mask keeps only the last 4 characters", () => {
  assert.equal(maskSecret("123456789012"), "XXXXXXXX 9012");
  assert.equal(maskSecret("ABC1234"), "XXX 1234");
  assert.equal(maskSecret("1234"), "1234");
  assert.equal(maskSecret(""), "—");
});
