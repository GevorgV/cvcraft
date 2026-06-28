/* ============================================================
   Seeded deterministic RNG  (mulberry32 + helpers)
   Same seed  =>  same world.  Exposed as window.RNG
   ============================================================ */
(function () {
  "use strict";

  // Hash an arbitrary string into a 32-bit unsigned int seed.
  function hashSeed(str) {
    str = String(str);
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function RNG(seed) {
    const numericSeed = hashSeed(seed);
    const next = mulberry32(numericSeed);

    return {
      seedString: String(seed),
      // float in [0,1)
      next,
      // int in [min,max] inclusive
      int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },
      // float in [min,max)
      float(min, max) { return next() * (max - min) + min; },
      // probability check
      chance(p) { return next() < p; },
      // pick a random element
      pick(arr) { return arr[Math.floor(next() * arr.length)]; },
      // weighted pick: items = [{item, weight}]
      weighted(items) {
        const total = items.reduce((s, i) => s + i.weight, 0);
        let r = next() * total;
        for (const it of items) { r -= it.weight; if (r <= 0) return it.item; }
        return items[items.length - 1].item;
      },
      // Fisher-Yates shuffle (returns new array)
      shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      },
    };
  }

  // Generate a fun random seed phrase.
  RNG.randomSeed = function () {
    const a = ["neon", "quantum", "shadow", "iron", "delta", "cobalt", "zero", "azure", "vortex", "phantom", "nova", "cipher"];
    const b = ["grid", "fox", "byte", "spire", "harbor", "relay", "node", "vault", "pulse", "echo", "forge", "drift"];
    const n = Math.floor(Math.random() * 900 + 100);
    const r = Math.random;
    return a[Math.floor(r() * a.length)] + "-" + b[Math.floor(r() * b.length)] + "-" + n;
  };

  window.RNG = RNG;
})();
