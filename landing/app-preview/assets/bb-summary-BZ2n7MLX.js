const v=a=>new URL(`/app-preview/shots/${a}.webp`,document.baseURI).href;const t="Dusk Mug",l="Linen Apron",r="Cedar Candle",c="Oak Board",k=[[5,"Bought it twice","One for home and one for my desk at work. The colour is even deeper in person, and it survives the office dishwasher.","Tunde A.",t,["pair","window"]],[5,"Morning coffee, sorted","Good weight, comfortable handle. It keeps coffee warm long enough for me to forget about it and still come back to something drinkable.","Lena P.",t,["window"]],[3,"Nice mug, dented box","The mug itself is fine but the box was crushed on one side. I was going to give it as a gift, so that was a bit awkward.","Brian S.",t],[5,"Lives next to my book","I read most nights and this has become part of the routine.","Aisha K.",t,["night"]],[2,"Too long for me","I'm 160 cm and had to fold the top over twice. The fabric is lovely though, I just wish there was a shorter size.","Sofia M.",l]],h=[[5,"Exactly as pictured","Arrived two days early and looks just like the photos.","Marco R.",t,["product"]],[4,"Darker than on screen","Still really like it. Just know it's a proper deep violet.","Yuki O.",t,void 0,"Thanks Yuki. That's fair, we've added a daylight photo to the page."],[5,"Great pockets","Deep enough for a phone and a tea towel, which is all I ever wanted from an apron.","Hana S.",l],[5,"Smells like a forest","Burns evenly and lasted me about six weeks of evenings.","Jonas V.",r],[5,"","Got it as a gift for my sister and she asked where it was from. Ordering another.","Ngozi E.",t,["pair"]],[4,"Solid board","Heavy in a good way. Needs oiling more often than I expected.","Paul D.",c],[5,"Second candle already","The scent is there without taking over the room.","Mei L.",r],[3,"Subtle","Nice scent but too light for a big living room.","Oskar N.",r,void 0,"Thank you Oskar. For bigger rooms the large size works better."],[5,"Washes well","Been through the machine ten times and it keeps getting softer.","Priya T.",l],[5,"Lovely thing","You can tell somebody cared about how the handle feels.","Dele O.",t,["night"]],[4,"Good value","Runs slightly small but the quality is there.","Kim L.",l],[5,"Kitchen favourite","Everyone who comes over picks it up and asks about it.","Clara W.",c]];let p=0;const m=(a,o,s)=>({id:`r${p++}`,rating:a[0],title:a[1],body:a[2],author:a[3],product:a[4],photos:(a[5]??[]).map(v),reply:a[6]??null,status:o,featured:p%17===0,verified:p%6!==0,source:p%6===0?"CSV":p%3?"Review request email":"Website",createdAt:new Date(Date.now()-s).toISOString()}),d=a=>new Date(Date.now()-a*36e5).toISOString(),w=()=>[{id:"k1",body:"Is the glaze safe for the dishwasher, or should I wash it by hand?",answer:null,asker:"Maya R.",email:"maya@example.com",product:t,status:"pending",createdAt:d(3)},{id:"k2",body:"How long is the apron from the neck to the hem?",answer:null,asker:"Tom B.",email:null,product:l,status:"pending",createdAt:d(20)},{id:"k3",body:"Does the scent fill a larger room, about 30 square metres?",answer:null,asker:"Ines F.",email:"ines@example.com",product:r,status:"published",createdAt:d(50)},{id:"k4",body:"What oil do you recommend for the board?",answer:"Any food-safe mineral oil works. Once a month is enough, a little more often in winter.",asker:"Paul D.",email:null,product:c,status:"published",createdAt:d(130)},{id:"k5",body:"Do you ship the candle in summer?",answer:"Yes. From June to August it travels with a cool pack.",asker:"Lena P.",email:null,product:r,status:"published",createdAt:d(300)},{id:"k6",body:"asdf",answer:null,asker:"x",email:null,product:t,status:"rejected",createdAt:d(320)}],g=[["1",t],["2","Dawn Mug"],["3","Midnight Mug"],["4",l],["5",r],["6",c]].map(([a,o])=>({id:a,title:o,handle:o.toLowerCase().replace(/ /g,"-")})),S=()=>g.slice(0,3).map(a=>({...a,id:`gid://shopify/Product/${a.id}`})),y={shopName:"Dusk & Co",shopEmail:"hello@duskandco.example",currencyCode:"USD",autoPublish:!0,autoPublishMinRating:4,profanityFilter:!0,requestsEnabled:!0,requestDelayDays:7,reminderEnabled:!0,reminderDelayDays:7,emailSenderName:"",emailReplyTo:"",emailSubject:"How did you like your order from {shop_name}?",emailHeading:"We'd love your feedback",emailBody:"Hi {customer_name}, thanks for shopping with {shop_name}! Could you take a moment to review what you bought? It really helps us and other shoppers.",alertsEnabled:!0,alertEmail:"",alertMaxRating:3,alertOnQuestion:!0,qaEnabled:!0,qaAutoPublish:!1,starColor:"#FFB400",accentColor:"#111111",widgetHeading:"Customer Reviews",reviewsPerPage:5,checkoutPrompt:!0,aiSummaries:!0},u={settings:{...y},qs:w(),groups:[],ints:{feed:null,klaviyo:!1,channel:"brainbox",webhook:""},get questions(){return this.qs.filter(a=>!a.answer&&a.status!=="rejected").length},reviews:[],plan:"free",look:null,theme:[],sent:212,scheduled:18,today:12,jobs:[],requests:[]};function x(a){if(p=0,!a)Object.assign(u,{reviews:[],theme:["brainbox-core"],sent:0,scheduled:0,today:0,jobs:[],requests:[],qs:[],groups:[],ints:{feed:null,klaviyo:!1,channel:"brainbox",webhook:""}});else{const o=Array.from({length:128},(s,n)=>m(h[n*7%h.length],"published",(n*.72+1.1+Math.sin(n*1.9)*.9)*864e5));Object.assign(u,{reviews:[...k.map((s,n)=>m(s,"pending",(n*.8+.02)*864e5)),...o].sort((s,n)=>s.createdAt<n.createdAt?1:-1),theme:["brainbox-core","product-reviews","star-rating"],sent:212,scheduled:18,today:12,qs:w(),groups:[{id:"g1",name:"Evening mugs",products:g.slice(0,3),reviews:64},{id:"g2",name:"Kitchen set",products:[g[3],g[5]],reviews:31}],ints:{feed:{url:"https://example.com/feed/8f2c.xml",reviews:128},klaviyo:!0,channel:"brainbox",webhook:""},jobs:[{id:"j1",type:"csv",status:"done",product:null,url:null,imported:96,skipped:4,total:100,error:null,createdAt:new Date(Date.now()-41*864e5).toISOString()}],requests:["scheduled","scheduled","sent","completed","sent","completed","completed","sent","skipped","completed","sent","completed"].map((s,n)=>({id:`q${n}`,order:`#${1284-n}`,customer:["Tunde A.","Lena P.","Sofia M.","Aisha K.","Paul D.","Hana S."][n%6],email:"",products:[t,l,r,c][n%4],status:s,sendAt:new Date(Date.now()+(3-n)*864e5).toISOString(),sentAt:n<2?null:new Date(Date.now()-n*864e5).toISOString(),error:null}))})}}const f=[[5,"Even better in person","The photos don't do the glaze justice. Very happy with it.","Ifeoma C.",t,["window"]],[5,"Fast and well packed","Came in a proper box with no plastic at all.","Luca B.",r],[4,"Beautiful board","Smaller than I pictured but beautifully finished.","Anna K.",c]],B=a=>{const o=m(f[a%f.length],"published",0);o.id=`new${Date.now()}`,u.reviews.unshift(o)};x(!0);const j=new Date(Date.now()-9*864e5).toISOString();function q(){const a=u.reviews.filter(e=>e.status==="published").map((e,b)=>({id:e.id,rating:e.rating,title:e.title||null,body:e.body,author:e.author,country:null,verified:e.verified,featured:e.featured,reply:e.reply,helpful:b*5%9,answers:{},productTitle:e.product,productHandle:e.product.toLowerCase().replace(/\W+/g,"-"),createdAt:e.createdAt,media:e.photos.map(i=>({type:"image",url:i,thumb:null}))})),o=e=>{const b={1:0,2:0,3:0,4:0,5:0};return e.forEach(i=>b[i.rating]++),{count:e.length,average:e.length?Math.round(e.reduce((i,_)=>i+_.rating,0)/e.length*10)/10:0,distribution:b,verifiedPercent:e.length?Math.round(e.filter(i=>i.verified).length/e.length*100):0}},s=a.filter(e=>e.productTitle===t),n=a.filter(e=>e.rating>=4).filter((e,b,i)=>i.findIndex(_=>_.body===e.body)===b).slice(0,12);return{example:!1,shopName:"Dusk & Daughters",product:{id:"1",title:t,handle:"dusk-mug",image:v("product"),price:"£24.00"},config:{questions:[],watermark:u.plan!=="pro",qaEnabled:!0,reward:null},own:{summary:o(s),reviews:s.slice(0,48)},store:{summary:o(a),best:n},questions:a.length?[{id:"q1",body:"Does it fit under a normal coffee machine?",author:"Ade B.",createdAt:j,answer:"Yes. It's 9.5 cm tall, so it fits under most of them."}]:[]}}const A=`{%- comment -%} All reviews in the store, e.g. on a "Reviews" page. {%- endcomment -%}
{%- assign bb_heading = block.settings.heading | default: '' -%}
{%- if bb_heading == blank -%}{%- assign bb_heading = 'brainbox.all_reviews_heading' | t -%}{%- endif -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
<div
  class="bb bb-rv bb-widget page-width"
  data-bb-widget="all"
  data-look="{{ bb_look | escape }}"
  data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
  data-per-page="{{ block.settings.per_page }}"
  data-show-media="{{ block.settings.show_media }}"
  data-layout="{{ block.settings.layout }}"
  data-root-url="{{ routes.root_url }}"
  style="--bb-star: {{ block.settings.star_color }}; --bb-accent: {{ block.settings.accent_color }}; --bb-radius: {{ block.settings.radius }}px; padding-top: {{ block.settings.padding_top }}px; padding-bottom: {{ block.settings.padding_bottom }}px;"
  {{ block.shopify_attributes }}
>
  <h2 class="bb-title">{{ bb_heading | escape_once }}</h2>
  <div class="bb-mount"></div>
  {% render 'bb-i18n' %}
</div>

<script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>

{% schema %}
{
  "name": "All reviews",
  "target": "content",
  "stylesheet": "brainbox.css",
  "settings": [
    { "type": "text", "id": "heading", "label": "Heading", "info": "Leave empty to use the translated default." },
    {
      "type": "select", "id": "layout", "label": "Layout", "default": "grid",
      "options": [
        { "value": "list", "label": "List" },
        { "value": "grid", "label": "Grid (masonry)" }
      ]
    },
    { "type": "range", "id": "per_page", "label": "Reviews per page", "min": 6, "max": 30, "step": 1, "default": 12 },
    { "type": "checkbox", "id": "show_media", "label": "Show customer photos & videos strip", "default": true },
    { "type": "header", "content": "Style" },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "star_color", "label": "Stars", "default": "#FFB400" },
    { "type": "color", "id": "accent_color", "label": "Buttons", "default": "#111111" },
    { "type": "range", "id": "radius", "label": "Corner radius", "min": 0, "max": 20, "step": 1, "unit": "px", "default": 8 },
    { "type": "range", "id": "padding_top", "label": "Top spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 },
    { "type": "range", "id": "padding_bottom", "label": "Bottom spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 }
  ]
}
{% endschema %}
`,P=`{%- comment -%}
  App embed (turn on once in Theme settings > App embeds):
   - Google rich results: Product + AggregateRating JSON-LD on product pages
   - Optional floating "Reviews" tab that opens all store reviews in a drawer
{%- endcomment -%}
{%- if block.settings.seo and request.page_type == 'product' and product -%}
  {%- assign bb_rating = product.metafields.reviews.rating.value.rating | default: 0 -%}
  {%- assign bb_count = product.metafields.reviews.rating_count.value | default: 0 -%}
  {%- if bb_count > 0 -%}
    {%- assign bb_variant = product.selected_or_first_available_variant -%}
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Product",
        "@id": {{ request.origin | append: product.url | append: '#brainbox' | json }},
        "name": {{ product.title | json }},
        "url": {{ request.origin | append: product.url | json }},
        {%- if product.featured_image -%}"image": {{ product.featured_image | image_url: width: 1200 | prepend: 'https:' | json }},{%- endif -%}
        {%- if bb_variant.sku != blank -%}"sku": {{ bb_variant.sku | json }},{%- endif -%}
        {%- if product.vendor != blank -%}"brand": { "@type": "Brand", "name": {{ product.vendor | json }} },{%- endif -%}
        "offers": {
          "@type": "Offer",
          "price": {{ bb_variant.price | divided_by: 100.0 | json }},
          "priceCurrency": {{ cart.currency.iso_code | json }},
          "availability": "https://schema.org/{% if bb_variant.available %}InStock{% else %}OutOfStock{% endif %}",
          "url": {{ request.origin | append: product.url | json }}
        },
        "aggregateRating": {
          "@type": "AggregateRating",
          "ratingValue": {{ bb_rating | json }},
          "reviewCount": {{ bb_count | json }},
          "bestRating": 5,
          "worstRating": 1
        }
      }
    <\/script>
  {%- endif -%}
{%- endif -%}

{%- if block.settings.floating_tab -%}
  {%- assign bb_label = block.settings.tab_label | default: '' -%}
  {%- if bb_label == blank -%}{%- assign bb_label = 'brainbox.floating_tab' | t -%}{%- endif -%}
  {%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
  {%- assign bb_look = block.settings.look | default: 'app' -%}
  {%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
  <div
    class="bb bb-floating bb-floating--{{ block.settings.tab_position }}"
    data-bb-widget="floating"
    data-look="{{ bb_look | escape }}"
    data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
    data-root-url="{{ routes.root_url }}"
    data-label="{{ bb_label | escape_once }}"
    style="--bb-star: {{ block.settings.star_color }}; --bb-accent: {{ block.settings.tab_color }}; --bb-radius: 8px;"
  >
    {% render 'bb-i18n' %}
  </div>
  <script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>
  {{ 'brainbox.css' | asset_url | stylesheet_tag }}
  {{ 'brainbox-tab.css' | asset_url | stylesheet_tag }}
{%- endif -%}

{% schema %}
{
  "name": "BrainBox core",
  "target": "body",
  "settings": [
    { "type": "checkbox", "id": "seo", "label": "Google star ratings (rich snippets)", "default": true, "info": "Adds review data for Google on product pages. Turn off if another app or your theme already does this." },
    { "type": "header", "content": "Floating reviews tab" },
    { "type": "checkbox", "id": "floating_tab", "label": "Show floating reviews tab", "default": false },
    { "type": "text", "id": "tab_label", "label": "Tab label", "info": "Leave empty to use the translated default." },
    {
      "type": "select", "id": "tab_position", "label": "Position", "default": "right",
      "options": [
        { "value": "right", "label": "Right edge" },
        { "value": "left", "label": "Left edge" },
        { "value": "bottom-right", "label": "Bottom right button" },
        { "value": "bottom-left", "label": "Bottom left button" }
      ]
    },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "tab_color", "label": "Tab color", "default": "#111111" },
    { "type": "color", "id": "star_color", "label": "Star color", "default": "#FFB400" }
  ]
}
{% endschema %}
`,L=`{%- comment -%}
  Product reviews widget: summary, rating breakdown, customer media, sorting,
  reviews list, write-a-review form. Rendered by brainbox.js from /apps/brainbox.
  The summary is server-rendered from metafields, so stars show instantly and
  for search engines even before the script loads.
{%- endcomment -%}
{%- assign bb_product = block.settings.product | default: product -%}
{%- assign bb_rating = bb_product.metafields.reviews.rating.value.rating | default: 0 -%}
{%- assign bb_count = bb_product.metafields.reviews.rating_count.value | default: 0 -%}
{%- assign bb_heading = block.settings.heading | default: '' -%}
{%- if bb_heading == blank -%}{%- assign bb_heading = 'brainbox.reviews_heading' | t -%}{%- endif -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
<div
  id="bb-reviews"
  class="bb bb-rv bb-widget page-width"
  data-bb-widget="reviews"
  data-look="{{ bb_look | escape }}"
  data-bb-write="{{ 'bb-write.js' | asset_url }}"
  data-bb-write-css="{{ 'bb-write.css' | asset_url }}"
  data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
  data-product-id="{{ bb_product.id }}"
  data-product-title="{{ bb_product.title | escape }}"
  data-product-handle="{{ bb_product.handle }}"
  data-per-page="{{ block.settings.per_page }}"
  data-show-media="{{ block.settings.show_media }}"
  data-show-form="{{ block.settings.allow_reviews }}"
  data-layout="{{ block.settings.layout }}"
  data-locale="{{ request.locale.iso_code }}"
  data-customer-name="{{ customer.name | escape }}"
  data-customer-email="{{ customer.email | escape }}"
  style="--bb-star: {{ block.settings.star_color }}; --bb-accent: {{ block.settings.accent_color }}; --bb-radius: {{ block.settings.radius }}px; padding-top: {{ block.settings.padding_top }}px; padding-bottom: {{ block.settings.padding_bottom }}px;"
  {{ block.shopify_attributes }}
>
  <h2 class="bb-title">{{ bb_heading | escape_once }}</h2>
  {% render 'bb-summary', look: bb_look, rating: bb_rating, count: bb_count, write: block.settings.allow_reviews %}
  <div class="bb-mount"></div>
  {% render 'bb-i18n' %}
</div>

<script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>

{% schema %}
{
  "name": "Product reviews",
  "target": "content",
  "stylesheet": "brainbox.css",
  "enabled_on": { "templates": ["product"] },
  "settings": [
    { "type": "product", "id": "product", "label": "Product", "autofill": true },
    { "type": "text", "id": "heading", "label": "Heading", "info": "Leave empty to use the translated default." },
    {
      "type": "select", "id": "layout", "label": "Layout", "default": "grid",
      "options": [
        { "value": "list", "label": "Single column" },
        { "value": "grid", "label": "Cards grid (masonry)" }
      ]
    },
    { "type": "range", "id": "per_page", "label": "Reviews per page", "min": 3, "max": 24, "step": 1, "default": 6 },
    { "type": "checkbox", "id": "show_media", "label": "Show customer photos & videos strip", "default": true },
    { "type": "checkbox", "id": "allow_reviews", "label": "Show “Write a review” button", "default": true },
    { "type": "header", "content": "Style" },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "star_color", "label": "Stars", "default": "#FFB400" },
    { "type": "color", "id": "accent_color", "label": "Buttons", "default": "#111111" },
    { "type": "range", "id": "radius", "label": "Corner radius", "min": 0, "max": 20, "step": 1, "unit": "px", "default": 8 },
    { "type": "range", "id": "padding_top", "label": "Top spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 },
    { "type": "range", "id": "padding_bottom", "label": "Bottom spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 }
  ]
}
{% endschema %}
`,T=`{%- comment -%} Product questions & answers. {%- endcomment -%}
{%- assign bb_product = block.settings.product | default: product -%}
{%- assign bb_heading = block.settings.heading | default: '' -%}
{%- if bb_heading == blank -%}{%- assign bb_heading = 'brainbox.qa_heading' | t -%}{%- endif -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
<div
  id="bb-questions"
  class="bb bb-widget page-width"
  data-bb-widget="questions"
  data-look="{{ bb_look | escape }}"
  data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
  data-product-id="{{ bb_product.id }}"
  data-product-title="{{ bb_product.title | escape }}"
  data-product-handle="{{ bb_product.handle }}"
  data-customer-name="{{ customer.name | escape }}"
  data-customer-email="{{ customer.email | escape }}"
  style="--bb-star: {{ block.settings.star_color | default: '#FFB400' }}; --bb-accent: {{ block.settings.accent_color }}; --bb-radius: {{ block.settings.radius }}px; padding-top: {{ block.settings.padding_top }}px; padding-bottom: {{ block.settings.padding_bottom }}px;"
  {{ block.shopify_attributes }}
>
  <h2 class="bb-title">{{ bb_heading | escape_once }}</h2>
  <div class="bb-mount" aria-live="polite"></div>
  {% render 'bb-i18n' %}
</div>

<script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>

{% schema %}
{
  "name": "Questions & answers",
  "target": "content",
  "stylesheet": "brainbox.css",
  "enabled_on": { "templates": ["product"] },
  "settings": [
    { "type": "product", "id": "product", "label": "Product", "autofill": true },
    { "type": "text", "id": "heading", "label": "Heading", "info": "Leave empty to use the translated default." },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "accent_color", "label": "Buttons", "default": "#111111" },
    { "type": "color", "id": "star_color", "label": "Highlight", "info": "Colors the glass edges and the note paper.", "default": "#FFB400" },
    { "type": "range", "id": "radius", "label": "Corner radius", "min": 0, "max": 20, "step": 1, "unit": "px", "default": 8 },
    { "type": "range", "id": "padding_top", "label": "Top spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 24 },
    { "type": "range", "id": "padding_bottom", "label": "Bottom spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 }
  ]
}
{% endschema %}
`,D=`{%- comment -%} Homepage / any page: carousel of the store's best reviews. {%- endcomment -%}
{%- assign bb_heading = block.settings.heading | default: '' -%}
{%- if bb_heading == blank -%}{%- assign bb_heading = 'brainbox.carousel_heading' | t -%}{%- endif -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
{%- comment -%} The default card colour means "let the look decide", so it isn't passed on. {%- endcomment -%}
{%- assign bb_card = block.settings.card_bg | append: '' | downcase -%}
{{ 'bb-carousel.css' | asset_url | stylesheet_tag }}
<div
  class="bb bb-widget page-width"
  data-bb-widget="carousel"
  data-look="{{ bb_look | escape }}"
  data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
  data-min-rating="{{ block.settings.min_rating }}"
  data-limit="{{ block.settings.limit }}"
  data-autoplay="{{ block.settings.autoplay }}"
  data-show-product="{{ block.settings.show_product }}"
  data-root-url="{{ routes.root_url }}"
  data-arrangement="{{ block.settings.arrangement }}"
  data-bb-carousel="{{ 'bb-carousel.js' | asset_url }}"
  data-bb-show="{{ 'bb-show.js' | asset_url }}"
  style="--bb-star: {{ block.settings.star_color }}; --bb-accent: {{ block.settings.accent_color }}; {% if bb_card != '#f7f7f7' and bb_card != blank %}--bb-card-bg: {{ block.settings.card_bg }}; {% endif %}--bb-radius: {{ block.settings.radius }}px; padding-top: {{ block.settings.padding_top }}px; padding-bottom: {{ block.settings.padding_bottom }}px;"
  {{ block.shopify_attributes }}
>
  <h2 class="bb-title bb-title--center">{{ bb_heading | escape_once }}</h2>
  <div class="bb-mount"></div>
  {% render 'bb-i18n' %}
</div>

<script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>

{% schema %}
{
  "name": "Reviews carousel",
  "target": "content",
  "stylesheet": "brainbox.css",
  "settings": [
    { "type": "text", "id": "heading", "label": "Heading", "info": "Leave empty to use the translated default." },
    {
      "type": "select", "id": "min_rating", "label": "Show reviews rated", "default": "4",
      "options": [
        { "value": "5", "label": "5 stars only" },
        { "value": "4", "label": "4 stars and up" },
        { "value": "3", "label": "3 stars and up" }
      ]
    },
    { "type": "range", "id": "limit", "label": "Number of reviews", "min": 3, "max": 30, "step": 1, "default": 12 },
    { "type": "checkbox", "id": "autoplay", "label": "Auto-scroll", "default": true },
    { "type": "checkbox", "id": "show_product", "label": "Show product name", "default": true },
    { "type": "header", "content": "Style" },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    {
      "type": "select", "id": "arrangement", "label": "Arrangement", "default": "3d", "info": "Shoppers can turn the 3D version by hand. Clean always shows a row.",
      "options": [
        { "value": "3d", "label": "3D, turning round your star" },
        { "value": "row", "label": "Simple row" }
      ]
    },
    { "type": "color", "id": "star_color", "label": "Stars", "default": "#FFB400" },
    { "type": "color", "id": "accent_color", "label": "Buttons", "default": "#111111" },
    { "type": "color", "id": "card_bg", "label": "Card background", "default": "#F7F7F7" },
    { "type": "range", "id": "radius", "label": "Corner radius", "min": 0, "max": 24, "step": 1, "unit": "px", "default": 12 },
    { "type": "range", "id": "padding_top", "label": "Top spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 },
    { "type": "range", "id": "padding_bottom", "label": "Bottom spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 36 }
  ]
}
{% endschema %}
`,C=`{%- comment -%}
  Star rating badge for product pages. Pure Liquid (no JavaScript): reads the
  standard reviews.rating and reviews.rating_count metafields that BrainBox keeps in sync.
{%- endcomment -%}
{%- assign bb_product = block.settings.product | default: product -%}
{%- assign bb_rating = bb_product.metafields.reviews.rating.value.rating | default: 0 -%}
{%- assign bb_count = bb_product.metafields.reviews.rating_count.value | default: 0 -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
{%- if bb_count > 0 or block.settings.show_empty -%}
  <div
    class="bb-badge bb-badge--{{ block.settings.alignment }}"
    data-look="{{ bb_look | escape }}"
    style="--bb-star: {{ block.settings.star_color }}; --bb-badge-size: {{ block.settings.size }}px;"
    {{ block.shopify_attributes }}
  >
    <a class="bb-badge__in" href="#bb-reviews">
      {%- capture bb_label -%}{{ 'brainbox.stars_label' | t | replace: '[rating]', bb_rating }}{%- endcapture -%}
      {% render 'bb-stars', rating: bb_rating, label: bb_label %}
      {%- if block.settings.show_average and bb_count > 0 -%}
        <span class="bb-badge__avg">{{ bb_rating | round: 1 }}</span>
      {%- endif -%}
      {%- if block.settings.show_count -%}
        <span class="bb-badge__count">
          {%- if bb_count == 1 -%}
            {{ 'brainbox.reviews_one' | t | replace: '[count]', bb_count }}
          {%- else -%}
            {{ 'brainbox.reviews_other' | t | replace: '[count]', bb_count }}
          {%- endif -%}
        </span>
      {%- endif -%}
    </a>
  </div>
{%- endif -%}

{% schema %}
{
  "name": "Star rating",
  "target": "content",
  "stylesheet": "brainbox.css",
  "enabled_on": { "templates": ["product"] },
  "settings": [
    { "type": "product", "id": "product", "label": "Product", "autofill": true },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "star_color", "label": "Star color", "default": "#FFB400" },
    { "type": "range", "id": "size", "label": "Size", "min": 12, "max": 28, "step": 1, "unit": "px", "default": 16 },
    { "type": "checkbox", "id": "show_average", "label": "Show average (e.g. 4.8)", "default": false },
    { "type": "checkbox", "id": "show_count", "label": "Show review count", "default": true },
    { "type": "checkbox", "id": "show_empty", "label": "Show when there are no reviews", "default": false },
    {
      "type": "select", "id": "alignment", "label": "Alignment", "default": "left",
      "options": [
        { "value": "left", "label": "Left" },
        { "value": "center", "label": "Center" },
        { "value": "right", "label": "Right" }
      ]
    }
  ]
}
{% endschema %}
`,F=`{%- comment -%}
  Trust badge: the store's overall rating, review count and share of verified buyers.
  Works on any page (footer, cart, homepage). Hides itself until the store has reviews.
{%- endcomment -%}
{%- comment -%} The look: this block's own choice, or the one picked in the BrainBox app. {%- endcomment -%}
{%- assign bb_look = block.settings.look | default: 'app' -%}
{%- if bb_look == 'app' -%}{%- assign bb_look = app.metafields.brainbox.look.value | default: 'glass' -%}{%- endif -%}
<div
  class="bb bb-widget bb-trust-wrap bb-trust-wrap--{{ block.settings.alignment }}"
  data-bb-widget="trust"
  data-look="{{ bb_look | escape }}"
  data-bb-api="{{ routes.root_url | append: '/apps/brainbox' | replace: '//', '/' }}"
  data-min-rating="{{ block.settings.min_rating }}"
  data-show-verified="{{ block.settings.show_verified }}"
  {%- if block.settings.link != blank %} data-link="{{ block.settings.link }}"{% endif %}
  style="--bb-star: {{ block.settings.star_color }}; --bb-accent: {{ block.settings.accent_color }}; --bb-radius: {{ block.settings.radius }}px; padding-top: {{ block.settings.padding_top }}px; padding-bottom: {{ block.settings.padding_bottom }}px;"
  {{ block.shopify_attributes }}
>
  <div class="bb-mount" aria-live="polite"></div>
  {% render 'bb-i18n' %}
</div>

<script src="{{ 'brainbox.js' | asset_url }}" defer><\/script>

{% schema %}
{
  "name": "Trust badge",
  "target": "content",
  "stylesheet": "brainbox.css",
  "settings": [
    { "type": "paragraph", "content": "Shows your store's average rating, number of reviews and share of verified buyers." },
    { "type": "checkbox", "id": "show_verified", "label": "Show verified buyers share", "default": true },
    { "type": "url", "id": "link", "label": "Link to", "info": "For example your all-reviews page." },
    {
      "type": "select", "id": "min_rating", "label": "Only show when the rating is at least", "default": "0",
      "options": [
        { "value": "0", "label": "Always show" },
        { "value": "4", "label": "4.0" },
        { "value": "4.5", "label": "4.5" }
      ]
    },
    {
      "type": "select", "id": "alignment", "label": "Alignment", "default": "center",
      "options": [
        { "value": "left", "label": "Left" },
        { "value": "center", "label": "Center" },
        { "value": "right", "label": "Right" }
      ]
    },
    { "type": "header", "content": "Style" },
    {
      "type": "select", "id": "look", "label": "Look", "default": "app",
      "options": [
        { "value": "app", "label": "Same as the BrainBox app" },
        { "value": "glass", "label": "Liquid glass" },
        { "value": "paper", "label": "Paper" },
        { "value": "poster", "label": "Poster" },
        { "value": "clean", "label": "Clean" }
      ]
    },
    { "type": "color", "id": "star_color", "label": "Stars", "default": "#FFB400" },
    { "type": "color", "id": "accent_color", "label": "Accent", "default": "#111111" },
    { "type": "range", "id": "radius", "label": "Corner radius", "min": 0, "max": 24, "step": 1, "unit": "px", "default": 12 },
    { "type": "range", "id": "padding_top", "label": "Top spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 16 },
    { "type": "range", "id": "padding_bottom", "label": "Bottom spacing", "min": 0, "max": 100, "step": 4, "unit": "px", "default": 16 }
  ]
}
{% endschema %}
`,R=`{%- comment -%} Storefront strings for brainbox.js, translated with the store's language. {%- endcomment -%}
<script type="application/json" data-bb-i18n>{"reviews_heading":{{ 'brainbox.reviews_heading' | t | json }},"all_reviews_heading":{{ 'brainbox.all_reviews_heading' | t | json }},"carousel_heading":{{ 'brainbox.carousel_heading' | t | json }},"based_on_one":{{ 'brainbox.based_on_one' | t | json }},"based_on_other":{{ 'brainbox.based_on_other' | t | json }},"reviews_one":{{ 'brainbox.reviews_one' | t | json }},"reviews_other":{{ 'brainbox.reviews_other' | t | json }},"no_reviews":{{ 'brainbox.no_reviews' | t | json }},"be_first":{{ 'brainbox.be_first' | t | json }},"write_review":{{ 'brainbox.write_review' | t | json }},"cancel":{{ 'brainbox.cancel' | t | json }},"close":{{ 'brainbox.close' | t | json }},"previous":{{ 'brainbox.previous' | t | json }},"next":{{ 'brainbox.next' | t | json }},"your_rating":{{ 'brainbox.your_rating' | t | json }},"review_title":{{ 'brainbox.review_title' | t | json }},"review_body":{{ 'brainbox.review_body' | t | json }},"your_name":{{ 'brainbox.your_name' | t | json }},"your_email":{{ 'brainbox.your_email' | t | json }},"add_media":{{ 'brainbox.add_media' | t | json }},"submit_review":{{ 'brainbox.submit_review' | t | json }},"submitting":{{ 'brainbox.submitting' | t | json }},"thanks":{{ 'brainbox.thanks' | t | json }},"thanks_published":{{ 'brainbox.thanks_published' | t | json }},"thanks_pending":{{ 'brainbox.thanks_pending' | t | json }},"reward_hint":{{ 'brainbox.reward_hint' | t | json }},"reward_hint_media":{{ 'brainbox.reward_hint_media' | t | json }},"reward_hint_video":{{ 'brainbox.reward_hint_video' | t | json }},"reward_title":{{ 'brainbox.reward_title' | t | json }},"sort_label":{{ 'brainbox.sort_label' | t | json }},"sort_newest":{{ 'brainbox.sort_newest' | t | json }},"sort_highest":{{ 'brainbox.sort_highest' | t | json }},"sort_lowest":{{ 'brainbox.sort_lowest' | t | json }},"sort_media":{{ 'brainbox.sort_media' | t | json }},"sort_helpful":{{ 'brainbox.sort_helpful' | t | json }},"load_more":{{ 'brainbox.load_more' | t | json }},"verified":{{ 'brainbox.verified' | t | json }},"helpful":{{ 'brainbox.helpful' | t | json }},"store_reply":{{ 'brainbox.store_reply' | t | json }},"recommend":{{ 'brainbox.recommend' | t | json }},"read_more":{{ 'brainbox.read_more' | t | json }},"read_less":{{ 'brainbox.read_less' | t | json }},"all_ratings":{{ 'brainbox.all_ratings' | t | json }},"filter_showing":{{ 'brainbox.filter_showing' | t | json }},"filter_clear":{{ 'brainbox.filter_clear' | t | json }},"customer_media":{{ 'brainbox.customer_media' | t | json }},"stars_label":{{ 'brainbox.stars_label' | t | json }},"error":{{ 'brainbox.error' | t | json }},"choose_rating":{{ 'brainbox.choose_rating' | t | json }},"qa_heading":{{ 'brainbox.qa_heading' | t | json }},"ask_question":{{ 'brainbox.ask_question' | t | json }},"no_questions":{{ 'brainbox.no_questions' | t | json }},"question_label":{{ 'brainbox.question_label' | t | json }},"ask_submit":{{ 'brainbox.ask_submit' | t | json }},"question_thanks":{{ 'brainbox.question_thanks' | t | json }},"answer_label":{{ 'brainbox.answer_label' | t | json }},"load_more_questions":{{ 'brainbox.load_more_questions' | t | json }},"floating_tab":{{ 'brainbox.floating_tab' | t | json }},"about_product":{{ 'brainbox.about_product' | t | json }},"optional":{{ 'brainbox.optional' | t | json }},"q_middle":{{ 'brainbox.q_middle' | t | json }},"customers_say":{{ 'brainbox.customers_say' | t | json }},"ai_note":{{ 'brainbox.ai_note' | t | json }},"trust_verified":{{ 'brainbox.trust_verified' | t | json }},"powered_by":{{ 'brainbox.powered_by' | t | json }},"w_hint":{{ 'brainbox.w_hint' | t | json }},"w_remove":{{ 'brainbox.w_remove' | t | json }},"w_max":{{ 'brainbox.w_max' | t | json }},"w_type":{{ 'brainbox.w_type' | t | json }},"w_size":{{ 'brainbox.w_size' | t | json }},"w_total":{{ 'brainbox.w_total' | t | json }},"w_rejected":{{ 'brainbox.w_rejected' | t | json }},"w_more":{{ 'brainbox.w_more' | t | json }},"w_review_product":{{ 'brainbox.w_review_product' | t | json }},"carousel_pause":{{ 'brainbox.carousel_pause' | t | json }},"carousel_play":{{ 'brainbox.carousel_play' | t | json }}}<\/script>
`,O=`{%- comment -%}
  Star rating. Params: rating (number 0-5), label (string, optional).
  Every rating is drawn star by star and only one star can be partly filled, so a theme's font,
  width or overflow rules can never show more gold stars than the rating. --f is how full a star is.
  The drawing lives in brainbox.css (.bb-stars__s) and changes with the look. Same as stars() in brainbox.js.
{%- endcomment -%}
{%- assign bb_num = rating | default: 0 | times: 1.0 -%}
<span class="bb-stars" role="img" aria-label="{{ label | default: rating | escape }}">
  {%- for i in (0..4) -%}
    {%- assign bb_fill = bb_num | minus: i | times: 100 | round -%}
    <span class="bb-stars__s{% if bb_fill >= 100 %} is-on{% endif %}" aria-hidden="true"{% if bb_fill > 0 and bb_fill < 100 %} style="--f:{{ bb_fill }}%"{% endif %}></span>
  {%- endfor -%}
</span>
`,I=`{%- comment -%}
  Rating summary drawn by the server, with the same boxes brainbox.js draws, so nothing moves when
  the script takes over. Only the average and the total are known here; the count per star comes later.
  Params: look, rating, count, write (boolean).
{%- endcomment -%}
{%- assign bb_avg = rating | round: 1 | append: '' -%}
{%- unless bb_avg contains '.' -%}{%- assign bb_avg = bb_avg | append: '.0' -%}{%- endunless -%}
{%- if count > 0 -%}
<div class="bb-summary bb-summary--ssr">
  <div class="bb-summary__score">
    <span class="bb-summary__avg">{{ bb_avg }}<small>/5</small></span>
    {% render 'bb-stars', rating: rating %}
    <span class="bb-summary__count">{% if count == 1 %}{{ 'brainbox.based_on_one' | t | replace: '[count]', count }}{% else %}{{ 'brainbox.based_on_other' | t | replace: '[count]', count }}{% endif %}</span>
  </div>
  {%- if look == 'clean' -%}
    <div class="bb-bars" aria-hidden="true">
      {%- for i in (1..5) -%}<span class="bb-bar"><span class="bb-bar__label">{{ 6 | minus: i }}<span class="bb-bar__star"><span class="bb-stars__s is-on"></span></span></span><span class="bb-bar__track"></span><span class="bb-bar__count">&nbsp;</span></span>{%- endfor -%}
    </div>
  {%- else -%}
    <div class="bb-rate" aria-hidden="true">
      {%- if look == 'glass' -%}<svg class="bb-globes" viewBox="0 -54 500 128"><defs><radialGradient id="bbvg" fx=".42" fy=".36"><stop class="g0" offset=".62"/><stop class="g1" offset=".87"/><stop class="g2" offset=".97"/><stop class="g1" offset="1"/></radialGradient></defs><path class="v-body" d="M91.07-20.7a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 1 1 0 41.4a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 1 1 0-41.4z"/>{%- for i in (0..4) -%}<g transform="translate({{ i | times: 100 | plus: 50 }})"><circle r="46" fill="url(#bbvg)"/><circle class="v-wall" r="40.5"/><path class="v-spec" d="M-34-11A36 36 0 0 1 8-35A52 52 0 0 0-34-11z"/></g>{%- endfor -%}<path class="v-edge" d="M91.07-20.7a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 0 1 82.14 0a10 10 0 0 0 17.86 0a46 46 0 1 1 0 41.4a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 0 1-82.14 0a10 10 0 0 0-17.86 0a46 46 0 1 1 0-41.4z"/></svg>{%- endif -%}
      {%- for i in (1..5) -%}<span class="bb-rate__b">{% if look == 'paper' %}<span class="bb-pile"></span>{% endif %}<span class="bb-rate__n">{% if look == 'glass' %}{{ i }}{% else %}{{ 6 | minus: i }}{% endif %}<span class="bb-rate__star"><span class="bb-stars__s is-on"></span></span></span><span class="bb-rate__c">&nbsp;</span></span>{%- endfor -%}
    </div>
  {%- endif -%}
  {%- if write or look == 'clean' -%}
    <div class="bb-summary__side">
      {%- if look == 'clean' -%}<div class="bb-summary__rec"><span class="bb-ring"></span><span style="visibility: hidden">{{ 'brainbox.recommend' | t | replace: '[percent]', '98' }}</span></div>{%- endif -%}
      {%- if write -%}<span class="bb-btn bb-btn--primary">{{ 'brainbox.write_review' | t }}</span>{%- endif -%}
    </div>
  {%- endif -%}
</div>
{%- else -%}
<div class="bb-summary bb-summary--ssr bb-summary--empty">
  <div class="bb-summary__empty">
    <div class="bb-summary__emptystars" aria-hidden="true">{% render 'bb-stars', rating: 0 %}</div>
    <p class="bb-empty">{{ 'brainbox.no_reviews' | t }}</p>
    <p class="bb-muted">{{ 'brainbox.be_first' | t }}</p>
    {%- if write -%}<span class="bb-btn bb-btn--primary">{{ 'brainbox.write_review' | t }}</span>{%- endif -%}
  </div>
</div>
{%- endif -%}
`;export{I as _,O as a,R as b,F as c,C as d,D as e,T as f,L as g,P as h,A as i,u as j,B as k,x as l,S as p,q as w};
