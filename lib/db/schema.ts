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
  text,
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
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("staff_gym_idx").on(t.gymId)]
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
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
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
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    inAt: timestamp("in_at", { withTimezone: true }).defaultNow().notNull(),
    outAt: timestamp("out_at", { withTimezone: true }),
  },
  (t) => [index("staff_attendance_staff_idx").on(t.staffId)]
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
    mrp: numeric("mrp", { precision: 10, scale: 2 }).notNull().default("0"),
    cost: numeric("cost", { precision: 10, scale: 2 }).notNull().default("0"),
    gstPercent: numeric("gst_percent", { precision: 5, scale: 2 }).notNull().default("0"),
    stock: integer("stock").notNull().default(0),
    lowStockAt: integer("low_stock_at").notNull().default(5),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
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
    memberId: uuid("member_id").references(() => members.id, { onDelete: "set null" }),
    total: numeric("total", { precision: 10, scale: 2 }).notNull(),
    mode: paymentModeEnum("mode").notNull().default("cash"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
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
    .references(() => products.id, { onDelete: "cascade" }),
  qty: integer("qty").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
});

export const suppliers = pgTable("suppliers", {
  id: uuid("id").primaryKey().defaultRandom(),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const purchases = pgTable("purchases", {
  id: uuid("id").primaryKey().defaultRandom(),
  gymId: uuid("gym_id")
    .notNull()
    .references(() => gyms.id, { onDelete: "cascade" }),
  supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
  productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
  qty: integer("qty").notNull(),
  cost: numeric("cost", { precision: 10, scale: 2 }).notNull().default("0"),
  date: date("date").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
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
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("member_goals_member_idx").on(t.memberId)]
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
});
