import type { HeadersFunction, LinksFunction, LoaderFunctionArgs } from "react-router";
import adminStyles from "../styles/admin.css?url";
import { useEffect } from "react";
import { isRouteErrorResponse, Outlet, useLoaderData, useRevalidator, useRouteError } from "react-router";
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
  const error = useRouteError();
  return isRouteErrorResponse(error) ? boundary.error(error) : <Trouble error={error} />;
}

/** A page that couldn't load, usually because the connection dropped for a moment. It keeps trying by itself. */
function Trouble({ error }: { error: unknown }) {
  const { revalidate, state } = useRevalidator();
  const offline = error instanceof TypeError && /fetch|network|load failed/i.test(error.message);
  useEffect(() => {
    if (!offline) return;
    const again = () => void revalidate();
    const t = setInterval(again, 5_000);
    window.addEventListener("online", again);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", again);
    };
  }, [offline, revalidate]);
  return (
    <main className="bb-trouble" role="alert">
      <h1>{offline ? "Your connection dropped" : "This page didn\u2019t load"}</h1>
      <p>{offline ? "Your reviews are safe. We\u2019re trying again every few seconds." : "Something went wrong on our side. Your reviews are safe."}</p>
      <button type="button" disabled={state !== "idle"} onClick={() => void revalidate()}>
        {state === "idle" ? "Try again" : "Trying\u2026"}
      </button>
    </main>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
