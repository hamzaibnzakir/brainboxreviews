const DEFAULT_APP_URL = "https://app.reviews.brainboxecomlab.com";
const $ = (id) => document.getElementById(id);
let tab = null;
let product = null;

const send = (msg) => chrome.runtime.sendMessage(msg);
function show(id, on) {
  $(id).hidden = !on;
}
function message(id, text, kind) {
  $(id).textContent = text || "";
  $(id).className = "msg" + (kind ? " " + kind : "");
}

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const { appUrl, key } = await chrome.storage.local.get(["appUrl", "key"]);
  $("appUrl").value = appUrl || DEFAULT_APP_URL;
  if (!key) return showConnect();
  const ping = await send({ type: "ping" });
  if (!ping?.ok) {
    showConnect();
    message("connectMsg", ping?.error || "Could not reach your store.", "err");
    return;
  }
  $("shopName").textContent = ping.shopName;
  show("connect", false);
  show("main", true);
  describePage();
  restore();
}

function showConnect() {
  show("main", false);
  show("connect", true);
}

function describePage() {
  let host = "";
  try {
    host = new URL(tab.url).hostname;
  } catch {
    /* chrome:// pages */
  }
  const site = /aliexpress\./.test(host) ? "AliExpress" : /amazon\./.test(host) ? "Amazon" : /temu\.com$/.test(host) ? "Temu" : host;
  if (!/^https?:/.test(tab.url || "")) {
    $("pageInfo").textContent = "Open a product page on AliExpress, Amazon, Temu or any store, then click the extension again.";
    $("scan").disabled = true;
  } else {
    $("pageInfo").textContent = `Page: ${site}`;
  }
}

async function restore() {
  const key = `tab:${tab.id}`;
  const state = (await chrome.storage.session.get(key))[key];
  if (!state) return;
  if (state.status === "scanning") message("msg", `Still collecting… ${state.found || 0} reviews so far. Reopen this popup in a moment.`);
  if (state.reviews) renderFound(state);
  if (state.status === "imported" && state.result) renderImported(state.result);
  if (state.status === "error") message("msg", state.error, "err");
}

function renderFound(r) {
  const n = r.reviews.length;
  const withMedia = r.reviews.filter((x) => x.media && x.media.length).length;
  $("foundText").textContent = n
    ? `Found ${n} review${n === 1 ? "" : "s"} (${withMedia} with photos/videos).`
    : "No reviews found on this page.";
  $("note").textContent = r.note || "";
  show("note", !!r.note);
  show("found", n > 0);
  if (!$("search").value && r.title) $("search").value = r.title.split(/[|\-–,(]/)[0].trim().split(/\s+/).slice(0, 3).join(" ");
  if (n) searchProducts();
}

function renderImported(result) {
  message("msg", `Imported ${result.imported} reviews to “${result.product}”. ${result.skipped} skipped (filtered out or already imported).`, "ok");
}

$("gear").addEventListener("click", showConnect);

$("save").addEventListener("click", async () => {
  const appUrl = ($("appUrl").value || DEFAULT_APP_URL).trim().replace(/\/+$/, "");
  const key = $("key").value.trim();
  if (!/^https:\/\//.test(appUrl)) return message("connectMsg", "The app address must start with https://", "err");
  if (!key.startsWith("bbx_")) return message("connectMsg", "Paste the connection key from BrainBox (starts with bbx_).", "err");
  if (!appUrl.startsWith(DEFAULT_APP_URL)) {
    const granted = await chrome.permissions.request({ origins: [appUrl + "/*"] });
    if (!granted) return message("connectMsg", "Permission to reach your app was not granted.", "err");
  }
  await chrome.storage.local.set({ appUrl, key });
  message("connectMsg", "Connecting…");
  init();
});

$("scan").addEventListener("click", async () => {
  const max = Math.min(2000, Math.max(1, Number($("max").value) || 300));
  if (!/aliexpress\./.test(new URL(tab.url).hostname)) {
    // Reading other sites' pages needs access to that site.
    const origin = new URL(tab.url).origin + "/*";
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (!has && !(await chrome.permissions.request({ origins: [origin] }))) {
      return message("msg", "Permission to read this page was not granted.", "err");
    }
  }
  $("scan").disabled = true;
  message("msg", "Collecting reviews… this can take a minute for big products.");
  const res = await send({ type: "scan", tab: { id: tab.id, url: tab.url, title: tab.title }, max });
  $("scan").disabled = false;
  if (!res?.ok) return message("msg", res?.error || "Could not read this page.", "err");
  message("msg", "");
  renderFound(res);
});

let searchTimer;
$("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(searchProducts, 300);
});

async function searchProducts() {
  const res = await send({ type: "products", q: $("search").value.trim() });
  const ul = $("results");
  ul.textContent = "";
  if (!res?.ok) return message("msg", res?.error || "Product search failed", "err");
  if (!res.products.length) {
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No matching products. Try another word.";
    ul.appendChild(li);
  }
  for (const p of res.products) {
    const li = document.createElement("li");
    const b = document.createElement("button");
    if (p.image) {
      const img = document.createElement("img");
      img.src = p.image;
      img.alt = "";
      b.appendChild(img);
    }
    b.appendChild(document.createTextNode(p.title));
    b.addEventListener("click", () => {
      product = p;
      $("chosen").textContent = `Reviews go to: ${p.title}`;
      show("chosen", true);
      $("import").disabled = false;
    });
    li.appendChild(b);
    ul.appendChild(li);
  }
}

$("import").addEventListener("click", async () => {
  if (!product) return;
  if (!$("sameProduct").checked) return message("msg", "Confirm the reviews are for the same product you sell.", "err");
  $("import").disabled = true;
  message("msg", "Importing…");
  const filters = {
    minRating: Number($("minRating").value),
    mediaOnly: $("mediaOnly").checked,
    withTextOnly: $("textOnly").checked,
    countries: $("countries").value.split(/[\s,]+/).map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)),
    publish: $("publish").checked,
    sameProduct: true,
  };
  const res = await send({ type: "import", tabId: tab.id, productId: product.id, filters });
  $("import").disabled = false;
  if (!res?.ok) return message("msg", res?.error || "Import failed", "err");
  renderImported(res);
});

init();
