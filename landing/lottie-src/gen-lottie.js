// Authors the three Flowingo feature Lottie files by hand (our own work). Run: node gen-lottie.js <outDir>
const fs = require("fs");
const path = require("path");
const out = process.argv[2];

const C = {
  violet: [0x6b / 255, 0x4e / 255, 1, 1],
  ink: [0x14 / 255, 0x12 / 255, 0x1f / 255, 1],
  sun: [1, 0xd2 / 255, 0x3f / 255, 1],
  mint: [0x3d / 255, 0xdc / 255, 0x97 / 255, 1],
  coral: [1, 0x6b / 255, 0x6b / 255, 1],
};
const r3 = (a) => a.map((n) => Math.round(n * 1000) / 1000);
for (const k in C) C[k] = r3(C[k]);

const OUT = { x: [0.23], y: [1] }; // ease-out cubic-bezier(0.23,1,0.32,1)
const IN = { x: [0.32], y: [1] };
const IO_O = { x: [0.77], y: [0] }; // ease-in-out
const IO_I = { x: [0.175], y: [1] };

const st = (v) => ({ a: 0, k: v });
// keyframes: [[t, value], ...]; easing: "out" | "io"
function anim(frames, easing = "out") {
  const [o, i] = easing === "io" ? [IO_O, IO_I] : [OUT, IN];
  return {
    a: 1,
    k: frames.map(([t, v], n) => {
      const s = Array.isArray(v) ? v : [v];
      if (n === frames.length - 1) return { t, s };
      const dims = s.length;
      const rep = (e) => ({ x: Array(dims).fill(e.x[0]), y: Array(dims).fill(e.y[0]) });
      return { t, s, o: rep(o), i: rep(i) };
    }),
  };
}
const tr = (p = [0, 0], extra = {}) => ({
  ty: "tr", p: st(p), a: st([0, 0]), s: st([100, 100]), r: st(0), o: st(100), sk: st(0), sa: st(0), ...extra,
});
const group = (nm, it, t = tr()) => ({ ty: "gr", nm, it: [...it, t] });
const stroke = (c, w, o = st(100)) => ({ ty: "st", c: st(c), o, w: st(w), lc: 2, lj: 2 });
const fill = (c, o = st(100)) => ({ ty: "fl", c: st(c), o, r: 1 });
const trim = (e, s = st(0)) => ({ ty: "tm", s, e, o: st(0), m: 1 });
const ellipse = (p, d) => ({ ty: "el", p: st(p), s: st([d, d]), d: 1 });
const rect = (p, size, r) => ({ ty: "rc", p: st(p), s: st(size), r: st(r), d: 1 });
// path from vertices; tangents optional: { [index]: { i:[x,y], o:[x,y] } }
function shape(v, closed = false, tan = {}) {
  return {
    ty: "sh",
    ks: st({
      v,
      i: v.map((_, n) => (tan[n] && tan[n].i) || [0, 0]),
      o: v.map((_, n) => (tan[n] && tan[n].o) || [0, 0]),
      c: closed,
    }),
  };
}
function layer(ind, nm, shapes, op, ks = {}) {
  return {
    ddd: 0, ind, ty: 4, nm, sr: 1, ao: 0, ip: 0, op, st: 0, bm: 0,
    ks: { o: st(100), r: st(0), p: st([60, 60, 0]), a: st([60, 60, 0]), s: st([100, 100, 100]), ...ks },
    shapes,
  };
}
const comp = (nm, op, layers) => ({ v: "5.7.4", fr: 60, ip: 0, op, w: 120, h: 120, nm, ddd: 0, assets: [], layers });

// search.json — magnifier ring sweeps in, handle follows, result dot pops in the lens (1.4s)
const search = comp("flowingo-search", 84, [
  layer(1, "result dot", [
    group("dot", [ellipse([52, 52], 16), fill(C.sun)],
      tr([52, 52], { a: st([52, 52]), s: anim([[46, [40, 40]], [60, [116, 116]], [72, [100, 100]]]), o: anim([[46, 0], [54, 100]]) })),
    group("spark", [ellipse([82, 26], 8), fill(C.mint)],
      tr([82, 26], { a: st([82, 26]), s: anim([[56, [40, 40]], [70, [120, 120]], [80, [100, 100]]]), o: anim([[56, 0], [62, 100]]) })),
  ], 84),
  layer(2, "magnifier", [
    group("handle", [shape([[69, 69], [90, 90]]), trim(anim([[22, 0], [42, 100]])), stroke(C.ink, 9)]),
    group("ring", [ellipse([52, 52], 40), trim(anim([[0, 0], [38, 100]], "io")), stroke(C.violet, 7)],
      tr([52, 52], { a: st([52, 52]), r: anim([[0, -120], [38, 0]], "io") })),
  ], 84, { p: anim([[0, [50, 64, 0]], [26, [68, 54, 0]], [50, [60, 60, 0]]], "io") }),
]);

// risk.json — shield draws with trim path, fills mint, check mark ticks (1.5s)
const shieldPts = [[60, 16], [92, 28], [92, 58], [60, 102], [28, 58], [28, 28]];
const shieldTan = { 2: { o: [0, 22] }, 3: { i: [20, -10], o: [-20, -10] }, 4: { i: [0, 22] } };
const risk = comp("flowingo-risk", 90, [
  layer(1, "check", [
    group("tick", [shape([[44, 60], [56, 72], [78, 46]]), trim(anim([[50, 0], [72, 100]])), stroke(C.ink, 8)]),
  ], 90),
  layer(2, "shield", [
    group("outline", [shape(shieldPts, true, shieldTan), trim(anim([[0, 0], [46, 100]], "io")), stroke(C.violet, 6)]),
    group("fill", [shape(shieldPts, true, shieldTan), fill(C.mint, anim([[38, 0], [56, 100]]))]),
  ], 90, { s: anim([[0, [100, 100, 100]], [68, [100, 100, 100]], [78, [105, 105, 100]], [90, [100, 100, 100]]]) }),
]);

// rupee.json — coin pops and flips, a cost range bar grows under it (1.6s)
const rupee = comp("flowingo-rupee", 96, [
  layer(1, "coin", [
    group("glyph", [
      shape([[49, 37], [71, 37]]),
      shape([[49, 46], [70, 46]]),
      shape([[49, 37], [55, 37], [55, 55], [49, 55], [67, 68]], false, { 1: { o: [12, 0] }, 2: { i: [12, 0] } }),
      stroke(C.ink, 4),
    ]),
    group("face", [ellipse([60, 52], 54), stroke(C.ink, 4), fill(C.sun)]),
  ], 96, {
    p: st([60, 52, 0]), a: st([60, 52, 0]),
    o: anim([[0, 0], [8, 100]]),
    s: anim([[0, [60, 60, 100]], [14, [108, 108, 100]], [22, [100, 100, 100]], [32, [6, 100, 100]], [42, [100, 100, 100]]], "io"),
  }),
  layer(2, "range", [
    group("tick", [rect([0, 0], [4, 16], 2), fill(C.violet)],
      tr([62, 100], { s: anim([[74, [100, 40]], [86, [100, 110]], [94, [100, 100]]]), o: anim([[74, 0], [80, 100]]) })),
    group("band", [rect([22, 0], [44, 10], 5), fill(C.mint)],
      tr([40, 100], { s: anim([[44, [0, 100]], [76, [100, 100]]], "io") })),
    group("track", [rect([60, 100], [76, 10], 5), fill(C.ink, st(14))]),
  ], 96, { o: anim([[36, 0], [46, 100]]) }),
]);

fs.mkdirSync(out, { recursive: true });
for (const [name, data] of Object.entries({ search, risk, rupee })) {
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(data));
}
