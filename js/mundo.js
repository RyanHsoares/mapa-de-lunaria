// Geração do mapa de Lunaria: terreno, ruas, prédios, árvores e rotas.
// Só dados; o desenho em 3D fica em modelos.js e cena3d.js.
(function (G) {
  'use strict';

  const W = 1120, H = 900, HZ = 150, HS = 3;
  const OFF = 40, DIM = 220;

  // ---------- utilidades ----------
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const smooth = t => t * t * (3 - 2 * t);
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) {
    return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.15;
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const sq = v => v * v;

  // Projeção isométrica: (u, v) em tiles -> pixel da arte (chão, altura 0)
  function proj(u, v) { return { x: W / 2 + (u - v) * 8, y: (u + v) * 4 }; }
  function unproj(px, py) { const l = (px - W / 2) / 8, d = py / 4; return { u: (d + l) / 2, v: (d - l) / 2 }; }
  const S2T = (x, y) => { const t = unproj(x, y); return [t.u, t.v]; };
  const idx = (x, y) => (x + OFF) * DIM + (y + OFF);

  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const L = dx * dx + dy * dy;
    let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function distPoly(px, py, pts) {
    let m = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distSeg(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
      if (d < m) m = d;
    }
    return m;
  }

  // ---------- litoral ----------
  function coastY(x) {
    const base = 300 + 38 * Math.exp(-sq((x - 0.52 * W) / (0.17 * W)));
    const h1 = 115 * Math.exp(-sq((x - 0.13 * W) / (0.07 * W)));
    const h2 = 130 * Math.exp(-sq((x - 0.87 * W) / (0.09 * W)));
    return base - h1 - h2 + 6 * (vnoise(x * 0.03, 0.5, 3) - 0.5);
  }
  function beachMask(x) {
    return sstep(0.19 * W, 0.25 * W, x) * (1 - sstep(0.55 * W, 0.59 * W, x));
  }

  function rawHeight(cx, cy) {
    const d1 = Math.hypot(cx - 140, (cy - 212) * 2);
    let h = 10.5 * Math.exp(-sq(d1 / 88)); // promontório do farol: penhasco alto
    const d2 = Math.hypot(cx - 968, (cy - 244) * 2);
    h = Math.max(h, 5.5 * clamp(1.5 * Math.exp(-sq(d2 / 115)), 0, 1)); // ponta do sanatório
    // fora da mata é tudo colina: morros que sobem e descem
    const ondas = fbm(cx * 0.012, cy * 0.02, 21);
    const hb = sstep(585, 700, cy) * (2 + 10 * Math.pow(ondas, 1.4) + 1.6 * Math.sin(cx * 0.035 + cy * 0.01));
    h = Math.max(h, hb);
    const dr = Math.hypot(cx - 104, (cy - 528) * 2);
    h = Math.max(h, 7.5 * Math.exp(-sq(dr / 80))); // morro da rádio, no fundo da mata a oeste
    // morros baixos na mata da esquerda e da direita
    h = Math.max(h, 2.5 * sstep(0, 1, (Math.abs(cx - W / 2) - 470) / 80) * sstep(320, 420, cy) * fbm(cx * 0.02, cy * 0.02, 9) * 2);
    return h;
  }

  function forestness(cx, cy) {
    const e = Math.sqrt(sq((cx - 590) / 430) + sq((cy - 455) / 215));
    let f = sstep(0.82, 1.12, e + (fbm(cx * 0.02, cy * 0.02, 5) - 0.5) * 0.4);
    f = Math.max(f, sstep(630, 690, cy));
    f *= sstep(28, 75, cy - coastY(cx));
    return f;
  }

  // ---------- geração ----------
  function gerar(opts) {
    const mareNivel = opts.mare; // 0 baixa, 1 alta
    const R = rng(1926);
    const tiles = new Array(DIM * DIM).fill(null);
    const lista = [];
    const ocup = new Uint8Array(DIM * DIM); // 0 livre, 1 rua, 2 prédio, 3 zona, 4 margem, 5 água

    for (let x = -30; x < DIM - OFF; x++) {
      for (let y = -30; y < DIM - OFF; y++) {
        const p = proj(x + 0.5, y + 0.5);
        if (p.x < -12 || p.x > W + 12 || p.y < HZ - 10 || p.y > H + 48) continue;
        const t = { x, y, s: x + y, cx: p.x, cy: p.y, tipo: 'grama', h: 0, hr: 0, zona: null, arv: null, var: hash(x, y, 77) };
        tiles[idx(x, y)] = t;
        lista.push(t);
      }
    }
    const T = (x, y) => (x + OFF >= 0 && y + OFF >= 0 && x + OFF < DIM && y + OFF < DIM) ? tiles[idx(x, y)] : null;

    // terreno base
    for (const t of lista) {
      const c = coastY(t.cx);
      const bm = beachMask(t.cx);
      const wl = c - (1 - mareNivel) * 15 * bm;
      t.coast = c;
      t.hr = rawHeight(t.cx, t.cy);
      if (t.cy < wl) {
        t.tipo = 'agua'; t.agua = true; t.prof = c - t.cy; t.zona = 'mar';
        ocup[idx(t.x, t.y)] = 5;
      } else if (bm > 0.5 && t.cy < c + 17) {
        t.tipo = t.cy < c + 3 ? 'areiaM' : 'areia'; t.zona = 'praia'; t.praia = true;
        ocup[idx(t.x, t.y)] = 3;
      } else if (bm <= 0.5 && t.cy < c + 8 && !(t.cx > 640 && t.cx < 870)) {
        t.tipo = 'rocha';
      }
    }
    // pedras na praia em alguns pontos
    const pedras = [[300, 318, 3], [352, 318, 2], [520, 345, 3], [610, 344, 2.4]];
    for (const t of lista) {
      if (!t.praia && !(t.agua && t.prof < 10 && beachMask(t.cx) > 0.5)) continue;
      for (const [px, py, r] of pedras) {
        const dd = Math.hypot((t.cx - px) / 8, (t.cy - py) / 4);
        if (dd < r * 0.5 + hash(t.x, t.y, 4) * 0.8) { t.tipo = 'rocha'; t.agua = false; t.praia = true; t.zona = 'praia'; t.pedraPraia = true; }
      }
    }

    // ---------- ruas ----------
    const ruas = [];
    const R1 = (id, w, tipo, pts, zona) => { ruas.push({ id, w, tipo, pts, zona }); };
    // o fim da estrada da costa sobe até o portão do sanatório em zigue-zague, sem rampa forte
    const COSTA_FIM = [[63.13, 23.13], [61.6, 16.0], [54.6, 15.6], [54.6, 11.4], [57.0, 11.4], [57.2, 9.2]];
    R1('costa', 1.05, 'estrada', [S2T(205, 300), [16.6, 63.5], [18.2, 67.6], [24, 68], [30, 67.6], S2T(360, 374), S2T(470, 386), S2T(600, 390), S2T(700, 378), S2T(800, 372), S2T(880, 345)].concat(COSTA_FIM), 'rua');
    // trilha do farol: desce a encosta em zigue-zague, como uma trilha de verdade
    const TRILHA_FAROL = [S2T(205, 300), [12.6, 58.4], [11.6, 55.0], [8.6, 55.0], [8.6, 60.2], [3.8, 60.2], [3.8, 55.6], [0.2, 55.6], [0.2, 53.0]];
    R1('trilhaFarol', 0.75, 'trilha', TRILHA_FAROL, 'farol');
    R1('entradaMansao', 0.6, 'trilha', [[23, 67.6], [23, 63.6]], 'mansao'); // do portão do jardim até a porta, de frente para a estrada
    // grade da cidade (eixos u e v)
    for (const u of [49, 56, 65, 72]) R1('g_u' + u, 1.0, 'rua', [[u, 47], [u, 70]], 'rua');
    for (const v of [47, 54, 63, 70]) R1('g_v' + v, 1.0, 'rua', [[49, v], [72, v]], 'rua');
    R1('avPorto', 1.0, 'rua', [[65, 47], [65, 37], S2T(800, 372)], 'rua');
    R1('avPraia', 1.0, 'rua', [[49, 54], S2T(470, 386)], 'rua');
    // rua da estação: desce até a estação e dobra para chegar ao lado do prédio e à plataforma
    R1('ruaEstacao', 1.0, 'rua', [[56, 70], [56, 105.5], [52.7, 105.5]], 'rua');
    // rua de saída: sai do canto da cidade e sobe até a estrada das colinas, que leva para fora de Lunaria
    const SAIDA = [[72, 70], [77.5, 77.5], [84.8, 85.3], [92.9, 92.1], [99.5, 97.8], [102.5, 104.5]];
    R1('saida', 1.0, 'estrada', SAIDA, 'estrada');
    R1('ruaBaixa', 1.0, 'rua', [[72, 63], [86, 63]], 'rua');
    // estrada das colinas: corre bem atrás da cidade, pelos morros, de uma ponta à outra do mapa
    // passa só pelo meio da mata, longe do adro
    const COLINAS = [[60.6, 133.1], [69, 129], [71.6, 120.4], [80, 117.5], [83.1, 110.6], [87.8, 107.8], [94.4, 106.4], [99.5, 106], [102.5, 104.5], [107.5, 103], [113, 100.5], [117.5, 95.5], [120.5, 89], [123.5, 82.5], [127.5, 75], [130.5, 67], [134, 60], [140, 54]];
    const JUNCAO = 102.5;
    R1('colinas', 1.0, 'estrada', COLINAS, 'estradaColinas');
    // trilha da rádio: sai do fim da plataforma, corre pela encosta e sobe em zigue-zague até a clareira
    const TRILHA_RADIO = [[45.4, 105.6], [45.6, 102.3], [35.0, 101.9], [35.0, 99.5], [41.4, 99.5], [41.4, 97.6], [40.4, 97.3]];
    R1('trilhaRadio', 0.75, 'trilha', TRILHA_RADIO, 'radio');
    const TRILHA_ADRO = [[99.6, 96.4], [102.6, 94.2], [102.6, 92.0], [99.6, 90.6], [99.6, 89.6]];
    R1('trilhaAdro', 0.75, 'trilha', TRILHA_ADRO, 'adro');
    const TRILHA_IGREJA = [[92.7, 90.4], [94.5, 90.2], [94.5, 89.5]];
    R1('trilhaIgreja', 0.75, 'trilha', TRILHA_IGREJA, 'igreja');
    R1('trilho', 1.0, 'trilho', [[-30, 108], [190, 108]], 'ferrovia');

    for (const r of ruas) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [u, v] of r.pts) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
      for (let x = Math.floor(x0 - r.w - 1); x <= Math.ceil(x1 + r.w + 1); x++) {
        for (let y = Math.floor(y0 - r.w - 1); y <= Math.ceil(y1 + r.w + 1); y++) {
          const t = T(x, y); if (!t) continue;
          const d = distPoly(x + 0.5, y + 0.5, r.pts);
          if (d < r.w) {
            if (t.agua) continue;
            if (r.tipo === 'trilho') { if (t.rua) t.passagem = true; t.trilho = true; t.tipo = 'trilho'; }
            else if (t.tipo !== 'trilho' || r.tipo === 'rua' || r.tipo === 'estrada') {
              if (t.tipo === 'trilho') t.passagem = true;
              else t.tipo = r.tipo;
            }
            t.rua = r.id; t.zona = r.zona; t.praia = false;
            ocup[idx(x, y)] = 1;
          }
        }
      }
    }
    // ---------- estradas e trilhos acompanham o terreno ----------
    // cada traçado ganha um perfil de altura: o relevo suavizado ao longo dele, com rampa máxima.
    // o leito fica nesse perfil e os acostamentos se misturam devagar com o terreno (sem cânion).
    function perfil(pts, janela, rampa) {
      const ds = 0.5, us = [], vs = [], hs = [], cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const L = cum[cum.length - 1], n = Math.max(2, Math.ceil(L / ds) + 1);
      let seg = 1;
      for (let k = 0; k < n; k++) {
        const s = Math.min(L, k * ds);
        while (seg < pts.length - 1 && cum[seg] < s) seg++;
        const a = pts[seg - 1], b = pts[seg], f = (s - cum[seg - 1]) / ((cum[seg] - cum[seg - 1]) || 1);
        const u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f;
        const p = proj(u, v);
        us.push(u); vs.push(v); hs.push(Math.max(1, rawHeight(p.x, p.y)));
      }
      // média móvel duas vezes (fica parecida com uma gaussiana)
      let h = hs;
      const r = Math.max(1, Math.round(janela / ds));
      for (let pass = 0; pass < 2; pass++) {
        const o = new Array(n);
        for (let k = 0; k < n; k++) {
          let sm = 0, c = 0;
          for (let j = Math.max(0, k - r); j <= Math.min(n - 1, k + r); j++) { sm += h[j]; c++; }
          o[k] = sm / c;
        }
        h = o;
      }
      const lim = () => {
        for (let k = 1; k < n; k++) h[k] = clamp(h[k], h[k - 1] - rampa * ds, h[k - 1] + rampa * ds);
        for (let k = n - 2; k >= 0; k--) h[k] = clamp(h[k], h[k + 1] - rampa * ds, h[k + 1] + rampa * ds);
        for (let k = 0; k < n; k++) h[k] = Math.max(1, h[k]);
      };
      lim();
      return { pts, cum, L, ds, n, h, lim };
    }
    const alturaNo = (pf, s) => { const k = clamp(s / pf.ds, 0, pf.n - 1), i = Math.floor(k), j = Math.min(pf.n - 1, i + 1); return pf.h[i] + (pf.h[j] - pf.h[i]) * (k - i); };
    function maisPerto(pts, cum, pu, pv) {
      let best = 1e9, at = 0;
      for (let i = 1; i < pts.length; i++) {
        const [au, av] = pts[i - 1], [bu, bv] = pts[i];
        const du = bu - au, dv = bv - av, L2 = du * du + dv * dv || 1;
        const k = clamp(((pu - au) * du + (pv - av) * dv) / L2, 0, 1);
        const d = Math.hypot(pu - au - du * k, pv - av - dv * k);
        if (d < best) { best = d; at = cum[i - 1] + k * Math.sqrt(L2); }
      }
      return { d: best, s: at };
    }
    // ajusta um perfil para ter a altura "alvo" no ponto s0, com transição suave
    function prender(pf, s0, alvo, raio) {
      for (let k = 0; k < pf.n; k++) {
        const f = sstep(raio * 0.25, raio, Math.abs(k * pf.ds - s0));
        pf.h[k] = alvo + (pf.h[k] - alvo) * f;
      }
    }
    const TRILHO = [[-30, 108], [190, 108]];
    const pfTrilho = perfil(TRILHO, 7, 0.2);
    const pfColinas = perfil(COLINAS, 2.5, 0.5);
    // a estrada das colinas cruza a ferrovia em passagem de nível: no cruzamento as duas têm a mesma altura
    const cruzamentos = [];
    for (let i = 1; i < COLINAS.length; i++) {
      const [au, av] = COLINAS[i - 1], [bu, bv] = COLINAS[i];
      if ((av - 108) * (bv - 108) > 0 || av === bv) continue;
      const f = (108 - av) / (bv - av), u = au + (bu - au) * f;
      const s = pfColinas.cum[i - 1] + f * (pfColinas.cum[i] - pfColinas.cum[i - 1]);
      const hT = alturaNo(pfTrilho, u + 30);
      prender(pfColinas, s, hT, 9);
      cruzamentos.push({ u, v: 108, ang: Math.atan2(bv - av, bu - au) });
    }
    const jSaida = COLINAS.findIndex(p => p[0] === JUNCAO);
    const pfSaida = perfil(SAIDA, 3, 0.35);
    prender(pfSaida, pfSaida.L, alturaNo(pfColinas, pfColinas.cum[jSaida]), 6);
    pfSaida.lim();
    const pfEstacao = perfil([[56, 70], [56, 104]], 3, 0.3);
    // trilhas e o fim da estrada da costa: rampa constante de uma ponta à outra (nada de trecho íngreme)
    const linear = (pts, h0, h1) => { const pf = perfil(pts, 1, 99); for (let k = 0; k < pf.n; k++) pf.h[k] = h0 + (h1 - h0) * k / (pf.n - 1); return pf; };
    const pontas = (pts, j) => { const pf = perfil(pts, j, 99); return [pf.h[0], pf.h[pf.n - 1]]; };
    const naEstrada = (pf, u, v) => alturaNo(pf, maisPerto(pf.pts, pf.cum, u, v).s);
    const pfFarolTr = linear(TRILHA_FAROL, pontas(TRILHA_FAROL, 1)[0], 10);
    const pfRadioTr = linear(TRILHA_RADIO, 2, 7);
    const pfAdroTr = linear(TRILHA_ADRO, naEstrada(pfSaida, 99.6, 96.4), 4);
    const pfIgrejaTr = linear(TRILHA_IGREJA, naEstrada(pfSaida, 92.7, 90.4), 5);
    const pfCostaFim = linear(COSTA_FIM, pontas(COSTA_FIM, 2)[0], 6);
    const tracados = [
      { pf: pfTrilho, w: 1.0, ombro: 3.5 },
      { pf: pfEstacao, w: 1.0, ombro: 2.5 },
      { pf: pfSaida, w: 1.0, ombro: 2.5 },
      { pf: pfColinas, w: 1.0, ombro: 3.0 },
      { pf: pfCostaFim, w: 1.05, ombro: 1.5, cede: true },
      { pf: pfFarolTr, w: 0.75, ombro: 1.2, cede: true },
      { pf: pfRadioTr, w: 0.75, ombro: 1.2, cede: true },
      { pf: pfAdroTr, w: 0.75, ombro: 1.2, cede: true },
      { pf: pfIgrejaTr, w: 0.75, ombro: 1.0, cede: true }
    ];
    for (const tr of tracados) {
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const [u, v] of tr.pf.pts) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const m = tr.w + tr.ombro + 12;
      for (let x = Math.floor(u0 - m); x <= Math.ceil(u1 + m); x++) for (let y = Math.floor(v0 - m); y <= Math.ceil(v1 + m); y++) {
        const t = T(x, y); if (!t || t.agua) continue;
        if (tr.cede && t.leito) continue; // trilhas não mexem no leito das estradas
        const q = maisPerto(tr.pf.pts, tr.pf.cum, x + 0.5, y + 0.5);
        const hp = alturaNo(tr.pf, q.s);
        if (tr.cede && q.d >= tr.w + 0.35 + tr.ombro) continue; // trilha só mexe no próprio leito e na beirada
        if (q.d < tr.w + 0.35) { t.hr = hp; t.leito = true; }
        else if (!t.leito) {
          if (q.d < tr.w + 0.35 + tr.ombro) t.hr = hp + (t.hr - hp) * sstep(tr.w + 0.35, tr.w + 0.35 + tr.ombro, q.d);
          // encosta suave dos dois lados: nunca mais que um degrau por tile (sem paredes de cânion)
          const folga = 0.7 * (q.d - tr.w - 0.35);
          t.hr = clamp(t.hr, hp - folga, hp + folga);
        }
      }
    }

    // ---------- túneis: a ferrovia some dentro de um morro em cada ponta ----------
    // a linha continua (o perfil de altura vale para ela toda), mas só aparece entre as duas bocas
    const TUNEL = { oeste: 41, leste: 121 };
    for (const t of lista) {
      if (t.agua) continue;
      const u = t.x + 0.5, dv = Math.abs(t.y + 0.5 - 108);
      if (!(u < TUNEL.oeste || u > TUNEL.leste) || dv > 6.5) continue;
      if (t.trilho) {
        t.trilho = false; t.passagem = false; t.rua = null; t.leito = false;
        t.tipo = 'mata'; t.zona = 'floresta'; ocup[idx(t.x, t.y)] = 0;
      }
      const hp = alturaNo(pfTrilho, u + 30);
      // morro por cima do túnel: alto junto da boca e descendo devagar para os lados
      const alto = hp + 4.6 * (1 - sstep(3, 6.5, dv));
      t.hr = Math.max(t.hr, alto);
      t.tunel = true;
    }

    // ---------- zonas especiais ----------
    function zonaRect(x0, y0, w, d, tipo, zona, borda) {
      for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + d; y++) {
        const t = T(x, y); if (!t || t.agua) continue;
        if (t.rua && tipo !== 'praca') continue;
        const isB = borda && (x === x0 || y === y0 || x === x0 + w - 1 || y === y0 + d - 1);
        t.tipo = isB ? borda : tipo; t.zona = zona; t.praia = false;
        if (isB) t.muro = true;
        ocup[idx(x, y)] = 3;
      }
    }
    // praça
    zonaRect(57, 55, 7, 7, 'praca', 'praca');
    // adro (cemitério): encostado na igreja, sem nada entre os dois, logo abaixo da estrada das colinas
    const ADRO = { x0: 97, y0: 83, w: 8, d: 7 };
    zonaRect(ADRO.x0, ADRO.y0, ADRO.w, ADRO.d, 'adro', 'adro');
    // caminho do portão (lado da estrada da saída) para dentro
    for (let y = ADRO.y0 + 1; y < ADRO.y0 + ADRO.d; y++) for (const x of [ADRO.x0 + 2, ADRO.x0 + 3]) { const t = T(x, y); if (t && t.tipo === 'adro') t.tipo = 'adroCaminho'; }
    // jardim da mansão com sebe
    zonaRect(19, 56, 10, 10, 'jardim', 'mansao', 'sebe');
    // muralha do sanatório
    zonaRect(51, 1, 10, 8, 'patio', 'sanatorio', 'muroAlto');
    for (const x of [56, 57]) { const t = T(x, 8); if (t) { t.tipo = 'patio'; t.muro = false; t.portaoSan = true; } }
    // pátio do farol
    zonaRect(-2, 50, 4, 4, 'patioFarol', 'farol');
    // plataforma da estação
    zonaRect(45, 106, 10, 1, 'plataforma', 'estacao');
    // clareira da rádio: no alto de um morro no fundo da mata, antes dos trilhos
    zonaRect(35, 92, 6, 6, 'terra', 'radio');

    // píer: coluna u = 35, do raso para o mar (v decrescente)
    for (let v = 49; v >= 35; v--) {
      const t = T(35, v); if (!t) continue;
      if (t.agua || t.praia || t.tipo === 'rocha') { t.tipo = 'pier'; t.agua = false; t.pier = true; t.zona = 'pier'; ocup[idx(35, v)] = 3; }
    }
    // cais do porto (faixa do litoral entre x 645 e 870)
    for (const t of lista) {
      if (t.cx > 648 && t.cx < 872 && t.cy > t.coast - 5 && t.cy < t.coast + 14 && !t.rua) {
        t.tipo = 'cais'; t.agua = false; t.zona = 'porto'; t.cais = true; ocup[idx(t.x, t.y)] = 3;
      }
    }
    // doca 1 (pronta) e doca 2 (em obras)
    for (let u = 51; u >= 42; u--) for (const v of [31, 32]) { const t = T(u, v); if (t && (t.agua || t.cais)) { t.tipo = 'cais'; t.agua = false; t.zona = 'porto'; t.cais = true; ocup[idx(u, v)] = 3; } }
    for (let u = 56; u >= 51; u--) for (const v of [22, 23]) { const t = T(u, v); if (t && (t.agua || t.cais)) { t.tipo = 'caisNovo'; t.agua = false; t.zona = 'porto'; t.cais = true; ocup[idx(u, v)] = 3; } }
    // terreno de obra atrás do cais
    zonaRect(57, 21, 5, 5, 'terra', 'porto');

    // ---------- prédios fixos ----------
    const predios = [];
    function P(tipo, tx, ty, w, d, place, extra) {
      const b = Object.assign({ tipo, tx, ty, w, d, place, seed: (tx * 131 + ty * 17) | 0 }, extra || {});
      predios.push(b);
      for (let x = tx; x < tx + w; x++) for (let y = ty; y < ty + d; y++) {
        const t = T(x, y); if (!t) continue;
        if (!t.rua) { ocup[idx(x, y)] = 2; t.predio = true; }
      }
      return b;
    }
    P('farol', -1, 51, 2, 2, 'farol');
    P('casaFarol', 1, 53, 2, 2, 'casaFarol');
    P('mansao', 21, 58, 5, 5, 'mansao');
    P('portao', 22, 65, 2, 1, 'mansao', { sul: true });
    P('sanatorio', 53, 2, 6, 5, 'sanatorio');
    P('guarita', 59, 7, 1, 1, 'sanatorio');
    P('prefeitura', 57, 48, 7, 5, 'prefeitura');
    P('hotel', 50, 55, 5, 4, 'hotel');
    P('bar', 51, 59, 4, 3, 'bar');
    P('jornal', 50, 50, 3, 3, 'jornal');
    P('casa', 53, 50, 2, 2, 'casas');
    P('cinema', 66, 49, 4, 4, 'cinema');
    P('loja', 51, 64, 4, 2, 'comercio', { cor: 0 });
    P('loja', 51, 66, 4, 2, 'comercio', { cor: 1 });
    P('loja', 51, 68, 3, 1, 'comercio', { cor: 2 });
    P('coreto', 59, 57, 3, 3, 'praca');
    P('igreja', 93, 83, 4, 7, 'igreja');
    P('cabana', 101, 81, 2, 2, 'cabana');
    P('posto', 89, 82, 3, 3, 'posto');
    P('estacao', 46, 103, 6, 3, 'estacao');
    P('radio', 36, 93, 3, 3, 'radio');
    P('armazem', 50, 34, 4, 3, 'porto');
    P('armazem', 56, 27, 4, 3, 'porto', { cor: 1 });
    P('obra', 58, 22, 3, 3, 'porto');
    P('guindaste', 55, 24, 1, 1, 'porto');
    P('guindaste', 49, 30, 1, 1, 'porto', { lado: 1 });
    P('caixas', 46, 33, 2, 1, 'porto');
    P('madeira', 53, 24, 2, 1, 'porto');
    P('navio', 43, 28, 7, 2, 'porto', { naAgua: true });
    P('placa', 58, 61, 1, 1, 'praca');
    P('portao', ADRO.x0 + 2, ADRO.y0 + ADRO.d - 1, 2, 1, 'adro', { sul: true });
    // muro do adro em pedaços finos, um por tile da borda; do lado da igreja não tem muro (a parede dela fecha o adro)
    for (let x = ADRO.x0; x < ADRO.x0 + ADRO.w; x++) for (let y = ADRO.y0; y < ADRO.y0 + ADRO.d; y++) {
      if (y === ADRO.y0 + ADRO.d - 1 && (x === ADRO.x0 + 2 || x === ADRO.x0 + 3)) continue; // portão
      const n = y === ADRO.y0, so = y === ADRO.y0 + ADRO.d - 1, w = false, e = x === ADRO.x0 + ADRO.w - 1;
      if (n || so || w || e) P('muro', x, y, 1, 1, 'adro', { lados: { n, s: so, w, e } });
    }
    P('banco', 58, 56, 1, 1, 'praca'); P('banco', 62, 60, 1, 1, 'praca');
    P('barco', 33, 40, 1, 1, 'pier', { naAgua: true });
    P('barco', 36, 39, 1, 1, 'pier', { naAgua: true, cor: 1 });
    P('barco', 33, 43, 1, 1, 'pier', { naAgua: true, cor: 2 });
    // estacas da doca em obras
    for (let u = 50; u >= 45; u--) P('estacas', u, 22, 1, 2, 'porto', { naAgua: true });

    // ---------- alturas: aplainar onde há prédios ----------
    const planos = [];
    const plano = (x0, y0, w, d, m, h) => planos.push({ x0, y0, x1: x0 + w, y1: y0 + d, m, h });
    for (const b of predios) if (!b.naAgua && b.tipo !== 'muro') plano(b.tx, b.ty, b.w, b.d, b.tipo === 'farol' || b.tipo === 'radio' ? 2 : 3, null);
    plano(57, 55, 7, 7, 3, null);
    plano(ADRO.x0, ADRO.y0, ADRO.w, ADRO.d, 2, null);
    plano(19, 56, 10, 10, 3, null);
    plano(51, 1, 10, 8, 3, null);
    plano(45, 106, 10, 1, 2, null);
    plano(35, 92, 6, 6, 3, null);
    plano(-2, 50, 4, 4, 2, null);
    for (const z of planos) {
      const t0 = T(Math.floor((z.x0 + z.x1) / 2), Math.floor((z.y0 + z.y1) / 2));
      z.h = t0 ? t0.hr : 1;
    }
    for (const t of lista) {
      if (t.agua) continue;
      for (const z of planos) {
        const dx = Math.max(z.x0 - (t.x + 0.5), 0, (t.x + 0.5) - z.x1);
        const dy = Math.max(z.y0 - (t.y + 0.5), 0, (t.y + 0.5) - z.y1);
        const d = Math.hypot(dx, dy);
        if (d < z.m) t.hr = z.h + (t.hr - z.h) * sstep(0, z.m, d);
      }
    }
    for (const t of lista) {
      if (t.agua) { t.h = 0; continue; }
      if (t.pier || t.cais) { t.h = 1; continue; } // o píer fica no mesmo nível do começo ao fim, também por cima da areia
      if (t.praia && !t.pedraPraia) { t.h = 0; continue; }
      if (t.pedraPraia) { t.h = 1; continue; }
      t.h = Math.max(1, Math.round(t.hr));
      if (t.tipo === 'rocha' && t.h < 1) t.h = 1;
    }
    // muros sobem
    for (const t of lista) {
      if (t.tipo === 'muro' || t.tipo === 'sebe') t.h += 1;
      if (t.tipo === 'muroAlto') t.h += 3;
      if (t.tipo === 'plataforma') t.h += 1;
    }
    // altura de base de cada prédio
    for (const b of predios) {
      const t = T(b.tx + Math.floor(b.w / 2), b.ty + Math.floor(b.d / 2));
      b.h = b.naAgua ? 0 : (t ? (t.tipo === 'plataforma' ? t.h - 1 : t.h) : 1);
      const p = proj(b.tx + b.w / 2, b.ty + b.d / 2);
      b.cx = p.x; b.cy = p.y;
      b.mar = !b.naAgua && (p.y - coastY(p.x) < 85);
    }

    // ---------- casas geradas ----------
    const tentativas = [];
    for (const t of lista) {
      if (t.tipo !== 'grama' || ocup[idx(t.x, t.y)] !== 0) continue;
      const inCity = t.x >= 38 && t.x <= 86 && t.y >= 36 && t.y <= 88;
      const nearCoastRoad = t.rua === undefined && t.cx > 330 && t.cx < 800 && t.cy > 340 && t.cy < 420;
      if (inCity || nearCoastRoad) tentativas.push(t);
    }
    for (let i = tentativas.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [tentativas[i], tentativas[j]] = [tentativas[j], tentativas[i]]; }
    const tamanhos = [[3, 3], [3, 2], [2, 3], [2, 2], [2, 2]];
    let nCasas = 0;
    for (const t0 of tentativas) {
      if (nCasas >= 85) break;
      for (const [w, d] of tamanhos) {
        let ok = true, perto = false;
        const hh = t0.h;
        for (let x = t0.x - 1; x <= t0.x + w && ok; x++) for (let y = t0.y - 1; y <= t0.y + d && ok; y++) {
          const t = T(x, y);
          const dentro = x >= t0.x && x < t0.x + w && y >= t0.y && y < t0.y + d;
          if (!t) { ok = false; break; }
          const o = ocup[idx(x, y)];
          if (dentro) {
            if (o !== 0 || t.tipo !== 'grama' || t.h !== hh) ok = false;
          } else {
            if (o === 2 || o === 4 || o === 5) ok = false;
            if (o === 1) perto = true;
          }
        }
        if (ok && perto) {
          const b = P('casa', t0.x, t0.y, w, d, 'casas', { gerada: true });
          b.h = hh;
          const p = proj(b.tx + w / 2, b.ty + d / 2); b.cx = p.x; b.cy = p.y;
          b.mar = p.y - coastY(p.x) < 85;
          for (let x = t0.x - 1; x <= t0.x + w; x++) for (let y = t0.y - 1; y <= t0.y + d; y++) {
            const k = idx(x, y); if (ocup[k] === 0) ocup[k] = 4;
          }
          nCasas++;
          break;
        }
      }
    }
    // margem em volta dos prédios fixos (sem árvores coladas)
    for (const b of predios) {
      for (let x = b.tx - 1; x <= b.tx + b.w; x++) for (let y = b.ty - 1; y <= b.ty + b.d; y++) {
        const k = idx(x, y); if (k >= 0 && k < ocup.length && ocup[k] === 0) ocup[k] = 4;
      }
    }

    // ---------- mata e árvores ----------
    function pertoPoly(pu, pv, pts) {
      let best = { d: 1e9, u: 0, v: 0 };
      for (let i = 1; i < pts.length; i++) {
        const [au, av] = pts[i - 1], [bu, bv] = pts[i];
        const du = bu - au, dv = bv - av, L2 = du * du + dv * dv;
        const k = Math.max(0, Math.min(1, ((pu - au) * du + (pv - av) * dv) / L2));
        const qu = au + du * k, qv = av + dv * k, d = Math.hypot(pu - qu, pv - qv);
        if (d < best.d) best = { d, u: qu, v: qv };
      }
      return best;
    }
    for (const t of lista) {
      if (t.agua || t.rua || t.praia) continue;
      const o = ocup[idx(t.x, t.y)];
      const f = forestness(t.cx, t.cy);
      if (t.tipo === 'grama' && f > 0.55) { t.tipo = 'mata'; t.zona = t.zona || 'floresta'; }
      if (t.tipo === 'grama' && t.h >= 3 && t.cy > 590) t.zona = t.zona || 'colinas';
      if (t.tipo === 'mata' && t.h >= 4 && t.cy > 600) t.zona = 'colinas';
      if (o !== 0) continue;
      if (t.tipo !== 'grama' && t.tipo !== 'mata' && t.tipo !== 'rocha') continue;
      // beira da estrada das colinas limpa, e a encosta entre a estrada e o adro só com capim
      { // beira da estrada limpa; na frente dela (mais perto de quem olha) a faixa limpa é mais larga, para as árvores não taparem o asfalto
        const q = pertoPoly(t.x + 0.5, t.y + 0.5, COLINAS);
        if (q.d < 1.9 || (q.d < 3 && t.x + t.y + 1 > q.u + q.v)) continue;
      }
      if (t.tunel && Math.abs(t.y + 0.5 - 108) < 3.5 && (t.x === TUNEL.oeste - 1 || t.x === TUNEL.oeste - 2 || t.x === TUNEL.leste || t.x === TUNEL.leste + 1)) continue;
      if (t.x >= ADRO.x0 - 5 && t.x <= ADRO.x0 + ADRO.w + 1 && t.y >= ADRO.y0 + ADRO.d && t.y <= 98) { if (t.tipo === 'mata') t.tipo = 'grama'; continue; }
      const r = hash(t.x, t.y, 99);
      if (t.tipo === 'mata' && r < 0.78 * f) {
        t.arv = { k: t.cy > 560 || hash(t.x, t.y, 5) < 0.6 ? 'pinheiro' : 'copa', n: Math.floor(hash(t.x, t.y, 6) * 6), dx: Math.round((hash(t.x, t.y, 7) - 0.5) * 6), dy: Math.round((hash(t.x, t.y, 8) - 0.5) * 2) };
        if (!t.zona) t.zona = 'floresta';
      } else if (t.tipo === 'grama' && r < 0.045) {
        t.arv = { k: hash(t.x, t.y, 5) < 0.3 ? 'pinheiro' : 'copa', n: Math.floor(hash(t.x, t.y, 6) * 6), dx: 0, dy: 0 };
      }
    }
    // ciprestes no adro e árvores na praça
    for (const [x, y] of [[98, 84], [103, 84], [98, 88], [102, 88], [103, 86]]) { const t = T(x, y); if (t && t.tipo === 'adro') t.arv = { k: 'cipreste', n: (x + y) % 3, dx: 0, dy: 0 }; }
    for (const [x, y] of [[57, 55], [63, 55], [57, 61], [63, 61]]) { const t = T(x, y); if (t) t.arv = { k: 'copa', n: (x * y) % 6, dx: 0, dy: 0, praca: true }; }
    // jardim da mansão
    for (const [x, y] of [[20, 57], [20, 64], [27, 57]]) { const t = T(x, y); if (t) t.arv = { k: 'copa', n: 2, dx: 0, dy: 0 }; }

    // túmulos
    for (const t of lista) {
      if (t.tipo === 'adro' && !t.arv && !t.predio && hash(t.x, t.y, 31) < 0.85) t.tumulo = Math.floor(hash(t.x, t.y, 32) * 3);
    }

    // ---------- postes ----------
    const postes = [];
    function poste(u, v) {
      const t = T(Math.floor(u), Math.floor(v));
      if (!t || t.agua || t.predio) return;
      if (postes.some(p => Math.hypot(p.u - u, p.v - v) < 2.5)) return;
      postes.push({ u, v, h: t.h });
    }
    for (const u of [49, 56, 65, 72]) for (let v = 48; v <= 70; v += 4) poste(u + 1.25, v + 0.3);
    for (const v of [47, 54, 63, 70]) for (let u = 50; u <= 72; u += 4) poste(u + 0.3, v + 1.25);
    poste(57.2, 55.2); poste(63.8, 55.2); poste(57.2, 61.8); poste(63.8, 61.8);
    { // costa
      const pts = ruas.find(r => r.id === 'costa').pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const L = Math.hypot(bx - ax, by - ay); const nx = -(by - ay) / L, ny = (bx - ax) / L;
        for (let s = 2; s < L; s += 6) {
          const k = s / L; poste(ax + (bx - ax) * k + nx * 1.4, ay + (by - ay) * k + ny * 1.4);
        }
      }
    }
    poste(35.5, 35.3); // ponta do píer
    poste(98.6, 90.3); poste(101.4, 90.3); // portão do adro
    poste(53.6, 104.7); poste(46.4, 106.6);
    for (let v = 74; v < 104; v += 6) poste(57.3, v);

    // ---------- rotas ----------
    const rotas = { carros: [], pessoas: [] };
    function rota(pts, fechada) {
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, cum, len: cum[cum.length - 1], fechada: !!fechada };
    }
    function offsetPts(pts, off) {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        out.push([pts[i][0] - (b[1] - a[1]) / L * off, pts[i][1] + (b[0] - a[0]) / L * off]);
      }
      return out;
    }
    const get = id => ruas.find(r => r.id === id).pts;
    const anelInt = [[56, 54], [65, 54], [65, 63], [56, 63], [56, 54]];
    const anelExt = [[49, 47], [72, 47], [72, 70], [49, 70], [49, 47]];
    rotas.carros.push(rota(get('costa')));
    rotas.carros.push(rota(anelInt, true));
    rotas.carros.push(rota(anelExt, true));
    rotas.carros.push(rota([[56, 63], [56, 70], [56, 103]]));
    { const j = COLINAS.findIndex(p => p[0] === JUNCAO); // saída da cidade até a estrada, e daí para os dois lados
      rotas.carros.push(rota([[72, 63]].concat(SAIDA, COLINAS.slice(j + 1))));
      rotas.carros.push(rota([[72, 63]].concat(SAIDA, COLINAS.slice(0, j).reverse())));
      rotas.carros.push(rota(COLINAS)); }
    rotas.carros.push(rota([[65, 54], [65, 37], S2T(800, 372)]));
    rotas.carros.push(rota([[56, 54], [49, 54], S2T(470, 386)]));
    // calçadas
    for (const off of [1.35, -1.35]) {
      rotas.pessoas.push(rota(offsetPts(anelInt, off), true));
      rotas.pessoas.push(rota(offsetPts(anelExt, off), true));
      rotas.pessoas.push(rota(offsetPts(get('costa').slice(4, 11), off)));
      rotas.pessoas.push(rota(offsetPts([[65, 54], [65, 38]], off)));
      rotas.pessoas.push(rota(offsetPts([[49, 54], [43, 54]], off)));
      rotas.pessoas.push(rota(offsetPts([[56, 63], [56, 92]], off)));
    }
    rotas.pessoas.push(rota([[58, 58.5], [62.5, 58.5], [62.5, 56], [58, 56]])); // dentro da praça
    rotas.pessoas.push(rota([[35.5, 49.5], [35.5, 36.5]])); // píer
    rotas.pessoas.push(rota([[51.5, 31.5], [43, 31.5]])); // doca
    rotas.trem = rota([[-30, 107.9], [190, 107.9]]);

    // pontos de referência
    const ref = {
      farol: proj(0, 52), radio: proj(37.5, 94.5), pontoOnibus: [58.4, 62.6], moonX: W * 0.55, moonY: 64
    };

    return { W, H, HZ, HS, OFF, DIM, tiles, lista, T, ruas, predios, postes, rotas, ref, ocup, cruzamentos, tuneis: TUNEL, coastY, beachMask, proj, unproj };
  }

  G.Mundo = { gerar, proj, unproj, W, H, HZ, HS, hash, vnoise, fbm, rng, clamp, sstep };
  if (typeof module !== 'undefined') module.exports = G.Mundo;
})(typeof window !== 'undefined' ? window : globalThis);
