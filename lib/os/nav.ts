import {
  Activity,
  AlertTriangle,
  Apple,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  CalendarCheck,
  CalendarDays,
  CheckCheck,
  ClipboardList,
  DoorOpen,
  Download,
  Dumbbell,
  Globe,
  HeartPulse,
  History,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  LineChart,
  Lock,
  Megaphone,
  MessageSquare,
  Package,
  Plug,
  QrCode,
  Receipt,
  RotateCcw,
  Salad,
  ScrollText,
  Settings,
  ShoppingCart,
  Sparkles,
  Store,
  Tags,
  Target,
  TrendingDown,
  Trophy,
  Truck,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Permission } from "@/lib/auth/permissions";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  perm: Permission | null;
  badge?: "live" | "soon";
  keywords?: string[];
};

export type NavGroup = { label: string; items: NavItem[] };

/**
 * Owner IA — file 18. Every destination resolves either to a real page or the
 * `[section]` module placeholder, so nothing 404s while features land.
 */
export const OWNER_NAV: NavGroup[] = [
  {
    label: "Home",
    items: [
      { href: "/owner", label: "Dashboard", icon: LayoutDashboard, perm: null, keywords: ["home", "today"] },
      { href: "/owner/overview", label: "Overview", icon: BarChart3, perm: null, keywords: ["overview", "membership", "finance", "attendance"] },
      { href: "/owner/attention", label: "Needs Attention", icon: AlertTriangle, perm: null, badge: "live", keywords: ["alerts", "dues", "expiring"] },
      { href: "/owner/notifications", label: "Notifications", icon: Bell, perm: null, keywords: ["bell", "updates", "inbox"] },
      { href: "/owner/approvals", label: "Approvals", icon: CheckCheck, perm: null, keywords: ["requests", "leave", "refund"] },
      { href: "/owner/history", label: "Gym History", icon: History, perm: null, keywords: ["logs", "activity", "timeline"] },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/owner/members", label: "Members", icon: Users, perm: "members.view", keywords: ["member", "list", "admission"] },
      { href: "/owner/members/new", label: "New Admission", icon: UserPlus, perm: "members.create", keywords: ["add", "join", "new"] },
      { href: "/owner/batches", label: "Batches", icon: ClipboardList, perm: "members.view", keywords: ["group", "slot"] },
      { href: "/owner/leads", label: "Leads", icon: Target, perm: "crm.manage", keywords: ["enquiry", "follow up", "pipeline"] },
      { href: "/owner/staff", label: "Staff", icon: UserCog, perm: "staff.manage", keywords: ["team", "trainer", "salary"] },
    ],
  },
  {
    label: "Attendance",
    items: [
      { href: "/owner/attendance", label: "Attendance Log", icon: CalendarCheck, perm: "attendance.manage", keywords: ["check in", "hazri", "filter", "log"] },
      { href: "/owner/attendance/gate", label: "Gate Screen", icon: DoorOpen, perm: "attendance.manage", badge: "live", keywords: ["qr", "scan", "reception"] },
      { href: "/owner/attendance?state=inside", label: "Inside Now", icon: Users, perm: "attendance.manage", keywords: ["live", "crowd", "present"] },
      { href: "/owner/attendance?absentDays=7#absent", label: "Absent & Churn", icon: UserX, perm: "attendance.manage", keywords: ["absent", "inactive", "follow up"] },
      { href: "/owner/staff", label: "Staff Attendance", icon: UserCheck, perm: "staff.manage", keywords: ["staff", "shift", "trainer"] },
    ],
  },
  {
    label: "Gym Floor",
    items: [
      { href: "/owner/classes", label: "Classes & PT", icon: CalendarDays, perm: "training.assign", keywords: ["schedule", "slot", "batch"] },
      { href: "/owner/pt", label: "Personal Training", icon: Dumbbell, perm: "training.assign", keywords: ["pt", "trainer", "pack"] },
      { href: "/owner/equipment", label: "Equipment", icon: Package, perm: "inventory.manage", keywords: ["machine", "maintenance"] },
      { href: "/owner/lockers", label: "Lockers", icon: Lock, perm: "inventory.manage", keywords: ["locker", "allot"] },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/owner/billing", label: "Billing", icon: IndianRupee, perm: "billing.collect", keywords: ["payment", "invoice", "paisa"] },
      { href: "/owner/dues", label: "Dues", icon: Receipt, perm: "billing.collect", keywords: ["pending", "overdue", "bakaya"] },
      { href: "/owner/cash-book", label: "Cash Book", icon: BookOpen, perm: "reports.view", keywords: ["cash", "day book", "hisab"] },
      { href: "/owner/plans", label: "Plans & Pricing", icon: Tags, perm: "plans.manage", keywords: ["membership", "price", "coupon"] },
      { href: "/owner/expenses", label: "Expenses", icon: Wallet, perm: "reports.view", keywords: ["kharcha", "spend"] },
    ],
  },
  {
    label: "Store",
    items: [
      { href: "/owner/store", label: "Store Dashboard", icon: Store, perm: "store.dashboard", keywords: ["store", "shop", "supplement"] },
      { href: "/owner/store/pos", label: "POS Billing", icon: ShoppingCart, perm: "store.pos", keywords: ["bill", "sell", "barcode", "invoice"] },
      { href: "/owner/store/products", label: "Products", icon: Package, perm: "store.products", keywords: ["sku", "mrp", "catalog", "supplement"] },
      { href: "/owner/store/catalog", label: "Categories & Brands", icon: Tags, perm: "store.products", keywords: ["category", "brand"] },
      { href: "/owner/store/inventory", label: "Stock & Inventory", icon: Boxes, perm: "store.products", keywords: ["stock", "batch", "expiry", "adjust"] },
      { href: "/owner/store/sales", label: "Store Sales", icon: Receipt, perm: "store.pos", keywords: ["invoices", "sales", "bill"] },
      { href: "/owner/store/orders", label: "Member Orders", icon: ShoppingCart, perm: "store.pos", keywords: ["orders", "member", "approve"] },
      { href: "/owner/store/sales/pending", label: "Store Pending Payments", icon: Wallet, perm: "store.dues.collect", keywords: ["udhaar", "due", "pending"] },
      { href: "/owner/store/sales/returns", label: "Returns & Refunds", icon: RotateCcw, perm: "store.pos", keywords: ["return", "refund", "credit note"] },
      { href: "/owner/store/credit-notes", label: "Credit Notes", icon: Receipt, perm: "store.pos", keywords: ["store credit", "refund", "goodwill"] },
      { href: "/owner/store/purchases", label: "Purchases", icon: Truck, perm: "store.purchase", keywords: ["purchase", "stock in", "supplier"] },
      { href: "/owner/store/purchases/orders", label: "Purchase Orders", icon: ClipboardList, perm: "store.purchase", keywords: ["po", "order"] },
      { href: "/owner/store/suppliers", label: "Store Suppliers", icon: Truck, perm: "store.suppliers", keywords: ["vendor", "payable"] },
      { href: "/owner/store/customers", label: "Store Customers", icon: Users, perm: "store.customers", keywords: ["customer", "walk-in", "credit"] },
      { href: "/owner/store/expenses", label: "Store Expenses", icon: Wallet, perm: "store.expenses", keywords: ["store kharcha", "rent", "packaging"] },
      { href: "/owner/store/reports", label: "Store Reports", icon: BarChart3, perm: "store.reports", keywords: ["profit", "gst", "sales report", "expiry"] },
      { href: "/owner/store/settings", label: "Store Settings", icon: Settings, perm: "store.settings", keywords: ["tax", "invoice prefix", "upi"] },
    ],
  },
  {
    label: "Coaching",
    items: [
      { href: "/owner/diet", label: "Diet Plans", icon: Salad, perm: "training.assign", keywords: ["nutrition", "food"] },
      { href: "/owner/workouts", label: "Workout Plans", icon: Activity, perm: "training.assign", keywords: ["training", "program"] },
      { href: "/owner/exercises", label: "Exercise Library", icon: Dumbbell, perm: "training.assign", keywords: ["library", "movement"] },
      { href: "/owner/foods", label: "Food Database", icon: Apple, perm: "training.assign", keywords: ["calories", "macro"] },
      { href: "/owner/form-checks", label: "Form Checks", icon: HeartPulse, perm: "training.assign", keywords: ["video", "technique"] },
    ],
  },
  {
    label: "Growth",
    items: [
      { href: "/owner/messages", label: "Messages", icon: MessageSquare, perm: "crm.manage", keywords: ["whatsapp", "sms", "chat"] },
      { href: "/owner/campaigns", label: "Campaigns", icon: Megaphone, perm: "crm.manage", keywords: ["broadcast", "offer"] },
      { href: "/owner/challenges", label: "Challenges", icon: Trophy, perm: "crm.manage", keywords: ["contest", "leaderboard"] },
      { href: "/owner/website", label: "Website", icon: Globe, perm: "settings.manage", keywords: ["site", "seo", "landing"] },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/owner/reports", label: "Reports", icon: BarChart3, perm: "reports.view", keywords: ["collection", "p&l", "gst"] },
      { href: "/owner/progress", label: "Progress", icon: LineChart, perm: "reports.view", keywords: ["transformation", "weight"] },
      { href: "/owner/retention", label: "Retention", icon: HeartPulse, perm: "reports.view", keywords: ["churn", "renewal"] },
      { href: "/owner/churn", label: "Churn Risk", icon: TrendingDown, perm: "reports.view", keywords: ["risk", "inactive", "lost"] },
      { href: "/owner/copilot", label: "AI Copilot", icon: Sparkles, perm: null, keywords: ["ai", "insights", "ask"] },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/owner/settings", label: "Settings", icon: Settings, perm: "settings.manage", keywords: ["profile", "branch", "config"] },
      { href: "/owner/integrations", label: "Integrations", icon: Plug, perm: "settings.manage", keywords: ["razorpay", "whatsapp", "api"] },
      { href: "/owner/audit", label: "Audit Log", icon: ScrollText, perm: "audit.view", keywords: ["history", "activity"] },
      { href: "/owner/help", label: "Help", icon: LifeBuoy, perm: null, keywords: ["support", "guide", "faq"] },
      { href: "/owner/apps", label: "Apps & Software", icon: Download, perm: null, keywords: ["apk", "exe", "desktop", "android"] },
    ],
  },
];

export const MOBILE_NAV = [
  { href: "/owner", label: "Home", icon: LayoutDashboard },
  { href: "/owner/members", label: "Members", icon: Users },
  { href: "/owner/attendance", label: "Check-in", icon: QrCode },
  { href: "/owner/billing", label: "Collect", icon: IndianRupee },
  { href: "/owner/settings", label: "More", icon: Settings },
] as const;

export const QUICK_ADD = [
  { href: "/owner/members/new", label: "New member", icon: UserPlus, perm: "members.create" },
  { href: "/owner/billing", label: "Collect payment", icon: IndianRupee, perm: "billing.collect" },
  { href: "/owner/leads", label: "New enquiry", icon: Target, perm: "crm.manage" },
  { href: "/owner/expenses", label: "Add expense", icon: Wallet, perm: "reports.view" },
] as const;

export function ownerCanSee(
  role: string,
  perm: string | null,
  perms: readonly string[]
) {
  return role === "owner" || perm === null || perms.includes(perm);
}
