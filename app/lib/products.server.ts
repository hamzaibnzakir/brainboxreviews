import type { authenticate } from "../shopify.server";

type Admin = Awaited<ReturnType<typeof authenticate.admin>>["admin"];

/** Handles of the store's most recently updated active products (empty if none or on error). */
export async function recentProductHandles(admin: Admin, count = 3): Promise<string[]> {
  try {
    const res = await admin.graphql(
      `#graphql
      query BrainBoxRecentProducts($first: Int!) {
        products(first: $first, query: "status:active", sortKey: UPDATED_AT, reverse: true) { nodes { handle } }
      }`,
      { variables: { first: count } },
    );
    const json = await res.json();
    return ((json.data?.products?.nodes ?? []) as Array<{ handle: string }>).map((p) => p.handle);
  } catch {
    return [];
  }
}
