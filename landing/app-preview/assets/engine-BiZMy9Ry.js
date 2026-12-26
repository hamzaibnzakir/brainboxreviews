const $e=`#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`,vn=`${$e}
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uFloor, uUnit, uLit;
uniform vec3 uGlow;
uniform float uFillY;
out vec4 o;
vec3 wall(vec2 f) {
  vec2 p = (f - uGlow.xy) / uGlow.z;
  float r = length(p), an = mod(atan(p.x, p.y) + .6283, 1.2566) - .6283;
  // Distance from a soft star outline, so the halo has five arms.
  float s = r * mix(1., 1.55, smoothstep(0., .63, abs(an)));
  vec3 c = mix(vec3(.205, .115, .50), vec3(.050, .028, .145), smoothstep(.2, 4.4, r));
  c += vec3(.20, .13, .46) * exp(-s * .95);
  float low = smoothstep(.75, -.65, p.y - uFillY);
  return mix(c, vec3(1., .46, .15), exp(-max(s - .5, 0.) * 1.7) * .56 * low * uLit);
}
void main() {
  vec2 f = gl_FragCoord.xy;
  vec3 c = wall(vec2(f.x, max(f.y, uFloor)));
  float d = (uFloor - f.y) / uUnit;
  if (d > 0.) {
    vec2 m = vec2(f.x + sin(f.y * .11 / uUnit * 100. + f.x * .02) * d * uUnit * .02, 2. * uFloor - f.y) / uRes;
    vec3 r = textureLod(uTex, m, .4 + 4. * smoothstep(0., 1., d)).rgb;
    c = mix(c * mix(1., .52, smoothstep(0., .8, d)), r, .70 * exp(-d * 1.5));
    vec2 q = vec2((f.x - uGlow.x) / uGlow.z, d * uUnit / uGlow.z);
    c += vec3(1., .50, .17) * exp(-q.x * q.x * 2.2 - q.y * 3.4) * .26 * smoothstep(0., .16, d) * uLit;
  }
  o = vec4(c, 1.);
}`,mn=`
layout(location = 0) in vec3 aQ;
uniform highp sampler2D uData;
uniform mat4 uVP, uLightVP;
uniform vec3 uCam;
uniform int uScene, uBase;
uniform float uT, uTime, uFill, uFillY, uWave, uBurst, uAspect, uPtrOn, uSpin, uOnly, uComet, uFlow;
uniform vec2 uPtr;
uniform ivec3 uMark;
uniform vec4 uObj[3], uRot[3], uFrom, uQuiet[2], uOrb[9], uOrbQ[9];
uniform vec2 uHero;
out vec2 vUV; out vec3 vN; out vec3 vW; out vec3 vS; out float vE; out float vAo;
flat out vec4 vTile; flat out vec3 vPaper, vGlow, vK;
#ifdef LOOSE
out vec2 vP; flat out vec4 vB;
#endif

vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 qm(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec4 qa(vec3 a, float t) { return vec4(a * sin(t * .5), cos(t * .5)); }
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float ease(float t) { return t * t * (3. - 2. * t); }
vec4 D(int i, int r) { return texelFetch(uData, ivec2(i, r), 0); }

const vec2 WHOLE[8] = vec2[8](vec2(-.9, -1.), vec2(.9, -1.), vec2(1., -.86), vec2(1., .86), vec2(.9, 1.), vec2(-.9, 1.), vec2(-1., .86), vec2(-1., -.86));
// Light of a rating: five stars burn gold, one star is a dark ember.
vec3 hue(float r) {
  return r > 4.5 ? vec3(1., .70, .20) : r > 3.5 ? vec3(1., .53, .13) : r > 2.5 ? vec3(.95, .34, .17) : r > 1.5 ? vec3(.78, .18, .32) : vec3(.48, .12, .40);
}
// Atlas: 4 x 5 tiles. Eight printed reviews, then eight photos, then one double-size tile.
vec4 tile(float n) {
  return n > 15.5 ? vec4(0., .6, .5, .4) : n > 11.5 ? vec4(.5 + .25 * mod(n, 2.), .6 + .2 * floor((n - 12.) / 2.), .25, .2) : vec4(.25 * mod(n, 4.), .2 * floor(n / 4.), .25, .2);
}

// 0 on top of text, 1 away from it.
float clear(vec3 c) {
  vec4 p = uVP * vec4(c, 1.); float f = 1.;
  for (int k = 0; k < 2; k++) { vec2 e = abs(p.xy / p.w - uQuiet[k].xy) - uQuiet[k].zw; f *= smoothstep(.0, .16, max(e.x, e.y)); }
  return f;
}

void main() {
  int i = gl_InstanceID + uBase;
  float s1 = h1(float(i) + 1.), s2 = h1(float(i) + 37.), s3 = h1(float(i) + 91.);
  vec4 a0 = D(i, 0), a1 = D(i, 1), b0 = D(i, 2), b1 = D(i, 3), m = D(i, 4);
  float kind = m.x, group = m.y, print = m.w;
  vec3 ax = normalize(vec3(s1 - .5, s2 - .5, s3 - .5) + .001);
  vec3 c; vec4 q; float s, gold = 0., ink = 1.;
  vE = 0.; vAo = 1.; vGlow = vec3(0.); vPaper = vec3(.96, .92, .85) * (.94 + .1 * s2);
#ifdef LOOSE
  float bend = .22, fade = 1.;
  if (group > 39.5) {                       // moved by the page: opened, landing and waiting cards
    int k = int(m.z);
    c = uOrb[k].xyz; q = uOrbQ[k]; s = uOrb[k].w; bend = .1;
    if (k == 0) { print = uHero.x; bend = .16 * (1. - uHero.y); }
    fade = step(.001, s) * (k > 0 ? clear(c) : 1.);
  } else if (group > 29.5) {                // out of focus, far behind or right in front of the lens
    float w = uTime * (.10 + s2 * .10) + s1 * 6.28;
    c = b0.xyz + vec3(sin(w) * .22, cos(w * .8) * .26, 0.); q = qm(qa(ax, sin(w) * .5), b1); s = b0.w;
    fade = clear(c);
    gold = kind < 9. ? 1. : 0.;
  } else if (group > 19.5) {                // sparks that follow a new review into the star
    float u = clamp(uComet * 1.6 - s1 * .6, 0., 1.), e = ease(u);
    c = mix(uFrom.xyz + vec3(s2 - .5, s3 - .5, s1 - .5) * uFrom.w, uObj[0].xyz + vec3(s2 - .5, s3 - .5, .3) * uObj[0].w * .5, e);
    c.y += sin(u * 3.14159) * (.5 + s2 * .9); c.z += sin(u * 3.14159) * (.8 + s3);
    q = qm(qa(ax, u * 7. + s1 * 6.), b1); s = b0.w * sin(clamp(u, .001, .999) * 3.14159); gold = e; bend = .3;
  } else {                                  // travelling between two objects
    int g = int(group - 9.5);
    float u = fract(b0.x + uTime * (.055 + .03 * s2));
    vec4 A = uObj[g], B = uObj[g + 1];
    c = mix(A.xyz, B.xyz, ease(u));
    c.y += sin(u * 3.14159) * (.42 + b0.y * .55) * A.w; c.z += sin(u * 3.14159) * (.3 + b0.z * .8);
    q = qm(qa(ax, u * 6.283 + s1 * 3.), b1);
    s = a0.w * smoothstep(0., .16, u) * smoothstep(1., .84, u) * step(b0.w, uFlow);
    gold = g == 1 ? smoothstep(.35, .75, u) : 0.;
  }
  vPaper = mix(vPaper, vec3(1., .72, .26), gold); vGlow = vec3(1., .56, .14) * gold * .42;
  float blur = group > 39.5 ? .004 : .017 * max(abs(c.z) - 1.3, 0.) + .004;
  vec2 half_ = vec2(.075, .05) * s;
  vP = aQ.xy * (half_ + blur * 1.6); vB = vec4(half_, .011 * s, blur);
  vec3 l = vec3(vP, -bend * aQ.x * aQ.x * .05 * s);
  vec3 n = normalize(vec3(bend * aQ.x * 1.2, 0., 1.));
  vUV = vP / half_ * .5 + .5;
  vK = vec3(m.x, mix(1., .75, gold), 0.);
  float alpha = fade * smoothstep(17., 11., uCam.z - c.z) * clamp(1.15 - blur * 7., .25, 1.);
#else
  int g = int(group + .5), corner = int(aQ.x);
  vec4 O = uObj[g], R = uRot[g];
  vec3 pa = a0.xyz; vec4 qA = a1; float sa = a0.w;
  if (uScene == 2) {                        // cards circle down a funnel
    float hh = fract(a0.x - uTime * .035 * (1. + uSpin * 3.));
    float r = (.12 + .92 * pow(hh, 1.3)) * (1. + .16 * (s3 - .5));
    float an = a0.y * 6.28318 + uTime * (.28 + .5 * (1. - hh)) * (1. + uSpin * 2.2) + (1. - hh) * 2.6;
    pa = O.xyz + vec3(cos(an) * r * 1.35, (hh - .52) * 1.75 + sin(uTime + s1 * 6.) * .03, sin(an) * r) * O.w;
    qA = qm(qa(vec3(0., 1., 0.), 1.5708 - an), qa(vec3(1., 0., 0.), -.5 + s2 * .5));
    sa = a0.w * O.w * smoothstep(0., .1, hh) * smoothstep(1., .92, hh);
  }
  vec3 pb = O.xyz + rot(R, b0.xyz * O.w); vec4 qB = qm(R, b1);
  if (dot(qA, qB) < 0.) qB = -qB;
  float t = ease(clamp((uT - s1 * .42) / .58, 0., 1.)), air = sin(t * 3.14159);
  q = qm(qa(ax, air * (2.2 + s2 * 2.4)), normalize(mix(qA, qB, t)));
  c = mix(pa, pb, t) + air * vec3((s2 - .5) * 1.2, (s3 - .35) * .9, .35 + s1);
  s = mix(sa, b0.w * O.w, t);

  vec4 pp = D(i, 5 + max(corner - 1, 0) / 2);
  vec2 P = corner == 0 ? (D(i, 5).xy + D(i, 6).zw + D(i, 8).xy) / 3. : (corner - 1) % 2 == 0 ? pp.xy : pp.zw;
  vE = corner == 0 ? 0. : 1.;
  if (uScene == 2 && corner > 0) P = mix(WHOLE[min(corner - 1, 7)], P, t);   // whole in the funnel, trimmed as they land
  vec3 l = vec3(P * vec2(.075, .05) * s, 0.), n = vec3(0., 0., 1.);
  vUV = P * .5 + .5;
  vK = vec3(kind, 1., 0.);

  if (kind < 9.) {                          // the star
    vec3 lp = b0.xyz + rot(b1, l / max(O.w, .001));
    float an = abs(mod(atan(lp.x, lp.y), 1.2566) - .6283), r = length(lp.xy);
    vAo = 1. - .5 * exp(-r * sin(an) * 11.) * smoothstep(1.1, .3, r);   // darker along the folds
    float on = smoothstep(-.5, .5, uFill - m.z);
    float flare = exp(-abs(uFill - m.z) * .22) * uWave;
    if (uOnly > .5) on *= abs(kind - uOnly) < .5 ? 1. : .10;
    if (uScene == 2) on *= t;
    if (i == uMark.z) flare += .30 + .30 * sin(uTime * 2.1);
    if (i == uMark.x) flare += .55;
    vec3 h = hue(kind);
    vPaper = mix(vec3(.225, .165, .50) * (.85 + .35 * s2), h * (.74 + .24 * s3), on);
    if (uScene == 2) vPaper = mix(vec3(.96, .92, .85) * (.9 + .14 * s2), vPaper, t);
    // A lamp in the middle: hottest there, and it shines a little way up into the unlit cards.
    vGlow = h * (.16 + .62 * exp(-r * r * 4.2)) * on * (uOnly > .5 ? 1.7 : 1.) + h * flare * .7;
    vGlow += vec3(1., .42, .16) * (1. - on) * exp(-max(lp.y - uFillY, 0.) * 6.5) * .34 * t * step(uOnly, .5);
    vK.y = mix(.34, .8, on);
    if (uScene == 2) { vK.y = mix(1., vK.y, t); vGlow = mix(vec3(.17, .12, .07), vGlow, t); }
    if (m.w > 7.5) { vK.z = on; vK.y = on; }
  } else if (kind > 10.5) vPaper = vec3(.44, .35, .97) * (.92 + .12 * s2);
  else vPaper *= vec3(1., .94, .84);        // brown card for the parcel and the envelope

  // The pointer lifts the cards it passes; a burst throws them out and back.
  vec4 cp = uVP * vec4(c, 1.);
  vec2 nd = (cp.xy / cp.w - uPtr) * vec2(uAspect, 1.);
  float e = exp(-dot(nd, nd) * 34.) * uPtrOn, bend = 0.;
  vec3 face_ = rot(q, vec3(0., 0., 1.));
  c += face_ * e * (.05 + .10 * s2);
  q = qm(qa(normalize(vec3(-nd.y, nd.x, .001)), e * (.22 + .3 * s3)), q);
  c += (normalize(c - uObj[0].xyz + .001) * (.4 + s2 * 1.3) + vec3(0., 0., s3 * .8)) * uBurst; q = qm(qa(ax, uBurst * 4. * s1), q);
  if (i == uMark.y) l *= 0.;                // its loose twin is on show instead
#endif
  vec3 w = c + rot(q, l);
#ifdef SHADOW
  gl_Position = uLightVP * vec4(w, 1.);
#else
  vN = rot(q, n); vW = w; vTile = tile(print);
  vS = (uLightVP * vec4(w, 1.)).xyz * .5 + .5;
#ifdef LOOSE
  vAo = alpha; vK.z = print > 7.5 ? 1. : 0.; vE = group > 39.5 && m.z < .5 ? uHero.y : 0.;
#endif
  gl_Position = uVP * vec4(w, 1.);
#endif
}`,pn=`
#ifdef LOOSE
in vec2 vP; flat in vec4 vB; in float vAo;
void main() { vec2 q = abs(vP) - vB.xy; if (max(q.x, q.y) > 0.) discard; }
#else
void main() {}
#endif`,dn=`
in vec2 vUV; in vec3 vN; in vec3 vW; in vec3 vS; in float vE; in float vAo;
flat in vec4 vTile; flat in vec3 vPaper, vGlow, vK;
#ifdef LOOSE
in vec2 vP; flat in vec4 vB;
#endif
uniform sampler2D uAtlas; uniform sampler2DShadow uShadow;
uniform vec3 uCam; uniform vec2 uTilt;
out vec4 o;
const vec3 L = vec3(-.4851, .6063, .6305);
// What the cards mirror: a big softbox upper left, a strip light on the right, a violet floor.
vec3 env(vec3 r) {
  r.xy += uTilt * .3;
  vec3 c = mix(vec3(.09, .045, .24), vec3(.50, .43, .66), smoothstep(-.7, .9, r.y));
  c += vec3(1.75, 1.6, 1.38) * smoothstep(.34, .0, abs(r.x + .36) - .30) * smoothstep(.26, .0, abs(r.y - .52) - .22) * step(-.2, r.z);
  return c + vec3(.70, .56, 1.15) * smoothstep(.18, .0, abs(r.x - .74) - .06) * smoothstep(.8, .0, abs(r.y)) * .9;
}
float lamp() {
  if (vS.x < 0. || vS.y < 0. || vS.x > 1. || vS.y > 1.) return 1.;
  vec2 t = 1.35 / vec2(textureSize(uShadow, 0));
  float z = vS.z - .0012;
  return .25 * (texture(uShadow, vec3(vS.xy + t * vec2(.4, 1.1), z)) + texture(uShadow, vec3(vS.xy + t * vec2(-1.1, .4), z))
    + texture(uShadow, vec3(vS.xy + t * vec2(-.4, -1.1), z)) + texture(uShadow, vec3(vS.xy + t * vec2(1.1, -.4), z)));
}
void main() {
  float a = 1.;
#ifdef LOOSE
  vec2 q = abs(vP) - vB.xy + vB.z;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - vB.z, soft = max(vB.w, fwidth(d));
  a = smoothstep(soft, -soft, d) * vAo;
  if (a < .004) discard;
  float ao = 1., show = vE, bias = log2(1. + vB.w * 260.);
#else
  float ao = vAo, show = 0., bias = -.35;
#endif
  bool front = gl_FrontFacing;
  vec3 n = normalize(vN) * (front ? 1. : -1.), v = normalize(uCam - vW);
  vec2 uv = clamp(vec2(vUV.x, 1. - vUV.y), .004, .996);
  vec3 t = texture(uAtlas, vTile.xy + uv * vTile.zw, bias).rgb;
  float dark = front ? vK.y : 0., own = front ? vK.z : 0.;
  // Printed tiles: red is text, green is the row of stars (lit up to the rating), blue the avatar.
  float star = t.g * mix(.28, 1., step(floor((uv.x - .06) / .125), vK.x - .5));
  float inked = max(t.r, max(star * .8, t.b * .7)) * dark * (1. - own);
  bool lit = vGlow.r > .2 && vK.x < 9.;
  vec3 inkc = lit ? vPaper * .16 : vK.y < .5 ? vec3(.66, .58, .98) : vec3(.13, .08, .29);
  vec3 starc = lit ? vPaper * .10 : vK.y < .5 ? vec3(.74, .66, 1.) : vec3(.93, .55, .06);
  vec3 base = mix(vPaper, star > t.r ? starc : t.b > t.r ? vec3(.42, .34, .92) : inkc, inked);
  base = mix(base, t, own);

  float sh = lamp();
  float key = max(dot(n, L), 0.) * sh, back = max(dot(n, normalize(vec3(.85, .05, -.35))), 0.);
  float fr = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  vec3 e = env(reflect(-v, n)) * (.35 + .65 * sh);
  vec3 amb = mix(vec3(.17, .11, .36), vec3(.46, .42, .60), n.y * .5 + .5) * ao;
  float smoke = vK.y < .5 ? 1. : 0.;       // cards that aren't lit yet are smoked glass
  vec3 c = base * (amb + vec3(1.28, 1.10, .86) * key * mix(.9, .55, smoke)) + vec3(.32, .20, .80) * back * .4;
  c += e * (fr * .35 + mix(lit ? .13 : .05, .30, smoke) * (.35 + .65 * ao)) * mix(vec3(1.), vPaper * 1.2, lit ? .7 : 0.);
  // Light from inside comes through the paper, is stopped by ink, and leaks out along cut edges.
  float cut = pow(max(vE, 0.), 7.) * (1. - show);
  c += vGlow * mix(vec3(1.), t * 1.3, own) * (1. - inked * .82) * (.62 + .38 * ao) * (1. + cut * .9);
  c += vec3(.48, .40, .90) * cut * smoke * .16;
  c = mix(c, base, show * .9);             // the opened review is lit flat, to be read
  float m = max(max(c.r, c.g), c.b); c = c / (1. + m * .13) * 1.1; m = max(max(c.r, c.g), c.b);
  if (m > 1.) c = mix(c / m, vec3(1., .96, .80), clamp((m - 1.) * .62, 0., .6));
  o = vec4(c, a);
}`,xn=`${$e}
layout(location = 0) in vec4 aP;
uniform mat4 uVP; uniform vec4 uObj, uRot;
out vec4 vP;
void main() {
  vec3 v = aP.xyz * uObj.w; vec4 q = uRot;
  gl_Position = uVP * vec4(uObj.xyz + v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v), 1.); vP = aP;
}`,En=`${$e}
in vec4 vP; uniform float uFillY, uT, uOnly; out vec4 o;
void main() {
  float on = smoothstep(.05, -.05, vP.y - uFillY) * uT * (uOnly > .5 ? .10 : 1.), rim = smoothstep(.975, .99, vP.w);
  vec3 dim = mix(vec3(.050, .028, .135), vec3(.40, .32, .78), rim);
  vec3 hot = mix(mix(vec3(1., .88, .56), vec3(.96, .44, .07), smoothstep(.0, .7, vP.w)), vec3(1., .78, .36), rim);
  o = vec4(mix(dim, hot, on), 1.);
}`,Jt=`#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, .9999, 1.); }`,gn=`${$e}
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uDpr, uK, uTime;
uniform int uPanels;
uniform vec4 uRect[8];
uniform vec2 uShape[8];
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
vec3 T(vec2 uv, float l) { return textureLod(uTex, uv, l).rgb; }
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / uRes, px = uDpr / uRes;
  vec3 c = T(uv, 0.);
  // Bloom: only warm light spreads, so the violet room stays deep.
  vec2 j = px * 13.;
  vec3 far = .25 * (T(uv + j * vec2(1., .5), 5.) + T(uv + j * vec2(-.5, 1.), 5.) + T(uv + j * vec2(-1., -.5), 5.) + T(uv + j * vec2(.5, -1.), 5.));
  vec3 near = T(uv, 3.);
  float warm = max(far.r - far.b, 0.) + .5 * max(near.r - near.b, 0.);
  c += vec3(1., .50, .18) * warm * .20;
  float d = field(p);
  if (d < 30. * uDpr) {
    float sh = field(p + vec2(0., 9. * uDpr));
    c *= 1. - .42 * smoothstep(24. * uDpr, -6. * uDpr, sh);
    c += far * vec3(1.5, 1.2, 1.) * .55 * smoothstep(11. * uDpr, 0., abs(field(p + vec2(0., 13. * uDpr)) + 5. * uDpr)) * step(0., d);
    if (d < 1.) {
      vec2 e = vec2(1.2 * uDpr, 0.);
      vec2 n = vec2(field(p + e.xy) - field(p - e.xy), field(p + e.yx) - field(p - e.yx));
      n /= max(length(n), 1e-4);
      float t = clamp(1. + d / (22. * uDpr), 0., 1.);
      float lens = t * t * t;
      vec2 off = -n * (lens * 46. + t * 5.) * px;
      float edge = smoothstep(.12, .7, t), blur = mix(9., .7, edge);
      vec3 g = vec3(0.);
      for (int i = 0; i < 6; i++) {
        float an = float(i) * 2.39996, ra = sqrt((float(i) + .5) / 6.) * blur;
        vec2 s = uv + vec2(cos(an), sin(an)) * ra * px;
        if (edge > 0.) g += vec3(T(s + off * .76, mix(2.8, .3, edge)).r, T(s + off, mix(2.8, .3, edge)).g, T(s + off * 1.26, mix(2.8, .3, edge)).b);
        else g += T(s + off, 2.8);
      }
      g /= 6.;
      g += vec3(1., .50, .18) * warm * .16;
      g = mix(g, vec3(.080, .046, .205), mix(.56, .04, smoothstep(0., .95, t)));
      vec2 K = normalize(vec2(-.5, .85) + uLight * .8);
      float hi = max(dot(n, K), 0.), lo = max(dot(n, -K), 0.);
      // Outer skin, the dark line where the edge turns away, then the inner edge catching light.
      float skin = smoothstep(2. * uDpr, .3 * uDpr, abs(d + 1.2 * uDpr)), inner = smoothstep(1.6 * uDpr, 0., abs(d + 7.5 * uDpr));
      g *= 1. - .30 * smoothstep(3.4 * uDpr, 0., abs(d + 4.4 * uDpr)) * (1. - hi * .6);
      g += skin * (vec3(1.) * (.09 + 1.1 * pow(hi, 2.6)) + vec3(1., .84, .62) * .5 * pow(lo, 3.));
      g += inner * (vec3(1., .92, .84) * .26 * pow(lo, 3.) + vec3(1.) * .10 * pow(hi, 4.));
      g += lens * (.20 * pow(hi, 2.) + .05) * vec3(.86, .82, 1.);
      c = mix(c, g, clamp(.5 - d, 0., 1.));
    }
  }
  c += (hash(p) - .5) * .014;
  o = vec4(c, 1.);
}`;let Ve=7;function yn(t){Ve=t}function $(){return Ve=Ve*16807%2147483647,(Ve-1)/2147483646}const T=(t,a)=>t+(a-t)*$(),X=(t,a,f)=>t<a?a:t>f?f:t;function De(t){const a=Math.hypot(...t)||1;return[t[0]/a,t[1]/a,t[2]/a]}const K=(t,a)=>[t[1]*a[2]-t[2]*a[1],t[2]*a[0]-t[0]*a[2],t[0]*a[1]-t[1]*a[0]];function Xe(t,a){return[t[3]*a[0]+t[0]*a[3]+t[1]*a[2]-t[2]*a[1],t[3]*a[1]-t[0]*a[2]+t[1]*a[3]+t[2]*a[0],t[3]*a[2]+t[0]*a[1]-t[1]*a[0]+t[2]*a[3],t[3]*a[3]-t[0]*a[0]-t[1]*a[1]-t[2]*a[2]]}const st=(t,a,f,i)=>{const c=Math.sin(i/2);return[t*c,a*c,f*c,Math.cos(i/2)]},ie=(t,a,f)=>Xe(st(0,0,1,f),Xe(st(0,1,0,a),st(1,0,0,t)));function ct(t,a){const f=[t[0],t[1],t[2]],i=K(f,a),c=K(f,[i[0]+t[3]*a[0],i[1]+t[3]*a[1],i[2]+t[3]*a[2]]);return[a[0]+2*c[0],a[1]+2*c[1],a[2]+2*c[2]]}function lt(){const t=[T(-1,1),T(-1,1),T(-1,1),T(-1,1)],a=Math.hypot(...t)||1;return[t[0]/a,t[1]/a,t[2]/a,t[3]/a]}const Pe=(t,a)=>t[0]*a[0]+t[1]*a[1]+t[2]*a[2];function Tn(t,a){const f=De(t);let i=K(a,f);Math.hypot(...i)<.001&&(i=K([0,0,-1],f)),i=De(i);const c=K(f,i),u=i[0]+c[1]+f[2];if(u>0){const h=Math.sqrt(u+1)*2;return[(c[2]-f[1])/h,(f[0]-i[2])/h,(i[1]-c[0])/h,h/4]}if(i[0]>c[1]&&i[0]>f[2]){const h=Math.sqrt(1+i[0]-c[1]-f[2])*2;return[h/4,(c[0]+i[1])/h,(f[0]+i[2])/h,(c[2]-f[1])/h]}if(c[1]>f[2]){const h=Math.sqrt(1+c[1]-i[0]-f[2])*2;return[(c[0]+i[1])/h,h/4,(f[1]+c[2])/h,(f[0]-i[2])/h]}const o=Math.sqrt(1+f[2]-i[0]-c[1])*2;return[(f[0]+i[2])/o,(f[1]+c[2])/o,o/4,(i[1]-c[0])/o]}const Se=10,se=10,ht=11,bn=t=>Math.abs(t.reduce((a,[f,i],c)=>a+f*t[(c+1)%t.length][1]-i*t[(c+1)%t.length][0],0))/2;function wn(t,a,f,i){const c=Math.hypot(f[0]-a[0],f[1]-a[1])||1,u=h=>((f[0]-a[0])*(h[1]-a[1])-(f[1]-a[1])*(h[0]-a[0]))/c-i,o=[];return t.forEach((h,d)=>{const E=t[(d+1)%t.length],p=u(h),w=u(E);p>=0&&o.push(h),p>=0!=w>=0&&o.push([h[0]+(E[0]-h[0])*p/(p-w),h[1]+(E[1]-h[1])*p/(p-w)])}),o}const tn=(t,a,f)=>[[f-t,-a],[t-f,-a],[t,f-a],[t,a-f],[t-f,a],[f-t,a],[-t,a-f],[-t,f-a]],Rn=tn(1,1,.12).flat();function _e(t,a,f={}){const i=f.up??[0,1,0],[c,u,o]=t,h=De(K([u[0]-c[0],u[1]-c[1],u[2]-c[2]],[o[0]-c[0],o[1]-c[1],o[2]-c[2]])),d=De(K(i,h)),E=K(h,d),p=t.map(S=>[Pe(S,d),Pe(S,E)]),w=Pe(c,h),_=Pe(E,i),R=w*Pe(h,i),j=.1*a/_,te=.15*a,ee=f.gap??.007,Q=Tn(h,i),ne=p.map(S=>S[1]),ce=p.map(S=>S[0]),k=[];for(let S=Math.floor((Math.min(...ne)*_+R)/(.1*a));S<=Math.ceil((Math.max(...ne)*_+R)/(.1*a));S++){const I=((S+.5)*.1*a-R)/_,le=(S%2?.5:0)+(f.shift??0);for(let be=Math.floor(Math.min(...ce)/te-le-1);be<=Math.max(...ce)/te-le+1;be++){const fe=(be+le+.5)*te;let M=tn(te/2-ee/2,j/2-ee/2,ee<.005?.004:.012).map(([A,C])=>[A+fe,C+I]);p.forEach((A,C)=>{M=wn(M,A,p[(C+1)%p.length],ee/2)});const qe=M.length>2?bn(M)/(te*j):0;if(qe<.025)continue;for(;M.length>Se;){const A=M.map((C,ue)=>Math.hypot(C[0]-M[(ue+1)%M.length][0],C[1]-M[(ue+1)%M.length][1]));M.splice(A.indexOf(Math.min(...A)),1)}for(;M.length<Se;)M.push(M[M.length-1]);const Y=.006+$()*(f.lift??.024);k.push({p:[0,1,2].map(A=>d[A]*fe+E[A]*I+h[A]*(w+Y)),q:Xe(Q,ie(-.05-$()*.05,T(-.03,.03),0)),s:a,kind:typeof f.kind=="function"?f.kind(fe,I):f.kind??se,poly:M.flatMap(([A,C])=>[(A-fe)/(.075*a),(C-I)/(.05*a)]),area:qe})}}return k}const An=.5,Ge=.34,We=Array.from({length:10},(t,a)=>{const f=Math.PI/2+a*Math.PI/5,i=a%2?An:1;return[Math.cos(f)*i,Math.sin(f)*i]});function vt(t,a={}){let f=[];for(let i=14/Math.sqrt(t),c=1e9;i>.3;i*=.97){yn(11);const u=We.flatMap(([h,d],E)=>{const[p,w]=We[(E+1)%10];return _e([[0,0,Ge],[h,d,0],[p,w,0]],i,{kind:5,shift:E*.37,...a})}),o=Math.abs(u.filter(h=>h.area>.25).length-t);if(o<c)c=o,f=u;else if(o>c+t*.1)break}return f.sort((i,c)=>i.p[1]-c.p[1])}const nn=(t,a,f)=>t.map(i=>({...i,p:[a[0]+i.p[0]*f,a[1]+i.p[1]*f,a[2]+i.p[2]*f],s:i.s*f}));function Mn(t){const f=c=>Math.abs(c)<.13?ht:se,i=(c,u,o)=>{const h=K(u,c),d=(E,p)=>c.map((w,_)=>(w+h[_]*E+u[_]*p)*.68);return _e([d(-1,-1),d(1,-1),d(1,1),d(-1,1)],t,{up:u,kind:o,lift:.014,gap:.0015})};return[...i([0,0,1],[0,1,0],f),...i([0,1,0],[0,0,-1],f),...i([1,0,0],[0,1,0],se),...i([-1,0,0],[0,1,0],se),...nn(vt(40,{kind:5}),[.36,.34,.68+.05],.24)]}function Fn(t){return[..._e([[-1.02,-.68,0],[1.02,-.68,0],[1.02,.68,0],[-1.02,.68,0]],t,{lift:.012,gap:.0015}),..._e([[0,-.1,.12],[1.02,.68,.05],[0,.68,.05]],t,{kind:ht,lift:.012,gap:.0015}),..._e([[0,-.1,.12],[0,.68,.05],[-1.02,.68,.05]],t,{kind:ht,lift:.012,gap:.0015}),...nn(vt(40,{kind:5}),[0,-.06,.12+.03],.27)]}const Pn=t=>t>15?[0,3]:t>11?[2+t%2,3+(t-12>>1)]:[t%4,t>>2],ye="Inter, -apple-system, 'Segoe UI', Arial, sans-serif";function mt(t,a,f){const i=document.createElement("canvas");i.width=t,i.height=a;const c=i.getContext("2d");return c.fillStyle=f,c.fillRect(0,0,t,a),{c:i,x:c}}function on(t,a,f,i){t.beginPath();for(let c=0;c<10;c++){const u=-Math.PI/2+c*Math.PI/5,o=c%2?i*.48:i;t.lineTo(a+Math.cos(u)*o,f+Math.sin(u)*o)}t.closePath(),t.fill()}function Te(t,a,f,i,c,u,o){const h=a.replace(/\s+/g," ").trim().split(" ");let d=0;for(let E=0;E<h.length&&d<u;d++){let p=h[E++];for(;E<h.length&&t.measureText(`${p} ${h[E]}`).width<=c;)p+=` ${h[E++]}`;for(d===u-1&&E<h.length&&(p+="…");p.length>1&&t.measureText(p).width>c;)p=`${p.slice(0,-2)}…`;t.fillText(p,f,i+d*o)}return d}function Sn(t,a,f){const{c:i,x:c}=mt(a,f,"#000"),u=a/512;c.globalCompositeOperation="lighter",c.fillStyle="#0f0";for(let o=0;o<5;o++)on(c,(63+o*64)*u,70*u,31*u);if(!t){c.fillStyle="rgb(170,0,0)";for(const[o,h]of[[138,380],[196,430],[254,300]])c.fillRect(38*u,o*u,h*u,22*u);return i}return c.fillStyle="#f00",c.font=`750 ${50*u}px ${ye}`,Te(c,t.title||t.body,36*u,166*u,440*u,1,0),c.font=`500 ${35*u}px ${ye}`,Te(c,t.body||t.title,36*u,218*u,440*u,2,45*u),c.fillStyle="#00f",c.beginPath(),c.arc(54*u,304*u,18*u,0,7),c.fill(),c.fillStyle="rgb(200,0,0)",c.font=`650 ${29*u}px ${ye}`,Te(c,t.author,86*u,314*u,380*u,1,0),i}function rn(t,a,f,i,c,u){const o=Math.max(c/a.naturalWidth,u/a.naturalHeight);t.drawImage(a,(a.naturalWidth-c/o)/2,(a.naturalHeight-u/o)/2,c/o,u/o,f,i,c,u)}function _n(t,a,f){const{c:i,x:c}=mt(a,f,"#fffaf0");return rn(c,t,a*.03,a*.03,a*.94,f-a*.06),i}function Zt(t,a,f,i){const{c,x:u}=mt(a,f,"#fdfaf3"),o=a/512;if(!t){u.fillStyle="#e9e2ee";for(const[p,w]of[[44,190],[100,330],[146,420],[178,400],[210,250]])u.fillRect(36*o,p*o,w*o,14*o);return c}const h=i?168*o:0;i&&rn(u,i,a-h,0,h,f);const d=a-h-64*o;for(let p=0;p<5;p++)u.fillStyle=p<t.rating?"#f0a01c":"#e4dcec",on(u,(47+p*31)*o,52*o,14.5*o);u.fillStyle="#17103a",u.font=`700 ${27*o}px ${ye}`;const E=t.title?78+Te(u,t.title,34*o,106*o,d,2,32*o)*32:78;return u.fillStyle="#3b3357",u.font=`450 ${20.5*o}px ${ye}`,Te(u,t.body,34*o,(E+30)*o,d,E>120?4:5,28*o),u.fillStyle="#6a6284",u.font=`650 ${18*o}px ${ye}`,Te(u,t.author,34*o,312*o,d,1,0),c}const W=100,N=9,Ce=[-.4851,.6063,.6305],en=10,ft=9;function He(t,a,f){const i=t.createProgram(),c=[[t.VERTEX_SHADER,a],[t.FRAGMENT_SHADER,f]].map(([u,o])=>{const h=t.createShader(u);return t.shaderSource(h,o),t.compileShader(h),t.attachShader(i,h),h});return t.linkProgram(i),()=>{if(!t.getProgramParameter(i,t.LINK_STATUS))throw new Error(t.getProgramInfoLog(i)||c.map(h=>t.getShaderInfoLog(h)).join(" ")||"link");const u={},o=t.getProgramParameter(i,t.ACTIVE_UNIFORMS);for(let h=0;h<o;h++){const d=t.getActiveUniform(i,h).name;u[d.replace(/\[0\]$/,"")]=t.getUniformLocation(i,d)}return{p:i,u}}}function Dn(t,a){return t>a*1.35?t/Math.round(t/a):t*Math.max(1,Math.round(a/t))}const ge=(t,a,f)=>t+(a-t)*f,Ee=t=>t*t*(3-2*t);function ut(t,a,f,i=0){const c=t.q[0]*a.q[0]+t.q[1]*a.q[1]+t.q[2]*a.q[2]+t.q[3]*a.q[3]<0?-1:1,u=t.q.map((d,E)=>ge(d,a.q[E]*c,f)),o=Math.hypot(...u)||1,h=Math.sin(f*Math.PI)*i;return{p:[ge(t.p[0],a.p[0],f),ge(t.p[1],a.p[1],f)+h*.4,ge(t.p[2],a.p[2],f)+h],q:u.map(d=>d/o),s:ge(t.s,a.s,f)}}function qn(t,a,f){const i={flow:.6,...f},c=matchMedia("(prefers-reduced-motion: reduce)").matches,u=t.clientWidth<640,o=a.getContext("webgl2",{alpha:!1,antialias:!1,powerPreference:"default"});if(!o)throw new Error("WebGL2 is not available");const h=t.querySelector("[data-anchor]"),d=Math.min(h?.clientWidth??300,h?.clientHeight??300)/2,E=X(1.47*d*d/560,42,125),p=t.clientWidth/W/2,w=t.clientHeight/W/2,_=[],R=vt(Dn(i.history?.goal??E,E)),j=i.scene==="flow"?2:0,te=()=>i.scene==="vortex"?[$(),$(),0,T(1.3,2.3)]:[T(-p,p)*1.3,T(-w,w)*1.4,T(-5,3),T(.8,1.3)],ee=(e,r,s,l=0)=>_.push({a:te(),aq:lt(),b:[e.p[0],e.p[1],e.p[2]-l,e.s],bq:e.q,kind:e.kind,group:r,at:s,print:Math.floor($()*8),poly:e.poly});if(R.forEach((e,r)=>ee(e,j,r)),i.scene==="flow"){const e=u?1.9:1.5;[Mn(e),Fn(e)].forEach((r,s)=>r.forEach(l=>ee(l,s,-99)))}if(i.scene==="vortex")for(let e=u?260:520;e>0;e--){const r=Math.floor($()*R.length);ee(R[r],0,r,.02)}const Q=_.length,ne=(e,r,s,l=se,m=lt(),x=0)=>_.push({a:r,aq:lt(),b:s,bq:m,kind:l,group:e,at:x,print:_.length%8,poly:Rn}),ce=Array.from({length:u?6:15},(e,r)=>r>(u?4:11)?[T(-p,p)*.5,(r%2?1:-1)*w*.52,T(3.2,4.4),T(1.7,2.3)]:[T(-p,p)*1.25,T(-w,w)*1.2,T(-5.5,-1.8),T(1.9,2.9)]).sort((e,r)=>e[2]-r[2]);if(ce.forEach(e=>ne(30,e,e,$()<.25?5:se,ie(T(-.7,.7),T(-.9,.9),T(-.5,.5)))),i.scene==="flow"){const e=u?60:110;for(let r=0;r<e;r++)ne(10+r%2,[0,0,0,T(1.6,2.4)],[$(),$(),$(),(r+.5)/e])}for(let e=0;e<16;e++)ne(20,[0,0,0,0],[0,0,0,T(1.4,2.4)]);for(let e=ft-1;e>=0;e--)ne(40,[0,0,0,0],[0,0,0,0],se,[0,0,0,1],e);const k=_.length,S=new Float32Array(k*en*4);_.forEach((e,r)=>{[e.a,e.aq,e.b,e.bq,[e.kind,e.group,e.at,e.print]].forEach((s,l)=>S.set(s,(l*k+r)*4));for(let s=0;s<Se*2;s++)S[((5+(s>>2))*k+r)*4+(s&3)]=e.poly[s]});const I=(e,r,s)=>S[(4*k+e)*4+r]=s,le=`#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`,[be,fe,M,qe,Y,A,C]=[...["",`#define LOOSE
`,`#define SHADOW
`,`#define SHADOW
#define LOOSE
`].map((e,r)=>He(o,le+e+mn,le+e+(r>1?pn:dn))),He(o,Jt,vn),He(o,xn,En),He(o,Jt,gn)].map(e=>e()),ue=(e,r,s)=>{const l=o.createVertexArray();return o.bindVertexArray(l),o.bindBuffer(o.ARRAY_BUFFER,o.createBuffer()),o.bufferData(o.ARRAY_BUFFER,new Float32Array(r),o.STATIC_DRAW),o.enableVertexAttribArray(0),o.vertexAttribPointer(0,e,o.FLOAT,!1,0,0),o.bindBuffer(o.ELEMENT_ARRAY_BUFFER,o.createBuffer()),o.bufferData(o.ELEMENT_ARRAY_BUFFER,new Uint16Array(s),o.STATIC_DRAW),{vao:l,n:s.length}},pt=o.createVertexArray(),dt=[...Array(Se).keys()],xt=ue(3,[0,...dt.map(e=>e+1)].flatMap(e=>[e,0,0]),dt.flatMap(e=>[0,e+1,(e+1)%Se+1])),Et=[...Array(7).keys()],gt=ue(3,[-1,1].flatMap(e=>Et.flatMap(r=>[r/3-1,e,0])),Et.slice(1).flatMap(e=>[e-1,e,e+6,e,e+7,e+6])),yt=(e,r,s)=>We.flatMap(([l,m])=>[l*e,m*e,r,s]),Tt=ue(4,[0,0,Ge-.045,0,0,0,-Ge,0,...yt(.95,Ge*.05-.04,.95),...yt(1.014,.004,1)],We.flatMap((e,r)=>{const s=(r+1)%10;return[0,r+2,s+2,r+2,r+12,s+12,r+2,s+12,s+2,1,s+12,r+12]})),oe=(e,r)=>{o.activeTexture(o.TEXTURE0+e),o.bindTexture(o.TEXTURE_2D,r)},Oe=(e,r)=>{o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,e),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,r),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE)},bt=o.createTexture();oe(0,bt),o.texImage2D(o.TEXTURE_2D,0,o.RGBA32F,k,en,0,o.RGBA,o.FLOAT,S),Oe(o.NEAREST,o.NEAREST);const wt=()=>{oe(0,bt),o.texSubImage2D(o.TEXTURE_2D,0,0,4,k,1,o.RGBA,o.FLOAT,S,4*k*4)},he=256,ve=170,Rt=o.createTexture();oe(1,Rt),o.texStorage2D(o.TEXTURE_2D,10,o.RGBA8,he*4,ve*5),Oe(o.LINEAR_MIPMAP_LINEAR,o.LINEAR);const At=o.getExtension("EXT_texture_filter_anisotropic");At&&o.texParameterf(o.TEXTURE_2D,At.TEXTURE_MAX_ANISOTROPY_EXT,4);const ke=(e,r)=>{const[s,l]=Pn(e);oe(1,Rt),o.texSubImage2D(o.TEXTURE_2D,0,s*he,l*ve,o.RGBA,o.UNSIGNED_BYTE,r),o.generateMipmap(o.TEXTURE_2D)};let we=!1,Re=[];const Mt=e=>{Re=e;for(let r=0;r<8;r++)ke(r,Sn(e.length?e[r%e.length]:null,he,ve))},Ft=(e,r)=>{const s=new Image;s.crossOrigin="anonymous",s.onload=()=>{if(!we)try{r(s),b()}catch{}},s.src=e};let re=i.history;const Ae=e=>Math.floor((e+.5)/R.length*(re?.goal??1)),Ke=e=>X(Math.floor((e+.5)/(re?.goal??1)*R.length),0,R.length-1),me=new Map;function je(){const e=re;_.forEach((r,s)=>{if(s>=Q||r.group!==j)return;const l=Ae(r.at);I(s,0,e&&e.count&&l<e.count&&Number(e.ratings[Math.floor(l/e.count*e.ratings.length)])||5),I(s,3,r.print)}),e?.photos.forEach(r=>{const s=me.get(r.url);if(s!==void 0)return void I(Ke(r.rank),3,s);me.size>7||(me.set(r.url,-1),Ft(r.url,l=>{const m=8+[...me.values()].filter(x=>x>0).length;ke(m,_n(l,he,ve)),me.set(r.url,m),je()}))}),e?.photos.forEach(r=>me.get(r.url)===-1&&I(Ke(r.rank),3,_[Ke(r.rank)].print)),wt()}let ae=[];const Ye=e=>{ae=e.slice(0,u?3:ft-1),ae.forEach((r,s)=>{const l=Re.findIndex(m=>m.id===r.id);I(k-2-s,0,r.rating),I(k-2-s,3,Math.max(0,l))}),wt()},Qe=o.createFramebuffer(),Pt=o.createRenderbuffer(),St=o.createRenderbuffer(),_t=o.createFramebuffer(),Je=o.createTexture(),Dt=Math.min(4,o.getParameter(o.MAX_SAMPLES)),Le=u?640:1024,qt=o.createTexture(),Ot=o.createFramebuffer();oe(3,qt),o.texStorage2D(o.TEXTURE_2D,1,o.DEPTH_COMPONENT16,Le,Le),Oe(o.LINEAR,o.LINEAR),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_COMPARE_MODE,o.COMPARE_REF_TO_TEXTURE),o.bindFramebuffer(o.FRAMEBUFFER,Ot),o.framebufferTexture2D(o.FRAMEBUFFER,o.DEPTH_ATTACHMENT,o.TEXTURE_2D,qt,0);let H=0,L=0,V=1,G=1,O=Math.min(devicePixelRatio||1,u?1.75:1.6),Ze=!0;const et=new Float32Array(16),Be=new Float32Array(16);function tt(){const e=a.getBoundingClientRect();V=Math.max(1,e.width),G=Math.max(1,e.height);const r=Math.round(V*O),s=Math.round(G*O);if(r===H&&s===L)return;const l=o;Ze=!0,H=a.width=r,L=a.height=s,l.bindRenderbuffer(l.RENDERBUFFER,Pt),l.renderbufferStorageMultisample(l.RENDERBUFFER,Dt,l.RGBA8,H,L),l.bindRenderbuffer(l.RENDERBUFFER,St),l.renderbufferStorageMultisample(l.RENDERBUFFER,Dt,l.DEPTH_COMPONENT24,H,L),l.bindFramebuffer(l.FRAMEBUFFER,Qe),l.framebufferRenderbuffer(l.FRAMEBUFFER,l.COLOR_ATTACHMENT0,l.RENDERBUFFER,Pt),l.framebufferRenderbuffer(l.FRAMEBUFFER,l.DEPTH_ATTACHMENT,l.RENDERBUFFER,St),oe(2,Je),l.texImage2D(l.TEXTURE_2D,0,l.RGBA8,H,L,0,l.RGBA,l.UNSIGNED_BYTE,null),Oe(l.LINEAR_MIPMAP_LINEAR,l.LINEAR),l.generateMipmap(l.TEXTURE_2D),l.bindFramebuffer(l.FRAMEBUFFER,_t),l.framebufferTexture2D(l.FRAMEBUFFER,l.COLOR_ATTACHMENT0,l.TEXTURE_2D,Je,0)}const kt=i.scene!=="vortex";let Ue=kt||!!i.gather;const n={time:0,t:c&&Ue?1:0,level:c?i.level:0,levelTo:i.level,wave:1,burst:0,burstV:0,spin:0,spinTo:0,ptr:[9,9],ptrTo:[9,9],on:0,onTo:0,tilt:[0,0],eye:[0,0],drop:[0,0,0],k:c?8:90,comet:1,from:[0,0,0,.5],only:0,point:-1,hand:"",handT:0,openTo:0,source:-1},nt=new Float32Array(8),ot=(e,r)=>[(e-V/2)/W,(G/2-r)/W],Lt=e=>{const r=1/(N-e[2]);return[V/2+(e[0]*N-e[2]*n.eye[0])*r*W,G/2-(e[1]*N-e[2]*n.eye[1])*r*W]},an=(e,r,s)=>{const[l,m]=e?.width?ot(e.left-r.left+e.width/2,e.top-r.top+e.height/2):[0,0],x=(N-s)/N;return{p:[l*x+s*n.eye[0]/N,m*x+s*n.eye[1]/N,s],q:ie(.02,Math.sin(n.time*.9)*.05,0),s:(e?.width||200)/W/.15*x}},D=[],rt=e=>{const r=D[j],s=R[e],l=ct(r.q,s.p);return{p:[r.x+l[0]*r.s,r.y+l[1]*r.s,l[2]*r.s],q:Xe(r.q,s.q),s:s.s*r.s}},Bt=e=>{const r=D[j],s=n.time*.1+e*2.39996+.5;return{p:[r.x+Math.cos(s)*r.s*(u?1:1.3),r.y+r.s*(.62-e*.382%1*1.1)+Math.sin(n.time*.6+e*2)*.05,Math.sin(s)*r.s*.75+.75],q:ie(Math.sin(n.time*.5+e)*.16-.1,-Math.cos(s)*.45,Math.sin(e*5+n.time*.3)*.16),s:u?2.7:3.5}};function sn(){const e=t.getBoundingClientRect(),r=i.scene==="flow"?[[.42,-.56,.02],[.1,-.32,.05],[.04,-.3,.05]]:[[.03,-.27,.07]];for(D.length=0,t.querySelectorAll("[data-anchor]").forEach((s,l)=>{const m=s.getBoundingClientRect(),[x,U]=ot(m.left-e.left+m.width/2,m.top-e.top+m.height/2),B=Math.sin(n.time*.35+l*1.3)*.12,F=r[Math.min(l,r.length-1)];D.push({x,y:U+Math.sin(n.time*.55+l*1.7)*.025,s:Math.min(m.width,m.height)/2/W,q:ie(F[0]+n.tilt[1]*.2,F[1]+n.tilt[0]*.34+B,F[2]+Math.sin(n.time*.27+l)*.025)})});D.length<3;)D.push(D[0]??{x:0,y:0,s:1,q:[0,0,0,1]});return e}function cn(){const e=V/W/2,r=G/W/2;et.set([N/e,0,0,0,0,N/r,0,0,-n.eye[0]/e,-n.eye[1]/r,-28/24,-1,0,0,104/-24+N*28/24,N]);const s=De(K([0,1,0],Ce)),l=K(Ce,s),m=(y,z)=>y[0]*z.x+y[1]*z.y,x=i.scene==="flow"?D:[D[0]],U=y=>{const z=Math.min(...x.map(q=>m(y,q)-q.s*1.25)),Z=Math.max(...x.map(q=>m(y,q)+q.s*1.25));return[(z+Z)/2,(Z-z)/2]},[B,F]=U(s),[de,xe]=U(l),J=x.reduce((y,z)=>y+m(Ce,z),0)/x.length;for(let y=0;y<3;y++)Be.set([s[y]/F,l[y]/xe,-Ce[y]/7,0],y*4);Be.set([-B/F,-de/xe,J/7,1],12)}const Me=e=>e*R.length-.5,ze=e=>{const r=X(Me(e),-1,R.length);if(r<0)return-1.1;if(r>=R.length-1)return 1.2;const s=Math.floor(r);return ge(R[s].p[1],R[s+1].p[1],r-s)+.05*R[0].s},Ut=()=>t.style.setProperty("--fill",`${((1-X(ze(n.levelTo),-.81,1))*50).toFixed(1)}%`);function zt(){const e=o,r=sn();cn();const s=D[j],l=Array.from({length:ft},(g,v)=>v&&v<=ae.length?Bt(v-1):{p:[0,0,0],q:[0,0,0,1],s:0});let m=-1;if(n.hand){const g=n.source<-1?l[-1-n.source]:rt(Math.max(0,n.source));if(n.hand==="open")l[0]=ut(g,an(t.querySelector("[data-focus]")?.getBoundingClientRect(),r,2.4),Ee(n.handT),.9);else{const v={p:[s.x-s.s*1.15,s.y+s.s*.12,2.6],q:ie(.03,.16,.04),s:u?8:12},P=n.handT;l[0]=P<.55?ut({p:[-p*1.2,w*.5,4],q:ie(.6,-1.4,.7),s:6},v,Ee(X(P/.36,0,1)),.3):ut(v,g,Ee((P-.55)/.45),.5)}n.source<-1?l[-1-n.source]={...g,s:0}:n.hand==="open"&&(m=n.source)}const x=({p:g,u:v})=>{e.useProgram(g),e.uniform1i(v.uData,0),e.uniform1i(v.uAtlas,1),e.uniform1i(v.uShadow,3),e.uniformMatrix4fv(v.uVP,!1,et),e.uniformMatrix4fv(v.uLightVP,!1,Be),e.uniform3f(v.uCam,n.eye[0],n.eye[1],N),e.uniform1i(v.uScene,i.scene==="vortex"?2:0),e.uniform1f(v.uT,n.t),e.uniform1f(v.uTime,n.time),e.uniform1f(v.uFill,Me(n.level)),e.uniform1f(v.uFillY,ze(n.level)),e.uniform1f(v.uWave,n.wave),e.uniform1f(v.uBurst,n.burst),e.uniform1f(v.uAspect,V/G),e.uniform1f(v.uPtrOn,n.on),e.uniform2f(v.uPtr,n.ptr[0],n.ptr[1]),e.uniform1f(v.uSpin,n.spin),e.uniform1f(v.uOnly,n.only),e.uniform1f(v.uFlow,i.flow),e.uniform1f(v.uComet,n.comet),e.uniform4f(v.uFrom,n.from[0],n.from[1],n.from[2],n.from[3]),e.uniform3i(v.uMark,n.point,m,re?.count&&n.level>n.levelTo-.01?Math.floor(Me(n.levelTo)):-1),e.uniform4fv(v.uObj,D.slice(0,3).flatMap(P=>[P.x,P.y,0,P.s])),e.uniform4fv(v.uRot,D.slice(0,3).flatMap(P=>P.q)),e.uniform4fv(v.uQuiet,U),e.uniform4fv(v.uOrb,l.flatMap(P=>[...P.p,P.s])),e.uniform4fv(v.uOrbQ,l.flatMap(P=>P.q)),e.uniform2f(v.uHero,16,n.hand==="open"?Ee(n.handT):n.handT<.75?.8:.8-(n.handT-.75)*3),e.uniform2f(v.uTilt,n.tilt[0],n.tilt[1])},U=[];for(t.querySelectorAll("[data-quiet]").forEach(g=>{const v=g.getBoundingClientRect();U.length<8&&U.push((v.left-r.left+v.width/2)/V*2-1,1-(v.top-r.top+v.height/2)/G*2,(v.width+24)/V,(v.height+20)/G)});U.length<8;)U.push(9,9,0,0);const B=(g,v,P,hn)=>{x(g),e.uniform1i(g.u.uBase,P),e.bindVertexArray(v.vao),e.drawElementsInstanced(e.TRIANGLES,v.n,e.UNSIGNED_SHORT,0,hn)};e.bindFramebuffer(e.FRAMEBUFFER,Ot),e.viewport(0,0,Le,Le),e.enable(e.DEPTH_TEST),e.depthMask(!0),e.clear(e.DEPTH_BUFFER_BIT);const F=Ee(X(n.t*3-2,0,1)),de=g=>{F&&(e.useProgram(A.p),e.bindVertexArray(Tt.vao),e.uniformMatrix4fv(A.u.uVP,!1,g),e.uniform4f(A.u.uObj,s.x,s.y,0,s.s*(.9+.1*F)),e.uniform4fv(A.u.uRot,s.q),e.uniform1f(A.u.uFillY,ze(n.level)),e.uniform1f(A.u.uT,F),e.uniform1f(A.u.uOnly,n.only),e.drawElements(e.TRIANGLES,Tt.n,e.UNSIGNED_SHORT,0))};de(Be),B(M,xt,0,Q),B(qe,gt,Q+ce.length,k-Q-ce.length),e.bindFramebuffer(e.FRAMEBUFFER,Qe),e.viewport(0,0,H,L),e.clear(e.DEPTH_BUFFER_BIT),e.depthMask(!1),e.useProgram(Y.p),e.bindVertexArray(pt);const xe=Math.max(...D.map(g=>g.y))-Math.min(...D.map(g=>g.y))<s.s,J=W*O;e.uniform1i(Y.u.uTex,2),e.uniform2f(Y.u.uRes,H,L),e.uniform1f(Y.u.uUnit,J),e.uniform1f(Y.u.uFloor,t.dataset.floor!==void 0&&xe?L/2+(Math.min(...D.map(g=>g.y-g.s*(j?.9:.86)))-.03)*J:-9e4),e.uniform3f(Y.u.uGlow,H/2+s.x*J,L/2+s.y*J,s.s*J),e.uniform1f(Y.u.uFillY,ze(n.level)),e.uniform1f(Y.u.uLit,Math.min(1,n.level*4)*Ee(X(n.t*2-1,0,1))*(n.only?.55:1)),e.drawArrays(e.TRIANGLES,0,3),e.depthMask(!0),de(et),B(be,xt,0,Q),e.depthMask(!1),e.enable(e.BLEND),e.blendFunc(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA),B(fe,gt,Q,k-Q),e.disable(e.BLEND),e.bindFramebuffer(e.READ_FRAMEBUFFER,Qe),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,_t),e.blitFramebuffer(0,0,H,L,0,0,H,L,e.COLOR_BUFFER_BIT,e.NEAREST),e.invalidateFramebuffer(e.READ_FRAMEBUFFER,[e.COLOR_ATTACHMENT0,e.DEPTH_ATTACHMENT]),e.bindFramebuffer(e.FRAMEBUFFER,null),oe(2,Je),e.generateMipmap(e.TEXTURE_2D),e.disable(e.DEPTH_TEST),e.useProgram(C.p),e.bindVertexArray(pt);const y=[],z=[];let Z=0;for(t.querySelectorAll("[data-glass]").forEach(g=>{const v=g.getBoundingClientRect();if(Z>=8||v.width<2)return;const P=n.on>.3&&g.matches("a:hover, button:hover, label:hover")?1:0;nt[Z]+=(P-nt[Z])*(c?1:.16),y.push((v.left-r.left+v.width/2)*O,L-(v.top-r.top+v.height/2)*O,v.width/2*O,v.height/2*O),z.push(Math.min(Number(g.dataset.glass)||18,v.height/2)*O,nt[Z]),Z++});y.length<32;)y.push(0);for(;z.length<16;)z.push(0);const q=C.u;e.uniform1i(q.uTex,2),e.uniform2f(q.uRes,H,L),e.uniform1f(q.uDpr,O),e.uniform1f(q.uK,n.k),e.uniform1f(q.uTime,n.time),e.uniform1i(q.uPanels,Z),e.uniform4fv(q.uRect,y),e.uniform2fv(q.uShape,z),e.uniform3f(q.uDrop,n.drop[0]*O,L-n.drop[1]*O,c?0:n.drop[2]*O),e.uniform2f(q.uLight,n.tilt[0],n.tilt[1]),e.drawArrays(e.TRIANGLES,0,3)}let Ne=0,Ie=0,Nt=!0,ln=0,at=.016,It=!1,it=0;const Ct=()=>{n.hand="",n.source=-1,t.removeAttribute("data-busy")};function fn(e){if(Ne=0,we)return;const r=Math.min(.05,(e-Ie)/1e3||.016);Ie=e;const s=x=>c?1:1-Math.exp(-r*x);c||(n.time+=r,at=at*.94+r*.06,++ln%50===0&&at>.027&&O>.85&&(O=Math.max(.8,O*.8),tt())),kt?n.t=Math.min(1,n.t+r/1.9+(c?1:0)):n.t=X(n.t+(Ue?1:-1)*r/1.7+(c?Ue?1:-1:0),0,1),n.hand!=="land"&&n.t>.7&&(n.level+=(n.levelTo-n.level)*s(1.7)),n.wave+=(1-n.wave)*s(.9),n.spin+=(n.spinTo-n.spin)*s(2.5),n.k+=(9-n.k)*s(2.2),n.burstV+=(-n.burst*60-n.burstV*9)*r,n.burst=Math.max(-.1,n.burst+n.burstV*r),n.comet<1&&(n.comet=Math.min(1,n.comet+r/1.25),it&&n.comet>.8&&(it=0,n.wave=4,n.burstV=1.2));const l=(n.ptrTo[0]*.5+.5)*V-n.drop[0],m=(.5-n.ptrTo[1]*.5)*G-n.drop[1];n.onTo&&(n.drop[2]<.5?(n.drop[0]+=l,n.drop[1]+=m):(n.drop[0]+=l*s(9),n.drop[1]+=m*s(9))),n.drop[2]+=((n.onTo?17+Math.min(9,Math.hypot(l,m)*.12):0)-n.drop[2])*s(7);for(const x of[0,1])n.ptr[x]+=(n.ptrTo[x]-n.ptr[x])*s(12),n.tilt[x]+=((n.onTo?n.ptrTo[x]*(x?-1:1):0)-n.tilt[x])*s(3);n.on+=(n.onTo-n.on)*s(6),n.eye=c?[0,0]:[n.tilt[0]*.75+Math.sin(n.time*.23)*.2,-n.tilt[1]*.4+Math.sin(n.time*.19+1)*.1],n.hand==="open"?(n.handT=c?n.openTo:X(n.handT+(n.openTo?1:-1)*r/.75,0,1),!n.openTo&&!n.handT&&Ct()):n.hand==="land"&&(n.handT+=r/2.6,n.handT>=1&&(n.source>-1&&(n.wave=4),Ct())),Ze&&zt(),Ze=!1,zt(),i.onPoint&&un(),It||(It=!0,i.onReady?.()),c||b()}function b(){!Ne&&!we&&Nt&&!document.hidden&&(Ne=requestAnimationFrame(fn))}const Ht=e=>{const r=t.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]},Vt=e=>{if(c)return;const[r,s]=Ht(e);n.ptrTo=[r/V*2-1,1-s/G*2],n.ptr[0]>5&&(n.ptr=[...n.ptrTo]),n.onTo=1},Fe=()=>{n.onTo=0},Gt=e=>{e.pointerType!=="mouse"&&Fe()};function Xt(e,r,s=24){let l=-1,m=s;const x=(B,F,de)=>{const[xe,J]=Lt(B),y=Math.hypot(xe-e,J-r)*de;y<m&&(m=y,l=F)};if(ae.forEach((B,F)=>x(Bt(F).p,-2-F,.7)),l<-1)return l;const U=D[j];return R.forEach((B,F)=>{ct(U.q,ct(B.q,[0,0,1]))[2]>.2&&x(rt(F).p,F,1)}),l}let Wt=null;function un(){const e=n.onTo&&!n.hand?Xt((n.ptrTo[0]*.5+.5)*V,(.5-n.ptrTo[1]*.5)*G):-1,r=e>-1&&Ae(e)<(re?.count??0);n.point=r?e:-1;const s=r?Ae(e):null;if(t.style.cursor=i.onPick&&(r||e<-1)?"pointer":"",s!==null){const[l,m]=Lt(rt(e).p);t.style.setProperty("--px",`${l.toFixed(0)}px`),t.style.setProperty("--py",`${m.toFixed(0)}px`)}s!==Wt&&i.onPoint?.(Wt=s)}const $t=e=>{if(e.target.closest("a, button, input, label, textarea, s-button, [data-glass]"))return;if(n.hand==="open")return pe.closeCard();if(!i.onPick)return pe.burst();const[r,s]=Ht(e),l=Xt(r,s),m=l<-1?ae[-2-l]:void 0;if(!m&&(l<0||Ae(l)>=(re?.count??0)))return pe.burst();Object.assign(n,{hand:"open",handT:0,openTo:1,source:l}),ke(16,Zt(m??null,he*2,ve*2)),m&&pe.show(m),i.onPick(m?{id:m.id}:{rank:Ae(l)}),b()};t.addEventListener("pointermove",Vt,{passive:!0}),t.addEventListener("pointerleave",Fe),t.addEventListener("pointerup",Gt),t.addEventListener("pointercancel",Fe),t.addEventListener("click",$t);const Kt=new ResizeObserver(()=>{tt(),b()});Kt.observe(t);const jt=new IntersectionObserver(([e])=>{Nt=e.isIntersecting,Ie=performance.now(),b()});jt.observe(t);const Yt=()=>{Ie=performance.now(),b()};document.addEventListener("visibilitychange",Yt);const Qt=e=>{e.preventDefault(),we=!0,i.onFail?.()};a.addEventListener("webglcontextlost",Qt);const pe={setLevel(e){e!==n.levelTo&&(n.wave=Math.max(n.wave,2.5)),n.levelTo=e,c&&(n.level=e),Ut(),b()},setHistory(e){re=e,je(),b()},setWaiting(e){Ye(e),b()},setOnly(e){n.only=e,b()},show(e){const r=s=>ke(16,Zt(e,he*2,ve*2,s));r(),e.photo&&Ft(e.photo,r),b()},setFlow(e){i.flow=e,b()},setReviews(e){const r=e.length===Re.length&&e.every((s,l)=>s.id===Re[l].id&&s.title===Re[l].title);r||Mt(e),r||Ye(ae),b()},setGather(e){Ue=e,b()},setSpin(e){n.spinTo=e?1:0,b()},addReview(e,r){if(c)return b();if(r&&!n.hand){const m=ae.findIndex(x=>x.id===r.id);return pe.show(r),t.setAttribute("data-busy",""),Object.assign(n,{hand:"land",handT:0,source:m<0?X(Math.floor(Me(n.levelTo)),0,R.length-1):-2-m}),b()}const[s,l]=e?ot(e.x,e.y):[-p*1.15,w*.4];n.from=[s,l,1,e?1.1:.5],n.comet=0,it=1,b()},burst(){c||(n.burstV=4.6),b()},closeCard(e){n.hand!=="open"||!n.openTo||(i.onPick?.(null),n.openTo=0,e&&(n.source=X(Math.floor(Me(n.levelTo))+1,0,R.length-1)),b())},destroy(){we=!0,cancelAnimationFrame(Ne),Kt.disconnect(),jt.disconnect(),document.removeEventListener("visibilitychange",Yt),a.removeEventListener("webglcontextlost",Qt),t.removeEventListener("pointermove",Vt),t.removeEventListener("pointerleave",Fe),t.removeEventListener("pointerup",Gt),t.removeEventListener("pointercancel",Fe),t.removeEventListener("click",$t),o.getExtension("WEBGL_lose_context")?.loseContext()}};return Mt(i.reviews),je(),Ye(i.waiting??[]),Ut(),tt(),b(),pe}export{qn as createStage};
