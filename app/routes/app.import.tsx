import { useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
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
import { applyFilters, detectSource, type ImportFilters } from "../lib/importers/types";
import { parseReviewsCsv, type CsvParseResult } from "../lib/importers/csv-formats";
import { Stage, type StageControls } from "../components/Stage";
import { useTilt } from "../components/useTilt";
import { numericId } from "../models/reviews.server";
import { formatDate } from "../components/ui";
import { Card, Empty, Icon, Stars, Tile, type IconName } from "../components/brand";
import { FREE_IMPORT_LIMIT, MARKETPLACE_IMPORTS_ENABLED, PRO_IMPORT_LIMIT, isPro } from "../lib/plans";
import { CSV_COLUMN_GUIDE } from "../lib/importers/csv-sample";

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
    pro: isPro(settings.plan),
    appUrl: process.env.SHOPIFY_APP_URL ?? "",
    // Chrome Web Store listing, once published. Until then the zip is installed by hand.
    storeUrl: MARKETPLACE_IMPORTS_ENABLED ? (process.env.CHROME_EXTENSION_URL ?? "") : "",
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

  if (!MARKETPLACE_IMPORTS_ENABLED && (intent === "link" || intent === "bulk" || intent === "extensionKey")) {
    return { ok: false, message: "Marketplace imports aren't available. Import a CSV export from your review app instead." };
  }

  const SAME_PRODUCT = "Confirm the reviews are for the same product you sell. Reviews of a different product can't be imported.";
  if ((intent === "link" || intent === "bulk") && form.get("sameProduct") !== "on") {
    return { ok: false, message: SAME_PRODUCT };
  }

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
const JOB_LABEL: Record<string, string> = { csv: "CSV file", extension: "Chrome extension", aliexpress: "AliExpress", amazon: "Amazon", temu: "Temu", other: "Store link" };
type Method = "csv" | "link" | "bulk" | "extension";

function FilterFields() {
  return (
    <s-stack direction="block" gap="base">
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">
        <s-select label="Minimum rating" name="minRating" value="1">
          <s-option value="1">All ratings</s-option>
          <s-option value="3">3 stars and up</s-option>
          <s-option value="4">4 stars and up</s-option>
          <s-option value="5">5 stars only</s-option>
        </s-select>
        <s-number-field label="Maximum reviews" name="maxReviews" defaultValue="200" min={1} max={2000} />
        <s-text-field label="Only these countries (optional)" name="countries" placeholder="US, GB, CA" details="Two-letter country codes" />
      </s-grid>
      <s-stack direction="inline" gap="large">
        <s-checkbox name="mediaOnly" label="Only reviews with photos or videos" />
        <s-checkbox name="withTextOnly" label="Skip reviews with no text" defaultChecked />
        <s-checkbox name="publish" label="Publish right away" defaultChecked />
      </s-stack>
    </s-stack>
  );
}

/**
 * The CSV importer. The chosen file is read in the browser first, with the same rules the
 * server uses, so the merchant sees their own reviews before anything is imported.
 */
function CsvImport({ busy, done, exporting, onSample }: { busy: boolean; done: boolean; exporting: boolean; onSample: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const [filters, setFilters] = useState({ minRating: 1, mediaOnly: false, withTextOnly: true });
  const input = useRef<HTMLInputElement>(null);
  const stage = useRef<StageControls | null>(null);
  const tilt = useTilt<HTMLDivElement>();
  const depth = useRef(0);

  const read = async (f: File | undefined) => {
    setParsed(null);
    setProblem("");
    setFile(f ?? null);
    if (!f) return;
    if (f.size > MAX_CSV_BYTES) return setProblem("This file is over 25 MB. Split it into smaller files.");
    const result = parseReviewsCsv(await f.text(), { skipUnpublished: true });
    if (!result.rows.length) return setProblem(result.errors[0] ?? "No reviews found in this file.");
    setParsed(result);
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (!f || !input.current) return;
    const list = new DataTransfer();
    list.items.add(f);
    input.current.files = list.files;
    void read(f);
  };

  const keep = useMemo(() => (parsed ? applyFilters(parsed.rows, filters) : []), [parsed, filters]);
  const printed = useMemo(
    () => keep.slice(0, 8).map((r, i) => ({ id: String(r.externalId ?? i), rating: r.rating, title: r.title ?? "", body: r.body.slice(0, 160), author: r.authorName ?? "Anonymous" })),
    [keep],
  );
  const photos = keep.filter((r) => r.media?.length).length;
  const average = keep.length ? keep.reduce((t, r) => t + r.rating, 0) / keep.length : 0;

  useEffect(() => {
    if (done) stage.current?.burst();
  }, [done]);

  return (
    <Form method="post" encType="multipart/form-data">
      <input type="hidden" name="intent" value="csv" />
      <Stage
        scene="vortex"
        floor
        className={`bb-import${over ? " is-over" : ""}${parsed ? " is-read" : ""}`}
        reviews={printed}
        level={parsed ? keep.length / parsed.rows.length : 1}
        gather={Boolean(parsed)}
        spin={over || busy}
        handle={stage}
        label="Import a CSV file"
      >
        <div
          className="bb-import__catch"
          onDragEnter={() => {
            depth.current++;
            setOver(true);
          }}
          onDragLeave={() => {
            if (--depth.current <= 0) setOver(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={drop}
        >
          <div className="bb-import__object" data-anchor="0" />
          <div className="bb-import__copy" data-quiet="">
            {parsed ? (
              <>
                <h2>
                  <span className="bb-num">{keep.length.toLocaleString()}</span> review{keep.length === 1 ? "" : "s"} ready
                </h2>
                <p>
                  {parsed.format === "Generic" ? "Read" : `Read as a ${parsed.format} export`} from {file?.name}.
                  {parsed.skipped ? ` ${parsed.skipped.toLocaleString()} row${parsed.skipped === 1 ? "" : "s"} had no rating, text or product.` : ""}
                  {parsed.hiddenInSource ? ` ${parsed.hiddenInSource.toLocaleString()} hidden in your old app.` : ""}
                </p>
              </>
            ) : (
              <>
                <h2>{over ? "Let go" : "Drop your old reviews in"}</h2>
                <p>{problem || "Exports from Judge.me, Loox, Yotpo, Stamped, Ali Reviews, Opinew and Shopify Product Reviews work as they are. Free and unlimited."}</p>
              </>
            )}
            <div className="bb-import__acts">
              {parsed && (
                <button type="submit" className="bb-round bb-round--go" disabled={busy || !keep.length}>
                  {busy ? "Importing…" : `Import ${keep.length.toLocaleString()} review${keep.length === 1 ? "" : "s"}`}
                </button>
              )}
              <label className={`bb-round ${parsed ? "bb-glass" : "bb-round--go"}`} data-glass={parsed ? "28" : undefined}>
                <Icon name="upload" size={18} /> {parsed ? "Another file" : "Choose a CSV file"}
                <input ref={input} type="file" name="file" accept=".csv,text/csv" onChange={(e) => void read(e.currentTarget.files?.[0])} />
              </label>
              {!parsed && (
                <button type="button" className="bb-glass bb-round" data-glass="28" disabled={exporting} onClick={onSample}>
                  Sample CSV
                </button>
              )}
            </div>
          </div>
          {parsed && (
            <div className="bb-import__stats">
              <div className="bb-glass" data-glass="16">
                <span className="bb-glass__label">Average rating</span>
                <b className="bb-num">{average.toFixed(1)}</b>
              </div>
              <div className="bb-glass" data-glass="16">
                <span className="bb-glass__label">With photos</span>
                <b className="bb-num">{photos.toLocaleString()}</b>
              </div>
            </div>
          )}
        </div>
      </Stage>

      <div className="bb-layout" style={{ marginTop: 16 }}>
        <div className="bb-col">
          {keep.length > 0 && (
            <Card title="How they'll look" sub="Your own reviews, as shoppers will see them.">
              <div className="bb-peek" ref={tilt}>
                {keep.slice(0, 3).map((r, i) => (
                  <article key={i} data-tilt="">
                    <Stars rating={r.rating} />
                    {r.title && <b>{r.title}</b>}
                    <p>{r.body}</p>
                    <span>{r.authorName}</span>
                  </article>
                ))}
              </div>
            </Card>
          )}
          <Card title="What to import">
            <s-stack direction="block" gap="base">
              <s-select label="Minimum rating" name="minRating" value={String(filters.minRating)} onChange={(e) => { const v = Number(e.currentTarget.value) || 1; setFilters((f) => ({ ...f, minRating: v })); }}>
                <s-option value="1">All ratings</s-option>
                <s-option value="3">3 stars and up</s-option>
                <s-option value="4">4 stars and up</s-option>
                <s-option value="5">5 stars only</s-option>
              </s-select>
              <s-checkbox name="mediaOnly" label="Only reviews with photos or videos" onChange={(e) => { const v = e.currentTarget.checked; setFilters((f) => ({ ...f, mediaOnly: v })); }} />
              <s-checkbox name="withTextOnly" label="Skip reviews with no text" defaultChecked onChange={(e) => { const v = e.currentTarget.checked; setFilters((f) => ({ ...f, withTextOnly: v })); }} />
              <s-checkbox name="publish" label="Publish right away" defaultChecked />
              <s-checkbox name="skipUnpublished" label="Skip reviews hidden in the old app" defaultChecked />
              <details className="bb-details">
                <summary>Column guide for your own CSV</summary>
                <div className="bb-table-wrap">
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>Column</th>
                        <th>Required</th>
                        <th>Example</th>
                        <th>Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {CSV_COLUMN_GUIDE.map((c) => (
                        <tr key={c.column}>
                          <td>
                            <code>{c.column}</code>
                          </td>
                          <td>{c.required}</td>
                          <td>{c.example}</td>
                          <td>{c.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </s-stack>
          </Card>
        </div>

        <Card title="Switching from Judge.me?" sub="About 5 minutes. Ratings, text, photos, dates and replies all come with you.">
          <ol className="bb-steps">
            <li>
              <span>
                <b>Export from Judge.me.</b> In Judge.me open Reviews and use Export to download a CSV.
              </span>
            </li>
            <li>
              <span>
                <b>Upload it here.</b> Reviews you already have are skipped, so importing twice is safe.
              </span>
            </li>
            <li>
              <span>
                <b>Add BrainBox to your theme</b> where the Judge.me blocks were, and turn on the app embed.
              </span>
            </li>
            <li>
              <span>
                <b>Remove Judge.me.</b> Your Google stars keep working: BrainBox writes Shopify&apos;s standard rating fields.
              </span>
            </li>
          </ol>
          <hr className="bb-divider" />
          <p className="bb-note">Loox, Yotpo, Stamped, Ali Reviews, Opinew and Shopify Product Reviews exports work the same way.</p>
        </Card>
      </div>
    </Form>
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
  const [method, setMethod] = useState<Method>("csv");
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


  const methods: Array<{ key: Method; icon: IconName; title: string; desc: string }> = [
    { key: "csv", icon: "file", title: "Another review app", desc: "CSV export from any review app" },
    // Marketplace imports are off (MARKETPLACE_IMPORTS_ENABLED in lib/plans.ts).
    ...(MARKETPLACE_IMPORTS_ENABLED
      ? [
          { key: "link" as Method, icon: "link" as IconName, title: "Marketplace link", desc: "Your supplier's AliExpress listing" },
          { key: "bulk" as Method, icon: "layout" as IconName, title: "Many links at once", desc: "Up to 200 products" },
        ]
      : []),
    // The Chrome extension option appears once it is published on the Chrome Web Store.
    ...(d.storeUrl
      ? [{ key: "extension" as Method, icon: "puzzle" as IconName, title: "Chrome extension", desc: "Import from the product page" }]
      : []),
  ];

  return (
    <s-page heading="Import & export" inlineSize="large">
      <s-button slot="secondary-actions" disabled={exporting} onClick={() => download("/app/export?type=reviews", "brainbox-reviews.csv")}>
        Export reviews
      </s-button>
      <s-button slot="secondary-actions" disabled={exporting} onClick={() => download("/app/export?type=questions", "brainbox-questions.csv")}>
        Export questions
      </s-button>
      <div className="bb-page">
        {methods.length > 1 && (<Card title="Import reviews" sub="Imported reviews keep their dates and photos, and are never marked as verified buyers.">
          <div className="bb-tiles" role="group" aria-label="Import method">
            {methods.map((m) => (
              <button key={m.key} type="button" className="bb-choice" aria-pressed={method === m.key} onClick={() => setMethod(m.key)}>
                <Tile name={m.icon} />
                <span>
                  <b>{m.title}</b>
                  <span>{m.desc}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>)}

        {result && "problems" in result && result.problems && result.problems.length > 0 && (
          <s-banner tone="warning" heading="Some rows or links were skipped">
            <s-unordered-list>
              {result.problems.map((p: string) => (
                <s-list-item key={p}>{p}</s-list-item>
              ))}
            </s-unordered-list>
          </s-banner>
        )}

        {method === "csv" && (
          <CsvImport
            // A finished import starts over with an empty drop zone.
            key={result?.ok ? d.jobs[0]?.id : "csv"}
            busy={busy && nav.formData?.get("intent") === "csv"}
            done={Boolean(result?.ok)}
            exporting={exporting}
            onSample={() => void download("/app/export?type=sample", "brainbox-reviews-sample.csv")}
          />
        )}

        {method === "link" && (
          <Card title="Import from a product link" sub="Your supplier's listing of the same product, for example on AliExpress." className="bb-fade">
            <Form method="post">
              <input type="hidden" name="intent" value="link" />
              <input type="hidden" name="productId" value={product?.id ?? ""} />
              <input type="hidden" name="productTitle" value={product?.title ?? ""} />
              <input type="hidden" name="productHandle" value={product?.handle ?? ""} />
              <s-stack direction="block" gap="base">
                <s-url-field label="Product link" name="url" placeholder="https://www.aliexpress.com/item/1005001234567890.html" />
                <s-stack direction="inline" gap="base" alignItems="center">
                  <s-button icon="product" onClick={pick}>
                    {product ? "Change product" : "Choose your product"}
                  </s-button>
                  {product ? <s-text>Reviews go to: {product.title}</s-text> : <s-text color="subdued">Which of your products gets these reviews?</s-text>}
                </s-stack>
                <s-checkbox
                  name="sameProduct"
                  label="These reviews are for the same product I sell"
                  details="Only import reviews of the identical item, for example from your supplier's listing. Shoppers see them as regular reviews without a Verified buyer badge."
                />
                <FilterFields />
                <s-text color="subdued">
                  {d.pro
                    ? `Up to ${PRO_IMPORT_LIMIT.toLocaleString("en-US")} reviews per import. `
                    : `Free plan: up to ${FREE_IMPORT_LIMIT} marketplace reviews per product (Pro: ${PRO_IMPORT_LIMIT.toLocaleString("en-US")}). `}
                  {d.storeUrl ? "If a marketplace blocks the import, use the Chrome extension." : ""}
                </s-text>
                <div>
                  <s-button type="submit" variant="primary" disabled={busy}>
                    Import reviews
                  </s-button>
                </div>
              </s-stack>
            </Form>
          </Card>
        )}

        {method === "bulk" && (
          <Card title="Import from many links" sub="Each line: a marketplace link, then your product's handle." className="bb-fade">
            <Form method="post">
              <input type="hidden" name="intent" value="bulk" />
              <s-stack direction="block" gap="base">
                <s-text-area
                  label="Links and handles"
                  name="lines"
                  rows={6}
                  placeholder={"https://www.aliexpress.com/item/1005001234567890.html, blue-hoodie\nhttps://www.amazon.com/dp/B0ABC12345, red-mug"}
                  details="The handle is the end of your product URL: yourstore.com/products/blue-hoodie is blue-hoodie. Up to 200 lines."
                />
                <s-checkbox
                  name="sameProduct"
                  label="All these reviews are for the same products I sell"
                  details="Only import reviews of the identical item, for example from your supplier's listing. Shoppers see them as regular reviews without a Verified buyer badge."
                />
                <FilterFields />
                <div>
                  <s-button type="submit" variant="primary" disabled={busy}>
                    Queue imports
                  </s-button>
                </div>
              </s-stack>
            </Form>
          </Card>
        )}

        {method === "extension" && d.storeUrl && (
          <Card title="BrainBox Chrome extension" sub="Imports from the product page open in your browser. Marketplaces often block servers, never your browser." className="bb-fade">
            <s-stack direction="block" gap="base">
              {d.storeUrl ? (
                <ol className="bb-steps">
                  <li>
                    <span>
                      <s-link href={d.storeUrl} target="_blank">
                        Add BrainBox Importer to Chrome
                      </s-link>{" "}
                      from the Chrome Web Store.
                    </span>
                  </li>
                  <li>
                    <span>
                      Open the extension and paste the connection key below.
                    </span>
                  </li>
                  <li>
                    <span>Open a product on AliExpress, Amazon or Temu and click Find reviews on this page.</span>
                  </li>
                </ol>
              ) : (
                <ol className="bb-steps">
                  <li>
                    <span>
                      <s-link href="/brainbox-extension.zip" target="_blank">
                        Download the extension
                      </s-link>{" "}
                      and unzip it.
                    </span>
                  </li>
                  <li>
                    <span>
                      In Chrome open <b>chrome://extensions</b>, turn on Developer mode, click Load unpacked and choose the folder.
                    </span>
                  </li>
                  <li>
                    <span>
                      Open the extension and paste the app address <b>{d.appUrl}</b> and the connection key below.
                    </span>
                  </li>
                  <li>
                    <span>Open a product on AliExpress, Amazon or Temu and click Find reviews on this page.</span>
                  </li>
                </ol>
              )}
              {result && "key" in result && result.key ? (
                <s-banner tone="success" heading="Your connection key (shown only once)">
                  <div className="bb-copy" style={{ marginTop: 6 }}>
                    <code>{result.key}</code>
                  </div>
                  <s-paragraph>Copy it into the extension now. Creating a new key disconnects the old one.</s-paragraph>
                </s-banner>
              ) : (
                d.keyHint && <s-text color="subdued">A key ending in …{d.keyHint} is active.</s-text>
              )}
              <Form method="post">
                <input type="hidden" name="intent" value="extensionKey" />
                <s-button type="submit" icon="key" disabled={busy}>
                  {d.keyHint ? "Create a new connection key" : "Create connection key"}
                </s-button>
              </Form>
            </s-stack>
          </Card>
        )}

        <s-section padding="none" heading="Import history">
          {d.jobs.length === 0 ? (
            <Empty icon="upload" title="No imports yet">
              <p>Your imports and their results show up here.</p>
            </Empty>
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
                        <s-text>{JOB_LABEL[j.type] ?? j.type}</s-text>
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
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
