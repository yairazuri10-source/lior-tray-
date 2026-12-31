// Small signed-distance path tracer that draws the 3D objects in /img/3d.
//   g++ -O3 -march=native -ffast-math -fopenmp tools/render3d.cpp -o render3d
//   ./render3d <scene> <width> <height> <samples> <param 0..1> <out.pam>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <algorithm>
using namespace std;
typedef float F;
struct V { F x, y, z; V(F a = 0) : x(a), y(a), z(a) {} V(F a, F b, F c) : x(a), y(b), z(c) {} };
static inline V operator+(V a, V b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V operator-(V a, V b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V operator*(V a, V b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline V operator*(V a, F s) { return V(a.x * s, a.y * s, a.z * s); }
static inline F dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline F len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { return a * (1 / len(a)); }
static inline V cross(V a, V b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V mix(V a, V b, F t) { return a * (1 - t) + b * t; }
static inline F cl(F x, F a = 0, F b = 1) { return x < a ? a : x > b ? b : x; }
static inline F ss(F a, F b, F x) { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static inline V rx(V p, F a) { F c = cosf(a), s = sinf(a); return V(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
static inline V ry(V p, F a) { F c = cosf(a), s = sinf(a); return V(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
static inline V rz(V p, F a) { F c = cosf(a), s = sinf(a); return V(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
static inline F h2(F a, F b) { return sqrtf(a * a + b * b); }
static inline F smin(F a, F b, F k) { F h = max(k - fabsf(a - b), 0.f) / k; return min(a, b) - h * h * k * .25f; }
static inline F smax(F a, F b, F k) { return -smin(-a, -b, k); }
static inline F sph(V p, F r) { return len(p) - r; }
static inline F capX(V p, F h, F r) { p.x -= cl(p.x, -h, h); return len(p) - r; }
static inline F seg(V p, V a, V b, F r) { V q = p - a, d = b - a; F t = cl(dot(q, d) / dot(d, d)); return len(q - d * t) - r; }
static inline F box(V p, V b, F r) { V q(fabsf(p.x) - b.x + r, fabsf(p.y) - b.y + r, fabsf(p.z) - b.z + r); return len(V(max(q.x, 0.f), max(q.y, 0.f), max(q.z, 0.f))) + min(max(q.x, max(q.y, q.z)), 0.f) - r; }
static inline F cylY(V p, F r, F h, F e) { F a = h2(p.x, p.z) - r + e, b = fabsf(p.y) - h + e; return min(max(a, b), 0.f) + h2(max(a, 0.f), max(b, 0.f)) - e; }
static inline F torZ(V p, F R, F r) { return h2(h2(p.x, p.y) - R, p.z) - r; }
static V hex(unsigned c) { auto f = [](F v) { v /= 255; return v <= .04045f ? v / 12.92f : powf((v + .055f) / 1.055f, 2.4f); }; return V(f(c >> 16 & 255), f(c >> 8 & 255), f(c & 255)); }

// kind 0: lacquered solid, 1: clear medium, 2: metal
struct M { int kind; V col; F rough, ior; bool see; F glow; };
static const int NP = 6;
static string scene; static F par; static int nparts = 1; static int sid = 0;
static vector<string> names = {"iron","probiotic","magnesium","zinc","d3","b12","b12a","b12b","great","tired","lowSugar","nausea","glass","ring","bead","drop","bell","gear","bowl","shield","heart","flame","clock","check","tube","book","lemon","egg","apple","toast","tea","avocado","fish","chicken","potato","pan","rice","oats","meatballs"};

static F capsule(V p, F &side) { p = ry(rz(p, .62f), -.42f); side = p.x; F a = capX(p, .5f, .4f), b = max(capX(p, .5f, .425f), -(p.x + .06f)); return smin(a, b, .012f); }
static F halfCap(V p, bool top) { if (!top) p.y = -p.y; p = rx(p, top ? .3f : -.42f); p = rz(p, .1f); p.y += .56f; V q = p; q.y -= cl(q.y, 0, .74f); F o = len(q) - .5f; return smax(o, -p.y, .035f); }
static F face(V p, int k) {
  F d = 9; p.x = -p.x; V q = p; q.x = fabsf(q.x);
  auto arc = [&](F cx, F cy, F R, F a0, F a1, F r) { F x = p.x - cx, y = p.y - cy, a = atan2f(y, x); a = cl(a, a0, a1); return h2(x - R * cosf(a), y - R * sinf(a)) - r; };
  if (k == 0) { d = min(d, len(V((q.x - .3f), (q.y - .2f) * .72f, 0)) - .085f); d = min(d, arc(0, -.04f, .36f, -2.75f, -.39f, .05f)); }
  if (k == 1) { d = min(d, h2(max(fabsf(q.x - .3f) - .12f, 0.f), q.y - .14f) - .048f); d = min(d, h2(max(fabsf(p.x) - .13f, 0.f), p.y + .28f) - .048f); }
  if (k == 2) { d = min(d, len(V((q.x - .3f), (q.y - .16f) * .75f, 0)) - .08f); d = min(d, arc(0, -.52f, .27f, .5f, 2.64f, .05f)); }
  if (k == 3) { V e(q.x - .3f, q.y - .17f, 0); F ay = fabsf(e.y); F t = cl((-e.x + ay * .6f + .1f) / .2f / 1.36f * 1.0f, 0, 1); (void)t; V a(-.11f, 0, 0), b(.09f, .11f, 0); V w(e.x, ay, 0); V ba = b - a, pa = w - a; F h = cl(dot(pa, ba) / dot(ba, ba)); d = min(d, len(pa - ba * h) - .045f); F x = cl(p.x, -.3f, .3f); d = min(d, h2(p.x - x, p.y + .3f + .06f * sinf(x * 16)) * .8f - .042f); }
  return d;
}
static F heart(V p) {
  const F k = 1.42f; F x = fabsf(p.x) / k, y = (p.y + .80f) / k, d;
  if (y + x > 1) d = h2(x - .25f, y - .75f) - .35355f;
  else { F m = .5f * max(x + y, 0.f); d = min(h2(x, y - 1), h2(x - m, y - m)) * (x > y ? 1 : -1); }
  return h2(max(d * k + .36f, 0.f), p.z * 1.05f) - .36f;
}
static F drop(V p, F s) { p = p * (1 / s); F y = p.y + .25f; F t = cl(y / 1.0f, 0, 1); F r = .56f * powf(max(0.f, 1 - powf(t, 1.5f)), 1.1f) + .02f; V c(p.x, y - t, p.z); return (len(c) - r) * .62f * s; }

static F ell(V p, V r) { V q(p.x / r.x, p.y / r.y, p.z / r.z); return (len(q) - 1) * min(r.x, min(r.y, r.z)); }
static V avo(V p) { return rz(rx(ry(p, .42f), .12f), .3f); }
static F pear(V q) { return smin(len(q - V(0, -.24f, 0)) - .62f, len(q - V(0, .46f, 0)) - .34f, .55f); }
static V bowlP(V p) { return rx(p + V(0, -.1f, 0), -.5f); }
static F bowlD(V q) { F r = len(q), b = max(fabsf(r - .86f) - .055f, q.y - .1f); b = smin(b, h2(h2(q.x, q.z) - .855f, q.y - .1f) - .07f, .04f); return smin(b, cylY(q - V(0, -.86f, 0), .34f, .07f, .05f), .06f); }
static V panP(V p) { return rx(ry(p + V(.2f, .04f, 0), .35f), -.85f); }

// distances for every part, in priority order (first part wins where parts overlap)
static void parts(V p, F *d) {
  F s;
  switch (sid) {
    case 0: case 1: case 5: d[0] = capsule(p, s); break;
    case 2: { V q = ry(rz(p, .55f), -.3f); q.y *= 1.f; F b = capX(q, .52f, .37f); F g = h2(q.x, h2(q.y, q.z) - .385f) - .055f; d[0] = smax(b, -g, .05f); break; }
    case 3: { V q = rx(rz(p, -.2f), -.95f); V e(q.x, q.y, q.z); F b = cylY(e, .84f, .25f, .13f); F dome = len(V(q.x, q.y + 1.62f, q.z)) - 1.97f; F dm2 = len(V(q.x, q.y - 1.62f, q.z)) - 1.97f; b = smax(smax(b, dome, .05f), dm2, .05f); V r = ry(q, .75f); F g = h2(r.z, fabsf(q.y) - .25f) - .12f; d[0] = smax(b, -g, .04f); break; }
    case 4: { V q = ry(rz(p, .45f), -.25f); V e(q.x * .74f, q.y, q.z); d[0] = (len(e) - .60f) * .82f; d[1] = len(V(q.x - .1f, q.y - .02f, q.z)) - .0f; d[1] = 9; break; }
    case 6: d[0] = halfCap(p, true); break;
    case 7: d[0] = halfCap(p, false); break;
    case 8: case 9: case 10: case 11: { V q = rx(ry(p, .22f), .12f); F b = len(V(q.x, q.y * 1.03f, q.z)) - .88f; F f = q.z > 0 ? face(q, sid - 8) : 9; d[0] = smax(b, -max(f, .74f * .88f - len(q)), .05f) * .9f; break; }
    case 12: { // tumbler with water
      V q = p; F y = q.y; F R = .60f + .13f * (y + 1) / 2; F r = h2(q.x, q.z);
      F out = max(r - R, fabsf(y) - 1.f); F o2 = smax((r - R) * .99f, fabsf(y) - 1.f, .10f);
      F in = smax((r - (R - .065f)) * .99f, -(y + .84f), .16f); (void)out;
      d[0] = smax(o2, -in, .05f);
      F lvl = -.84f + par * 1.62f; F wave = .016f * sinf(5 * q.x + par * 40) + .011f * sinf(7 * q.z + 3 * q.x + par * 63);
      d[1] = par < .01f ? 9 : max(max((r - (R - .045f)) * .99f, -(y + .87f)), (y - lvl - wave) * .96f); break; }
    case 13: d[0] = torZ(p, .80f, .135f); break;
    case 14: d[0] = sph(p, .86f); break;
    case 15: d[0] = drop(ry(p, 0), 1.12f); break;
    case 16: { V q = rz(p, -.22f); F y = q.y, r = h2(q.x, q.z); F t = cl((y + .55f) / 1.15f); F R = .74f - .36f * ss(0, .55f, t) ; F b = smax(r - R, max(-(y + .5f), y - .62f), .3f) * .62f; F rim = h2(r - .72f, y + .5f) - .1f; b = smin(b, rim, .12f); b = smin(b, h2(h2(q.x, y - .78f) - .11f, q.z) - .05f, .05f); d[0] = b; d[1] = len(q - V(0, -.68f, 0)) - .19f; break; }
    case 17: { V q = rx(ry(p, .5f), .3f); F r = h2(q.x, q.y), a = atan2f(q.y, q.x); F n = 8, w = 6.2831853f / n; F a2 = a - w * roundf(a / w); V t(r * cosf(a2) - .72f, r * sinf(a2), q.z); F b = max(r - .66f, fabsf(q.z) - .2f); b = smin(b, box(t, V(.19f, .14f, .2f), .06f), .08f); b = smax(b, -(r - .29f), .07f); F gr = max(fabsf(r - .48f) - .08f, .16f - fabsf(q.z)); d[0] = smax(b, -gr, .05f) * .9f; break; }
    case 18: { V q = p + V(0, .1f, 0); q = rx(q, .28f); F r = len(q); F b = max(fabsf(r - .86f) - .055f, q.y - .1f); b = smin(b, h2(h2(q.x, q.z) - .855f, q.y - .1f) - .07f, .04f); b = smin(b, cylY(q - V(0, -.86f, 0), .34f, .07f, .05f), .06f); d[0] = b;
      d[1] = min(len(q - V(-.36f, .2f, .28f)) - .3f, len(q - V(.12f, .13f, .5f)) - .22f); d[2] = min(len(V(1, 1, .8f) * (q - V(.36f, .22f, .1f))) - .33f, 9.f) * .9f; F lf = 9; for (int i = 0; i < 6; i++) { F an = i * 1.05f + .4f; V c(cosf(an) * .5f, .1f, sinf(an) * .42f - .15f); V u = rz(ry(q - c, an), .7f + .2f * (i % 2)); lf = min(lf, len(V(u.x * .55f, u.y * 2.2f + .25f * u.z * u.z, u.z)) - .23f); } d[3] = lf * .42f; d[4] = max(len(q) - .8f, q.y - .0f); break; }
    case 19: { V q = ry(p, .4f); F x = fabsf(q.x), y = q.y + .02f; F side = len(V(x + .62f, y - .22f, 0)) - 1.36f; F top = y - .78f + .16f * x * x * 2 - .1f * cosf(x * 4); F s2 = smax(side, top, .14f); F z = fabsf(q.z) - .17f + .1f * h2(x, y) ; d[0] = smax(s2, z, .16f) * .8f; F c1 = box(q - V(0, .05f, .2f), V(.11f, .36f, .12f), .06f), c2 = box(q - V(0, .05f, .2f), V(.36f, .11f, .12f), .06f); d[1] = d[0]; d[0] = smin(c1, c2, .04f); break; }
    case 20: d[0] = heart(rx(ry(p, .35f), .05f)) * .85f; break;
    case 21: { V q = p; F tw = .5f * (q.y + .3f); q = ry(q, tw * 1.6f); q.x += .13f * sinf(q.y * 3.4f + .4f); F a = drop(q - V(0, -.02f, 0), 1.0f); V b = p - V(.30f, -.26f, .06f); b.x -= .1f * sinf(b.y * 4); F c = drop(b, .60f); V e = p - V(-.34f, -.34f, .05f); e.x += .08f * sinf(e.y * 4); F g = drop(e, .5f); d[0] = smin(smin(a, c, .12f), g, .12f) * .82f; break; }
    case 22: { V q = rx(ry(p, .42f), .08f); V c(q.x, q.z, q.y); d[1] = cylY(c, .88f, .2f, .1f); F dish = cylY(c - V(0, .2f, 0), .70f, .07f, .03f); d[1] = smax(d[1], -dish, .04f); F h = seg(q, V(0, 0, .2f), V(0, .46f, .2f), .05f); h = min(h, seg(q, V(0, 0, .2f), V(.32f, -.14f, .2f), .055f)); h = min(h, len(q - V(0, 0, .2f)) - .085f); d[0] = h; F tk = 9; for (int i = 0; i < 4; i++) tk = min(tk, len(q - V(.57f * cosf(i * 1.5708f), .57f * sinf(i * 1.5708f), .14f)) - .05f); d[2] = tk; break; }
    case 23: { V q = ry(rx(p, .1f), .3f); d[0] = smin(seg(q, V(-.58f, .0f, 0), V(-.16f, -.42f, 0), .2f), seg(q, V(-.16f, -.42f, 0), V(.62f, .5f, 0), .2f), .05f); break; }
    case 24: { V q = rz(p, -.42f); F r = h2(q.x, q.z); V b = q; b.y -= cl(b.y, -.62f, 5.f); F o = max(len(V(b.x, b.y, b.z)) - .32f, q.y - .92f); F i = len(V(b.x, b.y, b.z)) - .265f; F g = smax(o, -i, .03f); g = smin(g, h2(r - .32f, q.y - .9f) - .055f, .03f); d[0] = g; F lv = rz(V(q.x, q.y, q.z), .42f).y - .12f; d[1] = max(len(V(b.x, b.y, b.z)) - .28f, lv); break; }
    case 25: { V q = rx(ry(p, .55f), .12f); q = rz(q, -.08f); d[0] = max(max(box(q - V(.05f, 0, 0), V(.60f, .80f, .145f), .03f), -9.f), -9.f); F cv = min(box(q - V(0, 0, .19f), V(.68f, .88f, .045f), .04f), box(q - V(0, 0, -.19f), V(.68f, .88f, .045f), .04f)); cv = smin(cv, box(q - V(-.64f, 0, 0), V(.055f, .88f, .23f), .05f), .06f); d[1] = cv; F c1 = box(q - V(.02f, .12f, .25f), V(.09f, .28f, .05f), .035f), c2 = box(q - V(.02f, .12f, .25f), V(.28f, .09f, .05f), .035f); d[2] = smin(c1, c2, .03f); break; }
    case 26: { V q = ry(rx(p, .22f), .38f); F e = (len(V(q.x * .86f, q.y, q.z + .1f)) - .78f) * .86f; e = smin(e, len(V(fabsf(q.x) - .88f, q.y, q.z + .1f)) - .1f, .16f); d[1] = smax(e, q.z - .26f, .05f); F a = atan2f(q.y, q.x), rr = h2(q.x * .86f, q.y); F w = 6.2831853f / 9, a2 = a - w * roundf(a / w); F sg = max(rr - .56f, (fabsf(a2) - w * .5f) * rr + .035f); d[0] = smax(max(sg, .07f - rr), fabsf(q.z - .25f) - .045f, .03f) * .9f; break; }
    case 27: { V q = rx(p, 1.05f); F a = atan2f(q.z, q.x), r = h2(q.x, q.z); F R = .82f + .07f * sinf(3 * a + 1) + .05f * sinf(5 * a); F t = .11f - .05f * ss(.3f, .9f, r); d[1] = smax((r - R) * .8f, fabsf(q.y) - t, .13f) * .85f; V y(q.x + .05f, (q.y - .08f) * 1.35f, q.z - .02f); d[0] = (len(y) - .36f) * .75f; d[2] = 9; break; }
    case 28: { V q = rz(p + V(0, .1f, 0), .08f); F r = h2(q.x, q.z); F b = len(V(r - .30f, q.y * .98f, 0)) - .50f; F low = len(V(q.x, q.y + .12f, q.z)) - .68f; b = smin(b, low, .2f); d[0] = b * .9f; d[1] = seg(q, V(0, .32f, 0), V(.08f, .80f, 0), .045f); V l = rz(q - V(.34f, .72f, .02f), -.45f); d[2] = max(len(V(l.x, fabsf(l.y) + .17f, l.z)) - .32f, fabsf(l.z - .15f * l.x * l.x) - .035f) * .8f; break; }
    case 29: { V q = rx(ry(p, .45f), .12f); F x = fabsf(q.x); F o = smin(box(q - V(0, -.14f, 0), V(.62f, .62f, .19f), .13f), smax(h2(max(x - .38f, 0.f), q.y - .44f) - .36f, fabsf(q.z) - .19f, .12f), .06f); d[1] = o * .9f; F in = min(box(q - V(0, -.14f, .1f), V(.52f, .53f, .125f), .08f), smax(h2(max(x - .36f, 0.f), q.y - .42f) - .27f, fabsf(q.z - .1f) - .125f, .05f)); d[0] = in * .9f; break; }
    case 30: { V q = rx(p + V(.12f, .05f, 0), .52f); F r = h2(q.x, q.z); F R = .50f + .20f * ss(-.7f, .5f, q.y); F o = smax(r - R, fabsf(q.y) - .56f, .1f) * .9f; F in = smax(r - (R - .075f), -(q.y + .46f), .1f) * .9f; F c = smax(o, -in, .05f); F h = h2(h2(q.x - .68f, (q.y - .06f) * .95f) - .25f, q.z) - .075f; c = min(c, max(h, -(r - R + .03f))); d[0] = c; d[1] = max(r - (R - .06f), fabsf(q.y - .33f) - .02f); d[2] = smax(cylY(q - V(0, -.62f, 0), .92f, .05f, .05f), -9.f, .01f); break; }
    case 31: { V q = avo(p); F b = pear(q); d[0] = len(q - V(0, -.26f, .1f)) - .29f; d[1] = smax(b + .055f, fabsf(q.z - .03f) - .13f, .03f); d[2] = smax(b, q.z - .11f, .05f); break; }
    case 32: { V q = rz(ry(p, .35f), -.16f); q.x += .12f; F b = ell(q, V(.80f, .43f, .25f)); V t = q; t.z *= 1.9f; F tl = min(seg(t, V(.66f, 0, 0), V(1.02f, .34f, 0), .13f), seg(t, V(.66f, 0, 0), V(1.02f, -.34f, 0), .13f)) * .6f; b = smin(b, tl, .16f); F fn = min(seg(t, V(-.15f, .36f, 0), V(.28f, .46f, 0), .12f), seg(t, V(-.02f, -.36f, 0), V(.24f, -.45f, 0), .1f)) * .6f; b = smin(b, fn, .1f); V g = q - V(-.42f, 0, .2f); b = smax(b, -(fabsf(h2(g.x + .12f, g.y) - .3f) - .012f + (g.x < 0 || g.z < -.12f ? 1.f : 0.f)), .02f); d[1] = b * .8f; d[0] = len(q - V(-.54f, .1f, .17f)) - .075f; break; }
    case 33: { V q = rx(ry(p, .3f), .1f); F m = smin(ell(rz(q - V(-.22f, .2f, 0), .75f), V(.62f, .52f, .48f)), len(q - V(.22f, -.24f, 0)) - .2f, .42f); d[0] = m * .9f; F b = seg(q, V(.1f, -.1f, 0), V(.62f, -.62f, 0), .1f); b = smin(b, min(len(q - V(.74f, -.6f, 0)) - .14f, len(q - V(.6f, -.76f, 0)) - .14f), .06f); d[1] = b; break; }
    case 34: { V q = rz(rx(ry(p, .3f), -.75f), .1f); F b = ell(q, V(.88f, .58f, .60f)) + .015f * sinf(q.x * 6 + 1) * sinf(q.z * 5); V c = q - V(0, .5f, 0); F sl = min(box(c, V(.52f, .3f, .13f), .1f), box(c, V(.15f, .3f, .4f), .1f)); d[2] = smax(b, -sl, .08f) * .85f; d[1] = smax(b + .09f, -box(c - V(0, .08f, 0), V(.4f, .16f, .05f), .03f), .06f) * .85f; d[0] = box(ry(rz(q - V(.02f, .50f, .02f), .12f), .4f), V(.17f, .1f, .15f), .04f); break; }
    case 35: { V q = panP(p); F r = h2(q.x, q.z); F o = cylY(q, .80f, .15f, .09f), in = cylY(q - V(0, .14f, 0), .70f, .16f, .06f); F pn = smax(o, -in, .04f); pn = smin(pn, box(q - V(.94f, .06f, 0), V(.22f, .055f, .11f), .05f), .06f); d[3] = pn; d[2] = max(r - .71f, fabsf(q.y - .03f) - .04f + .01f * sinf(q.x * 14) * sinf(q.z * 12)) * .85f; F w = 9, y = 9; static const F ex[] = {-.28f, .28f, -.02f}, ez[] = {-.18f, -.12f, .33f}; for (int i = 0; i < 3; i++) { V c = q - V(ex[i], .08f, ez[i]); F a = atan2f(c.z, c.x), R = .25f + .025f * sinf(3 * a + i * 2); w = min(w, smax(h2(c.x, c.z) - R, fabsf(c.y) - .035f, .06f)); y = min(y, ell(c - V(0, .03f, 0), V(.115f, .09f, .115f))); } d[1] = w * .9f; d[0] = y; break; }
    case 36: { V q = bowlP(p); d[2] = bowlD(q); F g = .022f * sinf(q.x * 26 + 3 * sinf(q.z * 9)) * sinf(q.z * 24 + 2 * sinf(q.x * 11)) * cosf(q.y * 17); d[1] = (ell(q - V(0, .04f, 0), V(.77f, .52f, .77f)) + g) * .7f; F z = 9; for (int i = 0; i < 3; i++) { V c = q - V(-.26f + .27f * i, .50f - .07f * fabsf(i - 1.f), .34f); z = min(z, cylY(rx(rz(c, .25f * (1 - i)), -.5f), .19f, .045f, .03f)); } d[0] = z; break; }
    case 37: { V q = bowlP(p); d[2] = bowlD(q); F g = .02f * sinf(q.x * 15 + 2 * sinf(q.z * 7)) * sinf(q.z * 14 + q.x * 5); d[1] = (ell(q - V(0, -.02f, 0), V(.79f, .24f, .79f)) + g) * .75f; F z = 9; for (int i = 0; i < 5; i++) { F a = i * 1.257f + .3f; V c = ry(q - V(cosf(a) * .3f, .24f, sinf(a) * .3f), a * 1.7f); z = min(z, ell(c, V(.17f, .07f, .1f))); } d[0] = z; break; }
    case 38: { V q = bowlP(p); d[2] = bowlD(q); F g = .02f * sinf(q.x * 30) * sinf(q.z * 30) * cosf(q.y * 20); d[1] = (ell(q - V(0, -.02f, 0), V(.78f, .3f, .78f)) + g) * .7f; F z = 9; static const F bx[] = {-.34f, .32f, -.02f, 0.f}, bz[] = {.06f, .02f, .36f, -.3f}; for (int i = 0; i < 4; i++) { V c = q - V(bx[i], .30f, bz[i]); z = min(z, len(c) - .27f + .012f * sinf(c.x * 22 + i) * sinf(c.y * 19) * sinf(c.z * 21)); } d[0] = z * .85f; break; }
  }
}
static M mat(int k, V p) {
  F s; auto L = [](unsigned c, F r = .1f) { return M{0, hex(c), r, 1.5f, false, 0}; };
  switch (sid) {
    case 0: capsule(p, s); return L(s < -.06f ? 0xFFF1E6 : 0xD3123C, .07f);
    case 1: capsule(p, s); return L(s < -.06f ? 0xFFFFFF : 0x05A892, .07f);
    case 5: capsule(p, s); return L(s < -.06f ? 0xFFC0E2 : 0xE0208F, .07f);
    case 2: return L(0x8E66FF, .13f);
    case 3: return L(0xE3DEF5, .16f);
    case 4: return M{1, V(.04f, .42f, 3.4f), .0f, 1.42f, false, .0f};
    case 6: return halfCap(p, true) < .02f && rz(rx(p, .3f), .1f).y < -.54f ? L(0xA80E63, .4f) : L(0xE0208F, .07f);
    case 7: { V q = p; q.y = -q.y; return rz(rx(q, -.42f), .1f).y < -.54f ? L(0xE07BB4, .4f) : L(0xFFB5DC, .07f); }
    case 8: case 9: case 10: case 11: { V q = rx(ry(p, .22f), .12f); static unsigned c[] = {0xFFCB2E, 0x9C86FF, 0x5CB8FF, 0x7EDB9A}; F f = q.z > 0 ? face(q, sid - 8) : 9; F t = ss(.012f, -.012f, f); return M{0, mix(hex(c[sid - 8]), hex(0x2A0D6E), t), .09f + .2f * t, 1.5f, false, 0}; }
    case 12: return k == 0 ? M{1, V(.10f, .04f, .02f), 0, 1.45f, true, 0} : M{1, V(2.6f, 1.25f, .9f), 0, 1.33f, true, 0};
    case 13: return L(0xD9D0FA, .06f);
    case 14: return L(0xD9D0FA, .05f);
    case 15: return M{0, hex(0xD8093A), .04f, 1.55f, false, 0};
    case 16: return M{2, hex(k ? 0xE08A1E : 0xFFC247), .16f, 1.5f, false, 0};
    case 17: return M{2, hex(0xCFC2FF), .22f, 1.5f, false, 0};
    case 18: { static unsigned c[] = {0xF7F3FF, 0xE8263C, 0xFFC22E, 0x3FAE4A, 0x5C9E3C}; return L(c[k], k == 3 ? .3f : .08f); }
    case 19: return k == 0 ? L(0xFFFFFF, .1f) : M{0, hex(0x12B894), .08f, 1.5f, false, 0};
    case 20: return L(0xFF3D77, .05f);
    case 21: { F t = cl((p.y + .75f) / 1.5f); return M{0, mix(hex(0xFFC21A), hex(0xFF4B12), ss(.0f, .8f, t)), .1f, 1.45f, false, .42f}; }
    case 22: return k == 0 ? L(0x3A14B8, .15f) : k == 1 ? ([&] { V q = rx(ry(p, .42f), .08f); return h2(q.x, q.y) < .69f && q.z > .05f ? L(0xFBF9FF, .25f) : L(0x7A4DFF, .08f); })() : L(0xB49BFF, .2f);
    case 23: return L(0x2ED8A7, .08f);
    case 24: return k == 0 ? M{1, V(.10f, .06f, .02f), 0, 1.45f, true, 0} : M{0, hex(0xD8093A), .05f, 1.4f, false, 0};
    case 25: return k == 0 ? L(0xFBF7FF, .5f) : k == 1 ? L(0x6B3BF5, .12f) : L(0xFFFFFF, .12f);
    case 26: { V q = ry(rx(p, .22f), .38f); return k == 0 ? L(0xFFD61F, .06f) : L(q.z > .2f && h2(q.x * .86f, q.y) < .68f ? 0xFFF6CF : 0xFFC400, .16f); }
    case 27: return k == 0 ? L(0xFFA412, .04f) : L(0xFBF8FF, .08f);
    case 28: return k == 0 ? L(0xE3182F, .06f) : k == 1 ? L(0x6B3A1E, .4f) : L(0x43B14B, .12f);
    case 29: return k == 0 ? L(0xFFE0A3, .5f) : L(0xC0701F, .3f);
    case 30: return k == 0 ? L(0xF7F3FF, .06f) : k == 1 ? L(0xC9691A, .03f) : L(0xBCA6FF, .08f);
    case 31: { V q = avo(p); return k == 0 ? L(0x7A3B1C, .08f) : k == 1 ? M{0, mix(hex(0x7FC23A), hex(0xF3EE92), ss(-.06f, -.26f, pear(q))), .14f, 1.5f, false, 0} : L(0x2C5E2E, .16f); }
    case 32: { V q = rz(ry(p, .35f), -.16f); return k == 0 ? L(0x24104F, .04f) : M{0, mix(hex(0xFFE3D2), hex(0xFF6E5A), ss(-.22f, .12f, q.y)), .07f, 1.5f, false, 0}; }
    case 33: return k == 0 ? M{0, mix(hex(0xB4530F), hex(0xF09A2C), ss(-.3f, .5f, p.y)), .09f, 1.5f, false, 0} : L(0xFFF4E2, .14f);
    case 34: return k == 0 ? L(0xFFC91F, .05f) : k == 1 ? L(0xFFE9A6, .4f) : L(0xB97A3C, .3f);
    case 35: return k == 0 ? L(0xFFAE12, .04f) : k == 1 ? L(0xFDFBFF, .1f) : k == 2 ? L(0xD92B16, .07f) : L(0x4B2FA8, .14f);
    case 36: return k == 0 ? (h2(p.x, p.y) < 9 ? L(0x62B23C, .14f) : L(0)) : k == 1 ? L(0xFFFDF6, .3f) : L(0x8E66FF, .08f);
    case 37: return k == 0 ? L(0xA85C22, .16f) : k == 1 ? L(0xF1D6A2, .25f) : L(0xFF8FBE, .08f);
    case 38: return k == 0 ? L(0x9A4A1E, .13f) : k == 1 ? L(0xF4D98C, .3f) : L(0x2FB9A6, .08f);
  }
  return L(0xffffff);
}

struct R { unsigned s; F f() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return (s >> 8) * (1.f / 16777216.f); } };
static V env(V d) {
  F t = d.y * .5f + .5f; V c = mix(V(.17f, .11f, .46f), V(.80f, .76f, 1.02f), ss(.1f, .95f, t));
  auto soft = [&](V dir, F w, F h, F e, V col) { V n = norm(dir), u = norm(cross(V(0, 1, 0), n)), v = cross(n, u); F z = dot(d, n); if (z <= 0) return V(0); F a = fabsf(dot(d, u) / z) - w, b = fabsf(dot(d, v) / z) - h; F m = h2(max(a, 0.f), max(b, 0.f)); return col * ss(e, 0, m); };
  c = c + soft(V(-.75f, 1.05f, .85f), .42f, .30f, .12f, V(8.4f, 8.2f, 8.6f));
  c = c + soft(V(1.f, .25f, .25f), .14f, .75f, .1f, V(4.6f, 4.2f, 6.6f));
  c = c + soft(V(-.9f, -.15f, -.7f), .2f, .7f, .2f, V(3.2f, 2.2f, 6.f));
  c = c + soft(V(.1f, .2f, 1), .9f, .6f, .5f, V(.55f, .52f, .62f));
  return c;
}
static int medium(const F *d) { for (int i = 0; i < nparts; i++) if (d[i] < 0) return i; return nparts; }
static V grad(V p, int k) { const F e = .0012f; F a[NP], b[NP]; V n; parts(p + V(e, 0, 0), a); parts(p - V(e, 0, 0), b); n.x = a[k] - b[k]; parts(p + V(0, e, 0), a); parts(p - V(0, e, 0), b); n.y = a[k] - b[k]; parts(p + V(0, 0, e), a); parts(p - V(0, 0, e), b); n.z = a[k] - b[k]; return norm(n + V(1e-9f)); }
static bool march(V &p, V d, int med, int &hitk, F &dist) {
  F t = 0; F D[NP]; // jump to the bounding sphere first
  F b = dot(p, d), c = dot(p, p) - 1.75f * 1.75f;
  if (c > 0) { F q = b * b - c; if (q < 0 || b > 0) return false; t = -b - sqrtf(q); }
  for (int i = 0; i < 220; i++) {
    V q = p + d * t; parts(q, D); F m = 9; int k = 0;
    for (int j = 0; j < nparts && j <= med; j++) { F a = fabsf(D[j]); if (a < m) { m = a; k = j; } }
    if (m < .0004f) { p = q; hitk = k; dist = t; return true; }
    t += max(m * .92f, .0003f); if (dot(q, q) > 3.4f && dot(q, d) > 0) return false;
  }
  p = p + d * t; hitk = 0; dist = t; return false;
}
static V cosdir(V n, R &r) { F a = 6.2831853f * r.f(), z = 2 * r.f() - 1, q = sqrtf(max(0.f, 1 - z * z)); return norm(n * 1.0005f + V(q * cosf(a), q * sinf(a), z)); }
static V fuzz(V d, F g, R &r) { F a = 6.2831853f * r.f(), z = 2 * r.f() - 1, q = sqrtf(max(0.f, 1 - z * z)), u = powf(r.f(), .3333f); return norm(d + V(q * cosf(a), q * sinf(a), z) * (g * g * 2.2f * u)); }

// returns light, and in `clear` how much of the page behind shows through
static V trace(V o, V d, R &r, F &clear, bool &hitAny) {
  V T(1), L(0); bool straight = true; hitAny = false; clear = 0; F D[NP]; int med = nparts;
  for (int b = 0; b < 14; b++) {
    int k; F t; V p = o;
    if (!march(p, d, med, k, t)) {
      if (!hitAny) { clear = 1; return V(0); }
      if (straight && d.z < -.2f) { clear = (T.x + T.y + T.z) / 3; return L + V(.30f, .34f, .5f) * (1 - clear) * .3f; }
      return L + T * env(d);
    }
    hitAny = true;
    if (med < nparts && sid == 4) L = L + T * V(1.05f, .50f, .02f) * ((1 - expf(-.9f * t)) * .85f);
    if (med == 1 && sid == 12) L = L + T * V(.06f, .62f, 1.25f) * (1 - expf(-1.5f * t));
    if (med < nparts) { M m = mat(med, p); if (m.kind == 1) T = T * V(expf(-m.col.x * t), expf(-m.col.y * t), expf(-m.col.z * t)); }
    V n = grad(p, k); bool in = dot(n, d) > 0; if (in) n = n * -1.f;
    const F E = .0022f; V a = p + n * E, c = p - n * E; parts(c, D); int m2 = medium(D); parts(a, D); int m1 = medium(D);
    if (m1 == m2) { o = p + d * (E * 2); parts(o, D); med = medium(D); continue; }
    M x = mat(m2 < nparts ? m2 : 0, p); bool solid = m2 < nparts && x.kind != 1;
    F ci = -dot(n, d);
    if (solid) {
      straight = false;
      if (x.glow > 0) L = L + T * x.col * x.glow;
      if (x.kind == 2) { V f = x.col + (V(1) - x.col) * powf(1 - ci, 5); d = fuzz(d + n * (2 * ci), x.rough + .12f, r); if (dot(d, n) <= 0) d = d - n * (2 * dot(d, n)); T = T * f; }
      else { F f0 = .045f, f = f0 + (1 - f0) * powf(1 - ci, 5) * .85f;
        F P = b ? f : max(f, .3f); bool gl = r.f() < P; T = T * (gl ? f / P : (1 - f) / (1 - P));
        if (gl) { d = fuzz(d + n * (2 * ci), x.rough, r); if (dot(d, n) <= 0) d = d - n * (2 * dot(d, n)); }
        else { d = cosdir(n, r); T = T * x.col; } }
      o = a; med = m1;
    } else {
      F n1 = m1 < nparts ? mat(m1, p).ior : 1, n2 = m2 < nparts ? x.ior : 1, e = n1 / n2, s2 = e * e * (1 - ci * ci), f = 1;
      if (s2 < 1) { F ct = sqrtf(1 - s2), rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci); f = .5f * (rs * rs + rp * rp); }
      bool see = (m2 < nparts ? x.see : true) && (m1 < nparts ? mat(m1, p).see : true);
      F P = b || f >= 1 ? f : max(f, .3f); bool gl = r.f() < P; T = T * (gl ? f / P : (1 - f) / max(1 - P, 1e-4f));
      if (gl) { d = norm(d + n * (2 * ci)); o = a; med = m1; straight = false; }
      else { d = norm(d * e + n * (e * ci - sqrtf(1 - s2))); o = c; med = m2; straight = straight && see; }
    }
    if (b > 5) { F q = max(T.x, max(T.y, T.z)); if (r.f() > q) return L; T = T * (1 / max(q, 1e-4f)); }
  }
  return L;
}
int main(int c, char **v) {
  if (c < 7) return 1; scene = v[1]; int W = atoi(v[2]), H = atoi(v[3]), N = atoi(v[4]); par = atof(v[5]);
  sid = find(names.begin(), names.end(), scene) - names.begin(); if (sid == (int)names.size()) return 2;
  static const int np[] = {1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,2,1,4,2,1,1,3,1,2,3,2,3,3,2,3,3,2,2,3,4,3,3,3}; nparts = np[sid];
  F pitch = sid == 12 ? .20f : (sid == 13) ? 0 : .10f, dist = 9, fov = (sid == 12 ? .1235f : sid == 13 ? .108f : .114f);
  V cam = rx(V(0, 0, dist), -pitch); V fw = norm(cam * -1.f), rt = norm(cross(fw, V(0, 1, 0))), up = cross(rt, fw);
  vector<F> B(W * H * 4);
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
    R r{(unsigned)(y * 9781 + x * 6271 + 77) * 2654435761u | 1u}; for (int i = 0; i < 6; i++) r.f(); V s(0); F al = 0;
    for (int i = 0; i < N; i++) {
      F u = ((x + r.f()) / W * 2 - 1) * fov * W / H, w = -((y + r.f()) / H * 2 - 1) * fov; F cl0; bool h;
      V q = trace(cam, norm(fw + rt * u + up * w), r, cl0, h); F mx = max(q.x, max(q.y, q.z)); if (mx > 12) q = q * (12 / mx); s = s + q; al += 1 - cl0;
    }
    s = s * (1.f / N); al /= N; if (al > 0) s = s * (1 / al);
    auto tm = [](F q) { q *= .66f; q = q * (2.51f * q + .03f) / (q * (2.43f * q + .59f) + .14f); q = cl(q); return q <= .0031308f ? 12.92f * q : 1.055f * powf(q, 1 / 2.4f) - .055f; };
    F *o = &B[(y * W + x) * 4]; o[0] = tm(s.x); o[1] = tm(s.y); o[2] = tm(s.z); o[3] = al;
  }
  FILE *f = fopen(v[6], "wb"); fprintf(f, "P7\nWIDTH %d\nHEIGHT %d\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n", W, H);
  for (F q : B) fputc((int)(cl(q) * 255 + .5f), f); fclose(f);
}
