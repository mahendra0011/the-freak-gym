import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  listEquipment,
  listLockers,
  listProducts,
  type EquipmentRow,
  type LockerRow,
  type ProductRow,
} from "@/lib/os/inventory";
import InventoryBoard from "@/components/os/inventory/InventoryBoard";
import { listSuppliers } from "@/lib/os/ops";
import { listMemberOptions, type MemberOption } from "@/lib/os/attendance";

export const metadata: Metadata = { title: "Inventory" };

const DEMO_EQUIP: EquipmentRow[] = [
  { id: "demo-eq-1", name: "Treadmill #3", brand: "EVAST", warrantyEnd: "2027-06-01", serviceDue: "2026-12-20", serviceInDays: 7, status: "ok", cost: "85000.00" },
  { id: "demo-eq-2", name: "Smith Machine", brand: "EVAST", warrantyEnd: "2027-03-15", serviceDue: "2027-01-10", serviceInDays: 28, status: "ok", cost: "120000.00" },
  { id: "demo-eq-3", name: "Stair Climber", brand: "—", warrantyEnd: "2026-11-01", serviceDue: "2026-12-05", serviceInDays: -8, status: "repair", cost: "95000.00" },
];

const DEMO_LOCKERS: LockerRow[] = [
  { id: "demo-lk-1", number: "L-01", status: "occupied", memberName: "Rahul Verma", rent: "300.00", dueDate: "2027-01-01" },
  { id: "demo-lk-2", number: "L-02", status: "free", memberName: null, rent: "300.00", dueDate: null },
  { id: "demo-lk-3", number: "L-03", status: "free", memberName: null, rent: "300.00", dueDate: null },
];

const DEMO_PRODUCTS: ProductRow[] = [
  { id: "demo-pr-1", name: "Whey Protein 1kg", sku: "WP-001", mrp: "3499.00", cost: "2600.00", stock: 14, lowStockAt: 5, low: false },
  { id: "demo-pr-2", name: "Shaker 700ml", sku: "SH-001", mrp: "399.00", cost: "220.00", stock: 3, lowStockAt: 5, low: true },
  { id: "demo-pr-3", name: "Creatine 300g", sku: "CR-001", mrp: "1199.00", cost: "850.00", stock: 22, lowStockAt: 5, low: false },
];

export default async function InventoryPage() {
  const user = await requirePermission("inventory.manage");

  let equipment = DEMO_EQUIP;
  let lockers = DEMO_LOCKERS;
  let products = DEMO_PRODUCTS;
  let memberOptions: MemberOption[] = [];
  let suppliers: { id: string; name: string; phone: string | null }[] = [
    { id: "demo-sup-1", name: "Jabalpur Sports Wholesale", phone: "9425100000" },
  ];
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    equipment = [];
    lockers = [];
    products = [];
    memberOptions = [];
    suppliers = [];
    try {
      [equipment, lockers, products, memberOptions, suppliers] = await Promise.all([
        listEquipment(user.gymId),
        listLockers(user.gymId),
        listProducts(user.gymId),
        listMemberOptions(user.gymId),
        listSuppliers(user.gymId),
      ]);
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  return (
    <div className="mx-auto max-w-7xl">
      <InventoryBoard
        equipment={equipment}
        lockers={lockers}
        products={products}
        memberOptions={memberOptions}
        suppliers={suppliers}
        demo={demo}
      />
    </div>
  );
}
