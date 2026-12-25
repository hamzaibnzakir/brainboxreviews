/** GLSL for the 3D stage: instanced review cards, then a liquid glass pass on top. */

const SKY = `
vec3 sky(vec2 uv, vec2 g, float asp) {
  vec2 p = (uv - g) * vec2(asp, 1.);
  float r = length(p);
  vec3 c = mix(vec3(.170, .085, .44), vec3(.058, .030, .165), smoothstep(0., 1.25, r));
  return c + vec3(.17, .10, .36) * exp(-r * r * 3.4) * .6;
}`;

export const MAX_PANELS = 8;

export const CARD_VS = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in vec2 aQ;
uniform highp sampler2D uData;
uniform mat4 uVP;
uniform vec3 uCam;
uniform int uScene, uFocus;
uniform float uT, uTime, uLevel, uWave, uBurst, uAspect, uPtrOn, uSpin, uFocusT, uComet, uFlow;
uniform vec2 uPtr;
uniform vec4 uObj[3], uRot[3], uFocusPose, uFrom, uQuiet[2];
out vec2 vUV; out vec3 vN; out vec3 vW;
flat out vec4 vK; flat out vec2 vX;

vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 qm(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec4 qa(vec3 a, float t) { return vec4(a * sin(t * .5), cos(t * .5)); }
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
  int i = gl_InstanceID;
  float id = float(i), s1 = h1(id + 1.), s2 = h1(id + 37.), s3 = h1(id + 91.);
  vec4 a0 = texelFetch(uData, ivec2(i, 0), 0), a1 = texelFetch(uData, ivec2(i, 1), 0);
  vec4 b0 = texelFetch(uData, ivec2(i, 2), 0), b1 = texelFetch(uData, ivec2(i, 3), 0), m = texelFetch(uData, ivec2(i, 4), 0);
  float kind = m.x, ao = m.y, group = m.z, tile = m.w;
  vec3 ax = normalize(vec3(s1 - .5, s2 - .5, s3 - .5) + .001);
  vec3 c; vec4 q; float s, gold = 0., iris = 0., ghost = 0., heat = 0., bend = .03;
  bool still = false;

  if (group > 29.5) {                       // drifting in the background
    float w = uTime * (.16 + s2 * .14) + s1 * 6.28;
    c = b0.xyz + vec3(sin(w) * .16, cos(w * .8) * .2, 0.); q = qm(qa(ax, sin(w) * .35), b1); s = b0.w; bend = .22; still = true;
    gold = kind > .5 ? 1. : 0.;
    // Drifting cards shrink away before they pass behind text.
    vec4 dp = uVP * vec4(c, 1.); vec2 sp = dp.xy / dp.w;
    for (int k = 0; k < 2; k++) { vec2 o_ = abs(sp - uQuiet[k].xy) - uQuiet[k].zw; s *= smoothstep(.0, .10, max(o_.x, o_.y)); }
  } else if (group > 19.5) {                // comet: a new review on its way into the star
    float u = clamp((uComet * 1.5 - s1 * .5), 0., 1.);
    float e = u * u * (3. - 2. * u);
    vec3 to = uObj[0].xyz + vec3((s2 - .5), (s3 - .5), .4) * uObj[0].w * .5;
    c = mix(uFrom.xyz + vec3(s2 - .5, s3 - .5, s1 - .5) * uFrom.w, to, e);
    c.y += sin(u * 3.14159) * (.5 + s2 * .9); c.z += sin(u * 3.14159) * (.8 + s3);
    q = qm(qa(ax, u * 7. + s1 * 6.), b1); s = b0.w * sin(clamp(u, .001, .999) * 3.14159) * 1.6; gold = e; bend = .3; still = true;
  } else if (group > 9.5) {                 // flowing between two objects
    int g = int(group - 9.5);
    float u = fract(b0.x + uTime * (.055 + .03 * s2));
    vec4 A = uObj[g], B = uObj[g + 1];
    float e = u * u * (3. - 2. * u);
    c = mix(A.xyz, B.xyz, e);
    c.y += sin(u * 3.14159) * (.42 + b0.y * .55) * A.w; c.z += sin(u * 3.14159) * (.2 + b0.z * .7);
    float on = step(b0.w, uFlow);
    q = qm(qa(ax, u * 6.283 + s1 * 3.), b1);
    s = a0.w * smoothstep(0., .16, u) * smoothstep(1., .84, u) * on; bend = .25; still = true;
    gold = g == 1 ? smoothstep(.35, .75, u) : 0.;
  } else {
    int g = int(group + .5);
    vec4 O = uObj[g], R = uRot[g];
    vec3 pa = a0.xyz; vec4 qA = a1; float sa = a0.w;
    if (uScene == 2) {                      // vortex: cards circle down a funnel
      float hh = fract(a0.x - uTime * .035 * (1. + uSpin * 3.));
      float r = (.12 + .92 * pow(hh, 1.3)) * (1. + .16 * (s3 - .5));
      float an = a0.y * 6.28318 + uTime * (.28 + .5 * (1. - hh)) * (1. + uSpin * 2.2) + (1. - hh) * 2.6;
      pa = O.xyz + vec3(cos(an) * r * 1.35, (hh - .52) * 1.75 + sin(uTime + s1 * 6.) * .03, sin(an) * r) * O.w;
      qA = qm(qa(vec3(0., 1., 0.), 1.5708 - an), qa(vec3(1., 0., 0.), -.5 + s2 * .5));
      sa = a0.w * O.w * smoothstep(0., .1, hh) * smoothstep(1., .92, hh);
    }
    vec3 pb = O.xyz + rot(R, b0.xyz * O.w); vec4 qB = qm(R, b1);
    if (dot(qA, qB) < 0.) qB = -qB;
    float t = clamp((uT - s1 * .42) / .58, 0., 1.); t = t * t * (3. - 2. * t);
    float air = sin(t * 3.14159);
    q = qm(qa(ax, air * (2.2 + s2 * 2.4)), normalize(mix(qA, qB, t)));
    c = mix(pa, pb, t) + air * vec3((s2 - .5) * 1.2, (s3 - .35) * .9, .35 + s1);
    s = mix(sa, b0.w * O.w, t) * (1. - .18 * air); bend += .25 * air;
    gold = kind > .5 && kind < 1.5 ? 1. : 0.; iris = kind > 1.5 ? 1. : 0.;
    if (gold > .5 && uLevel < 1.5 && g == (uScene == 1 ? 2 : 0)) {
      // Liquid fill. The surface stays level in the world while the star tilts.
      vec3 l = (pb - O.xyz) / max(O.w, .001);
      float lv = uLevel * 2.02 - 1.0 + (sin(l.x * 4.2 + uTime * 1.7) * .035 + sin(l.x * 9. - uTime * 2.6) * .014 + sin(l.z * 6. + uTime) * .02) * uWave;
      float lit = smoothstep(-.03, .03, lv - l.y);
      heat = exp(-abs(lv - l.y) * 15.) * step(.004, uLevel) * t;
      // Old reviews are plain paper in the funnel and turn gold once they're in the star.
      gold = uScene == 2 ? (s2 < .1 ? 1. : t) * mix(1., lit, t) : mix(1., lit, t);
      ghost = (1. - lit) * t;
    }
  }

  vec3 n = rot(q, vec3(0., 0., 1.));
  if (!still) {
    // The pointer parts the cards; a burst throws them out and back.
    vec4 cp = uVP * vec4(c, 1.);
    vec2 nd = (cp.xy / cp.w - uPtr) * vec2(uAspect, 1.);
    float e = exp(-dot(nd, nd) * 26.) * uPtrOn;
    c += n * e * (.06 + .16 * s2) + vec3(normalize(nd + .0001), 0.) * e * .04;
    q = qm(qa(normalize(vec3(-nd.y, nd.x, .001)), e * (.4 + .5 * s3)), q); bend += .2 * e;
    vec3 out_ = normalize(c - uObj[0].xyz + .001);
    c += (out_ * (.4 + s2 * 1.3) + vec3(0., 0., s3 * .8)) * uBurst; q = qm(qa(ax, uBurst * 4. * s1), q);
  }
  if (i == uFocus) {
    vec4 q2 = qa(normalize(vec3(.3, 1., 0.)), sin(uTime * .9) * .07);
    if (dot(q, q2) < 0.) q2 = -q2;
    float e = uFocusT * uFocusT * (3. - 2. * uFocusT);
    c = mix(c, uFocusPose.xyz, e) + vec3(0., sin(e * 3.14159) * .5, sin(e * 3.14159) * 1.1);
    q = normalize(mix(q, q2, e)); s = mix(s, uFocusPose.w, e);
    gold *= 1. - e; ghost *= 1. - e; iris *= 1. - e; heat = mix(heat, -1., e); ao = mix(ao, 1., e); bend *= 1. - e;
  }
  vec2 l = aQ * vec2(.075, .05) * s;
  vec3 w = c + rot(q, vec3(l, -bend * aQ.x * aQ.x * .05 * s));
  vN = rot(q, normalize(vec3(bend * aQ.x * 1.2, 0., 1.))); vW = w; vUV = aQ * .5 + .5;
  vK = vec4(gold, iris, ao, s2); vX = vec2(ghost + 4. * tile, heat);
  gl_Position = uVP * vec4(w, 1.);
}`;

export const CARD_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vN; in vec3 vW;
flat in vec4 vK; flat in vec2 vX;
uniform sampler2D uAtlas;
uniform vec3 uCam; uniform vec2 uRes, uGlow, uTilt;
out vec4 o;
${SKY}
// A small studio: a big softbox upper left, a strip light on the right, a violet floor.
vec3 env(vec3 r) {
  r.xy += uTilt * .35;
  vec3 c = mix(vec3(.10, .045, .26), vec3(.55, .47, .62), smoothstep(-.7, .9, r.y));
  float b = smoothstep(.28, .0, abs(r.x + .42) - .26) * smoothstep(.22, .0, abs(r.y - .52) - .24) * step(0., r.z + .2);
  c += vec3(1.7, 1.55, 1.32) * b;
  return c + vec3(.75, .6, 1.15) * smoothstep(.16, .0, abs(r.x - .8) - .06) * smoothstep(.7, .0, abs(r.y)) * .8;
}
void main() {
  vec2 p = (vUV - .5) * vec2(1.5, 1.);
  vec2 q = abs(p) - vec2(.75, .5) + .085;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .085;
  float a = clamp(.5 - d / max(fwidth(d), .002), 0., 1.);
  if (a < .04) discard;
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.), v = normalize(uCam - vW);
  float tile = floor(vX.x / 4. + .001), gh = vX.x - tile * 4.;
  vec2 uv = (vec2(vUV.x, 1. - vUV.y) + vec2(mod(tile, 4.), floor(tile / 4.))) / vec2(4., 2.);
  vec3 ink = gl_FrontFacing ? texture(uAtlas, uv).rgb : vec3(0.);
  float g = vK.x, r = vK.y, pa = clamp(1. - g - r - gh, 0., 1.), vary = .93 + .12 * vK.w;
  vec3 gold = mix(vec3(1., .67, .12), vec3(1., .79, .27), vK.w);
  vec3 base = vec3(.95, .91, .84) * vary * pa + gold * g + vec3(.42, .34, .95) * vary * r + vec3(.17, .11, .40) * gh;
  vec3 txt = vec3(.11, .06, .27) * pa + vec3(.42, .19, .01) * g + vec3(.93, .90, 1.) * r + vec3(.42, .34, .78) * gh;
  vec3 st = vec3(.94, .55, .05) * pa + vec3(.55, .24, .0) * g + vec3(1., .70, .2) * r + vec3(.50, .42, .86) * gh;
  vec3 av = vec3(.40, .32, .90) * pa + vec3(.72, .36, .03) * g + vec3(.70, .64, 1.) * r + vec3(.40, .32, .78) * gh;
  base = mix(base, txt, ink.r * mix(.92, .62, g)); base = mix(base, st, ink.g * mix(.95, .62, g)); base = mix(base, av, ink.b * .8);
  float df = clamp(dot(n, normalize(vec3(-.55, .78, .72))) * .72 + .28, 0., 1.);
  float bk = clamp(dot(n, normalize(vec3(.9, .1, -.25))), 0., 1.);
  float fr = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  vec3 R = reflect(-v, n), e = env(R);
  vec3 matte = base * (vec3(.27, .22, .33) + vec3(1.16, 1.07, .90) * df) + vec3(.30, .20, .75) * bk * .35 + e * (fr * .22 + gh * .13);
  vec3 metal = base * (vec3(.30, .20, .24) + vec3(.72, .62, .50) * df) + e * mix(gold, vec3(1., .93, .82), .18 + fr * .6) * .46 + vec3(.35, .2, .8) * bk * .25;
  vec3 c = mix(matte, metal, clamp(g, 0., 1.));
  c *= mix(mix(.66, 1.5, gh), 1., smoothstep(0., .055, -d)) * vK.z;
  c += vec3(1., .72, .28) * max(vX.y, 0.) * .55;
  c = mix(c, base * 1.03, max(-vX.y, 0.) * .88);   // the opened review is lit flat, to be read
  float z = length(uCam - vW), asp = uRes.x / uRes.y;
  c = mix(c, sky(gl_FragCoord.xy / uRes, uGlow, asp), smoothstep(10.5, 17., z) * .92);
  float m = max(max(c.r, c.g), c.b); c = c / (1. + m * .14) * 1.1; m = max(max(c.r, c.g), c.b);
  if (m > 1.) c = mix(c / m, mix(vec3(1., .985, .955), vec3(1., .93, .66), clamp(g, 0., 1.)), clamp((m - 1.) * 1.3, 0., .62));
  o = vec4(c, a);
}`;

export const FULL_VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, .9999, 1.); }`;

export const SKY_FS = `#version 300 es
precision highp float;
uniform vec2 uRes, uGlow; out vec4 o;
${SKY}
void main() { vec2 uv = gl_FragCoord.xy / uRes; o = vec4(sky(uv, uGlow, uRes.x / uRes.y), 1.); }`;

/**
 * Liquid glass. Page elements marked data-glass become lenses: their edges bend and split
 * the scene behind them, the middle is frosted so text stays readable, and nearby shapes
 * run into each other like drops of water.
 */
export const GLASS_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uDpr, uK, uTime;
uniform int uPanels;
uniform vec4 uRect[${MAX_PANELS}];
uniform vec2 uShape[${MAX_PANELS}];   // corner radius, hover
uniform vec3 uDrop;
uniform vec2 uLight;
out vec4 o;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float smin_(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float field(vec2 p) {
  float d = 1e5;
  for (int i = 0; i < uPanels; i++) d = smin_(d, box(p - uRect[i].xy, uRect[i].zw + uShape[i].y * 2.5 * uDpr, uShape[i].x), uK * uDpr);
  if (uDrop.z > .5) d = smin_(d, length(p - uDrop.xy) - uDrop.z, 44. * uDpr);
  return d;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / uRes;
  vec3 c = texture(uTex, uv).rgb;
  float d = field(p);
  if (d < 26. * uDpr) {
    float sh = field(p + vec2(0., 7. * uDpr));
    c *= 1. - .34 * smoothstep(22. * uDpr, -4. * uDpr, sh);
    if (d < 1.) {
      vec2 e = vec2(1.2 * uDpr, 0.);
      vec2 n = vec2(field(p + e.xy) - field(p - e.xy), field(p + e.yx) - field(p - e.yx));
      n = n / max(length(n), 1e-4);
      float bez = 17. * uDpr, t = clamp(1. + d / bez, 0., 1.);     // 1 at the rim, 0 inside
      float lens = t * t * t;
      vec2 off = -n * lens * 30. * uDpr / uRes;
      float blur = mix(8.5, .6, smoothstep(.15, .75, t)) * uDpr;
      vec3 g = vec3(0.);
      for (int i = 0; i < 10; i++) {
        float an = float(i) * 2.39996, ra = sqrt((float(i) + .5) / 10.) * blur;
        vec2 s = vec2(cos(an), sin(an)) * ra / uRes;
        float lod = mix(2.4, 0., smoothstep(.2, .7, t));
        g += vec3(textureLod(uTex, uv + off * .84 + s, lod).r, textureLod(uTex, uv + off + s, lod).g, textureLod(uTex, uv + off * 1.18 + s, lod).b);
      }
      g /= 10.;
      g = mix(g, vec3(.085, .050, .215), mix(.60, .10, smoothstep(0., .9, t)));
      vec2 L = normalize(vec2(-.5, .85) + uLight * .8);
      float hi = max(dot(n, L), 0.), lo = max(dot(n, -L), 0.);
      float rim = smoothstep(2.4 * uDpr, .4 * uDpr, abs(d + 1.3 * uDpr));
      g += rim * (vec3(1.) * (.16 + .95 * pow(hi, 2.2)) + vec3(1., .84, .62) * .42 * pow(lo, 3.));
      g += lens * (.17 * pow(hi, 2.) + .07) * vec3(.86, .82, 1.);
      g += .035 * smoothstep(.0, -60. * uDpr, d) * vec3(.7, .65, 1.);
      c = mix(c, g, clamp(.5 - d, 0., 1.));
    }
  }
  c += (hash(p) - .5) * .012;
  o = vec4(c, 1.);
}`;
