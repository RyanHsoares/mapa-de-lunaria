// Modelos 3D de Lunaria: terreno com penhascos, prédios, árvores e detalhes.
// Tudo vira poucas malhas grandes (rápido no celular). Um "dono" por triângulo diz o lugar tocado.
(function (G) {
  'use strict';
  const M = G.Mundo, Gm = G.Geo;
  const { hash, vnoise } = M;
  const { Geo, shade, mix } = Gm;

  const SH = 0.55;     // altura de um degrau do terreno
  const BASE = 0.12;   // chão mais baixo fica um pouco acima do mar
  const K = 0.11;      // pixel de altura da arte 2D em unidades 3D
  const FUNDO = -1.6;  // até onde descem as paredes de terra
  const EPS = 0.016;
  const Yh = h => h * SH + BASE;

  // donos especiais (além do índice do prédio)
  const DONO_TILE = 100000;

  // ---------- cores ----------
  const PAL = {
    areia: '#8a8068', areiaM: '#6b6453', rocha: '#565964', grama: '#2b3d30', mata: '#1f2d25', estrada: '#383a40',
    rua: '#3f4147', trilha: '#5a4f3c', terraBatida: '#5d5444', trilho: '#3e3833', praca: '#6b665d', adro: '#26352a', adroCaminho: '#4d4a44',
    muro: '#706c64', sebe: '#1c2e22', jardim: '#2f4634', patio: '#4b4943', muroAlto: '#5f5c56', patioFarol: '#4e4c45',
    plataforma: '#625d56', terra: '#4b3f31', pier: '#5d4733', cais: '#514d48', caisNovo: '#6a5238'
  };
  const TERRA = ['#352f24', '#3b3428', '#30291f'];
  const ROCHA = ['#4b4e58', '#565963', '#44474f', '#5d6069', '#50535b']; // pedra cinza, sem tom de areia
  const JAN_ACESA = '#f2c46a', JAN_APAG = '#171d2a';
  const ACESAS = new Set([JAN_ACESA, '#ffe2a0', '#e8b45a', '#d49a4a', '#b9c98e', '#c99a4a', '#c98a4a', '#f6d57c', '#e9c67a',
    '#ffb45a', '#c4783e', '#e8b060', '#f3d27a', '#f0b9c9', '#efe6c8', '#ffe9a8', '#fff6d8', '#f6cf7a', '#ff3b30']);
  const PAREDES = ['#867b6d', '#7b6f63', '#6f6b66', '#857462', '#6b5a50', '#787468', '#8a8478', '#6e5e55'];
  const TELHAS = ['#40323a', '#4a3832', '#363d48', '#4b3b2c', '#3c4139', '#4a2f2c'];

  const MOLES = new Set(['grama', 'mata', 'adro', 'adroCaminho', 'jardim', 'terra', 'trilha', 'terraBatida', 'rua', 'estrada', 'areia', 'areiaM', 'praca', 'patio', 'patioFarol', 'trilho']);

  // =====================================================================
  // TERRENO
  // =====================================================================
  function prepararTerreno(mundo) {
    const { lista, T } = mundo;
    // distância até a água (em tiles)
    const fila = [];
    for (const t of lista) { t.dAgua = t.agua ? 0 : 99; if (t.agua) fila.push(t); }
    for (let i = 0; i < fila.length; i++) {
      const t = fila[i];
      if (t.dAgua >= 6) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = T(t.x + dx, t.y + dy);
        if (n && n.dAgua > t.dAgua + 1) { n.dAgua = t.dAgua + 1; fila.push(n); }
      }
    }
    const ocupDe = t => mundo.ocup[(t.x + mundo.OFF) * mundo.DIM + (t.y + mundo.OFF)];
    const perto = (t, r) => { for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) { const n = T(t.x + dx, t.y + dy); if (n && n.predio) return true; } return false; };
    // penhascos: perto do mar o terreno alto quebra em degraus e plataformas irregulares
    for (const t of lista) {
      t.h3 = t.agua ? -1 : t.h;
      if (t.agua || t.predio || t.praia || t.pier || t.cais || t.muro) continue;
      // o pátio do farol também quebra na beira, menos colado ao farol
      const patio = t.tipo === 'patioFarol' && t.dAgua <= 1 && !perto(t, 1);
      if (t.rua && !patio) continue;
      if (t.tipo !== 'grama' && t.tipo !== 'mata' && t.tipo !== 'rocha' && !patio) continue;
      const o = ocupDe(t);
      if (o !== 0 && o !== 4 && t.tipo !== 'rocha' && !patio) continue;
      if (o === 4 && t.dAgua > 2) continue;
      if (t.dAgua > 5 || t.h < 3) continue;
      const n1 = hash(t.x, t.y, 301), n2 = vnoise(t.x * 0.37, t.y * 0.37, 302);
      let cap = Math.floor(0.3 + t.dAgua * 2.3 + n1 * 1.7 + n2 * 2.4);
      if (t.dAgua >= 2 && hash(t.x, t.y, 303) < 0.14) cap -= 1 + Math.floor(hash(t.x, t.y, 304) * 2);
      if (patio) cap = Math.max(cap, t.h - 1 - Math.floor(hash(t.x, t.y, 305) * 2.5));
      if (cap < t.h) {
        t.h3 = Math.max(1, cap);
        if (t.h - t.h3 >= 2 || t.dAgua <= 2) t.corte = true;
      }
    }
    // degraus: a rocha quebrada nunca cai mais que 2 a 4 degraus de uma vez em relação ao vizinho
    for (let passada = 0; passada < 3; passada++) {
      for (const t of lista) {
        if (!t.corte) continue;
        let mx = -1;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = T(t.x + dx, t.y + dy); if (n && !n.agua) mx = Math.max(mx, n.h3); }
        const queda = 2 + Math.floor(hash(t.x, t.y, 306 + passada) * 3);
        if (mx - t.h3 > queda) t.h3 = Math.min(t.h, mx - queda);
      }
    }
    // a ponta das pedras da praia vira rocha dura
    for (const t of lista) if (t.pedraPraia) t.corte = true;

    // cantos: terreno "mole" faz rampa com o vizinho de um degrau; acima disso vira barranco
    const mole = t => t && !t.agua && !t.predio && !t.corte && !t.pier && !t.cais && !t.muro && MOLES.has(t.tipo);
    const ys = t => Yh(t.h3);
    for (const t of lista) {
      if (t.agua) continue;
      const y0 = ys(t);
      if (!mole(t)) { t.cn = [y0, y0, y0, y0]; continue; }
      const cn = [];
      for (const [cx, cy] of [[t.x, t.y], [t.x + 1, t.y], [t.x + 1, t.y + 1], [t.x, t.y + 1]]) {
        let s = 0, n = 0;
        for (const [ax, ay] of [[cx - 1, cy - 1], [cx, cy - 1], [cx - 1, cy], [cx, cy]]) {
          const a = T(ax, ay);
          if (!mole(a) || Math.abs(a.h3 - t.h3) > 1) continue;
          s += ys(a); n++;
        }
        cn.push(n ? s / n : y0);
      }
      t.cn = cn;
    }
    // plataforma da estação na altura do piso dos vagões (trilho + 0,1 da base do trem + 0,22 do piso do carro):
    // assim quem desce ou embarca pisa no mesmo nível da porta, e ninguém fica mais alto que o trem
    const noTrilho = u => {
      const r = T(Math.floor(u), 107); if (!r || r.agua || !r.cn) return null;
      const fu = u - r.x, fv = 0.9, c = r.cn;
      return Math.max(fu >= fv ? c[0] + (c[1] - c[0]) * fu + (c[2] - c[1]) * fv : c[0] + (c[2] - c[3]) * fu + (c[3] - c[0]) * fv, 0.2);
    };
    for (const t of lista) {
      if (t.tipo !== 'plataforma') continue;
      const a = noTrilho(t.x + 0.02), b = noTrilho(t.x + 0.98);
      if (a === null || b === null) continue;
      t.cn = [a + 0.32, b + 0.32, b + 0.32, a + 0.32];
    }
  }

  // altura do chão em qualquer ponto (u, v)
  function alturaEm(mundo, u, v) {
    const t = mundo.T(Math.floor(u), Math.floor(v));
    if (!t || t.agua || !t.cn) return 0;
    const fu = u - t.x, fv = v - t.y, c = t.cn;
    // mesma diagonal usada no desenho (0-2)
    if (fu >= fv) return c[0] + (c[1] - c[0]) * fu + (c[2] - c[1]) * fv;
    return c[0] + (c[2] - c[3]) * fu + (c[3] - c[0]) * fv;
  }

  function corTopo(t) {
    let c = PAL[t.tipo] || PAL.grama;
    if (t.corte) c = ROCHA[Math.floor(hash(t.x, t.y, 311) * 4)];
    if (t.tipo === 'praca' && ((t.x + t.y) & 1)) c = '#736d63';
    if (t.tipo === 'grama' || t.tipo === 'mata') {
      if (t.var < 0.3) c = shade(c, 0.93); else if (t.var > 0.8) c = shade(c, 1.07);
      if (t.tipo === 'grama' && t.h >= 4) c = mix(c, '#3a4636', 0.35);
    } else if (t.tipo === 'rua' || t.tipo === 'estrada') {
      c = shade(c, 0.95 + hash(t.x, t.y, 312) * 0.1);
    } else if (t.tipo === 'areia' || t.tipo === 'areiaM') {
      c = shade(c, 0.96 + hash(t.x, t.y, 313) * 0.08);
    }
    return c;
  }
  function corLado(t, alto, faixa) {
    if (t.corte || t.tipo === 'rocha') return ROCHA[Math.floor(hash(t.x * 3 + faixa, t.y, 321) * 5)];
    switch (t.tipo) {
      case 'areia': case 'areiaM': return '#5e5644';
      case 'patioFarol': return ROCHA[Math.floor(hash(t.x * 3 + faixa, t.y, 321) * 5)];
      case 'cais': case 'plataforma': case 'patio': return '#45423d';
      case 'pier': case 'caisNovo': return '#3b2b1f';
      case 'muro': case 'muroAlto': return shade(PAL[t.tipo], 0.9);
      case 'sebe': return '#172a1e';
      case 'praca': return '#4f4b45';
    }
    // barranco alto ou perto do mar é sempre pedra (nunca terra clara)
    if (alto || t.dAgua <= 6 || t.h >= 5) return ROCHA[Math.floor(hash(t.x * 3 + faixa, t.y, 321) * 5)];
    return TERRA[Math.floor(hash(t.x, t.y, 322) * 3)];
  }

  function construirTerreno(mundo, g) {
    const { lista, T } = mundo;
    lista.forEach((t, i) => { t.i = i; });
    for (const t of lista) {
      if (t.agua) continue;
      g.dono = DONO_TILE + t.i;
      const c = t.cn, x = t.x, z = t.y;
      const p0 = [x, c[0], z], p1 = [x + 1, c[1], z], p2 = [x + 1, c[2], z + 1], p3 = [x, c[3], z + 1];
      const ct = corTopo(t);
      g.tri(p0, p1, p2, ct, [0, 1, 0]);
      g.tri(p0, p2, p3, ct === PAL.grama ? ct : shade(ct, 0.985), [0, 1, 0]);
      // laterais: só onde este tile está mais alto que o vizinho
      const lado = (nx, nz, ia, ib, ja, jb, A, B, dir) => {
        const n = T(nx, nz);
        let ba, bb;
        const fino = t.pier || t.tipo === 'caisNovo';
        // o píer por cima da areia também é só a tábua, apoiada nas estacas (não um aterro)
        if (!n || n.agua || (t.pier && n.praia && !n.pier)) { ba = bb = fino ? Math.min(c[ia], c[ib]) - 0.2 : FUNDO; }
        else { ba = n.cn[ja]; bb = n.cn[jb]; }
        const aa = c[ia], ab = c[ib];
        const e = 1e-3;
        const ya = aa - ba, yb = ab - bb;
        if (ya <= e && yb <= e) return;
        const queda = Math.max(ya, yb);
        if (ya > e && yb > e) {
          // faixas de rocha nos barrancos altos, para parecer pedra quebrada
          const alto = queda > SH * 1.6;
          if (alto && Math.abs(ya - yb) < 0.05 && Math.abs(aa - ab) < 0.05) {
            let topo = aa, faixa = 0;
            const ehGrama = (t.tipo === 'grama' || t.tipo === 'mata' || t.tipo === 'jardim' || t.tipo === 'adro') && !t.corte;
            if (ehGrama) { // borda de grama
              g.quad([A[0], topo, A[1]], [B[0], topo, B[1]], [B[0], topo - 0.12, B[1]], [A[0], topo - 0.12, A[1]], shade(ct, 0.85), dir);
              topo -= 0.12;
            }
            const piso = Math.max(ba, bb);
            while (topo > piso + 1e-3) {
              const h = Math.min(SH * (0.7 + hash(x * 7 + faixa, z, 331) * 0.6), topo - piso);
              const cf = corLado(t, true, faixa);
              g.quad([A[0], topo, A[1]], [B[0], topo, B[1]], [B[0], topo - h, B[1]], [A[0], topo - h, A[1]], cf, dir);
              // lascas de rocha saltando da parede: quebram a parede reta
              // (nunca no morro em volta da boca dos túneis: a lasca ficava na frente da entrada)
              if (queda > SH * 3 && !(t.tunel && Math.abs(z + 0.5 - 108) < 4.5) && hash(x * 5 + faixa, z * 3, 335) < 0.5) {
                const f0 = hash(x, z * 7 + faixa, 336) * 0.5, f1 = f0 + 0.3 + hash(x * 3, z + faixa, 337) * 0.5;
                const sai = 0.1 + hash(x + faixa, z, 338) * 0.3, hh = h * (0.45 + hash(x, z, 339 + faixa) * 0.55);
                const P0 = [A[0] + (B[0] - A[0]) * f0, A[1] + (B[1] - A[1]) * f0], P1 = [A[0] + (B[0] - A[0]) * Math.min(1, f1), A[1] + (B[1] - A[1]) * Math.min(1, f1)];
                const xs = [P0[0], P1[0], P0[0] + dir[0] * sai, P1[0] + dir[0] * sai], zs = [P0[1], P1[1], P0[1] + dir[2] * sai, P1[1] + dir[2] * sai];
                // a lasca desce até o pé da parede: fica apoiada, nunca solta no ar
                const yTop = topo - (h - hh) * hash(x, z, 340 + faixa);
                g.caixa(Math.min(...xs), piso, Math.min(...zs), Math.max(...xs), yTop, Math.max(...zs), { t: shade(cf, 1.08), x: shade(cf, 0.95), z: shade(cf, 1.02) });
              }
              topo -= h; faixa++;
              if (faixa > 30) break;
            }
            return;
          }
          g.quad([A[0], aa, A[1]], [B[0], ab, B[1]], [B[0], bb, B[1]], [A[0], ba, A[1]], corLado(t, alto, 0), dir);
        } else {
          // só uma ponta está mais alta: triângulo até onde as alturas se cruzam
          const k = ya / (ya - yb);
          const X = [A[0] + (B[0] - A[0]) * k, aa + (ab - aa) * k, A[1] + (B[1] - A[1]) * k];
          if (ya > e) g.tri([A[0], aa, A[1]], [A[0], ba, A[1]], X, corLado(t, false, 0), dir);
          else g.tri([B[0], ab, B[1]], [B[0], bb, B[1]], X, corLado(t, false, 0), dir);
        }
      };
      // leste (x+1): cantos 1,2 contra 0,3 do vizinho
      lado(x + 1, z, 1, 2, 0, 3, [x + 1, z], [x + 1, z + 1], [1, 0, 0]);
      lado(x - 1, z, 0, 3, 1, 2, [x, z], [x, z + 1], [-1, 0, 0]);
      lado(x, z + 1, 3, 2, 0, 1, [x, z + 1], [x + 1, z + 1], [0, 0, 1]);
      lado(x, z - 1, 0, 1, 3, 2, [x, z], [x + 1, z], [0, 0, -1]);
    }
    g.dono = -1;
  }

  // =====================================================================
  // PINTOR 3D: mesmas medidas da arte 2D (u, v em tiles; z em "pixels" de altura)
  // =====================================================================
  function Pintor(g, e, ox, oy, oz, extras) { this.g = g; this.e = e; this.ox = ox; this.oy = oy; this.oz = oz; this.ex = extras; }
  Pintor.prototype = {
    Y(z) { return this.oy + z * K; },
    W(u, v, z) { return [this.ox + u, this.Y(z), this.oz + v]; },
    alvo(c) { return ACESAS.has(c) ? this.e : this.g; },
    caixa(u0, v0, w, d, z, hz, cL, cR, cT) {
      this.g.caixa(this.ox + u0, this.Y(z), this.oz + v0, this.ox + u0 + w, this.Y(z + hz), this.oz + v0 + d, { t: cT, x: cR, z: cR });
    },
    // janela/placa na face +v (L) ou +u (R); sinal -1 para a face de trás
    // guarda as janelas acesas (para a silhueta que acena na lua cheia)
    acesa(c, p, n, w, h) {
      if (!ACESAS.has(c) || !this.ex || w < 0.12 || w > 0.7 || h < 0.2 || h > 1.4) return;
      (this.ex.janelas = this.ex.janelas || []).push({ p, n, w, h, lugar: this.ex.lugarAtual || null });
    },
    // portas (do chão, altas) são desenhadas na hora; janelas esperam o fim do prédio
    // e somem se caírem em cima de uma porta da mesma parede
    ehPorta(z, w, hz) { return z === 0 && hz >= 6 && w >= 0.2; },
    adiar(lado, u, v, z, w, hz, c, s) {
      if (!this.fila) return false;
      s = s || 1;
      if (this.ehPorta(z, w, hz)) { (this.portas = this.portas || []).push({ lado, u, v, z, w, hz, s }); return false; }
      this.fila.push([lado, u, v, z, w, hz, c, s]);
      return true;
    },
    descarregar() {
      const fila = this.fila || [], portas = this.portas || [];
      this.fila = null; this.portas = null;
      for (const [lado, u, v, z, w, hz, c, s] of fila) {
        const a0 = lado === 'L' ? u : v, fixo = lado === 'L' ? v : u;
        const bate = portas.some(pt => {
          if (pt.lado !== lado || pt.s !== s) return false;
          const pa = lado === 'L' ? pt.u : pt.v, pf = lado === 'L' ? pt.v : pt.u;
          if (Math.abs(pf - fixo) > 0.06) return false;
          return a0 < pa + pt.w + 0.06 && a0 + w > pa - 0.06 && z < pt.z + pt.hz + 0.5 && z + hz > pt.z;
        });
        if (bate) continue;
        if (lado === 'L') this.janL(u, v, z, w, hz, c, s, true); else this.janR(u, v, z, w, hz, c, s, true);
      }
    },
    janL(u, v, z, wu, hz, c, s, ja) {
      if (!ja && this.adiar('L', u, v, z, wu, hz, c, s)) return;
      s = s || 1; const Z = this.oz + v + EPS * s, y0 = this.Y(z), y1 = this.Y(z + hz);
      this.acesa(c, [this.ox + u + wu / 2, (y0 + y1) / 2, Z], [0, 0, s], wu, y1 - y0);
      this.alvo(c).quad([this.ox + u, y0, Z], [this.ox + u + wu, y0, Z], [this.ox + u + wu, y1, Z], [this.ox + u, y1, Z], c, [0, 0, s]);
    },
    janR(u, v, z, wv, hz, c, s, ja) {
      if (!ja && this.adiar('R', u, v, z, wv, hz, c, s)) return;
      s = s || 1; const X = this.ox + u + EPS * s, y0 = this.Y(z), y1 = this.Y(z + hz);
      this.acesa(c, [X, (y0 + y1) / 2, this.oz + v + wv / 2], [s, 0, 0], wv, y1 - y0);
      this.alvo(c).quad([X, y0, this.oz + v], [X, y0, this.oz + v + wv], [X, y1, this.oz + v + wv], [X, y1, this.oz + v], c, [s, 0, 0]);
    },
    faceL(u0, u1, v, z0, z1, c, s) { this.janL(u0, v, z0, u1 - u0, z1 - z0, c, s); },
    faceR(v0, v1, u, z0, z1, c, s) { this.janR(u, v0, z0, v1 - v0, z1 - z0, c, s); },
    telhado(tipo, u0, v0, w, d, z, cor, parede, sobe) {
      const rise = sobe || 2;
      let ww = w, dd = d, n = 0;
      while (ww > 0.01 && dd > 0.01 && n < 40) {
        if (tipo === 'quatro') { ww -= 0.5; dd -= 0.5; } else if (tipo === 'u') dd -= 0.5; else ww -= 0.5;
        n++;
      }
      const zt = z + n * rise;
      const x0 = this.ox + u0, x1 = x0 + w, z0 = this.oz + v0, z1 = z0 + d;
      const yb = this.Y(z), yt = this.Y(zt);
      const A = [x0, yb, z0], B = [x1, yb, z0], C = [x1, yb, z1], D = [x0, yb, z1];
      const g = this.g, pw = parede || shade(cor, 0.8), c2 = shade(cor, 0.92);
      if (tipo === 'u') {
        const zm = (z0 + z1) / 2, R0 = [x0, yt, zm], R1 = [x1, yt, zm];
        g.quad(A, B, R1, R0, cor, [0, 1, -1]); g.quad(D, C, R1, R0, c2, [0, 1, 1]);
        g.tri(A, D, R0, pw, [-1, 0, 0]); g.tri(B, C, R1, pw, [1, 0, 0]);
      } else if (tipo === 'v') {
        const xm = (x0 + x1) / 2, R0 = [xm, yt, z0], R1 = [xm, yt, z1];
        g.quad(A, D, R1, R0, cor, [-1, 1, 0]); g.quad(B, C, R1, R0, c2, [1, 1, 0]);
        g.tri(A, B, R0, pw, [0, 0, -1]); g.tri(D, C, R1, pw, [0, 0, 1]);
      } else {
        let R0, R1;
        if (w >= d) { const zm = (z0 + z1) / 2; R0 = [x0 + d / 2, yt, zm]; R1 = [x1 - d / 2, yt, zm]; }
        else { const xm = (x0 + x1) / 2; R0 = [xm, yt, z0 + w / 2]; R1 = [xm, yt, z1 - w / 2]; }
        if (w >= d) {
          g.quad(A, B, R1, R0, cor, [0, 1, -1]); g.quad(D, C, R1, R0, c2, [0, 1, 1]);
          g.tri(A, D, R0, c2, [-1, 1, 0]); g.tri(B, C, R1, cor, [1, 1, 0]);
        } else {
          g.quad(A, D, R1, R0, cor, [-1, 1, 0]); g.quad(B, C, R1, R0, c2, [1, 1, 0]);
          g.tri(A, B, R0, c2, [0, 1, -1]); g.tri(D, C, R1, cor, [0, 1, 1]);
        }
      }
      return zt;
    },
    barra(a, b, esp, c) { this.alvo(c).barra(this.W(a[0], a[1], a[2]), this.W(b[0], b[1], b[2]), esp, c); },
    poste(u, v, z0, z1, esp, c) { const h = esp / 2; this.alvo(c).caixa(this.ox + u - h, this.Y(z0), this.oz + v - h, this.ox + u + h, this.Y(z1), this.oz + v + h, { t: c, x: c, z: c }); },
    cil(u, v, z0, z1, r0, r1, n, c, ct, giro) { this.alvo(typeof c === 'string' ? c : '').cilindro(this.ox + u, this.oz + v, this.Y(z0), this.Y(z1), r0, r1, n, c, ct, giro); }
  };

  // fileira de janelas numa face; "oposto" repete na face de trás (no 3D dá para girar)
  function fileira(P, lado, a0, a1, fixo, z, R, frac, opts, oposto) {
    opts = opts || {};
    const passo = opts.passo || 0.75, wu = opts.wu || 0.25, hz = opts.hz || 4;
    for (let a = a0; a + wu <= a1 + 0.001; a += passo) {
      const c1 = R() < frac ? (opts.corAcesa || JAN_ACESA) : JAN_APAG;
      if (lado === 'L') P.janL(a, fixo, z, wu, hz, c1); else P.janR(fixo, a, z, wu, hz, c1);
      if (oposto !== undefined) {
        const c2 = R() < frac ? (opts.corAcesa || JAN_ACESA) : JAN_APAG;
        if (lado === 'L') P.janL(a, oposto, z, wu, hz, c2, -1); else P.janR(oposto, a, z, wu, hz, c2, -1);
      }
    }
  }

  // =====================================================================
  // PRÉDIOS
  // =====================================================================

  // ---------- casco de barco de verdade (frente em +z, linha d'água em y = 0) ----------
  // seções ao longo do comprimento: popa reta (espelho), boca mais larga um pouco atrás do meio, proa afilada e curva,
  // borda que sobe para a proa, fundo que sobe na proa e na popa. Aberto (com piso, bancos por dentro) ou com convés.
  function cascoBarco(g, o) {
    const L = o.L, B = o.B, H = o.H, D = o.D, n = o.n || 12;
    const larg = s => B * (s < 0.4 ? 0.72 + 0.28 * Math.sin(s / 0.4 * Math.PI / 2) : Math.pow(Math.max(0, Math.cos((s - 0.4) / 0.6 * Math.PI / 2)), 0.7));
    const topo = s => H * (1 + 0.3 * s * s * s) + H * 0.1 * Math.pow(1 - s, 3);
    const quilha = s => -D * (s < 0.2 ? 0.65 + 0.35 * s / 0.2 : s > 0.72 ? 1 - 0.75 * Math.pow((s - 0.72) / 0.28, 1.3) : 1);
    const z = s => -L / 2 + s * L;
    const secao = s => {
      const w = larg(s), yt = topo(s), yk = quilha(s), h = yt - yk;
      return [[w, yt], [w * 0.97, yt - 0.42 * h], [w * 0.8, yt - 0.76 * h], [w * 0.42, yk + 0.07 * h], [0, yk]];
    };
    const cores = [o.faixa || o.cor, o.cor, shade(o.cor, 0.88), o.fundo || shade(o.cor, 0.6)];
    const S = [];
    for (let i = 0; i <= n; i++) S.push({ s: i / n, z: z(i / n), p: secao(i / n) });
    for (let i = 0; i < n; i++) {
      const A = S[i], Bq = S[i + 1];
      for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) {
        const a0 = [sx * A.p[k][0], A.p[k][1], A.z], a1 = [sx * A.p[k + 1][0], A.p[k + 1][1], A.z];
        const b0 = [sx * Bq.p[k][0], Bq.p[k][1], Bq.z], b1 = [sx * Bq.p[k + 1][0], Bq.p[k + 1][1], Bq.z];
        const dica = [sx, k >= 2 ? -0.7 : 0.05, A.s > 0.6 ? 0.5 : 0];
        g.tri(a0, a1, b1, cores[k], dica); g.tri(a0, b1, b0, cores[k], dica);
      }
      // amurada: friso na borda
      for (const sx of [-1, 1]) g.barra([sx * A.p[0][0], A.p[0][1] + o.esp * 0.3, A.z], [sx * Bq.p[0][0], Bq.p[0][1] + o.esp * 0.3, Bq.z], o.esp, o.borda);
    }
    // espelho de popa
    const P0 = S[0], meio = [0, (P0.p[0][1] + P0.p[4][1]) / 2, P0.z];
    for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) g.tri(meio, [sx * P0.p[k][0], P0.p[k][1], P0.z], [sx * P0.p[k + 1][0], P0.p[k + 1][1], P0.z], k === 3 ? cores[3] : shade(o.cor, 0.8), [0, 0, -1]);
    if (o.conves) {
      // convés corrido, um pouco abaixo da borda
      for (let i = 0; i < n; i++) {
        const A = S[i], Bq = S[i + 1], ya = A.p[0][1] - o.esp * 0.2, yb = Bq.p[0][1] - o.esp * 0.2;
        g.quad([-A.p[0][0] * 0.98, ya, A.z], [A.p[0][0] * 0.98, ya, A.z], [Bq.p[0][0] * 0.98, yb, Bq.z], [-Bq.p[0][0] * 0.98, yb, Bq.z], o.conves, [0, 1, 0]);
      }
      return S;
    }
    // barco aberto: costado por dentro, piso de tábuas, banquinhos e um pequeno convés na proa
    const fundoY = s => topo(s) - H * 0.95, dentroW = s => larg(s) * 0.86;
    const ate = Math.round(n * 0.78);
    for (let i = 0; i < ate; i++) {
      const A = S[i], Bq = S[i + 1], fa = fundoY(A.s), fb = fundoY(Bq.s);
      for (const sx of [-1, 1]) g.quad([sx * A.p[0][0] * 0.97, A.p[0][1], A.z], [sx * dentroW(A.s), fa, A.z], [sx * dentroW(Bq.s), fb, Bq.z], [sx * Bq.p[0][0] * 0.97, Bq.p[0][1], Bq.z], shade(o.dentro, 0.82), [-sx, 0.4, 0]);
      g.quad([-dentroW(A.s), fa, A.z], [dentroW(A.s), fa, A.z], [dentroW(Bq.s), fb, Bq.z], [-dentroW(Bq.s), fb, Bq.z], i % 2 ? o.dentro : shade(o.dentro, 0.93), [0, 1, 0]);
    }
    // popa por dentro
    const A0 = S[0];
    g.quad([-A0.p[0][0] * 0.97, A0.p[0][1], A0.z + 0.004], [A0.p[0][0] * 0.97, A0.p[0][1], A0.z + 0.004], [dentroW(0), fundoY(0), A0.z + 0.004], [-dentroW(0), fundoY(0), A0.z + 0.004], shade(o.dentro, 0.75), [0, 0.3, 1]);
    // convés da proa (cobre o bico) com a frente do convés virada para dentro do barco
    const Sa = S[ate];
    for (let i = ate; i < n; i++) {
      const A = S[i], Bq = S[i + 1];
      g.quad([-A.p[0][0], A.p[0][1], A.z], [A.p[0][0], A.p[0][1], A.z], [Bq.p[0][0], Bq.p[0][1], Bq.z], [-Bq.p[0][0], Bq.p[0][1], Bq.z], o.convesProa || shade(o.dentro, 1.1), [0, 1, 0]);
    }
    g.quad([-Sa.p[0][0] * 0.97, Sa.p[0][1], Sa.z], [Sa.p[0][0] * 0.97, Sa.p[0][1], Sa.z], [dentroW(Sa.s), fundoY(Sa.s), Sa.z], [-dentroW(Sa.s), fundoY(Sa.s), Sa.z], shade(o.dentro, 0.7), [0, 0.2, -1]);
    // bancos atravessados
    for (const sb of o.bancos || []) {
      const zb = z(sb), w = larg(sb) * 0.95, yb = topo(sb) - H * 0.35;
      g.caixa(-w, yb - o.esp * 0.5, zb - o.esp * 1.4, w, yb, zb + o.esp * 1.4, { t: shade(o.dentro, 1.15), x: shade(o.dentro, 0.9), z: shade(o.dentro, 0.9) });
    }
    return S;
  }
  // gira um pintor de barco (frente em +z) para a frente ficar em +x, com o centro em (cx, 0, 0)
  function girado(g, cx) {
    const T = p => [p[2] + cx, p[1], -p[0]], D = d => d && [d[2], d[1], -d[0]];
    return {
      tri: (a, b, c, col, d) => g.tri(T(a), T(b), T(c), col, D(d)),
      quad: (a, b, c, d, col, di) => g.quad(T(a), T(b), T(c), T(d), col, D(di)),
      barra: (a, b, e, col) => g.barra(T(a), T(b), e, col),
      cilindro: (x, zz, y0, y1, r0, r1, nn, col, tampa) => g.cilindro(zz + cx, -x, y0, y1, r0, r1, nn, col, tampa),
      caixa: (x0, y0, z0, x1, y1, z1, c) => g.caixa(z0 + cx, y0, -x1, z1 + cx, y1, -x0, { t: c.t, x: c.z || c.x || c.t, z: c.x || c.t, b: c.b })
    };
  }

  function predio(P, b, cfg, R) {
    const frac = cfg.luzFrac * (b.mar && cfg.cheia ? 0 : 1);
    const parede = PAREDES[Math.floor(R() * PAREDES.length)];
    const telha = TELHAS[Math.floor(R() * TELHAS.length)];
    const ex = P.ex;
    const escuro = '#2a1d16';
    switch (b.tipo) {
      case 'casa': {
        const andares = (b.w >= 3 && b.d >= 3 && R() < 0.6) || R() < 0.25 ? 2 : 1;
        const hz = andares * 9 + 2;
        const u0 = 0.25, v0 = 0.25, w = b.w - 0.5, d = b.d - 0.5;
        P.caixa(u0, v0, w, d, 0, hz, parede, parede, parede);
        P.caixa(u0 - 0.02, v0 - 0.02, w + 0.04, d + 0.04, 0, 2, shade(parede, 0.6), shade(parede, 0.6), shade(parede, 0.6));
        for (let a = 0; a < andares; a++) {
          fileira(P, 'L', u0 + 0.3, u0 + w - 0.2, v0 + d, 4 + a * 9, R, frac, null, v0);
          fileira(P, 'R', v0 + 0.3, v0 + d - 0.2, u0 + w, 4 + a * 9, R, frac, null, u0);
        }
        P.janL(u0 + w - 0.6, v0 + d, 0, 0.25, 6, escuro);
        const tt = ['quatro', 'u', 'v'][Math.floor(R() * 3)];
        P.telhado(tt, u0 - 0.12, v0 - 0.12, w + 0.24, d + 0.24, hz, telha, parede);
        if (R() < 0.5) P.caixa(u0 + 0.4, v0 + 0.4, 0.35, 0.35, hz + 2, 7, '#5c4a40', '#5c4a40', '#2a2320');
        break;
      }
      case 'farol': {
        P.caixa(0.35, 0.35, 1.3, 1.3, 0, 3, '#706c64', '#706c64', '#7d786f');
        const alt = 44, r = z => 0.47 * (5.2 - (z - 3) * 0.055) / 5.2;
        for (let z = 3; z < alt; z += 7) {
          const z1 = Math.min(alt, z + 7);
          const faixa = Math.floor((z - 3) / 7) % 2;
          P.cil(1, 1, z, z1, r(z), r(z1), 8, faixa ? '#7c3a34' : '#b8b3a6', null, Math.PI / 8);
        }
        P.janL(0.92, 1 + r(24) * 0.92, 22, 0.16, 3, JAN_APAG);
        // galeria com grade
        P.cil(1, 1, alt - 1, alt + 1, 0.66, 0.66, 8, '#2b2b30', '#3a3a40', Math.PI / 8);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; P.poste(1 + Math.cos(a) * 0.62, 1 + Math.sin(a) * 0.62, alt + 1, alt + 4, 0.04, '#55555c'); }
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, b2 = (i + 1) / 8 * Math.PI * 2;
          P.barra([1 + Math.cos(a) * 0.62, 1 + Math.sin(a) * 0.62, alt + 4], [1 + Math.cos(b2) * 0.62, 1 + Math.sin(b2) * 0.62, alt + 4], 0.04, '#55555c');
        }
        // lanterna acesa
        P.cil(1, 1, alt + 1, alt + 8, 0.3, 0.3, 8, '#ffe9a8', '#fff6d8', Math.PI / 8);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; P.poste(1 + Math.cos(a) * 0.31, 1 + Math.sin(a) * 0.31, alt + 1, alt + 8, 0.05, '#2b2b30'); }
        P.cil(1, 1, alt + 8, alt + 12, 0.38, 0.0, 8, '#5a2a28', null, Math.PI / 8);
        P.poste(1, 1, alt + 11, alt + 15, 0.04, '#2b2b30');
        ex.farol = P.W(1, 1, alt + 4.5);
        break;
      }
      case 'casaFarol': {
        const pw = '#77736a';
        P.caixa(0.3, 0.4, 1.4, 1.2, 0, 9, pw, pw, pw);
        P.janL(0.6, 1.6, 3, 0.25, 4, JAN_APAG); P.janR(1.7, 0.7, 3, 0.25, 4, JAN_APAG);
        P.janL(0.6, 0.4, 3, 0.25, 4, cfg.cheia ? JAN_APAG : JAN_ACESA, -1);
        P.janL(1.2, 1.6, 0, 0.25, 6, escuro);
        P.telhado('u', 0.2, 0.3, 1.6, 1.4, 9, '#3a3036', pw);
        P.poste(1.9, 1.7, 0, 7, 0.05, '#4b4740'); P.poste(1.9, 0.4, 0, 7, 0.05, '#4b4740');
        P.barra([1.9, 1.7, 6], [1.9, 0.4, 6], 0.02, '#4b4740');
        break;
      }
      case 'mansao': {
        const pw = '#6f6c72', tl = '#2e3340';
        const sup = cfg.cheia ? 0 : 0.85, inf = cfg.cheia ? 0 : 0.3;
        const o = { passo: 0.7, hz: 5 };
        P.caixa(0.3, 0.3, 4.4, 2.6, 0, 21, pw, pw, pw);
        fileira(P, 'L', 0.6, 4.5, 2.9, 3, R, inf, o, 0.3); fileira(P, 'L', 0.6, 4.5, 2.9, 13, R, sup, o, 0.3);
        fileira(P, 'R', 0.6, 2.7, 4.7, 3, R, inf, o, 0.3); fileira(P, 'R', 0.6, 2.7, 4.7, 13, R, sup, o, 0.3);
        P.telhado('u', 0.15, 0.15, 4.7, 2.9, 21, tl, pw);
        P.caixa(0.4, 2.9, 2.2, 1.8, 0, 19, pw, pw, pw);
        fileira(P, 'L', 0.7, 2.5, 4.7, 3, R, inf, o); fileira(P, 'L', 0.7, 2.5, 4.7, 12, R, sup, o);
        fileira(P, 'R', 3.1, 4.6, 2.6, 12, R, sup, o, 0.4);
        P.telhado('v', 0.3, 2.8, 2.4, 2.0, 19, tl, pw);
        P.caixa(3.2, 3.2, 1.3, 1.3, 0, 30, pw, pw, pw);
        const ot = { passo: 0.5, hz: 5 };
        fileira(P, 'L', 3.4, 4.4, 4.5, 21, R, sup, ot, 3.2); fileira(P, 'R', 3.4, 4.4, 4.5, 21, R, sup, ot, 3.2);
        P.janL(3.6, 4.5, 0, 0.3, 7, escuro);
        P.telhado('quatro', 3.05, 3.05, 1.6, 1.6, 30, tl, null, 4);
        P.caixa(1.0, 0.6, 0.35, 0.35, 21, 12, '#5c4a40', '#5c4a40', '#2a2320');
        P.caixa(3.6, 0.6, 0.35, 0.35, 21, 12, '#5c4a40', '#5c4a40', '#2a2320');
        { // entrada principal de frente para a estrada: escada, alpendre com colunas, porta dupla e lampiões
          const ped = '#8a857c';
          P.caixa(1.35, 4.7, 1.3, 0.55, 0, 1.2, ped, ped, shade(ped, 1.1));
          P.caixa(1.45, 4.7, 1.1, 0.35, 1.2, 1.2, ped, ped, shade(ped, 1.1));
          P.poste(1.42, 5.15, 0, 13, 0.14, '#9a958b'); P.poste(2.58, 5.15, 0, 13, 0.14, '#9a958b');
          P.caixa(1.25, 4.7, 1.5, 0.6, 13, 1.3, pw, pw, tl);
          P.janL(1.65, 4.7, 2.4, 0.7, 9, '#2a1d16');
          P.janL(1.99, 4.7, 2.4, 0.02, 9, '#16100c');
          const lamp = cfg.cheia ? JAN_APAG : '#f6cf7a';
          P.janL(1.4, 4.7, 8, 0.12, 1.6, lamp); P.janL(2.48, 4.7, 8, 0.12, 1.6, lamp);
        }
        break;
      }
      case 'sanatorio': {
        const pw = '#77736b', tl = '#34343b', corS = '#b9c98e';
        const fr = 0.18 * (cfg.cheia ? 0.3 : 1);
        const o = { passo: 0.5, wu: 0.125, hz: 4, corAcesa: corS };
        P.caixa(0.2, 0.2, 5.6, 2.0, 0, 27, pw, pw, pw);
        for (const z of [4, 12, 20]) { fileira(P, 'L', 0.4, 5.6, 2.2, z, R, fr, o, 0.2); fileira(P, 'R', 0.4, 2.0, 5.8, z, R, fr, o, 0.2); }
        P.telhado('u', 0.1, 0.1, 5.8, 2.2, 27, tl, pw);
        for (const u0 of [0.2, 4.3]) {
          P.caixa(u0, 2.2, 1.5, 2.6, 0, 22, pw, pw, pw);
          for (const z of [4, 12]) { fileira(P, 'L', u0 + 0.2, u0 + 1.4, 4.8, z, R, fr, o); fileira(P, 'R', 2.4, 4.7, u0 + 1.5, z, R, fr, o, u0); }
          P.telhado('v', u0 - 0.1, 2.1, 1.7, 2.8, 22, tl, pw);
        }
        P.caixa(2.4, 1.4, 1.2, 1.2, 0, 40, pw, pw, pw);
        P.janL(2.8, 2.6, 30, 0.25, 4, cfg.cheia ? JAN_APAG : corS);
        P.janL(2.8, 1.4, 30, 0.25, 4, cfg.cheia ? JAN_APAG : corS, -1);
        P.janL(2.8, 2.6, 0, 0.4, 7, '#1e1a18');
        P.telhado('quatro', 2.3, 1.3, 1.4, 1.4, 40, tl, null, 5);
        break;
      }
      case 'guarita': {
        const pw = '#6b6862';
        P.caixa(0.15, 0.15, 0.7, 0.7, 0, 22, pw, pw, pw);
        P.janL(0.35, 0.85, 15, 0.25, 4, cfg.cheia ? JAN_APAG : JAN_ACESA);
        P.janR(0.85, 0.35, 15, 0.25, 4, cfg.cheia ? JAN_APAG : JAN_ACESA);
        P.telhado('quatro', 0.05, 0.05, 0.9, 0.9, 22, '#34343b', null, 3);
        break;
      }
      case 'prefeitura': {
        const pw = '#b0aa9d', tl = '#3d3f46';
        P.caixa(0.3, 0.4, 6.4, 3.9, 0, 22, pw, pw, pw);
        // pórtico com colunas virado para a praça
        P.caixa(2.2, 4.3, 2.6, 0.5, 0, 1, '#8a857a', '#8a857a', '#a29d91');
        P.faceL(2.3, 4.7, 4.3, 1, 16, '#2d2a26');
        for (let u = 2.35; u < 4.75; u += 0.5) P.caixa(u, 4.5, 0.18, 0.18, 1, 15, '#cbc5b6', '#cbc5b6', '#cbc5b6');
        P.caixa(2.1, 4.25, 2.8, 0.6, 16, 4, '#c2bcae', '#c2bcae', '#c2bcae');
        const o = { passo: 0.55 };
        fileira(P, 'L', 0.5, 2.1, 4.3, 4, R, 0.2, o, 0.4); fileira(P, 'L', 4.9, 6.5, 4.3, 4, R, 0.2, o, 0.4);
        fileira(P, 'L', 0.5, 2.1, 4.3, 13, R, 0.25, o, 0.4); fileira(P, 'L', 4.9, 6.5, 4.3, 13, R, 0.25, o, 0.4);
        fileira(P, 'L', 2.3, 4.7, 0.4, 13, R, 0.25, o); // fundos
        fileira(P, 'R', 0.6, 4.1, 6.7, 4, R, 0.2, o, 0.3); fileira(P, 'R', 0.6, 4.1, 6.7, 13, R, 0.2, o, 0.3);
        P.telhado('quatro', 0.2, 0.3, 6.6, 4.1, 22, tl, null, 1);
        P.caixa(2.9, 1.9, 1.2, 1.2, 22, 16, pw, pw, pw);
        for (const s of [1, -1]) { P.janL(3.25, s > 0 ? 3.1 : 1.9, 27, 0.5, 6, '#efe6c8', s); P.janR(s > 0 ? 4.1 : 2.9, 2.25, 27, 0.5, 6, '#efe6c8', s); }
        P.telhado('quatro', 2.8, 1.8, 1.4, 1.4, 38, tl, null, 3);
        P.poste(3.5, 2.5, 46, 51, 0.06, '#8a8a8a');
        break;
      }
      case 'hotel': {
        const pw = '#6c4337';
        P.caixa(0.2, 0.2, 4.6, 3.6, 0, 29, pw, pw, pw);
        for (const z of [4, 13, 22]) { fileira(P, 'L', 0.4, 4.6, 3.8, z, R, cfg.luzFrac * 1.1, { passo: 0.6 }, 0.2); fileira(P, 'R', 0.4, 3.6, 4.8, z, R, cfg.luzFrac * 1.1, { passo: 0.6 }, 0.2); }
        P.janR(4.8, 1.6, 0, 0.5, 7, escuro);
        P.caixa(4.8, 1.3, 0.35, 1.1, 8, 1, '#5a1f1f', '#5a1f1f', '#5a1f1f');
        P.caixa(0.15, 0.15, 4.7, 3.7, 29, 2, shade(pw, 0.85), shade(pw, 0.85), '#3a2a25');
        P.caixa(4.85, 3.35, 0.12, 0.3, 14, 13, '#1e1a17', '#1e1a17', '#1e1a17');
        for (let i = 0; i < 5; i++) P.janR(4.97, 3.42, 15 + i * 2.4, 0.16, 1.2, '#f3d27a');
        break;
      }
      case 'bar': {
        const pw = '#4b3a2e';
        P.caixa(0.2, 0.2, 3.6, 2.6, 0, 12, pw, pw, pw);
        fileira(P, 'L', 0.5, 3.6, 2.8, 3, R, 0.9, { passo: 0.8, wu: 0.5, hz: 5 });
        fileira(P, 'R', 0.4, 2.5, 3.8, 3, R, 0.9, { passo: 0.8, wu: 0.5, hz: 5 });
        // toldo listrado inclinado
        for (let i = 0; i < 20; i++) {
          const v0 = 0.3 + i * 0.11; if (v0 > 2.6) break;
          const c = i & 1 ? '#8a7a62' : '#6a2424';
          P.g.quad(P.W(3.8, v0, 10), P.W(3.8, v0 + 0.11, 10), P.W(4.25, v0 + 0.11, 8), P.W(4.25, v0, 8), c, [0.4, 1, 0]);
        }
        P.telhado('v', 0.1, 0.1, 3.8, 2.8, 12, '#2f2a2c', pw);
        break;
      }
      case 'jornal': {
        const pw = '#5d4a42';
        P.caixa(0.2, 0.2, 2.6, 2.6, 0, 20, pw, pw, pw);
        for (const z of [4, 13]) { fileira(P, 'L', 0.4, 2.6, 2.8, z, R, 0.75, { passo: 0.55 }, 0.2); fileira(P, 'R', 0.4, 2.6, 2.8, z, R, 0.75, { passo: 0.55 }, 0.2); }
        P.telhado('quatro', 0.1, 0.1, 2.8, 2.8, 20, '#2f2f35', null, 1);
        P.caixa(0.6, 2.75, 1.6, 0.08, 21, 5, '#d8cfb4', '#d8cfb4', '#d8cfb4');
        for (let u = 0.75; u < 2.1; u += 0.25) P.janL(u, 2.83, 22.5, 0.125, 2, '#2a2622');
        break;
      }
      case 'cinema': {
        const pw = '#5a4858';
        P.caixa(0.2, 0.2, 3.6, 3.6, 0, 24, pw, pw, pw);
        fileira(P, 'R', 0.5, 3.5, 3.8, 15, R, 0.3, { passo: 0.7 }, 0.2);
        P.caixa(0.3, 3.8, 3.4, 0.5, 9, 3, '#2a2228', '#2a2228', '#3a3036');
        ex.cinema = [];
        for (let u = 0.45; u < 3.6; u += 0.25) ex.cinema.push(P.W(u, 4.32, 10.5));
        P.janL(1.6, 3.8, 0, 0.8, 8, '#c99a4a');
        P.janL(0.6, 3.8, 1, 0.4, 6, '#7a5a3a'); P.janL(2.9, 3.8, 1, 0.4, 6, '#3a5a6a');
        P.caixa(3.75, 3.65, 0.12, 0.3, 16, 18, '#211b20', '#211b20', '#211b20');
        for (let i = 0; i < 6; i++) P.janR(3.87, 3.72, 18 + i * 2.6, 0.16, 1.3, '#f0b9c9');
        P.telhado('quatro', 0.1, 0.1, 3.8, 3.8, 24, '#2b2830', null, 1);
        break;
      }
      case 'loja': {
        const cores = ['#6b2f2f', '#2f4d5b', '#5b5330'];
        const pw = PAREDES[(b.cor * 3 + 1) % PAREDES.length], tl = TELHAS[b.cor % TELHAS.length];
        const hz = b.d >= 2 ? 18 : 11;
        P.caixa(0.15, 0.15, b.w - 0.3, b.d - 0.3, 0, hz, pw, pw, pw);
        fileira(P, 'R', 0.3, b.d - 0.3, b.w - 0.15, 2, R, 0.45, { passo: 0.8, wu: 0.5, hz: 5 });
        fileira(P, 'L', 0.4, b.w - 0.3, b.d - 0.15, 2, R, 0.3, { passo: 0.9, wu: 0.4, hz: 5 });
        if (hz > 12) { fileira(P, 'R', 0.3, b.d - 0.3, b.w - 0.15, 11, R, 0.3, null, 0.15); fileira(P, 'L', 0.4, b.w - 0.3, b.d - 0.15, 11, R, 0.3, null, 0.15); }
        for (let i = 0; i < 30; i++) {
          const v0 = 0.25 + i * 0.12; if (v0 > b.d - 0.3) break;
          const c = i & 1 ? '#8c8270' : cores[b.cor];
          P.g.quad(P.W(b.w - 0.15, v0, 9), P.W(b.w - 0.15, v0 + 0.12, 9), P.W(b.w + 0.25, v0 + 0.12, 7.5), P.W(b.w + 0.25, v0, 7.5), c, [0.4, 1, 0]);
        }
        P.telhado(b.d >= 2 ? 'v' : 'quatro', 0.05, 0.05, b.w - 0.1, b.d - 0.1, hz, tl, pw);
        break;
      }
      case 'coreto': {
        P.cil(1.5, 1.5, 0, 2, 1.05, 1.05, 8, '#6a655c', '#7a756b', Math.PI / 8);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; P.poste(1.5 + Math.cos(a) * 0.9, 1.5 + Math.sin(a) * 0.9, 2, 12, 0.08, '#d9d2c2'); }
        P.cil(1.5, 1.5, 12, 13, 1.2, 1.2, 8, '#4f3434', null, Math.PI / 8);
        P.cil(1.5, 1.5, 13, 19, 1.2, 0, 8, '#4f3434', null, Math.PI / 8);
        P.poste(1.5, 1.5, 10, 12, 0.03, '#2a2a2e');
        P.poste(1.5, 1.5, 9.4, 10.2, 0.12, '#f2c46a');
        (ex.lampadas = ex.lampadas || []).push({ p: P.W(1.5, 1.5, 9.8), r: 2.2 });
        break;
      }
      case 'igreja': {
        const pw = '#76726a', tl = '#34363d';
        P.caixa(0.5, 2.0, 3.0, 4.8, 0, 19, pw, pw, pw);
        fileira(P, 'R', 2.4, 6.4, 3.5, 6, R, 0.4, { passo: 1.0, hz: 8, corAcesa: '#d49a4a' }, 0.5);
        P.telhado('v', 0.35, 1.9, 3.3, 5.0, 19, tl, pw, 2);
        P.faceL(1.7, 2.3, 6.8, 18, 24, '#2a2a2e'); P.faceL(1.78, 2.22, 6.8, 18.8, 23.2, '#c4783e');
        P.janL(1.7, 6.8, 0, 0.6, 9, '#21181a');
        P.caixa(1.1, 0.3, 1.8, 1.8, 0, 36, pw, pw, pw);
        for (const s of [1, -1]) { P.janL(1.7, s > 0 ? 2.1 : 0.3, 26, 0.5, 6, '#141418', s); P.janR(s > 0 ? 2.9 : 1.1, 0.9, 26, 0.5, 6, '#141418', s); }
        P.caixa(1.8, 0.9, 0.4, 0.4, 26.5, 3, '#8a6a3a', '#8a6a3a', '#8a6a3a');
        ex.sino = P.W(2.0, 1.1, 28);
        P.janL(1.8, 2.1, 12, 0.25, 6, cfg.cheia ? JAN_APAG : '#d49a4a');
        const zt = P.telhado('quatro', 1.0, 0.2, 2.0, 2.0, 36, tl, null, 6);
        P.poste(2.0, 1.2, zt, zt + 7, 0.07, '#a39f95');
        P.barra([1.75, 1.2, zt + 5.2], [2.25, 1.2, zt + 5.2], 0.07, '#a39f95');
        break;
      }
      case 'cabana': {
        const pw = '#4d3b2b';
        P.caixa(0.4, 0.4, 1.2, 1.2, 0, 8, pw, pw, pw);
        for (let u = 0.5; u < 1.6; u += 0.25) P.janL(u, 1.6, 0, 0.06, 8, '#3c2d21');
        P.janR(1.6, 0.7, 3, 0.25, 3, cfg.cheia ? JAN_APAG : JAN_ACESA);
        P.janL(1.1, 1.6, 0, 0.25, 6, '#1e1510');
        P.telhado('u', 0.3, 0.3, 1.4, 1.4, 8, '#3a2c24', pw);
        if (!cfg.cheia) { P.poste(0.95, 1.66, 5.6, 6.8, 0.1, '#ffb45a'); (ex.lampadas = ex.lampadas || []).push({ p: P.W(0.95, 1.72, 6.2), r: 1.6 }); }
        break;
      }
      case 'posto': {
        const pw = '#a29e94';
        P.caixa(0.3, 0.3, 2.4, 2.4, 0, 11, pw, pw, pw);
        fileira(P, 'L', 0.5, 2.5, 2.7, 3, R, 0.35, { passo: 0.6 }, 0.3);
        fileira(P, 'R', 0.5, 2.5, 2.7, 3, R, 0.35, { passo: 0.6 }, 0.3);
        P.janL(1.4, 2.7, 0, 0.3, 7, '#2a2a2c');
        P.telhado('quatro', 0.2, 0.2, 2.6, 2.6, 11, '#3a3d44', null, 1);
        P.caixa(1.95, 2.7, 0.5, 0.06, 6, 4.5, '#e6e1d4', '#e6e1d4', '#e6e1d4');
        P.janL(2.15, 2.77, 6.5, 0.1, 3.5, '#8a2a2a'); P.janL(2.03, 2.77, 7.7, 0.34, 1.1, '#8a2a2a');
        break;
      }
      case 'estacao': {
        const pw = '#7c6a58';
        P.caixa(0.3, 0.2, 5.4, 1.5, 0, 12, pw, pw, pw);
        fileira(P, 'L', 0.6, 5.5, 1.7, 3, R, 0.35, { passo: 0.7 }, 0.2);
        P.janL(2.7, 1.7, 0, 0.35, 7, escuro);
        P.telhado('u', 0.2, 0.1, 5.6, 1.7, 12, '#3a3034', pw);
        for (const u of [0.5, 2.0, 3.5, 5.0]) P.poste(u, 2.75, 0, 13, 0.08, '#3a3530');
        P.caixa(0.2, 1.7, 5.6, 1.2, 13, 1, '#3a322c', '#3a322c', '#4a3f37');
        P.caixa(2.85, 1.68, 0.32, 0.06, 8.5, 3, '#e8e0c8', '#e8e0c8', '#e8e0c8');
        break;
      }
      case 'radio': {
        // casinha quadrada de tábuas com o estúdio; mastro treliçado ao lado
        const pw = '#5c4a38', tab = '#4a3a2c';
        P.caixa(0.35, 0.35, 2.3, 2.3, 0, 13, pw, pw, pw);
        for (let u = 0.45; u < 2.6; u += 0.22) { P.janL(u, 2.65, 0, 0.05, 13, tab); P.janL(u, 0.35, 0, 0.05, 13, tab, -1); }
        for (let v = 0.45; v < 2.6; v += 0.22) { P.janR(2.65, v, 0, 0.05, 13, tab); P.janR(0.35, v, 0, 0.05, 13, tab, -1); }
        P.janL(0.6, 2.65, 5, 0.55, 4, '#e8b45a');
        P.janR(2.65, 0.8, 5, 0.4, 4, cfg.cheia ? '#c98a4a' : JAN_ACESA);
        P.janL(1.7, 2.65, 0, 0.3, 8, '#1e1510');
        P.caixa(1.6, 2.65, 0.5, 0.25, 0, 1, '#4a3a2c', '#4a3a2c', '#5a4836');
        if (!cfg.cheia) { P.poste(2.15, 2.7, 8.4, 9.8, 0.1, '#ffb45a'); (ex.lampadas = ex.lampadas || []).push({ p: P.W(2.15, 2.76, 9.1), r: 1.6 }); }
        // telhado de uma água, de zinco
        P.g.quad(P.W(0.2, 0.2, 15.5), P.W(2.8, 0.2, 15.5), P.W(2.8, 2.8, 13), P.W(0.2, 2.8, 13), '#555a62', [0, 1, 0.3]);
        P.g.quad(P.W(0.2, 0.2, 13), P.W(0.2, 0.2, 15.5), P.W(0.2, 2.8, 13), P.W(0.2, 2.8, 13), '#3d4046', [-1, 0, 0]);
        P.g.tri(P.W(0.2, 0.2, 13), P.W(0.2, 0.2, 15.5), P.W(0.2, 2.8, 13), '#3d4046', [-1, 0, 0]);
        P.g.tri(P.W(2.8, 0.2, 13), P.W(2.8, 0.2, 15.5), P.W(2.8, 2.8, 13), '#3d4046', [1, 0, 0]);
        P.g.quad(P.W(0.2, 0.2, 13), P.W(2.8, 0.2, 13), P.W(2.8, 0.2, 15.5), P.W(0.2, 0.2, 15.5), '#3d4046', [0, 0, -1]);
        // mastro
        const mu = 3.1, mv = 0.5, alt = 48, rr = 0.14;
        const pernas = [0, 1, 2].map(i => [mu + Math.cos(i * 2.094) * rr, mv + Math.sin(i * 2.094) * rr]);
        for (const [a, c] of pernas) P.barra([a, c, 0], [mu + (a - mu) * 0.4, mv + (c - mv) * 0.4, alt], 0.05, '#4a4f5a');
        for (let z = 3; z < alt; z += 3.2) {
          const k = 1 - 0.6 * z / alt;
          for (let i = 0; i < 3; i++) {
            const a = pernas[i], c = pernas[(i + 1) % 3];
            P.barra([mu + (a[0] - mu) * k, mv + (a[1] - mv) * k, z], [mu + (c[0] - mu) * k, mv + (c[1] - mv) * k, z], 0.035, '#4a4f5a');
          }
        }
        // estais e fio até o telhado
        for (const [du, dv] of [[1.6, -0.8], [-0.2, -1.5], [1.2, 1.6]]) P.barra([mu, mv, alt * 0.7], [mu + du, mv + dv, 0], 0.02, '#343841');
        P.barra([mu, mv, alt - 8], [1.4, 0.9, 15], 0.02, '#2c2f36');
        P.poste(mu, mv, alt, alt + 1.6, 0.13, '#5a1512');
        ex.radio = P.W(mu, mv, alt + 0.8);
        break;
      }
      case 'muro': {
        const pedra = '#6f6b63', lz = b.lados, hz = 7, t = 0.22;
        if (lz.n) P.caixa(0, 0, 1, t, 0, hz, pedra, pedra, '#837e75');
        if (lz.w) P.caixa(0, 0, t, 1, 0, hz, pedra, pedra, '#837e75');
        if (lz.s) P.caixa(0, 1 - t, 1, t, 0, hz, pedra, pedra, '#837e75');
        if (lz.e) P.caixa(1 - t, 0, t, 1, 0, hz, pedra, pedra, '#837e75');
        break;
      }
      case 'armazem': {
        const pw = b.cor ? '#6a4f40' : '#5a5e63', tl = b.cor ? '#3a3032' : '#3d4046';
        P.caixa(0.15, 0.15, b.w - 0.3, b.d - 0.3, 0, 15, pw, pw, pw);
        for (let u = 0.3; u < b.w - 0.2; u += 0.25) { P.janL(u, b.d - 0.15, 1, 0.06, 13, shade(pw, 0.75)); P.janL(u, 0.15, 1, 0.06, 13, shade(pw, 0.75), -1); }
        P.janL(1.2, b.d - 0.15, 0, 1.0, 11, '#2a2622');
        P.janR(b.w - 0.15, 0.6, 9, 0.3, 3, cfg.cheia ? JAN_APAG : JAN_ACESA);
        P.telhado('v', 0.05, 0.05, b.w - 0.1, b.d - 0.1, 15, tl, pw);
        break;
      }
      case 'obra': {
        P.caixa(0.2, 0.2, 2.6, 2.6, 0, 6, '#6e4636', '#6e4636', '#6e4636');
        const mad = '#7a5c3a', cantos = [[0.2, 0.2], [2.8, 0.2], [2.8, 2.8], [0.2, 2.8]];
        for (const [u, v] of cantos.concat([[1.5, 2.8], [2.8, 1.5], [0.2, 1.5], [1.5, 0.2]])) P.poste(u, v, 0, 22, 0.07, mad);
        for (const z of [12, 22]) for (let i = 0; i < 4; i++) P.barra([cantos[i][0], cantos[i][1], z], [cantos[(i + 1) % 4][0], cantos[(i + 1) % 4][1], z], 0.06, mad);
        P.barra([0.2, 2.8, 6], [1.5, 2.8, 22], 0.05, shade(mad, 0.8));
        P.barra([2.8, 2.8, 6], [2.8, 1.5, 22], 0.05, shade(mad, 0.8));
        P.caixa(1.9, 3.0, 0.6, 0.4, 0, 3, '#7a4a3a', '#7a4a3a', '#83533f');
        break;
      }
      case 'guindaste': {
        const ferro = '#47433e', ferr = '#7a5838';
        P.caixa(0.2, 0.2, 0.6, 0.6, 0, 4, ferro, ferro, ferro);
        const alt = 32;
        for (const [a, c] of [[0.38, 0.38], [0.62, 0.38], [0.62, 0.62], [0.38, 0.62]]) P.poste(a, c, 4, 4 + alt, 0.05, a > 0.5 ? ferr : ferro);
        for (let z = 6; z < 4 + alt; z += 3) P.caixa(0.36, 0.36, 0.28, 0.28, z, 0.4, ferro, ferro, ferro);
        const dir = b.lado ? [1, -1] : [-1, -1]; // braço para o mar
        const L = 3.0, n = Math.hypot(dir[0], dir[1]);
        const ponta = [0.5 + dir[0] / n * L, 0.5 + dir[1] / n * L, 4 + alt - 2];
        P.barra([0.5, 0.5, 4 + alt], ponta, 0.09, ferr);
        P.barra([0.5, 0.5, 4 + alt - 3], ponta, 0.05, ferro);
        const contra = [0.5 - dir[0] / n * 0.9, 0.5 - dir[1] / n * 0.9, 4 + alt];
        P.barra([0.5, 0.5, 4 + alt], contra, 0.08, ferro);
        P.caixa(contra[0] - 0.15, contra[1] - 0.15, 0.3, 0.3, 4 + alt - 3, 3, '#2a2a2c', '#2a2a2c', '#2a2a2c');
        P.barra(ponta, [ponta[0], ponta[1], ponta[2] - 13], 0.02, '#30302f');
        P.caixa(ponta[0] - 0.08, ponta[1] - 0.08, 0.16, 0.16, ponta[2] - 15, 2, '#6a6a6a', '#6a6a6a', '#6a6a6a');
        break;
      }
      case 'caixas': {
        const m = '#6a5034';
        P.caixa(0.1, 0.2, 0.6, 0.6, 0, 5, m, m, shade(m, 1.15));
        P.caixa(0.8, 0.2, 0.6, 0.6, 0, 5, shade(m, 0.92), shade(m, 0.92), shade(m, 1.1));
        P.caixa(0.45, 0.25, 0.6, 0.55, 5, 5, shade(m, 0.95), shade(m, 0.95), shade(m, 1.1));
        P.caixa(1.5, 0.3, 0.35, 0.35, 0, 5, '#4c4c52', '#4c4c52', '#5a5a60');
        break;
      }
      case 'madeira': {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) P.caixa(0.2, 0.15 + j * 0.25 + i * 0.12, 1.6, 0.22, i * 2, 2, '#8a6a48', '#6e5238', '#7a5c3e');
        break;
      }
      case 'navio': {
        const casco = '#2b2624';
        P.caixa(0.6, 0.2, 5.6, 1.6, -3, 10, casco, casco, '#5a4a3a');
        P.g.quad(P.W(0.6, 0.2, -3), P.W(0.6, 1.8, -3), P.W(0.0, 1.0, 5), P.W(0.0, 1.0, 5), casco, [-1, 0, 0]);
        P.g.tri(P.W(0.6, 0.2, -3), P.W(0.0, 1.0, 7), P.W(0.6, 0.2, 7), casco, [-0.6, 0, -1]);
        P.g.tri(P.W(0.6, 1.8, -3), P.W(0.0, 1.0, 7), P.W(0.6, 1.8, 7), casco, [-0.6, 0, 1]);
        P.g.tri(P.W(0.6, 0.2, -3), P.W(0.0, 1.0, 7), P.W(0.6, 1.8, -3), casco, [-1, 0, 0]);
        P.g.tri(P.W(0.6, 0.2, 7), P.W(0.0, 1.0, 7), P.W(0.6, 1.8, 7), '#5a4a3a', [0, 1, 0]);
        P.faceL(0.6, 6.2, 1.8, -1, 1.5, '#5a2a24'); P.faceL(0.6, 6.2, 0.2, -1, 1.5, '#5a2a24', -1);
        P.caixa(4.4, 0.5, 1.4, 1.0, 7, 7, '#9a958a', '#9a958a', '#a8a398');
        P.janL(4.6, 1.5, 10, 0.125, 2, cfg.cheia ? JAN_APAG : JAN_ACESA); P.janL(5.1, 1.5, 10, 0.125, 2, JAN_ACESA);
        P.janL(4.8, 0.5, 10, 0.125, 2, JAN_ACESA, -1);
        P.cil(3.75, 1.0, 7, 18, 0.26, 0.26, 8, i => (i & 1 ? '#242428' : '#1a1a1c'), '#111');
        P.cil(3.75, 1.0, 14, 16, 0.27, 0.27, 8, '#8a3a30');
        P.poste(1.5, 1.0, 7, 25, 0.07, '#3a3430');
        P.barra([1.5, 1.0, 25], [6.0, 1.0, 7], 0.02, '#33302c');
        P.barra([1.5, 1.0, 25], [0.1, 1.0, 7], 0.02, '#33302c');
        break;
      }
      case 'barco': {
        // barco de pesca: casco de tábuas pintado com faixa clara, piso e bancos por dentro, casinha do leme na popa,
        // mastro curto com a vela enrolada e um monte de rede verde no meio
        const cores = ['#6a4630', '#34506a', '#6e3028'], c = cores[b.cor || 0];
        const g = girado(P.g, 0.03);
        cascoBarco(g, { L: 0.96, B: 0.17, H: 0.13, D: 0.09, n: 12, cor: c, faixa: '#c8b88e', fundo: '#2c1c16', borda: '#2a2019', dentro: '#8a7050', esp: 0.022, bancos: [0.42, 0.62] });
        // casinha do leme
        g.caixa(-0.1, 0.06, -0.38, 0.1, 0.27, -0.16, { t: '#2c2622', x: '#d8cfb6', z: '#c8bea4' });
        g.caixa(-0.115, 0.27, -0.4, 0.115, 0.295, -0.14, { t: '#2e2a26', x: '#24201d', z: '#24201d' });
        g.quad([0.101, 0.19, -0.33], [0.101, 0.19, -0.22], [0.101, 0.24, -0.22], [0.101, 0.24, -0.33], '#1c2230', [1, 0, 0]);
        g.quad([-0.101, 0.19, -0.33], [-0.101, 0.19, -0.22], [-0.101, 0.24, -0.22], [-0.101, 0.24, -0.33], '#1c2230', [-1, 0, 0]);
        g.quad([-0.07, 0.19, -0.159], [0.07, 0.19, -0.159], [0.07, 0.24, -0.159], [-0.07, 0.24, -0.159], '#1c2230', [0, 0, 1]);
        // mastro com a retranca e a vela enrolada
        g.cilindro(0, 0.2, 0.06, 0.62, 0.014, 0.01, 6, '#4a3a2a');
        g.barra([0, 0.24, 0.2], [0, 0.22, -0.08], 0.014, '#4a3a2a');
        g.cilindro(0, 0.2, 0.25, 0.56, 0.024, 0.016, 6, '#cfc4a6');
        // rede amontoada e uma caixa de peixe
        g.cilindro(0, 0.04, 0.04, 0.1, 0.07, 0.04, 7, '#3e5a44', '#4a6a50');
        g.caixa(-0.05, 0.04, 0.09, 0.05, 0.09, 0.16, { t: '#7a6448', x: '#6a5438', z: '#6a5438' });
        // lampião na popa
        g.cilindro(0, -0.44, 0.17, 0.2, 0.012, 0.012, 5, '#c9a45a', '#c9a45a');
        break;
      }
      case 'estacas': {
        for (const [u, v] of [[0.5, 0.3], [0.5, 1.2], [0.2, 0.8]]) {
          P.poste(u, v, -6, 6, 0.1, '#3a2b1e');
          P.poste(u, v, 6, 6.6, 0.1, '#6a5238');
        }
        break;
      }
      case 'placa': {
        P.poste(0.5, 0.8, 0, 12, 0.05, '#2c2c30');
        P.caixa(0.3, 0.76, 0.4, 0.08, 11, 3, '#c9b46a', '#c9b46a', '#c9b46a');
        break;
      }
      case 'portao': {
        const pedra = '#75716a';
        if (b.sul) { // portão na parede de baixo (ao longo de u)
          P.caixa(0.0, 0.62, 0.3, 0.38, 0, 9, pedra, pedra, shade(pedra, 1.1));
          P.caixa(1.7, 0.62, 0.3, 0.38, 0, 9, pedra, pedra, shade(pedra, 1.1));
          for (let u = 0.38; u < 1.7; u += 0.18) P.poste(u, 0.85, 0, 8, 0.03, '#16161a');
          P.barra([0.3, 0.85, 7], [1.7, 0.85, 7], 0.03, '#16161a');
          P.barra([0.3, 0.85, 2], [1.7, 0.85, 2], 0.03, '#16161a');
          break;
        }
        P.caixa(0.1, 0.0, 0.5, 0.3, 0, 9, pedra, pedra, shade(pedra, 1.1));
        P.caixa(0.1, 1.7, 0.5, 0.3, 0, 9, pedra, pedra, shade(pedra, 1.1));
        for (let v = 0.38; v < 1.7; v += 0.18) P.poste(0.35, v, 0, 8, 0.03, '#16161a');
        P.barra([0.35, 0.3, 7], [0.35, 1.7, 7], 0.03, '#16161a');
        P.barra([0.35, 0.3, 2], [0.35, 1.7, 2], 0.03, '#16161a');
        break;
      }
      case 'banco': {
        P.caixa(0.2, 0.4, 0.7, 0.2, 2.5, 0.8, '#5a4430', '#5a4430', '#6a5038');
        P.caixa(0.2, 0.55, 0.7, 0.05, 3, 3, '#5a4430', '#5a4430', '#6a5038');
        P.poste(0.25, 0.5, 0, 2.5, 0.05, '#2a2a2e'); P.poste(0.85, 0.5, 0, 2.5, 0.05, '#2a2a2e');
        break;
      }
    }
  }

  // =====================================================================
  // ÁRVORES E DETALHES
  // =====================================================================
  function arvore(g, k, n, x, y, z, s) {
    if (k === 'pinheiro') {
      const hh = (15 + (n % 4) * 2) * K;
      const cores = ['#18281f', '#22382b', '#1c3024'];
      g.caixa(x - 0.07, y - 0.1, z - 0.07, x + 0.07, y + 0.35, z + 0.07, { t: '#2a2019', x: '#2a2019' });
      for (let i = 0; i < 3; i++) {
        const y0 = y + 0.25 + i * hh * 0.24, y1 = y0 + hh * 0.46;
        const r0 = (0.56 - i * 0.13) * s;
        g.cilindro(x, z, y0, y1, r0, 0.0, 6, f => cores[(f + i) % 3], null, i * 0.5);
      }
    } else if (k === 'copa') {
      const cores = ['#1d3326', '#294633', '#223c2c'];
      g.caixa(x - 0.08, y - 0.1, z - 0.08, x + 0.08, y + 0.6, z + 0.08, { t: '#2c2219', x: '#2c2219' });
      const r = (0.5 + (n % 2) * 0.08) * s;
      const cy = y + 0.6 + r * 0.8;
      g.caixa(x - r, cy - r * 0.75, z - r, x + r, cy + r * 0.75, z + r, { t: cores[1], x: cores[0], z: cores[2], b: '#142219' });
      const o = (hash(n, 3, 9) - 0.5) * r;
      g.caixa(x - r * 0.65 + o, cy + r * 0.3, z - r * 0.6 - o * 0.5, x + r * 0.6 + o, cy + r * 1.15, z + r * 0.65 - o * 0.5, { t: '#375a42', x: cores[1], z: cores[0] });
    } else { // cipreste
      const hh = (15 + n * 2) * K;
      const cores = ['#16261d', '#213628', '#0f1a14'];
      g.caixa(x - 0.05, y - 0.1, z - 0.05, x + 0.05, y + 0.25, z + 0.05, { t: '#251c16', x: '#251c16' });
      g.cilindro(x, z, y + 0.2, y + 0.2 + hh * 0.35, 0.1, 0.27, 6, f => cores[f % 3], null);
      g.cilindro(x, z, y + 0.2 + hh * 0.35, y + 0.2 + hh, 0.27, 0.0, 6, f => cores[f % 3], null);
    }
  }

  function construirDetalhes(mundo, g, e, cfg, ex) {
    const { lista, T } = mundo;
    const H = (u, v) => alturaEm(mundo, u, v);
    // árvores: só a lista; a cena desenha cada tipo como instâncias (muito mais leve)
    ex.arvores = [];
    for (const t of lista) {
      if (!t.arv || t.agua) continue;
      const x = t.x + 0.5 + (t.arv.dx || 0) / 16, z = t.y + 0.5 + (t.arv.dy || 0) / 8;
      // nada de árvore na frente das bocas dos túneis: a entrada fica livre para ver o trem entrar
      const TN = mundo.tuneis;
      if (TN && Math.abs(z - 108) < 5.6 && ((x > TN.oeste - 0.2 && x < TN.oeste + 8) || (x > TN.leste - 8 && x < TN.leste + 0.2))) continue;
      const s = 0.9 + hash(t.x, t.y, 341) * 0.25;
      const n = t.arv.n || 0;
      const sy = t.arv.k === 'copa' ? s * (1 + (n % 2) * 0.12) : s * (t.arv.k === 'pinheiro' ? (15 + (n % 4) * 2) / 18 : (15 + n * 2) / 19);
      ex.arvores.push({ k: t.arv.k, x, y: H(x, z), z, s, sy, giro: hash(t.x, t.y, 342) * 6.28, tom: 0.85 + hash(t.x, t.y, 343) * 0.3, tile: t.i });
    }
    // túmulos do adro
    for (const t of lista) {
      if (t.tumulo === undefined) continue;
      g.dono = DONO_TILE + t.i;
      const x = t.x + 0.5 + (hash(t.x, t.y, 351) - 0.5) * 0.3, z = t.y + 0.5 + (hash(t.x, t.y, 352) - 0.5) * 0.3, y = H(x, z);
      const pedra = hash(t.x, t.y, 353) < 0.5 ? '#8a867c' : '#7a766e';
      if (t.tumulo === 0) g.caixa(x - 0.16, y, z - 0.05, x + 0.16, y + 0.36, z + 0.05, { t: pedra, x: shade(pedra, 0.85), z: pedra });
      else if (t.tumulo === 1) {
        g.caixa(x - 0.04, y, z - 0.04, x + 0.04, y + 0.48, z + 0.04, { t: pedra, x: pedra });
        g.caixa(x - 0.15, y + 0.3, z - 0.04, x + 0.15, y + 0.38, z + 0.04, { t: pedra, x: pedra });
      } else g.caixa(x - 0.18, y, z - 0.3, x + 0.18, y + 0.1, z + 0.3, { t: pedra, x: shade(pedra, 0.8) });
    }
    // trilhos e dormentes
    g.dono = -1;
    for (const t of lista) {
      if (!t.trilho || t.y !== 107) continue;
      g.dono = DONO_TILE + t.i;
      const x0 = t.x, x1 = t.x + 1;
      for (let k = 0; k < 2; k++) {
        const xs = x0 + 0.25 + k * 0.5, y = H(xs, 108);
        g.caixa(xs - 0.09, y, 107.45, xs + 0.09, y + 0.05, 108.55, { t: '#3a2b20', x: '#2a1f17' });
      }
      for (const zr of [107.72, 108.28]) g.barra([x0, H(x0 + 0.01, zr) + 0.09, zr], [x1, H(x1 - 0.01, zr) + 0.09, zr], 0.06, '#6a6a70');
    }
    // passagem de nível: cruz de santo andré dos dois lados da ferrovia
    g.dono = -1;
    for (const c of mundo.cruzamentos || []) {
      const du = Math.cos(c.ang), dv = Math.sin(c.ang), k = 2.1 / Math.max(0.3, Math.abs(dv));
      const nu = -dv, nv = du;
      for (const sg of [1, -1]) {
        const pu = c.u + du * k * sg + nu * 1.35 * sg, pv = c.v + dv * k * sg + nv * 1.35 * sg;
        const y = H(pu, pv);
        g.caixa(pu - 0.035, y, pv - 0.035, pu + 0.035, y + 1.15, pv + 0.035, { t: '#d8d3c6', x: '#bdb8ac' });
        for (const s2 of [1, -1]) g.barra([pu - nu * 0.34 * s2, y + 0.72, pv - nv * 0.34 * s2], [pu + nu * 0.34 * s2, y + 1.18, pv + nv * 0.34 * s2], 0.05, s2 > 0 ? '#e2ddd0' : '#9b2f2a');
      }
    }
    // bocas de túnel: a ferrovia entra no morro nas duas pontas
    if (mundo.tuneis) {
      const pedra = { t: '#5f5b55', x: '#54504b', z: '#4a4743' };
      const anel = { t: '#7b766d', x: '#6d6961', z: '#66625a' };
      const escuro = { t: '#121316', x: '#0b0c0f', z: '#0b0c0f' };
      for (const [pu, sg] of [[mundo.tuneis.oeste, 1], [mundo.tuneis.leste, -1]]) {
        const tt = mundo.T(sg > 0 ? pu : pu - 1, 107);
        g.dono = tt ? DONO_TILE + tt.i : -1;
        const f = pu + sg * 0.15, tras = f - sg * 0.7, y0 = H(pu + sg * 0.5, 108) - 0.05;
        g.caixa(tras, y0, 106.2, f, y0 + 1.95, 109.8, pedra);                       // paredão
        g.caixa(tras, y0 + 1.95, 106.0, f + sg * 0.08, y0 + 2.1, 110.0, anel);      // beiral
        for (const [a, b] of [[106.0, 106.45], [109.55, 110.0]]) g.caixa(f, y0, a, f + sg * 0.12, y0 + 1.95, b, pedra); // contrafortes
        for (const [a, b, h] of [[106.6, 109.4, 1.62], [106.85, 109.15, 1.76], [107.2, 108.8, 1.86]]) g.caixa(f, y0, a, f + sg * 0.05, y0 + h, b, anel); // arco de pedra
        for (const [a, b, h] of [[106.8, 109.2, 1.38], [107.05, 108.95, 1.52], [107.4, 108.6, 1.63]]) g.caixa(f, y0, a, f + sg * 0.07, y0 + h, b, escuro); // boca escura, larga para o trem
      }
      g.dono = -1;
    }
    // areia por baixo do píer, na altura da areia dos lados
    for (const t of lista) {
      if (!t.pier || !t.praia) continue;
      const W = T(t.x - 1, t.y), E = T(t.x + 1, t.y), base = 0.12;
      const w0 = W && W.praia && !W.pier ? W.cn[1] : base, w3 = W && W.praia && !W.pier ? W.cn[2] : base;
      const e1 = E && E.praia && !E.pier ? E.cn[0] : base, e2 = E && E.praia && !E.pier ? E.cn[3] : base;
      g.dono = DONO_TILE + t.i;
      const x = t.x, z = t.y, cor = shade(PAL.areia, 0.8);
      g.tri([x, w0, z], [x + 1, e1, z], [x + 1, e2, z + 1], cor, [0, 1, 0]);
      g.tri([x, w0, z], [x + 1, e2, z + 1], [x, w3, z + 1], cor, [0, 1, 0]);
    }
    // estacas do píer e da doca nova
    for (const t of lista) {
      if (!(t.pier || t.tipo === 'caisNovo')) continue;
      g.dono = DONO_TILE + t.i;
      const y = t.cn[0];
      for (const [a, b] of [[0.1, 0.1], [0.9, 0.9]]) if (((t.x + t.y) & 1) === 0 || a < 0.5) g.caixa(t.x + a - 0.06, -0.9, t.y + b - 0.06, t.x + a + 0.06, y - 0.15, t.y + b + 0.06, { t: '#3a2b1e', x: '#3a2b1e' });
    }
    // pedras soltas no pé dos penhascos e na praia
    for (const t of lista) {
      if (!t.agua) {
        if (t.pedraPraia) {
          g.dono = DONO_TILE + t.i;
          const y = t.cn[0];
          const r = 0.25 + hash(t.x, t.y, 361) * 0.25, ox = (hash(t.x, t.y, 362) - 0.5) * 0.4, oz = (hash(t.x, t.y, 363) - 0.5) * 0.4;
          const c = ROCHA[Math.floor(hash(t.x, t.y, 364) * 5)];
          g.caixa(t.x + 0.5 + ox - r, y - 0.05, t.y + 0.5 + oz - r, t.x + 0.5 + ox + r, y + r * 0.9, t.y + 0.5 + oz + r * 0.8, { t: shade(c, 1.1), x: c, z: shade(c, 0.9) });
        }
        continue;
      }
      if (t.prof > 30) continue;
      let alto = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = T(t.x + dx, t.y + dy); if (n && !n.agua && !n.praia && !n.cais && !n.pier) alto = Math.max(alto, n.h3); }
      if (alto < 2) continue;
      const q = hash(t.x, t.y, 365);
      if (q > 0.55) continue;
      t.pedraMar = true; // o mar faz espuma em volta
      g.dono = DONO_TILE + t.i;
      const nPed = 1 + Math.floor(hash(t.x, t.y, 366) * 2);
      if (alto >= 6 && hash(t.x, t.y, 375) < 0.45) {
        // pedaço do penhasco que caiu ou ficou de pé no mar
        const c = ROCHA[Math.floor(hash(t.x, t.y, 376) * 5)];
        const topo = Yh(alto) * (0.2 + hash(t.x, t.y, 377) * 0.5);
        const r = 0.3 + hash(t.x, t.y, 378) * 0.25, ox = (hash(t.x, t.y, 379) - 0.5) * 0.4, oz = (hash(t.x, t.y, 380) - 0.5) * 0.4;
        g.caixa(t.x + 0.5 + ox - r, -0.8, t.y + 0.5 + oz - r, t.x + 0.5 + ox + r, topo, t.y + 0.5 + oz + r, { t: shade(c, 1.1), x: c, z: shade(c, 0.88) });
        g.caixa(t.x + 0.5 + ox - r * 0.6, topo, t.y + 0.5 + oz - r * 0.5, t.x + 0.5 + ox + r * 0.4, topo + 0.35 + r, t.y + 0.5 + oz + r * 0.6, { t: shade(c, 1.15), x: shade(c, 0.95), z: shade(c, 0.85) });
      }
      for (let i = 0; i < nPed; i++) {
        const r = 0.18 + hash(t.x + i, t.y, 367) * 0.32;
        const ox = (hash(t.x, t.y + i, 368) - 0.5) * 0.7, oz = (hash(t.x + i, t.y + i, 369) - 0.5) * 0.7;
        const top = -0.1 + r * (0.6 + hash(t.x, t.y, 370 + i) * 1.4);
        const c = ROCHA[Math.floor(hash(t.x + i, t.y, 371) * 5)];
        g.caixa(t.x + 0.5 + ox - r, -0.6, t.y + 0.5 + oz - r * 0.8, t.x + 0.5 + ox + r, top, t.y + 0.5 + oz + r * 0.9, { t: shade(c, 1.12), x: c, z: shade(c, 0.88) });
      }
    }
    // postes a gás
    ex.postes = [];
    g.dono = -1;
    for (const pz of mundo.postes) {
      const y = H(pz.u, pz.v);
      const q = M.proj(pz.u, pz.v);
      const marinho = q.y - pz.h * M.HS - mundo.coastY(q.x) < 85;
      const aceso = !((cfg.cheia || cfg.nova) && marinho);
      g.caixa(pz.u - 0.03, y, pz.v - 0.03, pz.u + 0.03, y + 1.0, pz.v + 0.03, { t: '#2a2a2e', x: '#2a2a2e' });
      g.caixa(pz.u - 0.09, y + 1.0, pz.v - 0.09, pz.u + 0.09, y + 1.04, pz.v + 0.09, { t: '#2a2a2e', x: '#2a2a2e' });
      const alvo = aceso ? e : g;
      alvo.caixa(pz.u - 0.07, y + 1.04, pz.v - 0.07, pz.u + 0.07, y + 1.2, pz.v + 0.07, { t: aceso ? '#f6cf7a' : '#1d222c', x: aceso ? '#f6cf7a' : '#1d222c' });
      g.caixa(pz.u - 0.09, y + 1.2, pz.v - 0.09, pz.u + 0.09, y + 1.25, pz.v + 0.09, { t: '#2a2a2e', x: '#2a2a2e' });
      if (aceso) ex.postes.push({ p: [pz.u, y + 1.12, pz.v], fase: hash(pz.u * 10 | 0, pz.v * 10 | 0, 4) * 6 });
    }
  }

  // =====================================================================
  // MONTAGEM
  // =====================================================================
  function construir(mundo, cfg) {
    prepararTerreno(mundo);
    const g = new Geo(), e = new Geo(), ex = {};
    construirTerreno(mundo, g);
    const lim = [];
    mundo.predios.forEach((b, i) => {
      g.dono = i; e.dono = i;
      g.lim = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; e.lim = g.lim;
      const y0 = b.naAgua ? 0 : Yh(b.h);
      if (b.tipo === 'barco') {
        // cada barco tem a própria peça, para poder sair para o mar de manhã e voltar à tarde
        const bg = new Geo(); bg.dono = i; bg.lim = g.lim;
        const P = new Pintor(bg, bg, -0.6, 0, -0.5, ex);
        predio(P, b, cfg, M.rng(b.seed * 7 + 3));
        (ex.barcos = ex.barcos || []).push({ geo: bg, i, tx: b.tx + 0.6, ty: b.ty + 0.5, y: y0 });
        lim[i] = [b.tx, y0, b.ty, b.tx + 1, y0 + 0.6, b.ty + 1]; g.lim = null; e.lim = null;
        return;
      }
      const P = new Pintor(g, e, b.tx, y0, b.ty, ex);
      ex.lugarAtual = b.place;
      P.fila = [];
      predio(P, b, cfg, M.rng(b.seed * 7 + 3));
      P.descarregar();
      ex.lugarAtual = null;
      lim[i] = g.lim; g.lim = null; e.lim = null;
    });
    construirDetalhes(mundo, g, e, cfg, ex);
    g.dono = -1; e.dono = -1;
    return { g, e, ex, lim };
  }

  // ---------- trem: uma malha por tipo de vagão, em coordenadas locais ----------
  // x = largura, y = altura acima do trilho, z = comprimento (frente em +z). O vagão ocupa z de -0.8 a 0.8.
  // base: o vagão; luz: janelas acesas (só à noite); porta: a porta de correr do lado da plataforma (+x)
  function trens() {
    const tubo = (g, cy, r, z0, z1, n, col, tampa, cx) => {
      cx = cx || 0;
      const pts = [];
      for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      for (let i = 0; i < n; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
        g.quad([cx + ax, cy + ay, z0], [cx + bx, cy + by, z0], [cx + bx, cy + by, z1], [cx + ax, cy + ay, z1], col, [ax + bx, ay + by, 0]);
      }
      if (tampa) for (const [z, d] of [[z0, -1], [z1, 1]]) for (let i = 0; i < n; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
        g.tri([cx, cy, z], [cx + ax, cy + ay, z], [cx + bx, cy + by, z], tampa, [0, 0, d]);
      }
    };
    const C = (t, x, z, b) => ({ t, x: x || t, z: z || x || t, b });
    const ferro = '#1b1b1e', roda = '#141416', aro = '#3c3c40', engate = '#2a2a2c';
    // rodas e truques (pares de rodas) nas duas pontas, chassi e engates
    function chassi(g, z0, z1, cor, truques) {
      g.caixa(-0.29, 0.14, z0, 0.29, 0.21, z1, C(cor || ferro));
      g.caixa(-0.05, 0.12, z1, 0.05, 0.19, z1 + 0.1, C(engate));
      g.caixa(-0.05, 0.12, z0 - 0.1, 0.05, 0.19, z0, C(engate));
      for (const zc of truques || [z0 + 0.32, z1 - 0.32]) {
        g.caixa(-0.27, 0.06, zc - 0.24, 0.27, 0.14, zc + 0.24, C('#222225'));
        for (const dz of [-0.13, 0.13]) for (const sx of [-1, 1]) {
          g.caixa(sx * 0.27, 0.0, zc + dz - 0.08, sx * 0.32, 0.17, zc + dz + 0.08, C(aro, roda, roda));
          g.caixa(sx * 0.32, 0.06, zc + dz - 0.03, sx * 0.335, 0.11, zc + dz + 0.03, C(aro));
        }
      }
    }
    // janelas dos dois lados; as acesas vão para a malha de luz, um fio para fora da parede
    function janelasLado(g, luz, xs, y0, y1, zs, w, escura) {
      for (const sx of xs) for (const z of zs) {
        const x = sx * xs.parede;
        g.quad([x + sx * 0.004, y0, z - w / 2], [x + sx * 0.004, y0, z + w / 2], [x + sx * 0.004, y1, z + w / 2], [x + sx * 0.004, y1, z - w / 2], escura, [sx, 0, 0]);
        if (luz) luz.quad([x + sx * 0.008, y0 + 0.01, z - w / 2 + 0.01], [x + sx * 0.008, y0 + 0.01, z + w / 2 - 0.01], [x + sx * 0.008, y1 - 0.01, z + w / 2 - 0.01], [x + sx * 0.008, y1 - 0.01, z - w / 2 + 0.01], '#f2c46a', [sx, 0, 0]);
      }
    }
    const lados = (parede) => { const a = [-1, 1]; a.parede = parede; return a; };
    const out = {};

    // locomotiva a vapor: caldeira comprida, caixa de fumaça na frente, chaminé, domos, cabine atrás e limpa-trilhos
    {
      const g = new Geo(), luz = new Geo();
      const preto = '#1f1f23', vermelho = '#7a2620', latao = '#a8873a';
      g.caixa(-0.27, 0.14, -0.8, 0.27, 0.22, 0.74, C(vermelho, '#5e1d18'));
      // rodas motrizes grandes com aro vermelho, e a biela que liga as três
      for (const z of [-0.3, 0.02, 0.34]) for (const sx of [-1, 1]) {
        g.caixa(sx * 0.25, 0.0, z - 0.13, sx * 0.31, 0.27, z + 0.13, C('#5e1d18', roda, roda));
        g.caixa(sx * 0.31, 0.1, z - 0.03, sx * 0.325, 0.17, z + 0.03, C(latao));
      }
      for (const sx of [-1, 1]) g.barra([sx * 0.335, 0.135, -0.33], [sx * 0.335, 0.135, 0.37], 0.03, '#a9a9ad');
      // rodinhas da frente
      for (const sx of [-1, 1]) g.caixa(sx * 0.24, 0.0, 0.56, sx * 0.3, 0.15, 0.7, C(aro, roda, roda));
      // caldeira e caixa de fumaça
      tubo(g, 0.43, 0.2, -0.26, 0.6, 10, preto);
      tubo(g, 0.43, 0.212, 0.6, 0.76, 10, '#151517', '#2b2b30');
      for (const z of [-0.05, 0.25, 0.55]) tubo(g, 0.43, 0.207, z, z + 0.025, 10, latao);
      // porta redonda da caixa de fumaça com o farol em cima
      g.caixa(-0.1, 0.33, 0.76, 0.1, 0.53, 0.775, C('#26262b'));
      g.caixa(-0.06, 0.6, 0.66, 0.06, 0.7, 0.78, C('#3a3a3e', '#2c2c30', '#f4e3a6'));
      luz.quad([-0.045, 0.615, 0.785], [0.045, 0.615, 0.785], [0.045, 0.69, 0.785], [-0.045, 0.69, 0.785], '#fff0c0', [0, 0, 1]);
      // chaminé, domos de vapor e de areia, apito
      g.cilindro(0, 0.66, 0.6, 0.84, 0.055, 0.075, 8, '#141416', '#0a0a0c');
      g.cilindro(0, 0.66, 0.83, 0.87, 0.09, 0.09, 8, '#1c1c1f', '#060607');
      g.cilindro(0, 0.3, 0.6, 0.71, 0.075, 0.06, 8, latao, latao);
      g.cilindro(0, 0.02, 0.6, 0.69, 0.07, 0.055, 8, preto, '#2b2b30');
      g.cilindro(0, -0.15, 0.6, 0.72, 0.015, 0.015, 4, latao, latao);
      // corrimão e estribos ao longo da caldeira
      for (const sx of [-1, 1]) g.barra([sx * 0.215, 0.55, -0.2], [sx * 0.215, 0.55, 0.6], 0.015, '#a9a9ad');
      for (const sx of [-1, 1]) g.caixa(sx * 0.2, 0.22, -0.24, sx * 0.3, 0.245, 0.62, C('#2c2c30'));
      // cabine
      const cab = '#2b2c30';
      g.caixa(-0.3, 0.22, -0.8, 0.3, 0.8, -0.3, C(cab, '#25262a', '#25262a'));
      g.caixa(-0.34, 0.8, -0.86, 0.34, 0.85, -0.24, C('#131315', '#1a1a1c', '#1a1a1c'));
      janelasLado(g, luz, lados(0.3), 0.54, 0.7, [-0.55], 0.18, '#11151c');
      for (const sx of [-0.17, 0.17]) {
        g.quad([sx - 0.07, 0.6, -0.297], [sx + 0.07, 0.6, -0.297], [sx + 0.07, 0.72, -0.297], [sx - 0.07, 0.72, -0.297], '#11151c', [0, 0, 1]);
        luz.quad([sx - 0.06, 0.61, -0.293], [sx + 0.06, 0.61, -0.293], [sx + 0.06, 0.71, -0.293], [sx - 0.06, 0.71, -0.293], '#f2c46a', [0, 0, 1]);
      }
      // brasa da fornalha por baixo da cabine
      luz.quad([-0.12, 0.17, -0.801], [0.12, 0.17, -0.801], [0.12, 0.21, -0.801], [-0.12, 0.21, -0.801], '#ff8a3a', [0, 0, -1]);
      // para-choque e limpa-trilhos em cunha
      g.caixa(-0.3, 0.13, 0.74, 0.3, 0.25, 0.8, C(vermelho));
      for (const sx of [-0.2, 0.2]) g.caixa(sx - 0.04, 0.15, 0.8, sx + 0.04, 0.21, 0.86, C('#9a9aa0'));
      g.quad([-0.29, 0.02, 0.98], [0.29, 0.02, 0.98], [0.29, 0.14, 0.8], [-0.29, 0.14, 0.8], '#6b241f', [0, 1, 1]);
      g.tri([0.29, 0.02, 0.8], [0.29, 0.02, 0.98], [0.29, 0.14, 0.8], '#4e1a16', [1, 0, 0]);
      g.tri([-0.29, 0.02, 0.8], [-0.29, 0.02, 0.98], [-0.29, 0.14, 0.8], '#4e1a16', [-1, 0, 0]);
      for (const x of [-0.18, -0.06, 0.06, 0.18]) g.barra([x, 0.03, 0.96], [x, 0.135, 0.81], 0.02, '#8a2b24');
      out.loco = { g, luz };
    }
    // tênder com carvão
    {
      const g = new Geo();
      chassi(g, -0.62, 0.62);
      g.caixa(-0.29, 0.21, -0.62, 0.29, 0.58, 0.62, C('#1f1f23', '#26272b', '#26272b'));
      g.caixa(-0.3, 0.56, -0.63, 0.3, 0.6, 0.63, C('#323238'));
      for (let i = 0; i < 9; i++) {
        const z = -0.5 + (i % 3) * 0.4 + ((i * 37) % 7) * 0.01, x = -0.17 + Math.floor(i / 3) * 0.17;
        g.caixa(x - 0.1, 0.56, z - 0.16, x + 0.1, 0.65 + ((i * 13) % 5) * 0.012, z + 0.16, C('#0d0d0f', '#121214', '#121214'));
      }
      out.tender = { g };
    }
    // carro de passageiros: janelas dos dois lados, teto com lanternim, plataformas nas pontas
    function carro(cor, faixa) {
      const g = new Geo(), luz = new Geo(), portaF = new Geo(), portaT = new Geo();
      chassi(g, -0.8, 0.8);
      g.caixa(-0.3, 0.21, -0.68, 0.3, 0.72, 0.68, C(cor, shade(cor, 0.85), shade(cor, 0.8)));
      g.caixa(-0.305, 0.3, -0.68, 0.305, 0.34, 0.68, C(faixa));
      g.caixa(-0.305, 0.64, -0.68, 0.305, 0.66, 0.68, C(faixa));
      janelasLado(g, luz, lados(0.3), 0.43, 0.6, [-0.36, -0.16, 0.04, 0.24, 0.44], 0.13, '#141a24');
      // vão das portas (dos dois lados, perto das pontas) e a porta de correr do lado da plataforma
      for (const sx of [-1, 1]) for (const zc of [-0.56, 0.56]) {
        const x = sx * 0.304;
        g.quad([x, 0.22, zc - 0.07], [x, 0.22, zc + 0.07], [x, 0.68, zc + 0.07], [x, 0.68, zc - 0.07], '#0c0b0a', [sx, 0, 0]);
        if (sx > 0) (zc > 0 ? portaF : portaT).caixa(0.302, 0.22, zc - 0.075, 0.322, 0.685, zc + 0.075, C(shade(cor, 1.08), shade(cor, 0.92)));
        else g.caixa(-0.322, 0.22, zc - 0.075, -0.302, 0.685, zc + 0.075, C(shade(cor, 1.08), shade(cor, 0.92)));
      }
      // teto arredondado em degraus e lanternim
      g.caixa(-0.33, 0.72, -0.74, 0.33, 0.76, 0.74, C('#2b2b2f', '#232327', '#232327'));
      g.caixa(-0.26, 0.76, -0.72, 0.26, 0.79, 0.72, C('#2f2f33'));
      g.caixa(-0.13, 0.79, -0.62, 0.13, 0.84, 0.62, C('#29292d', '#1e1e22', '#1e1e22'));
      // plataforminhas com grade nas pontas
      for (const z of [-0.76, 0.76]) {
        g.caixa(-0.29, 0.2, z - 0.06, 0.29, 0.23, z + 0.06, C('#2a2a2c'));
        for (const sx of [-1, 1]) g.barra([sx * 0.28, 0.23, z], [sx * 0.28, 0.42, z], 0.02, '#4a4a4f');
        g.barra([-0.28, 0.42, z + Math.sign(z) * 0.05], [0.28, 0.42, z + Math.sign(z) * 0.05], 0.02, '#4a4a4f');
      }
      return { g, luz, portaF, portaT };
    }
    out.carroVerde = carro('#2f4a3a', '#b59a52');
    out.carroVinho = carro('#5a2a26', '#b59a52');
    // vagão fechado de tábuas, com nervuras e porta de correr no meio
    {
      const g = new Geo(), cor = '#6b3326';
      chassi(g, -0.8, 0.8);
      g.caixa(-0.3, 0.21, -0.78, 0.3, 0.78, 0.78, C('#4a241c', cor, shade(cor, 0.85)));
      for (let z = -0.7; z <= 0.71; z += 0.2) for (const sx of [-1, 1]) if (Math.abs(z) > 0.25) g.caixa(sx * 0.3, 0.21, z - 0.015, sx * 0.312, 0.78, z + 0.015, C('#4f261d'));
      for (const sx of [-1, 1]) {
        g.caixa(sx * 0.3, 0.22, -0.22, sx * 0.315, 0.74, 0.22, C('#5a2b21'));
        g.barra([sx * 0.318, 0.24, -0.2], [sx * 0.318, 0.72, 0.2], 0.02, '#3e1d17');
        g.barra([sx * 0.318, 0.24, 0.2], [sx * 0.318, 0.72, -0.2], 0.02, '#3e1d17');
        g.caixa(sx * 0.3, 0.75, -0.26, sx * 0.325, 0.77, 0.26, C('#222'));
      }
      g.caixa(-0.33, 0.78, -0.81, 0.33, 0.81, 0.81, C('#3a2a24', '#2c201b', '#2c201b'));
      g.caixa(-0.06, 0.81, -0.78, 0.06, 0.83, 0.78, C('#5a4a3a'));
      out.fechado = { g };
    }
    // gôndola baixa com carvão
    {
      const g = new Geo(), cor = '#3c3c40';
      chassi(g, -0.8, 0.8);
      g.caixa(-0.3, 0.21, -0.78, 0.3, 0.5, 0.78, C('#2a2a2e', cor, shade(cor, 0.9)));
      for (let z = -0.6; z <= 0.61; z += 0.3) for (const sx of [-1, 1]) g.caixa(sx * 0.3, 0.21, z - 0.02, sx * 0.315, 0.5, z + 0.02, C('#2e2e32'));
      for (let i = 0; i < 12; i++) {
        const z = -0.62 + (i % 4) * 0.41, x = -0.15 + Math.floor(i / 4) * 0.15;
        g.caixa(x - 0.09, 0.44, z - 0.14, x + 0.09, 0.54 + ((i * 7) % 5) * 0.01, z + 0.14, C('#0d0d0f', '#141416', '#141416'));
      }
      out.gondola = { g };
    }
    // vagão-tanque
    {
      const g = new Geo();
      chassi(g, -0.78, 0.78);
      tubo(g, 0.47, 0.24, -0.74, 0.74, 12, '#1c1c1f', '#26262a');
      for (const z of [-0.45, 0.45]) tubo(g, 0.47, 0.245, z, z + 0.025, 12, '#2c2c30');
      g.cilindro(0, 0, 0.66, 0.78, 0.09, 0.09, 8, '#26262a', '#3a3a3e');
      g.caixa(-0.1, 0.21, -0.06, 0.1, 0.25, 0.06, C('#26262a'));
      for (const sx of [-1, 1]) g.barra([sx * 0.25, 0.22, 0.05], [sx * 0.25, 0.62, 0.05], 0.02, '#55555a');
      out.tanque = { g };
    }
    // prancha com toras amarradas
    {
      const g = new Geo();
      chassi(g, -0.8, 0.8);
      g.caixa(-0.31, 0.21, -0.8, 0.31, 0.26, 0.8, C('#5a4630', '#4a3a28', '#4a3a28'));
      for (const [x, y, r] of [[-0.18, 0.34, 0.08], [0, 0.34, 0.08], [0.18, 0.34, 0.08], [-0.09, 0.48, 0.08], [0.09, 0.48, 0.08], [0, 0.61, 0.075]]) tubo(g, y, r, -0.72, 0.72, 7, '#5e4128', '#a98458', x);
      for (const z of [-0.74, -0.25, 0.25, 0.74]) for (const sx of [-1, 1]) g.caixa(sx * 0.29, 0.26, z - 0.02, sx * 0.31, 0.56, z + 0.02, C('#3a2c1e'));
      for (const z of [-0.3, 0.3]) g.barra([-0.28, 0.66, z], [0.28, 0.66, z], 0.015, '#2a2a2c');
      out.prancha = { g };
    }
    // vagão do guarda-freio, no fim do trem de carga: casinha com torrinha e lanterna vermelha atrás
    {
      const g = new Geo(), luz = new Geo(), cor = '#8a2e24';
      chassi(g, -0.8, 0.8);
      g.caixa(-0.3, 0.21, -0.6, 0.3, 0.7, 0.6, C(cor, shade(cor, 0.88), shade(cor, 0.82)));
      g.caixa(-0.33, 0.7, -0.66, 0.33, 0.74, 0.66, C('#2a2020'));
      g.caixa(-0.2, 0.74, -0.18, 0.2, 0.92, 0.2, C(cor, shade(cor, 0.88), shade(cor, 0.82)));
      g.caixa(-0.23, 0.92, -0.22, 0.23, 0.95, 0.24, C('#2a2020'));
      janelasLado(g, luz, lados(0.3), 0.44, 0.58, [-0.3, 0.3], 0.14, '#141a24');
      janelasLado(g, luz, lados(0.2), 0.79, 0.88, [0.01], 0.22, '#141a24');
      for (const z of [-0.72, 0.72]) {
        g.caixa(-0.29, 0.2, z - 0.1, 0.29, 0.23, z + 0.1, C('#2a2a2c'));
        for (const sx of [-1, 1]) g.barra([sx * 0.28, 0.23, z + Math.sign(z) * 0.08], [sx * 0.28, 0.45, z + Math.sign(z) * 0.08], 0.02, '#4a4a4f');
        g.barra([-0.28, 0.45, z + Math.sign(z) * 0.08], [0.28, 0.45, z + Math.sign(z) * 0.08], 0.02, '#4a4a4f');
      }
      g.caixa(0.22, 0.55, -0.62, 0.3, 0.64, -0.6, C('#3a1a18'));
      luz.quad([0.225, 0.56, -0.622], [0.295, 0.56, -0.622], [0.295, 0.63, -0.622], [0.225, 0.63, -0.622], '#ff3a2a', [0, 0, -1]);
      out.guarda = { g, luz };
    }
    return out;
  }

  // ---------- barcos que entram e saem da enseada durante o dia (frente em +z, nível do mar em y = 0) ----------
  function barcosMar() {
    const C = (t, x, z) => ({ t, x: x || t, z: z || x || t });
    const out = {};
    // vapor de carga: casco escuro, castelo branco com janelas, chaminé com faixa vermelha, dois mastros
    {
      const g = new Geo();
      cascoBarco(g, { L: 3.9, B: 0.56, H: 0.5, D: 0.28, n: 16, cor: '#2a2c33', faixa: '#2a2c33', fundo: '#6b2420', borda: '#d8d0bb', conves: '#5a4630', esp: 0.035 });
      // linha branca do costado
      for (const sx of [-1, 1]) g.barra([sx * 0.52, 0.42, -1.7], [sx * 0.5, 0.45, 1.2], 0.025, '#cfc6b0');
      // âncora na proa
      for (const sx of [-1, 1]) g.caixa(sx * 0.2 - 0.03, 0.4, 1.4, sx * 0.2 + 0.03, 0.48, 1.46, C('#141416'));
      g.caixa(-0.42, 0.55, -1.3, 0.42, 1.0, -0.3, C('#cfc6b0', '#bdb39c', '#c8bea7')); // castelo
      g.caixa(-0.46, 1.0, -1.36, 0.46, 1.05, -0.24, C('#3a3a3e'));
      g.caixa(-0.3, 1.05, -1.05, 0.3, 1.32, -0.55, C('#d8d0bb', '#c2b8a2', '#cbc1ab'));
      for (const sx of [-1, 1]) for (const z of [-1.15, -0.95, -0.75, -0.55]) {
        const x = sx * 0.425;
        g.quad([x, 0.72, z - 0.06], [x, 0.72, z + 0.06], [x, 0.84, z + 0.06], [x, 0.84, z - 0.06], '#1c2230', [sx, 0, 0]);
      }
      for (const z of [-0.95, -0.75]) g.quad([-0.08 + (z + 0.85) * 2, 1.15, -0.545], [0.04 + (z + 0.85) * 2, 1.15, -0.545], [0.04 + (z + 0.85) * 2, 1.25, -0.545], [-0.08 + (z + 0.85) * 2, 1.25, -0.545], '#1c2230', [0, 0, 1]);
      g.cilindro(0, -0.15, 1.05, 2.0, 0.17, 0.15, 10, '#1b1b1e', '#0b0b0c');
      g.cilindro(0, -0.15, 1.6, 1.78, 0.162, 0.158, 10, '#8a2b24');
      for (const z of [-1.7, 0.6]) g.cilindro(0, z, 0.55, 2.3, 0.035, 0.025, 6, '#3a2c20', '#3a2c20');
      g.barra([0, 2.25, -1.7], [0, 2.2, 0.6], 0.015, '#2a2a2c');
      // escotilhas e carga no convés da frente
      g.caixa(-0.3, 0.55, 0.1, 0.3, 0.68, 0.5, C('#4a3a28'));
      g.caixa(-0.25, 0.68, 0.15, 0.05, 0.86, 0.4, C('#6b5a3a', '#5a4a30'));
      out.vapor = g;
    }
    // veleiro: casco claro, mastro, vela grande e bujarrona (as velas têm as duas faces)
    function veleiro(cor, vela) {
      const g = new Geo();
      cascoBarco(g, { L: 1.75, B: 0.29, H: 0.24, D: 0.16, n: 14, cor, faixa: cor, fundo: '#2a3a52', borda: '#7a6448', conves: '#8a7454', esp: 0.025 });
      // cabine de popa com a boca para dentro
      g.caixa(-0.2, 0.25, -0.82, 0.2, 0.29, -0.6, C('#5a4632'));
      // quilha de chumbo e leme
      g.caixa(-0.02, -0.32, -0.25, 0.02, -0.1, 0.3, C('#1e1e22'));
      g.caixa(-0.015, -0.2, -0.9, 0.015, 0.1, -0.82, C('#3a2c20'));
      g.caixa(-0.15, 0.27, -0.55, 0.15, 0.42, -0.1, C(shade(cor, 0.95)));
      g.cilindro(0, 0.1, 0.27, 2.25, 0.03, 0.022, 6, '#4a3a2a', '#4a3a2a');
      g.barra([0, 0.45, 0.1], [0, 0.45, -0.8], 0.03, '#4a3a2a');
      const dupla = (a, b, c, col) => { g.tri(a, b, c, col, [1, 0, 0]); g.tri(a, c, b, shade(col, 0.9), [-1, 0, 0]); };
      dupla([0.01, 0.5, 0.08], [0.01, 2.15, 0.08], [0.01, 0.5, -0.78], vela);
      dupla([0.01, 0.35, 0.82], [0.01, 2.0, 0.13], [0.01, 0.4, 0.15], shade(vela, 0.96));
      return g;
    }
    out.veleiro1 = veleiro('#d8d2c4', '#ece4d0');
    out.veleiro2 = veleiro('#3a4a5a', '#e2d6bc');
    return out;
  }

  G.Modelos = { construir, arvore, alturaEm, Yh, SH, K, DONO_TILE, PAL, trens, barcosMar };
  if (typeof module !== 'undefined') module.exports = G.Modelos;
})(typeof window !== 'undefined' ? window : globalThis);
