// 🎞️ Vídeos de fundo do Reel dinâmico (Pixabay / Pexels) — v8.0
// Mesma ideia da foto (foto.js): a pauta vira termos de busca em inglês, a API devolve clipes,
// e o mesmo filtro reprova o que não é do assunto (panqueca, dólar, retrato posado).
// Sem chave ou sem clipe aprovado, o Reel usa a foto, e sem foto um fundo escuro: nunca derruba o vídeo.
const fs = require('fs');
const path = require('path');
const { escolherTermoFoto, fotoServe } = require('./foto');

const log = (...a) => console.log(new Date().toISOString(), ...a);
// fundo genérico de política/economia, para completar quando o tema rende poucos clipes
const RESERVA = ['city street crowd walking', 'government building flag', 'office paperwork hands'];
const MAX_MB = 25;

// termos da pauta + reserva, sem repetir (puro, testável)
function termosVideo(pauta) {
  return [...new Set((escolherTermoFoto(pauta) || []).concat(RESERVA))];
}

// o melhor arquivo de um resultado: lado menor perto de 1080 (sai nítido no 1080×1920), sem passar de ~25 MB
function escolherArquivo(arquivos) {
  const ok = (arquivos || []).filter(a => a && a.url && a.altura >= 640 && (!a.bytes || a.bytes < MAX_MB * 1048576));
  ok.sort((a, b) => Math.abs(a.altura - 1080) - Math.abs(b.altura - 1080));
  return ok[0] || null;
}

async function pixabay(termo) {
  const r = await fetch('https://pixabay.com/api/videos/?key=' + process.env.PIXABAY_API_KEY + '&q=' + encodeURIComponent(termo)
    + '&video_type=film&safesearch=true&per_page=20', { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('Pixabay vídeos HTTP ' + r.status);
  return ((await r.json()).hits || []).map(h => ({
    tags: h.tags || '', duracao: h.duration || 0, autor: h.user || '', pagina: h.pageURL || '', banco: 'Pixabay',
    arquivo: escolherArquivo(Object.values(h.videos || {}).map(v => ({ url: v.url, altura: Math.min(v.width || 0, v.height || 0), bytes: v.size })))
  }));
}

async function pexels(termo, horizontal) {
  const r = await fetch('https://api.pexels.com/videos/search?query=' + encodeURIComponent(termo) + '&orientation=' + (horizontal ? 'landscape' : 'portrait') + '&per_page=15', {
    headers: { Authorization: process.env.PEXELS_API_KEY }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('Pexels vídeos HTTP ' + r.status);
  return ((await r.json()).videos || []).map(v => ({
    // o Pexels não tem tags: o endereço da página descreve o vídeo ("/video/stack-of-coins-123/")
    tags: String(v.url || '').split('/video/')[1] || '', duracao: v.duration || 0, autor: (v.user || {}).name || '', pagina: v.url || '', banco: 'Pexels',
    arquivo: escolherArquivo((v.video_files || []).filter(f => /mp4/.test(f.file_type || '')).map(f => ({ url: f.link, altura: Math.min(f.width || 0, f.height || 0) })))
  }));
}

// busca até `quantos` clipes diferentes e baixa na pasta. Devolve [{ arquivo, duracao, credito }]
async function buscarVideos(pauta, pasta, quantos = 5, opcoes = {}) {
  const banco = process.env.PEXELS_API_KEY ? pexels : (process.env.PIXABAY_API_KEY ? pixabay : null);
  if (!banco) { log('fundo: sem chave do Pexels/Pixabay — o Reel usa foto'); return []; }
  fs.mkdirSync(pasta, { recursive: true });
  const escolhidos = []; const vistos = new Set();
  // opcoes.termos: a busca escrita pela IA para o bloco (v11.1); sem ela, os termos da pauta + reserva
  const termos = opcoes.termos && opcoes.termos.length ? opcoes.termos : termosVideo(pauta);
  for (const termo of termos) {
    if (escolhidos.length >= quantos) break;
    let lista = [];
    try { lista = await banco(termo, opcoes.horizontal); } catch (e) { log('fundo: busca falhou (' + e.message + ')'); break; }
    // até 2 clipes por termo: variedade sem fugir do assunto
    // os que mais casam com o termo primeiro ("tax forms calculator": tags com tax + forms ganham de só calculator)
    const casa = v => termo.toLowerCase().split(/\s+/).filter(w => w.length > 2 && String(v.tags).toLowerCase().includes(w.replace(/s$/, ''))).length;
    const bons = lista.filter(v => v.arquivo && v.duracao >= 4 && !vistos.has(v.arquivo.url) && !(opcoes.evitar || new Set()).has(v.arquivo.url) && fotoServe(v.tags, termo))
      .sort((a, b) => casa(b) - casa(a)).slice(0, 2);
    for (const v of bons) {
      if (escolhidos.length >= quantos) break;
      try {
        const destino = path.join(pasta, 'fundo-' + (escolhidos.length + 1) + '.mp4');
        const r = await fetch(v.arquivo.url, { signal: AbortSignal.timeout(120000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        fs.writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
        vistos.add(v.arquivo.url);
        escolhidos.push({ arquivo: destino, duracao: v.duracao, termo, credito: v.banco + (v.autor ? '/' + v.autor : ''), pagina: v.pagina, url: v.arquivo.url });
      } catch (e) { log('fundo: download falhou (' + e.message + ')'); }
    }
  }
  log('fundo: ' + escolhidos.length + ' clipe(s) — ' + escolhidos.map(x => x.termo).join(' | '));
  return escolhidos;
}

module.exports = { buscarVideos, termosVideo, escolherArquivo, RESERVA };
