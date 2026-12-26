import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  BillingInterval,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";
import { PRO_ANNUAL_PLAN, PRO_ANNUAL_PRICE, PRO_PLAN, PRO_PRICE, PRO_TRIAL_DAYS } from "./lib/plans";
import { notePage } from "./models/visits.server";
import { onShopInstalled } from "./models/shop.server";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.October26,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.AppStore,
  billing: {
    [PRO_PLAN]: {
      trialDays: PRO_TRIAL_DAYS,
      lineItems: [
        {
          amount: PRO_PRICE,
          currencyCode: "USD",
          interval: BillingInterval.Every30Days,
        },
      ],
    },
    [PRO_ANNUAL_PLAN]: {
      trialDays: PRO_TRIAL_DAYS,
      lineItems: [
        {
          amount: PRO_ANNUAL_PRICE,
          currencyCode: "USD",
          interval: BillingInterval.Annual,
        },
      ],
    },
  },
  hooks: {
    afterAuth: async ({ session, admin }) => {
      await onShopInstalled(session.shop, admin);
    },
  },
  future: {
    expiringOfflineAccessTokens: true,
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
});

export default shopify;
export const apiVersion = ApiVersion.October26;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate: typeof shopify.authenticate = {
  ...shopify.authenticate,
  /** As Shopify's own, and it notes which page of the app the store opened (for /admin). */
  admin: (async (request: Request) => {
    const context = await shopify.authenticate.admin(request);
    notePage(context.session.shop, request);
    return context;
  }) as typeof shopify.authenticate.admin,
};
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;
