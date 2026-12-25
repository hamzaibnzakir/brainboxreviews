import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

/** A cheap count the open Home page asks for now and then, so new reviews can fly in live. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return { total: await db.review.count({ where: { shop: session.shop } }) };
};
