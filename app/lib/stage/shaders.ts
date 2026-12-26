/** GLSL for the 3D stage: review cards lit in a small studio, then a liquid glass pass on top. */

export const MAX_PANELS = 8;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;

/**
 * The room: a violet wall that curves into a glossy floor. The star throws its own light on the
 * wall, and the floor mirrors the previous frame, blurrier the further it gets from the horizon.
 */
export const ROOM_FS = `${HEAD}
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
}`;

/**
 * Pose of every card. LOOSE cards curl and go out of focus; the rest are the trimmed cards of an object.
 *  aQ     loose: a point on a grid. Objects: corner number in x, 0 is the middle
 *  uMark  the card under the pointer, the opened one, the newest one
 *  uHero  atlas tile of the card moved by hand, and how flat it is lit
 *  vK     rating, strength of the ink, 1 for tiles in full colour
 *  vB     half size of a loose card, its corner, its blur
 */
export const CARD_VS = `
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
}`;

export const SHADOW_FS = `
#ifdef LOOSE
in vec2 vP; flat in vec4 vB; in float vAo;
void main() { vec2 q = abs(vP) - vB.xy; if (max(q.x, q.y) > 0.) discard; }
#else
void main() {}
#endif`;

export const CARD_FS = `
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
}`;

/** The lamp inside: a closed star just under the cards. It glows through every gap between them. aP.w is 1 on the outline. */
export const CORE_VS = `${HEAD}
layout(location = 0) in vec4 aP;
uniform mat4 uVP; uniform vec4 uObj, uRot;
out vec4 vP;
void main() {
  vec3 v = aP.xyz * uObj.w; vec4 q = uRot;
  gl_Position = uVP * vec4(uObj.xyz + v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v), 1.); vP = aP;
}`;
export const CORE_FS = `${HEAD}
in vec4 vP; uniform float uFillY, uT, uOnly; out vec4 o;
void main() {
  float on = smoothstep(.05, -.05, vP.y - uFillY) * uT * (uOnly > .5 ? .10 : 1.), rim = smoothstep(.975, .99, vP.w);
  vec3 dim = mix(vec3(.050, .028, .135), vec3(.40, .32, .78), rim);
  vec3 hot = mix(mix(vec3(1., .88, .56), vec3(.96, .44, .07), smoothstep(.0, .7, vP.w)), vec3(1., .78, .36), rim);
  o = vec4(mix(dim, hot, on), 1.);
}`;

export const FULL_VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, .9999, 1.); }`;

/**
 * Liquid glass. Page elements marked data-glass become thick lenses: their rounded edge bends
 * and splits the scene, the middle is frosted so text stays readable, light gathers under them,
 * and nearby shapes run into each other like drops of water.
 */
export const GLASS_FS = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uDpr, uK, uTime;
uniform int uPanels;
uniform vec4 uRect[${MAX_PANELS}];
uniform vec2 uShape[${MAX_PANELS}];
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
}`;
