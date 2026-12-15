// 🐍 Kit da colagem de papel (v15.0). Roda no navegador (dentro do HyperFrames). Lê window.CENAS (já conferidas por
// robo/reel-colagem.js), window.FALA (legenda palavra por palavra) e window.DURACAO; monta as cenas no DOM e uma
// linha do tempo GSAP pausada em window.__timelines.main. Texto só entra por textContent (nada de HTML vindo da IA).
(function () {
  const L = 1080, T = window.DURACAO, CENAS = window.CENAS || [], FALA = window.FALA || [];
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const novo = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  // borda rasgada: polígono com dentes pseudoaleatórios (semente fixa → sai igual em todo quadro)
  function rasgado(semente, dentes = 26, amp = 1.6) {
    let s = semente; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const p = [];
    for (let i = 0; i <= dentes; i++) p.push(`${(100 * i / dentes).toFixed(1)}% ${(r() * amp).toFixed(2)}%`);
    for (let i = 0; i <= dentes / 3; i++) p.push(`${(100 - r() * amp * 0.6).toFixed(2)}% ${(100 * i / (dentes / 3)).toFixed(1)}%`);
    for (let i = dentes; i >= 0; i--) p.push(`${(100 * i / dentes).toFixed(1)}% ${(100 - r() * amp).toFixed(2)}%`);
    for (let i = Math.floor(dentes / 3); i >= 0; i--) p.push(`${(r() * amp * 0.6).toFixed(2)}% ${(100 * i / (dentes / 3)).toFixed(1)}%`);
    return `polygon(${p.join(',')})`;
  }
  function recorte(texto, cls, semente, giro) {
    const e = novo('div', 'recorte ' + (cls || ''), texto);
    e.style.clipPath = rasgado(semente); e.style.transform = `rotate(${giro || 0}deg)`;
    return e;
  }
  function fita(x, y, giro) { const f = novo('div', 'fita'); Object.assign(f.style, { left: x + 'px', top: y + 'px', transform: `rotate(${giro}deg)` }); return f; }
  // texto com o trecho grifado (o trecho já foi conferido no servidor: está dentro do texto)
  function comGrifo(el, texto, grifo) {
    const i = grifo ? texto.toLowerCase().indexOf(grifo.toLowerCase()) : -1;
    if (i < 0) { el.appendChild(document.createTextNode(texto)); return; }
    el.appendChild(document.createTextNode(texto.slice(0, i)));
    const g = novo('span', 'grifo'); g.appendChild(novo('span', 'marca')); g.appendChild(novo('span', 'tx', texto.slice(i, i + grifo.length)));
    el.appendChild(g);
    el.appendChild(document.createTextNode(texto.slice(i + grifo.length)));
  }
  // fonte que cabe: diminui até caber na largura e na altura pedidas
  function caber(el, max, min, alturaMax) {
    let f = max; el.style.fontSize = f + 'px';
    while (f > min && (el.scrollWidth > el.clientWidth + 2 || el.offsetHeight > alturaMax)) { f -= 6; el.style.fontSize = f + 'px'; }
    return f;
  }
  // recorte de uma linha que não pode passar da tela: diminui a fonte
  function caberLinha(el, max, min, largura) {
    let f = max; el.style.fontSize = f + 'px';
    while (f > min && el.offsetWidth > largura) { f -= 4; el.style.fontSize = f + 'px'; }
  }

  // medidas dependem da fonte (Anton): rodam agora e de novo quando as fontes terminam de carregar
  const ajustes = [], medir = f => { ajustes.push(f); f(); };
  const tl = gsap.timeline({ paused: true });
  const raiz = $('#cenas');
  CENAS.forEach((c, i) => {
    const el = novo('div', 'cena' + (c.final ? ' final' : '')); el.id = 'c' + i; raiz.appendChild(el);
    const ini = c.ini, dur = Math.max(0.6, c.fim - c.ini), sem = 7 + i * 13;
    // entrada da cena: "papel batendo" (clarão curto + tranco)
    tl.set(el, { visibility: 'visible' }, ini);
    if (i) { tl.set('#c' + (i - 1), { visibility: 'hidden' }, ini);
      tl.fromTo('#flash', { opacity: .55 }, { opacity: 0, duration: .18, ease: 'power2.out', immediateRender: false }, ini); }
    tl.fromTo(el, { scale: 1.06, rotation: i % 2 ? 1.2 : -1.2 }, { scale: 1, rotation: 0, duration: .35, ease: 'back.out(2.2)', immediateRender: false }, ini);
    const a = ini + 0.1;

    if (c.tipo === 'frase') {
      if (c.linha) { const r = recorte(c.linha, 'linha1', sem, -2); el.appendChild(r); el.appendChild(fita(60, 350, -24)); medir(() => caberLinha(r, 80, 40, 920));
        tl.from(r, { y: -80, opacity: 0, duration: .25, ease: 'back.out(2)', immediateRender: false }, a); }
      const g = novo('div', 'grande'); comGrifo(g, c.grande, c.grifo); el.appendChild(g);
      medir(() => caber(g, c.final ? 170 : 200, 70, 640));
      g.style.top = (c.final ? 640 : c.linha ? 600 : 620) + 'px';
      tl.from(g, { y: 60, opacity: 0, duration: .25, ease: 'power3.out', immediateRender: false }, a + .2);
      $$('.marca', g).forEach(m => { gsap.set(m, { scaleX: 0 }); tl.to(m, { scaleX: 1, duration: .35, ease: 'power2.inOut' }, a + .55); });
      if (c.sub) { const s = recorte(c.sub, 'branco sub', sem + 3, 1.5); el.appendChild(s); medir(() => { caberLinha(s, 56, 32, 900); s.style.top = Math.min(1380, g.offsetTop + g.offsetHeight + 60) + 'px'; });
        tl.from(s, { scale: 2.2, opacity: 0, duration: .22, ease: 'power4.in', immediateRender: false }, a + .9); }
      tl.fromTo(g, { scale: 1 }, { scale: 1.04, transformOrigin: '50% 50%', duration: Math.max(.5, dur - 1), ease: 'none', immediateRender: false }, a + .6);
    } else if (c.tipo === 'manchete') {
      if (c.linha) { const r = recorte(c.linha, 'linha1', sem, -2); r.style.top = '430px'; el.appendChild(r); medir(() => caberLinha(r, 64, 36, 920));
        tl.from(r, { y: -80, opacity: 0, duration: .25, ease: 'back.out(2)', immediateRender: false }, a); }
      const m = novo('div', 'manchete'); m.style.clipPath = rasgado(sem, 30, 1.2); m.style.transform = 'rotate(-1.6deg)';
      m.appendChild(novo('div', 'veiculo', c.veiculo));
      const h = novo('h2'); comGrifo(h, c.titulo, c.grifo); m.appendChild(h);
      const ls = novo('div', 'linhas'); [96, 88, 92, 60].forEach(w => { const d = novo('div'); d.style.width = w + '%'; ls.appendChild(d); }); m.appendChild(ls);
      el.appendChild(m); el.appendChild(fita(470, 570, 4));
      medir(() => caber(h, 78, 40, 760));
      tl.from(m, { y: 900, rotation: 8, duration: .45, ease: 'power3.out', immediateRender: false }, a);
      $$('.marca', m).forEach(k => { gsap.set(k, { scaleX: 0 }); tl.to(k, { scaleX: 1, duration: .6, ease: 'power1.inOut' }, a + .8); });
      tl.fromTo(m, { scale: 1 }, { scale: 1.1, transformOrigin: '50% 60%', duration: Math.max(.5, dur - .6), ease: 'power1.inOut', immediateRender: false }, a + .45);
    } else if (c.tipo === 'numero') {
      const n = novo('div', 'num'); comGrifo(n, c.valor, c.valor); el.appendChild(n);
      medir(() => caber(n, 330, 120, 600));
      tl.from(n, { scale: 3, opacity: 0, duration: .28, ease: 'power4.in', immediateRender: false }, a);
      $$('.marca', n).forEach(k => { gsap.set(k, { scaleX: 0 }); tl.to(k, { scaleX: 1, duration: .35, ease: 'power2.out' }, a + .35); });
      if (c.sub) { const s = recorte(c.sub, 'oque', sem, 0); el.appendChild(s); medir(() => { caberLinha(s, 64, 34, 940); s.style.marginLeft = (-s.offsetWidth / 2) + 'px'; s.style.top = (n.offsetTop + n.offsetHeight + 70) + 'px'; });
        tl.from(s, { x: -900, duration: .3, ease: 'back.out(1.6)', immediateRender: false }, a + .6); }
      tl.fromTo(n, { scale: 1 }, { scale: 1.06, duration: Math.max(.5, dur - 1), ease: 'none', immediateRender: false }, a + .7);
    } else if (c.tipo === 'linha_tempo') {
      if (c.sub) { const s = recorte(c.sub, 'tlsub', sem, -1.5); el.appendChild(s); medir(() => { caberLinha(s, 64, 34, 940); s.style.marginLeft = (-s.offsetWidth / 2) + 'px'; });
        tl.from(s, { y: -80, opacity: 0, duration: .25, ease: 'back.out(2)', immediateRender: false }, a); }
      const g = novo('div', 'anos'); el.appendChild(g);
      g.style.gridTemplateColumns = 'repeat(' + (c.itens.length === 4 ? 2 : c.itens.length <= 3 ? c.itens.length : c.itens.length <= 9 ? 3 : 4) + ',1fr)';
      c.itens.forEach(x => { const d = novo('div', 'ano' + (x.marca === 'circulo' ? ' az' : ''), x.texto);
        if (x.marca === 'risco') d.appendChild(novo('div', 'risco')); if (x.marca === 'circulo') d.appendChild(novo('div', 'circulo')); g.appendChild(d); });
      tl.from($$('.ano', g), { y: 40, opacity: 0, duration: .18, stagger: .06, ease: 'back.out(2)', immediateRender: false }, a + .3);
      const t1 = a + .5 + c.itens.length * .06;
      $$('.risco', g).forEach((r, j) => { gsap.set(r, { scaleX: 0, rotation: -3 }); tl.to(r, { scaleX: 1, duration: .12 }, t1 + j * .07); });
      $$('.circulo', g).forEach(k => { gsap.set(k, { scale: 0 }); tl.to(k, { scale: 1, duration: .35, ease: 'back.out(3)' }, Math.min(ini + dur - .5, t1 + .8)); });
    } else if (c.tipo === 'etiquetas') {
      let y = c.linha ? 640 : 520;
      if (c.linha) { const r = recorte(c.linha, 'linha1', sem, -2); r.style.top = '420px'; el.appendChild(r); medir(() => caberLinha(r, 80, 40, 920));
        tl.from(r, { y: -80, opacity: 0, duration: .25, ease: 'back.out(2)', immediateRender: false }, a); }
      const etqs = c.itens.map((t, j) => { const e = recorte(t, (j % 2 ? 'branco ' : '') + 'etq', sem + j * 5, j % 2 ? 1.6 : -1.8); el.appendChild(e); e.style.left = (j % 2 ? 140 : 80) + 'px'; return e; });
      medir(() => { let yy = y; etqs.forEach(e => { caberLinha(e, 100, 40, 920); e.style.top = yy + 'px'; yy += e.offsetHeight + 90; }); });
      etqs.forEach((e, j) => {
        tl.from(e, { x: j % 2 ? 900 : -900, duration: .3, ease: 'back.out(1.5)', immediateRender: false }, a + .25 + j * .45); });
    }
  });

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ajustes.forEach(f => f()));
  // deriva lenta do papel: nada fica parado
  tl.fromTo('#papel', { x: 0, y: 0, scale: 1.02 }, { x: -18, y: -30, scale: 1.06, duration: T, ease: 'none' }, 0);
  // legenda palavra por palavra
  const leg = $('#legenda');
  FALA.forEach(([p, ini, dest]) => {
    tl.call(() => { leg.textContent = p; leg.className = dest ? 'dest' : ''; }, null, ini);
    tl.fromTo(leg, { scale: .75 }, { scale: 1, duration: .14, ease: 'back.out(3)', immediateRender: false }, ini);
  });
  tl.fromTo('#barra', { width: 0 }, { width: L + 'px', duration: T, ease: 'none' }, 0);
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
  tl.seek(0);
})();
