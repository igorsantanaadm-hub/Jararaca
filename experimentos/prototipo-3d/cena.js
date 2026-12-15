// 🐍 Protótipo 3D (11/12/2026): uma cena de ~9 s com bonecos de blocos, para ver o visual e medir o render.
// Tudo é função do tempo t (draw(t)): o HyperFrames pode pular para qualquer quadro e o desenho sai igual.
/* global THREE, gsap */
(function () {
  const L = 1080, A = 1920, T = window.DURACAO;
  const AM = '#FEC901', VERM = '#D7261E', AZUL = '#1F5FD1', CINZA = '#9AA3AD';

  // ---------- easing e utilidades (sem estado: só dependem de t)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fase = (t, ini, dur) => clamp((t - ini) / dur, 0, 1);
  const suave = x => x * x * (3 - 2 * x);
  const outBack = x => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const outBounce = x => { const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
  const mix = (a, b, k) => a + (b - a) * k;

  // ---------- palco
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(L, A);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // o WebGL desenha fora da página; um <canvas> 2D comum recebe a cópia de cada quadro
  // (no render do HyperFrames, o canvas WebGL direto saía com retângulos vazados)
  const tela = document.createElement('canvas'); tela.width = L; tela.height = A;
  const ctx2d = tela.getContext('2d');
  document.getElementById('palco').appendChild(tela);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8FC9F2');
  scene.fog = new THREE.Fog('#8FC9F2', 45, 120);
  const camera = new THREE.PerspectiveCamera(50, L / A, 0.1, 300);

  scene.add(new THREE.HemisphereLight('#ffffff', '#5d8a4a', 1.5));
  const sol = new THREE.DirectionalLight('#fff6e0', 2.2);
  sol.position.set(8, 16, 10);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -6, near: 1, far: 60 });
  sol.shadow.bias = -0.0008;
  scene.add(sol);

  const mat = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const caixa = (w, h, d, c, sombra = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'string' ? mat(c) : c);
    m.castShadow = sombra; m.receiveShadow = true; return m;
  };

  // chão
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), mat('#7CC36A'));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; scene.add(chao);
  const calcada = caixa(40, 0.06, 3.2, '#D9D4C7', false); calcada.position.set(0, 0.03, 1.2); calcada.receiveShadow = true; scene.add(calcada);

  // ---------- Congresso (prédio genérico: duas torres, cúpula e "tigela"), lá no fundo
  const congresso = new THREE.Group();
  const janelas = (() => { // textura de janelas das torres
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#E9EEF2'; g.fillRect(0, 0, 64, 256); g.fillStyle = '#8DA9C4';
    for (let y = 4; y < 256; y += 9) g.fillRect(4, y, 56, 5);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  const matTorre = new THREE.MeshLambertMaterial({ map: janelas, flatShading: true });
  [-2.2, 2.2].forEach(x => { const t = caixa(3.4, 24, 3.4, matTorre); t.position.set(x, 12, -34); congresso.add(t); });
  const ponte = caixa(1.2, 2, 3.4, '#E9EEF2'); ponte.position.set(0, 18, -34); congresso.add(ponte);
  const base = caixa(60, 2.4, 12, '#EEF1F3'); base.position.set(0, 1.2, -28); congresso.add(base);
  const colunas = new THREE.Group();
  for (let x = -28; x <= 28; x += 2.4) { const c = caixa(0.5, 2.4, 0.5, '#FFFFFF'); c.position.set(x, 1.2, -21.9); colunas.add(c); }
  congresso.add(colunas);
  const cupula = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#F4F6F7'));
  cupula.position.set(-14, 2.4, -28); cupula.castShadow = true; congresso.add(cupula);
  const tigela = new THREE.Mesh(new THREE.CylinderGeometry(7, 2.5, 4, 18, 1, true), new THREE.MeshLambertMaterial({ color: '#F4F6F7', side: THREE.DoubleSide, flatShading: true }));
  tigela.position.set(14, 4.4, -28); tigela.castShadow = true; congresso.add(tigela);
  scene.add(congresso);

  // árvores de bloco e nuvens
  const arvores = [[-9, -10], [-12, -16], [9, -11], [13, -17], [-7, -6], [8, -5]];
  arvores.forEach(([x, z]) => { const tr = caixa(0.5, 1.6, 0.5, '#7A5230'); tr.position.set(x, 0.8, z); scene.add(tr);
    const cp = caixa(2, 2, 2, '#3E9B4F'); cp.position.set(x, 2.4, z); scene.add(cp); });
  const nuvens = [];
  [[-14, 22, -50, 1.2], [6, 26, -60, 1], [18, 20, -45, 0.8], [-4, 30, -70, 1.4]].forEach(([x, y, z, s]) => {
    const g = new THREE.Group();
    [[0, 0, 4, 1.4], [2.2, 0.5, 3, 1.6], [-2.4, 0.2, 2.6, 1.2]].forEach(([dx, dy, w, h]) => { const b = caixa(w * s, h * s, 2.4 * s, '#FFFFFF', false); b.position.set(dx * s, dy * s, 0); g.add(b); });
    g.position.set(x, y, z); g.userData.x0 = x; scene.add(g); nuvens.push(g);
  });

  // ---------- boneco de blocos (genérico por cargo: aqui, "deputado")
  function boneco({ terno = '#23262B', gravata = AM, pele = '#F0C29B', cabelo = '#1D1D1F', oculos = true } = {}) {
    const g = new THREE.Group();
    const corpo = new THREE.Group(); g.add(corpo);
    const pernaE = new THREE.Group(), pernaD = new THREE.Group();
    [[pernaE, -0.17], [pernaD, 0.17]].forEach(([p, x]) => { const m = caixa(0.3, 0.8, 0.32, '#16181B'); m.position.y = -0.4; p.add(m);
      const sap = caixa(0.32, 0.12, 0.42, '#0E0E0E'); sap.position.set(0, -0.78, 0.05); p.add(sap); p.position.set(x, 0.85, 0); corpo.add(p); });
    const tronco = caixa(0.72, 0.9, 0.42, terno); tronco.position.y = 1.3; corpo.add(tronco);
    const camisa = caixa(0.2, 0.86, 0.02, '#F7F7F7'); camisa.position.set(0, 1.32, 0.215); corpo.add(camisa);
    const grav = caixa(0.08, 0.6, 0.03, gravata); grav.position.set(0, 1.36, 0.232); corpo.add(grav);
    const bracoE = new THREE.Group(), bracoD = new THREE.Group();
    [[bracoE, -0.48], [bracoD, 0.48]].forEach(([b, x]) => { const m = caixa(0.24, 0.82, 0.28, terno); m.position.y = -0.38; b.add(m);
      const mao = caixa(0.22, 0.16, 0.24, pele); mao.position.y = -0.86; b.add(mao); b.position.set(x, 1.72, 0); corpo.add(b); });
    const cabeca = new THREE.Group(); cabeca.position.y = 1.78; corpo.add(cabeca);
    const rosto = caixa(0.62, 0.62, 0.58, pele); rosto.position.y = 0.32; cabeca.add(rosto);
    const cab = caixa(0.66, 0.18, 0.62, cabelo); cab.position.y = 0.66; cabeca.add(cab);
    const nuca = caixa(0.66, 0.4, 0.14, cabelo); nuca.position.set(0, 0.5, -0.26); cabeca.add(nuca);
    [-0.13, 0.13].forEach(x => { const o = caixa(0.09, 0.11, 0.02, '#141414', false); o.position.set(x, 0.38, 0.295); cabeca.add(o); });
    const boca = caixa(0.2, 0.05, 0.02, '#7A3B2E', false); boca.position.set(0, 0.17, 0.295); cabeca.add(boca);
    if (oculos) { const arm = caixa(0.5, 0.04, 0.02, '#2A2A2A', false); arm.position.set(0, 0.43, 0.305); cabeca.add(arm);
      [-0.13, 0.13].forEach(x => { const l = caixa(0.18, 0.16, 0.01, new THREE.MeshLambertMaterial({ color: '#BFD9EE', transparent: true, opacity: 0.45 }), false); l.position.set(x, 0.38, 0.31); cabeca.add(l); }); }
    g.userData = { corpo, pernaE, pernaD, bracoE, bracoD, cabeca, boca };
    return g;
  }
  const dep = boneco();
  scene.add(dep);

  // ---------- 12 blocos de ano (2014–2025): caem, ficam vermelhos; 2022 fica azul
  const ANOS = []; for (let a = 2014; a <= 2025; a++) ANOS.push(a);
  const texturas = {}; // ano → {cinza, verm, azul}
  function texturaAno(ano, cor) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = cor; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, 256, 20); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 236, 256, 20);
    g.fillStyle = '#FFFFFF'; g.font = '96px Anton'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(ano), 128, 134);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
  }
  function desenharTexturas() {
    ANOS.forEach(a => {
      const t = texturas[a] || (texturas[a] = {});
      t.cinza = texturaAno(a, CINZA); t.verm = texturaAno(a, VERM); t.azul = texturaAno(a, AZUL);
    });
  }
  desenharTexturas();
  const lado = 1.0, folga = 0.16, COLS = 3;
  const blocos = ANOS.map((a, i) => {
    // ano escrito só na face da frente; as outras faces levam a cor lisa (um pouco mais escura)
    const lisa = new THREE.MeshLambertMaterial({ color: CINZA });
    const frente = new THREE.MeshLambertMaterial({ map: texturas[a].cinza });
    const m = new THREE.Mesh(new THREE.BoxGeometry(lado, lado, lado), [lisa, lisa, lisa, lisa, frente, lisa]);
    m.castShadow = true; m.receiveShadow = true;
    const col = i % COLS, lin = Math.floor(i / COLS);          // 2014 em cima à esquerda, como se lê
    m.userData = { ano: a, i, x: 0.95 + (col - 1) * (lado + folga), y: 0.55 + (3 - lin) * (lado + folga), z: 0.2 };
    scene.add(m); return m;
  });
  const I2022 = ANOS.indexOf(2022);
  // a fonte da marca chega depois do 1º desenho: redesenha quando estiver pronta
  if (document.fonts && document.fonts.load) document.fonts.load('96px Anton').then(() => { desenharTexturas(); window.__desenhar && window.__desenhar(window.__ultimoT || 0); });

  // ---------- roteiro (horários em segundos)
  const R = {
    queda: 2.7, passoQueda: 0.07,          // blocos caem
    verm: 4.3, passoVerm: 0.2,             // ficam vermelhos, um por um
    azul: 6.75,                            // 2022 vira azul e pula
    susto: 7.0,                            // deputado leva as mãos para cima
  };
  const ordemVerm = ANOS.map((a, i) => i).filter(i => i !== I2022);

  // ---------- textos por cima (marca Jararaca: Anton, amarelo e preto)
  const TITULOS = [
    { ini: 0, fim: 2.45, html: 'AS CONTAS<br>DO GOVERNO', sub: 'FECHARAM NO <span class="vm">VERMELHO</span>?' },
    { ini: 2.45, fim: 6.6, html: '12 ANOS<br>DE CONTAS', sub: 'DE 2014 A 2025' },
    { ini: 6.6, fim: T + 1, html: 'SÓ <span class="az">2022</span><br>NO AZUL', sub: '11 DE 12 NO VERMELHO' },
  ];
  const topo = document.getElementById('titulo'), tit = topo.querySelector('.t'), sub = topo.querySelector('.s');
  let tituloAtual = -1;
  const FALA = [ // legenda palavra por palavra (na versão de verdade, os horários vêm do faster-whisper)
    ['as', 0.05], ['contas', 0.3], ['do', 0.62], ['governo', 0.8], ['fecharam', 1.25], ['no', 1.65], ['vermelho?', 1.82, VERM],
    ['olha', 2.5], ['doze', 2.85], ['anos', 3.15], ['de', 3.45], ['contas', 3.6],
    ['vermelho', 4.3, VERM], ['vermelho', 4.9, VERM], ['vermelho', 5.5, VERM], ['vermelho', 6.1, VERM],
    ['só', 6.7], ['dois', 6.95], ['mil', 7.2], ['e', 7.4], ['vinte', 7.5], ['e', 7.75], ['dois', 7.85], ['no', 8.15], ['azul', 8.35, AZUL],
  ];
  const leg = document.getElementById('legenda');
  let palavraAtual = -1;

  // ---------- desenho do quadro t
  function draw(t) {
    window.__ultimoT = t;
    // câmera: começa no Congresso (plano aberto) e desce até os blocos; respira devagar até o fim
    const kc = suave(fase(t, 0.6, 2.4));
    const resp = Math.sin(t * 0.9) * 0.12;
    camera.position.set(mix(0, 0.1, kc) + resp * 0.5, mix(9.5, 3.15, kc), mix(30, 12.4, kc) - fase(t, 3, 6) * 0.6);
    const alvo = new THREE.Vector3(mix(0, 0.25, kc), mix(11, 2.85, kc), mix(-30, 0, kc));
    camera.lookAt(alvo);
    // susto: câmera dá um tranco curto
    if (t > R.azul) { const k = fase(t, R.azul, 0.35); camera.position.y += Math.sin(k * Math.PI * 3) * 0.06 * (1 - k); }

    nuvens.forEach((n, i) => { n.position.x = n.userData.x0 + t * (0.35 + i * 0.08); });

    // deputado: entra andando pela direita, para, aponta os blocos, leva susto
    const u = dep.userData;
    const kAnda = fase(t, 0.9, 2.1);
    dep.position.set(mix(5.5, -1.75, suave(kAnda)), 0, 1.6);
    const andando = kAnda > 0 && kAnda < 1;
    const passo = andando ? Math.sin(t * 11) : 0;
    u.pernaE.rotation.x = passo * 0.6; u.pernaD.rotation.x = -passo * 0.6;
    u.corpo.position.y = andando ? Math.abs(Math.sin(t * 11)) * 0.06 : 0;
    const vira = suave(fase(t, 2.9, 0.4));
    dep.rotation.y = mix(-Math.PI / 2, 0.35, vira);           // de lado andando → de frente, meio virado para os blocos
    let bE = andando ? -passo * 0.5 : 0, bD = andando ? passo * 0.5 : 0, bDz = 0, bEz = 0;
    const kAponta = suave(fase(t, 3.6, 0.35)) * (1 - suave(fase(t, 6.5, 0.25)));
    bD = mix(bD, -1.35, kAponta); bDz = mix(0, 0.35, kAponta);  // braço direito aponta os blocos
    const kSusto = outBack(fase(t, R.susto, 0.4));
    bE = mix(bE, -2.7, kSusto); bD = mix(bD, -2.7, kSusto); bEz = mix(0, -0.35, kSusto); bDz = mix(bDz, 0.35, kSusto);
    u.bracoE.rotation.set(bE, 0, bEz); u.bracoD.rotation.set(bD, 0, bDz);
    u.cabeca.rotation.y = kAponta * 0.45 + (t > R.susto ? Math.sin((t - R.susto) * 9) * 0.18 * (1 - fase(t, R.susto, 1.5)) : 0);
    u.cabeca.rotation.x = -kAponta * 0.1;
    u.boca.scale.set(1, 1 + kSusto * 3, 1);                   // boca abre no susto
    if (t > R.susto) u.corpo.position.y = Math.max(0, Math.sin(fase(t, R.susto, 0.45) * Math.PI)) * 0.35;

    // blocos
    blocos.forEach(b => {
      const d = b.userData;
      const kq = fase(t, R.queda + d.i * R.passoQueda, 0.55);
      b.visible = kq > 0;
      b.position.set(d.x, d.y + (1 - outBounce(kq)) * 9, d.z);
      b.rotation.set(0, (1 - kq) * 0.8, 0);
      let tex = texturas[d.ano].cinza, s = 1;
      const ordem = ordemVerm.indexOf(d.i);
      if (ordem >= 0) {
        const iniV = R.verm + ordem * R.passoVerm;
        if (t >= iniV) { tex = texturas[d.ano].verm; s = 1 + Math.sin(fase(t, iniV, 0.22) * Math.PI) * 0.14; }
      } else if (t >= R.azul) {
        tex = texturas[d.ano].azul;
        const kz = outBack(fase(t, R.azul, 0.45));
        s = 1 + kz * 0.22; b.position.z = d.z + kz * 0.9; b.rotation.y = Math.sin(fase(t, R.azul, 0.6) * Math.PI * 2) * 0.25;
      }
      const fr = b.material[4];
      if (fr.map !== tex) { fr.map = tex; fr.needsUpdate = true; }
      b.material[0].color.set(tex === texturas[d.ano].verm ? '#B01E18' : tex === texturas[d.ano].azul ? '#184CA8' : '#7F8790');
      b.scale.setScalar(s);
    });

    // título do topo
    const iT = TITULOS.findIndex(x => t >= x.ini && t < x.fim);
    if (iT !== tituloAtual) { tituloAtual = iT; if (iT >= 0) { tit.innerHTML = TITULOS[iT].html; sub.innerHTML = TITULOS[iT].sub; } }
    if (iT >= 0) { const k = outBack(fase(t, TITULOS[iT].ini, 0.3)); topo.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * k}) rotate(${(1 - k) * -4}deg)`; topo.style.opacity = Math.min(1, k * 1.5); }

    // legenda palavra por palavra
    let iP = -1; for (let i = 0; i < FALA.length; i++) if (t >= FALA[i][1]) iP = i;
    if (iP !== palavraAtual) { palavraAtual = iP; if (iP >= 0) { leg.textContent = FALA[iP][0]; leg.style.color = FALA[iP][2] || AM; } }
    if (iP >= 0) { const k = outBack(fase(t, FALA[iP][1], 0.16)); leg.style.transform = `translateX(-50%) scale(${0.7 + 0.3 * k})`; }

    // barra de progresso
    document.getElementById('barra').style.width = (100 * t / T).toFixed(2) + '%';

    renderer.render(scene, camera);
    ctx2d.drawImage(renderer.domElement, 0, 0);
  }
  window.__desenhar = draw;

  // ---------- linha do tempo para o HyperFrames (ele controla o relógio pelo GSAP)
  const relogio = { t: 0 };
  const tl = gsap.timeline({ paused: true });
  tl.to(relogio, { t: T, duration: T, ease: 'none', onUpdate: () => draw(relogio.t) }, 0);
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
  tl.seek(0); draw(0);
})();
