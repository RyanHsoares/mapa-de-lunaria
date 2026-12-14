// Montador de geometria: junta milhares de caixas e faces numa malha só, com cor por vértice
// e um "dono" por triângulo (para saber em que lugar a pessoa tocou).
(function (G) {
  'use strict';

  const corCache = new Map();
  function cor(c) {
    let r = corCache.get(c);
    if (!r) {
      const h = c.replace('#', '');
      r = [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
      corCache.set(c, r);
    }
    return r;
  }
  function hexDe(rgb) { return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join(''); }
  function shade(c, f) { return hexDe(cor(c).map(v => v * f)); }
  function mix(a, b, t) { const A = cor(a), B = cor(b); return hexDe(A.map((v, i) => v + (B[i] - v) * t)); }

  function Geo() {
    this.cap = 4096; this.n = 0; // vértices
    this.p = new Float32Array(this.cap * 3);
    this.nr = new Float32Array(this.cap * 3);
    this.c = new Float32Array(this.cap * 3);
    this.o = new Int32Array(this.cap / 3);
    this.dono = -1;
    this.caixaMin = null; // limites do dono atual (para o marcador)
  }
  Geo.prototype = {
    crescer() {
      this.cap *= 2;
      const p = new Float32Array(this.cap * 3); p.set(this.p); this.p = p;
      const nr = new Float32Array(this.cap * 3); nr.set(this.nr); this.nr = nr;
      const c = new Float32Array(this.cap * 3); c.set(this.c); this.c = c;
      const o = new Int32Array(this.cap / 3); o.set(this.o); this.o = o;
    },
    // triângulo; "dica" é uma direção para onde a face deve olhar (corrige a ordem dos vértices)
    tri(a, b, c, col, dica) {
      if (this.n + 3 > this.cap) this.crescer();
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-9) return;
      nx /= L; ny /= L; nz /= L;
      if (dica && nx * dica[0] + ny * dica[1] + nz * dica[2] < 0) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; }
      const rgb = typeof col === 'string' ? cor(col) : col;
      const P = this.p, N = this.nr, C = this.c;
      let i = this.n * 3;
      for (const v of [a, b, c]) {
        P[i] = v[0]; P[i + 1] = v[1]; P[i + 2] = v[2];
        N[i] = nx; N[i + 1] = ny; N[i + 2] = nz;
        C[i] = rgb[0]; C[i + 1] = rgb[1]; C[i + 2] = rgb[2];
        i += 3;
        if (this.lim) {
          const l = this.lim;
          if (v[0] < l[0]) l[0] = v[0]; if (v[1] < l[1]) l[1] = v[1]; if (v[2] < l[2]) l[2] = v[2];
          if (v[0] > l[3]) l[3] = v[0]; if (v[1] > l[4]) l[4] = v[1]; if (v[2] > l[5]) l[5] = v[2];
        }
      }
      this.o[this.n / 3] = this.dono;
      this.n += 3;
    },
    quad(a, b, c, d, col, dica) { this.tri(a, b, c, col, dica); this.tri(a, c, d, col, dica); },
    // caixa alinhada aos eixos; cores: {t: topo, x: faces ±x, z: faces ±z, b: fundo (opcional)}
    caixa(x0, y0, z0, x1, y1, z1, cores) {
      if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
      if (z1 < z0) { const t = z0; z0 = z1; z1 = t; }
      if (y1 <= y0 || x1 <= x0 || z1 <= z0) return;
      const t = cores.t, sx = cores.x || cores.t, sz = cores.z || sx;
      this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], t, [0, 1, 0]);
      if (!cores.semLados) {
        this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], sx, [1, 0, 0]);
        this.quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], sx, [-1, 0, 0]);
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], sz, [0, 0, 1]);
        this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], sz, [0, 0, -1]);
      }
      if (cores.b) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], cores.b, [0, -1, 0]);
    },
    // cilindro (ou cone) de n lados, com tampa em cima
    cilindro(cx, cz, y0, y1, r0, r1, n, col, colTampa, giro) {
      giro = giro || 0;
      const pts = [];
      for (let i = 0; i < n; i++) { const a = giro + i / n * Math.PI * 2; pts.push([Math.cos(a), Math.sin(a)]); }
      for (let i = 0; i < n; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const A0 = [cx + ax * r0, y0, cz + az * r0], B0 = [cx + bx * r0, y0, cz + bz * r0];
        const A1 = [cx + ax * r1, y1, cz + az * r1], B1 = [cx + bx * r1, y1, cz + bz * r1];
        const c = typeof col === 'function' ? col(i) : col;
        if (r1 > 1e-6) this.quad(A0, B0, B1, A1, c, [mx, 0.2, mz]);
        else this.tri(A0, B0, [cx, y1, cz], c, [mx, 0.3, mz]);
      }
      if (r1 > 1e-6 && colTampa) {
        for (let i = 0; i < n; i++) {
          const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
          this.tri([cx, y1, cz], [cx + ax * r1, y1, cz + az * r1], [cx + bx * r1, y1, cz + bz * r1], colTampa, [0, 1, 0]);
        }
      }
    },
    // barra fina entre dois pontos (fios, vigas, trilhos)
    barra(a, b, esp, col) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-6) return;
      d[0] /= L; d[1] /= L; d[2] /= L;
      let up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let p = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]];
      let Lp = Math.hypot(p[0], p[1], p[2]); p = p.map(v => v / Lp * esp / 2);
      let q = [d[1] * p[2] - d[2] * p[1], d[2] * p[0] - d[0] * p[2], d[0] * p[1] - d[1] * p[0]];
      const ad = (v, s, w, t) => [v[0] + s[0] * t + w[0] * t, v[1] + s[1] * t + w[1] * t, v[2] + s[2] * t + w[2] * t];
      const cantos = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      for (let i = 0; i < 4; i++) {
        const [s1, t1] = cantos[i], [s2, t2] = cantos[(i + 1) % 4];
        const o1 = [p[0] * s1 + q[0] * t1, p[1] * s1 + q[1] * t1, p[2] * s1 + q[2] * t1];
        const o2 = [p[0] * s2 + q[0] * t2, p[1] * s2 + q[1] * t2, p[2] * s2 + q[2] * t2];
        const A0 = [a[0] + o1[0], a[1] + o1[1], a[2] + o1[2]], B0 = [a[0] + o2[0], a[1] + o2[1], a[2] + o2[2]];
        const A1 = [b[0] + o1[0], b[1] + o1[1], b[2] + o1[2]], B1 = [b[0] + o2[0], b[1] + o2[1], b[2] + o2[2]];
        this.quad(A0, B0, B1, A1, col, [o1[0] + o2[0], o1[1] + o2[1], o1[2] + o2[2]]);
      }
    },
    vazio() { return this.n === 0; },
    construir(THREE) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(this.nr.slice(0, this.n * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.n * 3), 3));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      return { geo: g, donos: this.o.slice(0, this.n / 3) };
    }
  };

  G.Geo = { Geo, cor, shade, mix };
  if (typeof module !== 'undefined') module.exports = G.Geo;
})(typeof window !== 'undefined' ? window : globalThis);
