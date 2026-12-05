/* BrainBox importer service worker: collects reviews from the active tab and
 * sends them to the merchant's BrainBox app. Work continues if the popup closes;
 * the latest result per tab is kept in chrome.storage.session. */
const DEFAULT_APP_URL = "https://app.reviews.brainboxecomlab.com";

async function config() {
  const { appUrl, key } = await chrome.storage.local.get(["appUrl", "key"]);
  return { appUrl: (appUrl || DEFAULT_APP_URL).replace(/\/+$/, ""), key: key || "" };
}

async function app(path, init = {}) {
  const { appUrl, key } = await config();
  if (!key) throw new Error("Connect the extension to your store first.");
  const res = await fetch(appUrl + path, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok || data.ok === false) throw new Error(data.error || `The app returned ${res.status}`);
  return data;
}

const setState = (tabId, state) => chrome.storage.session.set({ [`tab:${tabId}`]: { ...state, at: Date.now() } });

// ------------------------------------------------------------- AliExpress
function aliProductId(url) {
  return (url.match(/\/item\/(?:[^/]*\/)?(\d{6,})\.html/) || url.match(/productId=(\d{6,})/) || [])[1] || null;
}

async function aliexpress(url, maxReviews, tabId) {
  const id = aliProductId(url);
  if (!id) throw new Error("Open an AliExpress product page (…/item/123456.html).");
  const out = [];
  for (let page = 1; page <= 100 && out.length < maxReviews; page++) {
    const res = await fetch(
      `https://feedback.aliexpress.com/pc/searchEvaluation.do?productId=${id}&lang=en_US&country=US&page=${page}&pageSize=20&filter=all&sort=complex_default`,
      { credentials: "include" },
    );
    if (!res.ok) throw new Error(`AliExpress returned ${res.status}. Refresh the page and try again.`);
    let json;
    try {
      json = await res.json();
    } catch {
      throw new Error("AliExpress asked for a captcha. Solve it on the page, then try again.");
    }
    const list = json?.data?.evaViewList || [];
    if (!list.length) break;
    for (const r of list) {
      out.push({
        externalId: r.evaluationId ? String(r.evaluationId) : null,
        rating: Math.round((Number(r.buyerEval) || 0) / 20),
        body: (r.buyerTranslationFeedback || r.buyerFeedback || "").trim(),
        authorName: (r.buyerName || "AliExpress buyer").trim(),
        authorCountry: r.buyerCountry ? String(r.buyerCountry).toUpperCase() : null,
        createdAt: r.evalDate || null,
        media: (r.images || []).filter(Boolean).slice(0, 10).map((u) => ({ url: u.startsWith("//") ? "https:" + u : u, type: "image" })),
      });
    }
    await setState(tabId, { status: "scanning", found: out.length });
    if (json?.data?.totalPage && page >= json.data.totalPage) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  return out;
}

// ----------------------------------------------------------------- scan
async function scan(tab, maxReviews) {
  await setState(tab.id, { status: "scanning", found: 0 });
  try {
    let result;
    if (/(^|\.)aliexpress\.[a-z.]+$/.test(new URL(tab.url).hostname)) {
      const reviews = await aliexpress(tab.url, maxReviews, tab.id);
      result = { site: "aliexpress", title: tab.title, reviews, note: "" };
    } else {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extractors.js"], world: "MAIN" });
      const [{ result: r }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: "MAIN",
        func: (pages) => window.__bbExtract(pages),
        args: [Math.min(50, Math.ceil(maxReviews / 10))],
      });
      result = r;
    }
    result.reviews = (result.reviews || []).slice(0, maxReviews);
    await setState(tab.id, { status: "scanned", pageUrl: tab.url, ...result });
    return { ok: true, ...result };
  } catch (error) {
    await setState(tab.id, { status: "error", error: error.message });
    return { ok: false, error: error.message };
  }
}

async function importReviews(tabId, productId, filters) {
  const key = `tab:${tabId}`;
  const state = (await chrome.storage.session.get(key))[key];
  if (!state?.reviews?.length) return { ok: false, error: "Scan the page first." };
  await setState(tabId, { ...state, status: "importing" });
  try {
    const data = await app("/api/extension/import", {
      method: "POST",
      body: JSON.stringify({ pageUrl: state.pageUrl, productId, reviews: state.reviews, filters }),
    });
    await setState(tabId, { ...state, status: "imported", result: data });
    return data;
  } catch (error) {
    await setState(tabId, { ...state, status: "scanned", error: error.message });
    return { ok: false, error: error.message };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      switch (msg.type) {
        case "ping":
          return reply(await app("/api/extension/ping"));
        case "products":
          return reply(await app(`/api/extension/products?q=${encodeURIComponent(msg.q || "")}`));
        case "scan":
          return reply(await scan(msg.tab, msg.max || 300));
        case "import":
          return reply(await importReviews(msg.tabId, msg.productId, msg.filters));
        default:
          return reply({ ok: false, error: "Unknown message" });
      }
    } catch (error) {
      reply({ ok: false, error: error.message });
    }
  })();
  return true; // async reply
});
