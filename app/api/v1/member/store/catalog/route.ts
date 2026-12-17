import { NextResponse } from "next/server";
import { and, asc, eq, gt, ilike, isNull, or, sql } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { products, storeBrands, storeCategories } from "@/lib/db/schema";
import { toNum } from "@/lib/os/store/core";

/**
 * GET /api/v1/member/store/catalog?q=&categoryId=&limit=
 * Member-facing store catalog: only active products flagged `showInMemberApp`
 * with live stock. Costs are never selected.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }
  const gymId = user.gymId;
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const categoryId = sp.get("categoryId");
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? 50) || 50));
  try {
    const data = await withTenant(gymId, async (tx) => {
      const conds = [
        eq(products.gymId, gymId),
        isNull(products.deletedAt),
        eq(products.status, "active"),
        eq(products.showInMemberApp, true),
        gt(products.stock, sql`0`),
      ];
      if (q) conds.push(or(ilike(products.name, `%${q}%`), ilike(products.sku, `%${q}%`))!);
      if (categoryId) conds.push(eq(products.categoryId, categoryId));
      const rows = await tx
        .select({
          id: products.id,
          name: products.name,
          description: products.description,
          unit: products.unit,
          mrp: products.mrp,
          sellingPrice: products.sellingPrice,
          gstPercent: products.gstPercent,
          stock: products.stock,
          categoryName: storeCategories.name,
          brandName: storeBrands.name,
        })
        .from(products)
        .leftJoin(storeCategories, eq(storeCategories.id, products.categoryId))
        .leftJoin(storeBrands, eq(storeBrands.id, products.brandId))
        .where(and(...conds))
        .orderBy(asc(products.name))
        .limit(limit);
      const cats = await tx
        .selectDistinct({ id: storeCategories.id, name: storeCategories.name })
        .from(products)
        .innerJoin(storeCategories, eq(storeCategories.id, products.categoryId))
        .where(
          and(
            eq(products.gymId, gymId),
            isNull(products.deletedAt),
            eq(products.status, "active"),
            eq(products.showInMemberApp, true),
            gt(products.stock, sql`0`)
          )
        )
        .orderBy(asc(storeCategories.name));
      return {
        items: rows.map((r) => ({
          ...r,
          mrp: toNum(r.mrp),
          sellingPrice: toNum(r.sellingPrice),
          gstPercent: toNum(r.gstPercent),
          stock: toNum(r.stock),
        })),
        categories: cats.filter((c) => c.id && c.name),
      };
    });
    return NextResponse.json({ ...data, total: data.items.length });
  } catch (e) {
    console.error("[member/store/catalog]", e);
    return NextResponse.json({ code: "ERROR", message: "Catalog load nahi hua" }, { status: 500 });
  }
}
