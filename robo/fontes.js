// Fontes da marca (Anton e Archivo, licença OFL) EMBUTIDAS no HTML da arte e do vídeo.
// Antes vinham do Google Fonts pela internet: quando a conexão falhava (ou chegava tarde), a tela saía na fonte
// reserva — foi o que aconteceu na 1ª tela do Reel J261121-2 e na capa do vídeo longo. Agora não há o que baixar.
const fs = require('fs');
const path = require('path');

let cache = null;
const arquivo = (pkg, nome) => 'data:font/woff2;base64,' + fs.readFileSync(require.resolve(pkg + '/files/' + nome)).toString('base64');

// @font-face das duas fontes (400 e 700 da Archivo; 600 cai no 700)
function fontesCss() {
  if (cache) return cache;
  cache = "@font-face{font-family:'Anton';font-weight:400;font-style:normal;src:url(" + arquivo('@fontsource/anton', 'anton-latin-400-normal.woff2') + ") format('woff2')}\n"
    + "@font-face{font-family:'Archivo';font-weight:400;font-style:normal;src:url(" + arquivo('@fontsource/archivo', 'archivo-latin-400-normal.woff2') + ") format('woff2')}\n"
    + "@font-face{font-family:'Archivo';font-weight:600 700;font-style:normal;src:url(" + arquivo('@fontsource/archivo', 'archivo-latin-700-normal.woff2') + ") format('woff2')}\n";
  return cache;
}

// base.css da marca, sem o @import do Google Fonts e com as fontes embutidas no lugar
function baseCss() {
  const base = fs.readFileSync(path.join(__dirname, 'templates', 'base.css'), 'utf8').replace(/@import\s+url\([^)]*\)\s*;?/g, '');
  return fontesCss() + base;
}

module.exports = { fontesCss, baseCss };
