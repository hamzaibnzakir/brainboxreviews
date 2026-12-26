function a(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function w(e,r){return e.replace(/\{(\w+)\}/g,(t,i)=>i in r?r[i]:t)}const f="-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",o="#1c1c1f";function b(e){const r=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(e.trim());if(!r)return null;const t=r[1].length===3?r[1].replace(/./g,"$&$&"):r[1],[i,d,n]=[0,2,4].map(l=>{const s=parseInt(t.slice(l,l+2),16)/255;return s<=.03928?s/12.92:((s+.055)/1.055)**2.4});return .2126*i+.7152*d+.0722*n}function p(e,r){const t=b(e),i=b(r);return t===null||i===null?1:(Math.max(t,i)+.05)/(Math.min(t,i)+.05)}const k=e=>p(e,"#ffffff")>=p(e,"#111111")?"#ffffff":"#111111",x=(e,r)=>/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(e??"")?e:r;function m(e,r,t){try{const i=new URL(e);return i.hostname!=="cdn.shopify.com"?e:(i.searchParams.set("width",String(r)),i.searchParams.set("height",String(t)),i.searchParams.set("crop","center"),i.toString())}catch{return e}}function u(e){const r=e.watermark?`
      <tr><td align="center" style="padding:26px 0 4px">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="bb-sign" bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;border-collapse:separate"><tr>
          <td style="padding:10px 0 10px 12px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="40" height="40" align="center" valign="middle" bgcolor="#4634B8" style="width:40px;height:40px;background:#4634B8;border-radius:11px;color:#ffffff;font-size:24px;line-height:40px"><a href="${a(e.brand.url)}" style="color:#ffffff;text-decoration:none"><img src="${a(e.brand.mark)}" width="40" height="40" alt="&#9733;" style="display:block;width:40px;height:40px;border:0;border-radius:11px;color:#ffffff;font-size:18px;line-height:40px;text-align:center"></a></td></tr></table></td>
          <td style="padding:10px 18px 10px 12px;font-family:${f};font-size:12px;line-height:17px" class="bb-soft"><a href="${a(e.brand.url)}" class="bb-soft" style="color:#5f5f66;text-decoration:none">Powered by<br><strong class="bb-text" style="font-size:16px;line-height:20px;color:${o}">BrainBox Reviews</strong></a></td>
        </tr></table>
      </td></tr>`:"";return`<!doctype html>
<html lang="en" xmlns:o="urn:schemas-microsoft-com:office:office"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${a(e.shopName)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (max-width:480px){.bb-pad{padding-left:20px!important;padding-right:20px!important}.bb-h{font-size:26px!important;line-height:31px!important}}
@media (prefers-color-scheme:dark){.bb-page{background:#111113!important}.bb-card,.bb-sign{background:#1f1f23!important}.bb-text{color:#f4f4f6!important}.bb-soft{color:#b9b9c2!important}.bb-line{border-color:#3a3a41!important}.bb-ghost{border-color:#8a8a94!important}.bb-tile{background:#37373f!important}}
</style>
<style>[data-ogsc] .bb-text{color:#f4f4f6!important}[data-ogsc] .bb-soft{color:#b9b9c2!important}</style></head>
<body class="bb-page" style="margin:0;padding:0;background:#efeff1;-webkit-text-size-adjust:100%">
${e.preheader?`<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#efeff1">${a(e.preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>`:""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bb-page" bgcolor="#efeff1" style="background:#efeff1"><tr><td align="center" style="padding:20px 10px 32px">
  <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;font-family:${f}">
      <tr><td class="bb-pad" style="padding:6px 32px 16px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td class="bb-text" style="font-size:17px;line-height:24px;font-weight:700;color:${o}">${a(e.shopName)}</td>
          ${e.aside?`<td align="right" class="bb-soft" style="font-size:13px;line-height:24px;color:#5f5f66;white-space:nowrap">${a(e.aside)}</td>`:""}
        </tr></table>
      </td></tr>
      <tr><td class="bb-card" bgcolor="#ffffff" style="background:#ffffff;border-radius:18px;overflow:hidden">
        ${e.hero??""}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="bb-pad bb-text" style="padding:30px 32px 32px;font-size:16px;line-height:25px;color:${o}">
        ${e.content}
        </td></tr></table>
      </td></tr>
      <tr><td class="bb-pad bb-soft" align="center" style="padding:20px 32px 0;font-size:13px;line-height:20px;color:#5f5f66">
        ${e.footer}
      </td></tr>${r}
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`}function $(e,r,t=!1){const i="#111111",d=t?o:"#ffffff";return`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr><td align="center" class="${t?"bb-ghost":""}"${t?"":` bgcolor="${i}"`} style="border-radius:12px;${t?"border:1px solid #8f8f98":`background:${i}`};mso-padding-alt:13px 24px"><a href="${a(e)}" class="${t?"bb-text":""}" style="display:inline-block;padding:13px 24px;font-size:16px;line-height:20px;font-weight:700;color:${d};text-decoration:none">${a(r)}</a></td></tr></table>`}function y(e,r){const t=p(r,o)>=3.4,i=t?o:"#f1f1f3",d=t?"#ffffff":o;return`<table role="presentation" width="100%" cellpadding="0" cellspacing="6" border="0" style="border-collapse:separate;border-spacing:6px;margin:0 -6px;width:calc(100% + 12px)"><tr>${[1,2,3,4,5].map(l=>`<td width="20%" align="center" bgcolor="${i}"${t?' class="bb-tile"':""} style="width:20%;background:${i};border-radius:12px"><a href="${a(e)}&amp;rating=${l}" aria-label="${l} star${l>1?"s":""}" style="display:block;padding:12px 0 10px;text-decoration:none;color:${r}"><span style="display:block;font-family:Arial,sans-serif;font-size:36px;line-height:36px;color:${r}">&#9733;</span><span style="display:block;padding-top:4px;font-size:13px;line-height:16px;font-weight:700;color:${d}">${l}</span></a></td>`).join("")}</tr></table>`}function z(e){const r=x(e.star,"#FFB400"),t=e.products.length===1?e.products[0]:null,i=(n,l,s,c,g,h)=>`<a href="${a(l)}" style="text-decoration:none"><img src="${a(m(n,c*2,g*2))}" width="${c}" alt="${a(s)}" style="display:block;border:0;height:auto;font-size:15px;line-height:22px;font-weight:700;color:#5f5f66;${h}"></a>`,d=e.products.map((n,l)=>{const s=`<div class="bb-text" style="font-size:18px;line-height:25px;font-weight:700;color:${o}">${a(n.title)}</div>`,c=!t&&n.image?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="80" valign="middle" style="padding-right:16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="80" height="80" bgcolor="#e4e4e8" style="width:80px;height:80px;background:#e4e4e8;border-radius:12px">${i(n.image,n.url,"",80,80,"width:80px;border-radius:12px")}</td></tr></table></td><td valign="middle">${s}</td></tr></table>`:s;return`<tr><td class="bb-line" style="padding:${l?"24px 0 0":"0"};${l?"border-top:1px solid #e3e3e6;":""}">
          ${c}
          <div style="height:10px;line-height:10px;font-size:10px">&nbsp;</div>
          ${y(n.url,r)}
          <div style="height:12px;line-height:12px;font-size:12px">&nbsp;</div>
          ${t?$(n.url,"Write a review",!0):`<a href="${a(n.url)}" class="bb-text" style="display:inline-block;padding:4px 0;font-size:15px;line-height:22px;font-weight:700;color:${o};text-decoration:underline">Write a review</a>`}
        </td></tr>${l<e.products.length-1?'<tr><td style="height:24px;line-height:24px;font-size:24px">&nbsp;</td></tr>':""}`}).join("");return u({shopName:e.shopName,watermark:e.watermark,brand:e.brand,preheader:`Tap a star to rate ${e.products.map(n=>n.title).join(", ")}.`,aside:e.orderName?`${e.isReminder?"Reminder, order":"Order"} ${e.orderName}`:e.isReminder?"Reminder":"",hero:t?.image?`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#e4e4e8" align="center" style="background:#e4e4e8;border-radius:18px 18px 0 0">${i(t.image,t.url,t.title,560,340,"width:100%;max-width:560px;border-radius:18px 18px 0 0")}</td></tr></table>`:"",content:`<h1 class="bb-text bb-h" style="margin:0 0 10px;font-size:30px;line-height:36px;font-weight:800;letter-spacing:-0.6px;color:${o}">${a(e.heading)}</h1>
        <p class="bb-text" style="margin:0 0 24px;font-size:16px;line-height:25px;color:${o}">${a(e.body).replace(/\n/g,"<br>")}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${d}</table>`,footer:`${e.isReminder?"This is the only reminder for this order. ":""}You're receiving this because you ordered ${a(e.orderName||"from us")} at ${a(e.shopName)}. <a href="${a(e.unsubscribe)}" class="bb-soft" style="color:#5f5f66;text-decoration:underline">Unsubscribe from review emails</a>`})}export{k as a,p as c,a as e,w as f,x as h,z as r};
