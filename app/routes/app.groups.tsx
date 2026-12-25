import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { getSettings } from "../models/shop.server";
import { listGroups, parseGroupProducts, type GroupProduct } from "../models/groups.server";
import { syncProductRating } from "../models/reviews.server";
import { clean } from "../lib/moderation";
import { isPro } from "../lib/plans";
import { Card, Empty, Icon } from "../components/brand";
import { PRO_REQUIRED, ProChip, ProUpsell } from "../components/pro";

const MAX_PRODUCTS = 100;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await getSettings(session.shop);
  const groups = await listGroups(session.shop);
  const counts = await db.review.groupBy({
    by: ["productId"],
    where: { shop: session.shop, status: "published", productId: { in: groups.flatMap((g) => g.products.map((p) => p.id)) } },
    _count: { _all: true },
  });
  const byProduct = new Map(counts.map((c) => [c.productId, c._count._all]));
  return {
    pro: isPro(settings.plan),
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      products: g.products,
      reviews: g.products.reduce((n, p) => n + (byProduct.get(p.id) ?? 0), 0),
    })),
  };
};

type Result = { ok: boolean; message: string };

/** Re-sync star ratings for these products in the background; can take a while for big groups. */
function resync(shop: string, ids: Iterable<string>) {
  const list = [...new Set(ids)];
  void (async () => {
    for (const id of list) {
      try {
        await syncProductRating(shop, id);
      } catch (error) {
        console.error(`[groups] rating sync failed for ${shop} ${id}`, error);
      }
    }
  })();
}

export const action = async ({ request }: ActionFunctionArgs): Promise<Result> => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "delete") {
    const group = await db.productGroup.findFirst({ where: { id: String(form.get("id")), shop } });
    if (!group) return { ok: false, message: "Group not found" };
    await db.productGroup.delete({ where: { id: group.id } });
    await db.productInsight.deleteMany({ where: { shop, productId: `group:${group.id}` } });
    resync(shop, parseGroupProducts(group.productIds).map((p) => p.id));
    return { ok: true, message: "Group deleted. Each product shows its own reviews again." };
  }

  if (intent !== "save") return { ok: false, message: "Unknown action" };
  if (!isPro((await getSettings(shop)).plan)) return { ...PRO_REQUIRED };

  const name = clean(form.get("name"), 80);
  if (!name) return { ok: false, message: "Give the group a name" };
  let products: GroupProduct[] = parseGroupProducts(String(form.get("products") ?? "[]"))
    .map((p) => ({ id: String(p.id), title: clean(p.title, 255), handle: clean(p.handle, 255) }))
    .slice(0, MAX_PRODUCTS);
  products = products.filter((p, i) => products.findIndex((q) => q.id === p.id) === i);
  if (products.length < 2) return { ok: false, message: "Pick at least 2 products" };

  const id = String(form.get("id") || "");
  const existing = id ? await db.productGroup.findFirst({ where: { id, shop } }) : null;
  if (id && !existing) return { ok: false, message: "Group not found" };

  // A product can only be in one group: take it out of any other group.
  const ids = new Set(products.map((p) => p.id));
  const others = await db.productGroup.findMany({ where: { shop, ...(existing ? { id: { not: existing.id } } : {}) } });
  let moved = 0;
  for (const g of others) {
    const list = parseGroupProducts(g.productIds);
    const kept = list.filter((p) => !ids.has(p.id));
    if (kept.length === list.length) continue;
    moved += list.length - kept.length;
    if (kept.length < 2) {
      await db.productGroup.delete({ where: { id: g.id } });
      resync(shop, kept.map((p) => p.id));
    } else {
      await db.productGroup.update({ where: { id: g.id }, data: { productIds: JSON.stringify(kept) } });
      resync(shop, kept.map((p) => p.id));
    }
  }

  const removed = existing ? parseGroupProducts(existing.productIds).filter((p) => !ids.has(p.id)).map((p) => p.id) : [];
  const data = { name, productIds: JSON.stringify(products) };
  const group = existing
    ? await db.productGroup.update({ where: { id: existing.id }, data })
    : await db.productGroup.create({ data: { shop, ...data } });
  await db.productInsight.deleteMany({ where: { shop, productId: `group:${group.id}` } });
  resync(shop, [...ids, ...removed]);

  const note = moved ? ` ${moved} product${moved === 1 ? " was" : "s were"} moved out of another group.` : "";
  return { ok: true, message: `Group saved. Star ratings are updating.${note}` };
};

type Draft = { id: string; name: string; products: GroupProduct[] };

function numericId(gid: string) {
  return gid.split("/").pop() ?? gid;
}

export default function GroupsPage() {
  const d = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const busy = nav.state !== "idle";
  const shopify = useAppBridge();
  const [draft, setDraft] = useState<Draft | null>(null);
  // Close the editor once a save succeeds (state adjusted during render, not in an effect).
  const [handled, setHandled] = useState(result);
  if (result !== handled) {
    setHandled(result);
    if (result?.ok) setDraft(null);
  }

  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  const pick = async () => {
    if (!draft) return;
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: true,
      selectionIds: draft.products.map((p) => ({ id: `gid://shopify/Product/${p.id}` })),
    })) as Array<{ id: string; title: string; handle: string }> | undefined;
    if (selection) {
      setDraft({ ...draft, products: selection.map((p) => ({ id: numericId(p.id), title: p.title, handle: p.handle })) });
    }
  };

  return (
    <s-page heading="Product groups" inlineSize="large">
      {d.pro && !draft && (
        <s-button slot="primary-action" variant="primary" onClick={() => setDraft({ id: "", name: "", products: [] })}>
          Create group
        </s-button>
      )}
      <div className="bb-page">
        <p className="bb-note" style={{ fontSize: 13 }}>
          Show the same reviews and star rating on every product in a group: colours sold as separate products, bundles and their items, or a
          product and its refills.
        </p>
        {!d.pro && <ProUpsell feature="productGroups">New products start with the reviews of the whole group.</ProUpsell>}

        {draft && (
          <Card title={draft.id ? "Edit group" : "New group"} action={<ProChip />} className="bb-fade">
            <Form method="post">
              <input type="hidden" name="intent" value="save" />
              <input type="hidden" name="id" value={draft.id} />
              <input type="hidden" name="products" value={JSON.stringify(draft.products)} />
              <s-stack direction="block" gap="base">
                <s-text-field
                  label="Group name"
                  name="name"
                  value={draft.name}
                  placeholder="Classic tee (all colours)"
                  onInput={(e: Event) => setDraft({ ...draft, name: (e.target as HTMLInputElement).value })}
                />
                <s-stack direction="inline" gap="base" alignItems="center">
                  <s-button icon="search" onClick={pick}>
                    {draft.products.length ? "Change products" : "Pick products"}
                  </s-button>
                  <s-text color="subdued">
                    {draft.products.length} selected, 2 to {MAX_PRODUCTS}. A product can only be in one group.
                  </s-text>
                </s-stack>
                {draft.products.length > 0 && (
                  <div className="bb-tags">
                    {draft.products.map((p) => (
                      <span key={p.id} className="bb-tag">
                        {p.title}
                        <button
                          type="button"
                          aria-label={`Remove ${p.title}`}
                          onClick={() => setDraft({ ...draft, products: draft.products.filter((x) => x.id !== p.id) })}
                        >
                          <Icon name="x" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <s-stack direction="inline" gap="small-200">
                  <s-button type="submit" variant="primary" disabled={busy || draft.products.length < 2 || !draft.name.trim()}>
                    Save group
                  </s-button>
                  <s-button onClick={() => setDraft(null)}>Cancel</s-button>
                </s-stack>
              </s-stack>
            </Form>
          </Card>
        )}

        <s-section padding="none">
          {d.groups.length === 0 ? (
            <Empty icon="box" title="No groups yet">
              <p>Reviews show only on the product they were written for.</p>
              {d.pro && !draft && <s-button onClick={() => setDraft({ id: "", name: "", products: [] })}>Create group</s-button>}
            </Empty>
          ) : (
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Group</s-table-header>
                <s-table-header>Products</s-table-header>
                <s-table-header format="numeric">Reviews</s-table-header>
                <s-table-header />
              </s-table-header-row>
              <s-table-body>
                {d.groups.map((g) => (
                  <s-table-row key={g.id}>
                    <s-table-cell>
                      <s-text type="strong">{g.name}</s-text>
                    </s-table-cell>
                    <s-table-cell>
                      {g.products
                        .slice(0, 3)
                        .map((p) => p.title)
                        .join(", ")}
                      {g.products.length > 3 ? ` and ${g.products.length - 3} more` : ""}
                    </s-table-cell>
                    <s-table-cell>{g.reviews}</s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-200" justifyContent="end">
                        {d.pro && (
                          <s-button variant="tertiary" onClick={() => setDraft({ id: g.id, name: g.name, products: g.products })}>
                            Edit
                          </s-button>
                        )}
                        <Form method="post">
                          <input type="hidden" name="intent" value="delete" />
                          <input type="hidden" name="id" value={g.id} />
                          <s-button type="submit" variant="tertiary" tone="critical" disabled={busy}>
                            Delete
                          </s-button>
                        </Form>
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          )}
          {!d.pro && d.groups.length > 0 && (
            <div className="bb-card__foot">Groups are paused on the Free plan: each product shows its own reviews.</div>
          )}
        </s-section>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
