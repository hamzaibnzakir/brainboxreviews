import type { Prisma } from "@prisma/client";
import db from "../db.server";
import { escapeHtml } from "../lib/email.server";
import { containsProfanity, looksLikeSpam } from "../lib/moderation";
import { alertMerchant } from "./notifications.server";
import { numericId, shortName } from "./reviews.server";
import { getSettings } from "./shop.server";

export async function askQuestion(input: {
  shop: string;
  productId: string;
  productTitle?: string;
  productHandle?: string;
  body: string;
  askerName: string;
  askerEmail?: string | null;
  ip?: string | null;
}) {
  const settings = await getSettings(input.shop);
  const suspicious = looksLikeSpam(input.body) || (settings.profanityFilter && containsProfanity(input.body));

  const question = await db.question.create({
    data: {
      shop: input.shop,
      productId: numericId(input.productId),
      productTitle: input.productTitle ?? "",
      productHandle: input.productHandle ?? "",
      body: input.body,
      askerName: input.askerName,
      askerEmail: input.askerEmail?.toLowerCase() || null,
      ip: input.ip ?? null,
      // Unanswered questions only show publicly when the merchant allows it.
      status: settings.qaAutoPublish && !suspicious ? "published" : "pending",
    },
  });

  if (settings.alertsEnabled && settings.alertOnQuestion) {
    // Not awaited: the shopper shouldn't wait for the merchant's email to go out.
    void alertMerchant(settings, {
      about: "question",
      subject: `New question on ${question.productTitle || "a product"}`,
      heading: `${question.askerName} asked a question`,
      body: escapeHtml(question.body),
      link: `https://admin.shopify.com/store/${input.shop.replace(".myshopify.com", "")}/apps/${process.env.SHOPIFY_API_KEY}/app/questions`,
      linkText: "Answer it",
    }).catch((error) => console.error(`[alert] question ${question.id}`, error));
  }
  return question;
}

export async function listPublicQuestions(opts: { shop: string; productId: string; page?: number; perPage?: number }) {
  // Query params can be fractional, huge or Infinity; Prisma needs safe integers.
  const perPage = Math.min(20, Math.max(1, Math.floor(opts.perPage ?? 5) || 5));
  const page = Math.min(10_000, Math.max(1, Math.floor(opts.page ?? 1) || 1));
  const where: Prisma.QuestionWhereInput = {
    shop: opts.shop,
    productId: numericId(opts.productId),
    status: "published",
  };
  const [total, rows] = await Promise.all([
    db.question.count({ where }),
    db.question.findMany({
      where,
      orderBy: [{ helpfulCount: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ]);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / perPage)),
    questions: rows.map((q) => ({
      id: q.id,
      body: q.body,
      author: shortName(q.askerName),
      answer: q.answer,
      answeredAt: q.answeredAt?.toISOString() ?? null,
      helpful: q.helpfulCount,
      createdAt: q.createdAt.toISOString(),
    })),
  };
}

/** Answering a question publishes it. Clearing the answer keeps its status. */
export async function answerQuestion(shop: string, id: string, answer: string, publish = true) {
  const text = answer.trim();
  await db.question.updateMany({
    where: { shop, id },
    data: {
      answer: text || null,
      answeredAt: text ? new Date() : null,
      ...(text && publish ? { status: "published" } : {}),
    },
  });
}

export async function setQuestionStatus(shop: string, ids: string[], status: string) {
  await db.question.updateMany({ where: { shop, id: { in: ids } }, data: { status } });
}

export async function deleteQuestions(shop: string, ids: string[]) {
  await db.question.deleteMany({ where: { shop, id: { in: ids } } });
}
