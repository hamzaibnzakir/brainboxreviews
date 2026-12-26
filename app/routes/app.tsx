import type { HeadersFunction, LinksFunction, LoaderFunctionArgs } from "react-router";
import adminStyles from "../styles/admin.css?url";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";

export const links: LinksFunction = () => [{ rel: "stylesheet", href: adminStyles }];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

const HOME = { rel: "home" } as Record<string, string>;

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();

  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        {/* rel="home" marks the app's home link; App Bridge reads it but the types don't list it. */}
        <s-link href="/app" {...HOME}>
          Home
        </s-link>
        <s-link href="/app/reviews">Reviews</s-link>
        <s-link href="/app/widgets">Widgets</s-link>
        <s-link href="/app/questions">Questions</s-link>
        <s-link href="/app/requests">Review requests</s-link>
        <s-link href="/app/import">Import &amp; export</s-link>
        <s-link href="/app/groups">Product groups</s-link>
        <s-link href="/app/integrations">Integrations</s-link>
        <s-link href="/app/settings">Settings</s-link>
        <s-link href="/app/plans">Plans</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
