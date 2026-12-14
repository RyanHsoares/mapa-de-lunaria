// Fase da lua e maré aproximada, calculadas a partir da data real.
(function (G) {
  'use strict';
  const SINODICO = 29.530588853; // dias
  const LUA_NOVA_REF = Date.UTC(2000, 0, 6, 18, 14) / 86400000; // uma lua nova conhecida

  const NOMES = [
    'Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa',
    'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante'
  ];

  // p: 0 = nova, 0.5 = cheia
  function fase(data) {
    const dias = data.getTime() / 86400000;
    let p = ((dias - LUA_NOVA_REF) / SINODICO) % 1;
    if (p < 0) p += 1;
    return p;
  }

  function iluminacao(p) {
    return (1 - Math.cos(2 * Math.PI * p)) / 2;
  }

  function nome(p) {
    return NOMES[Math.floor(p * 8 + 0.5) % 8];
  }

  // Maré semidiurna aproximada: alta perto da passagem da lua pelo meridiano,
  // que acontece por volta do meio-dia na lua nova e da meia-noite na cheia.
  // Retorna nivel de 0 (baixa) a 1 (alta) e se está subindo.
  function mare(data, p) {
    const horas = data.getHours() + data.getMinutes() / 60;
    const passagem = (12 + p * 24) % 24;
    const ang = 2 * Math.PI * (horas - passagem) / 12.42;
    const sizigia = 0.55 + 0.45 * Math.abs(Math.cos(2 * Math.PI * p));
    const nivel = 0.5 + 0.5 * Math.cos(ang) * sizigia;
    const subindo = -Math.sin(ang) > 0;
    let texto;
    if (nivel > 0.78) texto = 'Maré alta';
    else if (nivel < 0.22) texto = 'Maré baixa';
    else texto = subindo ? 'Maré enchendo' : 'Maré vazando';
    return { nivel, subindo, texto };
  }

  // Grupo usado para os textos: nova, crescente, cheia, minguante
  function grupo(p) {
    const il = iluminacao(p);
    if (il < 0.04) return 'nova';
    if (il > 0.96) return 'cheia';
    return p < 0.5 ? 'crescente' : 'minguante';
  }

  G.Lua = { fase, iluminacao, nome, mare, grupo };
  if (typeof module !== 'undefined') module.exports = G.Lua;
})(typeof window !== 'undefined' ? window : globalThis);
