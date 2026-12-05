import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { verifyToken } from "../lib/token.server";
import { escapeHtml } from "../lib/email.server";
import type { RequestProduct } from "../models/requests.server";
import { getSettings } from "../models/shop.server";

// GET /apps/brainbox/write?token=...&rating=5
// The "Write a review" page linked from review request emails. It is rendered
// as Liquid, so it appears inside the merchant's own theme (header, footer...).

// Liquid would evaluate {{ }} and {% %} in user data, so neutralise braces too.
const safe = (value: string) =>
  escapeHtml(value).replace(/\{/g, "&#123;").replace(/\}/g, "&#125;");

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { liquid } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop") ?? "";
  const rawToken = url.searchParams.get("token") ?? "";
  const token = verifyToken<{ r: string; p: string }>(rawToken);
  const preset = Math.min(5, Math.max(0, Number(url.searchParams.get("rating")) || 0));

  const req = token
    ? await db.reviewRequest.findFirst({ where: { id: token.r, shop } })
    : null;
  const product = req
    ? (JSON.parse(req.productIds) as RequestProduct[]).find((p) => p.id === token!.p)
    : undefined;

  if (!req || !product) {
    return liquid(
      `<div class="page-width" style="padding:48px 16px;text-align:center">
        <h1>This review link is no longer valid</h1>
        <p>You can still leave a review on the product page.</p>
      </div>`,
    );
  }

  const already = await db.review.findFirst({
    where: { shop, orderId: req.orderId, productId: product.id },
    select: { id: true },
  });
  const settings = await getSettings(shop);
  const star = safe(settings.starColor);

  if (already) {
    return liquid(
      `<div class="page-width" style="padding:48px 16px;text-align:center">
        <h1>Thanks, you've already reviewed ${safe(product.title)}</h1>
      </div>`,
    );
  }

  // DOM order 5..1 + row-reverse shows 1..5 and lets CSS ~ light lower stars.
  const stars = [5, 4, 3, 2, 1]
    .map(
      (n) =>
        `<label class="bb-w-star"><input type="radio" name="rating" value="${n}" ${n === preset ? "checked" : ""} required><span aria-hidden="true">&#9733;</span><span class="bb-sr">${n} star${n > 1 ? "s" : ""}</span></label>`,
    )
    .join("");

  return liquid(`
<style>
  .bb-write{max-width:620px;margin:0 auto;padding:40px 16px 64px}
  .bb-write h1{margin:0 0 6px}
  .bb-write form{display:grid;gap:14px;margin-top:20px}
  .bb-write label.bb-f{display:grid;gap:6px;font-weight:600}
  .bb-write input[type=text],.bb-write input[type=email],.bb-write textarea{font:inherit;padding:10px 12px;border:1px solid rgba(0,0,0,.25);border-radius:6px;width:100%;box-sizing:border-box;background:transparent;color:inherit}
  .bb-w-stars{display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:4px}
  .bb-w-star input{position:absolute;opacity:0}
  .bb-w-star span[aria-hidden]{font-size:38px;line-height:1;color:#ccc;cursor:pointer}
  .bb-w-stars .bb-w-star:has(input:checked) span[aria-hidden],
  .bb-w-stars .bb-w-star:has(input:checked) ~ .bb-w-star span[aria-hidden],
  .bb-w-stars .bb-w-star:hover span[aria-hidden],
  .bb-w-stars .bb-w-star:hover ~ .bb-w-star span[aria-hidden]{color:${star}}
  .bb-w-star input:focus-visible + span{outline:2px solid currentColor;outline-offset:2px}
  .bb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  .bb-write button{font:inherit;padding:12px 20px;border:0;border-radius:6px;background:#111;color:#fff;cursor:pointer}
  .bb-write .bb-msg{padding:12px;border-radius:6px}
  .bb-hp{position:absolute;left:-9999px}
</style>
<div class="bb-write">
  <h1>Review ${safe(product.title)}</h1>
  <p>Order ${safe(req.orderName)} &middot; your review will show a Verified buyer badge.</p>
  <form id="bb-write-form">
    <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;margin-bottom:6px">Your rating</legend><div class="bb-w-stars">${stars}</div></fieldset>
    <label class="bb-f">Title (optional)<input type="text" name="title" maxlength="150"></label>
    <label class="bb-f">Your review<textarea name="body" rows="5" maxlength="5000" required></textarea></label>
    <label class="bb-f">Your name<input type="text" name="name" maxlength="80" value="${safe(req.customerName)}" required></label>
    <label class="bb-f">Photos or videos (optional, up to 5)<input type="file" name="media" accept="image/*,video/mp4,video/quicktime,video/webm" multiple></label>
    <input class="bb-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <input type="hidden" name="token" value="${safe(rawToken)}">
    <input type="hidden" name="email" value="${safe(req.customerEmail)}">
    <button type="submit">Submit review</button>
    <div class="bb-msg" role="status" aria-live="polite"></div>
  </form>
</div>
<script>
(function(){
  var form=document.getElementById('bb-write-form');
  var msg=form.querySelector('.bb-msg');
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var btn=form.querySelector('button');btn.disabled=true;msg.textContent='Sending...';
    fetch('/apps/brainbox/submit',{method:'POST',body:new FormData(form)})
      .then(function(r){return r.json()})
      .then(function(d){
        if(d.ok){form.innerHTML='<h2>Thank you for your review!</h2><p>'+(d.status==='published'?'It is now live on our store.':'It will appear once it has been checked.')+'</p>'+(d.reward?'<p>Here is your thank-you discount code (we emailed it too):</p><p style="font-size:24px;font-weight:700;letter-spacing:2px">'+String(d.reward).replace(/[^A-Z0-9-]/g,'')+'</p>':'');}
        else{msg.textContent=d.error||'Something went wrong.';btn.disabled=false;}
      })
      .catch(function(){msg.textContent='Something went wrong. Please try again.';btn.disabled=false;});
  });
})();
</script>`);
};
