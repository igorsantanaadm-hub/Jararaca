// 🐍 Kit do Reel 3D (v14.0; v14.2 com 11 cenários, 11 gestos, 3 entradas, 8 câmeras e 4 climas): cenários, bonecos por cargo, ações e objetos de blocos.
// Roda no navegador (dentro do HyperFrames). Recebe a lista de cenas em window.CENAS e desenha cada quadro como
// função do tempo t: o HyperFrames pode pular para qualquer instante e a imagem sai sempre igual.
// Cena: { ini, fim, cenario, titulo, sub, camera, entrada, personagens:[{cargo, acao, lado}], objeto:{tipo, ...} } · window.CLIMA: dia | tarde | nublado | noite
/* global THREE, gsap */
(function () {
  const L = 1080, A = 1920, T = window.DURACAO, CENAS = window.CENAS || [], FALA = window.FALA || [];
  const AM = '#FEC901', VERM = '#D7261E', AZUL = '#1F5FD1', CINZA = '#9AA3AD', VERDE_N = '#3E8E4F';

  // ---------------------------------------------------------------- tempo e easing (sem estado)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fase = (t, ini, dur) => clamp((t - ini) / dur, 0, 1);
  const suave = x => x * x * (3 - 2 * x);
  const outBack = x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const outBounce = x => { const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  const mix = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- palco
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(L, A);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // o WebGL desenha fora da página e cada quadro é copiado para um <canvas> 2D
  // (no render do HyperFrames, o canvas WebGL direto saía com retângulos vazados)
  const tela = document.createElement('canvas'); tela.width = L; tela.height = A;
  const ctx2d = tela.getContext('2d');
  document.getElementById('palco').appendChild(tela);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, L / A, 0.1, 300);
  const hemi = new THREE.HemisphereLight('#ffffff', '#6b7a5a', 1.5); scene.add(hemi);
  const sol = new THREE.DirectionalLight('#fff6e0', 2.2);
  sol.position.set(8, 16, 10); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -6, near: 1, far: 60 });
  sol.shadow.bias = -0.0008; scene.add(sol);

  const cacheMat = {};
  const mat = c => cacheMat[c] || (cacheMat[c] = new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  const caixa = (w, h, d, c, sombra = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'string' ? mat(c) : c);
    m.castShadow = sombra; m.receiveShadow = true; return m;
  };

  // textos desenhados em canvas: guardados para redesenhar quando a fonte Anton terminar de carregar
  const textos = [];
  function texturaTexto(desenho, w = 512, h = 256) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const item = { c, tx, desenho }; textos.push(item); desenho(c.getContext('2d'), w, h); return tx;
  }
  const redesenhar = () => textos.forEach(i => { const g = i.c.getContext('2d'); g.clearRect(0, 0, i.c.width, i.c.height); i.desenho(g, i.c.width, i.c.height); i.tx.needsUpdate = true; });
  // ajusta o tamanho da fonte para o texto caber na largura
  function escrever(g, texto, x, y, larg, tam, cor) {
    let t = tam; g.font = t + 'px Anton'; while (t > 20 && g.measureText(texto).width > larg) { t -= 4; g.font = t + 'px Anton'; }
    g.fillStyle = cor; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, x, y);
  }
  // placa com texto (plano virado para a câmera)
  function placa(texto, { fundo = '#0C0C0C', cor = AM, largura = 3.2, altura = 1.1, borda = AM } = {}) {
    const tx = texturaTexto((g, w, h) => { g.fillStyle = borda; g.fillRect(0, 0, w, h); g.fillStyle = fundo; g.fillRect(10, 10, w - 20, h - 20);
      escrever(g, String(texto).toUpperCase(), w / 2, h / 2 + 6, w - 60, 170, cor); }, 768, Math.round(768 * altura / largura));
    const m = new THREE.Mesh(new THREE.BoxGeometry(largura, altura, 0.16), [mat('#0C0C0C'), mat('#0C0C0C'), mat('#0C0C0C'), mat('#0C0C0C'), new THREE.MeshLambertMaterial({ map: tx }), mat('#0C0C0C')]);
    m.castShadow = true; return m;
  }

  // ---------------------------------------------------------------- cenários
  const CENARIOS = {
    congresso(g) {
      const ceu = '#8FC9F2';
      chaoVerde(g);
      const calc = caixa(40, 0.06, 3.4, '#D9D4C7', false); calc.position.set(0, 0.03, 1.2); g.add(calc);
      const jan = texturaTexto((x, w, h) => { x.fillStyle = '#E9EEF2'; x.fillRect(0, 0, w, h); x.fillStyle = '#8DA9C4'; for (let y = 4; y < h; y += 9) x.fillRect(4, y, w - 8, 5); }, 64, 256);
      const mT = new THREE.MeshLambertMaterial({ map: jan, flatShading: true });
      [-2.2, 2.2].forEach(x => { const t = caixa(3.4, 24, 3.4, mT); t.position.set(x, 12, -34); g.add(t); });
      const ponte = caixa(1.2, 2, 3.4, '#E9EEF2'); ponte.position.set(0, 18, -34); g.add(ponte);
      const base = caixa(60, 2.4, 12, '#EEF1F3'); base.position.set(0, 1.2, -28); g.add(base);
      for (let x = -28; x <= 28; x += 2.4) { const c = caixa(0.5, 2.4, 0.5, '#FFFFFF'); c.position.set(x, 1.2, -21.9); g.add(c); }
      const cup = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#F4F6F7')); cup.position.set(-14, 2.4, -28); g.add(cup);
      const tig = new THREE.Mesh(new THREE.CylinderGeometry(7, 2.5, 4, 18, 1, true), new THREE.MeshLambertMaterial({ color: '#F4F6F7', side: THREE.DoubleSide, flatShading: true })); tig.position.set(14, 4.4, -28); g.add(tig);
      arvores(g, [[-9, -10], [-12, -16], [9, -11], [13, -17]]);
      nuvens(g);
      return { ceu, externo: true };
    },
    rua(g) {
      const ceu = '#9ED3F5';
      chaoVerde(g);
      const asf = caixa(60, 0.05, 6, '#4A4E55', false); asf.position.set(0, 0.025, -3.5); g.add(asf);
      for (let x = -28; x < 28; x += 3) { const f = caixa(1.4, 0.06, 0.2, '#F2F2F2', false); f.position.set(x, 0.05, -3.5); g.add(f); }
      const calc = caixa(60, 0.12, 3.4, '#D9D4C7', false); calc.position.set(0, 0.06, 1.1); g.add(calc);
      const cores = ['#E8A87C', '#85C1E9', '#F7DC6F', '#C39BD3', '#A9DFBF', '#F5B7B1'];
      for (let i = 0; i < 9; i++) {
        const x = -16 + i * 4, w = 3.4, h = 3 + (i % 3) * 0.8;
        const casa = caixa(w, h, 3, cores[i % cores.length]); casa.position.set(x, h / 2, -10); g.add(casa);
        const tel = caixa(w + 0.3, 0.5, 3.3, '#8E4A35'); tel.position.set(x, h + 0.25, -10); g.add(tel);
        const porta = caixa(0.8, 1.6, 0.05, '#6B4226', false); porta.position.set(x - 0.6, 0.8, -8.48); g.add(porta);
        const jan = caixa(0.9, 0.8, 0.05, '#DDEEFF', false); jan.position.set(x + 0.7, h - 1, -8.48); g.add(jan);
      }
      [-6, 6].forEach(x => { const p = caixa(0.15, 4, 0.15, '#555'); p.position.set(x, 2, -0.4); g.add(p); const l = caixa(0.8, 0.2, 0.4, '#555'); l.position.set(x + 0.3, 4, -0.4); g.add(l); });
      nuvens(g);
      return { ceu, externo: true };
    },
    plenario(g) {
      const ceu = '#3B2A20';
      const chao = caixa(60, 0.1, 60, '#2F6B3E', false); chao.position.y = -0.05; g.add(chao);
      const fundo = caixa(40, 14, 0.5, '#5A3B26'); fundo.position.set(0, 7, -14); g.add(fundo);
      // painel de votação: faixas coloridas
      const painel = texturaTexto((x, w, h) => { x.fillStyle = '#111'; x.fillRect(0, 0, w, h); const c = ['#2ECC71', '#E74C3C', '#F1C40F'];
        for (let i = 0; i < 18; i++) { x.fillStyle = c[(i * 7) % 3]; x.fillRect(20 + (i % 3) * 160, 20 + Math.floor(i / 3) * 38, 140, 24); } }, 512, 256);
      [-7, 7].forEach(xp => { const p = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, 0.2), new THREE.MeshLambertMaterial({ map: painel })); p.position.set(xp, 7, -13.6); g.add(p); });
      const mesa = caixa(10, 1.4, 1.6, '#6E4A2F'); mesa.position.set(0, 1.5, -11); g.add(mesa);
      const tribuna = caixa(10.6, 0.8, 2.4, '#7C5537'); tribuna.position.set(0, 0.4, -11); g.add(tribuna);
      // fileiras de cadeiras verdes em arco
      for (let f = 0; f < 4; f++) for (let i = -7; i <= 7; i++) {
        const ang = i * 0.12, r = 9 + f * 1.6;
        const c = caixa(0.7, 0.9 + f * 0.25, 0.7, '#2E8B57'); c.position.set(Math.sin(ang) * r * 0.9, 0.45 + f * 0.12, -4 - f * 1.4 + Math.abs(i) * 0.05); g.add(c);
      }
      return { ceu };
    },
    escritorio(g) {
      const ceu = '#E9E2D0';
      const chao = caixa(60, 0.1, 60, '#B7B1A4', false); chao.position.y = -0.05; g.add(chao);
      const parede = caixa(40, 12, 0.4, '#EDE5D2'); parede.position.set(0, 6, -6); g.add(parede);
      const rodape = caixa(40, 0.3, 0.45, '#8C7B62'); rodape.position.set(0, 0.15, -5.8); g.add(rodape);
      const jan = caixa(4, 3, 0.1, '#9ED3F5', false); jan.position.set(-3.5, 5, -5.75); g.add(jan);
      const mold = caixa(4.3, 0.2, 0.2, '#FFFFFF'); mold.position.set(-3.5, 3.45, -5.7); g.add(mold);
      const mesa = caixa(4.5, 0.15, 1.8, '#8B5E3C'); mesa.position.set(3, 1.5, -4); g.add(mesa);
      [[1, -3.3], [5, -3.3], [1, -4.7], [5, -4.7]].forEach(([x, z]) => { const p = caixa(0.15, 1.5, 0.15, '#5E3E25'); p.position.set(x, 0.75, z); g.add(p); });
      const mon = caixa(1.6, 1, 0.1, '#222'); mon.position.set(3, 2.2, -4.4); g.add(mon);
      const vaso = caixa(0.6, 0.7, 0.6, '#B5651D'); vaso.position.set(-6, 0.35, -4.5); g.add(vaso);
      const pl = caixa(1.1, 1.4, 1.1, '#3E9B4F'); pl.position.set(-6, 1.4, -4.5); g.add(pl);
      return { ceu };
    },
    // ---- v14.2: lugares novos (20/12/2026), para a história andar por onde o assunto acontece
    tribunal(g) {
      const ceu = '#D9D1C3';
      const chao = caixa(60, 0.1, 60, '#6B4A33', false); chao.position.y = -0.05; g.add(chao);
      const fundo = caixa(40, 16, 0.4, '#E8E2D6'); fundo.position.set(0, 8, -9); g.add(fundo);
      [-6.6, -4.4, 4.4, 6.6].forEach(x => { const c = caixa(0.9, 10, 0.9, '#F2EEE6'); c.position.set(x, 5, -8.3); g.add(c);
        const cap = caixa(1.3, 0.4, 1.3, '#E0D8C8'); cap.position.set(x, 10.1, -8.3); g.add(cap); });
      const brasao = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.15, 24), mat('#C9A227')); brasao.rotation.x = Math.PI / 2; brasao.position.set(0, 7, -8.7); g.add(brasao);
      const miolo = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.18, 24), mat('#2E5E4E')); miolo.rotation.x = Math.PI / 2; miolo.position.set(0, 7, -8.65); g.add(miolo);
      [-2.6, 0, 2.6].forEach(x => { const enc = caixa(0.9, 2.6, 0.3, '#2B2B2B'); enc.position.set(x, 3.3, -7.2); g.add(enc); });
      const banc = caixa(9, 2.2, 1.4, '#5A3A24'); banc.position.set(0, 1.1, -6); g.add(banc);
      const tampo = caixa(9.4, 0.2, 1.7, '#7A5236'); tampo.position.set(0, 2.3, -6); g.add(tampo);
      const friso = caixa(9.02, 0.18, 0.05, '#C9A227', false); friso.position.set(0, 1.7, -5.28); g.add(friso);
      const grade = caixa(12, 0.9, 0.15, '#7A5236'); grade.position.set(0, 0.45, -3.6); g.add(grade);
      return { ceu };
    },
    hospital(g) {
      const ceu = '#D3E6E8';
      const chao = caixa(60, 0.1, 60, '#D7E3E2', false); chao.position.y = -0.05; g.add(chao);
      const parede = caixa(40, 14, 0.4, '#F4F8F8'); parede.position.set(0, 7, -7); g.add(parede);
      const faixa = caixa(40, 0.5, 0.45, '#7FC8B5', false); faixa.position.set(0, 1.4, -6.8); g.add(faixa);
      const fundoCruz = caixa(2.2, 2.2, 0.08, '#FFFFFF'); fundoCruz.position.set(-3, 5.6, -6.75); g.add(fundoCruz);
      [[1.6, 0.5], [0.5, 1.6]].forEach(([w, h]) => { const c = caixa(w, h, 0.1, VERM, false); c.position.set(-3, 5.6, -6.68); g.add(c); });
      const cama = caixa(3.2, 0.5, 1.5, '#B9C3C7'); cama.position.set(2.9, 0.8, -4.6); g.add(cama);
      const colchao = caixa(3.1, 0.3, 1.4, '#FFFFFF'); colchao.position.set(2.9, 1.2, -4.6); g.add(colchao);
      const trav = caixa(0.8, 0.25, 1.1, '#EAF2F7'); trav.position.set(1.75, 1.45, -4.6); g.add(trav);
      const lencol = caixa(1.9, 0.12, 1.45, '#7FB3D5'); lencol.position.set(3.5, 1.4, -4.6); g.add(lencol);
      const cabec = caixa(0.15, 1.5, 1.5, '#9FB0B6'); cabec.position.set(1.25, 1.3, -4.6); g.add(cabec);
      [[1.5, -5.2], [4.3, -5.2], [1.5, -4], [4.3, -4]].forEach(([x, z]) => { const p = caixa(0.12, 0.6, 0.12, '#777'); p.position.set(x, 0.3, z); g.add(p); });
      const haste = caixa(0.08, 3, 0.08, '#888'); haste.position.set(4.9, 1.5, -4.1); g.add(haste);
      const soro = caixa(0.35, 0.5, 0.15, '#DFF3FF'); soro.position.set(4.9, 3.05, -4.1); g.add(soro);
      [-5.4, -4.4, -3.4].forEach(x => { const as = caixa(0.8, 0.12, 0.8, '#2F7FC1'); as.position.set(x, 0.9, -5.6); g.add(as);
        const co = caixa(0.8, 0.9, 0.12, '#2F7FC1'); co.position.set(x, 1.4, -5.95); g.add(co); const pe = caixa(0.1, 0.85, 0.1, '#555'); pe.position.set(x, 0.43, -5.6); g.add(pe); });
      return { ceu };
    },
    escola(g) {
      const ceu = '#EFE6C8';
      const chao = caixa(60, 0.1, 60, '#C9A273', false); chao.position.y = -0.05; g.add(chao);
      const parede = caixa(40, 14, 0.4, '#F3E7C4'); parede.position.set(0, 7, -7); g.add(parede);
      const rod = caixa(40, 0.3, 0.45, '#8C6B4A'); rod.position.set(0, 0.15, -6.8); g.add(rod);
      const moldura = caixa(7.3, 3.3, 0.12, '#8B5E3C'); moldura.position.set(0, 5, -6.78); g.add(moldura);
      const giz = texturaTexto((x, w, h) => { x.fillStyle = '#2F5D46'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 5;
        for (let l = 0; l < 5; l++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const px = 40 + i * (w - 80 - (l * 53) % 160) / 40, py = 45 + l * 42 + Math.sin(i * 1.3 + l) * 6; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); } }, 512, 256);
      const lousa = new THREE.Mesh(new THREE.PlaneGeometry(7, 3), new THREE.MeshLambertMaterial({ map: giz })); lousa.position.set(0, 5, -6.7); g.add(lousa);
      const rel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 20), mat('#FFFFFF')); rel.rotation.x = Math.PI / 2; rel.position.set(4.6, 7.2, -6.75); g.add(rel);
      const aro = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 20), mat('#333')); aro.position.set(4.6, 7.2, -6.7); g.add(aro);
      [-2.6, -4.4].forEach(z => [-3.6, -1.2, 1.2, 3.6].forEach(x => {
        const tp = caixa(1.2, 0.1, 0.8, '#D9B382'); tp.position.set(x, 1.0, z); g.add(tp); const pe = caixa(0.1, 1, 0.6, '#666'); pe.position.set(x, 0.5, z); g.add(pe);
        const as = caixa(0.7, 0.08, 0.7, '#2F6FB0'); as.position.set(x, 0.6, z + 0.75); g.add(as); const co = caixa(0.7, 0.7, 0.08, '#2F6FB0'); co.position.set(x, 0.95, z + 1.1); g.add(co); }));
      return { ceu };
    },
    mercado(g) {
      const ceu = '#F2EDE0';
      const chao = caixa(60, 0.1, 60, '#E9E4D9', false); chao.position.y = -0.05; g.add(chao);
      const parede = caixa(40, 14, 0.4, '#F7F3EA'); parede.position.set(0, 7, -9); g.add(parede);
      const prod = ['#E74C3C', '#F1C40F', '#3498DB', '#2ECC71', '#E67E22', '#9B59B6', '#ECF0F1', '#1ABC9C'];
      [-3.3, 3.3].forEach((gx, gi) => {
        const est = caixa(4, 3.6, 1, '#C8CDD2'); est.position.set(gx, 1.8, -6.6); g.add(est);
        [0.55, 1.55, 2.55].forEach((y, lv) => { const pr = caixa(4.05, 0.08, 1.1, '#9AA3AD', false); pr.position.set(gx, y - 0.34, -6.1); g.add(pr);
          for (let i = 0; i < 7; i++) { const b = caixa(0.44, 0.55 + ((i + lv) % 3) * 0.08, 0.45, prod[(i * 3 + lv + gi) % prod.length]); b.position.set(gx - 1.6 + i * 0.53, y, -5.9); g.add(b); } });
      });
      const oferta = placa('OFERTA', { largura: 3, altura: 0.9, fundo: VERM, cor: '#FFFFFF', borda: VERM }); oferta.position.set(0, 6, -8.7); g.add(oferta);
      const cesto = caixa(1.1, 0.7, 0.75, '#B0B7BE'); cesto.position.set(4.3, 1.05, -1.6); g.add(cesto);
      const alca = caixa(0.08, 0.6, 0.75, '#7F8C8D'); alca.position.set(4.9, 1.5, -1.6); g.add(alca);
      [[3.85, -1.9], [4.75, -1.9], [3.85, -1.3], [4.75, -1.3]].forEach(([x, z]) => { const r = caixa(0.15, 0.15, 0.15, '#222'); r.position.set(x, 0.1, z); g.add(r); });
      const hast = caixa(0.06, 0.55, 0.06, '#7F8C8D'); hast.position.set(4.3, 0.45, -1.6); g.add(hast);
      return { ceu };
    },
    posto(g) {
      const ceu = '#9ED3F5';
      chaoVerde(g);
      const asf = caixa(60, 0.05, 26, '#55595F', false); asf.position.set(0, 0.025, -7); g.add(asf);
      const teto = caixa(14, 0.8, 7, '#F4F4F4'); teto.position.set(0, 6.2, -6.5); g.add(teto);
      const friso = caixa(14.05, 0.3, 7.05, VERM, false); friso.position.set(0, 5.75, -6.5); g.add(friso);
      [[-4.5, -4], [4.5, -4], [-4.5, -9], [4.5, -9]].forEach(([x, z]) => { const p = caixa(0.5, 5.8, 0.5, '#DADADA'); p.position.set(x, 2.9, z); g.add(p); });
      [-2.2, 2.2].forEach(x => {
        const ilha = caixa(1.8, 0.25, 1.2, '#BFBFBF'); ilha.position.set(x, 0.12, -6.3); g.add(ilha);
        const bomba = caixa(0.9, 1.8, 0.6, '#E9E9E9'); bomba.position.set(x, 1.15, -6.3); g.add(bomba);
        const topo = caixa(0.92, 0.35, 0.62, VERM); topo.position.set(x, 2.2, -6.3); g.add(topo);
        const visor = caixa(0.5, 0.3, 0.02, '#1B2A33', false); visor.position.set(x, 1.6, -5.99); g.add(visor);
        const mang = caixa(0.07, 0.9, 0.07, '#222'); mang.position.set(x + 0.52, 1.1, -6.15); g.add(mang); });
      const carro = new THREE.Group();
      const lat = caixa(2.8, 0.8, 1.3, '#2E86C1'); lat.position.y = 0.7; carro.add(lat);
      const cab = caixa(1.5, 0.6, 1.2, '#2E86C1'); cab.position.set(-0.2, 1.4, 0); carro.add(cab);
      const vid = caixa(1.52, 0.4, 1.22, '#BFE3F7', false); vid.position.set(-0.2, 1.45, 0); carro.add(vid);
      [[-0.9, 0.62], [0.9, 0.62], [-0.9, -0.62], [0.9, -0.62]].forEach(([x, z]) => { const r = caixa(0.55, 0.55, 0.2, '#1D1D1F'); r.position.set(x, 0.3, z); carro.add(r); });
      carro.position.set(-4.8, 0, -5); g.add(carro);
      const poste = caixa(0.4, 6, 0.4, '#888'); poste.position.set(5.6, 3, -12); g.add(poste);
      const tot = caixa(2, 2.6, 0.3, '#1D3557'); tot.position.set(5.6, 6.6, -12); g.add(tot);
      [5.9, 6.6, 7.3].forEach(y => { const l = caixa(1.6, 0.4, 0.05, '#F4F4F4', false); l.position.set(5.6, y, -11.83); g.add(l); });
      nuvens(g);
      return { ceu, externo: true };
    },
    fabrica(g) {
      const ceu = '#B8CAD6';
      const chao = caixa(80, 0.1, 80, '#A9A9A2', false); chao.position.y = -0.05; g.add(chao);
      const faixa = caixa(30, 0.02, 0.2, '#F1C40F', false); faixa.position.set(0, 0.01, -1); g.add(faixa);
      const galpao = caixa(18, 6, 8, '#8D99A6'); galpao.position.set(0, 3, -14); g.add(galpao);
      for (let x = -7.5; x <= 7.5; x += 3) { const t = caixa(3.3, 0.25, 8.2, '#6C7A89'); t.position.set(x, 6.7, -14); t.rotation.z = 0.42; g.add(t); }
      const portao = caixa(4, 4, 0.1, '#5D6D7E'); portao.position.set(0, 2, -9.95); g.add(portao);
      const batente = caixa(4.4, 0.3, 0.12, '#F1C40F'); batente.position.set(0, 4.1, -9.9); g.add(batente);
      [-5, -2.6].forEach((x, i) => {
        const ch = caixa(1.2, 10, 1.2, '#B03A2E'); ch.position.set(x, 5, -17); g.add(ch);
        const anel = caixa(1.25, 0.4, 1.25, '#F4F4F4', false); anel.position.set(x, 8.6, -17); g.add(anel);
        for (let n = 0; n < 4; n++) { const f = caixa(1.1, 1.1, 1.1, '#E5E8EA', false); g.add(f);
          f.userData.anima = t => { const k = ((t * 0.5 + n * 0.25 + i * 0.13) % 1); f.position.set(x + k * 1.5, 10.4 + k * 5, -17); f.scale.setScalar(0.6 + k * 1.4); }; }
      });
      [[-4.3, 0.6, -3], [-4.3, 1.8, -3], [-3.1, 0.6, -3.2], [4.5, 0.6, -2.6]].forEach(([x, y, z]) => { const c = caixa(1.15, 1.15, 1.15, '#B9895A'); c.position.set(x, y, z); g.add(c); });
      const pal = caixa(2.6, 0.18, 1.4, '#8E6B3A'); pal.position.set(-3.7, 0.09, -3.1); g.add(pal);
      return { ceu, externo: true };
    },
    casa(g) {
      const ceu = '#F2E4D2';
      const chao = caixa(60, 0.1, 60, '#B98B5E', false); chao.position.y = -0.05; g.add(chao);
      const tapete = caixa(6, 0.04, 3, '#C0392B', false); tapete.position.set(0, 0.02, -2.8); g.add(tapete);
      const parede = caixa(40, 14, 0.4, '#E8D7B9'); parede.position.set(0, 7, -7); g.add(parede);
      const rod = caixa(40, 0.3, 0.45, '#8C6B4A'); rod.position.set(0, 0.15, -6.8); g.add(rod);
      const sofa = caixa(4.2, 0.9, 1.4, '#5D6D7E'); sofa.position.set(-2, 0.45, -5.4); g.add(sofa);
      const enc = caixa(4.2, 1.2, 0.35, '#4F5D6B'); enc.position.set(-2, 1.3, -6); g.add(enc);
      [-4.1, 0.1].forEach(x => { const b = caixa(0.35, 1.1, 1.4, '#4F5D6B'); b.position.set(x, 0.55, -5.4); g.add(b); });
      const alm = caixa(0.8, 0.6, 0.25, '#F7DC6F'); alm.position.set(-3.2, 1.25, -5.6); alm.rotation.z = 0.2; g.add(alm);
      const rack = caixa(2.6, 0.7, 0.7, '#6E4A2F'); rack.position.set(3.6, 0.35, -5.6); g.add(rack);
      const tv = caixa(2.4, 1.4, 0.12, '#111'); tv.position.set(3.6, 1.6, -5.7); g.add(tv);
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), new THREE.MeshBasicMaterial({ color: '#3A7BD5' })); tela.position.set(3.6, 1.6, -5.63); g.add(tela);
      const jan = caixa(2.4, 2, 0.1, '#9ED3F5', false); jan.position.set(0.8, 4.6, -6.75); g.add(jan);
      const mold = caixa(2.7, 0.2, 0.2, '#FFFFFF'); mold.position.set(0.8, 3.5, -6.7); g.add(mold);
      const quadro = caixa(1.4, 1, 0.08, '#8E6B3A'); quadro.position.set(-2, 4.4, -6.75); g.add(quadro);
      const tela2 = caixa(1.1, 0.75, 0.02, '#A9CCE3', false); tela2.position.set(-2, 4.4, -6.7); g.add(tela2);
      const haste = caixa(0.1, 2.6, 0.1, '#333'); haste.position.set(-4.9, 1.3, -5.5); g.add(haste);
      const cupula = caixa(0.9, 0.6, 0.9, '#F7DC6F'); cupula.position.set(-4.9, 2.8, -5.5); g.add(cupula);
      const mesa = caixa(1.8, 0.12, 0.9, '#8B5E3C'); mesa.position.set(0.4, 0.7, -3.4); g.add(mesa);
      [[-0.4, -3.75], [1.2, -3.75], [-0.4, -3.05], [1.2, -3.05]].forEach(([x, z]) => { const p = caixa(0.1, 0.65, 0.1, '#5E3E25'); p.position.set(x, 0.32, z); g.add(p); });
      [[0.1, 0.25], [0.6, -0.3]].forEach(([dx, r]) => { const papel = caixa(0.5, 0.02, 0.7, '#FFFFFF', false); papel.position.set(0.4 + dx, 0.78, -3.4); papel.rotation.y = r; g.add(papel); });
      return { ceu };
    },
  };
  function chaoVerde(g) { const c = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat('#7CC36A')); c.rotation.x = -Math.PI / 2; c.receiveShadow = true; g.add(c); }
  function arvores(g, lista) { lista.forEach(([x, z]) => { const tr = caixa(0.5, 1.6, 0.5, '#7A5230'); tr.position.set(x, 0.8, z); g.add(tr); const cp = caixa(2, 2, 2, '#3E9B4F'); cp.position.set(x, 2.4, z); g.add(cp); }); }
  function nuvens(g) {
    [[-14, 22, -50, 1.2], [6, 26, -60, 1], [18, 20, -45, 0.8], [-4, 30, -70, 1.4]].forEach(([x, y, z, s]) => {
      const n = new THREE.Group();
      [[0, 0, 4, 1.4], [2.2, 0.5, 3, 1.6], [-2.4, 0.2, 2.6, 1.2]].forEach(([dx, dy, w, h]) => { const b = caixa(w * s, h * s, 2.4 * s, '#FFFFFF', false); b.position.set(dx * s, dy * s, 0); n.add(b); });
      n.position.set(x, y, z); n.userData.anima = t => { n.position.x = x + t * 0.4; }; g.add(n);
    });
  }

  // ---------------------------------------------------------------- bonecos por cargo (genéricos: nunca a cara de alguém real)
  const PELES = ['#F0C29B', '#C68B5E', '#8D5A3B', '#E8B48A'];
  const CARGOS = {
    presidente: { terno: '#1B1E24', gravata: '#2C3E66' },
    deputado: { terno: '#23262B', gravata: AM, oculos: true },
    senador: { terno: '#1D2A44', gravata: VERM, cabelo: '#9A9A9A' },
    ministro: { terno: '#5A6069', gravata: AZUL },
    juiz: { toga: true, terno: '#141414', cabelo: '#CFCFCF', oculos: true },
    executivo: { terno: '#111111', gravata: '#7F8C8D', cabelo: '#4A3020' },
    contribuinte: { camiseta: '#2E8B57', calca: '#3B5B92', cabelo: '#5A3A22' },
    comerciante: { camiseta: '#F4F4F4', avental: '#C0392B', calca: '#2C3E50', cabelo: '#1D1D1F' },
    trabalhador: { camiseta: '#E67E22', calca: '#E67E22', capacete: '#F1C40F', cabelo: '#1D1D1F' },
  };
  // v14.1: aparência de pessoa real aprovada pelo dono (config caricaturas). Só traços neutros: pele, cabelo, barba,
  // óculos e cores de roupa de uma lista fechada (sem cor de partido)
  const AP = {
    pele: { clara: '#F0C29B', morena: '#D9A27A', parda: '#C68B5E', negra: '#8D5A3B', neutra: '#D8D2C4' },   // neutra = manequim (pessoa real sem aparência aprovada)
    cabelo: { branco: '#EDEDED', grisalho: '#A8A8A8', preto: '#1D1D1F', castanho: '#5A3A22', loiro: '#D8B45A', ruivo: '#A6542B' },
    terno: { escuro: '#1B1E24', cinza: '#5A6069', azul: '#1D2A44', claro: '#B8B2A6' },
    gravata: { azul: '#2C3E66', vinho: '#5E1F2A', cinza: '#7F8C8D', preta: '#111111', prata: '#BDC3C7' },
  };
  function boneco(cargo, n, ap) {
    const base = CARGOS[cargo] || CARGOS.contribuinte;
    const a = ap || {};
    const c = Object.assign({}, base, a.cabelo ? { cabelo: AP.cabelo[a.cabelo] } : {}, a.terno && !base.toga ? { terno: AP.terno[a.terno] } : {},
      a.gravata && base.gravata ? { gravata: AP.gravata[a.gravata] } : {}, a.oculos != null ? { oculos: !!a.oculos } : {});
    const pele = AP.pele[a.pele] || PELES[(n + Object.keys(CARGOS).indexOf(cargo)) % PELES.length];
    const roupa = c.terno || c.camiseta, calca = c.calca || '#16181B', cabelo = c.cabelo || '#1D1D1F';
    const g = new THREE.Group(), corpo = new THREE.Group(); g.add(corpo);
    const pernaE = new THREE.Group(), pernaD = new THREE.Group();
    [[pernaE, -0.17], [pernaD, 0.17]].forEach(([p, x]) => { const m = caixa(0.3, 0.8, 0.32, calca); m.position.y = -0.4; p.add(m);
      const sap = caixa(0.32, 0.12, 0.42, '#0E0E0E'); sap.position.set(0, -0.78, 0.05); p.add(sap); p.position.set(x, 0.85, 0); corpo.add(p); });
    const tronco = caixa(0.72, 0.9, 0.42, roupa); tronco.position.y = 1.3; corpo.add(tronco);
    if (c.toga) { const toga = caixa(0.84, 1.55, 0.5, '#141414'); toga.position.y = 0.98; corpo.add(toga); const gola = caixa(0.3, 0.12, 0.02, '#FFFFFF'); gola.position.set(0, 1.7, 0.26); corpo.add(gola); }
    if (c.gravata) { const cam = caixa(0.2, 0.86, 0.02, '#F7F7F7'); cam.position.set(0, 1.32, 0.215); corpo.add(cam); const gr = caixa(0.08, 0.6, 0.03, c.gravata); gr.position.set(0, 1.36, 0.232); corpo.add(gr); }
    if (c.avental) { const av = caixa(0.6, 1.0, 0.03, c.avental); av.position.set(0, 1.12, 0.225); corpo.add(av); }
    const bracoE = new THREE.Group(), bracoD = new THREE.Group();
    [[bracoE, -0.48], [bracoD, 0.48]].forEach(([b, x]) => { const m = caixa(0.24, 0.82, 0.28, c.toga ? '#141414' : roupa); m.position.y = -0.38; b.add(m);
      const mao = caixa(0.22, 0.16, 0.24, pele); mao.position.y = -0.86; b.add(mao); b.position.set(x, 1.72, 0); corpo.add(b); });
    const cabeca = new THREE.Group(); cabeca.position.y = 1.78; corpo.add(cabeca);
    const rosto = caixa(0.62, 0.62, 0.58, pele); rosto.position.y = 0.32; cabeca.add(rosto);
    if (c.capacete) { const cap = caixa(0.72, 0.24, 0.7, c.capacete); cap.position.y = 0.7; cabeca.add(cap); const aba = caixa(0.74, 0.05, 0.85, c.capacete); aba.position.set(0, 0.6, 0.06); cabeca.add(aba); }
    else if (a.forma === 'calvo') { [-1, 1].forEach(l => { const ld = caixa(0.06, 0.22, 0.4, cabelo); ld.position.set(l * 0.33, 0.42, -0.06); cabeca.add(ld); }); const nuca = caixa(0.66, 0.26, 0.12, cabelo); nuca.position.set(0, 0.42, -0.27); cabeca.add(nuca); }
    else {
      const alto = a.forma === 'topete' ? 0.3 : 0.18;
      const cab = caixa(0.66, alto, a.forma === 'entradas' ? 0.42 : 0.62, cabelo); cab.position.set(0, 0.6 + alto / 2, a.forma === 'entradas' ? -0.1 : 0); cabeca.add(cab);
      const nuca = caixa(0.66, 0.4, 0.14, cabelo); nuca.position.set(0, 0.5, -0.26); cabeca.add(nuca);
    }
    const corBarba = AP.cabelo[a.barba_cor] || cabelo;
    if (a.barba === 'cheia') { const bb = caixa(0.66, 0.34, 0.2, corBarba); bb.position.set(0, 0.12, 0.22); cabeca.add(bb); [-1, 1].forEach(l => { const lado = caixa(0.05, 0.4, 0.4, corBarba); lado.position.set(l * 0.32, 0.22, 0.05); cabeca.add(lado); }); }
    if (a.barba === 'curta') { const bb = caixa(0.6, 0.2, 0.06, corBarba); bb.position.set(0, 0.08, 0.29); cabeca.add(bb); }
    if (a.barba === 'cavanhaque') { const bb = caixa(0.22, 0.18, 0.06, corBarba); bb.position.set(0, 0.06, 0.3); cabeca.add(bb); }
    if (a.barba === 'bigode' || a.barba === 'cheia' || a.barba === 'cavanhaque') { const bg = caixa(0.3, 0.06, 0.04, corBarba, false); bg.position.set(0, 0.24, 0.31); cabeca.add(bg); }
    [-0.13, 0.13].forEach(x => { const o = caixa(0.09, 0.11, 0.02, '#141414', false); o.position.set(x, 0.38, 0.295); cabeca.add(o); });
    const boca = caixa(0.2, 0.05, 0.02, '#7A3B2E', false); boca.position.set(0, 0.17, a.barba === 'cheia' ? 0.33 : 0.295); cabeca.add(boca);
    if (c.oculos) { const arm = caixa(0.5, 0.04, 0.02, '#2A2A2A', false); arm.position.set(0, 0.43, 0.305); cabeca.add(arm); }
    g.userData = { corpo, pernaE, pernaD, bracoE, bracoD, cabeca, boca };
    return g;
  }
  // etiqueta com o nome da pessoa real, flutuando acima da cabeça (sempre de frente para a câmera)
  // placa do nome: até 1,6 de largura — com 3 pessoas lado a lado (1,75 entre elas) as placas não se tocam; nome comprido encolhe a letra
  function etiquetaNome(b, texto) {
    const p = placa(texto, { largura: Math.min(1.6, 0.5 + texto.length * 0.16), altura: 0.42, fundo: '#0C0C0C', cor: AM, borda: AM });
    p.position.set(0, 3.05, 0); p.castShadow = false; b.add(p); b.userData.etiqueta = p;
  }

  // ações: pose do boneco no instante lt (segundos desde o início da cena). alvoX = para onde apontar/olhar.
  const ENTRADA = [0.15, 1.15];   // todos entram andando nesse intervalo
  // v14.2: entrada = andar (vem de fora) · cair (despenca do alto e quica) · virar (já está lá, de costas, e se vira);
  // atraso escalona quem entra; 'correr' entra sempre andando, mais rápido, e chega ofegante
  function posar(b, acao, lt, x0, x1, olhar, entrada, atraso) {
    const u = b.userData, correndo = acao === 'correr', modo = correndo ? 'andar' : (entrada || 'andar');
    const E0 = ENTRADA[0] + (atraso || 0), E1 = correndo ? E0 + 0.55 : ENTRADA[1] + (atraso || 0);
    let andando = false, passo = 0;
    b.visible = true; b.position.y = 0; u.corpo.rotation.set(0, 0, 0); u.corpo.scale.set(1, 1, 1);
    u.pernaE.rotation.x = 0; u.pernaD.rotation.x = 0;
    u.corpo.position.y = Math.sin(lt * 2.2) * 0.012;
    if (modo === 'andar') {
      const k = fase(lt, E0, E1 - E0), vel = correndo ? 17 : 11, amp = correndo ? 0.95 : 0.6;
      andando = k > 0 && k < 1;
      b.position.x = mix(x0, x1, suave(k));
      passo = andando ? Math.sin(lt * vel) : 0;
      u.pernaE.rotation.x = passo * amp; u.pernaD.rotation.x = -passo * amp;
      if (andando) { u.corpo.position.y = Math.abs(Math.sin(lt * vel)) * (correndo ? 0.12 : 0.06); if (correndo) u.corpo.rotation.x = 0.25; }
      const ladoAndar = x1 > x0 ? Math.PI / 2 : -Math.PI / 2;
      b.rotation.y = mix(ladoAndar, olhar, suave(fase(lt, E1 - 0.1, 0.35)));
    } else if (modo === 'cair') {
      const kq = fase(lt, E0, 0.6);
      b.position.x = x1; b.position.y = (1 - outBounce(kq)) * 7; b.visible = kq > 0; b.rotation.y = olhar;
      u.corpo.scale.y = 1 - Math.sin(fase(lt, E0 + 0.22, 0.2) * Math.PI) * 0.16;   // amassa ao bater no chão
    } else {
      const kv = suave(fase(lt, E0, 0.6));
      b.position.x = x1; b.rotation.y = mix(olhar + Math.PI, olhar, kv); u.corpo.position.y += Math.sin(kv * Math.PI) * 0.18;
    }
    let bE = andando ? -passo * 0.5 : 0, bD = andando ? passo * 0.5 : 0, zE = 0, zD = 0;
    u.cabeca.rotation.set(0, 0, 0); u.boca.scale.set(1, 1, 1);
    const a0 = (modo === 'andar' ? E1 : E0 + 0.65) + 0.15, ka = suave(fase(lt, a0, 0.35));
    if (acao === 'apontar') { const dir = olhar >= 0 ? 1 : -1; if (dir > 0) { bD = mix(bD, -1.35, ka); zD = 0.35 * ka; } else { bE = mix(bE, -1.35, ka); zE = -0.35 * ka; } u.cabeca.rotation.y = 0.3 * ka * dir; }
    if (acao === 'comemorar') { const kb = outBack(fase(lt, a0, 0.35)); bE = mix(bE, -2.8, kb); bD = mix(bD, -2.8, kb); zE = -0.3 * kb; zD = 0.3 * kb;
      if (lt > a0) u.corpo.position.y = Math.abs(Math.sin((lt - a0) * 7)) * 0.3; u.boca.scale.y = 1 + kb * 2; }
    if (acao === 'susto') { const kb = outBack(fase(lt, a0, 0.4)); bE = mix(bE, -2.7, kb); bD = mix(bD, -2.7, kb); zE = -0.35 * kb; zD = 0.35 * kb;
      u.boca.scale.y = 1 + kb * 3; if (lt > a0) { u.cabeca.rotation.y = Math.sin((lt - a0) * 9) * 0.18 * (1 - fase(lt, a0, 1.5)); u.corpo.position.y = Math.max(0, Math.sin(fase(lt, a0, 0.45) * Math.PI)) * 0.35; } }
    if (acao === 'negar') { bE = mix(bE, -0.9, ka); bD = mix(bD, -0.9, ka); zE = 0.9 * ka; zD = -0.9 * ka;   // braços cruzados
      if (lt > a0) u.cabeca.rotation.y = Math.sin((lt - a0) * 8) * 0.35 * ka; }
    if (acao === 'falar') { if (lt > a0) { u.boca.scale.y = 1 + Math.abs(Math.sin((lt - a0) * 14)) * 2.2; bD = mix(bD, -0.8 + Math.sin((lt - a0) * 3) * 0.3, ka); zD = 0.2 * ka; } }
    if (acao === 'segurar') { bE = mix(bE, -1.1, ka); bD = mix(bD, -1.1, ka); zE = 0.25 * ka; zD = -0.25 * ka; }
    // v14.2
    if (acao === 'pensar') { bD = mix(bD, -2.25, ka); zD = -0.45 * ka; bE = mix(bE, -0.7, ka); zE = 0.55 * ka;   // mão no queixo, outro braço na barriga
      u.cabeca.rotation.z = 0.14 * ka; if (lt > a0) u.cabeca.rotation.y = Math.sin((lt - a0) * 1.6) * 0.12 * ka; }
    if (acao === 'desanimar') { u.cabeca.rotation.x = 0.5 * ka; u.corpo.rotation.x = 0.1 * ka; bE = mix(bE, 0.12, ka); bD = mix(bD, 0.12, ka);
      zE = 0.08 * ka; zD = -0.08 * ka; u.corpo.scale.y = 1 - 0.04 * ka + Math.sin(lt * 1.4) * 0.015 * ka; }
    if (acao === 'acenar') { bD = mix(bD, -2.9, ka); zD = (0.35 + (lt > a0 ? Math.sin((lt - a0) * 9) * 0.38 : 0)) * ka; u.boca.scale.set(1 + 0.4 * ka, 1 + 0.6 * ka, 1); }
    if (acao === 'correr') { u.corpo.rotation.x = mix(u.corpo.rotation.x, 0.32, ka); bE = mix(bE, -0.55, ka); bD = mix(bD, -0.55, ka); zE = 0.3 * ka; zD = -0.3 * ka;   // mãos nos joelhos
      if (lt > a0) { u.corpo.position.y = Math.abs(Math.sin((lt - a0) * 10)) * 0.04; u.boca.scale.y = 1 + Math.abs(Math.sin((lt - a0) * 10)) * 1.6 * ka; } }
    u.bracoE.rotation.set(bE, 0, zE); u.bracoD.rotation.set(bD, 0, zD);
  }

  // ---------------------------------------------------------------- objetos (todos os números vêm prontos da pauta checada)
  const OBJETOS = {
    // { rotulos:["2014",...], cores:["verm","azul","cinza"...] } → blocos caem e mudam de cor um a um
    blocos(g, o, ax) {
      const cor = { verm: [VERM, '#B01E18'], azul: [AZUL, '#184CA8'], cinza: [CINZA, '#7F8790'], verde: ['#27AE60', '#1E8449'], amarelo: [AM, '#C9A000'] };
      const rot = (o.rotulos || []).slice(0, 12), cols = rot.length > 6 ? 3 : 2, lado = rot.length > 6 ? 1.0 : 1.2, folga = 0.16;
      const linhas = Math.ceil(rot.length / cols);
      const bl = rot.map((r, i) => {
        const tex = {}; Object.keys(cor).forEach(k => { tex[k] = texturaTexto((x, w, h) => { x.fillStyle = cor[k][0]; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(0, 0, w, 20); escrever(x, r, w / 2, h / 2 + 6, w - 30, 96, '#FFFFFF'); }, 256, 256); });
        const lisa = new THREE.MeshLambertMaterial({ color: CINZA }), fr = new THREE.MeshLambertMaterial({ map: tex.cinza });
        const m = new THREE.Mesh(new THREE.BoxGeometry(lado, lado, lado), [lisa, lisa, lisa, lisa, fr, lisa]); m.castShadow = true;
        const col = i % cols, lin = Math.floor(i / cols);
        m.userData = { tex, lisa, fr, x: ax + (col - (cols - 1) / 2) * (lado + folga), y: lado / 2 + 0.05 + (linhas - 1 - lin) * (lado + folga), alvo: (o.cores || [])[i] || 'cinza' };
        g.add(m); return m;
      });
      return lt => bl.forEach((m, i) => {
        const d = m.userData, kq = fase(lt, 0.5 + i * 0.07, 0.55);
        m.visible = kq > 0; m.position.set(d.x, d.y + (1 - outBounce(kq)) * 9, 0.2); m.rotation.y = (1 - kq) * 0.8;
        const iniCor = 1.6 + i * 0.18, virou = lt >= iniCor, k = virou ? d.alvo : 'cinza';
        if (d.fr.map !== d.tex[k]) { d.fr.map = d.tex[k]; d.fr.needsUpdate = true; d.lisa.color.set(cor[k][1]); }
        const destaque = d.alvo !== (o.cores || [])[0] && d.alvo !== 'verm' && virou;  // o diferente salta para a frente
        const kz = destaque ? outBack(fase(lt, iniCor, 0.45)) : 0;
        m.scale.setScalar(1 + (virou ? Math.sin(fase(lt, iniCor, 0.22) * Math.PI) * 0.14 : 0) + kz * 0.2); m.position.z += kz * 0.9;
      });
    },
    // { itens:[{rotulo, valor, texto}] } (2 a 4) → barras crescem; altura proporcional ao valor
    barras(g, o, ax) {
      const it = (o.itens || []).slice(0, 4), max = Math.max(...it.map(i => +i.valor || 0), 1), w = it.length > 2 ? 0.9 : 1.2, gap = 0.35;
      const cores = [AM, VERM, AZUL, '#27AE60'];
      const bs = it.map((x, i) => {
        const h = Math.max(0.25, 4.0 * (+x.valor || 0) / max), px = ax + (i - (it.length - 1) / 2) * (w + gap);
        const b = caixa(w, 1, w, cores[i % 4]); b.position.set(px, 0, 0.3); g.add(b);
        const v = placa(x.texto || String(x.valor), { largura: w + 0.5, altura: 0.55, fundo: '#0C0C0C', cor: '#FFFFFF', borda: '#0C0C0C' }); g.add(v);
        const r = placa(x.rotulo || '', { largura: w + 0.4, altura: 0.42, fundo: '#FFFFFF', cor: '#0C0C0C', borda: '#0C0C0C' }); r.position.set(px, 0.3, 1.0); g.add(r);
        return { b, v, h, px, i };
      });
      return lt => bs.forEach(({ b, v, h, px, i }) => {
        const k = outBack(fase(lt, 0.6 + i * 0.35, 0.7)), alt = Math.max(0.001, h * k);
        b.scale.y = alt; b.position.y = alt / 2; v.position.set(px, alt + 0.45, 0.4); v.visible = k > 0.6; v.scale.setScalar(clamp((k - 0.6) / 0.4, 0, 1));
      });
    },
    // { texto:"R$ 100 MILHÕES" } → pilhas de notas sobem, placa por cima
    pilha(g, o, ax) {
      const notas = [];
      for (let c = 0; c < 2; c++) for (let n = 0; n < 14; n++) { const m = caixa(1.15, 0.2, 0.6, n % 2 ? '#2E8B57' : '#37A36A'); m.userData = { c, n }; g.add(m); notas.push(m); }
      const p = placa(o.texto || '', { largura: 3.0, altura: 0.9 }); g.add(p);
      return lt => {
        notas.forEach(m => { const { c, n } = m.userData, k = fase(lt, 0.5 + n * 0.08 + c * 0.04, 0.3);
          m.visible = k > 0; m.position.set(ax + (c - 0.5) * 1.25 + Math.sin(n * 1.7) * 0.05, 0.1 + n * 0.21 + (1 - outBounce(k)) * 4, 0.3); m.rotation.y = Math.sin(n * 2.3) * 0.08; });
        const k = outBack(fase(lt, 1.8, 0.4)); p.visible = k > 0; p.position.set(ax, 3.5 + 0.35, 0.6); p.scale.setScalar(Math.max(0.001, k));
      };
    },
    // { texto:"5%" } → placa gigante cai do céu e quica
    numero(g, o, ax) {
      const p = placa(o.texto || '', { largura: 3.2, altura: 1.8 }); g.add(p);
      const base = caixa(0.25, 2, 0.25, '#333'); g.add(base);
      return lt => { const k = outBounce(fase(lt, 0.45, 0.8)); p.position.set(ax, 3.1 + (1 - k) * 8, 0.3); base.position.set(ax, 1 + (1 - k) * 8, 0.2); p.rotation.z = (1 - k) * 0.3; };
    },
    // { titulo:"BOLETO", carimbo:"SEU" } → papel cai girando; carimbo vermelho bate
    documento(g, o, ax) {
      const tx = texturaTexto((x, w, h) => { x.fillStyle = '#FBFAF6'; x.fillRect(0, 0, w, h); escrever(x, String(o.titulo || '').toUpperCase(), w / 2, 70, w - 60, 72, '#0C0C0C');
        x.fillStyle = '#C9C6BD'; for (let y = 140; y < h - 60; y += 34) x.fillRect(40, y, w - 80 - ((y * 7) % 90), 14); }, 384, 512);
      const papel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.5, 0.04), [mat('#EEE'), mat('#EEE'), mat('#EEE'), mat('#EEE'), new THREE.MeshLambertMaterial({ map: tx }), mat('#EEE')]);
      papel.castShadow = true; g.add(papel);
      const ctx = texturaTexto((x, w, h) => { x.strokeStyle = VERM; x.lineWidth = 14; x.strokeRect(10, 10, w - 20, h - 20); escrever(x, String(o.carimbo || '').toUpperCase(), w / 2, h / 2 + 6, w - 50, 120, VERM); }, 512, 200);
      const car = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.66), new THREE.MeshBasicMaterial({ map: ctx, transparent: true })); g.add(car);
      return lt => {
        const k = suave(fase(lt, 0.4, 0.9));
        papel.position.set(ax + Math.sin(k * 5) * 0.3 * (1 - k), mix(9, 2.2, k), 0.4); papel.rotation.set(0, 0, (1 - k) * 2.2 - 0.08);
        const kc = fase(lt, 1.7, 0.18); car.visible = kc > 0; car.scale.setScalar(mix(2.2, 1, outBack(kc))); car.position.set(ax + 0.05, 1.6, 0.45); car.rotation.z = -0.25;
      };
    },
    // { de:0, para:1, texto:"5%" } → saco de dinheiro passa do personagem "de" para o "para"
    repasse(g, o, ax, pos) {
      const saco = new THREE.Group();
      const corpo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat('#C49A5A')); corpo.castShadow = true; corpo.scale.set(1, 1.1, 1); saco.add(corpo);
      const no = caixa(0.2, 0.18, 0.2, '#8E6B3A'); no.position.y = 0.48; saco.add(no);
      const r = placa('R$', { largura: 0.5, altura: 0.32, fundo: '#C49A5A', cor: '#1E6B3A', borda: '#C49A5A' }); r.position.set(0, 0, 0.4); saco.add(r);
      g.add(saco);
      const p = o.texto ? placa(o.texto, { largura: 1.6, altura: 0.7 }) : null; if (p) g.add(p);
      const xa = pos[o.de || 0] != null ? pos[o.de || 0] : -2, xb = pos[o.para == null ? 1 : o.para] != null ? pos[o.para == null ? 1 : o.para] : 2;
      return lt => {
        const k = suave(fase(lt, 1.6, 0.9));
        // o saco sai da mão de quem paga menos e cai na de quem paga a conta; depois balança na mão
        saco.position.set(mix(xa + 0.45, xb - 0.45, k), 1.25 + Math.sin(k * Math.PI) * 2.0, 1.95); saco.rotation.z = Math.sin(k * Math.PI * 2) * 0.4 + (k >= 1 ? Math.sin(lt * 4) * 0.12 : 0);
        if (p) { const kp = outBack(fase(lt, 1.4, 0.3)); p.visible = kp > 0; p.scale.setScalar(Math.max(0.001, kp)); p.position.set((xa + xb) / 2, 3.6, 0.3); }
      };
    },
  };

  // ---------------------------------------------------------------- v14.2: clima do vídeo (sorteado por pauta; só muda as cenas ao ar livre)
  const CLIMAS = {
    dia: { ceu: null, sol: '#fff6e0', si: 2.2, hemi: 1.5, chao: '#6b7a5a' },
    tarde: { ceu: '#F2A66E', sol: '#FFB070', si: 2.0, hemi: 1.25, chao: '#7A5A44' },
    nublado: { ceu: '#AEBBC6', sol: '#EEF2F5', si: 1.2, hemi: 1.8, chao: '#6E7670' },
    noite: { ceu: '#1E2B4D', sol: '#A9BCFF', si: 0.85, hemi: 0.85, chao: '#2B3350' },
  };
  const CLIMA = CLIMAS[window.CLIMA] || CLIMAS.dia;

  // ---------------------------------------------------------------- monta cada cena num grupo próprio
  const LADOS = { esq: -1.75, dir: 1.75, centro: 0 };
  const montadas = CENAS.map((c, i) => {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    const cen = (CENARIOS[c.cenario] || CENARIOS.congresso)(g);
    const pers = (c.personagens || []).slice(0, 3);
    const pos = pers.map((p, j) => LADOS[p.lado] != null ? LADOS[p.lado] : (pers.length === 1 ? -1.75 : [-1.75, 1.75, 0][j]));
    // pessoa real sem aparência aprovada: boneco de tom neutro (manequim), para não retratar a pessoa errado
    const bonecos = pers.map((p, j) => { const b = boneco(p.cargo, i + j, p.aparencia || (p.etiqueta ? { pele: 'neutra', cabelo: 'grisalho' } : null)); b.position.set(pos[j], 0, 1.6);
      if (p.etiqueta) { etiquetaNome(b, p.etiqueta); b.userData.etiqueta.position.x = pers.length < 3 ? (pos[j] < 0 ? 0.3 : pos[j] > 0 ? -0.3 : 0) : 0; }   // etiqueta puxada para dentro da tela (com 3, fica sobre a cabeça)
      g.add(b); return b; });
    // objeto fica do lado livre: um personagem à esquerda → objeto à direita; dois → no meio, atrás
    let ax = 0.9; if (pers.length === 1 && pos[0] > 0) ax = -0.9; if (pers.length !== 1) ax = 0;
    const o = c.objeto || {}; const anima = OBJETOS[o.tipo] ? OBJETOS[o.tipo](g, o, ax, pos) : null;
    const extras = []; g.traverse(n => { if (n.userData && n.userData.anima) extras.push(n.userData.anima); });
    return { c, g, cen, pers, pos, bonecos, anima, extras, ax };
  });

  // ---------------------------------------------------------------- textos por cima
  const topo = document.getElementById('titulo'), tit = topo.querySelector('.t'), sub = topo.querySelector('.s');
  const leg = document.getElementById('legenda'), flash = document.getElementById('flash');
  let cenaAtual = -1, palavraAtual = -1;

  function draw(t) {
    let iC = montadas.findIndex(x => t >= x.c.ini && t < x.c.fim); if (iC < 0) iC = montadas.length - 1;
    const m = montadas[iC]; if (!m) return;
    if (iC !== cenaAtual) {
      montadas.forEach((x, j) => { x.g.visible = j === iC; });
      const cl = m.cen.externo ? CLIMA : CLIMAS.dia, ceu = (m.cen.externo && cl.ceu) || m.cen.ceu;
      scene.background = new THREE.Color(ceu); scene.fog = new THREE.Fog(ceu, 45, 120);
      sol.color.set(cl.sol); sol.intensity = cl.si; hemi.intensity = cl.hemi; hemi.groundColor.set(cl.chao);
      // textos entram por textContent (vêm da IA): nada de HTML vindo de fora
      tit.textContent = m.c.titulo || ''; sub.textContent = m.c.sub || ''; sub.style.display = m.c.sub ? '' : 'none'; topo.style.display = m.c.titulo && !m.c.final ? '' : 'none';
      const cartao = document.getElementById('cartao');
      if (cartao) { cartao.style.display = m.c.final ? 'block' : 'none'; cartao.querySelector('.cta').textContent = m.c.final ? (m.c.titulo || '') : ''; }
      cenaAtual = iC;
    }
    const lt = t - m.c.ini;
    // câmera (v14.2): o robô sorteia um movimento por cena (m.c.camera) sem repetir o da cena anterior.
    // abertura: no congresso, o prédio e desce; nos outros lugares, vista do alto que desce até a cena
    const lado = iC % 2 ? 1 : -1, dur = m.c.fim - m.c.ini, resp = Math.sin(t * 0.9) * 0.1;
    const alvoX = m.ax * 0.3, tipo = m.c.camera || (iC === 0 ? 'abertura' : 'lateral');
    const kl = dur > 6 ? suave(fase(lt, 3, dur - 3)) : 0;   // cena longa: passeio lento depois de 3 s
    const P0 = [0.1, 3.15, 12.4];
    const ir = (de, k) => camera.position.set(mix(de[0], P0[0], k) + resp, mix(de[1], P0[1], k), mix(de[2], P0[2], k));
    if (tipo === 'abertura' && m.c.cenario === 'congresso') {
      const kc = suave(fase(lt, 0.2, 1.6));
      camera.position.set(mix(0, 0.1, kc) + resp, mix(9.5, 3.15, kc), mix(30, 12.4, kc));
      camera.lookAt(mix(0, alvoX, kc), mix(11, 2.85, kc), mix(-30, 0, kc));
    } else if (tipo === 'abertura') {
      const kc = suave(fase(lt, 0.1, 1.5)); ir([0, 13, 7], kc); camera.position.z -= kl * 1.2;
      camera.lookAt(mix(0, alvoX, kc), mix(0, 2.85, kc), mix(-1, 0, kc));
    } else if (tipo === 'zoom') {
      const kc = suave(fase(lt, 0, 1.1)); ir([0, 4.6, 24], kc); camera.position.z -= kl * 1.8; camera.lookAt(alvoX, 2.85, 0);
    } else if (tipo === 'grua') {
      const kc = suave(fase(lt, 0, 1.2)); ir([lado * 1.5, 12, 12], kc); camera.position.y += kl * 0.8; camera.position.x += Math.sin(kl * 2) * lado * 0.8; camera.lookAt(alvoX, 2.85, 0);
    } else if (tipo === 'baixo') {
      const kc = suave(fase(lt, 0, 1.0));
      camera.position.set(mix(lado * 2, lado * 0.6, kc) + resp, mix(0.6, 1.35, kc) + kl * 0.7, mix(9.5, 10.6, kc) + kl * 0.8); camera.lookAt(alvoX, 3.2, 0);
    } else if (tipo === 'orbita') {
      const ang = mix(lado * 0.65, -lado * 0.25, suave(fase(lt, 0, Math.max(1.5, dur)))), R = 12.3 - suave(fase(lt, 0, 1)) * 0.5;
      camera.position.set(alvoX + Math.sin(ang) * R + resp, 3.4, Math.cos(ang) * R); camera.lookAt(alvoX, 2.85, 0);
    } else if (tipo === 'travelling') {
      const x = mix(lado * 4.5, -lado * 1.2, suave(fase(lt, 0, Math.max(1.5, dur))));
      camera.position.set(x + resp, 3.0, 12.8 - fase(lt, 0, dur) * 0.8); camera.lookAt(alvoX + x * 0.15, 2.85, 0);
    } else {
      // lateral (o de sempre) e inclinada (o mesmo com a câmera torta, que endireita quase toda)
      const kc = suave(fase(lt, 0, 0.9)), ang = kl * 0.5 * -lado;
      camera.position.set(mix(lado * 2.2, 0.1, kc) + resp + Math.sin(ang) * 10, mix(4.2, 3.15, kc) + kl * 0.6, mix(15.5, 12.4, kc) - fase(lt, 1, 6) * 0.6 - (1 - Math.cos(ang)) * 10 - kl * 1.2);
      camera.lookAt(alvoX, 2.85, 0);
      if (tipo === 'inclinada') camera.rotateZ(mix(lado * 0.24, lado * 0.06, kc));
    }
    // personagens: entram pelo lado de fora, olham para o objeto
    m.bonecos.forEach((b, j) => { const x1 = m.pos[j], x0 = x1 + (x1 <= 0 ? -4.5 : 4.5);
      const olhar = x1 < m.ax ? 0.35 : x1 > m.ax ? -0.35 : 0;
      const entrada = m.c.entrada === 'cair' && m.pers[j].etiqueta ? 'virar' : m.c.entrada;   // pessoa real não despenca do céu
      posar(b, m.pers[j].acao, lt, x0, x1, olhar, entrada, j * 0.12);
      if (b.userData.etiqueta) b.userData.etiqueta.rotation.y = -b.rotation.y; });
    if (m.anima) m.anima(lt);
    m.extras.forEach(f => f(t));
    // título de cena
    const k = outBack(fase(lt, 0, 0.3));
    topo.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * k}) rotate(${(1 - k) * -4}deg)`; topo.style.opacity = Math.min(1, k * 1.5);
    flash.style.opacity = iC > 0 ? (0.6 * (1 - fase(lt, 0, 0.16))).toFixed(3) : 0;
    // legenda palavra por palavra
    let iP = -1; for (let i = 0; i < FALA.length; i++) if (t >= FALA[i][1]) iP = i;
    if (iP !== palavraAtual) { palavraAtual = iP; if (iP >= 0) { leg.textContent = FALA[iP][0]; leg.style.color = FALA[iP][2] ? AM : '#FFFFFF'; } }
    if (iP >= 0) { const kl = outBack(fase(t, FALA[iP][1], 0.16)); leg.style.transform = `translateX(-50%) scale(${0.7 + 0.3 * kl})`; }
    document.getElementById('barra').style.width = (100 * t / T).toFixed(2) + '%';
    renderer.render(scene, camera);
    ctx2d.drawImage(renderer.domElement, 0, 0);
  }
  window.__desenhar = draw;
  if (document.fonts && document.fonts.load) document.fonts.load('96px Anton').then(() => { redesenhar(); draw(window.__ultimoT || 0); });

  // linha do tempo para o HyperFrames (ele controla o relógio pelo GSAP)
  const relogio = { t: 0 };
  const tl = gsap.timeline({ paused: true });
  tl.to(relogio, { t: T, duration: T, ease: 'none', onUpdate: () => { window.__ultimoT = relogio.t; draw(relogio.t); } }, 0);
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
  tl.seek(0); draw(0);
})();
