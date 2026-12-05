import db from "../db.server";
import { isPro } from "../lib/plans";

// Product groups (Pro): products that share one set of reviews, such as the same shirt sold
// as one product per colour, or a bundle and its items. Reviews still belong to the product
// they were written for; groups only change what the storefront shows and the rating sync.

export interface GroupProduct {
  id: string;
  title: string;
  handle: string;
}

export function parseGroupProducts(json: string): GroupProduct[] {
  try {
    const list = JSON.parse(json) as GroupProduct[];
    return Array.isArray(list) ? list.filter((p) => p && /^\d+$/.test(String(p.id))) : [];
  } catch {
    return [];
  }
}

export async function listGroups(shop: string) {
  const rows = await db.productGroup.findMany({ where: { shop }, orderBy: { createdAt: "desc" } });
  return rows.map((g) => ({ id: g.id, name: g.name, products: parseGroupProducts(g.productIds), updatedAt: g.updatedAt }));
}

/** The group a product is in, if any. A product can only be in one group. */
export async function groupForProduct(shop: string, productId: string) {
  const row = await db.productGroup.findFirst({
    where: { shop, productIds: { contains: `"id":"${productId.replace(/\D/g, "")}"` } },
  });
  if (!row) return null;
  return { id: row.id, name: row.name, products: parseGroupProducts(row.productIds) };
}

/**
 * Which products' reviews to show for a product: the whole group on Pro, else just the product.
 * `key` identifies the scope for caches such as AI summaries.
 */
export async function reviewScope(shop: string, productId: string) {
  const settings = await db.shopSettings.findUnique({ where: { shop }, select: { plan: true } });
  if (isPro(settings?.plan)) {
    const group = await groupForProduct(shop, productId);
    if (group && group.products.length > 1) {
      return { productIds: group.products.map((p) => p.id), key: `group:${group.id}`, group };
    }
  }
  return { productIds: [productId], key: productId, group: null };
}

/** Products already in another group, so the admin can warn before moving them. */
export async function productsInOtherGroups(shop: string, ids: string[], exceptGroupId?: string) {
  const groups = await db.productGroup.findMany({ where: { shop, ...(exceptGroupId ? { id: { not: exceptGroupId } } : {}) } });
  const taken = new Map<string, string>();
  for (const g of groups) for (const p of parseGroupProducts(g.productIds)) taken.set(p.id, g.name);
  return ids.filter((id) => taken.has(id)).map((id) => ({ id, group: taken.get(id)! }));
}
