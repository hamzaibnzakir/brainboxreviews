import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

// Mandatory privacy webhook. Shopify asks for the data held about a customer;
// the merchant must give it to the customer within 30 days. We log a summary
// so it can be supplied on request (reviews are also visible in the admin).
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  const customer = (payload as { customer?: { id?: number; email?: string } }).customer;
  const email = customer?.email?.toLowerCase();
  const customerId = customer?.id ? String(customer.id) : undefined;

  const or = [
    ...(email ? [{ authorEmail: email }] : []),
    ...(customerId ? [{ customerId }] : []),
  ];
  const reviews = or.length
    ? await db.review.findMany({
        where: { shop, OR: or },
        select: { id: true, productTitle: true, rating: true, title: true, body: true, createdAt: true },
      })
    : [];
  const questions = email
    ? await db.question.findMany({
        where: { shop, askerEmail: email },
        select: { id: true, productTitle: true, body: true, createdAt: true },
      })
    : [];
  const requests = email
    ? await db.reviewRequest.count({ where: { shop, customerEmail: email } })
    : 0;

  console.log(
    `[customers/data_request] ${shop} customer=${customerId ?? "?"}`,
    JSON.stringify({ reviews, questions, reviewRequests: requests }),
  );
  return new Response();
};
