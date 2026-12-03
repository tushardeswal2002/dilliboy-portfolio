// GLSL lives here as template strings so the build needs no shader loader.

export const noise3 = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

export const particlesVert = /* glsl */ `
attribute vec3 posA;
attribute vec3 posB;
attribute float seed;
uniform float uTime, uMorph, uBass, uHigh, uKick, uChaos, uSpeed, uSize, uPixel, uWave, uFlow, uMouseK, uNoise, uAmp, uDissolve, uHide;
uniform vec3 uMouse;
varying float vSeed;
varying float vDepth;
varying float vDis;
${noise3}
void main(){
  float d = seed * 0.35;
  float mt = clamp((uMorph - d) / 0.65, 0., 1.);
  mt = mt * mt * (3. - 2. * mt);
  vec3 p = mix(posA, posB, mt);
  vec3 rdir = normalize(vec3(seed - .5, fract(seed * 7.13) - .5, fract(seed * 13.7) - .5));
  p += sin(mt * 3.14159) * rdir * 2.2;

  float t = uTime * uSpeed;
  vec3 q = p * .32 + vec3(0., 0., t * .25);
  vec3 n = vec3(snoise(q), snoise(q + 31.7), snoise(q + 17.3));
  p += n * (.05 + uChaos * .35 + uBass * .45) * uNoise * uAmp;

  p.y += uWave * sin(p.x * .55 + uTime * 1.8) * cos(p.z * .45 + uTime * 1.2) * (.35 + uBass * 1.8);
  p.z = mix(p.z, mod(p.z + 40. + uTime * 7. * uSpeed, 46.) - 40., uFlow);

  // dissolve (scroll-driven): each particle fades and shrinks exactly where it stands, at its own moment;
  // a fading particle no longer takes the kick, so nothing is pushed anywhere while the word goes
  float dz = clamp((uDissolve - fract(seed * 5.31) * .55) / .45, 0., 1.);
  dz = dz * dz * (3. - 2. * dz);
  vDis = max(dz, uHide);

  p += normalize(p + 1e-4) * uKick * (.15 + seed * .85) * uAmp * (1. - dz);

  vec2 dm = p.xy - uMouse.xy;
  float dl = length(dm);
  p.xy += (dm / max(dl, 1e-3)) * smoothstep(1.7, 0., dl) * 0.9 * uMouseK;

  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (.55 + seed * .9) * (1. + uKick * .7 + uHigh * .6) * (1. - dz * .6) * uPixel / -mv.z;
  vSeed = seed;
  vDepth = -mv.z;
}`;

export const particlesFrag = /* glsl */ `
uniform vec3 uAccent, uBone;
uniform float uKick, uFade, uKickGlow;
varying float vSeed;
varying float vDepth;
varying float vDis;
void main(){
  vec2 c = gl_PointCoord - .5;
  float r = length(c);
  float a = smoothstep(.5, .05, r);
  vec3 col = fract(vSeed * 91.7) < .38 ? uAccent : uBone;
  col *= 1. + uKick * uKickGlow;
  float fog = smoothstep(42., 6., vDepth);
  gl_FragColor = vec4(col, a * (.5 + .5 * fract(vSeed * 33.1)) * fog * uFade * (1. - vDis));
}`;

export const fullscreenVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const bgFrag = /* glsl */ `
uniform float uTime, uBass, uWarm, uSpeed;
uniform vec3 uAccent;
uniform vec2 uRes;
varying vec2 vUv;
${noise3}
void main(){
  vec2 p = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
  float t = uTime * .05 * uSpeed;
  float f = snoise(vec3(p * 1.1, t)) * .5 + snoise(vec3(p * 2.3 + 4., t * 1.6)) * .25;
  float glow = smoothstep(.15, .95, f + .2) * (.07 + uBass * .14);
  vec2 lp = p - vec2(sin(t * 3.) * .5, -.35 + cos(t * 2.) * .15);
  float light = exp(-dot(lp, lp) * 2.6) * (.05 + uBass * .1);
  vec3 col = vec3(.02) + uAccent * (glow + light);
  col = mix(col, col * vec3(1.4, .9, .5), uWarm * .5);
  gl_FragColor = vec4(col, 1.);
}`;

export const postFrag = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime, uAberr, uFlash, uScan, uWarm, uShake, uGrain;
uniform vec2 uRes;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  uv += (vec2(hash(vec2(uTime, 1.)), hash(vec2(1., uTime))) - .5) * uShake * .012;
  vec2 dir = uv - .5;
  float ab = uAberr * .014 + dot(dir, dir) * .006;
  vec3 col;
  col.r = texture2D(tDiffuse, uv + dir * ab).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - dir * ab).b;
  col *= 1. - uScan * .22 * step(.5, fract(gl_FragCoord.y * .25));
  col = mix(col, col * vec3(1.12, .96, .78), uWarm * .55);
  col += (hash(uv * uRes + fract(uTime * 7.) * 91.) - .5) * uGrain;
  col *= mix(1., smoothstep(1.3, .3, length(dir * vec2(1.05, 1.2))), .75);
  col = mix(col, vec3(1.), clamp(uFlash, 0., 1.));
  gl_FragColor = vec4(col, 1.);
}`;

export const planeVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

const planeCommon = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uSize;
uniform float uImgAspect, uTime, uBass, uKick, uVel, uHover, uReveal, uZoom;
uniform vec2 uMouse;
uniform vec3 uAccent;
varying vec2 vUv;
vec2 cover(vec2 uv){
  float pa = uSize.x / uSize.y;
  vec2 s = pa > uImgAspect ? vec2(1., uImgAspect / pa) : vec2(pa / uImgAspect, 1.);
  return (uv - .5) * s / uZoom + .5;
}
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
`;

export const halftoneFrag = /* glsl */ `
${planeCommon}
void main(){
  vec2 uv = cover(vUv);
  uv.x += sin(uv.y * 30. + uTime * 2.) * uVel * .0025;
  vec3 photo = texture2D(tMap, uv).rgb;
  float cell = 4.5 + uBass * 3.5;
  vec2 px = vUv * uSize;
  vec2 cid = floor(px / cell);
  vec2 g = fract(px / cell) - .5;
  float l = lum(texture2D(tMap, cover((cid + .5) * cell / uSize)).rgb);
  float r = pow(l, 1.2) * .72;
  float dotm = smoothstep(r, r - .12, length(g));
  vec3 ht = mix(vec3(.02), mix(vec3(.93, .92, .89), uAccent, smoothstep(.55, .2, l) * .8), dotm);
  vec2 asp = vec2(uSize.x / uSize.y, 1.);
  float lens = smoothstep(.24, .2, distance(vUv * asp, uMouse * asp)) * uHover;
  vec3 col = mix(max(ht, photo * vec3(.42, .4, .4)), photo, lens);
  float edge = step(vUv.y, uReveal);
  gl_FragColor = vec4(col * edge, edge);
}`;

export const stageFrag = /* glsl */ `
${planeCommon}
uniform float uStrobe;
void main(){
  vec2 uv = cover(vUv);
  float s = uKick * .012 + abs(uVel) * .0015;
  vec3 c;
  c.r = texture2D(tMap, uv + vec2(s, 0.)).r;
  c.g = texture2D(tMap, uv).g;
  c.b = texture2D(tMap, uv - vec2(s, 0.)).b;
  float l = lum(c);
  vec3 duo = mix(vec3(.02), uAccent, smoothstep(.05, .6, l));
  duo = mix(duo, vec3(1.), smoothstep(.6, 1., l));
  vec3 col = duo * (1. + uHover * .12);
  col += uStrobe * .9;
  float edge = step(1. - uReveal, vUv.y);
  gl_FragColor = vec4(col * edge, edge);
}`;

/** Boot reel photo: duotone with a directional motion streak and RGB split. */
export const reelFrag = /* glsl */ `
uniform sampler2D tMap;
uniform float uAmt, uSplit, uBlur;
uniform vec2 uDir;
uniform vec3 uAccent;
varying vec2 vUv;
void main(){
  vec3 c = vec3(0.);
  for (int i = 0; i < 8; i++) {
    vec2 o = uDir * (float(i) / 7. - .5) * uBlur;
    c.r += texture2D(tMap, vUv + o + vec2(uSplit, 0.)).r;
    c.g += texture2D(tMap, vUv + o).g;
    c.b += texture2D(tMap, vUv + o - vec2(uSplit, 0.)).b;
  }
  c /= 8.;
  float l = dot(c, vec3(.299, .587, .114));
  vec3 duo = mix(vec3(.02), uAccent, smoothstep(.04, .6, l));
  duo = mix(duo, vec3(1.), smoothstep(.62, 1., l));
  vec3 col = mix(duo, c, .3);
  vec2 e = smoothstep(0., .08, vUv) * smoothstep(1., .92, vUv);
  gl_FragColor = vec4(col, uAmt * e.x * e.y);
}`;

/** Work artwork: liquid ripples + lens + RGB split that live around the cursor while it is over the card. */
export const liquidFrag = /* glsl */ `
${planeCommon}
void main(){
  vec2 asp = vec2(uSize.x / uSize.y, 1.);
  vec2 d = (vUv - uMouse) * asp;
  float r = length(d);
  float fall = exp(-r * 5.5) * uHover;
  float ripple = sin(r * 46. - uTime * 7.) * fall * .012 + uKick * fall * .02;
  vec2 dir = d / max(r, 1e-4);
  vec2 uv = vUv - dir * ripple / asp - dir * fall * .035 / asp;
  float s = fall * .012 + uKick * .004 * uHover;
  vec3 c;
  c.r = texture2D(tMap, cover(uv + dir * s)).r;
  c.g = texture2D(tMap, cover(uv)).g;
  c.b = texture2D(tMap, cover(uv - dir * s)).b;
  c += smoothstep(.06, .0, abs(r - .18 - .02 * sin(uTime * 3.))) * .08 * uHover;
  float edge = step(vUv.y, uReveal);
  gl_FragColor = vec4(c * edge, edge);
}`;
