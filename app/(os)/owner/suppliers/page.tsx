import { redirect } from "next/navigation";

/** Legacy suppliers page — store module now owns supplier records & payables. */
export default function SuppliersPage() {
  redirect("/owner/store/suppliers");
}
