import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listFoods } from "@/lib/os/coaching";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Food Database" };

export default async function FoodsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requirePermission("training.assign");
  const { q } = await searchParams;
  const rows = user.gymId && isDbConfigured() ? await listFoods(user.gymId, q) : [];
  const categories = new Set(rows.map((f) => f.category));

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Food Database"
        desc="Indian foods with katori/roti portions, macros aur cost estimate. Diet generator inhi items se plan banata hai."
      />
      <StatGrid
        items={[
          { label: "Items", value: rows.length, hint: q ? `search: "${q}"` : "in library" },
          { label: "Categories", value: categories.size },
          { label: "Veg items", value: rows.filter((f) => f.dietType === "veg" || f.dietType === "vegan").length },
          { label: "High protein", value: rows.filter((f) => Number(f.protein) >= 15).length, hint: "≥15 g / serving" },
        ]}
      />
      <form action="/owner/foods" className="flex gap-2">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search food… (dal, paneer, roti)"
          className="h-9 w-full max-w-sm rounded-xl border border-os-line bg-os-surface px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
        />
        <button type="submit" className="os-btn os-btn-secondary os-btn-sm">Search</button>
      </form>
      <Panel title={`Foods (${rows.length})`}>
        {rows.length === 0 ? (
          <Empty title="Koi food item nahi mila" hint="Search clear karo ya seed data load karo." />
        ) : (
          <Table head={["Food", "Category", "Serving", "Kcal", "P / C / F", "Cost", "Diet"]}>
            {rows.map((f) => (
              <tr key={f.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{f.name}</td>
                <td className="px-4 py-2.5 capitalize text-os-secondary">{f.category}</td>
                <td className="px-4 py-2.5 text-os-secondary">{f.servingUnit}</td>
                <td className="px-4 py-2.5 font-semibold text-os-text tabular-nums">{f.kcal}</td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">
                  {Number(f.protein)} / {Number(f.carb)} / {Number(f.fat)}
                </td>
                <td className="px-4 py-2.5 text-os-secondary tabular-nums">₹{Number(f.costEst ?? 0)}</td>
                <td className="px-4 py-2.5">
                  <Tag tone={f.dietType === "veg" || f.dietType === "vegan" ? "ok" : "neutral"}>{f.dietType}</Tag>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
