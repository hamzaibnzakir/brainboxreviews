import type { HeadersFunction, LinksFunction, LoaderFunctionArgs } from "react-router";
import adminStyles from "../styles/admin.css?url";
import { useEffect, useState } from "react";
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
  // 200 is not an error: it is Shopify's sign-in helper, sent when a page is opened without the store's details.
  if (isRouteErrorResponse(error) && error.status === 200) return <Reopen helper={String(error.data ?? "")} />;
  return <Trouble error={error} />;
}

/**
 * The browser had to load this page again (after an update, for example) and the store's details fell off the address.
 * App Bridge keeps them for the tab, so put them back and open the page again.
 */
function Reopen({ helper }: { helper: string }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setStuck(true), 6_000);
    const url = new URL(window.location.href);
    if (window.top !== window && !url.searchParams.get("shop")) {
      try {
        const { shop, host } = JSON.parse(sessionStorage.getItem("app-bridge-config") ?? "{}");
        if (shop && host) {
          url.searchParams.set("shop", shop);
          url.searchParams.set("host", host);
          url.searchParams.set("embedded", "1");
          window.location.replace(url);
        }
      } catch {
        // Storage is blocked: the message below says what to do.
      }
    }
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="bb-trouble" role="status">
      <div hidden suppressHydrationWarning dangerouslySetInnerHTML={{ __html: helper }} />
      <h1>{stuck ? "Open the app from Shopify" : "Opening\u2026"}</h1>
      {stuck && <p>Go to Apps in your Shopify admin and choose BrainBox Reviews. Your reviews are safe.</p>}
    </main>
  );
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
