import { useEffect } from "react";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { redirect, useNavigate } from "react-router";

import { Icon, Logo } from "../../components/brand";
import adminStyles from "../../styles/admin.css?url";
import styles from "./styles.module.css";

export const links = () => [{ rel: "stylesheet", href: adminStyles }];

export const meta: MetaFunction = () => [
  { title: "BrainBox Reviews" },
  { name: "description", content: "Photo reviews, review imports, Q&A and Google stars for Shopify, with a generous free plan." },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  // Opened by Shopify admin with the shop in the URL.
  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }
  // In-app navigation to "/" (for example clicking the app name in the admin title bar).
  // App Bridge adds the session token to these requests.
  if (request.headers.get("authorization")?.startsWith("Bearer ")) {
    throw redirect("/app");
  }

  return null;
};

export default function Index() {
  const navigate = useNavigate();

  // Inside the Shopify admin iframe the dashboard is the only page that makes sense.
  useEffect(() => {
    if (typeof window !== "undefined" && window.top !== window.self) navigate("/app", { replace: true });
  }, [navigate]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <Logo size={40} />
        <h1 className={styles.heading}>Product reviews for Shopify, with a generous free plan.</h1>
        <p className={styles.text}>
          Collect photo and video reviews, import from AliExpress, Amazon and Temu, and show star ratings in Google.
        </p>
        <ul className={styles.list}>
          <li>
            <Icon name="check" /> Unlimited reviews and CSV imports
          </li>
          <li>
            <Icon name="check" /> Review request emails and reminders
          </li>
          <li>
            <Icon name="check" /> Q&amp;A, carousel and Google rich snippets
          </li>
        </ul>
        <a className="bb-btn bb-btn--primary bb-btn--block" href="https://reviews.brainboxecomlab.com">
          Learn more <Icon name="arrow" />
        </a>

        <p className={styles.text} style={{ marginTop: 16, textAlign: "center" }}>
          Already installed? Open BrainBox Reviews from Apps in your Shopify admin.
        </p>
      </div>
    </main>
  );
}
