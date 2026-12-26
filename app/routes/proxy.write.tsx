import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { verifyToken } from "../lib/token.server";
import { isPro, showWatermark } from "../lib/plans";
import { parseQuestions } from "../lib/review-questions";
import { writeNotice, writePage, type Strings } from "../lib/write-page";
import { writeReviewUrl, type RequestProduct } from "../models/requests.server";
import { getSettings } from "../models/shop.server";
import css from "../../extensions/brainbox-reviews/assets/bb-write.css?raw";
import js from "../../extensions/brainbox-reviews/assets/bb-write.js?raw";

// GET /apps/brainbox/write?token=...&rating=5
// The "Write a review" page linked from review request emails. It is rendered
// as Liquid, so it appears inside the merchant's own theme (header, footer...).

const locales = import.meta.glob("../../extensions/brainbox-reviews/locales/*.json", {
  eager: true,
  import: "default",
}) as Record<string, { brainbox: Record<string, string> }>;
// "../locales/en.default.json" -> en, "../locales/pt-BR.json" -> pt-BR
const strings: Strings = Object.fromEntries(
  Object.entries(locales).map(([path, file]) => [path.split("/").pop()!.split(".")[0], file.brainbox]),
);

type Admin = Awaited<ReturnType<typeof authenticate.public.appProxy>>["admin"];

/** The product's photo and the look picked in the app. Both only decorate, so they may not delay or break the page. */
async function decoration(admin: Admin, productId: string) {
  if (!admin) return null;
  try {
    const query = admin.graphql(
      `#graphql
      query BrainBoxWritePage($id: ID!) {
        product(id: $id) { featuredMedia { preview { image { url(transform: { maxWidth: 240 }) } } } }
        currentAppInstallation { metafield(namespace: "brainbox", key: "look") { value } }
      }`,
      { variables: { id: `gid://shopify/Product/${productId}` } },
    );
    const res = await Promise.race([query, new Promise<null>((done) => setTimeout(done, 1500, null))]);
    query.catch(() => {});
    if (!res) return null;
    const data = (await res.json()).data as {
      product?: { featuredMedia?: { preview?: { image?: { url?: string } | null } | null } | null } | null;
      currentAppInstallation?: { metafield?: { value?: string } | null } | null;
    };
    return {
      image: data?.product?.featuredMedia?.preview?.image?.url ?? null,
      look: data?.currentAppInstallation?.metafield?.value ?? null,
    };
  } catch (error) {
    console.error("[write] could not load the product photo", error);
    return null;
  }
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { liquid, admin } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop") ?? "";
  const rawToken = url.searchParams.get("token") ?? "";
  const token = verifyToken<{ r: string; p: string }>(rawToken);
  const preset = Math.min(5, Math.max(0, Math.floor(Number(url.searchParams.get("rating"))) || 0));

  const req = token
    ? await db.reviewRequest.findFirst({ where: { id: token.r, shop } })
    : null;
  const products = req ? (JSON.parse(req.productIds) as RequestProduct[]) : [];
  const product = products.find((p) => p.id === token!.p);

  if (!req || !product) return liquid(writeNotice({ kind: "invalid" }, strings));

  const done = new Set(
    (
      await db.review.findMany({
        where: { shop, orderId: req.orderId, productId: { in: products.map((p) => p.id) } },
        select: { productId: true },
      })
    ).map((r) => r.productId),
  );
  const more = products
    .filter((p) => p.id !== product.id && !done.has(p.id))
    .map((p) => ({ title: p.title, url: writeReviewUrl(shop, req.id, p.id) }));

  if (done.has(product.id)) return liquid(writeNotice({ kind: "already", productTitle: product.title, more }, strings));

  const [settings, extra] = await Promise.all([getSettings(shop), decoration(admin, product.id)]);
  return liquid(
    writePage(
      {
        token: rawToken,
        productTitle: product.title,
        productImage: extra?.image,
        orderName: req.orderName,
        customerName: req.customerName,
        customerEmail: req.customerEmail,
        preset,
        look: extra?.look,
        star: settings.starColor,
        accent: settings.accentColor,
        questions: isPro(settings.plan) ? parseQuestions(settings.formQuestions) : [],
        more,
        watermark: showWatermark(settings.plan),
      },
      { css, js, strings },
    ),
  );
};
