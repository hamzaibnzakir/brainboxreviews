import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";

import { login } from "../../shopify.server";

// Merchants install and open the app from Shopify, so there is no form asking for a shop
// domain. Requests that carry ?shop= (sent by Shopify's own redirects) still start OAuth;
// anything else goes to the website.

const SITE = process.env.MARKETING_URL || "https://reviews.brainboxecomlab.com";

async function handle(request: Request) {
  if (!new URL(request.url).searchParams.get("shop")) throw redirect(SITE);
  // With a valid shop, login() throws the redirect into Shopify's install/OAuth flow.
  await login(request);
  throw redirect(SITE);
}

export const loader = ({ request }: LoaderFunctionArgs) => handle(request);
export const action = ({ request }: ActionFunctionArgs) => handle(request);
