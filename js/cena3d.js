// Mapa de Lunaria em 3D: cena, luz da lua, mar, gente andando, câmera que gira, toques e cartões.
(function (G) {
  'use strict';
  const M = G.Mundo, Lua = G.Lua, Mo = G.Modelos, Gm = G.Geo;
  const tela = document.getElementById('tela');
  const hudFase = document.getElementById('fase');
  const hudPrevia = document.getElementById('previa');
  const dica = document.getElementById('dica');
  const cartao = document.getElementById('cartao');
  const cNome = document.getElementById('c-nome');
  const cDesc = document.getElementById('c-desc');
  const cBoato = document.getElementById('c-boato');
  const cLink = document.getElementById('c-link');
  // conquista "Sintonizar": três toques seguidos na casinha da rádio, de noite, liga o modo "O Locutor sabe".
  // Fica guardada neste aparelho; depois disso uma chave no menu ☾ liga e desliga o modo.
  const SINTONIA = { aberta: false, ligada: false };
  try {
    SINTONIA.aberta = localStorage.getItem('lunaria.sintonizar') === '1';
    SINTONIA.ligada = SINTONIA.aberta && localStorage.getItem('lunaria.locutorSabe') !== '0';
  } catch (e) { /* sem armazenamento: vale só nesta visita */ }
  const psCaixa = document.getElementById('sintonia'), psChave = document.getElementById('ps-chave');
  function guardaSintonia() {
    try {
      if (SINTONIA.aberta) { localStorage.setItem('lunaria.sintonizar', '1'); localStorage.setItem('lunaria.locutorSabe', SINTONIA.ligada ? '1' : '0'); }
      else { localStorage.removeItem('lunaria.sintonizar'); localStorage.removeItem('lunaria.locutorSabe'); }
    } catch (e) { /* sem armazenamento */ }
  }
  function mostraSintonia() {
    if (!psCaixa || !psChave) return;
    psCaixa.hidden = !SINTONIA.aberta;
    psChave.classList.toggle('ativa', SINTONIA.ligada);
    psChave.setAttribute('aria-pressed', SINTONIA.ligada ? 'true' : 'false');
    psChave.textContent = 'O Locutor sabe: ' + (SINTONIA.ligada ? 'ligado' : 'desligado');
  }
  if (psChave) psChave.addEventListener('click', e => { e.stopPropagation(); SINTONIA.ligada = !SINTONIA.ligada; guardaSintonia(); mostraSintonia(); });
  mostraSintonia();
  const carregando = document.getElementById('carregando');
  const erro = document.getElementById('erro');

  function falhar(e) { if (e) console.error(e); carregando.style.display = 'none'; erro.style.display = 'block'; }
  if (typeof THREE === 'undefined') { falhar(); return; }

  // as oito fases que dá para escolher no menu (mesma ordem dos nomes em lua.js)
  const FASES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // ---------- hora do dia ----------
  // por padrão a cidade segue o relógio do aparelho; o painel da hora pode fixar uma hora ou passar o dia depressa
  const CICLO = { fixa: null, rapido: false, hora: 0 };
  const DIA_RAPIDO = 96; // segundos para passar um dia inteiro
  function horaReal() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  function horaAtual() { return CICLO.rapido ? CICLO.hora : CICLO.fixa !== null ? CICLO.fixa : horaReal(); }
  const { hash } = M;
  const reduzir = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const celular = Math.min(window.innerWidth, window.innerHeight) < 600;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: false, powerPreference: 'default' });
  } catch (e) { falhar(e); return; }
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 2000);
  let scene = null, S = null, faseEsc = null, selecao = null; // faseEsc: índice em FASES, ou null para a lua de hoje

  // ---------- texturas pequenas ----------
  function texBrilho(r, g, b) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(0.35, `rgba(${r},${g},${b},0.35)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }
  const TEX_LUZ = texBrilho(255, 214, 140), TEX_BRANCA = texBrilho(220, 226, 255), TEX_VERMELHA = texBrilho(255, 70, 50);
  const TEX_NEVOA = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(16, 16, 2, 16, 16, 16);
    gr.addColorStop(0, 'rgba(190,200,215,0.55)'); gr.addColorStop(1, 'rgba(190,200,215,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  })();

  const TEX_SOL = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d');
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const d = Math.hypot(i - 15.5, j - 15.5);
      if (d > 13) continue;
      x.fillStyle = d < 11 ? '#fff6dc' : '#ffe3a0'; x.fillRect(i, j, 1, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    return t;
  })();
  const TEX_SOL_BRILHO = texBrilho(255, 226, 170);
  // anel do som do sino, que cresce e some em volta da torre
  const TEX_ANEL = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 20, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,220,160,0)'); gr.addColorStop(0.55, 'rgba(255,220,160,0.9)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  // olho enorme: amêndoa âmbar com a pupila em fenda
  const TEX_OLHO = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 32;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 16, 2, 32, 16, 30);
    gr.addColorStop(0, 'rgba(255,236,150,1)'); gr.addColorStop(0.5, 'rgba(235,170,60,0.95)'); gr.addColorStop(1, 'rgba(200,110,30,0)');
    x.fillStyle = gr;
    x.beginPath(); x.moveTo(2, 16); x.quadraticCurveTo(32, -6, 62, 16); x.quadraticCurveTo(32, 38, 2, 16); x.fill();
    x.fillStyle = 'rgba(10,6,2,0.95)';
    x.beginPath(); x.ellipse(32, 16, 2.6, 11, 0, 0, Math.PI * 2); x.fill();
    return new THREE.CanvasTexture(c);
  })();
  // silhueta na janela, em quadros: braço caído (0), meio erguido (1) e seis posições do aceno (2 a 7),
  // com o antebraço balançando a partir do cotovelo
  const silhueta = quadro => {
    const c = document.createElement('canvas'); c.width = 24; c.height = 40;
    const x = c.getContext('2d');
    x.fillStyle = '#0b0b0d';
    x.beginPath(); x.ellipse(11, 9, 3.6, 4.4, 0, 0, Math.PI * 2); x.fill(); // cabeça
    x.fillRect(9.5, 12, 3, 3);                                              // pescoço
    x.beginPath(); x.moveTo(4, 40); x.lineTo(4, 18); x.quadraticCurveTo(4, 15, 8, 15); x.lineTo(14, 15); x.quadraticCurveTo(18, 15, 18, 18); x.lineTo(18, 40); x.fill(); // ombros e corpo
    x.fillRect(4, 18, 2.6, 14);                                             // braço esquerdo, caído
    const seg = (x0, y0, ang, len, larg) => { x.save(); x.translate(x0, y0); x.rotate(ang); x.fillRect(-larg / 2, -len, larg, len); x.restore(); return [x0 + Math.sin(ang) * len, y0 - Math.cos(ang) * len]; };
    if (quadro === 0) x.fillRect(15.4, 18, 2.6, 14);
    else {
      const cot = seg(17, 17, quadro === 1 ? 2.0 : 1.25, 6.5, 2.8);           // braço até o cotovelo
      const a = quadro === 1 ? 1.2 : -0.45 + (quadro - 2) / 5 * 0.9;          // antebraço
      const mao = seg(cot[0], cot[1], a, 6.5, 2.6);
      x.beginPath(); x.ellipse(mao[0], mao[1], 1.8, 2.1, a, 0, Math.PI * 2); x.fill();
    }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    return t;
  };
  const TEX_SIL = [0, 1, 2, 3, 4, 5, 6, 7].map(silhueta);
  const TEX_FLOR = texBrilho(214, 196, 255);

  // ---------- tempo: limpo, chuva ou tempestade ----------
  // cada dia tem o seu tempo, sorteado pela data (o mesmo para todo mundo naquele dia); o menu pode escolher outro.
  // A maior parte dos dias é limpa: chuva em uns 11% dos dias e tempestade em uns 4%. A escolha do menu não fica guardada.
  const TEMPO = { esc: null, k: null };
  const TEMPO_NOMES = { limpo: 'Limpo', chuva: 'Chuva', tempestade: 'Tempestade' };
  function tempoDoDia(d) {
    const n = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); // número do dia na data local
    const r = hash(n, 17, 913);
    return r < 0.04 ? 'tempestade' : r < 0.15 ? 'chuva' : 'limpo';
  }
  // num dia de tempestade, de dia só chove; os raios vêm com a noite
  function tempoAgora() {
    if (TEMPO.esc) return TEMPO.esc;
    const t = tempoDoDia(new Date());
    return t === 'tempestade' && S && S.dia > 0.6 ? 'chuva' : t;
  }

  // a lua desenhada pixel a pixel, na fase certa (mesma regra do mapa 2D)
  function texLua(p) {
    const t = new THREE.CanvasTexture(canvasLua(p));
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
    return t;
  }
  function canvasLua(p) {
    const Rr = 20, c = document.createElement('canvas'); c.width = c.height = Rr * 2 + 2;
    const x = c.getContext('2d');
    const k = Math.cos(2 * Math.PI * p);
    const crateras = [[-0.35, -0.3, 0.22], [0.25, 0.1, 0.28], [-0.1, 0.45, 0.16], [0.45, -0.4, 0.12], [-0.5, 0.2, 0.1]];
    for (let j = -Rr; j <= Rr; j++) {
      const w = Math.sqrt(Math.max(0, Rr * Rr - (j + 0.5) * (j + 0.5)));
      for (let i = -Rr; i <= Rr; i++) {
        const xc = i + 0.5;
        if (Math.abs(xc) > w) continue;
        const aceso = p < 0.5 ? (xc < -w * k) : (xc > w * k);
        let col;
        if (aceso) {
          col = '#e9e3cf';
          for (const [cx, cy, cr] of crateras) if (Math.hypot(xc / Rr - cx, (j + 0.5) / Rr - cy) < cr) { col = '#c9c2ad'; break; }
          if (Math.hypot(xc / Rr + 0.3, (j + 0.5) / Rr + 0.3) > 1.05) col = '#d8d1bb';
        } else col = '#1b2236';
        x.fillStyle = col; x.fillRect(i + Rr + 1, j + Rr + 1, 1, 1);
      }
    }
    return c;
  }

  // ---------- rotas ----------
  function naRota(r, s) {
    const L = r.len;
    if (r.fechada) s = ((s % L) + L) % L;
    else { const m = ((s % (2 * L)) + 2 * L) % (2 * L); s = m > L ? 2 * L - m : m; }
    let i = 1;
    while (i < r.cum.length - 1 && r.cum[i] < s) i++;
    const a = r.pts[i - 1], b = r.pts[i];
    const seg = r.cum[i] - r.cum[i - 1] || 1;
    const t = (s - r.cum[i - 1]) / seg;
    return { u: a[0] + (b[0] - a[0]) * t, v: a[1] + (b[1] - a[1]) * t, du: b[0] - a[0], dv: b[1] - a[1] };
  }
  function rotaInvertida(r) {
    const pts = r.pts.slice().reverse(), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return Object.assign({}, r, { pts, cum, len: cum[cum.length - 1] });
  }
  function sentido(r, s, vel) {
    if (r.fechada) return Math.sign(vel);
    const L = r.len, m = ((s % (2 * L)) + 2 * L) % (2 * L);
    return (m > L ? -1 : 1) * Math.sign(vel);
  }

  function lugarDoTile(t) {
    if (!t) return null;
    if (t.agua) return 'mar';
    if (t.trilho) return 'ferrovia';
    const z = t.zona;
    if (z && G.LUGARES[z]) return z;
    if (t.x >= 38 && t.x <= 86 && t.y >= 36 && t.y <= 88) return 'rua';
    if (t.h >= 4 && t.cy > 590) return 'colinas';
    return 'floresta';
  }

  // ---------- o mar: uma malha só, com ondas no próprio cartão de vídeo ----------
  function criarMar(mundo, il) {
    const T = mundo.T;
    // coordenadas giradas: a = u - v (ao longo da costa), b = u + v (do mar para as colinas)
    const bs = [];
    for (let b = 226; b > -40; b -= 2) bs.push(b);
    for (let b = -40, d = 4; b > -900; d *= 1.25, b -= d) bs.push(b);
    const NA = 90;
    const pos = [], cor = [], amp = [], idx = [];
    const raso = new THREE.Color('#3a6a84'), fundo = new THREE.Color('#1c3656'), espuma = new THREE.Color('#8ea3b0'), c = new THREE.Color();
    const meia = b => b > 20 ? 110 : 110 + (20 - b) * 3.2;
    for (let j = 0; j < bs.length; j++) {
      const b = bs[j], h = meia(b);
      for (let i = 0; i <= NA; i++) {
        const a = -h + 2 * h * i / NA;
        const u = (a + b) / 2, v = (b - a) / 2;
        pos.push(u, 0, v);
        const t = T(Math.floor(u), Math.floor(v));
        let prof = 40, beira = false;
        if (t) {
          if (t.agua) {
            prof = t.prof || 1;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = T(t.x + dx, t.y + dy); if (n && !n.agua) beira = true; }
          } else { prof = 0; beira = true; }
        }
        const k = clamp(prof / 22, 0, 1);
        c.copy(raso).lerp(fundo, k);
        if (beira) c.lerp(espuma, 0.45);
        cor.push(c.r, c.g, c.b);
        amp.push(0.03 + 0.13 * k);
      }
    }
    const L = NA + 1;
    for (let j = 0; j < bs.length - 1; j++) for (let i = 0; i < NA; i++) {
      const p = j * L + i;
      // ordem dos vértices com a face virada para CIMA: virada para baixo, a água era descartada e nunca aparecia (via-se o fundo, da cor do céu)
      idx.push(p, p + 1, p + L, p + 1, p + L + 1, p + L);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    g.setAttribute('amp', new THREE.Float32BufferAttribute(amp, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    // distância até a terra (praia, pedra, cais, píer), em tiles, numa textura pequena: dá a espuma da beira
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const t of mundo.lista) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y); }
    const DW = x1 - x0 + 1, DH = y1 - y0 + 1, MAXD = 8;
    const dist = new Float32Array(DW * DH).fill(MAXD), fila = [];
    for (const t of mundo.lista) {
      const k = (t.y - y0) * DW + (t.x - x0);
      if (!t.agua) { dist[k] = 0; fila.push(k); } else if (t.pedraMar) { dist[k] = 0.4; fila.push(k); }
    }
    for (let qi = 0; qi < fila.length; qi++) {
      const k = fila[qi], x = k % DW, y = (k - x) / DW, d = dist[k];
      for (const [dx, dy, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [-1, 1, 1.41], [1, -1, 1.41], [-1, -1, 1.41]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= DW || ny >= DH) continue;
        const nk = ny * DW + nx; if (d + c < dist[nk] - 0.01) { dist[nk] = d + c; fila.push(nk); }
      }
    }
    const dados = new Uint8Array(DW * DH * 4);
    for (let k = 0; k < DW * DH; k++) { const v = Math.round(Math.min(dist[k], MAXD) / MAXD * 255); dados[k * 4] = v; dados[k * 4 + 1] = v; dados[k * 4 + 2] = v; dados[k * 4 + 3] = 255; }
    const texDist = new THREE.DataTexture(dados, DW, DH, THREE.RGBAFormat);
    texDist.magFilter = texDist.minFilter = THREE.LinearFilter; texDist.needsUpdate = true;
    // sem brilho especular do Phong: com o sol alto ele deixava quase todo o mar branco-azulado, da cor do céu.
    // O brilho do sol e da lua na água é feito no próprio shader, em pontos que piscam.
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 60, specular: new THREE.Color(0, 0, 0) });
    const uT = { value: 0 }, uDia = { value: 0 }, uSol = { value: new THREE.Vector3(0, 1, 0) }, uCeu = { value: new THREE.Color('#a9c1d9') }, uNevoaMar = { value: new THREE.Color('#3d6b7f') };
    const uDist = { value: texDist }, uCaixa = { value: new THREE.Vector4(x0, y0, 1 / DW, 1 / DH) };
    const uLua = { value: new THREE.Vector3(0, 0.2, -1) }, uLuaK = { value: 0 };
    const uBarcos = { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3(0, 0, 0)) };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uT, uDia, uSol, uCeu, uNevoaMar, uDist, uCaixa, uLua, uLuaK, uBarcos });
      sh.vertexShader = 'uniform float uT;\nattribute float amp;\nvarying vec3 vMundo;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.y += amp * (0.6 * sin(position.x * 0.55 + position.z * 0.2 + uT * 1.2) + 0.4 * sin(position.z * 0.7 - uT * 0.9 + position.x * 0.15));`)
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMundo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      // textura da água, em pixels do tamanho de meio tile (maiores ao longe, para não virar chiado):
      // manchas de tom, faixas de onda que andam para a costa, espuma na beira, em volta das pedras, do píer e dos barcos,
      // e o reflexo do céu, do sol (de dia) e da lua (à noite, conforme a fase).
      sh.fragmentShader = `uniform float uT;
uniform float uDia;
uniform vec3 uSol;
uniform vec3 uCeu;
uniform vec3 uNevoaMar;
uniform sampler2D uDist;
uniform vec4 uCaixa;
uniform vec3 uLua;
uniform float uLuaK;
uniform vec3 uBarcos[6];
varying vec3 vMundo;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
` + sh.fragmentShader.replace('#include <fog_fragment>',
        `{
          float dcam = length(cameraPosition - vMundo);
          float cel = max(0.5, exp2(floor(log2(max(dcam, 1.0) / 60.0))));
          vec2 q = (floor(vMundo.xz / cel) + 0.5) * cel;
          vec2 tuv = (q - uCaixa.xy) * uCaixa.zw;
          float dTerra = (tuv.x < 0.0 || tuv.y < 0.0 || tuv.x > 1.0 || tuv.y > 1.0) ? 8.0 : texture2D(uDist, tuv).r * 8.0;
          float n1 = vn(q / 9.0 + uT * vec2(0.02, 0.015));
          float n2 = vn(q / 3.0 - uT * vec2(0.04, -0.03));
          float n3 = vn(q / 16.0 - uT * 0.01);
          // faixas de onda: andam do mar aberto para a costa
          float fase = (q.x + q.y) * 0.6 - uT * 1.3 + n1 * 5.0 + n3 * 4.0;
          float onda = sin(fase);
          float crista = step(0.88, onda) * step(0.42, n2);
          float vale = smoothstep(0.0, 1.0, -onda);
          // beira: água mais clara no raso, linha de espuma e anéis que chegam na areia e nas pedras
          float raso = 1.0 - smoothstep(0.5, 3.5, dTerra);
          float anel = step(0.74, fract(dTerra * 0.55 - uT * 0.3 + n2 * 0.35)) * (1.0 - smoothstep(0.9, 3.4, dTerra));
          float espBeira = max(step(dTerra, 0.7 + 0.45 * n2), anel * 0.8);
          // barcos: espuma em volta do casco, salpicada
          float espBarco = 0.0;
          for (int k = 0; k < 6; k++) {
            vec3 B = uBarcos[k];
            if (B.z <= 0.0) continue;
            float d = length(q - B.xy);
            espBarco = max(espBarco, (1.0 - smoothstep(B.z * 0.6, B.z * 1.15, d)) * step(0.4, h21(floor(q * 2.0) + floor(uT * 2.5))));
          }
          vec3 V = normalize(cameraPosition - vMundo);
          vec3 n = normalize(vec3((h21(q) - 0.5) * 0.3 + 0.22 * cos(fase), 1.0, (h21(q + 7.3) - 0.5) * 0.3 + 0.22 * cos(fase)));
          vec3 R = reflect(-V, n);
          float pisca = step(0.5, h21(q + floor(uT * 4.0)));
          float brilhoSol = pow(max(dot(R, normalize(uSol)), 0.0), 50.0);
          float brilhoLua = pow(max(dot(R, normalize(uLua)), 0.0), 28.0);
          float caminhoLua = pow(max(dot(R, normalize(uLua)), 0.0), 6.0);
          float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
          vec3 c = gl_FragColor.rgb;
          c *= 0.8 + 0.4 * n1;
          c *= 1.0 - 0.25 * vale;
          c = mix(c, c * 1.35 + vec3(0.02, 0.06, 0.05) * (0.3 + 0.7 * uDia), raso * 0.55);
          vec3 espuma = mix(vec3(0.2, 0.25, 0.32) + 0.22 * uLuaK, vec3(0.86, 0.93, 0.98), uDia);
          c = mix(c, espuma, crista * (0.4 + 0.25 * uDia));
          c = mix(c, espuma, clamp(espBeira + espBarco, 0.0, 1.0) * (0.6 + 0.3 * uDia));
          c = mix(c, uCeu * 0.8, fres * (0.05 + 0.12 * uDia));
          c += vec3(1.0, 0.95, 0.82) * brilhoSol * pisca * 1.4 * uDia;
          c += vec3(0.8, 0.86, 1.0) * (brilhoLua * pisca * 1.5 + caminhoLua * 0.12) * uLuaK * (1.0 - uDia);
          gl_FragColor.rgb = c;
        }
        // a névoa do mar tem cor própria, mais funda que a do céu: assim a linha do horizonte aparece e o mar não some no céu
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uNevoaMar, smoothstep(fogNear, fogFar, fogDepth));
        #endif`);
    };
    const mar = new THREE.Mesh(g, mat);
    mar.receiveShadow = true;
    mar.userData.uT = uT; mar.userData.uDia = uDia; mar.userData.uSol = uSol; mar.userData.uCeu = uCeu; mar.userData.uNevoaMar = uNevoaMar;
    mar.userData.uLua = uLua; mar.userData.uLuaK = uLuaK; mar.userData.uBarcos = uBarcos;
    return mar;
  }

  // ---------- montagem da cena ----------
  function montar() {
    const agora = new Date();
    const p = faseEsc === null ? Lua.fase(agora) : FASES[faseEsc];
    const il = Lua.iluminacao(p);
    const grupo = Lua.grupo(p);
    const mare = Lua.mare(agora, p);
    const cheia = grupo === 'cheia', nova = grupo === 'nova';

    if (scene) scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
    scene = new THREE.Scene();
    const FOG = new THREE.Color('#0b1324').multiplyScalar(0.75 + 0.45 * il);
    scene.background = FOG;
    scene.fog = new THREE.Fog(FOG, cheia ? 70 : 110, cheia ? 230 : 330);

    const mundo = M.gerar({ mare: mare.nivel });
    const cfg = { luzFrac: 0.62 - 0.27 * il, cheia, nova };
    const mod = Mo.construir(mundo, cfg);
    const ex = mod.ex;

    // cidade: chão, prédios, árvores
    const cidadeG = mod.g.construir(THREE);
    const matCidade = new THREE.MeshLambertMaterial({ vertexColors: true });
    const cidade = new THREE.Mesh(cidadeG.geo, matCidade);
    cidade.castShadow = cidade.receiveShadow = true;
    cidade.userData.donos = cidadeG.donos;
    scene.add(cidade);
    const luzesG = mod.e.construir(THREE);
    const janelas = new THREE.Mesh(luzesG.geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    janelas.userData.donos = luzesG.donos;
    scene.add(janelas);
    const tocaveis = [cidade, janelas];

    // árvores como instâncias
    const porTipo = { pinheiro: [], copa: [], cipreste: [] };
    for (const a of ex.arvores) porTipo[a.k].push(a);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), eixoY = new THREE.Vector3(0, 1, 0), cTmp = new THREE.Color();
    for (const k of Object.keys(porTipo)) {
      const lista = porTipo[k]; if (!lista.length) continue;
      const g = new Gm.Geo();
      Mo.arvore(g, k, k === 'pinheiro' ? 1 : 0, 0, 0, 0, 1);
      const geo = g.construir(THREE).geo;
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), lista.length);
      lista.forEach((a, i) => {
        q.setFromAxisAngle(eixoY, a.giro); pos.set(a.x, a.y, a.z); esc.set(a.s, a.sy, a.s);
        m4.compose(pos, q, esc); im.setMatrixAt(i, m4);
        im.setColorAt(i, cTmp.setScalar(a.tom));
      });
      im.castShadow = im.receiveShadow = true;
      im.userData.arvores = lista;
      scene.add(im); tocaveis.push(im);
    }

    // mar
    const mar = criarMar(mundo, il);
    // o mar é desenhado depois do chão e não grava profundidade: assim ele não esconde a lua lá no fundo,
    // e a lua, que vem antes de tudo o que é transparente, fica atrás do farol, da luz dele e dos prédios
    mar.renderOrder = 5; mar.material.depthWrite = false;
    scene.add(mar);
    // tampa invisível logo abaixo das ondas, só até onde o mar se vê: grava profundidade sem pintar nada.
    // Assim o brilho em volta da lua e do sol (e qualquer luz atrás da água) não vaza por cima do mar,
    // e a lua, que fica acima dessa linha, continua aparecendo.
    const tampaMar = new THREE.Mesh(new THREE.CircleGeometry(270, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false }));
    tampaMar.position.y = -0.2; tampaMar.renderOrder = 6; tampaMar.frustumCulled = false;
    scene.add(tampaMar);
    // mar até o horizonte, em todas as direções: um disco grande logo abaixo da água, que anda com a câmera,
    // com a cor do mar ao longe. Onde a malha do mar não chega (os lados da enseada, além do mapa), ainda é água, nunca o fundo claro
    const marLonge = new THREE.Mesh(new THREE.CircleGeometry(1190, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3d6b7f, fog: false }));
    marLonge.position.y = -0.4; marLonge.frustumCulled = false; marLonge.userData.seguirChao = true;
    scene.add(marLonge);

    // céu e estrelas
    let ceuRef = null, estrelasRef = null;
    {
      const ceuGeo = new THREE.SphereGeometry(1200, 24, 180); // uma faixa por grau: a troca de céu para mar no horizonte fica fina
      const cores = [], pp = ceuGeo.attributes.position;
      const alto = new THREE.Color('#03050c'), meio = new THREE.Color('#0c1430').multiplyScalar(0.7 + 0.6 * il);
      const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
      for (let k = 0; k < pp.count; k++) {
        const y = pp.getY(k) / 1200;
        // abaixo do horizonte a esfera é mar ao longe (escuro), não céu: a linha do horizonte fica marcada
        const c = y < -0.001 ? FOG.clone().multiplyScalar(0.6) : y > 0.2 ? meio.clone().lerp(alto, ss(0.2, 0.8, y)) : FOG.clone().lerp(meio, ss(0, 0.2, y));
        cores.push(c.r, c.g, c.b);
      }
      ceuGeo.setAttribute('color', new THREE.Float32BufferAttribute(cores, 3));
      const ceu = new THREE.Mesh(ceuGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
      ceu.renderOrder = -3; ceu.userData.seguir = true;
      scene.add(ceu);
      ceuRef = ceu;
      const est = [];
      const nEst = Math.round(700 - 450 * il);
      for (let k = 0; k < nEst; k++) {
        const az = hash(k, 1, 40) * Math.PI * 2, el = Math.asin(0.05 + hash(k, 2, 41) * 0.93);
        est.push(Math.cos(el) * Math.sin(az) * 1100, Math.sin(el) * 1100, Math.cos(el) * Math.cos(az) * 1100);
      }
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(est, 3));
      const estrelas = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xcfd6ea, size: 1, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true }));
      estrelas.renderOrder = -2; estrelas.userData.seguir = true;
      scene.add(estrelas);
      estrelasRef = estrelas;
    }

    // a lua fica sobre o mar, como no mapa 2D
    const luaDir = new THREE.Vector3(-0.62, 0.065, -0.76).normalize(); // lado do mar onde a lua fica; a altura dela segue a linha do mar na tela (porLua)
    // maior e com brilho em volta, para achar mesmo quando é só uma fatia; na lua nova toda coberta, sem brilho
    const brilhoFase = sstep(0.002, 0.03, il);
    const luaSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texLua(p), fog: false, depthWrite: false, transparent: true }));
    luaSprite.scale.set(105, 105, 1); luaSprite.userData.esc = 105; luaSprite.renderOrder = -1; luaSprite.userData.dir = luaDir;
    scene.add(luaSprite);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_BRANCA, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: (nova ? 0.14 : 0.3 + 0.35 * il) * brilhoFase }));
    halo.scale.set(430, 430, 1); halo.userData.esc = 430; halo.renderOrder = -1.2; halo.userData.base = halo.material.opacity;
    scene.add(halo);
    const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_BRANCA, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: (nova ? 0.2 : 0.4 + 0.3 * il) * brilhoFase }));
    aura.scale.set(175, 175, 1); aura.userData.esc = 175; aura.renderOrder = -1.1; aura.userData.base = aura.material.opacity;
    scene.add(aura);
    // o sol, de dia
    const sol = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_SOL, fog: false, depthWrite: false, transparent: true }));
    sol.scale.set(80, 80, 1); sol.renderOrder = -1;
    const solBrilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_SOL_BRILHO, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    solBrilho.scale.set(380, 380, 1); solBrilho.renderOrder = -1.2;
    scene.add(sol, solBrilho);

    // luzes
    const hemi = new THREE.HemisphereLight(new THREE.Color('#5a6a96'), new THREE.Color('#141820'), 0.95 + 0.3 * il);
    const amb = new THREE.AmbientLight(0x2a3044, 0.5);
    scene.add(hemi, amb);
    const luar = new THREE.DirectionalLight(new THREE.Color('#c3cfff'), 0.35 + 0.65 * il);
    luar.castShadow = true;
    const sm = celular ? 1024 : 2048;
    luar.shadow.mapSize.set(sm, sm);
    Object.assign(luar.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
    luar.shadow.bias = -0.0015;
    scene.add(luar, luar.target);

    // farol: facho girando
    let pivo = null, fachoMat = null, spot = null;
    if (ex.farol) {
      pivo = new THREE.Group();
      pivo.position.set(ex.farol[0], ex.farol[1], ex.farol[2]);
      const fg = new THREE.ConeGeometry(4, 50, 16, 1, true);
      fg.translate(0, -25, 0); fg.rotateZ(Math.PI / 2);
      fachoMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: (nova ? 0.17 : 0.11), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const f1 = new THREE.Mesh(fg, fachoMat); f1.rotation.z = -0.07; pivo.add(f1);
      const f2 = new THREE.Mesh(fg, fachoMat); f2.rotation.y = Math.PI; f2.rotation.z = 0.07; pivo.add(f2);
      spot = new THREE.SpotLight(0xffd98f, nova ? 2.2 : 1.6, 80, 0.15, 0.6, 1.2);
      spot.userData.base = spot.intensity; fachoMat.userData.base = fachoMat.opacity;
      spot.target.position.set(40, -4, 0);
      pivo.add(spot, spot.target);
      pivo.add(new THREE.PointLight(0xffe6b0, 0.7, 5, 2)); // só a lanterna; não pinta a encosta de amarelo
      scene.add(pivo);
    }

    // brilhos de lampiões, coreto, cabana e rádio
    const brilhos = [];
    const pontos = (lista, tex, tam, cor) => {
      if (!lista.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(lista.flat(), 3));
      const m = new THREE.PointsMaterial({ map: tex, size: tam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: cor || 0xffffff });
      const pts = new THREE.Points(g, m);
      scene.add(pts);
      return pts;
    };
    const postes = pontos(ex.postes.map(p => p.p), TEX_LUZ, 2.6);
    if (postes) brilhos.push(postes);
    const lampadas = pontos((ex.lampadas || []).map(l => l.p), TEX_LUZ, 3.2);
    let luzRadio = null;
    if (ex.radio) luzRadio = pontos([ex.radio], TEX_VERMELHA, 3.5);

    // letreiro do cinema piscando
    let cinema = null;
    if (ex.cinema && !cheia) cinema = pontos(ex.cinema, TEX_LUZ, 0.9, 0xfff0c0);

    // brilhos na água
    const R = M.rng(41);
    const cintila = [];
    for (let i = 0; i < 6000 && cintila.length < 360; i++) {
      const u = -40 + R() * 200, v = -40 + R() * 200;
      const t = mundo.T(Math.floor(u), Math.floor(v));
      if (t && t.agua && t.prof > 6) cintila.push([u, 0.18, v]);
    }
    const cint = [pontos(cintila.filter((_, i) => i % 2 === 0), TEX_BRANCA, 0.5, 0x9fb0cc), pontos(cintila.filter((_, i) => i % 2 === 1), TEX_BRANCA, 0.5, 0x9fb0cc)];
    cint.forEach(c => { if (c) c.material.opacity = 0.3 + 0.5 * il; });

    // nevoeiro entrando pela enseada na lua cheia
    let nevoa = null;
    if (cheia) {
      const lista = [];
      for (let i = 0; i < 70; i++) {
        const x = 360 + R() * 560, y = 250 + R() * 190, qq = M.unproj(x, y);
        lista.push([qq.u, 0.6 + R() * 1.6, qq.v]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(lista.flat(), 3));
      nevoa = new THREE.Points(g, new THREE.PointsMaterial({ map: TEX_NEVOA, size: 16, transparent: true, depthWrite: false, opacity: 0.55 }));
      nevoa.userData.base = lista.map(a => a.slice());
      scene.add(nevoa);
    }

    // gente, carros, ônibus e trem
    const pop = cheia ? 0 : Math.pow(clamp(1 - il, 0, 1), 0.8);
    const RA = M.rng(99);
    const casacos = ['#3a3a44', '#4a3a2e', '#2e3a44', '#55463a', '#3d2f3a', '#6a5a48'];
    const coresCarro = ['#1d1f24', '#2b2320', '#23302a', '#3a2222', '#26283a'];
    // de dia as ruas têm gente; à noite vale a regra da lua (pop)
    const nP = 36, nC = 9;
    const rp = mundo.rotas.pessoas, rc = mundo.rotas.carros;
    const pessoas = [], carros = [];
    for (let i = 0; i < nP; i++) {
      const r = rp[i % rp.length];
      pessoas.push({ r, s: RA() * r.len, vel: (0.45 + RA() * 0.35) * (RA() < 0.5 ? 1 : -1), cor: casacos[Math.floor(RA() * casacos.length)], chapeu: RA() < 0.6, pausa: 0 });
    }
    for (let i = 0; i < nC; i++) {
      const r = rc[i % rc.length];
      carros.push({ r, s: RA() * r.len, vel: (1.3 + RA() * 0.6) * (RA() < 0.5 ? 1 : -1), cor: coresCarro[Math.floor(RA() * coresCarro.length)] });
    }
    const caixa = new THREE.BoxGeometry(1, 1, 1);
    caixa.translate(0, 0.5, 0);
    const lamb = c => new THREE.MeshLambertMaterial({ color: c });
    const inst = (mat, n) => { const im = new THREE.InstancedMesh(caixa, mat, Math.max(1, n)); im.count = n; im.castShadow = true; im.frustumCulled = false; scene.add(im); return im; };
    // gente em pixel: pernas, casaco, braços, cabeça e chapéu de aba (ou cabelo)
    const peles = ['#c9a98a', '#b08866', '#8a6448', '#d8b898', '#6e4c36'];
    const fazGente = (n, cor) => {
      const G = { corpos: inst(lamb(0xffffff), n), pernas: inst(lamb('#1c1c22'), 2 * n), bracos: inst(lamb(0xffffff), 2 * n),
        cabecas: inst(lamb(0xffffff), n), abas: inst(lamb('#18181c'), n), copas: inst(lamb('#18181c'), n) };
      for (let i = 0; i < n; i++) {
        const c = new THREE.Color(cor(i));
        G.corpos.setColorAt(i, c);
        G.bracos.setColorAt(2 * i, c.clone().multiplyScalar(0.82)); G.bracos.setColorAt(2 * i + 1, c.clone().multiplyScalar(0.82));
        G.cabecas.setColorAt(i, new THREE.Color(peles[(i * 7 + 3) % peles.length]));
      }
      for (const im of [G.corpos, G.bracos, G.cabecas]) im.instanceColor.needsUpdate = true;
      return G;
    };
    const povo = fazGente(nP, i => pessoas[i].cor);
    const latarias = inst(lamb(0xffffff), nC + 1), cabines = inst(lamb(0xffffff), nC + 1);
    carros.forEach((a, i) => { latarias.setColorAt(i, new THREE.Color(a.cor)); cabines.setColorAt(i, new THREE.Color(a.cor).multiplyScalar(0.8)); });
    latarias.setColorAt(nC, new THREE.Color('#2c4434')); cabines.setColorAt(nC, new THREE.Color('#3a5644'));
    const farolCarro = pontos(new Array((nC + 1) * 2).fill(0).map(() => [0, -50, 0]), TEX_LUZ, 1.4, 0xfff0c8);
    // trem: uma malha por tipo de vagão (locomotiva, tênder, carros de passageiros, vagões de carga, guarda-freio)
    const vagoes = {}, matTrem = new THREE.MeshLambertMaterial({ vertexColors: true });
    const matLuzTrem = new THREE.MeshBasicMaterial({ vertexColors: true });
    {
      const TR = Mo.trens();
      const mk = (geo, mat, sombra) => {
        const b = geo.construir(THREE), im = new THREE.InstancedMesh(b.geo, mat, 9);
        im.count = 0; im.frustumCulled = false; im.castShadow = !!sombra; scene.add(im);
        im.userData.lugar = 'ferrovia'; tocaveis.push(im); // tocar no trem abre a ferrovia
        return im;
      };
      for (const k in TR) {
        const o = TR[k];
        vagoes[k] = { base: mk(o.g, matTrem, true), luz: o.luz && !o.luz.vazio() ? mk(o.luz, matLuzTrem) : null,
          portaF: o.portaF ? mk(o.portaF, matTrem, true) : null, portaT: o.portaT ? mk(o.portaT, matTrem, true) : null };
      }
    }
    // gente que desce do trem quando ele para na estação
    // gente da plataforma: quem desce do trem e quem espera para embarcar
    const desce = Object.assign(fazGente(8, i => casacos[(i * 3 + 1) % casacos.length]), { lista: [] });
    const fumaca = pontos(new Array(8).fill(0).map(() => [0, -50, 0]), TEX_NEVOA, 2.2);
    const farolTrem = pontos([[0, -50, 0]], TEX_LUZ, 3);

    // barcos de pesca: saem do píer de manhã e voltam no fim da tarde
    const barcos = [];
    const ROTAS_BARCO = [
      [[28, 34], [18, 26]],          // o da ponta de fora do píer
      [[37.5, 36], [34, 31.5], [21, 21]], // o do lado de dentro contorna a ponta do píer
      [[32, 43], [26, 38], [14, 32]]  // o de perto da praia
    ];
    (ex.barcos || []).forEach((b, k) => {
      const bg = b.geo.construir(THREE);
      const mesh = new THREE.Mesh(bg.geo, matCidade);
      mesh.castShadow = true;
      mesh.userData.donos = bg.donos;
      mesh.position.set(b.tx, b.y, b.ty);
      scene.add(mesh); tocaveis.push(mesh);
      const pts = [[b.tx, b.ty]].concat(ROTAS_BARCO[k % ROTAS_BARCO.length]);
      const segs = []; let tot = 0;
      for (let j = 1; j < pts.length; j++) { const L = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); segs.push(L); tot += L; }
      barcos.push({ mesh, i: b.i, pts, segs, tot, y: b.y, sai: 5.67 + k * 0.33, volta: 16.67 + k * 0.33 });
    });
    // de dia, outros barcos entram e saem da enseada: um vapor de carga que sai do cais novo e dois veleiros
    const BM = Mo.barcosMar(), maisBarcos = [];
    for (const [k, pts, vel, fase] of [
      ['vapor', [[50.4, 19.8], [49.6, 14], [42, 6], [24, -6], [-200, -210]], 2.4, 0.1],
      ['veleiro1', [[24, 32], [12, 22], [-6, 6], [-190, -170]], 1.7, 0.45],
      ['veleiro2', [[36, 14], [28, 6], [14, -8], [-170, -200]], 1.9, 0.75]]) {
      const bg = BM[k].construir(THREE), mesh = new THREE.Mesh(bg.geo, matCidade);
      mesh.castShadow = true; scene.add(mesh);
      mesh.userData.lugar = 'mar'; tocaveis.push(mesh); // tocar num barco de fora abre o mar
      const segs = []; let tot = 0;
      for (let j = 1; j < pts.length; j++) { const L = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); segs.push(L); tot += L; }
      const ang = Math.atan2(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      mesh.position.set(pts[0][0], 0, pts[0][1]); mesh.rotation.y = ang;
      maisBarcos.push({ mesh, k, pts, segs, tot, vel, fase, ang, vela: k !== 'vapor', espera: k === 'vapor' ? 70 : 35 });
    }

    // sino das nove: brilho na torre e um anel que se espalha a cada badalada
    let sino = null;
    if (ex.sino) {
      const flash = pontos([ex.sino], TEX_LUZ, 4, 0xffd9a0);
      flash.material.opacity = 0;
      const anel = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_ANEL, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      anel.position.set(ex.sino[0], ex.sino[1], ex.sino[2]);
      anel.visible = false;
      scene.add(anel);
      sino = { pos: new THREE.Vector3(ex.sino[0], ex.sino[1], ex.sino[2]), flash, anel };
    }

    // chuva: riscos finos caindo numa caixa em volta do que está na tela
    const nGotas = celular ? 900 : 1400;
    const gotasG = new THREE.BufferGeometry();
    gotasG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nGotas * 6), 3));
    const gotas = new THREE.LineSegments(gotasG, new THREE.LineBasicMaterial({ color: 0x9fb0c8, transparent: true, opacity: 0, depthWrite: false }));
    gotas.frustumCulled = false; gotas.visible = false;
    gotas.userData.sem = Array.from({ length: nGotas }, (_, i) => [hash(i, 3, 51), hash(i, 4, 52), hash(i, 5, 53), 0.8 + hash(i, 6, 54) * 0.4]);
    scene.add(gotas);

    // ---------- segredos ----------
    // olhos no mar (lua cheia, de vez em quando)
    const olhoMat = () => new THREE.SpriteMaterial({ map: TEX_OLHO, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const olhos = [new THREE.Sprite(olhoMat()), new THREE.Sprite(olhoMat())];
    const olhoBrilho = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_LUZ, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0, color: 0xffc070 }));
    for (const o of olhos.concat(olhoBrilho)) { o.visible = false; o.renderOrder = 6; scene.add(o); }

    // homem de chapéu: sobretudo comprido, chapéu de aba larga, rosto sempre no escuro e uma sombra no chão
    const escuro = new THREE.MeshLambertMaterial({ color: '#0a0a0c' });
    const casaco = new THREE.MeshLambertMaterial({ color: '#16151a' });
    const casacoDobra = new THREE.MeshLambertMaterial({ color: '#0f0e12' });
    const faixa = new THREE.MeshLambertMaterial({ color: '#2a1f1a' });
    const rostoHomem = new THREE.MeshBasicMaterial({ color: '#030304' });
    const homem = new THREE.Group();
    const peca = (geo, mat, x, y, z, sx, sy, sz, rx) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (rx) m.rotation.x = rx;
      m.castShadow = true; homem.add(m); return m;
    };
    const cil = (rt, rb, n) => { const g = new THREE.CylinderGeometry(rt, rb, 1, n); g.translate(0, 0.5, 0); return g; };
    const bola = new THREE.SphereGeometry(1, 10, 8);
    // feito em cilindros e esferas (sem caixas), com silhueta fina; no fim a figura toda é reduzida para o tamanho das pessoas da cidade
    const perna = cil(0.024, 0.028, 6), saia = cil(0.1, 0.155, 12), cinto = cil(0.093, 0.093, 12), tronco = cil(0.128, 0.094, 12);
    const gola = cil(0.062, 0.084, 10), manga = cil(0.03, 0.038, 6), pescoco = cil(0.03, 0.034, 6);
    const aba = cil(1, 1, 16), copa = cil(0.076, 0.088, 12), fita = cil(0.09, 0.09, 12);
    // pernas finas e sapatos aparecendo embaixo do sobretudo
    for (const sx of [-1, 1]) {
      peca(perna, escuro, sx * 0.042, 0.02, 0, 1, 0.2, 1);
      peca(bola, escuro, sx * 0.042, 0.022, 0.022, 0.034, 0.022, 0.06);
    }
    // sobretudo: abre embaixo, fecha na cintura com o cinto, ombros largos e gola levantada
    peca(saia, casaco, 0, 0.15, 0, 1, 0.29, 0.82);
    peca(cinto, faixa, 0, 0.42, 0, 1, 0.03, 0.82);
    peca(tronco, casaco, 0, 0.44, 0, 1, 0.23, 0.68);
    peca(bola, casaco, 0, 0.665, 0, 0.15, 0.045, 0.088);
    peca(gola, casacoDobra, 0, 0.64, 0, 1, 0.09, 0.85);
    peca(caixa, casacoDobra, 0, 0.16, 0.124, 0.012, 0.42, 0.01);
    // braços caídos junto do corpo, um pouco abertos, e mãos de luva
    for (const sx of [-1, 1]) {
      const m = peca(manga, casaco, sx * 0.148, 0.4, 0, 1, 0.26, 0.9);
      m.rotation.z = sx * 0.09;
      peca(bola, escuro, sx * 0.158, 0.39, 0.004, 0.034, 0.042, 0.034);
    }
    // pescoço e cabeça no escuro, rosto voltado para quem olha
    peca(pescoco, escuro, 0, 0.68, 0, 1, 0.06, 1);
    peca(bola, escuro, 0, 0.775, 0, 0.062, 0.074, 0.066);
    peca(bola, rostoHomem, 0, 0.77, 0.022, 0.05, 0.058, 0.048);
    // chapéu: aba larga um pouco caída na frente, copa com vinco e fita
    peca(aba, escuro, 0, 0.828, 0.008, 0.165, 0.012, 0.165, 0.09);
    peca(copa, escuro, 0, 0.836, 0, 1, 0.085, 1);
    peca(bola, escuro, 0, 0.918, 0, 0.074, 0.018, 0.078);
    peca(fita, faixa, 0, 0.84, 0, 1, 0.022, 1);
    // sombra no chão
    const sombraHomem = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, depthWrite: false }));
    sombraHomem.rotation.x = -Math.PI / 2; sombraHomem.position.y = 0.02; sombraHomem.scale.set(0.8, 0.6, 1); homem.add(sombraHomem);
    // 0,94 de altura no modelo; reduzido fica com 0,58: do porte das pessoas da cidade (um pouco abaixo de quem usa chapéu)
    // e bem menor que um vagão (antes ele tinha 0,87 e passava do teto do carro de passageiros)
    homem.scale.setScalar(0.62);
    const HOMEM_EM = [42.3, 54.1];
    homem.position.set(HOMEM_EM[0], Mo.alturaEm(mundo, HOMEM_EM[0], HOMEM_EM[1]), HOMEM_EM[1]);
    homem.visible = false;
    scene.add(homem);
    // lugares da cidade onde ele pode aparecer: perto de cada um destes pontos, num pedaço de chão sem árvore,
    // colado a uma rua (nunca no meio dela), longe de poste e em terreno plano
    const homemLugares = [HOMEM_EM.slice()];
    {
      const alvoDe = tipo => { const b = mundo.predios.find(p => p.tipo === tipo); return b ? [b.tx + b.w / 2, b.ty + b.d / 2] : null; };
      const alvos = ['coreto', 'hotel', 'cinema', 'jornal', 'prefeitura', 'estacao', 'bar', 'igreja', 'posto', 'armazem'].map(alvoDe).filter(Boolean);
      alvos.push([35.5, 51.5]); // começo do píer
      for (const [au, av] of alvos) {
        let melhor = null, md = 1e9;
        for (let x = Math.floor(au) - 7; x <= au + 7; x++) for (let y = Math.floor(av) - 7; y <= av + 7; y++) {
          const tl = mundo.T(x, y); if (!tl || tl.agua || tl.rua || tl.predio || tl.praia || tl.pier || tl.cais) continue;
          const o = mundo.ocup[(x + mundo.OFF) * mundo.DIM + (y + mundo.OFF)]; if (o !== 4 && o !== 1) continue;
          let rua = null;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = mundo.T(x + dx, y + dy); if (n && n.rua && (n.tipo === 'rua' || n.tipo === 'estrada')) rua = [dx, dy]; }
          if (!rua) continue;
          const u = x + 0.5 + rua[0] * 0.25, v = y + 0.5 + rua[1] * 0.25;
          if (mundo.postes.some(p => Math.hypot(p.u - u, p.v - v) < 1)) continue;
          const hs = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].map(([a, b]) => Mo.alturaEm(mundo, u + a, v + b));
          if (Math.max(...hs) - Math.min(...hs) > 0.12) continue;
          const d = Math.hypot(u - au, v - av);
          if (d < md) { md = d; melhor = [u, v]; }
        }
        if (melhor && !homemLugares.some(l => Math.hypot(l[0] - melhor[0], l[1] - melhor[1]) < 4)) homemLugares.push(melhor);
      }
    }

    // silhueta que acena numa janela acesa, e a janela que apaga
    const silMat = new THREE.MeshBasicMaterial({ map: TEX_SIL[0], transparent: true, depthWrite: false, alphaTest: 0.5 });
    const sil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), silMat);
    sil.visible = false; scene.add(sil);
    const apagada = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#141924' }));
    apagada.visible = false; scene.add(apagada);
    const LUG_ACENO = new Set(['casas', 'comercio', 'bar', 'jornal', 'praca', 'rua', 'estacao', 'posto', 'prefeitura']);
    const janelasAceno = (ex.janelas || []).filter(j => LUG_ACENO.has(j.lugar));

    // Servos da Lua: um círculo de vultos em volta de uma fogueira no meio da mata
    const SERVOS_EM = [90.5, 28.5];
    const servos = new THREE.Group();
    const ys = Mo.alturaEm(mundo, SERVOS_EM[0], SERVOS_EM[1]);
    servos.position.set(SERVOS_EM[0], ys, SERVOS_EM[1]);
    // do mesmo tamanho das pessoinhas da cidade, mas de manto e capuz, de pé em volta do fogo
    const manto = new THREE.MeshLambertMaterial({ color: '#3b1d1c' }), capuz = new THREE.MeshLambertMaterial({ color: '#2a1512' });
    const rosto = new THREE.MeshLambertMaterial({ color: '#070505' });
    const vultos = [];
    for (let k = 0; k < 9; k++) {
      const v = new THREE.Group(), ms = [];
      const peca = (mat, w, h, d, x, y, z, pai) => { const m = new THREE.Mesh(caixa, mat); m.scale.set(w, h, d); m.position.set(x, y, z); (pai || v).add(m); ms.push(m); return m; };
      peca(manto, 0.2, 0.5, 0.16, 0, 0, 0);          // corpo
      peca(manto, 0.25, 0.1, 0.2, 0, 0, 0);          // barra do manto, rente ao chão
      const cab = new THREE.Group(); cab.position.y = 0.47; v.add(cab);
      peca(capuz, 0.17, 0.18, 0.17, 0, 0, 0, cab);   // capuz
      peca(capuz, 0.09, 0.06, 0.09, 0, 0.16, -0.03, cab); // ponta do capuz
      peca(rosto, 0.1, 0.1, 0.01, 0, 0.03, 0.085, cab);  // rosto escondido na sombra
      const bracos = [];
      for (const sx of [-1, 1]) {
        const b = new THREE.Group(); b.position.set(sx * 0.12, 0.45, 0); v.add(b);
        peca(manto, 0.06, 0.26, 0.06, 0, -0.26, 0, b); bracos.push(b);
      }
      for (const m of ms) { m.castShadow = true; m.userData.lugar = 'servos'; tocaveis.push(m); }
      v.userData = { cab, bracos };
      servos.add(v); vultos.push(v);
    }
    // a fogueira: roda de pedras, lenha cruzada, brasa, labaredas em blocos que sobem e minguam, faíscas e fumaça
    const fogo = new THREE.Group(); servos.add(fogo);
    {
      const pedraM = new THREE.MeshLambertMaterial({ color: '#5d5a55' }), lenhaM = new THREE.MeshLambertMaterial({ color: '#3a2716' });
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2, m = new THREE.Mesh(caixa, pedraM);
        m.scale.set(0.15 + 0.05 * (k % 3), 0.1 + 0.03 * (k % 2), 0.13); m.position.set(Math.cos(a) * 0.44, -0.02, Math.sin(a) * 0.44); m.rotation.y = -a;
        fogo.add(m);
      }
      for (let k = 0; k < 5; k++) { // toras apoiadas umas nas outras, em pirâmide
        const a = k / 5 * Math.PI * 2 + 0.3, g = new THREE.Group(), m = new THREE.Mesh(caixa, lenhaM);
        m.scale.set(0.075, 0.075, 0.52); m.position.set(0, 0, -0.26); g.add(m);
        g.position.set(Math.cos(a) * 0.3, 0.02, Math.sin(a) * 0.3); g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); g.rotation.x = 0.55;
        fogo.add(g);
      }
      const brasa = new THREE.Mesh(caixa, new THREE.MeshBasicMaterial({ color: '#ff5a14' }));
      brasa.scale.set(0.42, 0.04, 0.42); brasa.position.y = -0.01; fogo.add(brasa);
      const chamas = new THREE.InstancedMesh(caixa, new THREE.MeshBasicMaterial({ color: 0xffffff }), 18);
      chamas.userData.base = Array.from({ length: 18 }, (_, k) => ({ x: Math.cos(k * 2.4) * 0.13 * ((k % 3) + 1) / 3, z: Math.sin(k * 2.4) * 0.13 * ((k % 3) + 1) / 3, f: k / 18, v: 0.8 + (k % 4) * 0.12 }));
      fogo.add(chamas);
      const fai = new THREE.BufferGeometry(); fai.setAttribute('position', new THREE.Float32BufferAttribute(new Array(14 * 3).fill(0), 3));
      const faiscas = new THREE.Points(fai, new THREE.PointsMaterial({ map: TEX_LUZ, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc060 }));
      fogo.add(faiscas);
      const fum = new THREE.BufferGeometry(); fum.setAttribute('position', new THREE.Float32BufferAttribute(new Array(5 * 3).fill(0), 3));
      const fumacaFogo = new THREE.Points(fum, new THREE.PointsMaterial({ map: TEX_NEVOA, size: 1.4, transparent: true, depthWrite: false, opacity: 0.22, color: 0x9a9088 }));
      fogo.add(fumacaFogo);
      // o clarão no chão em volta, que tremula com o fogo
      const chao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX_LUZ, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff8a3a, opacity: 0.5 }));
      chao.rotation.x = -Math.PI / 2; chao.scale.set(5, 5, 1); chao.position.y = 0.04; chao.renderOrder = 2; fogo.add(chao);
      fogo.userData = { brasa, chamas, faiscas, fumacaFogo, chao };
    }
    const luzFogo = new THREE.PointLight(0xff8a3a, 0, 9, 2); luzFogo.position.y = 0.8; servos.add(luzFogo);
    servos.visible = false; scene.add(servos);
    // árvores que saem do caminho quando eles estão lá
    const arvSai = [];
    scene.children.forEach(o => { if (o.userData.arvores) o.userData.arvores.forEach((a, i) => { if (Math.hypot(a.x - SERVOS_EM[0], a.z - SERVOS_EM[1]) < 3.2) { const mm = new THREE.Matrix4(); o.getMatrixAt(i, mm); arvSai.push({ o, i, mm }); } }); });

    // flores lunaria espalhadas pela cidade: violeta de dia, brilho prateado à noite
    // o brilho é um disco deitado no chão (não pisca ao girar a câmera) e as próprias flores acendem
    const flores = [], canteiros = [];
    for (const tl of mundo.lista) {
      if (!(tl.tipo === 'grama' || tl.tipo === 'jardim') || tl.arv || tl.predio) continue;
      if (Math.hypot(tl.x - 53, tl.y - 55) > 42 || hash(tl.x, tl.y, 808) > (tl.tipo === 'jardim' ? 0.4 : 0.05)) continue;
      for (let k = 0; k < 3; k++) {
        const fu = tl.x + 0.2 + hash(tl.x, tl.y, 810 + k) * 0.6, fv = tl.y + 0.2 + hash(tl.x, tl.y, 820 + k) * 0.6;
        flores.push([fu, Mo.alturaEm(mundo, fu, fv) + 0.14, fv]);
      }
      const cu = tl.x + 0.5, cv = tl.y + 0.5, c = tl.cn || [0, 0, 0, 0];
      canteiros.push([cu, Math.max(...c.map(Number).filter(x => !isNaN(x)).concat(Mo.alturaEm(mundo, cu, cv))) + 0.04, cv]);
    }
    const matFlor = new THREE.MeshLambertMaterial({ color: '#b7a2dc', emissive: new THREE.Color(0, 0, 0) });
    const floresIm = inst(matFlor, flores.length);
    flores.forEach((f, i) => por(floresIm, i, f[0], f[1] - 0.04, f[2], 0, 0.09, 0.08, 0.09));
    floresIm.castShadow = false;
    const discoG = new THREE.PlaneGeometry(1, 1); discoG.rotateX(-Math.PI / 2);
    const floresBrilho = new THREE.InstancedMesh(discoG, new THREE.MeshBasicMaterial({ map: TEX_FLOR, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), Math.max(1, canteiros.length));
    floresBrilho.count = canteiros.length; floresBrilho.frustumCulled = false; floresBrilho.renderOrder = 2;
    canteiros.forEach((c, i) => por(floresBrilho, i, c[0], c[1], c[2], 0, 1.3, 1, 1.3));
    scene.add(floresBrilho);

    // marcador dourado do lugar escolhido
    const marca = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0xc9a45a, fog: false }));
    marca.scale.set(1, 1.5, 1); marca.visible = false;
    scene.add(marca);

    // a enseada: água funda entre a ponta do farol e a ponta do sanatório, longe do píer, do cais e das pedras
    const enseada = [];
    for (const tl of mundo.lista) {
      if (!tl.agua || tl.prof < 9 || tl.cx < 250 || tl.cx > 880 || tl.cy < 214) continue;
      // longe de qualquer terra: praia, pedra, cais ou píer a pelo menos 9 tiles
      let ok = true;
      for (let dx = -9; dx <= 9 && ok; dx++) for (let dy = -9; dy <= 9; dy++) {
        if (dx * dx + dy * dy > 81) continue;
        const n = mundo.T(tl.x + dx, tl.y + dy); if (n && !n.agua) { ok = false; break; }
      }
      // e bem longe do píer (coluna u = 35, de v 35 a 49) e dos barcos amarrados nele
      const dPier = Math.hypot(Math.max(0, Math.abs(tl.x + 0.5 - 35.5) - 0.5), Math.max(0, 35 - (tl.y + 0.5), tl.y + 0.5 - 49));
      if (ok && dPier >= 11) enseada.push([tl.x + 0.5, tl.y + 0.5]);
    }
    const enseadaMeio = enseada.reduce((a, p) => [a[0] + p[0] / enseada.length, a[1] + p[1] / enseada.length], [0, 0]);
    S = {
      p, il, grupo, mare, cheia, nova, mundo, mod, cidade, janelas, tocaveis, mar, tampaMar, marLonge, luaSprite, halo, luar, pivo, fachoMat, luzRadio, cinema, cint, nevoa,
      pessoas, carros, povo, latarias, cabines, farolCarro, vagoes, desce, fumaca, farolTrem, marca, brilhos, postesInfo: ex.postes,
      trem: { t0: performance.now() / 1000 - 40, sEst: sEstacao(mundo), parado: false },
      pop, nP, nC, hemi, amb, ceu: ceuRef, estrelas: estrelasRef, aura, sol, solBrilho, spot, lampadas, FOG_NOITE: FOG.clone(),
      fogNoite: [scene.fog.near, scene.fog.far], horaFeita: null, meioNoite: new THREE.Color('#0c1430').multiplyScalar(0.7 + 0.6 * il),
      dirLuzLua: new THREE.Vector3(luaDir.x, 0.75, luaDir.z).normalize(), dirLuzSol: new THREE.Vector3(), dirLuz: new THREE.Vector3(0, 1, 0),
      dia: 0, sd: new THREE.Vector3(0, -1, 0), carrosVis: nC,
      barcos, maisBarcos, sino, gotas, raio: { prox: null, ini: -9 },
      enseada, enseadaMeio, olhos, olhoBrilho, homem, homemLugares, sil, apagada, janelasAceno, servos, vultos, fogo, luzFogo, arvSai, floresIm, floresBrilho, horaAntes: null, badaladas: [], fogBase: [0, 0], pressa: 1
    };
    for (const im of [latarias, cabines, vagoes]) if (im.instanceColor) im.instanceColor.needsUpdate = true;

    const pct = Math.round(il * 100);
    hudFase.textContent = `${Lua.nome(p)} · ${pct}% · ${mare.texto}`;
    hudPrevia.textContent = faseEsc !== null ? 'Fase escolhida no menu' : '';
    hudPrevia.style.display = faseEsc !== null ? 'block' : 'none';
    if (typeof atualizarPainelLua === 'function') atualizarPainelLua();
    fecharCartao();
  }

  // ---------- câmera ----------
  const ALVO0 = { u: 53.4, v: 51.6 };
  const retrato = window.innerHeight > window.innerWidth * 1.2;
  const cam = retrato ? { u: 52, v: 50, yaw: Math.PI / 4, pitch: 0.95, dist: 118 } : { u: ALVO0.u, v: ALVO0.v, yaw: Math.PI / 4, pitch: 0.62, dist: 72 };
  const meta = Object.assign({}, cam);
  const LIM = { dMin: 18, dMax: 175, pMin: 0.08, pMax: 1.25 }; // inclina até quase o horizonte, para ver o céu
  function prender() {
    meta.pitch = clamp(meta.pitch, LIM.pMin, LIM.pMax);
    meta.dist = clamp(meta.dist, LIM.dMin, LIM.dMax);
    // o alvo fica sobre o mapa: |u - v| <= 66 e u + v entre 20 e 215
    let a = meta.u - meta.v, b = meta.u + meta.v;
    a = clamp(a, -66, 66); b = clamp(b, 20, 215);
    meta.u = (a + b) / 2; meta.v = (b - a) / 2;
  }
  const PIXELS = [['grande', 3], ['médio', 2], ['fino', 1]];
  let px = 1;
  const botaoPixel = document.getElementById('b-pixel');
  function ajustar() {
    const w = window.innerWidth, h = window.innerHeight, s = PIXELS[px][1];
    renderer.setSize(Math.max(1, Math.round(w / s)), Math.max(1, Math.round(h / s)), false);
    tela.style.width = w + 'px'; tela.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  botaoPixel.addEventListener('click', () => { px = (px + 1) % PIXELS.length; botaoPixel.textContent = 'Pixel: ' + PIXELS[px][0]; ajustar(); });
  document.getElementById('b-esq').addEventListener('click', () => { meta.yaw += Math.PI / 4; esconderDica(); });
  document.getElementById('b-dir').addEventListener('click', () => { meta.yaw -= Math.PI / 4; esconderDica(); });
  document.getElementById('b-mais').addEventListener('click', () => { meta.dist /= 1.3; prender(); });
  document.getElementById('b-menos').addEventListener('click', () => { meta.dist *= 1.3; prender(); });
  window.addEventListener('resize', ajustar);

  function alturaAlvo() { return S ? Math.max(1, Mo.alturaEm(S.mundo, cam.u, cam.v)) : 2; }
  function posicionarCamera() {
    const cp = Math.cos(cam.pitch);
    const y0 = alturaAlvo();
    camera.position.set(cam.u + Math.sin(cam.yaw) * cp * cam.dist, y0 + Math.sin(cam.pitch) * cam.dist, cam.v + Math.cos(cam.yaw) * cp * cam.dist);
    // com a câmera baixa, não deixa ela entrar no morro
    if (S) { const hc = Mo.alturaEm(S.mundo, camera.position.x, camera.position.z) + 1.5; if (camera.position.y < hc) camera.position.y = hc; }
    camera.lookAt(cam.u, y0, cam.v);
  }

  // ---------- toques ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let toquesLua = [];
  function tocar(cx, cy) {
    if (!S) return;
    ndc.set(cx / window.innerWidth * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // lua
    const hitLua = S.luaSprite.visible ? ray.intersectObject(S.luaSprite) : [];
    const hits = ray.intersectObjects(S.tocaveis, false);
    if (hitLua.length && !hits.length) {
      const agora = performance.now();
      toquesLua = toquesLua.filter(x => agora - x < 2200);
      toquesLua.push(agora);
      if (toquesLua.length >= 5) {
        toquesLua = [];
        escolherFase(faseEsc === null ? 0 : faseEsc + 1 < FASES.length ? faseEsc + 1 : null, true);
        return;
      }
      abrirLua(); return;
    }
    for (const h of hits) {
      const o = h.object;
      if (o.userData.arvores) {
        const a = o.userData.arvores[h.instanceId];
        if (a) { escolher(lugarDoTile(S.mundo.lista[a.tile]), null, h.point); return; }
        continue;
      }
      if (!o.visible || (o.parent && !o.parent.visible) || (o.parent && o.parent.parent && !o.parent.parent.visible)) continue;
      if (o.userData.lugar) { escolher(o.userData.lugar, null, h.point); return; }
      if (!o.userData.donos) continue;
      const d = o.userData.donos[h.faceIndex];
      if (d === undefined || d < 0) continue;
      if (d >= Mo.DONO_TILE) { escolher(lugarDoTile(S.mundo.lista[d - Mo.DONO_TILE]), null, h.point); return; }
      const b = S.mundo.predios[d];
      if (b) { escolher(b.place, d, h.point); return; }
    }
    // atingiu o mar ou o céu
    const t = ray.ray;
    if (t.direction.y < 0) {
      const k = -t.origin.y / t.direction.y;
      const pp = t.origin.clone().addScaledVector(t.direction, k);
      if (Math.abs(pp.x - pp.z) < 300) { escolher('mar', null, pp); return; }
    }
    if (t.direction.y > 0.02) { abrirLua(); return; }
    fecharCartao();
  }

  function escolher(chave, iPredio, ponto) {
    const info = G.LUGARES[chave];
    if (!info) { fecharCartao(); return; }
    // marcador: em cima do prédio tocado, ou do maior prédio daquele lugar, ou no ponto tocado
    let alvo = null;
    let iAlvo = iPredio;
    if (iAlvo === null && chave !== 'rua' && chave !== 'casas' && chave !== 'mar') {
      let maior = -1;
      S.mundo.predios.forEach((b, i) => {
        if (b.place !== chave) return;
        const l = S.mod.lim[i]; if (!l || l[0] > l[3]) return;
        const area = (l[3] - l[0]) * (l[5] - l[2]) * (l[4] - l[1]);
        if (area > maior) { maior = area; iAlvo = i; }
      });
    }
    if (iAlvo !== null && iAlvo !== undefined) {
      const l = S.mod.lim[iAlvo];
      if (l && l[0] <= l[3]) alvo = new THREE.Vector3((l[0] + l[3]) / 2, l[4] + 1.4, (l[2] + l[5]) / 2);
    }
    // barco: o marcador vai onde o barco está agora, no píer ou no mar
    const barco = iPredio !== null && iPredio !== undefined && S.barcos.find(x => x.i === iPredio);
    if (barco) alvo = barco.mesh.position.clone().setY(barco.y + 1.6);
    if (!alvo && ponto) alvo = new THREE.Vector3(ponto.x, Math.max(0, ponto.y) + 1.6, ponto.z);
    selecao = { alvo };
    let boato = info.boato;
    if (info.boatos) {
      const sem = iPredio !== null && iPredio !== undefined ? S.mundo.predios[iPredio].seed : Math.floor((ponto ? ponto.x * 7 + ponto.z * 13 : 0));
      boato = info.boatos[Math.abs(sem) % info.boatos.length];
    }
    let desc = info.desc;
    SEG.toques++;
    // toques seguidos na rádio (sem tocar em outro lugar no meio, e sem demorar demais)
    // (só contam os toques feitos de noite no mapa)
    const agoraMs = performance.now(), hm = horaAtual(), escuro = hm >= 19 || hm < 5.5;
    if (chave === 'radio') {
      SEG.radioSeq = !escuro ? 0 : SEG.ultimaChave === 'radio' && agoraMs - (SEG.radioEm || 0) < 20000 ? (SEG.radioSeq || 0) + 1 : 1;
      SEG.radioEm = agoraMs;
      boato = falaDaRadio();
    }
    SEG.ultimaChave = chave;
    if (chave === 'radio' && SEG.radioSeq >= 3 && escuro && !SINTONIA.aberta) {
      desbloqueiaSintonia();
      SEG.porLugar[chave] = (SEG.porLugar[chave] || 0) + 1;
      return;
    }
    if (chave === 'jornal') SEG.jornalVezes++;
    // Gazeta de amanhã: rara; nunca na primeira olhada no jornal, e no máximo uma vez por visita sem o botão
    if (chave === 'jornal' && (SEG.gazetaProx || (SEG.jornalVezes >= 2 && !SEG.gazetaVista && Math.random() < 0.07))) {
      if (!SEG.gazetaProx) SEG.gazetaVista = true;
      SEG.gazetaProx = false;
      desc = gazetaDeAmanha();
      boato = 'Essa edição ainda nem saiu da prensa, ouvinte. Não me pergunte como ela chegou aqui.';
    } else if (boato && SINTONIA.ligada) {
      // modo "O Locutor sabe" ligado: todo comentário é ele falando com quem está olhando
      const f = frasePessoal(chave, true);
      if (f) { SEG.locutorProx = false; SEG.ultimoLocutor = SEG.toques; boato = f; }
    } else if (boato && (SEG.locutorProx || (SEG.toques >= 4 && SEG.toques - SEG.ultimoLocutor >= 7 && Math.random() < 0.12))) {
      // o Locutor sabe: às vezes fala com quem está olhando, sobre o lugar tocado
      const f = frasePessoal(chave);
      if (f) { SEG.locutorProx = false; SEG.ultimoLocutor = SEG.toques; boato = f; }
    }
    SEG.porLugar[chave] = (SEG.porLugar[chave] || 0) + 1;
    abrirCartao(info.nome, desc, boato);
    if (cLink) cLink.hidden = chave !== 'radio'; // da casinha da rádio dá para abrir a Rádio de Lunaria
  }

  function desbloqueiaSintonia() {
    // a conquista libera a opção e já deixa ligada; dá para desligar na chave do menu ☾
    SINTONIA.aberta = true; SINTONIA.ligada = true;
    guardaSintonia(); mostraSintonia();
    abrirCartao('Conquista: Sintonizar',
      'Três vezes seguidas na Sussurros na Escuridão, de noite. A partir de agora, o Locutor fala diretamente com você, em todos os lugares. Já está ligado; para desligar, use ☾ > O Locutor sabe.',
      'Agora eu sei que você está me ouvindo.');
    cartao.classList.add('conquista');
    Som.chiado(0.6);
  }
  function abrirLua() {
    const pct = Math.round(S.il * 100);
    selecao = null;
    abrirCartao(Lua.nome(S.p), `${pct}% iluminada. ${S.mare.texto}. Os dados são da noite de hoje e mudam sozinhos ao longo do mês.`, G.LUA_TEXTOS[S.grupo]);
    if (faseEsc !== null) cDesc.textContent = `${pct}% iluminada. ${S.mare.texto}. Esta fase foi escolhida no menu da hora, onde dá para voltar à lua de hoje.`;
  }
  function abrirCartao(nome, desc, boato) {
    cNome.textContent = nome;
    cDesc.textContent = desc;
    cBoato.textContent = boato || '';
    cBoato.parentElement.style.display = boato ? 'block' : 'none';
    if (cLink) cLink.hidden = true;
    cartao.classList.remove('conquista');
    cartao.classList.add('aberto');
  }
  function fecharCartao() { cartao.classList.remove('aberto'); selecao = null; }
  document.getElementById('c-fechar').addEventListener('click', e => { e.stopPropagation(); fecharCartao(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharCartao();
    else if (e.key === 'q' || e.key === 'Q') meta.yaw += Math.PI / 4;
    else if (e.key === 'e' || e.key === 'E') meta.yaw -= Math.PI / 4;
    else if (e.key === 'ArrowUp') meta.pitch += 0.08;
    else if (e.key === 'ArrowDown') meta.pitch -= 0.08;
    else return;
    prender(); esconderDica();
  });

  // ---------- gestos ----------
  const ptrs = new Map();
  let gesto = null, par = null;
  function esconderDica() { if (dica && !dica.classList.contains('some')) dica.classList.add('some'); }
  function arrastar(dx, dy) {
    // desloca o alvo no chão, na direção da tela
    const esc = meta.dist * Math.tan(camera.fov * Math.PI / 360) * 2 / window.innerHeight;
    const s = Math.sin(meta.yaw), c = Math.cos(meta.yaw);
    // direita da tela = (c, -s); para frente = (-s, -c)
    const fwd = 1 / Math.max(0.35, Math.sin(meta.pitch));
    meta.u += (-dx * c - dy * s * fwd) * esc;
    meta.v += (dx * s - dy * c * fwd) * esc;
    prender();
  }
  function infoPar() {
    const [a, b] = [...ptrs.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), my: (a.y + b.y) / 2, mx: (a.x + b.x) / 2 };
  }
  tela.addEventListener('contextmenu', e => e.preventDefault());
  tela.addEventListener('pointerdown', e => {
    tela.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, botao: e.button });
    if (ptrs.size === 1) gesto = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moveu: false, multi: false, girar: e.button === 2 || e.shiftKey };
    else { if (gesto) gesto.multi = true; par = infoPar(); }
  });
  tela.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1 && gesto) {
      if (Math.hypot(e.clientX - gesto.x0, e.clientY - gesto.y0) > 8) { gesto.moveu = true; esconderDica(); }
      if (gesto.girar) { meta.yaw -= dx * 0.008; meta.pitch += dy * 0.005; prender(); }
      else arrastar(dx, dy);
    } else if (ptrs.size === 2 && par) {
      const n = infoPar();
      if (n.d > 10 && par.d > 10) meta.dist *= par.d / n.d;
      let da = n.ang - par.ang;
      if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      meta.yaw += da;
      meta.pitch += (n.my - par.my) * 0.004;
      arrastar(n.mx - par.mx, 0);
      par = n;
      prender(); esconderDica();
    }
  });
  function soltar(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) par = null;
    if (ptrs.size === 0 && gesto) {
      const curto = performance.now() - gesto.t0 < 500;
      if (!gesto.moveu && !gesto.multi && curto && e.type === 'pointerup') tocar(e.clientX, e.clientY);
      gesto = null;
    }
  }
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('wheel', e => { e.preventDefault(); meta.dist *= Math.exp(e.deltaY * 0.0012); prender(); esconderDica(); }, { passive: false });

  // ---------- painel da hora (discreto, no canto) ----------
  const bHora = document.getElementById('b-hora');
  const painel = document.getElementById('painel-hora');
  const phRotulo = document.getElementById('ph-rotulo');
  const phSlider = document.getElementById('ph-slider');
  const phReal = document.getElementById('ph-real');
  const phRapido = document.getElementById('ph-rapido');
  const fmtHora = h => { const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const controles = document.getElementById('controles');
  let painelAberto = false, ultimoRotulo = '';
  // o painel abre logo abaixo dos botões (no celular eles quebram em várias linhas)
  function posicionarPainel() {
    const r = controles.getBoundingClientRect();
    const topo = Math.round(r.bottom + 8);
    painel.style.top = topo + 'px';
    painel.style.maxHeight = Math.max(160, window.innerHeight - topo - 12) + 'px';
  }
  function abrirPainel(abrir) {
    painelAberto = abrir;
    painel.hidden = !abrir;
    bHora.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    bHora.classList.toggle('ativo', abrir);
    if (abrir) { posicionarPainel(); esconderDica(); }
  }
  bHora.addEventListener('click', e => { e.stopPropagation(); abrirPainel(!painelAberto); });
  document.getElementById('ph-fechar').addEventListener('click', e => { e.stopPropagation(); abrirPainel(false); });
  // tocar fora do painel fecha
  document.addEventListener('pointerdown', e => {
    if (painelAberto && !painel.contains(e.target) && !bHora.contains(e.target)) abrirPainel(false);
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && painelAberto) abrirPainel(false); });
  window.addEventListener('resize', () => { if (painelAberto) posicionarPainel(); });

  // fase da lua: as oito fases, ou a lua de hoje
  const plRotulo = document.getElementById('pl-rotulo');
  const plFases = document.getElementById('pl-fases');
  const plReal = document.getElementById('pl-real');
  const botoesFase = FASES.map((f, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pl-fase';
    b.setAttribute('aria-label', Lua.nome(f));
    b.title = Lua.nome(f);
    const c = canvasLua(f);
    c.className = 'pl-icone';
    b.appendChild(c);
    b.addEventListener('click', () => escolherFase(i));
    plFases.appendChild(b);
    return b;
  });
  plReal.addEventListener('click', () => escolherFase(null));
  let trocando = false;
  function escolherFase(i, abrirCartaoLua) {
    if (trocando || (i === faseEsc && !abrirCartaoLua)) return;
    trocando = true;
    faseEsc = i;
    carregando.style.display = 'flex';
    setTimeout(() => {
      try { montar(); } catch (e) { falhar(e); }
      carregando.style.display = 'none';
      trocando = false;
      if (abrirCartaoLua) abrirLua();
    }, 30);
  }
  function atualizarPainelLua() {
    if (!S) return;
    plRotulo.textContent = (faseEsc === null ? 'Lua de hoje' : 'Lua escolhida') + ' · ' + Lua.nome(S.p);
    const atual = faseEsc === null ? Math.floor(S.p * 8 + 0.5) % 8 : faseEsc;
    botoesFase.forEach((b, i) => {
      b.classList.toggle('ativa', i === atual);
      b.setAttribute('aria-pressed', i === atual && faseEsc !== null ? 'true' : 'false');
    });
    plReal.disabled = faseEsc === null;
  }
  phSlider.addEventListener('input', () => { CICLO.rapido = false; CICLO.fixa = +phSlider.value; });
  phReal.addEventListener('click', () => { CICLO.rapido = false; CICLO.fixa = null; });
  phRapido.addEventListener('click', () => {
    if (CICLO.rapido) { CICLO.fixa = CICLO.hora; CICLO.rapido = false; }
    else { CICLO.hora = horaAtual(); CICLO.rapido = true; }
  });
  function atualizarPainelHora(h) {
    const modoTxt = CICLO.rapido ? 'Passando o dia' : CICLO.fixa === null ? 'Hora real' : 'Hora escolhida';
    const r = modoTxt + ' · ' + fmtHora(h);
    if (r !== ultimoRotulo) {
      ultimoRotulo = r;
      phRotulo.textContent = r;
      phRapido.textContent = CICLO.rapido ? 'Pausar' : 'Passar o dia';
      phReal.disabled = !CICLO.rapido && CICLO.fixa === null;
      const ehDia = S && S.dia > 0.5;
      bHora.textContent = ehDia ? '☀\uFE0E' : '☾\uFE0E';
    }
    if (painelAberto && document.activeElement !== phSlider) phSlider.value = String(Math.round(h * 4) / 4);
  }

  // ---------- dia, entardecer e noite ----------
  const C = x => new THREE.Color(x);
  const COR = {
    diaFog: C('#a9c1d9'), crepFog: C('#cf977c'), diaAlto: C('#4b7dc2'), diaMeio: C('#a0c2e4'), crepMeio: C('#e3a07a'), crepAlto: C('#454f80'),
    noiteAlto: C('#03050c'), hemiDia: C('#d6e4f6'), hemiChaoDia: C('#6f6450'), hemiNoite: C('#5a6a96'), hemiChaoNoite: C('#141820'),
    ambNoite: C('#2a3044'), ambDia: C('#ffffff'), luar: C('#c3cfff'), sol: C('#fff0d6'), solBaixo: C('#ffa86c'),
    vidroDia: C('#4f5662'), chuvaNoite: C('#12151b'), chuvaDia: C('#7d848d'), relampago: C('#c8d2ee')
  };
  // depois do sino das nove quem está na rua apressa o passo, e as ruas ficam vazias até o dia clarear
  function antesDoSino(h) {
    if (h >= 12 && h < 21) return 1;
    if (h >= 21) return 1 - sstep(21, 21 + 1 / 3, h);
    return 0;
  }
  const MAR_DIR = new THREE.Vector3(-0.62, 0, -0.76).normalize();
  const MAR_LONGE = new THREE.Color('#3d6b7f'); // cor do mar ao longe de dia, bem abaixo do céu claro do horizonte
  // o sol nasce do lado da terra e se põe sobre o mar, um pouco ao lado de onde a lua fica
  const TERRA_DIR = MAR_DIR.clone().negate().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.65);
  const LADO_DIR = new THREE.Vector3(-TERRA_DIR.z, 0, TERRA_DIR.x);
  function dirSol(h) {
    const a = Math.PI * (h - 6) / 12, sEl = 0.88 * Math.sin(a), cEl = Math.sqrt(1 - sEl * sEl);
    const hz = TERRA_DIR.clone().multiplyScalar(Math.cos(a)).addScaledVector(LADO_DIR, Math.sin(a)).normalize();
    return hz.multiplyScalar(cEl).setY(sEl);
  }
  const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), cM = new THREE.Color(), cTmp2 = new THREE.Color();
  function aplicarHora(h) {
    const sd = dirSol(h), sEl = sd.y;
    const dia = sstep(-0.1, 0.22, sEl), noite = 1 - dia;
    const crep = Math.exp(-Math.pow((sEl - 0.02) / 0.12, 2));
    S.dia = dia; S.sd = sd;
    // névoa e fundo
    const kc = TEMPO.k || 0; // chuva: 0 limpo, 0,7 chuva, 1 tempestade
    cA.copy(S.FOG_NOITE).lerp(COR.diaFog, dia).lerp(COR.crepFog, crep * 0.55);
    if (kc > 0) cA.lerp(cTmp2.copy(COR.chuvaNoite).lerp(COR.chuvaDia, dia), 0.6 * kc);
    // cor do mar ao longe: de dia verde-azulado escuro, de noite bem escuro; vale para a névoa do mar, o disco do mar até o horizonte,
    // a parte de baixo do céu e o fundo da tela, que assim nunca mostram a cor do céu abaixo do horizonte
    cM.copy(cA).multiplyScalar(0.6).lerp(MAR_LONGE, dia * (1 - 0.5 * kc));
    scene.background.copy(cM); scene.fog.color.copy(cA);
    if (S.marLonge) S.marLonge.material.color.copy(cM);
    scene.fog.near = (S.fogNoite[0] + (150 - S.fogNoite[0]) * dia) * (1 - 0.45 * kc);
    scene.fog.far = (S.fogNoite[1] + (460 - S.fogNoite[1]) * dia) * (1 - 0.35 * kc);
    // céu
    if (S.ceu && (S.horaFeita === null || Math.abs(S.horaFeita - h) > 0.02 || Math.abs(S.chuvaFeita - kc) > 0.02)) {
      S.horaFeita = h; S.chuvaFeita = kc;
      cB.copy(COR.noiteAlto).lerp(COR.diaAlto, dia).lerp(COR.crepAlto, crep * 0.6);
      cC.copy(S.meioNoite).lerp(COR.diaMeio, dia).lerp(COR.crepMeio, crep * 0.75);
      if (kc > 0) {
        cTmp2.copy(COR.chuvaNoite).lerp(COR.chuvaDia, dia);
        cB.lerp(cTmp2, 0.55 * kc); cC.lerp(cTmp2, 0.7 * kc);
      }
      const pp = S.ceu.geometry.attributes.position, cor = S.ceu.geometry.attributes.color;
      for (let k = 0; k < pp.count; k++) {
        const y = pp.getY(k) / 1200;
        if (y < -0.001) cTmp2.copy(cM); else if (y > 0.2) cTmp2.copy(cC).lerp(cB, sstep(0.2, 0.8, y)); else cTmp2.copy(cA).lerp(cC, sstep(0, 0.2, y));
        cor.setXYZ(k, cTmp2.r, cTmp2.g, cTmp2.b);
      }
      cor.needsUpdate = true;
    }
    if (S.estrelas) S.estrelas.material.opacity = noite * noite * (1 - kc);
    // luzes
    S.hemi.color.copy(COR.hemiNoite).lerp(COR.hemiDia, dia);
    S.hemi.groundColor.copy(COR.hemiChaoNoite).lerp(COR.hemiChaoDia, dia);
    S.hemi.intensity = ((0.95 + 0.3 * S.il) * noite + 0.9 * dia) * (1 - 0.3 * kc);
    S.amb.color.copy(COR.ambNoite).lerp(COR.ambDia, dia);
    S.amb.intensity = 0.5 * noite + 0.32 * dia;
    S.luar.color.copy(COR.luar).lerp(COR.sol, dia).lerp(COR.solBaixo, crep * 0.8 * sstep(-0.1, 0.05, sEl));
    S.luar.intensity = ((0.35 + 0.65 * S.il) * noite + 1.25 * dia) * (1 - 0.6 * kc);
    const lLua = S.dirLuzLua, lSol = S.dirLuzSol.set(sd.x, Math.max(sd.y, 0.22), sd.z).normalize();
    S.dirLuz.copy(lLua).lerp(lSol, dia).normalize();
    // de dia o mar fica azul-esverdeado e bem mais escuro que o céu (para não sumir nele), com cristas e o sol faiscando
    S.mar.material.color.setRGB(1 - 0.58 * dia, 1 - 0.36 * dia, 1 - 0.48 * dia);
    S.mar.userData.uDia.value = dia * (1 - 0.6 * kc);
    S.mar.userData.uSol.value.set(sd.x, Math.max(sd.y, 0.08), sd.z);
    S.mar.userData.uCeu.value.copy(cA);
    S.mar.userData.uNevoaMar.value.copy(cM);
    // lua e sol
    // a lua some ao amanhecer e volta ao anoitecer; o sol só aparece de dia
    const vLua = (1 - sstep(-0.08, 0.1, sEl)) * (1 - 0.85 * kc); // na chuva a lua mal aparece entre as nuvens
    S.vLua = vLua;
    S.luaSprite.material.opacity = vLua;
    S.halo.material.opacity = S.halo.userData.base * vLua;
    S.aura.material.opacity = S.aura.userData.base * vLua;
    const vSol = sstep(-0.06, 0.02, sEl) * (1 - 0.85 * kc);
    S.vSol = vSol;
    S.sol.material.opacity = vSol; S.solBrilho.material.opacity = 0.55 * vSol;
    // janelas acesas e luzes da noite
    S.janelas.material.color.setRGB(1, 1, 1).lerp(COR.vidroDia, dia);
    for (const o of [S.brilhos[0], S.lampadas, S.farolCarro]) if (o) o.material.opacity = noite;
    if (S.nevoa) S.nevoa.material.opacity = 0.55 * noite;
    if (S.fachoMat) S.fachoMat.opacity = S.fachoMat.userData.base * (1 - 0.85 * dia);
    if (S.spot) S.spot.intensity = S.spot.userData.base * (1 - 0.9 * dia);
    // de dia as ruas têm movimento; à noite vale a regra da lua
    const gente = (S.pop * antesDoSino(h) * (1 - dia) + dia) * (1 - 0.5 * kc);
    contaGente(S.povo, Math.round(S.nP * gente));
    S.gente = gente;
    S.carrosVis = Math.round(S.nC * (S.pop + (1 - S.pop) * dia));
    S.pressa = (h >= 21 && h < 21 + 1 / 3 ? 2.5 : 1) * (1 + 0.5 * kc); // o sino e a chuva apressam o passo
  }
  // a lua e o sol ficam num ponto fixo do céu: a câmera gira e eles ficam onde estão
  function porNoCeu(dir, sprites) {
    for (const sp of sprites) { sp.visible = true; sp.position.copy(camera.position).addScaledVector(dir, 900); }
  }

  // a lua fica sempre logo acima da linha do mar que aparece na tela.
  // De cima, o mar some no nevoeiro bem abaixo do horizonte de verdade, então a lua desce junto com essa linha.
  const RAIO_LUA = Math.atan(52.5 / 900); // metade do tamanho da lua no céu (~3,3°)
  const FOLGA_LUA = 0.4 * Math.PI / 180;   // a borda de baixo fica um fio acima da água
  const dirLua = new THREE.Vector3();
  function porLua() {
    // a lua fica um fio acima da linha do horizonte, onde o mar escuro encontra o céu, igual em todas as fases e com qualquer tempo.
    // Antes ela ficava na linha onde o mar virava nevoeiro; agora o mar vai até o horizonte, então a linha que se vê é o próprio horizonte
    const eAlvo = RAIO_LUA + FOLGA_LUA; // ângulo do centro da lua
    S.eLua = S.eLua === undefined ? eAlvo : S.eLua + (eAlvo - S.eLua) * 0.12; // e sem trancos
    const e = S.eLua;
    const ld = S.luaSprite.userData.dir;
    const hz = Math.hypot(ld.x, ld.z);
    dirLua.set(ld.x / hz * Math.cos(e), Math.sin(e), ld.z / hz * Math.cos(e));
    // bem longe, atrás de tudo da cidade (o mar não grava profundidade, então não a cobre)
    const D = 1500, k = D / 900;
    for (const sp of [S.luaSprite, S.halo, S.aura]) {
      sp.visible = true;
      sp.position.copy(camera.position).addScaledVector(dirLua, D);
      sp.scale.set(sp.userData.esc * k, sp.userData.esc * k, 1);
    }
  }


  // ---------- sons (feitos aqui mesmo com Web Audio, nada baixado) ----------
  // desligados por padrão; o botão ♪ liga e desliga
  const Som = {
    ctx: null, on: false, mestre: null, ondasG: null, chuvaG: null,
    ruido(seg, marrom) {
      const c = this.ctx, n = Math.floor(c.sampleRate * seg), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      let ult = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (marrom) { ult = (ult + 0.02 * w) / 1.02; d[i] = ult * 3.5; } else d[i] = w;
      }
      return b;
    },
    iniciar() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const c = this.ctx = new AC();
      this.mestre = c.createGain(); this.mestre.gain.value = 0.9; this.mestre.connect(c.destination);
      this.branco = this.ruido(2, false);
      // ondas: ruído grave que cresce e recua devagar
      const om = c.createBufferSource(); om.buffer = this.ruido(4, true); om.loop = true;
      const of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 520;
      this.ondasG = c.createGain(); this.ondasG.gain.value = 0;
      om.connect(of); of.connect(this.ondasG); this.ondasG.connect(this.mestre); om.start();
      // chuva: chiado fino
      const ch = c.createBufferSource(); ch.buffer = this.branco; ch.loop = true;
      const cf = c.createBiquadFilter(); cf.type = 'highpass'; cf.frequency.value = 1400;
      const cf2 = c.createBiquadFilter(); cf2.type = 'lowpass'; cf2.frequency.value = 7000;
      this.chuvaG = c.createGain(); this.chuvaG.gain.value = 0;
      ch.connect(cf); cf.connect(cf2); cf2.connect(this.chuvaG); this.chuvaG.connect(this.mestre); ch.start();
      return true;
    },
    ligar(on) {
      if (on && !this.ctx && !this.iniciar()) return false;
      this.on = on;
      if (this.ctx) { if (on) this.ctx.resume(); else this.ctx.suspend(); }
      return true;
    },
    ativo() { return this.on && this.ctx && this.ctx.state === 'running'; },
    // a cada quadro: volume das ondas (mais alto de perto) e da chuva
    quadro(t, perto, chuva) {
      if (!this.ativo()) return;
      const agora = this.ctx.currentTime;
      const onda = (0.1 + 0.09 * (0.5 + 0.5 * Math.sin(t * 0.5)) + 0.05 * Math.max(0, Math.sin(t * 1.3 + 1))) * perto;
      this.ondasG.gain.setTargetAtTime(onda, agora, 0.25);
      this.chuvaG.gain.setTargetAtTime(0.16 * chuva, agora, 0.5);
    },
    // badalada: parciais de sino, que somem devagar
    sino(vol) {
      if (!this.ativo()) return;
      const c = this.ctx, t0 = c.currentTime, f = 196;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(this.mestre);
      [[0.5, 0.5, 6], [1, 0.8, 4.5], [1.19, 0.45, 3.5], [1.5, 0.3, 3], [2, 0.35, 2.6], [2.52, 0.18, 1.8], [3.01, 0.12, 1.3]].forEach(([r, a, dur]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = f * r; o.type = 'sine';
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a * vol, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(lp); o.start(t0); o.stop(t0 + dur + 0.1);
      });
    },
    // apito do trem: dois tons juntos, um longo e um curto (o do trem da meia-noite é mais grave)
    apito(vol, grave) {
      if (!this.ativo()) return;
      const c = this.ctx, t0 = c.currentTime;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.connect(this.mestre);
      const g = c.createGain(); g.gain.value = 0; g.connect(lp);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.5; vg.gain.value = 4; vib.connect(vg);
      for (const f of grave ? [233, 277, 311] : [415, 523, 622]) {
        const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; vg.connect(o.frequency);
        o.connect(g); o.start(t0); o.stop(t0 + 2.8);
      }
      vib.start(t0); vib.stop(t0 + 2.8);
      const v = 0.09 * vol;
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 0.12);
      g.gain.setValueAtTime(v, t0 + 1.2); g.gain.linearRampToValueAtTime(0, t0 + 1.55);
      g.gain.setValueAtTime(0, t0 + 1.8); g.gain.linearRampToValueAtTime(v, t0 + 1.9);
      g.gain.setValueAtTime(v, t0 + 2.3); g.gain.linearRampToValueAtTime(0, t0 + 2.7);
    },
    // freio: chiado agudo de metal com um sopro de ar, que vai sumindo enquanto o trem para
    freio(vol) {
      if (!this.ativo()) return;
      const c = this.ctx, t0 = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.branco; src.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 6;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16 * vol, t0 + 0.4);
      g.gain.setValueAtTime(0.16 * vol, t0 + 3.2); g.gain.exponentialRampToValueAtTime(0.001, t0 + 5.5);
      src.connect(bp); bp.connect(g); g.connect(this.mestre); src.start(t0); src.stop(t0 + 5.6);
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(3100, t0); o.frequency.linearRampToValueAtTime(2700, t0 + 5);
      og.gain.setValueAtTime(0, t0); og.gain.linearRampToValueAtTime(0.025 * vol, t0 + 0.8);
      og.gain.setValueAtTime(0.025 * vol, t0 + 3.6); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 5.4);
      o.connect(og); og.connect(this.mestre); o.start(t0); o.stop(t0 + 5.5);
    },
    // chiado de rádio sintonizando: ruído que estala e um assobio que acha a estação
    chiado(vol) {
      if (!this.ativo()) return;
      const c = this.ctx, t0 = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.branco; src.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t0);
      for (let i = 0; i < 9; i++) g.gain.linearRampToValueAtTime((i % 2 ? 0.05 : 0.14) * vol, t0 + 0.08 + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 1.6);
      src.connect(bp); bp.connect(g); g.connect(this.mestre); src.start(t0); src.stop(t0 + 1.7);
      const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(1400, t0); o.frequency.exponentialRampToValueAtTime(440, t0 + 1.1);
      og.gain.setValueAtTime(0, t0); og.gain.linearRampToValueAtTime(0.03 * vol, t0 + 0.3); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
      o.connect(og); og.connect(this.mestre); o.start(t0); o.stop(t0 + 1.5);
    },
    // trovão: ronco grave que chega um pouco depois do clarão
    trovao(atraso, vol) {
      if (!this.ativo()) return;
      const c = this.ctx, t0 = c.currentTime + atraso;
      const src = c.createBufferSource(); src.buffer = this.branco; src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t0); lp.frequency.exponentialRampToValueAtTime(90, t0 + 3.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.9 * vol, t0 + 0.12);
      g.gain.linearRampToValueAtTime(0.45 * vol, t0 + 0.6); g.gain.linearRampToValueAtTime(0.7 * vol, t0 + 0.9);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 4.2);
      src.connect(lp); lp.connect(g); g.connect(this.mestre);
      src.start(t0); src.stop(t0 + 4.4);
    }
  };
  const bSom = document.getElementById('b-som');
  function mostrarSom() {
    bSom.classList.toggle('ativo', Som.on);
    bSom.setAttribute('aria-pressed', Som.on ? 'true' : 'false');
    bSom.title = Som.on ? 'Desligar os sons' : 'Ligar os sons';
  }
  if (bSom) {
    mostrarSom();
    bSom.addEventListener('click', e => { e.stopPropagation(); Som.ligar(!Som.on); mostrarSom(); esconderDica(); });
  }
  document.addEventListener('visibilitychange', () => { if (Som.ctx && Som.on) { if (document.hidden) Som.ctx.suspend(); else Som.ctx.resume(); } });

  // ---------- painel do tempo ----------
  const ptRotulo = document.getElementById('pt-rotulo');
  const botoesTempo = [...document.querySelectorAll('#pt-botoes button')];
  let ultimoTempo = '';
  botoesTempo.forEach(b => b.addEventListener('click', () => { TEMPO.esc = b.dataset.tempo === 'hoje' ? null : b.dataset.tempo; }));
  function atualizarPainelTempo(tipo) {
    const r = (TEMPO.esc ? 'Tempo escolhido' : 'Tempo de hoje') + ' · ' + TEMPO_NOMES[tipo];
    if (r === ultimoTempo || !ptRotulo) return;
    ultimoTempo = r; ptRotulo.textContent = r;
    botoesTempo.forEach(b => {
      const sel = (b.dataset.tempo === 'hoje' && !TEMPO.esc) || b.dataset.tempo === TEMPO.esc;
      b.classList.toggle('ativa', sel); b.setAttribute('aria-pressed', sel ? 'true' : 'false');
    });
  }

  // onde a locomotiva para na estação: o meio do trem (9 vagões) em frente ao prédio da estação
  function sEstacao(mundo) {
    const est = mundo.predios.find(b => b.tipo === 'estacao'), rt = mundo.rotas.trem;
    if (!est || !rt) return null;
    const cu = est.tx + est.w / 2, cv = est.ty + est.d / 2;
    let melhor = null, dm = 1e9;
    for (let x = 0; x <= rt.len; x += 0.25) { const r = naRota(rt, x), d = Math.hypot(r.u - cu, r.v - cv); if (d < dm) { dm = d; melhor = x; } }
    return dm < 12 ? melhor + 4 * 1.7 : null;
  }

  // ---------- segredos de Lunaria ----------
  const SEG = {
    toques: 0, ultimoLocutor: -99, locutorProx: false, gazetaProx: false, porLugar: {}, ditas: new Set(), jornalVezes: 0, gazetaVista: false, olhosEm: 0,
    olhos: null, olhosProx: null, olhosAgora: false,
    homemForcado: null, pedirTrem: false, homemDia: null,
    aceno: null, acenoVisto: new Set(), acenoForcado: false, mira: null,
    servosForcado: null, servosVis: null, floresForcado: false
  };
  const diaN = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  // lua nova no dia n: a fase do meio-dia volta a zero entre ontem e hoje
  const faseDia = n => Lua.fase(new Date(n * 864e5 + 15 * 3600e3));
  function homemInfo(n) {
    for (let k = n; k > n - 35; k--) {
      if (faseDia(k) < faseDia(k - 1) && hash(k, 9, 551) < 0.45) { // só em algumas luas novas
        const dur = 1 + Math.floor(hash(k, 5, 333) * 4); // pelo menos um dia, e mais um pouco sorteado
        return { presente: n - k < dur, chegada: k, partida: k + dur };
      }
    }
    return { presente: false, chegada: null, partida: null };
  }
  // composição do trem de cada passagem: carga, passageiros ou misto, sempre com locomotiva e tênder
  const COMPS = new Map();
  function composicao(n, tipo) {
    const chave = tipo || n;
    if (COMPS.has(chave)) return COMPS.get(chave);
    const r = k => hash(n, k, 977);
    if (!tipo) { const q = r(0); tipo = q < 0.5 ? 'carga' : q < 0.78 ? 'passageiros' : 'misto'; }
    const c = ['loco', 'tender'], carga = ['fechado', 'gondola', 'tanque', 'prancha'];
    const carro = r(1) < 0.5 ? 'carroVerde' : 'carroVinho', outro = carro === 'carroVerde' ? 'carroVinho' : 'carroVerde';
    if (tipo === 'meiaNoite') c.push('carroVinho', 'carroVinho', 'carroVinho');
    else if (tipo === 'passageiros') { const m = 3 + Math.floor(r(2) * 3); for (let i = 0; i < m; i++) c.push(r(20 + i) < 0.2 ? outro : carro); }
    else if (tipo === 'carga') { const m = 4 + Math.floor(r(2) * 3); for (let i = 0; i < m; i++) c.push(carga[Math.floor(r(10 + i) * 4)]); c.push('guarda'); }
    else { c.push(carro, carro); const m = 2 + Math.floor(r(2) * 2); for (let i = 0; i < m; i++) c.push(carga[Math.floor(r(10 + i) * 4)]); c.push('guarda'); }
    if (COMPS.size > 50) COMPS.clear();
    COMPS.set(chave, c);
    return c;
  }
  // gente da plataforma. Cada pessoa segue um caminho (lista de pontos); quem espera fica parado no fim até o trem abrir.
  // Nas paradas comuns dos trens de passageiros sempre há alguém: quem desce, quem embarca, ou os dois.
  function caminhoDe(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum[cum.length - 1] || 0.01 }; }
  function plataforma() {
    const est = S.mundo.predios.find(b => b.tipo === 'estacao');
    return est ? { est, porta: [est.tx + 2.7, est.ty + 1.75], linha: est.ty + est.d + 0.55, borda: est.ty + est.d + 0.85 } : null;
  }
  function portasTrem(comp, cab, rt) {
    const portas = [];
    comp.forEach((k, i) => {
      if (!k.startsWith('carro')) return;
      const r = naRota(rt, cab - i * 1.7), ang = Math.atan2(r.du, r.dv), c = Math.cos(ang), sn = Math.sin(ang);
      for (const oz of [-0.56, 0.56]) {
        const u = r.u + 0.34 * c + oz * sn, v = r.v - 0.34 * sn + oz * c;
        if (u > 45.4 && u < 54.6) portas.push({ u, v, y: Math.max(Mo.alturaEm(S.mundo, r.u, r.v), 0.2) + 0.32 });
      }
    });
    return portas;
  }
  function desembarque(comp, cab, rt, qtos) {
    const P = plataforma(), portas = portasTrem(comp, cab, rt);
    if (!P || !portas.length) return;
    for (let i = 0; i < qtos && S.desce.lista.length < 8; i++) {
      const pt = portas.splice(Math.floor(Math.random() * portas.length), 1)[0];
      if (!pt) break;
      const para = [P.porta[0] + (Math.random() - 0.5) * 0.3, P.porta[1]];
      S.desce.lista.push({ c: caminhoDe([[pt.u, pt.v], [pt.u, P.linha], [para[0], P.linha], para]), s: -i * 0.6, y0: pt.y, ini: true, chapeu: Math.random() < 0.6, fase: Math.random() * 6 });
    }
  }
  // quem vai viajar sai da estação uns segundos antes do trem chegar e espera na beira da plataforma, de frente para o trilho
  function chegamViajantes(qtos) {
    const P = plataforma();
    if (!P) return;
    const lugares = [46.3, 47.6, 49.0, 50.3, 51.7, 53.0].sort(() => Math.random() - 0.5);
    for (let i = 0; i < qtos && S.desce.lista.length < 8; i++) {
      const wu = lugares[i] + (Math.random() - 0.5) * 0.4;
      S.desce.lista.push({ c: caminhoDe([P.porta, [P.porta[0], P.linha], [wu, P.linha], [wu, P.borda]]), s: -i * 1.1, espera: true, chapeu: Math.random() < 0.6, fase: Math.random() * 6 });
    }
  }
  // as portas abriram: quem esperava vai até a porta mais perto e entra
  function embarque(comp, cab, rt) {
    const portas = portasTrem(comp, cab, rt);
    let k = 0;
    for (const p of S.desce.lista) {
      if (!p.espera) continue;
      const a = p.c.pts[p.c.pts.length - 1];
      if (!portas.length) { voltaPraEstacao(p); continue; }
      const pt = portas.reduce((m, q) => Math.abs(q.u - a[0]) < Math.abs(m.u - a[0]) ? q : m);
      p.c = caminhoDe([a, [pt.u, a[1]], [pt.u, pt.v]]); p.s = -k++ * 0.35; p.espera = false; p.parado = false; p.fimNaPorta = true; p.y0 = pt.y;
    }
  }
  // o trem não veio (ou veio outro): quem esperava desiste e volta para dentro da estação
  function voltaPraEstacao(p) {
    const P = plataforma(); if (!P) return;
    const a = p.c.pts[p.c.pts.length - 1];
    p.c = caminhoDe([a, [a[0], P.linha], [P.porta[0], P.linha], P.porta]); p.s = 0; p.espera = false; p.parado = false; p.fimNaPorta = false;
  }
  function homemAgora() {
    if (SEG.homemForcado !== null) return SEG.homemForcado;
    const n = diaN(new Date());
    if (!SEG.homemDia || SEG.homemDia.n !== n) SEG.homemDia = Object.assign({ n }, homemInfo(n));
    return SEG.homemDia.presente;
  }
  // onde ele está agora (ou null): um lugar a cada três horas, e em uma de cada quatro ele não aparece
  function homemOnde() {
    const L = S.homemLugares; if (!L || !L.length) return null;
    const slot = Math.floor(Date.now() / (3 * 3600e3)) + (SEG.homemPulo || 0);
    if (SEG.homemForcado !== true && hash(slot, 5, 881) > 0.75) return null;
    const k = Math.floor(hash(slot, 2, 881) * L.length) % L.length;
    return { u: L[k][0], v: L[k][1], chave: slot + ':' + k };
  }
  // a Gazeta de amanhã: uma manchete do dia seguinte (o tempo dela bate com o sorteio de amanhã)
  const MANCHETES = [
    'Nevoeiro fecha o porto ao amanhecer',
    'Pescadores voltam cedo: "o mar estava quieto demais"',
    'Rádio sai do ar por onze minutos; ninguém na emissora sabe dizer por quê',
    'Trem de carga chega à estação com um vagão a mais',
    'Farol completa mais um ano sem apagar uma única noite',
    'Moradores contam o mesmo sonho, na mesma noite',
    'Coreto da praça amanhece pintado de branco; prefeitura diz que não mandou'
  ];
  function gazetaDeAmanha() {
    const am = new Date(Date.now() + 864e5), n = diaN(am);
    const tp = tempoDoDia(am), info = homemInfo(n);
    let m = MANCHETES[Math.floor(hash(n, 3, 404) * MANCHETES.length)];
    if (tp === 'tempestade') m = 'Tempestade à noite; barcos recolhidos mais cedo';
    else if (tp === 'chuva') m = 'Chuva o dia inteiro; feira da praça fica para depois';
    if (info.chegada === n) m = 'Trem fora de hora para na estação à meia-noite; desce um único passageiro';
    const data = String(am.getDate()).padStart(2, '0') + '/' + String(am.getMonth() + 1).padStart(2, '0');
    return `Edição de amanhã, ${data}: "${m}".`;
  }
  // o Locutor às vezes fala com quem está olhando: sobre o lugar tocado e o que a pessoa está fazendo
  // falas da rádio: a cada toque na casinha o Locutor diz outra coisa, conforme a hora do dia no mapa,
  // e só repete depois de passar por todas
  const FALAS_RADIO = {
    geral: [
      'Se você está ouvindo, a rádio está no ar. Se não está, eu continuo falando do mesmo jeito.',
      'Aqui é a Sussurros na Escuridão, a única rádio que pega em Lunaria. Ninguém nunca reclamou da concorrência.',
      'Recado para o dono do guarda-chuva preto esquecido no bar: ele continua lá. Ninguém quis mexer.',
      'Previsão para hoje: o mar vai fazer barulho de mar. O resto, a gente vê.',
      'Música agora, ouvinte. Uma valsa antiga que chegou aqui sem nome na capa.',
      'Lembrete: o ônibus sai da praça às seis. Não às seis e cinco.',
      'A antena chiou de novo agora há pouco. Se você ouviu uma segunda voz, não era eu.',
      'Pedido de ouvinte: um senhor quer saber quem deixa flores na porta dele toda quinta. Alguém sabe? Ninguém sabe.'
    ],
    manha: [
      'Bom dia, Lunaria. Os barcos já saíram, o café já passou e o nevoeiro está indo embora devagar.',
      'Manhã no ar. Notícia boa: o padeiro abriu. Notícia nenhuma além disso, o que também é bom.',
      'Bom dia do alto do morro, ouvinte. Programa da manhã: pouca música e muita conversa. Comigo.',
      'Os pescadores pedem silêncio no píer de manhã. Dizem que o peixe ouve. A gente respeita.',
      'Primeiro trem do dia já passou. Quem estava esperando carta, espere mais um pouco.'
    ],
    tarde: [
      'Tarde na Sussurros na Escuridão. Ainda não escureceu, mas a gente já sussurra, por costume.',
      'Boa tarde. O jornal chegou com a tinta ainda fresca. Leia antes que borre.',
      'Hora da sesta em Lunaria. Até o vento diminui. Só o mar não tira folga.',
      'Tarde de movimento na praça. Se você vir alguém conhecido, cumprimente. Se não vir, cumprimente também.',
      'Os barcos começam a voltar daqui a pouco. Conte quantos saíram e quantos voltam. É um costume daqui.'
    ],
    fim: [
      'Anoitecendo. O farol acaba de acender, e eu acendo a luz vermelha aqui da antena. Estamos de plantão.',
      'O ônibus das seis já foi. Quem ficou, ficou. Boa noite para você também.',
      'Fim de tarde, ouvinte. Hora de recolher a roupa do varal e as crianças da rua.',
      'Daqui a pouco o sino de São Judas toca as nove. Até lá, fique comigo.',
      'O céu está mudando de cor. Repare: em Lunaria ele escolhe as cores com cuidado.'
    ],
    noite: [
      'Agora sim, ouvinte. Sussurros na Escuridão no horário certo. Fique comigo até de manhã.',
      'Boa noite, Lunaria. Portas trancadas, janelas fechadas, rádio ligado. Nessa ordem.',
      'Madrugada no ar. Se o rádio chiar, não mexa no botão. Ele volta sozinho.',
      'Música para quem não dorme. E para quem acha que dorme.',
      'O farol deu mais uma volta. Eu conto daqui. Hoje já passou de mil.',
      'Notícia da noite: nenhuma. Em Lunaria, essa é a melhor notícia possível.',
      'Se alguém bater na sua porta a essa hora, ouvinte, pergunte o nome antes de abrir. E depois não abra.'
    ]
  };
  function periodoMapa() { const h = horaAtual(); return h >= 5.5 && h < 12 ? 'manha' : h >= 12 && h < 18 ? 'tarde' : h >= 18 && h < 21 ? 'fim' : 'noite'; }
  function falaDaRadio() {
    const per = periodoMapa();
    if (!SEG.radioSaco || SEG.radioSaco.per !== per || !SEG.radioSaco.lista.length) {
      const lista = FALAS_RADIO[per].concat(FALAS_RADIO.geral).sort(() => Math.random() - 0.5);
      if (lista[0] === SEG.radioUltima && lista.length > 1) lista.push(lista.shift()); // nunca a mesma duas vezes seguidas
      SEG.radioSaco = { per, lista };
    }
    const f = SEG.radioSaco.lista.shift();
    SEG.radioUltima = f;
    return f;
  }
  function frasePessoal(chave, sempre) {
    const aqui = SEG.porLugar[chave] || 0, hr = horaReal(), h = horaAtual(), t = relogio.elapsedTime;
    const perto = cam.dist < LIM.dMin + 10, horizonte = cam.pitch < 0.22;
    const chuva = tempoAgora() !== 'limpo', barcosFora = h > 6.4 && h < 16.6;
    const lugar = [], geral = [];
    const L = (cond, f) => { if (cond) lugar.push(f); };
    // a hora do dia no mapa: o Locutor muda de assunto de manhã, à tarde, ao anoitecer e de noite
    const manha = h >= 5.5 && h < 12, tarde = h >= 12 && h < 18, fim = h >= 18 && h < 21, noite = h >= 21 || h < 5.5, dia = manha || tarde;
    const Q = (cond, f) => { if (cond) geral.push(f); };
    switch (chave) {
      case 'farol':
        L(manha, 'Farol apagado de manhã. Ele não descansa, ouvinte. Só espera escurecer.');
        L(tarde, 'Ainda é tarde e você já veio ver o farol. Ele acende sozinho quando o sol baixa. Sozinho mesmo.');
        L(noite, 'Luz girando no escuro. Conte as voltas, ouvinte. Eu conto todas as noites e nunca dá o mesmo número.');
        L(true, 'Você tocou no farol e a luz nem piscou. Ela não pisca para qualquer um, ouvinte.');
        L(perto, 'Tão perto assim do farol? Não olhe direto para a luz. Ela guarda o rosto de quem olha.');
        L(aqui >= 2, 'De novo o farol, ouvinte. Ninguém sobe aquela escada há anos, e você aí, insistindo.');
        break;
      case 'casaFarol':
        L(dia, 'De dia a casa do faroleiro parece só abandonada. Volte à noite e me diga o que parece.');
        L(noite || fim, 'Casa do faroleiro a essa hora? Nem o vento entra lá depois que escurece.');
        L(true, 'Você bateu na porta da casa do faroleiro. Não precisa bater de novo. Ela ouviu.');
        L(aqui >= 2, 'Tocou duas vezes na casa vazia. Se alguém atender, não me conte.');
        break;
      case 'mansao':
        L(manha, 'A nova moradora abriu as cortinas cedo hoje. Abriu e ficou olhando a estrada.');
        L(tarde, 'Tarde quieta na mansão. Ninguém entrou, ninguém saiu. Desde que ela chegou, é assim.');
        L(noite, 'Luz acesa no andar de cima da mansão. A nova moradora dorme tarde. Feito você.');
        L(true, 'Curioso com a nova moradora, ouvinte? Ela também está curiosa. Com você.');
        L(perto, 'Chegou bem perto da mansão, hein. Cuidado, que daqui de cima dá para ver as cortinas mexendo.');
        break;
      case 'praia':
        L(manha, 'Areia molhada de manhã cedo. Os pescadores pisaram aí antes do sol, e você chegou depois.');
        L(tarde, 'Sol de tarde na praia, ouvinte. Aproveite. Aqui o calor vai embora antes da hora.');
        L(noite, 'Praia de noite? Escute as ondas e conte. Se alguma faltar, saia da areia.');
        L(true, `${S.mare.texto} agora, e você veio olhar a areia justo neste momento. Boa hora, ouvinte.`);
        L(perto, 'Olhando a areia de pertinho? Não pegue nada que a maré trouxe. Ela volta para buscar.');
        break;
      case 'pier':
        L(h >= 5.5 && h < 7, 'Os barcos acabaram de sair, ouvinte. Você chegou tarde para dar tchau.');
        L(h >= 16.4 && h < 18, 'Os barcos estão voltando. Conte quantos saíram e quantos voltam. Conte sempre.');
        L(barcosFora, 'Os barcos estão todos no mar e você aí, olhando as tábuas vazias. Elas agradecem a companhia.');
        L(!barcosFora, 'Barcos amarrados, redes guardadas. Pescador daqui não sai de noite, e você também não devia.');
        L(aqui >= 2, 'Tanta volta no píer, ouvinte. Está esperando alguém chegar pelo mar?');
        break;
      case 'porto':
        L(dia, 'Porto trabalhando, guindaste girando. Barulho bom, ouvinte. Barulho de cidade viva.');
        L(noite, 'Porto parado à noite. As caixas ficam aí sozinhas. Ninguém mexe em nada em Lunaria. Ninguém tem coragem.');
        L(true, 'Ficou olhando o guindaste um tempão, ouvinte. Os operários fazem a mesma coisa e chamam de trabalho.');
        L(aqui >= 2, 'De novo no porto. Se continuar assim, a prefeitura te contrata.');
        break;
      case 'sanatorio':
        L(manha, 'Hora do café no sanatório. Fila em silêncio, ouvinte. Sempre em silêncio.');
        L(noite, 'Luzes apagadas no sanatório. Quase todas.');
        L(true, 'Você tocou no sanatório. Lá dentro, alguém contou o toque.');
        L(aqui >= 2, `É a ${aqui + 1}ª vez que você toca no sanatório. Lá dentro, contaram cada uma.`);
        L(perto, 'Perto assim das grades? Quem está lá dentro também gosta de olhar para fora.');
        break;
      case 'praca':
        L(manha, 'Manhã na praça: jornal debaixo do braço, café no bar e você espiando. Bom dia, ouvinte.');
        L(h >= 18 && h < 18.2, 'O ônibus das seis está saindo agora, ouvinte. Se você queria ir junto, corra. Ou não.');
        L(h >= 18.2 || h < 6, 'O ônibus das seis já passou, ouvinte. Você estava olhando para outro lado.');
        L(h >= 12 && h < 18, 'Ainda dá tempo de pegar o ônibus das seis. Não que alguém pegue.');
        L(h >= 21.3 || h < 5, 'Praça vazia, coreto apagado, e você tocando nos bancos. Sente aí, mas não demore.');
        break;
      case 'prefeitura':
        L(dia, 'Expediente aberto na prefeitura. Pode entrar, ouvinte, mas não assine nada.');
        L(noite, 'Prefeitura fechada, relógio aceso. Ele trabalha de noite. Alguém precisa.');
        L(CICLO.fixa !== null || CICLO.rapido, 'Mexendo nas horas pelo menu, ouvinte? O relógio da prefeitura percebeu. Ele não gosta.');
        L(true, 'O relógio da torre está certinho. Não precisa conferir, ouvinte. Ele é o único que está.');
        break;
      case 'hotel':
        L(manha, 'Hóspedes descendo para o café no Maresia. Tem uma mesa posta a mais. Sempre tem.');
        L(noite, 'Recepção do Maresia acesa a noite inteira. Chega gente a qualquer hora. Sai pouca.');
        L(true, 'Quer um quarto? O recepcionista já escreveu seu nome no livro. Você nem precisou dizer.');
        L(aqui >= 2, 'Voltou ao Maresia. É sempre assim: quem olha uma vez, volta.');
        break;
      case 'bar':
        L(tarde, 'Ainda é cedo para o Âncora, ouvinte. Os de sempre já estão lá mesmo assim.');
        L(fim, 'Fim de tarde, primeira rodada no Âncora. Quem paga é sempre o último a chegar.');
        L(Som.on, 'Que bom que você ligou o som, ouvinte. No Âncora ninguém fica em silêncio por muito tempo.');
        L(!Som.on, 'Som desligado, ouvinte? Tudo bem. No Âncora eu falo mais baixo, mas continuo falando.');
        L(h >= 21.3 || h < 5, 'O Âncora ainda está aberto. O que não quer dizer que você deva entrar.');
        break;
      case 'jornal':
        L(manha, 'A Gazeta de hoje já saiu. A de amanhã a gente vê amanhã. Normalmente.');
        L(noite, 'Luz acesa na Gazeta a essa hora. Alguém está escrevendo o que ainda vai acontecer.');
        L(true, 'A Gazeta não vai publicar que você passou por aqui. Eu já contei para todo mundo.');
        L(aqui >= 2, 'Voltou à Gazeta, ouvinte. Está atrás de alguma notícia? Pergunte para mim, é mais rápido.');
        break;
      case 'cinema':
        L(tarde, 'Matinê hoje, ouvinte. Pouca gente. Os bons lugares são os do meio. Os do fundo já têm dono.');
        L(h >= 21 || h < 6, 'A última sessão acabou faz tempo. Você chegou tarde, mas chegou.');
        L(h >= 6 && h < 21, 'Tem sessão hoje, ouvinte. O pianista toca bem. Só não sente na última fileira.');
        break;
      case 'comercio':
        L(manha, 'Portas abrindo no comércio. O padeiro acordou antes de todo mundo. Antes até de mim.');
        L(h >= 21 || h < 6, 'Tudo fechado. Tocar na vitrine não abre, ouvinte. Já tentaram.');
        L(h >= 6 && h < 21, 'Passeando pelo comércio? O barbeiro já reparou em você. Ele repara em todo mundo.');
        break;
      case 'igreja':
        L(manha, 'Missa da manhã, ouvinte. O padre fala baixo e todo mundo escuta. Quase todo mundo.');
        L(noite, 'Igreja fechada a essa hora. São Judas fica acordado lá dentro. Causa perdida não tem horário.');
        L(hr >= 20.5 && hr < 21, 'Quase nove aí no seu relógio, ouvinte. Melhor estar em casa quando o sino terminar.');
        L(true, 'Tocou na igreja. O sino não toca fora de hora. Ainda bem.');
        break;
      case 'adro':
        L(tarde, 'O coveiro trabalha de tarde, quando a sombra das colinas chega no adro.');
        L(noite, 'Adro de noite, ouvinte? Ande devagar. E não leia os nomes em voz alta.');
        L(perto, 'Olhando os túmulos de pertinho, ouvinte? Eles também estão olhando.');
        L(true, 'Passeando pelo adro? O coveiro varreu agora há pouco. Pise com cuidado.');
        L(aqui >= 2, 'De novo no adro. Tem alguém aqui que você queira visitar?');
        break;
      case 'cabana':
        L(noite, 'Luz na cabana do coveiro. Ele dorme pouco. Diz que alguém precisa ficar de olho.');
        L(true, 'O coveiro viu você tocar na cabana dele. Ele acenou. Você não viu?');
        break;
      case 'posto':
        L(dia, 'O Dr. Voss atende de dia com fila na porta. Tosse, febre e uma ou outra coisa que ele não anota.');
        L(true, 'Sentindo alguma coisa, ouvinte? O doutor atende a qualquer hora. Até agora.');
        L(hr < 5, 'Procurando médico a essa hora? A luz do posto está acesa. Isso devia te tranquilizar.');
        break;
      case 'estacao':
        L(manha, 'Primeiro trem do dia, ouvinte. Gente com mala, gente com pressa. De manhã é tudo mais simples.');
        L(noite, 'Estação vazia de noite, banco frio, relógio andando. Se um trem parar agora, repare em quem desce.');
        L(S.trem.parado && !S.trem.especial, 'O trem parou e você correu para olhar. Conte quem desce, ouvinte. E conte quem sobe.');
        L(S.trem.parado && !!S.trem.especial, 'Trem fora de hora, e só um passageiro. Repare no chapéu, ouvinte, e depois finja que não reparou.');
        L(!S.trem.parado, 'Esperando o trem? Ele passa. Às vezes até para.');
        L(aqui >= 2, 'Você voltou à estação. Comprando bilhete de ida, por acaso?');
        break;
      case 'ferrovia':
        L(noite, 'Trilho frio de noite. Encoste o ouvido nele, ouvinte. Se ouvir trem, confira o relógio.');
        L(true, 'Seguindo os trilhos com o dedo, ouvinte? Eles entram no morro e você não vai querer ir atrás.');
        break;
      case 'radio':
        L(manha, 'Bom dia do alto do morro, ouvinte. Programa da manhã: pouca música e muita conversa. Comigo.');
        L(tarde, 'Tarde na Sussurros na Escuridão. Ainda não escureceu, mas a gente já sussurra, por costume.');
        L(noite, 'Agora sim, ouvinte. Sussurros na Escuridão no horário certo. Fique comigo até de manhã.');
        L(true, 'Você me achou, ouvinte. Pouca gente acha o caminho até aqui. Fica à vontade, só não mexe na antena.');
        L(perto, 'Perto assim da antena, você deve estar me ouvindo direto dentro da cabeça.');
        L(aqui >= 2, 'Voltou para me ver de novo? Fico lisonjeado. E um pouco desconfiado.');
        break;
      case 'estradaColinas':
        L(dia, 'De dia a Estrada das Colinas parece até bonita. Parece.');
        L(true, 'Pensando em ir embora, ouvinte? A estrada está aberta. Sempre está.');
        L(hr >= 22 || hr < 5, 'Estrada das Colinas a essa hora? Nem pensar. Fica aí na cidade, perto da luz.');
        break;
      case 'floresta':
        L(manha, 'Mata cheia de passarinho de manhã. Repare quando eles param de cantar.');
        L(noite, 'Mata de noite, ouvinte? Fique perto da luz da cidade. A mata tem a luz dela.');
        L(true, 'Você tocou na mata. Ela sentiu. Melhor tocar em outra coisa agora.');
        L(S.servos && S.servos.visible, 'Fogo na mata e você aí, olhando. Eu falei para fechar a janela.');
        break;
      case 'estrada':
        L(aqui >= 1, 'Rua da saída de novo, ouvinte. Uma vez para ir, outra para voltar. É sempre assim.');
        L(true, 'Olhando a saída da cidade? Ninguém vai te impedir. Só repare quantos voltam.');
        break;
      case 'colinas':
        L(true, 'Lá em cima venta muito à noite. Daí você não sente. Eu sinto.');
        L(horizonte, 'Olhando lá longe, depois das colinas? Não tem nada lá. Pelo menos, nada que eu possa contar.');
        break;
      case 'mar':
        L(manha, 'Mar calmo de manhã, barcos lá fora. A essa hora ele parece até gentil, ouvinte.');
        L(tarde, 'Sol batendo na água. Bonito, não é? Aproveite enquanto ele está de bom humor.');
        L(SEG.olhosEm && t - SEG.olhosEm < 90, 'Você também viu, não viu? Não comente com ninguém.');
        L(horizonte, 'Olhando o mar há tanto tempo, ouvinte? Cuidado. De tanto ser olhado, ele aprende o seu rosto.');
        L(true, 'Tocou na água? Agora o mar sabe que você existe. Não precisava.');
        break;
      case 'casas':
        L(manha, 'Café passando em todas as casas a essa hora. O cheiro chega até a rádio.');
        L(noite, 'Janelas apagando uma por uma depois do sino. Você chegou para ver a última.');
        L(S.cheia, 'Lua cheia e você batendo nas casas. Hoje ninguém vai abrir.');
        L(true, 'Essa família apagou a luz da sala quando você tocou. Educação, ouvinte: bata antes.');
        L(aqui >= 3, `É a ${aqui + 1}ª casa em que você mexe. Os vizinhos já estão comentando.`);
        break;
      case 'rua':
        L(manha, 'Manhã na rua: carroça de leite, gente indo trabalhar, e você no meio olhando tudo.');
        L(fim, 'Anoitecendo. O pessoal já anda mais rápido. Daqui a pouco o sino toca.');
        L(h >= 21.3 || h < 5, 'Andando pela rua depois do sino? Você e mais ninguém. Quase ninguém.');
        L(h >= 6 && h < 21, 'Rua movimentada hoje. Todo mundo andando depressa, e você aí, parado, olhando.');
        break;
      case 'servos':
        L(true, 'Você chegou perto demais, ouvinte. Eles não gostam de plateia.');
        break;
    }
    // o que a pessoa está fazendo, e a hora do dia
    Q(manha, 'Bom dia, ouvinte. Café tomado? Aqui na rádio é sempre a primeira xícara.');
    Q(tarde, 'Boa tarde, ouvinte. É a hora em que Lunaria parece uma cidade qualquer. Aproveite.');
    Q(fim, 'Anoitecendo em Lunaria. Minha hora favorita, ouvinte. A sua vai ser a próxima.');
    Q(hr >= 0 && hr < 4.5, 'Acordado a essa hora, ouvinte? Lunaria também não dorme. Só finge.');
    Q(hr >= 4.5 && hr < 6, 'Quase amanhecendo e você ainda aqui. Os pescadores já estão de pé. E você, já dormiu?');
    const linhaToques = `${aqui + 1} toques no mesmo lugar, ouvinte. O que tanto você procura aí?`;
    Q(aqui >= 3 && !SEG.ditas.has('#toques' + chave), linhaToques);
    Q(faseEsc !== null, 'Trocou a lua pelo menu, ouvinte? Aqui em Lunaria a gente sente quando alguém faz isso.');
    Q(CICLO.rapido, 'Passando o dia depressa? Para nós aqui ele passou correndo também. Obrigado por isso.');
    Q(chuva, 'Chovendo em Lunaria, e você aí tocando em tudo. Pelo menos aí deve estar seco.');
    Q(SEG.toques >= 25, 'Você já mexeu em quase tudo nesta cidade, ouvinte. Ela está começando a mexer em você.');
    let opcoes = lugar.filter(f => !SEG.ditas.has(f));
    if (!opcoes.length || (geral.length && Math.random() < 0.35)) opcoes = opcoes.concat(geral.filter(f => !SEG.ditas.has(f)));
    if (!opcoes.length && sempre && lugar.length + geral.length) {
      // com o modo ligado o Locutor nunca fica sem assunto: recomeça, sem repetir a última fala
      for (const f of lugar.concat(geral)) SEG.ditas.delete(f);
      SEG.ditas.delete('#toques' + chave);
      opcoes = (lugar.length ? lugar : geral).filter(f => f !== SEG.ultimaPessoal);
      if (!opcoes.length) opcoes = lugar.concat(geral);
    }
    if (!opcoes.length) return null;
    const f = opcoes[Math.floor(Math.random() * opcoes.length)];
    SEG.ditas.add(f); SEG.ultimaPessoal = f;
    if (f === linhaToques) SEG.ditas.add('#toques' + chave);
    return f;
  }
  function irPara(u, v, dist, yaw, pitch) {
    meta.u = u; meta.v = v;
    if (dist) meta.dist = dist;
    if (yaw !== undefined) meta.yaw = yaw;
    if (pitch !== undefined) meta.pitch = pitch;
    prender(); esconderDica();
  }
  // a janela dá para ser vista daqui? (virada para a câmera e sem nada no caminho)
  const vJan = new THREE.Vector3(), vJanA = new THREE.Vector3(), vJanB = new THREE.Vector3();
  function janelaVisivel(j, de) {
    if (j.n[0] * (de.x - j.p[0]) + j.n[2] * (de.z - j.p[2]) <= 0) return false;
    vJanB.set(j.p[0] + j.n[0] * 0.03, j.p[1], j.p[2] + j.n[2] * 0.03);
    vJanA.subVectors(vJanB, de); const d = vJanA.length(); vJanA.divideScalar(d);
    const n0 = ray.near, f0 = ray.far;
    ray.set(de, vJanA); ray.near = 0; ray.far = d - 0.08;
    const hits = ray.intersectObjects(S.tocaveis.filter(o => o !== S.janelas && o.visible), false);
    ray.near = n0; ray.far = f0;
    return hits.length === 0;
  }
  // olhos: sempre dentro da enseada (água funda entre as duas pontas), num ponto que a câmera esteja vendo
  const vOlho = new THREE.Vector3();
  function pontoNoMar(forcado) {
    const L = S.enseada;
    if (!L.length) return null;
    const vistos = [];
    for (let k = 0; k < 160; k++) {
      const p = L[Math.floor(Math.random() * L.length)];
      vOlho.set(p[0], 1.1, p[1]);
      if (vOlho.distanceTo(camera.position) > 170) continue;
      vOlho.project(camera);
      if (vOlho.z < 1 && Math.abs(vOlho.x) < 0.75 && vOlho.y > -0.75 && vOlho.y < 0.6) vistos.push(p);
      if (vistos.length >= 6) break;
    }
    if (vistos.length) return vistos[Math.floor(Math.random() * vistos.length)];
    if (forcado && !SEG.olhosIndo) { SEG.olhosIndo = true; irPara(S.enseadaMeio[0], S.enseadaMeio[1], 75, Math.atan2(-MAR_DIR.x, -MAR_DIR.z), 0.32); }
    return null;
  }

  // ---------- bastidores: escondido no menu, para testar os segredos ----------
  // cinco toques rápidos na linha do tempo ("Tempo de hoje") mostram os botões
  const bastidores = document.getElementById('bastidores');
  let toquesTempo = [];
  if (ptRotulo && bastidores) ptRotulo.addEventListener('click', () => {
    const agora = performance.now();
    toquesTempo = toquesTempo.filter(x => agora - x < 2200); toquesTempo.push(agora);
    if (toquesTempo.length >= 5) { toquesTempo = []; bastidores.hidden = !bastidores.hidden; marcarBastidores(); }
  });
  const acoesBastidores = {
    olhos() { SEG.olhosAgora = true; SEG.olhosIndo = false; SEG.olhosPedido = relogio.elapsedTime; },
    locutor() { SEG.locutorProx = true; },
    trem() { SEG.pedirTrem = true; const e = S.mundo.predios.find(b => b.tipo === 'estacao'); if (e) irPara(e.tx + 3, e.ty + 3, 34, cam.yaw, 0.5); },
    homem() {
      // ligado: ele aparece já, num lugar diferente a cada vez que o botão é ligado
      SEG.homemForcado = !homemAgora();
      if (SEG.homemForcado) {
        SEG.homemPulo = (SEG.homemPulo || 0) + 1 + Math.floor(Math.random() * 3);
        const o = homemOnde(); if (o) irPara(o.u, o.v, 60);
      }
    },
    gazeta() { SEG.gazetaProx = true; escolher('jornal', null, null); if (selecao && selecao.alvo) irPara(selecao.alvo.x, selecao.alvo.z, 40); },
    janela() {
      SEG.acenoForcado = true; SEG.acenoPausa = 0;
      // a janela acesa mais perto que a câmera consegue ver de frente, sem casa ou árvore no meio
      const lista = S.janelasAceno.filter(j => !SEG.acenoVisto.has(j))
        .sort((a, b) => Math.hypot(a.p[0] - cam.u, a.p[2] - cam.v) - Math.hypot(b.p[0] - cam.u, b.p[2] - cam.v));
      for (const j of lista.slice(0, 60)) {
        const base = Math.atan2(j.n[0], j.n[2]);
        for (const dy of [0, 0.45, -0.45]) for (const pt of [0.35, 0.6]) {
          const tu = j.p[0] + j.n[0] * 0.5, tv = j.p[2] + j.n[2] * 0.5;
          const ya = base + dy, cp = Math.cos(pt), y0 = Math.max(1, Mo.alturaEm(S.mundo, tu, tv));
          vJan.set(tu + Math.sin(ya) * cp * LIM.dMin, y0 + Math.sin(pt) * LIM.dMin, tv + Math.cos(ya) * cp * LIM.dMin);
          if (janelaVisivel(j, vJan)) { irPara(tu, tv, LIM.dMin, ya, pt); return; }
        }
      }
    },
    servos() { SEG.servosForcado = SEG.servosForcado ? null : true; if (SEG.servosForcado) irPara(90.5, 28.5, 40); },
    flores() { SEG.floresForcado = !SEG.floresForcado; },
    sintonizar() { desbloqueiaSintonia(); },
    zerarSintonia() { SINTONIA.aberta = false; SINTONIA.ligada = false; SEG.radioSeq = 0; guardaSintonia(); mostraSintonia(); }
  };
  document.querySelectorAll('#bastidores button').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const f = acoesBastidores[b.dataset.seg];
    if (f && S) { abrirPainel(false); f(); marcarBastidores(); }
  }));
  // os três que ligam e desligam mostram se estão ligados
  function marcarBastidores() {
    if (!S) return;
    const ligado = { servos: !!SEG.servosForcado, flores: !!SEG.floresForcado, homem: homemAgora() };
    document.querySelectorAll('#bastidores button').forEach(b => {
      if (b.dataset.seg in ligado) b.classList.toggle('ativa', ligado[b.dataset.seg]);
    });
  }

  // posição de um barco no caminho entre o píer (0) e o mar (1)
  function noCaminho(b, x) {
    let d = clamp(x, 0, 1) * b.tot;
    for (let j = 0; j < b.segs.length; j++) {
      if (d <= b.segs[j] || j === b.segs.length - 1) {
        const a = b.pts[j], c = b.pts[j + 1], f = b.segs[j] ? clamp(d / b.segs[j], 0, 1) : 0;
        return { u: a[0] + (c[0] - a[0]) * f, v: a[1] + (c[1] - a[1]) * f, du: c[0] - a[0], dv: c[1] - a[1] };
      }
      d -= b.segs[j];
    }
  }
  const tmpV = new THREE.Vector3();

  // ---------- quadro a quadro ----------
  const relogio = new THREE.Clock();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3(), eixoY = new THREE.Vector3(0, 1, 0);
  function por(im, i, u, y, v, ang, sx, sy, sz, ox, oz) {
    q.setFromAxisAngle(eixoY, ang);
    const c = Math.cos(ang), s = Math.sin(ang);
    pos.set(u + (ox || 0) * c + (oz || 0) * s, y, v - (ox || 0) * s + (oz || 0) * c);
    esc.set(sx, sy, sz);
    m4.compose(pos, q, esc); im.setMatrixAt(i, m4);
  }
  // uma pessoinha: pernas e braços balançam quando ela anda (anda = 0 parada, 1 andando)
  function pintaGente(G, i, u, y, v, ang, fase, anda, chapeu) {
    const sw = Math.sin(fase) * 0.06 * anda, b = Math.abs(Math.sin(fase)) * 0.022 * anda;
    por(G.pernas, 2 * i, u, y, v, ang, 0.065, 0.19, 0.07, -0.048, sw);
    por(G.pernas, 2 * i + 1, u, y, v, ang, 0.065, 0.19, 0.07, 0.048, -sw);
    por(G.corpos, i, u, y + 0.17 + b, v, ang, 0.2, 0.31, 0.15);
    por(G.bracos, 2 * i, u, y + 0.21 + b, v, ang, 0.05, 0.25, 0.06, -0.125, -sw * 0.8);
    por(G.bracos, 2 * i + 1, u, y + 0.21 + b, v, ang, 0.05, 0.25, 0.06, 0.125, sw * 0.8);
    por(G.cabecas, i, u, y + 0.48 + b, v, ang, 0.13, 0.14, 0.13);
    if (chapeu) { por(G.abas, i, u, y + 0.615 + b, v, ang, 0.22, 0.025, 0.22); por(G.copas, i, u, y + 0.635 + b, v, ang, 0.135, 0.075, 0.135); }
    else { por(G.abas, i, u, y + 0.6 + b, v, ang, 0.14, 0.035, 0.14, 0, -0.01); por(G.copas, i, u, -9, v, 0, 0.01, 0.01, 0.01); }
  }
  function contaGente(G, n) {
    G.corpos.count = G.cabecas.count = G.abas.count = G.copas.count = n; G.pernas.count = G.bracos.count = 2 * n;
    for (const k in G) if (G[k].isInstancedMesh) G[k].instanceMatrix.needsUpdate = true;
  }
  const vEsp = new THREE.Vector3();
  function quadro() {
    requestAnimationFrame(quadro);
    if (!S) return;
    const dt = Math.min(0.05, relogio.getDelta());
    const t = relogio.elapsedTime;
    // câmera suave
    const k = Math.min(1, dt * 9);
    for (const c of ['u', 'v', 'yaw', 'pitch', 'dist']) cam[c] += (meta[c] - cam[c]) * k;
    posicionarCamera();
    camera.updateMatrixWorld();
    // hora do dia
    if (CICLO.rapido) { CICLO.hora = (CICLO.hora + dt * 24 / DIA_RAPIDO) % 24; }
    const hora = horaAtual();
    // tempo: a chuva chega e vai embora devagar
    const tipo = tempoAgora();
    const kAlvo = tipo === 'tempestade' ? 1 : tipo === 'chuva' ? 0.7 : 0;
    TEMPO.k = TEMPO.k === null ? kAlvo : TEMPO.k + (kAlvo - TEMPO.k) * Math.min(1, dt * 0.5);
    if (Math.abs(TEMPO.k - kAlvo) < 0.003) TEMPO.k = kAlvo;
    aplicarHora(hora);
    atualizarPainelHora(hora);
    atualizarPainelTempo(tipo);
    // céu acompanha a câmera; a lua e o sol também
    if (S.vLua > 0.01) porLua();
    else S.luaSprite.visible = S.halo.visible = S.aura.visible = false;
    if (S.vSol > 0.01) porNoCeu(S.sd, [S.sol, S.solBrilho]); else S.sol.visible = S.solBrilho.visible = false;
    // sombra segue o que está na tela
    const yA = alturaAlvo();
    S.luar.target.position.set(cam.u, yA, cam.v);
    S.luar.position.set(cam.u + S.dirLuz.x * 150, yA + S.dirLuz.y * 150, cam.v + S.dirLuz.z * 150);
    const raio = clamp(cam.dist * 0.75, 30, 90);
    const sc = S.luar.shadow.camera;
    if (sc.right !== raio) { sc.left = sc.bottom = -raio; sc.right = sc.top = raio; sc.updateProjectionMatrix(); }
    for (const o of scene.children) if (o.userData.seguir) o.position.copy(camera.position); else if (o.userData.seguirChao) o.position.set(camera.position.x, o.position.y, camera.position.z);

    const anima = !reduzir;
    if (anima) S.mar.userData.uT.value = t;
    if (S.pivo) S.pivo.rotation.y = -t * 0.7;
    if (S.luzRadio) S.luzRadio.visible = (t % 1.6) < 0.55;
    if (S.cinema) S.cinema.material.opacity = ((Math.floor(t * 4) % 3 === 0) ? 1 : 0.5) * (1 - S.dia);
    if (anima) {
      const brilhoMar = (0.15 + 0.5 * (S.il + (1 - S.il) * S.dia)) * (1 - 0.3 * S.dia);
      S.cint[0] && (S.cint[0].material.opacity = brilhoMar * (0.5 + 0.5 * Math.sin(t * 2.1)));
      S.cint[1] && (S.cint[1].material.opacity = brilhoMar * (0.5 + 0.5 * Math.sin(t * 2.1 + 3.1)));
      if (S.brilhos[0]) S.brilhos[0].material.size = 2.6 + 0.15 * Math.sin(t * 5.3);
    }
    if (S.nevoa && anima) {
      const pa = S.nevoa.geometry.attributes.position, base = S.nevoa.userData.base;
      for (let i = 0; i < base.length; i++) {
        pa.setX(i, base[i][0] + Math.sin(t * 0.12 + i) * 3);
        pa.setZ(i, base[i][2] + Math.cos(t * 0.1 + i * 1.7) * 2);
      }
      pa.needsUpdate = true;
    }

    // raios nas noites de tempestade: um clarão duplo que acende a cidade por um instante
    {
      const R = S.raio;
      if (tipo === 'tempestade' && TEMPO.k > 0.6 && !reduzir) {
        if (R.prox === null) R.prox = t + 3 + Math.random() * 6;
        if (t >= R.prox) {
          R.ini = t; R.prox = t + 5 + Math.random() * 9;
          Som.trovao(0.8 + Math.random() * 1.7, 0.5 + Math.random() * 0.5);
        }
      } else R.prox = null;
      const x = t - R.ini;
      const f = x < 0 || x > 0.5 ? 0 : x < 0.07 ? 1 : x < 0.14 ? 0.25 : x < 0.24 ? 0.85 : 0.85 * (1 - (x - 0.24) / 0.26);
      const fn = f * (1 - 0.7 * S.dia);
      if (S.ceu) S.ceu.material.color.setScalar(1 + 2.2 * fn);
      if (fn > 0) {
        S.hemi.intensity += 1.6 * fn; S.amb.intensity += 0.7 * fn;
        scene.background.lerp(COR.relampago, 0.45 * fn); scene.fog.color.lerp(COR.relampago, 0.3 * fn);
      }
    }
    // chuva caindo
    {
      const g = S.gotas, kc = TEMPO.k || 0;
      g.visible = kc > 0.02;
      if (g.visible) {
        g.material.opacity = (0.28 + 0.2 * (1 - S.dia)) * kc;
        g.material.color.set(S.dia > 0.5 ? 0xc6d0dc : 0x8e9fbc);
        const pa = g.geometry.attributes.position.array, sem = g.userData.sem;
        const L = clamp(cam.dist * 1.1, 34, 120), Hc = clamp(cam.dist * 0.45, 16, 46), y0 = yA - 4;
        const tt = reduzir ? 3 : t;
        for (let i = 0; i < sem.length; i++) {
          const [a, b, c, vv] = sem[i];
          const x = cam.u - L / 2 + (((a * 997 - cam.u - tt * 2.2) % L) + L) % L;
          const z = cam.v - L / 2 + (((b * 991 - cam.v) % L) + L) % L;
          const y = y0 + Hc * (1 - (((c + tt * 1.6 * vv / Hc * 18) % 1) + 1) % 1);
          const j = i * 6;
          pa[j] = x; pa[j + 1] = y; pa[j + 2] = z;
          pa[j + 3] = x - 0.22; pa[j + 4] = y - 1.1; pa[j + 5] = z;
        }
        g.geometry.attributes.position.needsUpdate = true;
      }
    }
    // sino das nove
    if (S.sino) {
      const ant = S.horaAntes;
      if (ant !== null && ant < 21 && hora >= 21 && hora - ant < 0.5) {
        const esp = CICLO.rapido ? 1.1 : 2.6;
        S.badaladas = Array.from({ length: 9 }, (_, i) => ({ t: t + 0.3 + i * esp, tocou: false }));
      }
      let flash = 0, anelX = -1;
      for (const bd of S.badaladas) {
        const x = t - bd.t;
        if (x >= 0 && !bd.tocou) {
          bd.tocou = true;
          const dist = Math.hypot(cam.u - S.sino.pos.x, cam.v - S.sino.pos.z) + cam.dist * 0.5;
          Som.sino(clamp(1.2 - dist / 220, 0.25, 1) * 0.3);
        }
        if (x >= 0 && x < 0.6) flash = Math.max(flash, 1 - x / 0.6);
        if (x >= 0 && x < 2) anelX = x;
      }
      if (S.badaladas.length && t > S.badaladas[S.badaladas.length - 1].t + 2.5) S.badaladas = [];
      S.sino.flash.material.opacity = flash;
      S.sino.anel.visible = anelX >= 0;
      if (anelX >= 0) {
        const r = 2 + anelX * 7;
        S.sino.anel.scale.set(r, r, 1);
        S.sino.anel.material.opacity = 0.55 * (1 - anelX / 2);
      }
    }
    // meia-noite de algumas luas novas: chega o trem fora de hora, e dele desce só o homem de chapéu
    {
      const ant = S.horaAntes;
      if (ant !== null && ant > 23.5 && hora < 0.5 && SEG.homemForcado === null && !S.trem.especial) {
        const n = diaN(new Date()), info = homemInfo(n);
        SEG.homemDia = null;
        if (info.chegada === n) S.trem.especial = { ini: t, novo: true, partiu: false };
      }
      // botão de teste: o trem da meia-noite chega agora, para, o homem de chapéu desce, e o trem parte
      if (SEG.pedirTrem && !S.trem.especial) {
        SEG.pedirTrem = false;
        S.trem.especial = { ini: t, novo: false, partiu: false, teste: true };
      }
    }
    S.horaAntes = hora;
    // barcos de pesca: saem às 5h40, 6h e 6h20, levam uns 40 minutos até o mar, e voltam a partir das 16h40
    for (let i = 0; i < S.barcos.length; i++) {
      const b = S.barcos[i], m = b.mesh;
      const ida = clamp((hora - b.sai) / 0.67, 0, 1), volta = clamp((hora - b.volta) / 0.67, 0, 1);
      const x = sstep(0, 1, ida) * (1 - sstep(0, 1, volta));
      const p = noCaminho(b, x);
      const deriva = sstep(0.85, 1, x);
      const u = p.u + deriva * Math.sin(t * 0.07 + i * 2) * 1.6, v = p.v + deriva * Math.cos(t * 0.06 + i * 3) * 1.1;
      m.position.set(u, b.y + 0.05 * Math.sin(t * 1.7 + i * 2.1), v);
      // de proa para onde vai; no mar, balança devagar; atracado, como no píer
      const sinal = volta > 0 ? -1 : 1;
      let ang = Math.atan2(-p.dv * sinal, p.du * sinal);
      if (deriva > 0) ang += Math.sin(t * 0.05 + i) * 0.6 * deriva;
      const casa = 1 - sstep(0, 0.1, x);
      if (casa > 0) { let d = -ang; d = Math.atan2(Math.sin(d), Math.cos(d)); ang += d * casa; }
      m.rotation.set(0, ang, 0.05 * Math.sin(t * 1.3 + i));
    }
    // o vapor e os veleiros: de dia saem, somem no mar, voltam e param um pouco; à noite e na tempestade ficam no ponto de partida
    {
      const diaMar = hora > 6.8 && hora < 17.6 && tempoAgora() !== 'tempestade';
      S.maisBarcos.forEach((b, i) => {
        let x = 0, volta = false;
        if (diaMar) {
          // espera no cais, vai com velocidade de barco, fica um tempo lá fora (no nevoeiro), volta
          const T = b.tot / b.vel, C = 2 * b.espera + 2 * T;
          const f = ((t + b.fase * C) % C + C) % C, suave = k => k - Math.sin(2 * Math.PI * k) / (2 * Math.PI);
          if (f < b.espera) x = 0;
          else if (f < b.espera + T) x = suave((f - b.espera) / T);
          else if (f < 2 * b.espera + T) x = 1;
          else { x = 1 - suave((f - 2 * b.espera - T) / T); volta = true; }
        }
        const p = noCaminho(b, x), m = b.mesh;
        if (x !== b.xAntes && b.xAntes !== undefined) {
          const sg = volta ? -1 : 1, alvo = Math.atan2(p.du * sg, p.dv * sg);
          let d = alvo - b.ang; d = Math.atan2(Math.sin(d), Math.cos(d));
          b.ang += d * Math.min(1, dt * 1.2);
        }
        b.xAntes = x;
        m.position.set(p.u, 0.04 * Math.sin(t * 1.4 + i * 2.3), p.v);
        m.rotation.set(0.03 * Math.sin(t * 1.1 + i), b.ang, (b.vela && x > 0 && x < 1 ? 0.12 : 0.03) * (0.7 + 0.3 * Math.sin(t * 0.9 + i)));
      });
    }
    // espuma do mar em volta de cada barco que está na água
    {
      const UB = S.mar.userData.uBarcos.value, lista = S.barcos.map(b => b.mesh).concat(S.maisBarcos.map(b => b.mesh));
      for (let k = 0; k < UB.length; k++) {
        const m = lista[k];
        if (!m || !m.visible) { UB[k].set(0, 0, 0); continue; }
        if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
        const bs = m.geometry.boundingSphere;
        vEsp.copy(bs.center); m.localToWorld(vEsp);
        UB[k].set(vEsp.x, vEsp.z, Math.max(0.6, bs.radius * 0.85));
      }
    }
    // reflexo da lua no mar: na direção dela, mais forte quanto mais cheia (nada na lua nova)
    {
      const UL = S.mar.userData;
      // (a lua fica baixa, quase na linha do mar; o reflexo usa um pouco mais de altura para a trilha de luz aparecer na água)
      if (S.luaSprite.visible) UL.uLua.value.set(dirLua.x, Math.max(Math.abs(dirLua.y), 0.15), dirLua.z).normalize();
      UL.uLuaK.value = S.luaSprite.visible ? clamp(S.il, 0, 1) * clamp(S.vLua, 0, 1) : 0;
    }

    // ---------- segredos ----------
    const noiteK = 1 - S.dia;
    let sobrenatural = (S.cheia ? 0.3 : 0) * noiteK;
    // olhos no mar: na lua cheia, à noite, de vez em quando (uma vez a cada 1 a 4 minutos de tela)
    {
      const podeOlhos = S.cheia && S.dia < 0.3 && (TEMPO.k || 0) < 0.5;
      if (!podeOlhos) SEG.olhosProx = null;
      else if (SEG.olhosProx === null) SEG.olhosProx = t + 60 + Math.random() * 180;
      if (!SEG.olhos && (SEG.olhosAgora || (SEG.olhosProx !== null && t >= SEG.olhosProx))) {
        const forcado = SEG.olhosAgora;
        const pm = pontoNoMar(forcado);
        if (pm) { SEG.olhos = { ini: t, u: pm[0], v: pm[1] }; SEG.olhosEm = t; SEG.olhosAgora = false; SEG.olhosIndo = false; SEG.olhosProx = null; }
        else if (!forcado) SEG.olhosProx = t + 20; // a enseada não está na tela: tenta de novo daqui a pouco
        else if (t - (SEG.olhosPedido || t) > 6) { SEG.olhosAgora = false; SEG.olhosIndo = false; }
      }
      const O = SEG.olhos;
      if (O) {
        const x = t - O.ini, D = 2.2;
        let a = x < 0.35 ? x / 0.35 : x > D - 0.45 ? Math.max(0, (D - x) / 0.45) : 1;
        if (x > 1.0 && x < 1.14) a *= 0.08; // uma piscada
        const vx = Math.cos(cam.yaw), vz = -Math.sin(cam.yaw); // direita da tela no chão
        const sep = 2.4, y = 1.1;
        S.olhos[0].position.set(O.u - vx * sep, y, O.v - vz * sep);
        S.olhos[1].position.set(O.u + vx * sep, y, O.v + vz * sep);
        S.olhoBrilho.position.set(O.u, y, O.v);
        for (const o of S.olhos) { o.visible = true; o.scale.set(3.4, 1.7, 1); o.material.opacity = a; }
        S.olhoBrilho.visible = true; S.olhoBrilho.scale.set(16, 9, 1); S.olhoBrilho.material.opacity = 0.35 * a;
        sobrenatural = Math.max(sobrenatural, a);
        if (x > D) { SEG.olhos = null; for (const o of S.olhos.concat(S.olhoBrilho)) o.visible = false; }
      }
    }
    // homem de chapéu. Chega no trem da meia-noite: desce na plataforma, para um instante e some.
    // Nos dias seguintes aparece em lugares diferentes da cidade (um lugar a cada três horas, nem sempre).
    // Quando a câmera chega perto ele ainda fica uns três segundos olhando de volta, e só então some daquele lugar.
    {
      const h = S.homem, C = SEG.homemDesce;
      if (C) {
        C.s += dt * 0.55;
        const fim = C.c.len, s0 = clamp(C.s, 0, fim);
        let i = 1; while (i < C.c.pts.length - 1 && C.c.cum[i] < s0) i++;
        const [au, av] = C.c.pts[i - 1], [bu, bv] = C.c.pts[i], seg = C.c.cum[i] - C.c.cum[i - 1] || 1, f = (s0 - C.c.cum[i - 1]) / seg;
        const u = au + (bu - au) * f, v = av + (bv - av) * f, chao = Mo.alturaEm(S.mundo, u, v);
        const plat = Mo.alturaEm(S.mundo, C.c.pts[1][0], C.c.pts[1][1]);
        h.position.set(u, i === 1 ? C.y0 + (plat - C.y0) * clamp(f * 1.6, 0, 1) : chao, v);
        if (C.s < fim) h.rotation.y = Math.atan2(bu - au, bv - av);
        else if (C.s > fim + 0.9) h.rotation.y = Math.atan2(camera.position.x - h.position.x, camera.position.z - h.position.z);
        h.visible = C.s > 0 && C.s < fim + 2.2;
        if (C.s >= fim + 2.2) SEG.homemDesce = null;
        sobrenatural = Math.max(sobrenatural, 0.35);
      } else {
        let estado = homemAgora();
        const E = S.trem.especial;
        if (E && E.novo && !E.partiu) estado = false; // ainda está no trem
        const onde = estado ? homemOnde() : null;
        if (onde && SEG.homemLugarVis !== onde.chave) {
          SEG.homemLugarVis = onde.chave; SEG.homemPerto = null;
          h.position.set(onde.u, Mo.alturaEm(S.mundo, onde.u, onde.v), onde.v);
        }
        const d = camera.position.distanceTo(h.position);
        if (onde) {
          if (d < 32) { if (SEG.homemPerto == null) SEG.homemPerto = t; }
          else if (d > 40) SEG.homemPerto = null;
          if (SEG.homemPerto != null && t - SEG.homemPerto > 2.8) SEG.homemSumiu = onde.chave;
        }
        h.visible = !!onde && SEG.homemSumiu !== onde.chave;
        if (h.visible) {
          h.rotation.y = Math.atan2(camera.position.x - h.position.x, camera.position.z - h.position.z);
          sobrenatural = Math.max(sobrenatural, 0.25 * noiteK + 0.15);
        }
      }
    }
    // a janela que acena: lua cheia, zoom no máximo, uma janela acesa bem no meio da tela
    {
      const A = SEG.aceno;
      if (!A && (SEG.acenoForcado || (S.cheia && S.dia < 0.3 && t > (SEG.acenoPausa || 0))) && cam.dist < LIM.dMin + 6) {
        // de tempos em tempos procura a janela acesa mais perto do meio da tela que dá para ver
        let melhor = SEG.mira ? SEG.mira.j : null;
        if (!SEG.miraAte || t >= SEG.miraAte) {
          SEG.miraAte = t + 0.3;
          const perto = [];
          for (const j of S.janelasAceno) {
            if (SEG.acenoVisto.has(j)) continue;
            const d = Math.hypot(j.p[0] - cam.u, j.p[2] - cam.v);
            if (d < 2.2) perto.push([d, j]);
          }
          perto.sort((a, b) => a[0] - b[0]);
          melhor = null;
          for (const [, j] of perto.slice(0, 4)) if (janelaVisivel(j, camera.position)) { melhor = j; break; }
        }
        if (melhor && SEG.mira && SEG.mira.j === melhor) {
          if (t - SEG.mira.t > 1.2) {
            SEG.aceno = { j: melhor, ini: t }; SEG.acenoVisto.add(melhor); SEG.acenoForcado = false;
            const ang = Math.atan2(melhor.n[0], melhor.n[2]);
            for (const [m, f] of [[S.sil, 0.012], [S.apagada, 0.008]]) {
              m.position.set(melhor.p[0] + melhor.n[0] * f, melhor.p[1], melhor.p[2] + melhor.n[2] * f);
              m.rotation.set(0, ang, 0);
            }
            S.sil.scale.set(melhor.w * 0.9, melhor.h * 0.95, 1);
            S.apagada.scale.set(melhor.w * 1.04, melhor.h * 1.04, 1);
            S.sil.visible = true; S.apagada.visible = false;
          }
        } else SEG.mira = melhor ? { j: melhor, t } : null;
      }
      if (SEG.aceno) {
        const x = t - SEG.aceno.ini;
        // aparece parada, ergue o braço, acena devagar umas três vezes, baixa o braço, e a luz apaga
        let q = 0;
        if (x > 0.4 && x < 0.6) q = 1;
        else if (x >= 0.6 && x < 2.6) q = 2 + Math.round((0.5 + 0.5 * Math.sin((x - 0.6) * Math.PI * 2 * 1.5 - Math.PI / 2)) * 5);
        else if (x >= 2.6 && x < 2.8) q = 1;
        S.sil.material.map = TEX_SIL[q];
        sobrenatural = Math.max(sobrenatural, 0.8);
        if (x > 3.15) { S.sil.visible = false; S.apagada.visible = true; SEG.aceno = null; SEG.mira = null; SEG.acenoPausa = t + 90; }
      }
    }
    // Servos da Lua: em algumas noites de lua cheia (sorteadas pela data), na mata
    {
      const n = diaN(new Date(Date.now() - 6 * 3600e3)); // a noite conta como uma só, até de manhã
      const hoje = S.cheia && S.dia < 0.35 && hash(n, 9, 777) < 0.4;
      const vis = SEG.servosForcado ? true : hoje;
      if (vis !== SEG.servosVis) {
        SEG.servosVis = vis; S.servos.visible = vis;
        for (const a of S.arvSai) { a.o.setMatrixAt(a.i, vis ? m4.makeScale(0, 0, 0) : a.mm); a.o.instanceMatrix.needsUpdate = true; }
      }
      if (vis) {
        // parados em roda, de frente para o fogo e com os pés no chão; de tempos em tempos erguem os braços juntos
        const ciclo = (t % 14) / 14, ergue = sstep(0.55, 0.65, ciclo) * (1 - sstep(0.85, 0.95, ciclo));
        S.vultos.forEach((v, k) => {
          const ang = k / S.vultos.length * Math.PI * 2 + 0.2;
          const x = Math.cos(ang) * 1.7, z = Math.sin(ang) * 1.7;
          v.position.set(x, Mo.alturaEm(S.mundo, S.servos.position.x + x, S.servos.position.z + z) - S.servos.position.y, z);
          v.rotation.y = Math.atan2(-x, -z);
          const U = v.userData, curva = (1 - ergue) * (0.25 + 0.12 * Math.sin(t * 0.9 + k * 0.7));
          U.cab.rotation.x = curva; // cabeça baixa, rezando; sobe quando os braços sobem
          for (const b of U.bracos) b.rotation.x = -0.35 - 2.0 * ergue;
        });
        const fl = 0.75 + 0.25 * Math.sin(t * 11) * Math.sin(t * 7.3);
        S.luzFogo.intensity = 1.4 * fl;
        const F = S.fogo.userData, ch = F.chamas, cor = new THREE.Color();
        // cada bloco de chama nasce na brasa, sobe balançando, encolhe e passa de amarelo a laranja e vermelho
        ch.userData.base.forEach((b, k) => {
          const f = (t * b.v + b.f) % 1, tam = (1 - f) * (0.17 - 0.05 * ((k % 3) / 2)) + 0.02;
          const x = b.x * (1 - f * 0.7) + Math.sin(t * 6 + k) * 0.03 * f, z = b.z * (1 - f * 0.7) + Math.cos(t * 5 + k) * 0.03 * f;
          por(ch, k, x, 0.02 + f * 0.62, z, k * 0.7, tam, tam * 1.3, tam);
          ch.setColorAt(k, cor.setRGB(1, 0.92 - 0.6 * f, 0.55 - 0.5 * f));
        });
        ch.instanceMatrix.needsUpdate = true; ch.instanceColor.needsUpdate = true;
        const fa = F.faiscas.geometry.attributes.position;
        for (let k = 0; k < fa.count; k++) {
          const f = (t * (0.35 + (k % 5) * 0.06) + k * 0.137) % 1;
          fa.setXYZ(k, Math.sin(k * 3.1 + t * 0.7) * 0.2 * f + Math.sin(t * 3 + k) * 0.05, 0.3 + f * 2.2, Math.cos(k * 2.3 + t * 0.6) * 0.2 * f);
        }
        fa.needsUpdate = true;
        const fu = F.fumacaFogo.geometry.attributes.position;
        for (let k = 0; k < fu.count; k++) { const f = (t * 0.12 + k / fu.count) % 1; fu.setXYZ(k, Math.sin(t * 0.3 + k) * 0.3 * f, 1 + f * 3.2, f * 0.4); }
        fu.needsUpdate = true;
        F.chao.material.opacity = 0.42 * fl; F.brasa.material.color.setRGB(1, 0.3 + 0.12 * fl, 0.06);
        sobrenatural = Math.max(sobrenatural, 0.45 * noiteK);
      } else S.luzFogo.intensity = 0;
    }
    // flores lunaria: brilham mais quando alguma coisa do outro lado está por perto
    if (S.floresBrilho) {
      if (SEG.floresForcado) sobrenatural = 1;
      // sobe e desce devagar, sem tremer
      const alvo = Math.max(noiteK, SEG.floresForcado ? 0.7 : 0) * (0.08 + 0.85 * sobrenatural);
      SEG.floresK = (SEG.floresK || 0) + (alvo - (SEG.floresK || 0)) * Math.min(1, dt * 1.5);
      const k = SEG.floresK * (0.9 + 0.1 * Math.sin(t * 1.3));
      S.floresBrilho.material.opacity = k;
      S.floresBrilho.visible = k > 0.01;
      S.floresIm.material.emissive.setRGB(0.55 * k, 0.48 * k, 0.75 * k);
    }

    // gente
    const H = (u, v) => Mo.alturaEm(S.mundo, u, v);
    S.pessoas.forEach((a, i) => {
      if (anima) {
        if (a.pausa > 0) a.pausa -= dt;
        else { a.s += a.vel * dt * S.pressa; if (S.pressa === 1 && Math.random() < dt * 0.04) a.pausa = 1 + Math.random() * 4; }
      }
      const r = naRota(a.r, a.s), sg = sentido(a.r, a.s, a.vel);
      const ang = Math.atan2(r.du * sg, r.dv * sg);
      const y = H(r.u, r.v);
      pintaGente(S.povo, i, r.u, y, r.v, ang, t * 8 * S.pressa + i * 1.7, a.pausa > 0 ? 0 : 1, a.chapeu);
    });
    // carros e ônibus
    const fc = S.farolCarro && S.farolCarro.geometry.attributes.position;
    const pintaCarro = (i, u, v, du, dv, comp, alt) => {
      const ang = Math.atan2(du, dv), y = H(u, v);
      por(S.latarias, i, u, y + 0.08, v, ang, 0.42, 0.22 * alt, comp);
      por(S.cabines, i, u, y + 0.08 + 0.22 * alt, v, ang, 0.36, 0.17 * alt, comp * 0.5, 0, -comp * 0.1);
      if (fc) {
        const L = Math.hypot(du, dv) || 1, fx = du / L, fz = dv / L;
        fc.setXYZ(i * 2, u + fx * comp * 0.55 + fz * 0.12, y + 0.22, v + fz * comp * 0.55 - fx * 0.12);
        fc.setXYZ(i * 2 + 1, u + fx * comp * 0.55 - fz * 0.12, y + 0.22, v + fz * comp * 0.55 + fx * 0.12);
      }
    };
    S.carros.forEach((a, i) => {
      if (i >= S.carrosVis) {
        por(S.latarias, i, 0, -20, 0, 0, 0.01, 0.01, 0.01); por(S.cabines, i, 0, -20, 0, 0, 0.01, 0.01, 0.01);
        if (fc) { fc.setXYZ(i * 2, 0, -50, 0); fc.setXYZ(i * 2 + 1, 0, -50, 0); }
        return;
      }
      if (anima) a.s += a.vel * dt;
      const r = naRota(a.r, a.s), sg = sentido(a.r, a.s, a.vel);
      pintaCarro(i, r.u, r.v, r.du * sg, r.dv * sg, 0.85, 1);
    });
    // ônibus no ponto, no fim da tarde, fora da lua cheia
    const iB = S.carros.length;
    const min = hora * 60;
    if (!S.cheia && min >= 17 * 60 + 40 && min <= 18 * 60 + 10) {
      const [bu, bv] = S.mundo.ref.pontoOnibus;
      pintaCarro(iB, bu, bv, 1, 0, 1.9, 1.5);
    } else {
      por(S.latarias, iB, 0, -20, 0, 0, 0.01, 0.01, 0.01); por(S.cabines, iB, 0, -20, 0, 0, 0.01, 0.01, 0.01);
      if (fc) { fc.setXYZ(iB * 2, 0, -50, 0); fc.setXYZ(iB * 2 + 1, 0, -50, 0); }
    }
    S.latarias.count = S.cabines.count = iB + 1;
    if (fc) fc.needsUpdate = true;
    // trem: passa de tempos em tempos
    {
      const ciclo = 95, dur = 32, rt0 = S.mundo.rotas.trem, TUN = S.mundo.tuneis || { oeste: -1e9, leste: 1e9 };
      let rt = rt0;
      let kk = ((t + 40 - 0) % ciclo + ciclo) % ciclo;
      // trem com carros de passageiros para na estação quase sempre (8 em 10); o de carga, uma vez ou outra (1 em 4)
      const nCiclo = Math.floor((t + 40) / ciclo);
      const vel = rt.len * 1.25 / dur, A = 3;
      const temCarro = c => c.some(k => k.startsWith('carro'));
      const pararNo = c => S.trem.sEst !== null && hash(c, 7, 61) < (temCarro(composicao(c)) ? 0.8 : 0.25);
      // quantos descem e quantos embarcam numa parada comum: de 0 a 3 cada, mas nunca ninguém nos dois
      const fluxo = c => { let d = Math.floor(hash(c, 4, 71) * 4), e = Math.floor(hash(c, 3, 71) * 4); if (d + e === 0) { if (hash(c, 5, 71) < 0.5) d = 1; else e = 1; } return { d, e }; };
      let ESPERA = 8, parar = pararNo(nCiclo), especial = false;
      let comp = composicao(nCiclo);
      // o trem da meia-noite da lua nova: para mais tempo, sem fumaça e sem luz, apito grave, ninguém embarca e só o homem de chapéu desce.
      // Entra já perto da boca do túnel, para aparecer logo.
      const E = S.trem.especial;
      const sBoca = TUN.oeste - rt0.pts[0][0], kEntra = Math.max(0, (sBoca - 4 + 20) / vel);
      if (E) {
        const ke = t - E.ini + kEntra;
        if (ke < dur + 16 + 2 * A) { kk = ke; ESPERA = 16; parar = S.trem.sEst !== null; especial = true; comp = composicao(0, 'meiaNoite'); }
        else { S.trem.especial = null; S.trem.pular = nCiclo; }
      }
      // a linha atravessa a cidade: cada trem vem de um túnel, sorteado a cada passagem (o da meia-noite sempre do oeste).
      // No sentido contrário a rota é a mesma, percorrida de trás para frente, e a parada fica no mesmo lugar da plataforma.
      const voltaDe = c => hash(c, 3, 197) < 0.5;
      const sEstDe = c => S.trem.sEst === null ? null : voltaDe(c) ? rt0.len - S.trem.sEst + 2 * 4 * 1.7 : S.trem.sEst;
      const volta = !especial && voltaDe(nCiclo), dir = volta ? -1 : 1;
      if (volta) rt = S.trem.rtVolta || (S.trem.rtVolta = rotaInvertida(rt0));
      const sEst = especial ? S.trem.sEst : sEstDe(nCiclo);
      // viajantes saem da estação uns segundos antes de um trem de passageiros que vai parar
      if (S.trem.sEst !== null) {
        const kBase = ((t + 40) % ciclo + ciclo) % ciclo;
        for (const c of [nCiclo, nCiclo + 1]) {
          const tChega = (sEstDe(c) + 20) / vel - A;
          const kc = kBase - (c - nCiclo) * ciclo;
          if (!E && S.trem.viajantes !== c && kc >= tChega - 14 && kc < tChega - 3 && !(S.trem.pular >= c) && pararNo(c) && temCarro(composicao(c))) {
            S.trem.viajantes = c;
            chegamViajantes(fluxo(c).e);
          }
        }
      }
      // se o trem da meia-noite chega, ninguém fica esperando por ele
      if (especial) for (const p of S.desce.lista) if (p.espera) voltaPraEstacao(p);
      if (!especial && S.trem.pular !== undefined && nCiclo <= S.trem.pular) kk = 1e9; // não sobrepõe o trem comum
      let cab = vel * kk - 20, durEf = dur, kParado = -1;
      if (parar) {
        const tS = (sEst + 20) / vel, t1 = tS - A, t2 = tS + A, t3 = t2 + ESPERA;
        if (kk >= t1 && kk < t2) cab = sEst - vel * (t2 - kk) * (t2 - kk) / (4 * A);
        // chiado do freio quando começa a frear
        if (kk >= t1 && kk < t2 && S.trem.freou !== (especial ? 'E' + E.ini : nCiclo)) {
          S.trem.freou = especial ? 'E' + E.ini : nCiclo;
          const r0 = naRota(rt, sEst);
          Som.freio(clamp(1.3 - (Math.hypot(cam.u - r0.u, cam.v - r0.v) + cam.dist * 0.5) / 160, 0.2, 1));
        }
        else if (kk >= t2 && kk < t3) cab = sEst;
        else if (kk >= t3 && kk < t3 + 2 * A) cab = sEst + vel * (kk - t3) * (kk - t3) / (4 * A);
        else if (kk >= t3 + 2 * A) cab = sEst + vel * A + vel * (kk - t3 - 2 * A);
        durEf = dur + ESPERA + 2 * A;
        // apito curto na hora de sair da estação
        const saiu = kk >= t3;
        if (especial) E.partiu = saiu;
        if (saiu && S.trem.parado) {
          const r0 = naRota(rt, sEst);
          Som.apito(clamp(1.3 - (Math.hypot(cam.u - r0.u, cam.v - r0.v) + cam.dist * 0.5) / 160, 0.2, 1), especial);
        }
        S.trem.parado = kk >= t2 && !saiu;
        if (S.trem.parado) kParado = Math.min(kk - t2, t3 - kk);
      } else S.trem.parado = false;
      // portas: abrem um segundo depois de parar e fecham um pouco antes de sair
      const abre = kParado < 0 ? 0 : clamp((kParado - 1) / 0.6, 0, 1);
      if (S.trem.parado && !S.trem.desceu && abre >= 1) {
        S.trem.desceu = true;
        if (!especial && temCarro(comp)) { desembarque(comp, cab, rt, fluxo(nCiclo).d); embarque(comp, cab, rt); }
        // no trem da meia-noite desce uma pessoa só: o homem de chapéu, pela porta do vagão do meio
        if (especial && (E.novo || E.teste)) {
          const P = plataforma(), portas = portasTrem(comp, cab, rt).filter(q => P && q.v < P.borda + 1.2);
          if (P && portas.length) {
            const pt = portas[Math.floor(portas.length / 2)];
            SEG.homemDesce = { c: caminhoDe([[pt.u, pt.v], [pt.u, P.borda - 0.1], [pt.u - 0.5, P.linha + 0.1]]), s: -0.4, y0: pt.y };
          }
        }
      }
      if (!S.trem.parado) S.trem.desceu = false;
      const fa = S.fumaca.geometry.attributes.position, ft = S.farolTrem.geometry.attributes.position;
      let mostrou = false;
      const usados = {};
      for (const k in S.vagoes) usados[k] = 0;
      for (let i = 0; i < comp.length; i++) {
        const s = cab - i * 1.7;
        if (kk > durEf || s < 0 || s > rt.len) continue;
        const r = naRota(rt, s);
        // fora das bocas dos túneis o vagão está dentro do morro: não aparece
        if (r.u < TUN.oeste - 0.8 || r.u > TUN.leste + 0.8) continue;
        const y = Math.max(H(Math.min(Math.max(r.u, TUN.oeste + 0.6), TUN.leste - 0.6), r.v), 0.2) + 0.1;
        const ang = Math.atan2(r.du, r.dv), V = S.vagoes[comp[i]], n = usados[comp[i]]++;
        por(V.base, n, r.u, y, r.v, ang, 1, 1, 1);
        if (V.luz) por(V.luz, n, r.u, y, r.v, ang, 1, 1, 1);
        if (V.portaF) { por(V.portaF, n, r.u, y, r.v, ang, 1, 1, 1, 0, -0.13 * abre); por(V.portaT, n, r.u, y, r.v, ang, 1, 1, 1, 0, 0.13 * abre); }
        if (i === 0) {
          mostrou = true;
          // a fumaça e o farol só aparecem do lado de fora do túnel
          const fz = r.u + 0.66 * dir, dentro = especial || fz < TUN.oeste + 0.2 || fz > TUN.leste - 0.2;
          for (let j = 0; j < 8; j++) {
            const fu = fz - dir * (j * 0.6 + ((t * 0.8) % 0.6));
            if (dentro || fu < TUN.oeste + 0.3 || fu > TUN.leste - 0.3) fa.setXYZ(j, 0, -50, 0);
            else fa.setXYZ(j, fu, y + 1.05 + j * 0.22, r.v + Math.sin(t + j) * 0.15);
          }
          const fl = r.u + 0.85 * dir;
          if (especial || fl > TUN.leste - 0.1 || fl < TUN.oeste + 0.1) ft.setXYZ(0, 0, -50, 0); else ft.setXYZ(0, fl, y + 0.65, r.v);
        }
      }
      for (const k in S.vagoes) {
        const V = S.vagoes[k];
        for (const im of [V.base, V.luz, V.portaF, V.portaT]) if (im) { im.count = usados[k]; im.instanceMatrix.needsUpdate = true; }
        if (V.luz) V.luz.visible = !especial && S.dia < 0.75;
      }
      if (!mostrou) { for (let j = 0; j < 8; j++) fa.setXYZ(j, 0, -50, 0); ft.setXYZ(0, 0, -50, 0); }
      // apito quando o trem sai do túnel
      if (mostrou && !S.trem.fora) {
        const r0 = naRota(rt, Math.max(0, Math.min(rt.len, cab)));
        const dist = Math.hypot(cam.u - r0.u, cam.v - r0.v) + cam.dist * 0.5;
        Som.apito(clamp(1.3 - dist / 160, 0.2, 1), especial);
      }
      S.trem.fora = mostrou;
      fa.needsUpdate = true; ft.needsUpdate = true;
    }
    // gente da plataforma: anda pelo caminho; quem espera fica parado na beira, olhando o trilho
    {
      const D = S.desce;
      let n = 0;
      for (const p of D.lista) {
        if (p.parado) { if (t - p.desde > 50) voltaPraEstacao(p); }
        else {
          p.s += dt * 0.6;
          if (p.s >= p.c.len) { if (p.espera) { p.parado = true; p.desde = t; p.s = p.c.len; } else { p.fim = true; continue; } }
        }
        if (p.s < 0) continue;
        const C = p.c;
        let i = 1; while (i < C.pts.length - 1 && C.cum[i] < p.s) i++;
        const a = C.pts[i - 1], b = C.pts[i], f = clamp((p.s - C.cum[i - 1]) / (C.cum[i] - C.cum[i - 1] || 1), 0, 1);
        const u = a[0] + (b[0] - a[0]) * f, v = a[1] + (b[1] - a[1]) * f;
        // no degrau do vagão: na altura da porta
        const naPorta = (p.ini && p.s < 0.25) || (p.fimNaPorta && p.s > C.len - 0.25);
        const y = naPorta ? p.y0 : H(u, v);
        const ang = p.parado ? Math.atan2(0, 1) : Math.atan2(b[0] - a[0], b[1] - a[1]);
        pintaGente(D, n, u, y, v, ang, t * 8 + p.fase, p.parado ? 0 : 1, p.chapeu);
        n++;
      }
      D.lista = D.lista.filter(p => !p.fim);
      contaGente(D, n);
    }
    for (const im of [S.latarias, S.cabines]) im.instanceMatrix.needsUpdate = true;
    for (const k in S.povo) S.povo[k].instanceMatrix.needsUpdate = true;

    // marcador
    if (selecao && selecao.alvo) {
      S.marca.visible = true;
      S.marca.position.copy(selecao.alvo); S.marca.position.y += Math.abs(Math.sin(t * 3)) * 0.5;
      S.marca.rotation.y = t * 1.5;
    } else S.marca.visible = false;

    // ondas mais altas de perto do mar
    if (Som.on) Som.quadro(t, clamp(1.35 - cam.dist / 140, 0.35, 1), TEMPO.k || 0);

    // a borda da tampa fica sempre abaixo da borda de baixo da lua (que segue a linha do mar a 275 de distância)
    {
      const hl = Math.max(1, Math.sin(cam.pitch) * cam.dist + 2), ab = Math.max(0.5, camera.position.y + 0.2);
      const r = Math.min(270, 265 * ab / hl);
      S.tampaMar.scale.set(r / 270, 1, r / 270);
      S.tampaMar.position.x = camera.position.x; S.tampaMar.position.z = camera.position.z;
    }
    renderer.render(scene, camera);
  }

  // ---------- início ----------
  ajustar();
  setTimeout(() => {
    try {
      montar();
      prender();
      carregando.style.display = 'none';
      setTimeout(esconderDica, 9000);
      requestAnimationFrame(quadro);
    } catch (e) { falhar(e); }
  }, 30);
  // virando a noite (ou o dia do mês), refaz a cena
  setInterval(() => { if (faseEsc === null && S && Lua.mare(new Date(), S.p).texto !== S.mare.texto) montar(); }, 10 * 60 * 1000);
})(window);
