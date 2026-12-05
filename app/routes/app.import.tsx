import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation, useRevalidator } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  createExtensionKey,
  importCsv,
  queueLinkImport,
  resolveProducts,
} from "../models/imports.server";
import { getSettings } from "../models/shop.server";
import { detectSource, type ImportFilters } from "../lib/importers/types";
import { CSV_TEMPLATE_HEADERS } from "../lib/importers/csv-formats";
import { numericId } from "../models/reviews.server";
import { formatDate } from "../components/ui";
import { PageHero } from "../components/brand";

const MAX_CSV_BYTES = 25 * 1024 * 1024;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [jobs, settings] = await Promise.all([
    db.importJob.findMany({
      where: { shop: session.shop },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    getSettings(session.shop),
  ]);
  return {
    appUrl: process.env.SHOPIFY_APP_URL ?? "",
    keyHint: settings.extensionKeyHint,
    jobs: jobs.map((j) => ({
      id: j.id,
      type: j.type,
      status: j.status,
      product: j.productTitle,
      url: j.sourceUrl,
      imported: j.imported,
      skipped: j.skipped,
      total: j.total,
      error: j.error,
      createdAt: j.createdAt.toISOString(),
    })),
  };
};

function readFilters(form: FormData): ImportFilters {
  return {
    minRating: Math.min(5, Math.max(1, Number(form.get("minRating")) || 1)),
    mediaOnly: form.get("mediaOnly") === "on",
    withTextOnly: form.get("withTextOnly") === "on",
    countries: String(form.get("countries") ?? "")
      .split(/[\s,]+/)
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^[A-Z]{2}$/.test(c)),
    maxReviews: Math.min(2000, Math.max(1, Number(form.get("maxReviews")) || 200)),
    publish: form.get("publish") === "on",
  };
}

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "link") {
    const url = String(form.get("url") ?? "").trim();
    const productId = numericId(String(form.get("productId") ?? ""));
    if (!detectSource(url)) return { ok: false, message: "Paste a full product link starting with https://" };
    if (!/^\d+$/.test(productId)) return { ok: false, message: "Choose which of your products gets these reviews" };
    await queueLinkImport({
      shop,
      url,
      product: {
        id: productId,
        title: String(form.get("productTitle") ?? ""),
        handle: String(form.get("productHandle") ?? ""),
      },
      filters: readFilters(form),
    });
    return { ok: true, message: "Import started. It runs in the background; results appear below." };
  }

  if (intent === "bulk") {
    const lines = String(form.get("lines") ?? "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 200);
    const parsed = lines.map((line) => {
      const [url, handle] = line.split(/[,\t|]\s*|\s+/).filter(Boolean);
      return { url, handle: (handle ?? "").replace(/^.*\/products\//, "").replace(/[?#].*$/, "") };
    });
    const products = await resolveProducts(shop, [], parsed.map((p) => p.handle).filter(Boolean));
    let queued = 0;
    const problems: string[] = [];
    for (const p of parsed) {
      const product = products.get(`handle:${p.handle.toLowerCase()}`);
      if (!detectSource(p.url ?? "")) problems.push(`Bad link: ${p.url}`);
      else if (!product) problems.push(`No product with handle "${p.handle}"`);
      else {
        await queueLinkImport({ shop, url: p.url, product, filters: readFilters(form) });
        queued++;
      }
    }
    return {
      ok: queued > 0,
      message: `${queued} import${queued === 1 ? "" : "s"} queued.${problems.length ? ` ${problems.length} line(s) skipped.` : ""}`,
      problems: problems.slice(0, 20),
    };
  }

  if (intent === "csv") {
    const file = form.get("file");
    if (!file || typeof file === "string" || !("text" in file)) return { ok: false, message: "Choose a CSV file" };
    if (file.size > MAX_CSV_BYTES) return { ok: false, message: "The file is larger than 25 MB. Split it into smaller files." };
    const result = await importCsv(shop, await file.text(), {
      ...readFilters(form),
      maxReviews: 50_000,
      skipUnpublished: form.get("skipUnpublished") === "on",
    });
    return {
      ok: result.imported > 0,
      message: `${result.format} file: ${result.imported} reviews imported, ${result.skipped} skipped.`,
      problems: result.errors.slice(0, 20),
    };
  }

  if (intent === "extensionKey") {
    const key = await createExtensionKey(shop);
    return { ok: true, message: "New connection key created", key };
  }

  return { ok: false, message: "Unknown action" };
};

type PickedProduct = { id: string; title: string; handle: string };

function FilterFields({ csv = false }: { csv?: boolean }) {
  return (
    <s-stack direction="block" gap="base">
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
        <s-select label="Minimum rating" name="minRating" value="1">
          <s-option value="1">All ratings</s-option>
          <s-option value="3">3 stars and up</s-option>
          <s-option value="4">4 stars and up</s-option>
          <s-option value="5">5 stars only</s-option>
        </s-select>
        {!csv && <s-number-field label="Maximum reviews" name="maxReviews" defaultValue="200" min={1} max={2000} />}
        {!csv && (
          <s-text-field
            label="Only these countries (optional)"
            name="countries"
            placeholder="US, GB, CA"
            details="Two-letter country codes"
          />
        )}
      </s-grid>
      <s-stack direction="inline" gap="large">
        <s-checkbox name="mediaOnly" label="Only reviews with photos or videos" />
        <s-checkbox name="withTextOnly" label="Skip reviews with no text" defaultChecked />
        <s-checkbox name="publish" label="Publish right away" defaultChecked />
        {csv && <s-checkbox name="skipUnpublished" label="Skip reviews hidden in the old app" defaultChecked />}
      </s-stack>
    </s-stack>
  );
}

export default function ImportPage() {
  const d = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const nav = useNavigation();
  const shopify = useAppBridge();
  const revalidator = useRevalidator();
  const [product, setProduct] = useState<PickedProduct | null>(null);
  const [exporting, setExporting] = useState(false);
  const busy = nav.state !== "idle";
  const running = d.jobs.some((j) => j.status === "queued" || j.status === "running");

  useEffect(() => {
    if (result?.message) shopify.toast.show(result.message, { isError: !result.ok });
  }, [result, shopify]);

  // Refresh the history while imports are running.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => revalidator.revalidate(), 5000);
    return () => clearInterval(t);
  }, [running, revalidator]);

  const pick = async () => {
    const selection = (await shopify.resourcePicker({ type: "product", multiple: false })) as
      | PickedProduct[]
      | undefined;
    if (selection?.[0]) setProduct({ id: selection[0].id, title: selection[0].title, handle: selection[0].handle });
  };

  const download = async (path: string, filename: string) => {
    setExporting(true);
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      shopify.toast.show("Download failed", { isError: true });
    } finally {
      setExporting(false);
    }
  };

  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(
    `${CSV_TEMPLATE_HEADERS.join(",")}\nmy-product-handle,,5,Love it,"Great quality, fast shipping",Jane Smith,jane@example.com,2026-01-15,US,https://example.com/photo.jpg,Thank you Jane!\n`,
  )}`;

  return (
    <s-page heading="Import & export">
      <PageHero icon="upload" eyebrow={"Import & export"} title={"Bring your reviews"} accent={"in seconds."} sub={"AliExpress, Amazon, Temu, other review apps or a CSV file. Imported reviews stay labelled with their source."} />
      {result && "problems" in result && result.problems && result.problems.length > 0 && (
        <s-banner tone="warning" heading="Some rows or links were skipped">
          <s-unordered-list>
            {result.problems.map((p: string) => (
              <s-list-item key={p}>{p}</s-list-item>
            ))}
          </s-unordered-list>
        </s-banner>
      )}

      <s-section heading="Import from AliExpress, Amazon, Temu or any store">
        <Form method="post">
          <input type="hidden" name="intent" value="link" />
          <input type="hidden" name="productId" value={product?.id ?? ""} />
          <input type="hidden" name="productTitle" value={product?.title ?? ""} />
          <input type="hidden" name="productHandle" value={product?.handle ?? ""} />
          <s-stack direction="block" gap="base">
            <s-url-field
              label="Product link"
              name="url"
              placeholder="https://www.aliexpress.com/item/1005001234567890.html"
            />
            <s-stack direction="inline" gap="base" alignItems="center">
              <s-button onClick={pick}>{product ? "Change product" : "Choose your product"}</s-button>
              {product ? <s-text>Reviews go to: {product.title}</s-text> : <s-text color="subdued">Which of your products gets these reviews?</s-text>}
            </s-stack>
            <FilterFields />
            <s-paragraph>
              <s-text color="subdued">
                Imported reviews are labelled with their source and never get a Verified buyer badge. If a
                marketplace blocks the import, use the Chrome extension below. It imports from the page open in
                your browser and works for Temu too.
              </s-text>
            </s-paragraph>
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={busy}>
                Import reviews
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="Bulk import from many links">
        <Form method="post">
          <input type="hidden" name="intent" value="bulk" />
          <s-stack direction="block" gap="base">
            <s-text-area
              label="One link per line, followed by your product's handle"
              name="lines"
              rows={5}
              placeholder={"https://www.aliexpress.com/item/1005001234567890.html, blue-hoodie\nhttps://www.amazon.com/dp/B0ABC12345, red-mug"}
              details="The handle is the end of your product URL: yourstore.com/products/blue-hoodie → blue-hoodie. Up to 200 lines."
            />
            <FilterFields />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" disabled={busy}>
                Queue imports
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="Import a CSV file (unlimited, free)">
        <Form method="post" encType="multipart/form-data">
          <input type="hidden" name="intent" value="csv" />
          <s-stack direction="block" gap="base">
            <s-paragraph>
              Upload an export from Judge.me, Loox, Yotpo, Stamped, Ali Reviews, Opinew or Shopify Product
              Reviews as-is, or use our <s-link href={template} download="brainbox-reviews-template.csv">CSV template</s-link>.
              Reviews are matched to your products by product handle or product ID.
            </s-paragraph>
            <input type="file" name="file" accept=".csv,text/csv" required />
            <FilterFields csv />
            <s-stack direction="inline" gap="base">
              <s-button type="submit" variant="primary" disabled={busy}>
                {busy && nav.formData?.get("intent") === "csv" ? "Importing…" : "Upload and import"}
              </s-button>
            </s-stack>
          </s-stack>
        </Form>
      </s-section>

      <s-section heading="BrainBox Chrome extension">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Import reviews from the product page open in your browser: AliExpress, Amazon, Temu and most stores.
            This is the most reliable way to import, because marketplaces often block servers.
          </s-paragraph>
          <s-ordered-list>
            <s-list-item>
              <s-link href="/brainbox-extension.zip" target="_blank">Download the extension</s-link> and unzip it.
            </s-list-item>
            <s-list-item>
              In Chrome open <s-text type="strong">chrome://extensions</s-text>, turn on Developer mode, click
              Load unpacked and choose the unzipped folder.
            </s-list-item>
            <s-list-item>
              Open the extension, paste the app address <s-text type="strong">{d.appUrl}</s-text> and the
              connection key below.
            </s-list-item>
            <s-list-item>Open a product on AliExpress, Amazon or Temu and click Import to BrainBox.</s-list-item>
          </s-ordered-list>
          {result && "key" in result && result.key ? (
            <s-banner tone="success" heading="Your connection key (shown only once)">
              <s-text type="strong">{result.key}</s-text>
              <s-paragraph>Copy it into the extension now. Creating a new key disconnects the old one.</s-paragraph>
            </s-banner>
          ) : (
            d.keyHint && <s-text color="subdued">A key ending in …{d.keyHint} is active.</s-text>
          )}
          <Form method="post">
            <input type="hidden" name="intent" value="extensionKey" />
            <s-button type="submit" disabled={busy}>
              {d.keyHint ? "Create a new connection key" : "Create connection key"}
            </s-button>
          </Form>
        </s-stack>
      </s-section>

      <s-section heading="Export">
        <s-stack direction="inline" gap="base">
          <s-button disabled={exporting} onClick={() => download("/app/export?type=reviews", "brainbox-reviews.csv")}>
            Export reviews (CSV)
          </s-button>
          <s-button disabled={exporting} onClick={() => download("/app/export?type=questions", "brainbox-questions.csv")}>
            Export questions (CSV)
          </s-button>
        </s-stack>
      </s-section>

      <s-section heading="Import history">
        {d.jobs.length === 0 ? (
          <s-paragraph>No imports yet.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Source</s-table-header>
              <s-table-header>Product</s-table-header>
              <s-table-header>Result</s-table-header>
              <s-table-header>Date</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {d.jobs.map((j) => (
                <s-table-row key={j.id}>
                  <s-table-cell>
                    <s-stack direction="block" gap="small-100">
                      <s-text>{j.type === "csv" ? "CSV file" : j.type === "extension" ? "Chrome extension" : j.type}</s-text>
                      {j.url && <s-text color="subdued">{j.url.slice(0, 60)}</s-text>}
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>{j.product ?? "Matched by handle"}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="block" gap="small-100">
                      <s-badge tone={j.status === "done" ? "success" : j.status === "failed" ? "critical" : "info"}>
                        {j.status === "queued" ? "Waiting" : j.status === "running" ? "Importing" : j.status === "done" ? "Done" : "Failed"}
                      </s-badge>
                      {j.status === "done" && (
                        <s-text>
                          {j.imported} imported, {j.skipped} skipped
                        </s-text>
                      )}
                      {j.error && <s-text tone={j.status === "failed" ? "critical" : "neutral"}>{j.error}</s-text>}
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>{formatDate(j.createdAt)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
