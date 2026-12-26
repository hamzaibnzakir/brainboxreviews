import type { ClientLoaderFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

/**
 * Small questions the open Home page asks now and then: how many reviews there are, so new ones
 * can fly in live, and with `?at=n` the review at that place in line, for a card opened in the star.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const at = new URL(request.url).searchParams.get("at");
  if (at === null) return { total: await db.review.count({ where: { shop } }), review: null };
  const [total, r] = await Promise.all([
    db.review.count({ where: { shop } }),
    db.review.findFirst({
      where: { shop, status: "published" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: Math.min(1_000_000, Math.max(0, Math.floor(Number(at)) || 0)),
      include: { media: { where: { url: { not: "" } }, orderBy: { position: "asc" }, take: 1 } },
    }),
  ]);
  return {
    total,
    review: r && {
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body.slice(0, 400),
      author: r.authorName,
      product: r.productTitle,
      status: r.status,
      photo: r.media[0] ? (r.media[0].thumbnailUrl ?? (r.media[0].type === "image" ? r.media[0].url : null)) : null,
      createdAt: r.createdAt.toISOString(),
    },
  };
};

/** These questions are extras. When the connection drops, the page stays as it is and asks again later. */
export const clientLoader = async ({ serverLoader }: ClientLoaderFunctionArgs) => {
  try {
    return await serverLoader<typeof loader>();
  } catch (error) {
    if (error instanceof Response) throw error;
    return { total: undefined, review: null };
  }
};
