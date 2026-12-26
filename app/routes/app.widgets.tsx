import { useEffect, useMemo, useRef, useState } from "react";
import { useLayout } from "../components/useLayout";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getSettings } from "../models/shop.server";
import { previewFeed, previewStrings, readLook, saveLook } from "../models/widgets.server";
import { recentProductHandles } from "../lib/products.server";
import { noteApp } from "../models/visits.server";
import { DEFAULT_LOOK, LOOKS, LOOK_INFO, isLook, type Look } from "../lib/looks";
import { emptyFeed, exampleFeed, type PreviewFeed, type Scene, type Tone } from "../lib/widget-preview";
import { Icon } from "../components/brand";
import { LookStage, type Device } from "../components/LookStage";
import { WidgetFrame } from "../components/WidgetFrame";
import { WidgetMap, type Spot } from "../components/WidgetMap";
import { useThemeStatus } from "../components/useThemeStatus";
import { useTilt } from "../components/useTilt";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const settings = await getSettings(shop);
  const [saved, feed, [recent]] = await Promise.all([readLook(admin), previewFeed(shop, admin, settings), recentProductHandles(admin, 1)]);

  const apiKey = process.env.SHOPIFY_API_KEY ?? "";
  const editor = `https://${shop}/admin/themes/current/editor`;
  // The editor can only open the product template on a real product (same links as on Home).
  const handle = recent ?? null;
  const onProduct = `${editor}?template=product${handle ? `&previewPath=${encodeURIComponent(`/products/${handle}`)}` : ""}`;
  const block = (name: string) => `&addAppBlockId=${apiKey}/${name}`;
  const embed = `${onProduct}&context=apps`;

  return {
    saved: { ok: saved.ok, look: saved.look },
    feed,
    strings: previewStrings,
    storeUrl: `https://${shop}${feed.product?.handle ? `/products/${feed.product.handle}` : ""}`,
    addProduct: handle ? null : `https://admin.shopify.com/store/${shop.replace(".myshopify.com", "")}/products/new`,
    links: {
      "star-rating": { add: `${onProduct}${block("star-rating")}&target=mainSection`, edit: onProduct },
      "product-reviews": { add: `${onProduct}${block("product-reviews")}&target=newAppsSection`, edit: onProduct },
      questions: { add: `${onProduct}${block("questions")}&target=newAppsSection`, edit: onProduct },
      "reviews-carousel": { add: `${editor}?template=index${block("reviews-carousel")}&target=newAppsSection`, edit: `${editor}?template=index` },
      "trust-badge": { add: `${editor}?template=index${block("trust-badge")}&target=newAppsSection`, edit: `${editor}?template=index` },
      "all-reviews": { add: `${editor}?template=page${block("all-reviews")}&target=newAppsSection`, edit: `${editor}?template=page` },
      "brainbox-core": { add: `${embed}&activateAppId=${apiKey}/brainbox-core`, edit: embed },
    } as Record<string, { add: string; edit: string }>,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const look = (await request.formData()).get("look");
  const saved = await saveLook(admin, look);
  if (saved.ok && isLook(look)) noteApp(session.shop, "look", LOOK_INFO[look].name);
  return saved;
};

const SPOTS: Record<string, { name: string; line: string }> = {
  "star-rating": { name: "Star rating", line: "Stars and the review count, under the product title." },
  "product-reviews": { name: "Product reviews", line: "The rating summary, photos, every review and the review form." },
  questions: { name: "Questions & answers", line: "Shoppers ask, you answer once, everyone can read it." },
  "reviews-carousel": { name: "Reviews carousel", line: "Your best reviews, one after another." },
  "trust-badge": { name: "Trust badge", line: "Your store's rating in one small piece. Also fits a footer or cart." },
  "all-reviews": { name: "All reviews", line: "Every review in your store. It shows on all pages that use the same template, so give your reviews page its own." },
  "brainbox-core": { name: "App embed", line: "Star ratings for Google results, and a reviews tab on the edge of every page if you turn it on." },
};

function Pick<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Array<[T, string]>; onPick: (v: T) => void }) {
  return (
    <div className="bb-switch" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export default function WidgetsPage() {
  const d = useLoaderData<typeof loader>();
  const shopify = useAppBridge();
  const theme = useThemeStatus();
  const fetcher = useFetcher<typeof action>();

  // Until a look is saved, the theme blocks use the default one.
  const live: Look | null = d.saved.ok ? (d.saved.look ?? DEFAULT_LOOK) : null;
  const [picked, setPicked] = useState<Look>(live ?? DEFAULT_LOOK);
  const [undo, setUndo] = useState<Look | null>(null);
  const [scene, setScene] = useState<Scene>("product");
  const [tone, setTone] = useState<Tone>("light");
  const [device, setDevice] = useState<Device>("desktop");
  const [today, setToday] = useState(false);
  const saving = fetcher.state !== "idle";
  const goal = String(fetcher.formData?.get("look") ?? "");

  // A desktop page is too small to read on a phone screen, so start with the phone preview there.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 700px)").matches) return;
    const id = requestAnimationFrame(() => setDevice("phone"));
    return () => cancelAnimationFrame(id);
  }, []);

  // Saving a look loads this page's data again. The same reviews must not reload the preview.
  const reviews = JSON.stringify(d.feed);
  const own = useMemo(() => JSON.parse(reviews) as PreviewFeed, [reviews]);
  const none = own.store.summary.count === 0;
  const feed = useMemo(() => (none ? (today ? emptyFeed(own) : exampleFeed(own)) : own), [own, none, today]);
  // The seal is on the stage, where its size is real. In a cropped sample it would only be a smudge.
  const sample = useMemo(() => {
    const f = none ? exampleFeed(own) : own;
    return { ...f, config: { ...f.config, watermark: false } };
  }, [own, none]);

  const apply = (look: Look, from: Look | null) => {
    setUndo(from);
    void fetcher.submit({ look }, { method: "post" });
  };
  const told = useRef<unknown>(null);
  useEffect(() => {
    if (saving || !fetcher.data || told.current === fetcher.data) return;
    told.current = fetcher.data;
    if (fetcher.data.ok) shopify.toast.show(live ? `${LOOK_INFO[live].name} is live` : "Look saved");
    else shopify.toast.show(fetcher.data.message ?? "The look wasn't saved", { isError: true });
  }, [saving, fetcher.data, shopify, live]);

  // The Live tag moves from the old sample to the new one.
  const tag = useRef<HTMLSpanElement>(null);
  const rack = useTilt<HTMLDivElement>(5);
  const was = useRef<{ x: number; y: number } | null>(null);
  useLayout(() => {
    if (!tag.current || !rack.current) return;
    const [to, box] = [tag.current.getBoundingClientRect(), rack.current.getBoundingClientRect()];
    const from = was.current;
    was.current = { x: to.left - box.left, y: to.top - box.top };
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [x, y] = [from.x - was.current.x, from.y - was.current.y];
    tag.current.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(0.3, 1.3, 0.5, 1)" });
  }, [live, rack]);

  const trying = live !== null && picked !== live;
  const done = Boolean(!saving && fetcher.data?.ok && undo && live === picked && undo !== live);
  const placed = Object.entries(theme.active).some(([handle, on]) => on && handle !== "brainbox-core");
  const nowhere = !theme.loading && !theme.unavailable && !placed;
  const spots = Object.fromEntries(Object.entries(SPOTS).map(([h, s]) => [h, { handle: h, ...s, ...d.links[h] }])) as Record<string, Spot>;

  return (
    <s-page heading="Widgets" inlineSize="large">
      <div className="bb-page">
        <section className="bb-card bb-card--flush bb-studio">
          <div className="bb-studio__top">
            <Pick label="Page" value={scene} onPick={setScene} options={[["product", "Product page"], ["home", "Home page"]]} />
            <div className="bb-studio__view">
              {none && <Pick label="Content" value={today ? "today" : "example"} onPick={(v) => setToday(v === "today")} options={[["example", "Example"], ["today", "As it is today"]]} />}
              <Pick label="Store background" value={tone} onPick={setTone} options={[["light", "Light store"], ["dark", "Dark store"]]} />
              <Pick label="Screen" value={device} onPick={setDevice} options={[["desktop", "Desktop"], ["phone", "Phone"]]} />
            </div>
          </div>

          {none && (
            <p className="bb-studio__none">
              {today
                ? "You have no published reviews yet. This is what shoppers see now: an invitation to write the first one. The four samples use example shapes."
                : "You have no published reviews yet, so this page uses example shapes. On your store nothing is made up: shoppers see an invitation to write the first review."}{" "}
              <s-link href="/app/import">Import reviews</s-link>
            </p>
          )}

          <div className="bb-studio__main">
            <LookStage look={picked} tone={tone} scene={scene} device={device} feed={feed} live={live} strings={d.strings} />

            <div className="bb-rack" ref={rack} role="group" aria-label="Looks" data-tone={tone}>
              {LOOKS.map((look) => (
                <div key={look} className={`bb-sample bb-sample--${look}${picked === look ? " is-picked" : ""}`}>
                  <div className="bb-sample__slot">
                    <div className="bb-sample__lift" data-tilt="">
                      <div className="bb-sample__face" aria-hidden="true" {...{ inert: "" }}>
                        <Swatch key={tone + none} page={{ scene: "sample", look, tone, feed: sample, strings: d.strings }} />
                      </div>
                      <button type="button" className="bb-sample__hit" aria-pressed={picked === look} aria-labelledby={`look-${look}`} onClick={() => setPicked(look)} />
                    </div>
                  </div>
                  <div className="bb-sample__label" id={`look-${look}`}>
                    <b>{LOOK_INFO[look].name}</b>
                    {live === look && (
                      <span className="bb-live" ref={tag}>
                        Live
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={`bb-verdict${trying ? " is-trying" : ""}`}>
            <div aria-live="polite">
              {live === null ? (
                <>
                  <b>We couldn&apos;t read which look is live</b>
                  <p>Shopify didn&apos;t answer. Your store is unchanged. Reload this page to try again.</p>
                </>
              ) : trying ? (
                <>
                  <b>You&apos;re trying {LOOK_INFO[picked].name}</b>
                  <p>
                    {LOOK_INFO[picked].line}. Only you can see this. Your store still uses {LOOK_INFO[live].name}.
                  </p>
                </>
              ) : done ? (
                <>
                  <b>{LOOK_INFO[live].name} is live on your store</b>
                  <p>
                    Your widgets changed from {LOOK_INFO[undo!].name} to {LOOK_INFO[live].name}.{nowhere ? " Shoppers will see it once a widget is on your theme." : ""}
                  </p>
                </>
              ) : (
                <>
                  <b>{LOOK_INFO[live].name} is live on your store</b>
                  <p>{nowhere ? "No widget is on your theme yet. Add one below and shoppers will see it." : `${d.saved.look ? "" : "It's the look every store starts with. "}Pick another to try it here. Your store doesn't change until you say so.`}</p>
                </>
              )}
            </div>
            <div className="bb-verdict__acts">
              {d.saved.ok && !d.saved.look && !trying && (
                <button type="button" className="bb-btn" onClick={() => apply(picked, null)} disabled={saving}>
                  {saving ? "Saving" : `Keep ${LOOK_INFO[picked].name}`}
                </button>
              )}
              {trying && (
                <>
                  <button type="button" className="bb-btn" onClick={() => setPicked(live)} disabled={saving}>
                    Back to {LOOK_INFO[live].name}
                  </button>
                  <button type="button" className="bb-btn bb-btn--dark" onClick={() => apply(picked, live)} disabled={saving}>
                    {saving && isLook(goal) ? "Saving" : `Use ${LOOK_INFO[picked].name} on my store`}
                  </button>
                </>
              )}
              {done && (
                <>
                  <button
                    type="button"
                    className="bb-btn"
                    onClick={() => {
                      setPicked(undo!);
                      apply(undo!, live);
                    }}
                  >
                    Undo, go back to {LOOK_INFO[undo!].name}
                  </button>
                  <a className="bb-btn" href={d.storeUrl} target="_blank" rel="noreferrer">
                    View store <Icon name="external" size={15} />
                  </a>
                </>
              )}
            </div>
          </div>
        </section>
        <p className="bb-note bb-studio__fine">
          The look applies to every widget whose Look setting is &quot;Same as the BrainBox app&quot;. A widget with its own look in the theme editor keeps it. Colors and corners are set there too; this preview uses their defaults.
        </p>

        <section className="bb-where">
          <div className="bb-where__head">
            <div>
              <h2 className="bb-card__title">Where your widgets go</h2>
              <p className="bb-card__sub">
                {theme.loading
                  ? "Checking your published theme"
                  : theme.unavailable
                    ? "We couldn't check your theme, so this doesn't show what is already on it."
                    : "Add opens your theme editor with the widget in place. Save there and come back."}
              </p>
            </div>
            <button type="button" className="bb-link" onClick={() => void theme.refresh()} disabled={theme.loading}>
              <Icon name="refresh" size={14} /> Check again
            </button>
          </div>
          {d.addProduct && (
            <p className="bb-studio__none">
              Widgets on product pages need a product to show up on.{" "}
              <a href={d.addProduct} target="_blank" rel="noreferrer">
                Add your first product
              </a>
            </p>
          )}
          <WidgetMap look={picked} spots={spots} active={theme.active} loading={theme.loading} unavailable={theme.unavailable} />
        </section>
      </div>
    </s-page>
  );
}

const SAMPLE_WIDTH = 420;

/** A sample is the top of a live reviews widget: the store's rating, made of that look's material. */
function Swatch({ page }: { page: Parameters<typeof WidgetFrame>[0]["page"] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [up, setUp] = useState(false);
  useLayout(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = size.w / SAMPLE_WIDTH;
  return (
    <div ref={box} className={`bb-swatch${up ? " is-up" : ""}`}>
      {size.w > 0 && <WidgetFrame page={page} title={LOOK_INFO[page.look].name} width={SAMPLE_WIDTH} height={size.h / scale} scale={scale} onReady={() => setUp(true)} />}
    </div>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
