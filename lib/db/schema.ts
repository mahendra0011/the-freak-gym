/**
 * FREAK OS — core database schema (Phase 1)
 *
 * Multi-tenant by design: every business table carries `gym_id`
 * (and `branch_id` where it matters). PostgreSQL + Row Level Security
 * policies live in `lib/db/rls.sql`.
 *
 * Conventions:
 * - money: numeric(10,2) (returned as string by the driver)
 * - business dates: `date` (ISO string), events: timestamptz
 * - timezone: Asia/Kolkata everywhere
 */
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const userRoleEnum = pgEnum("user_role", ["owner", "staff", "member"]);

export const staffPresetEnum = pgEnum("staff_preset", [
  "manager",
  "trainer",
  "receptionist",
  "accountant",
]);

export const accessLevelEnum = pgEnum("access_level", [
  "full",
  "add_only",
  "edit_only",
  "no_delete",
]);

export const storeProductStatusEnum = pgEnum("store_product_status", ["active", "inactive"]);
export const productUnitEnum = pgEnum("product_unit", [
  "pcs",
  "kg",
  "g",
  "packet",
  "bottle",
  "box",
  "pair",
  "set",
]);
export const storeCustomerTypeEnum = pgEnum("store_customer_type", ["member", "walk_in"]);
export const storeSaleStatusEnum = pgEnum("store_sale_status", [
  "paid",
  "partial",
  "due",
  "cancelled",
]);
export const storePaymentModeEnum = pgEnum("store_payment_mode", [
  "cash",
  "upi",
  "card",
  "netbanking",
  "cheque",
  "online",
  "store_credit",
]);
export const storeRefundModeEnum = pgEnum("store_refund_mode", [
  "cash",
  "upi",
  "card",
  "netbanking",
  "credit_note",
]);
export const storeReturnReasonEnum = pgEnum("store_return_reason", [
  "damaged",
  "wrong_item",
  "expired",
  "customer_refused",
  "other",
]);
export const stockMovementTypeEnum = pgEnum("stock_movement_type", [
  "opening",
  "purchase",
  "sale",
  "sale_return",
  "purchase_return",
  "adjustment",
  "count",
]);
export const stockAdjustmentReasonEnum = pgEnum("stock_adjustment_reason", [
  "damaged",
  "expired",
  "lost",
  "count_mismatch",
  "sample",
  "other",
]);
export const stockAdjustmentStatusEnum = pgEnum("stock_adjustment_status", [
  "pending",
  "approved",
  "rejected",
  "cancelled",
]);
export const stockCountStatusEnum = pgEnum("stock_count_status", [
  "counting",
  "review",
  "approved",
  "cancelled",
]);
export const purchaseOrderStatusEnum = pgEnum("purchase_order_status", [
  "draft",
  "sent",
  "partially_received",
  "received",
  "cancelled",
]);
export const purchaseStatusEnum = pgEnum("purchase_status", ["draft", "received", "cancelled"]);

export const memberStatusEnum = pgEnum("member_status", [
  "trial",
  "active",
  "expiring_soon",
  "expired",
  "frozen",
  "inactive",
  "blocked",
  "cancelled",
]);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "active",
  "expired",
  "frozen",
  "cancelled",
]);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "draft",
  "issued",
  "partially_paid",
  "paid",
  "void",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "paid",
  "failed",
  "refunded",
]);

export const paymentModeEnum = pgEnum("payment_mode", [
  "cash",
  "upi",
  "card",
  "netbanking",
  "cheque",
  "online",
]);

export const attendanceMethodEnum = pgEnum("attendance_method", [
  "qr",
  "face",
  "fingerprint",
  "manual",
  "geo",
  "card",
  "pin",
  "gateqr",
]);

export const leadStageEnum = pgEnum("lead_stage", [
  "new",
  "contacted",
  "trial_booked",
  "trial_done",
  "negotiation",
  "joined",
  "lost",
]);

export const leadTemperatureEnum = pgEnum("lead_temperature", [
  "hot",
  "warm",
  "cold",
]);

export const messageChannelEnum = pgEnum("message_channel", [
  "sms",
  "whatsapp",
  "email",
  "push",
  "in_app",
]);

/* ------------------------------------------------------------------ */
/* Identity & tenancy                                                  */
/* ------------------------------------------------------------------ */

export const gyms = pgTable("gyms", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** soft reference to users.id (circular FK, enforced by the app) */
  ownerId: uuid("owner_id"),
  plan: text("plan").notNull().default("internal"),
  brandingJson: jsonb("branding_json"),
  gstNo: text("gst_no"),
  address: text("address"),
  geo: jsonb("geo"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const branches = pgTable(
  "branches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address"),
    hoursJson: jsonb("hours_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("branches_gym_idx").on(t.gymId)]
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** nullable for individual (freemium) members */
    gymId: uuid("gym_id").references(() => gyms.id, { onDelete: "set null" }),
    phone: text("phone").unique(),
    email: text("email").unique(),
    name: text("name").notNull(),
    role: userRoleEnum("role").notNull().default("member"),
    gender: text("gender"),
    dob: date("dob"),
    photoUrl: text("photo_url"),
    /** scrypt hash for owner/staff console login */
    passwordHash: text("password_hash"),
    language: text("language").notNull().default("en"),
    unitsJson: jsonb("units_json"),
    phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
    /** Set when the account owner proves inbox ownership via email OTP (self-signup flow). */
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("users_gym_idx").on(t.gymId), index("users_phone_idx").on(t.phone)]
);

export const staff = pgTable(
  "staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchIds: uuid("branch_ids").array(),
    presetRole: staffPresetEnum("preset_role").notNull().default("receptionist"),
    permissionsJson: jsonb("permissions_json"),
    accessLevel: accessLevelEnum("access_level").notNull().default("no_delete"),
    salaryJson: jsonb("salary_json"),
    /** Human-readable staff code, e.g. FRK-ST-0001 (unique per gym). */
    employeeId: text("employee_id"),
    joiningDate: date("joining_date"),
    employmentType: text("employment_type").notNull().default("full_time"),
    probationEnd: date("probation_end"),
    weeklyOff: text("weekly_off").array(),
    /** Store module: max discount % this staff member may give (owner = 100). */
    storeDiscountLimit: numeric("store_discount_limit", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    /** scrypt hash for manager-PIN approvals; null = PIN not set. */
    approvalPinHash: text("approval_pin_hash"),
    approvalPinFailedAttempts: integer("approval_pin_failed_attempts").notNull().default(0),
    approvalPinLockedUntil: timestamp("approval_pin_locked_until", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("staff_gym_idx").on(t.gymId),
    uniqueIndex("staff_employee_id_uq").on(t.gymId, t.employeeId),
  ]
);

/** Revocable sessions (token itself is a signed stateless cookie). */
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    purpose: text("purpose").notNull().default("login"),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("otp_phone_idx").on(t.phone, t.createdAt)]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id").references(() => gyms.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    beforeJson: jsonb("before_json"),
    afterJson: jsonb("after_json"),
    ip: text("ip"),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("audit_gym_at_idx").on(t.gymId, t.at)]
);

/* ------------------------------------------------------------------ */
/* Members & membership                                                */
/* ------------------------------------------------------------------ */

export const batches = pgTable(
  "batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    timing: text("timing"),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("batches_gym_idx").on(t.gymId)]
);

export const membershipPlans = pgTable(
  "membership_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull().default("monthly"),
    durationDays: integer("duration_days").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    joiningFee: numeric("joining_fee", { precision: 10, scale: 2 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("18"),
    freezeDaysAllowed: integer("freeze_days_allowed").notNull().default(0),
    accessRuleJson: jsonb("access_rule_json"),
    bonusDays: integer("bonus_days").notNull().default(0),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("plans_gym_idx").on(t.gymId)]
);

export const addonServices = pgTable(
  "addon_services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    recurring: boolean("recurring").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("addons_gym_idx").on(t.gymId)]
);

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** app account, optional (reception can create a member without app) */
    userId: uuid("user_id")
      .unique()
      .references(() => users.id, { onDelete: "set null" }),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    memberCode: text("member_code").notNull(),
    status: memberStatusEnum("status").notNull().default("active"),
    joinedOn: date("joined_on").notNull(),
    batchId: uuid("batch_id").references(() => batches.id, { onDelete: "set null" }),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    source: text("source"),
    emergencyContactJson: jsonb("emergency_contact_json"),
    medicalFlagsJson: jsonb("medical_flags_json"),
    customFieldsJson: jsonb("custom_fields_json"),
    referredBy: uuid("referred_by").references((): AnyPgColumn => members.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    /** RFID/NFC card number for card-tap check-in (gym-unique when set). */
    cardNumber: text("card_number"),
    /** Check-in PIN (scrypt hash, never the plain PIN). Null = PIN not set. */
    pinHash: text("pin_hash"),
    pinFailedAttempts: integer("pin_failed_attempts").notNull().default(0),
    pinLockedUntil: timestamp("pin_locked_until", { withTimezone: true }),
    /** Soft-delete (trash). Non-null = deleted, hidden from lists, restorable. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("members_gym_code_uq").on(t.gymId, t.memberCode),
    uniqueIndex("members_gym_card_uq").on(t.gymId, t.cardNumber),
    index("members_gym_status_idx").on(t.gymId, t.status),
    index("members_user_idx").on(t.userId),
  ]
);

export const memberDocuments = pgTable(
  "member_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // id | medical | agreement | parq
    url: text("url").notNull(),
    verified: boolean("verified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("member_docs_member_idx").on(t.memberId)]
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => membershipPlans.id),
    start: date("start").notNull(),
    end: date("end").notNull(),
    status: subscriptionStatusEnum("status").notNull().default("active"),
    frozenDays: integer("frozen_days").notNull().default(0),
    autoRenew: boolean("auto_renew").notNull().default(false),
    parentSubId: uuid("parent_sub_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("subs_member_idx").on(t.memberId),
    index("subs_end_idx").on(t.end),
  ]
);

export const freezes = pgTable("freezes", {
  id: uuid("id").primaryKey().defaultRandom(),
  subscriptionId: uuid("subscription_id")
    .notNull()
    .references(() => subscriptions.id, { onDelete: "cascade" }),
  fromDate: date("from_date").notNull(),
  toDate: date("to_date").notNull(),
  reason: text("reason"),
  fee: numeric("fee", { precision: 10, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ptPacks = pgTable(
  "pt_packs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    sessionsTotal: integer("sessions_total").notNull(),
    sessionsUsed: integer("sessions_used").notNull().default(0),
    expiry: date("expiry"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("pt_packs_member_idx").on(t.memberId)]
);

export const ptSessions = pgTable(
  "pt_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ptPackId: uuid("pt_pack_id")
      .notNull()
      .references(() => ptPacks.id, { onDelete: "cascade" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("scheduled"),
    confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
    notes: text("notes"),
  },
  (t) => [index("pt_sessions_pack_idx").on(t.ptPackId)]
);

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    type: text("type").notNull().default("percent"), // percent | flat | free_days
    value: numeric("value", { precision: 10, scale: 2 }).notNull(),
    validTo: date("valid_to"),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").notNull().default(0),
    planIds: jsonb("plan_ids"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("coupons_gym_code_uq").on(t.gymId, t.code)]
);

export const referrals = pgTable(
  "referrals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    referrerId: uuid("referrer_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    referredId: uuid("referred_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"),
    rewardJson: jsonb("reward_json"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("referrals_referrer_idx").on(t.referrerId)]
);

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    invoiceNo: text("invoice_no").notNull(),
    itemsJson: jsonb("items_json").notNull(),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    discount: numeric("discount", { precision: 10, scale: 2 }).notNull().default("0"),
    gst: numeric("gst", { precision: 10, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 10, scale: 2 }).notNull(),
    status: invoiceStatusEnum("status").notNull().default("issued"),
    notes: text("notes"),
    pdfUrl: text("pdf_url"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("invoices_gym_no_uq").on(t.gymId, t.invoiceNo),
    index("invoices_member_idx").on(t.memberId),
  ]
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    mode: paymentModeEnum("mode").notNull(),
    /** gateway transaction / idempotency key */
    txnId: text("txn_id").unique(),
    providerRef: text("provider_ref"),
    status: paymentStatusEnum("status").notNull().default("paid"),
    receivedBy: uuid("received_by").references(() => users.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("payments_member_idx").on(t.memberId),
    index("payments_paid_at_idx").on(t.paidAt),
    // invoice-wise balance/paid queries (billing, razorpay, reports) isi par filter karti are.
    index("payments_invoice_idx").on(t.invoiceId),
  ]
);

export const dues = pgTable(
  "dues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    dueDate: date("due_date").notNull(),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    status: text("status").notNull().default("pending"), // pending | paid | waived
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("dues_invoice_idx").on(t.invoiceId), index("dues_status_idx").on(t.status)]
);

export const creditNotes = pgTable("credit_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
  invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  reason: text("reason"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const cashBook = pgTable(
  "cash_book",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    opening: numeric("opening", { precision: 10, scale: 2 }).notNull().default("0"),
    closing: numeric("closing", { precision: 10, scale: 2 }).notNull().default("0"),
    difference: numeric("difference", { precision: 10, scale: 2 }).notNull().default("0"),
    closedBy: uuid("closed_by").references(() => users.id, { onDelete: "set null" }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("cash_book_gym_date_uq").on(t.gymId, t.date)]
);

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    category: text("category").notNull(),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    date: date("date").notNull(),
    mode: paymentModeEnum("mode").notNull().default("cash"),
    vendor: text("vendor"),
    receiptUrl: text("receipt_url"),
    notes: text("notes"),
    recurringRule: text("recurring_rule"),
    /** gym = membership/gym expense, store = store P&L, general = shared. */
    scope: text("scope").notNull().default("gym"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("expenses_gym_date_idx").on(t.gymId, t.date)]
);

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

export const attendance = pgTable(
  "attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    checkIn: timestamp("check_in", { withTimezone: true }).defaultNow().notNull(),
    checkOut: timestamp("check_out", { withTimezone: true }),
    method: attendanceMethodEnum("method").notNull().default("qr"),
    deviceId: text("device_id"),
    verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    index("attendance_member_idx").on(t.memberId, t.checkIn),
    index("attendance_checkin_idx").on(t.checkIn),
  ]
);

export const staffAttendance = pgTable(
  "staff_attendance",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id").references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    /** IST business date for the shift this punch belongs to. */
    workDate: date("work_date"),
    inAt: timestamp("in_at", { withTimezone: true }).defaultNow().notNull(),
    outAt: timestamp("out_at", { withTimezone: true }),
    /** present | late | absent | leave | half_day | week_off | holiday */
    status: text("status").notNull().default("present"),
    /** app | qr | biometric | geo | manual */
    method: text("method").notNull().default("app"),
    notes: text("notes"),
    lateMinutes: integer("late_minutes").notNull().default(0),
    overtimeMinutes: integer("overtime_minutes").notNull().default(0),
    editedBy: uuid("edited_by").references(() => users.id, { onDelete: "set null" }),
    editReason: text("edit_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("staff_attendance_staff_idx").on(t.staffId),
    index("staff_attendance_gym_date_idx").on(t.gymId, t.workDate),
  ]
);

/* ------------------------------------------------------------------ */
/* CRM & comms                                                         */
/* ------------------------------------------------------------------ */

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    source: text("source"),
    interest: text("interest"),
    temperature: leadTemperatureEnum("temperature").notNull().default("warm"),
    stage: leadStageEnum("stage").notNull().default("new"),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    followUpDate: date("follow_up_date"),
    notes: text("notes"),
    lostReason: text("lost_reason"),
    convertedMemberId: uuid("converted_member_id").references(() => members.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("leads_gym_stage_idx").on(t.gymId, t.stage),
    index("leads_followup_idx").on(t.followUpDate),
    index("leads_phone_idx").on(t.phone),
  ]
);

export const leadActivities = pgTable(
  "lead_activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    note: text("note"),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lead_activities_lead_idx").on(t.leadId)]
);

export const messageTemplates = pgTable(
  "message_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    channel: messageChannelEnum("channel").notNull().default("whatsapp"),
    name: text("name").notNull(),
    body: text("body").notNull(),
    variablesJson: jsonb("variables_json"),
    approvalStatus: text("approval_status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("templates_gym_idx").on(t.gymId)]
);

export const messageLogs = pgTable(
  "message_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "set null" }),
    channel: messageChannelEnum("channel").notNull(),
    templateId: uuid("template_id").references(() => messageTemplates.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("queued"),
    cost: numeric("cost", { precision: 10, scale: 2 }).notNull().default("0"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("message_logs_gym_idx").on(t.gymId, t.createdAt)]
);

/* ------------------------------------------------------------------ */
/* Inventory & POS (I1-I5)                                             */
/* ------------------------------------------------------------------ */

export const equipment = pgTable(
  "equipment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    brand: text("brand"),
    purchaseDate: date("purchase_date"),
    cost: numeric("cost", { precision: 10, scale: 2 }),
    warrantyEnd: date("warranty_end"),
    serviceDue: date("service_due"),
    status: text("status").notNull().default("ok"), // ok | repair | out_of_order
    qrCode: text("qr_code"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("equipment_gym_idx").on(t.gymId)]
);

export const lockers = pgTable(
  "lockers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    number: text("number").notNull(),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    rent: numeric("rent", { precision: 10, scale: 2 }).notNull().default("0"),
    dueDate: date("due_date"),
    status: text("status").notNull().default("free"), // free | occupied
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("lockers_gym_idx").on(t.gymId)]
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sku: text("sku"),
    barcode: text("barcode"),
    mrp: numeric("mrp", { precision: 10, scale: 2 }).notNull().default("0"),
    sellingPrice: numeric("selling_price", { precision: 12, scale: 2 }).notNull().default("0"),
    /** Last purchase (landed) cost. */
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }).notNull().default("0"),
    /** Weighted-average cost (4 dp). */
    avgCost: numeric("avg_cost", { precision: 12, scale: 4 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    hsnCode: text("hsn_code"),
    /** Maintained stock cache; for variant products = SUM(variants.stock). */
    stock: numeric("stock", { precision: 12, scale: 3 }).notNull().default("0"),
    reorderLevel: numeric("reorder_level", { precision: 12, scale: 3 }).notNull().default("5"),
    categoryId: uuid("category_id").references((): AnyPgColumn => storeCategories.id, {
      onDelete: "set null",
    }),
    brandId: uuid("brand_id").references((): AnyPgColumn => storeBrands.id, {
      onDelete: "set null",
    }),
    description: text("description"),
    unit: productUnitEnum("unit").notNull().default("pcs"),
    taxInclusive: boolean("tax_inclusive").notNull().default(true),
    trackExpiry: boolean("track_expiry").notNull().default(false),
    trackBatch: boolean("track_batch").notNull().default(false),
    allowNegativeStock: boolean("allow_negative_stock").notNull().default(false),
    maxDiscount: numeric("max_discount", { precision: 5, scale: 2 }),
    trainerCommission: numeric("trainer_commission", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    /** Special price for verified members (POS/card shows it separately from selling price). */
    memberPrice: numeric("member_price", { precision: 12, scale: 2 }),
    /** Goal tags e.g. ["muscle_gain","energy","recovery"]. */
    goalTags: jsonb("goal_tags").notNull().default([]),
    /** veg | nonveg | egg | na */
    foodType: text("food_type").notNull().default("na"),
    servingsPerContainer: numeric("servings_per_container", { precision: 8, scale: 2 }),
    /** One-line key info shown on product cards e.g. "24g protein per scoop". */
    keyInfo: text("key_info"),
    isBestSeller: boolean("is_best_seller").notNull().default(false),
    isAuthentic: boolean("is_authentic").notNull().default(false),
    isCombo: boolean("is_combo").notNull().default(false),
    /** Optional authenticity QR target ("Scan to verify"). */
    verifyUrl: text("verify_url"),
    showInMemberApp: boolean("show_in_member_app").notNull().default(false),
    isFreeWithPlan: boolean("is_free_with_plan").notNull().default(false),
    status: storeProductStatusEnum("status").notNull().default("active"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("products_gym_idx").on(t.gymId)]
);

/* ------------------------------------------------------------------ */
/* Classes & booking (K1-K3)                                           */
/* ------------------------------------------------------------------ */

export const gymClasses = pgTable(
  "classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    trainerId: uuid("trainer_id").references(() => staff.id, { onDelete: "set null" }),
    room: text("room"),
    days: text("days").notNull(), // e.g. "Mon,Wed,Fri"
    time: text("time").notNull(), // e.g. "18:00"
    capacity: integer("capacity").notNull().default(20),
    level: text("level").notNull().default("all"), // beginner | intermediate | all
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("classes_gym_idx").on(t.gymId)]
);

export const classBookings = pgTable(
  "class_bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    classId: uuid("class_id")
      .notNull()
      .references(() => gymClasses.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    status: text("status").notNull().default("booked"), // booked | waitlist | cancelled | no_show | done
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("class_bookings_class_date_idx").on(t.classId, t.date)]
);

/* ------------------------------------------------------------------ */
/* Communication credits (C4)                                          */
/* ------------------------------------------------------------------ */

export const creditWallet = pgTable(
  "credit_wallet",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    channel: messageChannelEnum("channel").notNull(),
    balance: numeric("balance", { precision: 12, scale: 2 }).notNull().default("0"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("credit_wallet_gym_channel_uq").on(t.gymId, t.channel)]
);

export const creditTxns = pgTable(
  "credit_txns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    channel: messageChannelEnum("channel").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    type: text("type").notNull(), // topup | usage
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("credit_txns_gym_idx").on(t.gymId, t.createdAt)]
);

/* ------------------------------------------------------------------ */
/* Chat, tasks, checklists, POS sales (P2)                             */
/* ------------------------------------------------------------------ */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id").references(() => gyms.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body"),
    read: boolean("read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)]
);

/** Web-push subscriptions per user device (VAPID). */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    keysJson: jsonb("keys_json").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("push_subs_user_idx").on(t.userId)]
);

export const chatThreads = pgTable(
  "chat_threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("chat_threads_gym_member_uq").on(t.gymId, t.memberId)]
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
    senderRole: text("sender_role").notNull(), // owner | staff | member
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("chat_messages_thread_idx").on(t.threadId, t.createdAt)]
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    assigneeId: uuid("assignee_id").references(() => staff.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    dueDate: date("due_date"),
    status: text("status").notNull().default("open"), // open | done
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("tasks_gym_idx").on(t.gymId)]
);

export const checklistRuns = pgTable(
  "checklist_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    doneJson: jsonb("done_json").notNull().default("{}"),
    byUserId: uuid("by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("checklist_runs_gym_date_uq").on(t.gymId, t.date)]
);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    customerId: uuid("customer_id").references((): AnyPgColumn => storeCustomers.id, {
      onDelete: "restrict",
    }),
    /** Combined-bill link to a membership invoice. */
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    invoiceNo: text("invoice_no").notNull(),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
    taxableValue: numeric("taxable_value", { precision: 12, scale: 2 }).notNull().default("0"),
    cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
    sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
    igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    roundOff: numeric("round_off", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 10, scale: 2 }).notNull(),
    paid: numeric("paid", { precision: 12, scale: 2 }).notNull().default("0"),
    due: numeric("due", { precision: 12, scale: 2 }).notNull().default("0"),
    dueDate: date("due_date"),
    status: storeSaleStatusEnum("status").notNull().default("paid"),
    notes: text("notes"),
    /** Idempotency key for offline POS / retried submissions. */
    clientUuid: uuid("client_uuid"),
    discountApprovedBy: uuid("discount_approved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    discountReason: text("discount_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sales_gym_idx").on(t.gymId, t.createdAt)]
);

export const saleItems = pgTable("sale_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  saleId: uuid("sale_id")
    .notNull()
    .references(() => sales.id, { onDelete: "cascade" }),
  productId: uuid("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "restrict" }),
  variantId: uuid("variant_id").references((): AnyPgColumn => productVariants.id, {
    onDelete: "restrict",
  }),
  qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  // snapshots + tax breakup
  productName: text("product_name"),
  sku: text("sku"),
  hsnCode: text("hsn_code"),
  mrp: numeric("mrp", { precision: 12, scale: 2 }),
  discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
  taxInclusive: boolean("tax_inclusive").notNull().default(true),
  taxableValue: numeric("taxable_value", { precision: 12, scale: 2 }).notNull().default("0"),
  cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
  sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
  igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
  lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull().default("0"),
  costPrice: numeric("cost_price", { precision: 12, scale: 2 }).notNull().default("0"),
  commissionPercent: numeric("commission_percent", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  commissionAmount: numeric("commission_amount", { precision: 12, scale: 2 })
    .notNull()
    .default("0"),
  isFree: boolean("is_free").notNull().default(false),
  freeReason: text("free_reason"),
  returnedQty: numeric("returned_qty", { precision: 12, scale: 3 }).notNull().default("0"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey().defaultRandom(),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone"),
  company: text("company"),
  email: text("email"),
  gstin: text("gstin"),
  stateCode: text("state_code"),
  address: text("address"),
  paymentTermsDays: integer("payment_terms_days").notNull().default(15),
  openingBalance: numeric("opening_balance", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

/** Goods received (purchase entry) header. Old flat table = purchases_legacy. */
export const purchases = pgTable("purchases", {
  id: uuid("id").primaryKey().defaultRandom(),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
  purchaseNo: text("purchase_no").notNull(),
  supplierId: uuid("supplier_id")
    .notNull()
    .references(() => suppliers.id, { onDelete: "restrict" }),
  supplierInvoiceNo: text("supplier_invoice_no"),
  supplierInvoiceDate: date("supplier_invoice_date"),
  purchaseDate: date("purchase_date").notNull(),
  purchaseOrderId: uuid("purchase_order_id").references((): AnyPgColumn => purchaseOrders.id, {
    onDelete: "set null",
  }),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
  discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
  taxableValue: numeric("taxable_value", { precision: 12, scale: 2 }).notNull().default("0"),
  cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
  sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
  igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
  taxTotal: numeric("tax_total", { precision: 12, scale: 2 }).notNull().default("0"),
  otherCharges: numeric("other_charges", { precision: 12, scale: 2 }).notNull().default("0"),
  roundOff: numeric("round_off", { precision: 12, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
  paid: numeric("paid", { precision: 12, scale: 2 }).notNull().default("0"),
  due: numeric("due", { precision: 12, scale: 2 }).notNull().default("0"),
  status: purchaseStatusEnum("status").notNull().default("received"),
  attachmentUrl: text("attachment_url"),
  notes: text("notes"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
  cancelReason: text("cancel_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

/* ------------------------------------------------------------------ */
/* Nutrition, diet, workout, progress (P2 · file 16)                   */
/* ------------------------------------------------------------------ */

export const memberGoals = pgTable(
  "member_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .unique()
      .references(() => members.id, { onDelete: "cascade" }),
    goal: text("goal").notNull(),
    targetWeight: numeric("target_weight", { precision: 6, scale: 2 }),
    targetDate: date("target_date"),
    activityLevel: text("activity_level").notNull().default("moderate"),
    dietType: text("diet_type").notNull().default("veg"),
    allergies: text("allergies"),
    budget: integer("budget"),
    conditions: text("conditions"),
    heightCm: numeric("height_cm", { precision: 6, scale: 2 }),
    weightKg: numeric("weight_kg", { precision: 6, scale: 2 }),
    bodyFatPct: numeric("body_fat_pct", { precision: 5, scale: 2 }),
    daysPerWeek: integer("days_per_week").notNull().default(4),
    equipment: text("equipment").notNull().default("gym"),
    experience: text("experience").notNull().default("beginner"),
    /** Persisted from onboarding so re-saves never reset sex/age silently. */
    sex: text("sex"),
    ageYears: integer("age_years"),
    /** Signature program id the member started (memberGoals.activeProgram). */
    activeProgram: text("active_program"),
    /** Self-reported injuries / pain areas (free text, used as training caution). */
    injuries: text("injuries"),
    /** Opt-in to appear on the public gym leaderboard + community feed. */
    communityOptIn: boolean("community_opt_in").notNull().default(false),
    /** Active festival / fasting plan (navratri | ekadashi | ramzan | karva_chauth). */
    fastingMode: text("fasting_mode"),
    /** Last server-computed adaptive TDEE recommendation (kcal). */
    tdeeAdaptiveKcal: integer("tdee_adaptive_kcal"),
    tdeeCalcAt: timestamp("tdee_calc_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("member_goals_member_idx").on(t.memberId)]
);

/** Daily water intake (one row per member per day, 1 glass = 250 ml). */
export const hydrationLogs = pgTable(
  "hydration_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    glasses: integer("glasses").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("hydration_logs_member_date_idx").on(t.memberId, t.date)]
);

export const nutritionTargets = pgTable("nutrition_targets", {
  id: uuid("id").primaryKey().defaultRandom(),
  memberId: uuid("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  bmr: integer("bmr").notNull(),
  tdee: integer("tdee").notNull(),
  calories: integer("calories").notNull(),
  proteinG: integer("protein_g").notNull(),
  carbsG: integer("carbs_g").notNull(),
  fatG: integer("fat_g").notNull(),
  fibreG: integer("fibre_g").notNull(),
  waterL: numeric("water_l", { precision: 5, scale: 2 }).notNull(),
  method: text("method").notNull().default("mifflin"),
  validFrom: date("valid_from").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const bodyMetrics = pgTable(
  "body_metrics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    weightKg: numeric("weight_kg", { precision: 6, scale: 2 }),
    waistCm: numeric("waist_cm", { precision: 6, scale: 2 }),
    chestCm: numeric("chest_cm", { precision: 6, scale: 2 }),
    armsCm: numeric("arms_cm", { precision: 6, scale: 2 }),
    thighsCm: numeric("thighs_cm", { precision: 6, scale: 2 }),
    photoUrls: jsonb("photo_urls"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("body_metrics_member_date_idx").on(t.memberId, t.date)]
);

/** Wearable / phone-health samples imported by the member (steps, HR, sleep…). */
export const healthSamples = pgTable(
  "health_samples",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id").references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    source: text("source").notNull().default("manual"), // manual | apple_health | health_connect | garmin | fitbit | csv
    steps: integer("steps"),
    activeKcal: integer("active_kcal"),
    restingHr: integer("resting_hr"),
    sleepHours: numeric("sleep_hours", { precision: 5, scale: 2 }),
    distanceKm: numeric("distance_km", { precision: 7, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("health_samples_member_date_idx").on(t.memberId, t.date)]
);

/** Member AI form-check submissions reviewed by the owner/trainer queue. */
export const formCheckSubmissions = pgTable(
  "form_check_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    exercise: text("exercise").notNull(),
    score: integer("score"),
    cuesJson: jsonb("cues_json").notNull(), // { good: string[], fix: string[], safety: string|null }
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("form_checks_gym_created_idx").on(t.gymId, t.createdAt)]
);

/** Owner-created custom challenges (metric: visits | prs within date range). */
export const challenges = pgTable(
  "challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    metric: text("metric").notNull().default("visits"), // visits | prs
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("challenges_gym_dates_idx").on(t.gymId, t.startsOn, t.endsOn)]
);

export const foods = pgTable(
  "foods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    nameHi: text("name_hi"),
    region: text("region"),
    category: text("category").notNull(), // breakfast | lunch | snack | dinner | drink
    servingUnit: text("serving_unit").notNull().default("katori"),
    gramsPerUnit: numeric("grams_per_unit", { precision: 8, scale: 2 }).notNull().default("100"),
    kcal: integer("kcal").notNull(),
    protein: numeric("protein", { precision: 6, scale: 2 }).notNull().default("0"),
    carb: numeric("carb", { precision: 6, scale: 2 }).notNull().default("0"),
    fat: numeric("fat", { precision: 6, scale: 2 }).notNull().default("0"),
    fibre: numeric("fibre", { precision: 6, scale: 2 }).notNull().default("0"),
    costEst: numeric("cost_est", { precision: 8, scale: 2 }),
    dietType: text("diet_type").notNull().default("veg"), // veg | nonveg | egg | jain | vegan
    verified: boolean("verified").notNull().default(false),
    tags: jsonb("tags"),
  },
  (t) => [index("foods_category_idx").on(t.category)]
);

export const foodLogs = pgTable(
  "food_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    foodId: uuid("food_id").references(() => foods.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    qty: numeric("qty", { precision: 6, scale: 2 }).notNull().default("1"),
    kcal: integer("kcal").notNull().default(0),
    protein: numeric("protein", { precision: 6, scale: 2 }).notNull().default("0"),
    source: text("source").notNull().default("search"), // search | voice | photo | text | barcode
    loggedAt: timestamp("logged_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("food_logs_member_at_idx").on(t.memberId, t.loggedAt)]
);

export const dietPlans = pgTable(
  "diet_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    weekStart: date("week_start").notNull(),
    status: text("status").notNull().default("draft"), // draft | approved | rejected
    approvalMode: text("approval_mode").notNull().default("approve_first"),
    aiVersion: text("ai_version").notNull().default("rule-v1"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("diet_plans_member_idx").on(t.memberId)]
);

export const dietPlanMeals = pgTable("diet_plan_meals", {
  id: uuid("id").primaryKey().defaultRandom(),
  planId: uuid("plan_id")
    .notNull()
    .references(() => dietPlans.id, { onDelete: "cascade" }),
  dayIndex: integer("day_index").notNull(), // 0-6
  mealType: text("meal_type").notNull(), // breakfast | lunch | snack | dinner
  foodName: text("food_name").notNull(),
  foodId: uuid("food_id").references(() => foods.id, { onDelete: "set null" }),
  qty: numeric("qty", { precision: 6, scale: 2 }).notNull().default("1"),
  kcal: integer("kcal").notNull().default(0),
  protein: numeric("protein", { precision: 6, scale: 2 }).notNull().default("0"),
});

export const exercises = pgTable(
  "exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    musclePrimary: text("muscle_primary").notNull(),
    muscleSecondary: text("muscle_secondary"),
    equipment: text("equipment").notNull().default("gym"),
    difficulty: text("difficulty").notNull().default("beginner"),
    videoUrl: text("video_url"),
    instructions: text("instructions"),
    alternatives: jsonb("alternatives"),
  },
  (t) => [index("exercises_muscle_idx").on(t.musclePrimary)]
);

export const workoutSessions = pgTable(
  "workout_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    title: text("title").notNull(),
    durationMin: integer("duration_min"),
    rpe: integer("rpe"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("workout_sessions_member_date_idx").on(t.memberId, t.date)]
);

export const workoutSets = pgTable("workout_sets", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => workoutSessions.id, { onDelete: "cascade" }),
  exerciseId: uuid("exercise_id").references(() => exercises.id, { onDelete: "set null" }),
  exerciseName: text("exercise_name").notNull(),
  setNo: integer("set_no").notNull(),
  weightKg: numeric("weight_kg", { precision: 8, scale: 2 }).notNull().default("0"),
  reps: integer("reps").notNull().default(0),
  rpe: integer("rpe"),
  isPr: boolean("is_pr").notNull().default(false),
  /** normal | warmup | drop | superset */
  setType: text("set_type").notNull().default("normal"),
});

/* ================================================================== */
/* STORE MODULE (migration 0013_store_module)                          */
/* ================================================================== */

export const storeCategories = pgTable(
  "store_categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => storeCategories.id, {
      onDelete: "restrict",
    }),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("store_categories_gym_idx").on(t.gymId, t.parentId, t.sortOrder)]
);

export const storeBrands = pgTable(
  "store_brands",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    logoUrl: text("logo_url"),
    isActive: boolean("is_active").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("store_brands_gym_idx").on(t.gymId)]
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    attributesJson: jsonb("attributes_json").notNull().default({}),
    sku: text("sku"),
    barcode: text("barcode"),
    mrp: numeric("mrp", { precision: 12, scale: 2 }).notNull().default("0"),
    price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }).notNull().default("0"),
    avgCost: numeric("avg_cost", { precision: 12, scale: 4 }).notNull().default("0"),
    stock: numeric("stock", { precision: 12, scale: 3 }).notNull().default("0"),
    reorderLevel: numeric("reorder_level", { precision: 12, scale: 3 }).notNull().default("5"),
    isActive: boolean("is_active").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("product_variants_product_idx").on(t.productId)]
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("product_images_product_idx").on(t.productId, t.sortOrder)]
);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    poNo: text("po_no").notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    status: purchaseOrderStatusEnum("status").notNull().default("draft"),
    expectedDate: date("expected_date"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    notes: text("notes"),
    terms: text("terms"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("purchase_orders_gym_no_uq").on(t.gymId, t.poNo)]
);

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    rate: numeric("rate", { precision: 12, scale: 2 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull().default("0"),
    receivedQty: numeric("received_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("purchase_order_items_po_idx").on(t.purchaseOrderId)]
);

export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    freeQty: numeric("free_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    rate: numeric("rate", { precision: 12, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    taxableValue: numeric("taxable_value", { precision: 12, scale: 2 }).notNull().default("0"),
    cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
    sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
    igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull().default("0"),
    mrp: numeric("mrp", { precision: 12, scale: 2 }),
    sellingPrice: numeric("selling_price", { precision: 12, scale: 2 }),
    batchNo: text("batch_no"),
    expiryDate: date("expiry_date"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("purchase_items_purchase_idx").on(t.purchaseId)]
);

export const stockBatches = pgTable(
  "stock_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchNo: text("batch_no"),
    expiryDate: date("expiry_date"),
    qtyIn: numeric("qty_in", { precision: 12, scale: 3 }).notNull().default("0"),
    qtyAvailable: numeric("qty_available", { precision: 12, scale: 3 }).notNull().default("0"),
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }).notNull().default("0"),
    mrp: numeric("mrp", { precision: 12, scale: 2 }),
    purchaseItemId: uuid("purchase_item_id").references(() => purchaseItems.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stock_batches_fefo_idx").on(t.gymId, t.productId, t.variantId, t.expiryDate)]
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").references(() => stockBatches.id, { onDelete: "restrict" }),
    type: stockMovementTypeEnum("type").notNull(),
    qtyIn: numeric("qty_in", { precision: 12, scale: 3 }).notNull().default("0"),
    qtyOut: numeric("qty_out", { precision: 12, scale: 3 }).notNull().default("0"),
    balanceAfter: numeric("balance_after", { precision: 12, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 }),
    referenceType: text("reference_type"),
    referenceId: uuid("reference_id"),
    reason: text("reason"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stock_movements_product_idx").on(t.gymId, t.productId, t.createdAt)]
);

export const stockAdjustments = pgTable(
  "stock_adjustments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    adjustmentNo: text("adjustment_no").notNull(),
    reason: stockAdjustmentReasonEnum("reason").notNull(),
    note: text("note"),
    status: stockAdjustmentStatusEnum("status").notNull().default("approved"),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("stock_adjustments_gym_no_uq").on(t.gymId, t.adjustmentNo)]
);

export const stockAdjustmentItems = pgTable(
  "stock_adjustment_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    adjustmentId: uuid("adjustment_id")
      .notNull()
      .references(() => stockAdjustments.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").references(() => stockBatches.id, { onDelete: "restrict" }),
    qtyChange: numeric("qty_change", { precision: 12, scale: 3 }).notNull(),
    note: text("note"),
  },
  (t) => [index("stock_adjustment_items_adj_idx").on(t.adjustmentId)]
);

export const stockCounts = pgTable(
  "stock_counts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    countNo: text("count_no").notNull(),
    status: stockCountStatusEnum("status").notNull().default("counting"),
    note: text("note"),
    startedBy: uuid("started_by").references(() => users.id, { onDelete: "set null" }),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    adjustmentId: uuid("adjustment_id").references(() => stockAdjustments.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("stock_counts_gym_no_uq").on(t.gymId, t.countNo)]
);

export const stockCountItems = pgTable(
  "stock_count_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    countId: uuid("count_id")
      .notNull()
      .references(() => stockCounts.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").references(() => stockBatches.id, { onDelete: "restrict" }),
    systemQty: numeric("system_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    countedQty: numeric("counted_qty", { precision: 12, scale: 3 }),
    /** Generated column in DB: coalesce(counted_qty, 0) - system_qty. */
    difference: numeric("difference", { precision: 12, scale: 3 }),
  },
  (t) => [index("stock_count_items_count_idx").on(t.countId)]
);

export const storeCustomers = pgTable(
  "store_customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .unique()
      .references(() => members.id, { onDelete: "set null" }),
    customerType: storeCustomerTypeEnum("customer_type").notNull().default("walk_in"),
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    creditLimit: numeric("credit_limit", { precision: 12, scale: 2 }).notNull().default("0"),
    creditDays: integer("credit_days").notNull().default(0),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("store_customers_gym_name_idx").on(t.gymId, t.name)]
);

export const saleItemBatches = pgTable(
  "sale_item_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    saleItemId: uuid("sale_item_id")
      .notNull()
      .references(() => saleItems.id, { onDelete: "cascade" }),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => stockBatches.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 }).notNull().default("0"),
    returnedQty: numeric("returned_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sale_item_batches_item_idx").on(t.saleItemId)]
);

export const storeCreditNotes = pgTable(
  "store_credit_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    creditNoteNo: text("credit_note_no").notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => storeCustomers.id, { onDelete: "restrict" }),
    returnId: uuid("return_id").references((): AnyPgColumn => saleReturns.id, {
      onDelete: "set null",
    }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    usedAmount: numeric("used_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    /** Generated column in DB: amount - used_amount. */
    balance: numeric("balance", { precision: 12, scale: 2 }),
    expiresAt: date("expires_at"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("store_credit_notes_gym_no_uq").on(t.gymId, t.creditNoteNo)]
);

export const saleReturns = pgTable(
  "sale_returns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    returnNo: text("return_no").notNull(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id").references(() => storeCustomers.id, { onDelete: "set null" }),
    reason: text("reason"),
    refundMode: storeRefundModeEnum("refund_mode").notNull(),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
    sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
    igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    refundAmount: numeric("refund_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    restoreDue: numeric("restore_due", { precision: 12, scale: 2 }).notNull().default("0"),
    creditNoteId: uuid("credit_note_id").references((): AnyPgColumn => storeCreditNotes.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("completed"),
    processedBy: uuid("processed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
  },
  (t) => [uniqueIndex("sale_returns_gym_no_uq").on(t.gymId, t.returnNo)]
);

export const saleReturnItems = pgTable(
  "sale_return_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    returnId: uuid("return_id")
      .notNull()
      .references(() => saleReturns.id, { onDelete: "cascade" }),
    saleItemId: uuid("sale_item_id")
      .notNull()
      .references(() => saleItems.id, { onDelete: "restrict" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").references(() => stockBatches.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    restockQty: numeric("restock_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    damagedQty: numeric("damaged_qty", { precision: 12, scale: 3 }).notNull().default("0"),
    taxableValue: numeric("taxable_value", { precision: 12, scale: 2 }).notNull().default("0"),
    cgst: numeric("cgst", { precision: 12, scale: 2 }).notNull().default("0"),
    sgst: numeric("sgst", { precision: 12, scale: 2 }).notNull().default("0"),
    igst: numeric("igst", { precision: 12, scale: 2 }).notNull().default("0"),
    lineRefund: numeric("line_refund", { precision: 12, scale: 2 }).notNull().default("0"),
    reason: storeReturnReasonEnum("reason").notNull().default("other"),
  },
  (t) => [index("sale_return_items_return_idx").on(t.returnId)]
);

export const salePayments = pgTable(
  "sale_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "restrict" }),
    mode: storePaymentModeEnum("mode").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    reference: text("reference"),
    creditNoteId: uuid("credit_note_id").references(() => storeCreditNotes.id, {
      onDelete: "restrict",
    }),
    receivedBy: uuid("received_by").references(() => users.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }).defaultNow().notNull(),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
    reversalOf: uuid("reversal_of").references((): AnyPgColumn => salePayments.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sale_payments_sale_idx").on(t.saleId, t.paidAt)]
);

export const heldBills = pgTable(
  "held_bills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    label: text("label"),
    customerId: uuid("customer_id").references(() => storeCustomers.id, { onDelete: "set null" }),
    cartJson: jsonb("cart_json").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("held_bills_gym_staff_idx").on(t.gymId, t.staffId, t.createdAt)]
);

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    paymentNo: text("payment_no").notNull(),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    unallocatedAmount: numeric("unallocated_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    mode: paymentModeEnum("mode").notNull(),
    paidOn: date("paid_on").notNull(),
    reference: text("reference"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("supplier_payments_gym_no_uq").on(t.gymId, t.paymentNo)]
);

export const supplierPaymentAllocations = pgTable(
  "supplier_payment_allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => supplierPayments.id, { onDelete: "cascade" }),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "restrict" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("supplier_payment_alloc_payment_idx").on(t.paymentId)]
);

export const purchaseReturns = pgTable(
  "purchase_returns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    returnNo: text("return_no").notNull(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => purchases.id, { onDelete: "restrict" }),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    returnDate: date("return_date").notNull(),
    reason: text("reason"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    settlement: text("settlement").notNull().default("adjust_payable"),
    note: text("note"),
    status: text("status").notNull().default("completed"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("purchase_returns_gym_no_uq").on(t.gymId, t.returnNo)]
);

export const purchaseReturnItems = pgTable(
  "purchase_return_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    purchaseReturnId: uuid("purchase_return_id")
      .notNull()
      .references(() => purchaseReturns.id, { onDelete: "cascade" }),
    purchaseItemId: uuid("purchase_item_id")
      .notNull()
      .references(() => purchaseItems.id, { onDelete: "restrict" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    batchId: uuid("batch_id").references(() => stockBatches.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    rate: numeric("rate", { precision: 12, scale: 2 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull().default("0"),
  },
  (t) => [index("purchase_return_items_ret_idx").on(t.purchaseReturnId)]
);

export const storeSettings = pgTable(
  "store_settings",
  {
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    value: jsonb("value").notNull(),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.gymId, t.key] })]
);

export const storeDocumentSequences = pgTable(
  "store_document_sequences",
  {
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    docType: text("doc_type").notNull(),
    fy: text("fy").notNull(),
    lastNo: integer("last_no").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.gymId, t.docType, t.fy] })]
);

/* ----------------------- member store online orders ----------------------- */

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    orderNo: text("order_no").notNull(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("payment_pending"),
    paymentStatus: text("payment_status").notNull().default("pending"),
    fulfillmentType: text("fulfillment_type").notNull().default("pickup"),
    deliveryAddress: text("delivery_address"),
    deliveryCharge: numeric("delivery_charge", { precision: 12, scale: 2 }).notNull().default("0"),
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    amountPaid: numeric("amount_paid", { precision: 12, scale: 2 }).notNull().default("0"),
    pickupCode: text("pickup_code"),
    note: text("note"),
    adminNote: text("admin_note"),
    rejectionReason: text("rejection_reason"),
    reservedUntil: timestamp("reserved_until", { withTimezone: true }),
    confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    readyAt: timestamp("ready_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
    couponId: uuid("coupon_id").references(() => storeCoupons.id, { onDelete: "set null" }),
    couponCode: text("coupon_code"),
    loyaltyPoints: integer("loyalty_points").notNull().default(0),
    payLater: boolean("pay_later").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("orders_gym_no_uq").on(t.gymId, t.orderNo),
    index("orders_gym_member_idx").on(t.gymId, t.memberId, t.createdAt),
    index("orders_gym_status_idx").on(t.gymId, t.status, t.createdAt),
  ]
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    nameSnapshot: text("name_snapshot").notNull(),
    variantName: text("variant_name"),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
    tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
    costPriceSnapshot: numeric("cost_price_snapshot", { precision: 12, scale: 2 }).notNull().default("0"),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)]
);

export const orderPayments = pgTable(
  "order_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    utr: text("utr"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    proofUrl: text("proof_url"),
    proofType: text("proof_type").notNull().default("image"),
    status: text("status").notNull().default("submitted"),
    note: text("note"),
    verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("order_payments_order_idx").on(t.orderId)]
);

export const orderStatusHistory = pgTable(
  "order_status_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    changedBy: uuid("changed_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("order_status_history_order_idx").on(t.orderId, t.createdAt)]
);

export const stockReservations = pgTable(
  "stock_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "cascade" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    released: boolean("released").notNull().default(false),
    consumed: boolean("consumed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("stock_reservations_order_idx").on(t.orderId)]
);

export const wishlist = pgTable(
  "wishlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("wishlist_member_product_uq").on(t.memberId, t.productId)]
);

export const productNotifyRequests = pgTable(
  "product_notify_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("product_notify_member_product_uq").on(t.memberId, t.productId)]
);

export const productReviews = pgTable(
  "product_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("product_reviews_product_idx").on(t.productId, t.createdAt)]
);

export const storeCoupons = pgTable(
  "store_coupons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    description: text("description"),
    discountType: text("discount_type").notNull().default("percent"),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    minOrderAmount: numeric("min_order_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    maxDiscount: numeric("max_discount", { precision: 12, scale: 2 }),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").notNull().default(0),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("store_coupons_gym_idx").on(t.gymId, t.active)]
);

export const planFreeProducts = pgTable(
  "plan_free_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => membershipPlans.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "restrict" }),
    qty: numeric("qty", { precision: 12, scale: 3 }).notNull().default("1"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("plan_free_products_plan_idx").on(t.planId)]
);

export const storeLoyaltyLedger = pgTable(
  "store_loyalty_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => storeCustomers.id, { onDelete: "cascade" }),
    saleId: uuid("sale_id").references(() => sales.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    points: integer("points").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("store_loyalty_ledger_customer_idx").on(t.gymId, t.customerId, t.createdAt)]
);

/* ------------------------------------------------------------------ */
/* Staff HR, payroll & operations                                      */
/* ------------------------------------------------------------------ */

export const shifts = pgTable(
  "shifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    graceMinutes: integer("grace_minutes").notNull().default(10),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("shifts_gym_name_uq").on(t.gymId, t.name)]
);

export const shiftRoster = pgTable(
  "shift_roster",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    shiftId: uuid("shift_id").references(() => shifts.id, { onDelete: "set null" }),
    workDate: date("work_date").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("shift_roster_staff_date_uq").on(t.staffId, t.workDate),
    index("shift_roster_gym_date_idx").on(t.gymId, t.workDate),
  ]
);

export const staffPayrollSettings = pgTable("staff_payroll_settings", {
  staffId: uuid("staff_id")
    .primaryKey()
    .references(() => staff.id, { onDelete: "cascade" }),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  /** fixed | per_session | fixed_commission */
  salaryType: text("salary_type").notNull().default("fixed"),
  monthlySalary: numeric("monthly_salary", { precision: 12, scale: 2 }).notNull().default("0"),
  perSessionRate: numeric("per_session_rate", { precision: 10, scale: 2 }).notNull().default("0"),
  commissionPercent: numeric("commission_percent", { precision: 5, scale: 2 }).notNull().default("0"),
  productCommissionPercent: numeric("product_commission_percent", { precision: 5, scale: 2 })
    .notNull()
    .default("0"),
  overtimeRate: numeric("overtime_rate", { precision: 10, scale: 2 }).notNull().default("0"),
  lateDeductionPerHour: numeric("late_deduction_per_hour", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  /** bank | upi | cash */
  paymentMode: text("payment_mode").notNull().default("bank"),
  /** Encrypted at the application layer (AES-256-GCM, staff field cipher). */
  bankAccountEnc: text("bank_account_enc"),
  ifsc: text("ifsc"),
  upiId: text("upi_id"),
  canViewRevenue: boolean("can_view_revenue").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const staffTrainerProfiles = pgTable("staff_trainer_profiles", {
  staffId: uuid("staff_id")
    .primaryKey()
    .references(() => staff.id, { onDelete: "cascade" }),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  specializations: text("specializations").array(),
  experienceYears: integer("experience_years").notNull().default(0),
  capacity: integer("capacity").notNull().default(25),
  bio: text("bio"),
  showOnApp: boolean("show_on_app").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const staffCertifications = pgTable(
  "staff_certifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    issuer: text("issuer"),
    number: text("number"),
    issueDate: date("issue_date"),
    expiryDate: date("expiry_date"),
    fileUrl: text("file_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("staff_certifications_staff_idx").on(t.staffId)]
);

export const staffDocuments = pgTable(
  "staff_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    /** aadhaar | pan | dl | certificate | offer_letter | other */
    docType: text("doc_type").notNull(),
    numberMasked: text("number_masked"),
    /** Full number, encrypted at the application layer. */
    numberEnc: text("number_enc"),
    fileName: text("file_name"),
    fileUrl: text("file_url"),
    expiryDate: date("expiry_date"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("staff_documents_staff_idx").on(t.staffId)]
);

export const leaveTypes = pgTable(
  "leave_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    paid: boolean("paid").notNull().default(true),
    yearlyQuota: integer("yearly_quota").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("leave_types_gym_name_uq").on(t.gymId, t.name)]
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    typeId: uuid("type_id")
      .notNull()
      .references(() => leaveTypes.id, { onDelete: "restrict" }),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    days: numeric("days", { precision: 5, scale: 1 }).notNull(),
    reason: text("reason"),
    /** pending | approved | rejected | cancelled */
    status: text("status").notNull().default("pending"),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    replacementStaffId: uuid("replacement_staff_id").references(() => staff.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("leave_requests_gym_status_idx").on(t.gymId, t.status),
    index("leave_requests_staff_idx").on(t.staffId, t.fromDate),
  ]
);

export const leaveBalances = pgTable(
  "leave_balances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    typeId: uuid("type_id")
      .notNull()
      .references(() => leaveTypes.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    quota: numeric("quota", { precision: 5, scale: 1 }).notNull().default("0"),
    used: numeric("used", { precision: 5, scale: 1 }).notNull().default("0"),
  },
  (t) => [uniqueIndex("leave_balances_uq").on(t.staffId, t.typeId, t.year)]
);

export const salaryRuns = pgTable(
  "salary_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    /** YYYY-MM (IST payroll month). */
    month: text("month").notNull(),
    /** draft | locked */
    status: text("status").notNull().default("draft"),
    totalsJson: jsonb("totals_json"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("salary_runs_gym_month_uq").on(t.gymId, t.month)]
);

export const payslips = pgTable(
  "payslips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    salaryRunId: uuid("salary_run_id").references(() => salaryRuns.id, { onDelete: "set null" }),
    month: text("month").notNull(),
    baseSalary: numeric("base_salary", { precision: 12, scale: 2 }).notNull().default("0"),
    perDaySalary: numeric("per_day_salary", { precision: 12, scale: 2 }).notNull().default("0"),
    workingDays: integer("working_days").notNull().default(0),
    presentDays: numeric("present_days", { precision: 5, scale: 1 }).notNull().default("0"),
    paidLeaveDays: numeric("paid_leave_days", { precision: 5, scale: 1 }).notNull().default("0"),
    unpaidLeaveDays: numeric("unpaid_leave_days", { precision: 5, scale: 1 }).notNull().default("0"),
    absentDays: numeric("absent_days", { precision: 5, scale: 1 }).notNull().default("0"),
    overtimeHours: numeric("overtime_hours", { precision: 6, scale: 1 }).notNull().default("0"),
    overtimePay: numeric("overtime_pay", { precision: 12, scale: 2 }).notNull().default("0"),
    ptEarnings: numeric("pt_earnings", { precision: 12, scale: 2 }).notNull().default("0"),
    commissionAmount: numeric("commission_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    bonus: numeric("bonus", { precision: 12, scale: 2 }).notNull().default("0"),
    lateDeduction: numeric("late_deduction", { precision: 12, scale: 2 }).notNull().default("0"),
    absentDeduction: numeric("absent_deduction", { precision: 12, scale: 2 }).notNull().default("0"),
    advanceRecovery: numeric("advance_recovery", { precision: 12, scale: 2 }).notNull().default("0"),
    otherDeduction: numeric("other_deduction", { precision: 12, scale: 2 }).notNull().default("0"),
    gross: numeric("gross", { precision: 12, scale: 2 }).notNull().default("0"),
    deductions: numeric("deductions", { precision: 12, scale: 2 }).notNull().default("0"),
    net: numeric("net", { precision: 12, scale: 2 }).notNull().default("0"),
    /** draft | locked | paid | partial */
    status: text("status").notNull().default("draft"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    generatedAt: timestamp("generated_at", { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("payslips_staff_month_uq").on(t.staffId, t.month)]
);

export const salaryPayments = pgTable(
  "salary_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    payslipId: uuid("payslip_id").references(() => payslips.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    /** cash | upi | bank | cheque */
    mode: text("mode").notNull().default("bank"),
    reference: text("reference"),
    proofUrl: text("proof_url"),
    paidOn: date("paid_on").notNull(),
    paidBy: uuid("paid_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("salary_payments_staff_idx").on(t.staffId, t.paidOn)]
);

export const staffAdvances = pgTable(
  "staff_advances",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    givenOn: date("given_on").notNull(),
    monthlyRecovery: numeric("monthly_recovery", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    recovered: numeric("recovered", { precision: 12, scale: 2 }).notNull().default("0"),
    balance: numeric("balance", { precision: 12, scale: 2 }).notNull(),
    /** open | closed */
    status: text("status").notNull().default("open"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_advances_staff_idx").on(t.staffId, t.status)]
);

export const staffIncrements = pgTable(
  "staff_increments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    oldSalary: numeric("old_salary", { precision: 12, scale: 2 }).notNull().default("0"),
    newSalary: numeric("new_salary", { precision: 12, scale: 2 }).notNull(),
    effectiveDate: date("effective_date").notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_increments_staff_idx").on(t.staffId)]
);

export const commissionEntries = pgTable(
  "commission_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    /** pt | product | signup | manual | adjustment */
    source: text("source").notNull(),
    sourceId: text("source_id"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    /** pending | approved | paid | reversed */
    status: text("status").notNull().default("pending"),
    month: text("month").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("commission_entries_staff_month_idx").on(t.staffId, t.month)]
);

export const staffWarnings = pgTable(
  "staff_warnings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    note: text("note").notNull(),
    /** info | warning | serious */
    severity: text("severity").notNull().default("warning"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_warnings_staff_idx").on(t.staffId)]
);

export const staffRatings = pgTable(
  "staff_ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_ratings_staff_idx").on(t.staffId)]
);

export const staffNotes = pgTable(
  "staff_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    note: text("note").notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_notes_staff_idx").on(t.staffId)]
);

/* ================================================================== */
/* MEMBER APP: community, friends, challenges, cardio (migration 0024) */
/* ================================================================== */

export const challengeParticipants = pgTable(
  "challenge_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    challengeId: uuid("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("challenge_participants_uq").on(t.challengeId, t.memberId),
    index("challenge_participants_member_idx").on(t.memberId),
  ]
);

export const memberFriends = pgTable(
  "member_friends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    requesterId: uuid("requester_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    addresseeId: uuid("addressee_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** pending | accepted | declined */
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("member_friends_pair_uq").on(t.requesterId, t.addresseeId),
    index("member_friends_addressee_idx").on(t.addresseeId),
    index("member_friends_gym_idx").on(t.gymId),
  ]
);

export const communityPosts = pgTable(
  "community_posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gymId: uuid("gym_id")
      .notNull()
      .references(() => gyms.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("community_posts_gym_created_idx").on(t.gymId, t.createdAt)]
);

export const cardioSessions = pgTable(
  "cardio_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    /** run | cycle | walk */
    activity: text("activity").notNull().default("run"),
    distanceKm: numeric("distance_km", { precision: 7, scale: 2 }).notNull().default("0"),
    durationSec: integer("duration_sec").notNull().default(0),
    calories: integer("calories"),
    /** Sampled GPS points [{ lat, lng, t }] when tracked by GPS. */
    routeJson: jsonb("route_json"),
    date: date("date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("cardio_sessions_member_date_idx").on(t.memberId, t.date)]
);

export const wellnessLogs = pgTable(
  "wellness_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    sleepHours: numeric("sleep_hours", { precision: 4, scale: 1 }),
    sleepQuality: integer("sleep_quality"),
    stress: integer("stress"),
    mood: integer("mood"),
    cravings: integer("cravings"),
    soreness: integer("soreness"),
    hrvMs: integer("hrv_ms"),
    plankSec: integer("plank_sec"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("wellness_logs_member_date_uq").on(t.memberId, t.date),
    index("wellness_logs_member_date_idx").on(t.memberId, t.date),
  ]
);

export const injuries = pgTable(
  "injuries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    area: text("area").notNull(),
    description: text("description"),
    painLevel: integer("pain_level").notNull().default(4),
    /** active | recovering | recovered */
    status: text("status").notNull().default("active"),
    startedOn: date("started_on").notNull(),
    expectedWeeks: integer("expected_weeks").notNull().default(4),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("injuries_member_status_idx").on(t.memberId, t.status)]
);

export const bodyScans = pgTable(
  "body_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    frontUrl: text("front_url"),
    sideUrl: text("side_url"),
    bfLow: numeric("bf_low", { precision: 4, scale: 1 }),
    bfHigh: numeric("bf_high", { precision: 4, scale: 1 }),
    confidence: text("confidence"),
    summary: text("summary"),
    details: jsonb("details"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("body_scans_member_date_idx").on(t.memberId, t.date)]
);

export const healthReports = pgTable(
  "health_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    reportDate: date("report_date"),
    fileUrl: text("file_url"),
    markers: jsonb("markers"),
    summary: text("summary"),
    flagged: boolean("flagged").notNull().default(false),
    flagReason: text("flag_reason"),
    /** new | reviewed */
    status: text("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("health_reports_member_created_idx").on(t.memberId, t.createdAt)]
);

export const thaliCorrections = pgTable(
  "thali_corrections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    description: text("description"),
    predicted: jsonb("predicted"),
    corrected: jsonb("corrected"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("thali_corrections_member_created_idx").on(t.memberId, t.createdAt)]
);

export const wearableConnections = pgTable(
  "wearable_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    status: text("status").notNull().default("connected"),
    deviceName: text("device_name"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("wearable_connections_member_provider_uq").on(t.memberId, t.provider)]
);
