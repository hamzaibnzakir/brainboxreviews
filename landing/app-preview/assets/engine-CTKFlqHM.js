const je=`
vec3 sky(vec2 uv, vec2 g, float asp) {
  vec2 p = (uv - g) * vec2(asp, 1.);
  float r = length(p);
  vec3 c = mix(vec3(.170, .085, .44), vec3(.058, .030, .165), smoothstep(0., 1.25, r));
  return c + vec3(.17, .10, .36) * exp(-r * r * 3.4) * .6;
}`;const nt=`#version 300 es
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
}`,rt=`#version 300 es
precision highp float;
in vec2 vUV; in vec3 vN; in vec3 vW;
flat in vec4 vK; flat in vec2 vX;
uniform sampler2D uAtlas;
uniform vec3 uCam; uniform vec2 uRes, uGlow, uTilt;
out vec4 o;
${je}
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
}`,He=`#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, .9999, 1.); }`,st=`#version 300 es
precision highp float;
uniform vec2 uRes, uGlow; out vec4 o;
${je}
void main() { vec2 uv = gl_FragCoord.xy / uRes; o = vec4(sky(uv, uGlow, uRes.x / uRes.y), 1.); }`,it=`#version 300 es
precision highp float; precision highp int;
uniform sampler2D uTex;
uniform vec2 uRes; uniform float uDpr, uK, uTime;
uniform int uPanels;
uniform vec4 uRect[8];
uniform vec2 uShape[8];   // corner radius, hover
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
}`,C=0,ee=1,we=2;let ie=7;function ct(o){ie=o}function D(){return ie=ie*16807%2147483647,(ie-1)/2147483646}const A=(o,s)=>o+(s-o)*D(),Y=(o,s,a)=>o<s?s:o>a?a:o;function ce(o){const s=Math.hypot(...o)||1;return[o[0]/s,o[1]/s,o[2]/s]}const Q=(o,s)=>[o[1]*s[2]-o[2]*s[1],o[2]*s[0]-o[0]*s[2],o[0]*s[1]-o[1]*s[0]];function Ae(o,s){return[o[3]*s[0]+o[0]*s[3]+o[1]*s[2]-o[2]*s[1],o[3]*s[1]-o[0]*s[2]+o[1]*s[3]+o[2]*s[0],o[3]*s[2]+o[0]*s[1]-o[1]*s[0]+o[2]*s[3],o[3]*s[3]-o[0]*s[0]-o[1]*s[1]-o[2]*s[2]]}const ge=(o,s,a,r)=>{const i=Math.sin(r/2);return[o*i,s*i,a*i,Math.cos(r/2)]},ye=(o,s,a)=>Ae(ge(0,0,1,a),Ae(ge(0,1,0,s),ge(1,0,0,o)));function be(o,s){const a=[o[0],o[1],o[2]],r=Q(a,s),i=Q(a,[r[0]+o[3]*s[0],r[1]+o[3]*s[1],r[2]+o[3]*s[2]]);return[s[0]+2*i[0],s[1]+2*i[1],s[2]+2*i[2]]}function K(){const o=[A(-1,1),A(-1,1),A(-1,1),A(-1,1)],s=Math.hypot(...o)||1;return[o[0]/s,o[1]/s,o[2]/s,o[3]/s]}function at(o,s){const a=ce(o);let r=Q(s,a);Math.hypot(...r)<.001&&(r=Q([0,0,-1],a)),r=ce(r);const i=Q(a,r),c=r[0]+i[1]+a[2];if(c>0){const u=Math.sqrt(c+1)*2;return[(i[2]-a[1])/u,(a[0]-r[2])/u,(r[1]-i[0])/u,u/4]}if(r[0]>i[1]&&r[0]>a[2]){const u=Math.sqrt(1+r[0]-i[1]-a[2])*2;return[u/4,(i[0]+r[1])/u,(a[0]+r[2])/u,(i[2]-a[1])/u]}if(i[1]>a[2]){const u=Math.sqrt(1+i[1]-r[0]-a[2])*2;return[(i[0]+r[1])/u,u/4,(a[1]+i[2])/u,(a[0]-r[2])/u]}const e=Math.sqrt(1+a[2]-r[0]-i[1])*2;return[(a[0]+r[2])/e,(a[1]+i[2])/e,e/4,(r[1]-i[0])/e]}function _e(o,s,a,r,i={}){const c=i.jitter??.04,e=i.lift??D()*.02,u=ce(s),p=Ae(at(u,i.up??[0,1,0]),ye(A(-c,c)-(i.shingle??0),A(-c,c),A(-c,c)*(i.roll??1)));return{p:[o[0]+u[0]*e,o[1]+u[1]*e,o[2]+u[2]*e],q:p,s:r,kind:a,ao:i.ao??.84+D()*.16}}function ut(o,s,a,r){const i=.809016994375,c=-.587785252292;let e=Math.abs(o),u=s,p=Math.max(i*e+c*u,0);e-=2*p*i,u-=2*p*c,p=Math.max(-i*e+c*u,0),e+=2*p*i,u-=2*p*c,e=Math.abs(e),u-=a;const d=r*-c,f=r*i-1,h=Y((e*d+u*f)/(d*d+f*f),0,a);return Math.hypot(e-d*h,u-f*h)*Math.sign(u*d-e*f)}function ae(o,s=ee,a=!1){const r=[],i=1.14*Math.sqrt(2200/o)*(a?.72:1),c=.13,e=(p,d)=>-(ut(p,d,.86,.46)-c),u=(p,d)=>{const f=e(p,d);if(f<=0)return 0;const h=1-Math.min(f/.42,1);return .36*Math.sqrt(1-h*h)};for(let p=1;r.length<o&&p<o*60;p++){const d=(.5+.7548776662*p)%1*2.1-1.05,f=(.5+.5698402909*p)%1*2.1-1.05;if(e(d,f)<.012)continue;const h=.035,E=u(d,f),T=(u(d+h,f)-u(d-h,f))/(2*h),w=(u(d,f+h)-u(d,f-h))/(2*h);if(p*.6180339887%1>Math.min(Math.sqrt(1+T*T+w*w),3.2)/3.2)continue;const b=a||p%5<3?1:-1,y=D();r.push(_e([d,f,b*E],[-T,-w,b],s,i,{jitter:.06,roll:4,shingle:.12,lift:y*.04,ao:.76+.24*y}))}return r}function W(o,s,a,r,i,c,e,u){const p=[],d=Q(s,a),f=c*1.12,h=Math.max(1,Math.round(2*r/(.15*c))),E=Math.max(1,Math.round(2*i/(.1*c)));for(let T=0;T<E;T++)for(let w=0;w<h;w++){const b=Y((w+.5+(T%2?.22:-.22))/h*2-1,-1,1),y=(T+.5)/E*2-1;if(u&&!u(b,y))continue;const _=Y(b*r,.074*f-r,r-.074*f),R=Y(y*i,.049*f-i,i-.049*f);p.push(_e([o[0]+s[0]*_+a[0]*R,o[1]+s[1]*_+a[1]*R,o[2]+s[2]*_+a[2]*R],d,typeof e=="function"?e(_,R):e,f,{up:a,jitter:.022,shingle:.06,lift:D()*.012}))}return p}const $e=(o,s,a)=>o.map(r=>({...r,p:[s[0]+r.p[0]*a,s[1]+r.p[1]*a,s[2]+r.p[2]*a],s:r.s*a}));function Ke(o,s){let a=.6,r=s(a);for(;r.length>o&&a<9;)a*=1.04,r=s(a);const i=r.length;for(let c=0;r.length<o;c++){const e=r[Math.floor(D()*i)%i];r.push({...e,p:[e.p[0]*.985,e.p[1]*.985,e.p[2]*.985],s:e.s*.96,ao:.6})}return r}function lt(o){const a=i=>Math.abs(i)<.11?we:C,r=$e(ae(Math.round(o*.1),ee,!0),[.36,.32,.7100000000000001],.22);return Ke(o,i=>[...W([0,0,.68],[1,0,0],[0,1,0],.68,.68,i,a),...W([0,0,-.68],[-1,0,0],[0,1,0],.68,.68,i*1.6,C),...W([0,.68,0],[1,0,0],[0,0,-1],.68,.68,i,a),...W([0,-.68,0],[1,0,0],[0,0,1],.68,.68,i*1.6,C),...W([.68,0,0],[0,0,-1],[0,1,0],.68,.68,i,C),...W([-.68,0,0],[0,0,1],[0,1,0],.68,.68,i,C),...r])}function ft(o){const r=$e(ae(Math.round(o*.14),ee,!0),[0,-.06,.18],.25),i=c=>{const e=[],u=c*1.12,p=Math.round(Math.hypot(1.02,.68*1.1)/(.1*c));for(const d of[-1,1])for(let f=0;f<2;f++)for(let h=0;h<p;h++){const E=(h+.5)/p,T=ce([-d*.68*1.1,1.02,0]),w=d*1.02*E*.96+T[0]*(.05+f*.07)*u,b=-.1*.68+1.1*.68*E*.96+T[1]*(.05+f*.07)*u;b<.68-.04*u&&Math.abs(w)<1.02-.06*u&&e.push(_e([w,b,.115],[0,0,1],we,u,{up:T,jitter:.02,shingle:.05,lift:D()*.014}))}return e};return Ke(o,c=>[...W([0,0,.03],[1,0,0],[0,1,0],1.02,.68,c,C),...W([0,0,-.05],[-1,0,0],[0,1,0],1.02,.68,c*1.6,C),...W([0,0,.09],[1,0,0],[0,1,0],1.02,.68,c,we,(e,u)=>u>Math.abs(e)*1.02+.03),...i(c),...r])}const I=100,j=9,Z=8;function Re(o,s,a){const r=o.createProgram();for(const[e,u]of[[o.VERTEX_SHADER,s],[o.FRAGMENT_SHADER,a]]){const p=o.createShader(e);if(o.shaderSource(p,u),o.compileShader(p),!o.getShaderParameter(p,o.COMPILE_STATUS))throw new Error(o.getShaderInfoLog(p)??"shader");o.attachShader(r,p)}if(o.linkProgram(r),!o.getProgramParameter(r,o.LINK_STATUS))throw new Error(o.getProgramInfoLog(r)??"link");const i={},c=o.getProgramParameter(r,o.ACTIVE_UNIFORMS);for(let e=0;e<c;e++){const u=o.getActiveUniform(r,e).name;i[u.replace(/\[0\]$/,"")]=o.getUniformLocation(r,u)}return{p:r,u:i}}function mt(o,s){const a=s?256:512,r=s?170:341,i=document.createElement("canvas");i.width=a*4,i.height=r*2;const c=i.getContext("2d"),e=a/512,u="Inter, -apple-system, 'Segoe UI', Arial, sans-serif";c.fillStyle="#000",c.fillRect(0,0,i.width,i.height),c.globalCompositeOperation="lighter";const p=(f,h,E)=>{c.beginPath();for(let T=0;T<10;T++){const w=-Math.PI/2+T*Math.PI/5,b=T%2?E*.45:E;c.lineTo(f+Math.cos(w)*b,h+Math.sin(w)*b)}c.closePath(),c.fill()},d=(f,h)=>{let E=f;for(;E&&c.measureText(E).width>h;)E=E.slice(0,-1);return E===f?E:`${E.trimEnd()}…`};for(let f=0;f<Z;f++){const h=o.length?o[f%o.length]:null,E=f%4*a,T=Math.floor(f/4)*r;for(let R=0;R<5;R++)c.fillStyle=h&&R<h.rating?"#0f0":"rgb(0,45,0)",p(E+(62+R*48)*e,T+66*e,22*e);if(!h){c.fillStyle="rgb(110,0,0)";for(const[R,$]of[[118,300],[168,420],[208,360]])c.fillRect(E+40*e,T+R*e,$*e,16*e);continue}const w=(h.title?h.body:h.body.replace(/^\S+(\s+\S+){0,3}\s*/,"")).replace(/\s+/g," ");c.fillStyle="#f00",c.font=`700 ${34*e}px ${u}`,c.fillText(d(h.title||h.body.split(/\s+/).slice(0,4).join(" "),430*e),E+40*e,T+140*e),c.fillStyle="rgb(215,0,0)",c.font=`400 ${27*e}px ${u}`;const b=w.split(" ");let y="",_=0;for(let R=0;R<b.length&&_<2;R++){const $=y?`${y} ${b[R]}`:b[R];c.measureText($).width>425*e&&y?(c.fillText(_===1?d(`${y} ${b[R]}`,415*e):y,E+40*e,T+(186+_*38)*e),_++,y=b[R]):y=$}_<2&&y&&c.fillText(d(y,425*e),E+40*e,T+(186+_*38)*e),c.fillStyle="#00f",c.beginPath(),c.arc(E+62*e,T+288*e,21*e,0,7),c.fill(),c.fillStyle="rgb(200,0,0)",c.font=`700 ${25*e}px ${u}`,c.fillText(d(h.author,340*e),E+98*e,T+297*e)}return i}function ht(o,s,a){const r={flow:.6,...a},i=matchMedia("(prefers-reduced-motion: reduce)").matches,c=o.clientWidth<640,e=s.getContext("webgl2",{alpha:!1,antialias:!1,powerPreference:"default"});if(!e)throw new Error("WebGL2 is not available");const u=c?10:28,p=16,d=r.scene==="flow"?c?900:1650:c?760:1400,f=u+p+d,h=new Float32Array(f*4*5),E=[],T=(t,l,v,g,m,x,M,G,z)=>{h.set(l,t*4),h.set(v,(f+t)*4),h.set(g,(2*f+t)*4),h.set(m,(3*f+t)*4),h.set([x,M,G,z],(4*f+t)*4)};ct(11);const w=o.clientWidth/I/2,b=o.clientHeight/I/2;for(let t=0;t<u;t++){const l=[A(-w,w)*1.1,A(-b,b),A(-5,-1.6),A(1.7,2.6)];T(t,l,K(),l,ye(A(-.7,.7),A(-.9,.9),A(-.5,.5)),D()<.22?ee:C,.8,30,t%Z)}for(let t=0;t<p;t++)T(u+t,[0,0,0,0],K(),[0,0,0,A(1.6,2.8)],K(),C,1,20,t%Z);const y=[];let _=0;if(r.scene==="flow"){_=Math.round(d*.075);const t=Math.floor((d-_)/3);y.push(lt(t),ft(t),ae(d-_-t*2))}else y.push(ae(d).map(t=>D()<.05?{...t,kind:ee}:t));let R=u+p;y.forEach((t,l)=>{for(const v of t){const g=r.scene==="vortex"?[D(),D(),0,A(1,1.9)]:[A(-w,w)*1.3,A(-b,b)*1.4,A(-5,3),A(.8,1.3)];T(R,g,K(),[...v.p,v.s],v.q,v.kind,v.ao,l,Math.floor(D()*Z)),E[R]={p:v.p,q:v.q,group:l},R++}});for(let t=0;t<_;t++)T(R++,[0,0,0,A(1.7,2.5)],K(),[D(),D(),D(),(t+.5)/_],K(),C,1,10+t%2,t%Z);const $=Re(e,nt,rt),ue=Re(e,He,st),Me=Re(e,He,it),Fe=e.createVertexArray(),De=e.createVertexArray();e.bindVertexArray(De);const Pe=[],le=[];for(let t=0;t<2;t++)for(let l=0;l<5;l++)Pe.push(l/4*2-1,t*2-1);for(let t=0;t<4;t++)le.push(t,t+1,t+5,t+1,t+6,t+5);e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array(Pe),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ELEMENT_ARRAY_BUFFER,new Uint16Array(le),e.STATIC_DRAW),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,e.createTexture()),e.texImage2D(e.TEXTURE_2D,0,e.RGBA32F,f,5,0,e.RGBA,e.FLOAT,h),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST);const Ye=e.createTexture();let H=r.reviews;const qe=t=>{H=t,e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,Ye),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,mt(t,c)),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);const l=e.getExtension("EXT_texture_filter_anisotropic");l&&e.texParameterf(e.TEXTURE_2D,l.TEXTURE_MAX_ANISOTROPY_EXT,4)};qe(H);const fe=e.createFramebuffer(),Se=e.createRenderbuffer(),Le=e.createRenderbuffer(),Ue=e.createFramebuffer(),me=e.createTexture(),Be=Math.min(4,e.getParameter(e.MAX_SAMPLES));let O=0,S=0,N=1,X=1,P=Math.min(devicePixelRatio||1,c?1.75:1.6);const k=new Float32Array(16);function he(){const t=s.getBoundingClientRect();N=Math.max(1,t.width),X=Math.max(1,t.height);const l=Math.round(N*P),v=Math.round(X*P);(l!==O||v!==S)&&(O=s.width=l,S=s.height=v,e.bindRenderbuffer(e.RENDERBUFFER,Se),e.renderbufferStorageMultisample(e.RENDERBUFFER,Be,e.RGBA8,O,S),e.bindRenderbuffer(e.RENDERBUFFER,Le),e.renderbufferStorageMultisample(e.RENDERBUFFER,Be,e.DEPTH_COMPONENT24,O,S),e.bindFramebuffer(e.FRAMEBUFFER,fe),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,Se),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.RENDERBUFFER,Le),e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,me),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,O,S,0,e.RGBA,e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.bindFramebuffer(e.FRAMEBUFFER,Ue),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,me,0));const g=j/(X/I/2),m=2,x=26;k.fill(0),k[0]=g/(N/X),k[5]=g,k[10]=(x+m)/(m-x),k[11]=-1,k[14]=2*x*m/(m-x)-j*k[10],k[15]=j}const n={time:0,t:i?1:0,level:i?r.level:0,levelTo:r.level,wave:1,burst:0,burstV:0,spin:0,spinTo:0,ptr:[9,9],ptrTo:[9,9],on:0,onTo:0,tilt:[0,0],drop:[0,0,0],k:i?8:90,comet:1,from:[0,0,0,.5],focus:-1,focusT:0,focusTo:0},Qe=r.scene!=="vortex";let te=r.scene==="vortex"?!!r.gather:!0;r.scene==="vortex"&&!te&&(n.t=0);const ve=new Float32Array(8),pe=(t,l)=>[(t-N/2)/I,(X/2-l)/I],V=[];function Je(){const t=o.getBoundingClientRect(),l=o.querySelectorAll("[data-anchor]"),v=r.scene==="flow"?[[.46,-.6,.02],[.12,-.34,.07],[.02,-.28,.08]]:[[.02,-.3,.09]];for(V.length=0,l.forEach((g,m)=>{const x=g.getBoundingClientRect(),[M,G]=pe(x.left-t.left+x.width/2,x.top-t.top+x.height/2),z=Math.sin(n.time*.35+m*1.3)*.13,L=v[Math.min(m,v.length-1)];V.push({x:M,y:G+Math.sin(n.time*.55+m*1.7)*.025,s:Math.min(x.width,x.height)/2/I,q:ye(L[0]+n.tilt[1]*.24,L[1]+n.tilt[0]*.38+z,L[2]+Math.sin(n.time*.27+m)*.03)})});V.length<3;)V.push(V[0]??{x:0,y:0,s:1,q:[0,0,0,1]});return t}function Ze(){const t=e,l=Je(),v=V[0],g=[.5+v.x*I/N,.5+v.y*I/X];t.bindFramebuffer(t.FRAMEBUFFER,fe),t.viewport(0,0,O,S),t.clear(t.DEPTH_BUFFER_BIT),t.enable(t.DEPTH_TEST),t.disable(t.SAMPLE_ALPHA_TO_COVERAGE),t.depthMask(!1),t.useProgram(ue.p),t.bindVertexArray(Fe),t.uniform2f(ue.u.uRes,O,S),t.uniform2f(ue.u.uGlow,g[0],g[1]),t.drawArrays(t.TRIANGLES,0,3),t.depthMask(!0),t.enable(t.SAMPLE_ALPHA_TO_COVERAGE),t.useProgram($.p),t.bindVertexArray(De);const m=$.u;t.uniform1i(m.uData,0),t.uniform1i(m.uAtlas,1),t.uniformMatrix4fv(m.uVP,!1,k),t.uniform3f(m.uCam,0,0,j),t.uniform1i(m.uScene,r.scene==="star"?0:r.scene==="flow"?1:2),t.uniform1f(m.uT,n.t),t.uniform1f(m.uTime,n.time),t.uniform1f(m.uLevel,n.level),t.uniform1f(m.uWave,n.wave),t.uniform1f(m.uBurst,n.burst),t.uniform1f(m.uAspect,N/X),t.uniform1f(m.uPtrOn,n.on),t.uniform2f(m.uPtr,n.ptr[0],n.ptr[1]),t.uniform1f(m.uSpin,n.spin),t.uniform1f(m.uFlow,r.flow),t.uniform1f(m.uComet,n.comet),t.uniform4f(m.uFrom,n.from[0],n.from[1],n.from[2],n.from[3]),t.uniform1i(m.uFocus,n.focusT>.001?n.focus:-1),t.uniform1f(m.uFocusT,n.focusT);const x=o.querySelector("[data-focus]")?.getBoundingClientRect();if(x&&x.width){const[B,F]=pe(x.left-l.left+x.width/2,x.top-l.top+x.height/2),se=2.4,Ee=(j-se)/j;t.uniform4f(m.uFocusPose,B*Ee,F*Ee,se,x.width/I/.15*Ee)}else t.uniform4f(m.uFocusPose,0,0,2.4,14);const M=[];for(o.querySelectorAll("[data-quiet]").forEach(B=>{const F=B.getBoundingClientRect();M.length<8&&M.push((F.left-l.left+F.width/2)/N*2-1,1-(F.top-l.top+F.height/2)/X*2,(F.width+24)/N,(F.height+20)/X)});M.length<8;)M.push(9,9,0,0);t.uniform4fv(m.uQuiet,M),t.uniform4fv(m.uObj,V.slice(0,3).flatMap(B=>[B.x,B.y,0,B.s])),t.uniform4fv(m.uRot,V.slice(0,3).flatMap(B=>B.q)),t.uniform2f(m.uRes,O,S),t.uniform2f(m.uGlow,g[0],g[1]),t.uniform2f(m.uTilt,n.tilt[0],n.tilt[1]),t.drawElementsInstanced(t.TRIANGLES,le.length,t.UNSIGNED_SHORT,0,f),t.bindFramebuffer(t.READ_FRAMEBUFFER,fe),t.bindFramebuffer(t.DRAW_FRAMEBUFFER,Ue),t.blitFramebuffer(0,0,O,S,0,0,O,S,t.COLOR_BUFFER_BIT,t.NEAREST),t.bindFramebuffer(t.FRAMEBUFFER,null),t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,me),t.generateMipmap(t.TEXTURE_2D),t.disable(t.DEPTH_TEST),t.disable(t.SAMPLE_ALPHA_TO_COVERAGE),t.useProgram(Me.p),t.bindVertexArray(Fe);const G=[],z=[];let L=0;for(o.querySelectorAll("[data-glass]").forEach(B=>{const F=B.getBoundingClientRect();if(L>=8||F.width<2)return;const se=n.on>.3&&B.matches("a:hover, button:hover, label:hover")?1:0;ve[L]+=(se-ve[L])*(i?1:.16),G.push((F.left-l.left+F.width/2)*P,S-(F.top-l.top+F.height/2)*P,F.width/2*P,F.height/2*P),z.push(Math.min(Number(B.dataset.glass)||18,F.height/2)*P,ve[L]),L++});G.length<32;)G.push(0);for(;z.length<16;)z.push(0);const U=Me.u;t.uniform1i(U.uTex,2),t.uniform2f(U.uRes,O,S),t.uniform1f(U.uDpr,P),t.uniform1f(U.uK,n.k),t.uniform1f(U.uTime,n.time),t.uniform1i(U.uPanels,L),t.uniform4fv(U.uRect,G),t.uniform2fv(U.uShape,z),t.uniform3f(U.uDrop,n.drop[0]*P,S-n.drop[1]*P,i?0:n.drop[2]*P),t.uniform2f(U.uLight,n.tilt[0],n.tilt[1]),t.drawArrays(t.TRIANGLES,0,3)}let oe=0,ne=0,Xe=!0,re=!1,et=0,de=.016,ze=!1,xe=0;function tt(t){if(oe=0,re)return;const l=Math.min(.05,(t-ne)/1e3||.016);ne=t;const v=x=>i?1:1-Math.exp(-l*x);i||(n.time+=l,de=de*.94+l*.06,++et%50===0&&de>.027&&P>.85&&(P=Math.max(.8,P*.8),he())),Qe?n.t=Math.min(1,n.t+l/1.9+(i?1:0)):n.t=Y(n.t+(te?1:-1)*l/1.7+(i?te?1:-1:0),0,1),n.level+=(n.levelTo-n.level)*(n.t>.7?v(1.7):0),n.wave+=(1-n.wave)*v(.9),n.spin+=(n.spinTo-n.spin)*v(2.5),n.k+=(9-n.k)*v(2.2),n.burstV+=(-n.burst*60-n.burstV*9)*l,n.burst=Math.max(-.1,n.burst+n.burstV*l),n.comet<1&&(n.comet=Math.min(1,n.comet+l/1.25),xe&&n.comet>.8&&(xe=0,n.wave=5,n.burstV=1.5));const g=(n.ptrTo[0]*.5+.5)*N-n.drop[0],m=(.5-n.ptrTo[1]*.5)*X-n.drop[1];n.onTo&&(n.drop[2]<.5?(n.drop[0]+=g,n.drop[1]+=m):(n.drop[0]+=g*v(9),n.drop[1]+=m*v(9))),n.drop[2]+=((n.onTo?17+Math.min(9,Math.hypot(g,m)*.12):0)-n.drop[2])*v(7);for(const x of[0,1])n.ptr[x]+=(n.ptrTo[x]-n.ptr[x])*v(12),n.tilt[x]+=((n.onTo?n.ptrTo[x]*(x?-1:1):0)-n.tilt[x])*v(3);n.on+=(n.onTo-n.on)*v(6),n.focusT=Y(n.focusT+(n.focusTo?1:-1)*l/.7,0,1),i&&(n.focusT=n.focusTo),Ze(),ze||(ze=!0,r.onReady?.()),i||q()}function q(){!oe&&!re&&Xe&&!document.hidden&&(oe=requestAnimationFrame(tt))}const Oe=t=>{const l=o.getBoundingClientRect();return[t.clientX-l.left,t.clientY-l.top]},Ne=t=>{if(i)return;const[l,v]=Oe(t);n.ptrTo=[l/N*2-1,1-v/X*2],n.ptr[0]>5&&(n.ptr=[...n.ptrTo]),n.onTo=1},J=()=>{n.onTo=0},Ie=t=>{t.pointerType!=="mouse"&&J()};function ot(t,l){let v=-1,g=26;return E.forEach((m,x)=>{const M=V[m.group];if(be(M.q,be(m.q,[0,0,1]))[2]<.25)return;const z=be(M.q,m.p),L=j/(j-z[2]*M.s),U=Math.hypot((M.x+z[0]*M.s)*I*L+N/2-t,X/2-(M.y+z[1]*M.s)*I*L-l);U<g&&(g=U,v=x)}),v}const Ce=t=>{if(t.target.closest("a, button, input, label, textarea, s-button, [data-glass]"))return;if(n.focusTo)return Te.closeCard();if(!r.onPick||!H.length)return Te.burst();const[l,v]=Oe(t),g=ot(l,v);g<0||(n.focus=g,n.focusT=0,n.focusTo=1,r.onPick(H[h[(4*f+g)*4+3]%H.length]),q())};o.addEventListener("pointermove",Ne,{passive:!0}),o.addEventListener("pointerleave",J),o.addEventListener("pointerup",Ie),o.addEventListener("pointercancel",J),o.addEventListener("click",Ce);const ke=new ResizeObserver(()=>{he(),q()});ke.observe(o);const Ve=new IntersectionObserver(([t])=>{Xe=t.isIntersecting,ne=performance.now(),q()});Ve.observe(o);const Ge=()=>{ne=performance.now(),q()};document.addEventListener("visibilitychange",Ge);const We=t=>{t.preventDefault(),re=!0,r.onFail?.()};s.addEventListener("webglcontextlost",We);const Te={setLevel(t){t!==n.levelTo&&(n.wave=Math.max(n.wave,3)),n.levelTo=t,q()},setFlow(t){r.flow=t,q()},setReviews(t){t.length===H.length&&t.every((v,g)=>v.id===H[g].id&&v.title===H[g].title)||qe(t),q()},setGather(t){te=t,q()},setSpin(t){n.spinTo=t?1:0,q()},addReview(t){const[l,v]=t?pe(t.x,t.y):[-w*1.15,b*.4];n.from=[l,v,1,t?1.1:.5],!i&&(n.comet=0,xe=1,q())},burst(){i||(n.burstV=5.2),q()},closeCard(){n.focusTo&&r.onPick?.(null),n.focusTo=0,q()},destroy(){re=!0,cancelAnimationFrame(oe),ke.disconnect(),Ve.disconnect(),document.removeEventListener("visibilitychange",Ge),s.removeEventListener("webglcontextlost",We),o.removeEventListener("pointermove",Ne),o.removeEventListener("pointerleave",J),o.removeEventListener("pointerup",Ie),o.removeEventListener("pointercancel",J),o.removeEventListener("click",Ce),e.getExtension("WEBGL_lose_context")?.loseContext()}};return he(),q(),Te}export{ht as createStage};
