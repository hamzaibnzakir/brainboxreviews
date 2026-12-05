import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

// Mandatory privacy webhook, sent 48 hours after uninstall: delete all shop data.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);
  await db.$transaction([
    db.review.deleteMany({ where: { shop } }), // media and rewards cascade
    db.question.deleteMany({ where: { shop } }),
    db.rewardCode.deleteMany({ where: { shop } }),
    db.importJob.deleteMany({ where: { shop } }),
    db.reviewRequest.deleteMany({ where: { shop } }),
    db.productGroup.deleteMany({ where: { shop } }),
    db.productInsight.deleteMany({ where: { shop } }),
    db.emailOptOut.deleteMany({ where: { shop } }),
    db.shopSettings.deleteMany({ where: { shop } }),
    db.session.deleteMany({ where: { shop } }),
  ]);
  return new Response();
};
