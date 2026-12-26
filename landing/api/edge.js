export const config = { runtime: "edge" };
export default function handler(request) {
  const out = {};
  request.headers.forEach((v, k) => { if (/^x-vercel-ip|^x-real|^x-forwarded-for$|^x-vercel-forwarded/.test(k)) out[k] = v; });
  return Response.json(out);
}
