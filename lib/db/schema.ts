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
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("members_gym_code_uq").on(t.gymId, t.memberCode),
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
