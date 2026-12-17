import { apiError } from "@/lib/auth/guard";
import { okJson, readJsonBody, storeApiError, storeApiGuard } from "@/lib/os/store/api";
import { createCategory, listCategories, type CategoryRow } from "@/lib/os/store/catalog";

type TreeNode = CategoryRow & { children: TreeNode[] };

function buildTree(rows: CategoryRow[]): TreeNode[] {
  const map = new Map<string, TreeNode>();
  rows.forEach((r) => map.set(r.id, { ...r, children: [] }));
  const roots: TreeNode[] = [];
  for (const n of map.values()) {
    const parent = n.parentId ? map.get(n.parentId) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  return roots;
}

/** GET /api/v1/store/categories?tree=1&includeInactive=1 */
export async function GET(req: Request) {
  const ctx = await storeApiGuard(["store.products", "store.pos"]);
  if ("response" in ctx) return ctx.response;
  try {
    const sp = new URL(req.url).searchParams;
    let rows = await listCategories(ctx.gymId);
    if (sp.get("includeInactive") !== "1") rows = rows.filter((r) => r.isActive);
    const data = sp.get("tree") === "1" ? buildTree(rows) : rows;
    return okJson({ items: data, total: rows.length });
  } catch (e) {
    return storeApiError(e, "Categories failed to load");
  }
}

/** POST /api/v1/store/categories { name, parentId?, sortOrder? } */
export async function POST(req: Request) {
  const ctx = await storeApiGuard("store.products");
  if ("response" in ctx) return ctx.response;
  const parsed = await readJsonBody<{ name?: string; parentId?: string | null; sortOrder?: number }>(req);
  if ("response" in parsed) return parsed.response;
  if (!parsed.body.name?.trim()) return apiError(422, "VALIDATION_ERROR", "Category name required");
  try {
    const res = await createCategory(ctx.gymId, ctx.user.id, {
      name: parsed.body.name,
      parentId: parsed.body.parentId ?? null,
      sortOrder: Number(parsed.body.sortOrder) || 0,
    });
    return okJson(res, 201);
  } catch (e) {
    return storeApiError(e, "Category could not be saved");
  }
}
