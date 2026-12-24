#!/bin/sh
# Prepara o motor de animação "Histórias em código" (github.com/paullabs/historias-em-codigo): grátis, sem conta.
# A versão é fixa (um commit exato), para um vídeo de hoje sair igual amanhã. O motor fica em .motor-animado/, fora do Git.
# Uso: sh animacao/instalar.sh
set -e
VERSAO=5e5d53109f21c7c8f120de103603eb01d6b2a80e
RAIZ=$(cd "$(dirname "$0")/.." && pwd); DEST="$RAIZ/.motor-animado"
if [ "$(git -C "$DEST" rev-parse HEAD 2>/dev/null)" != "$VERSAO" ]; then
  mkdir -p "$DEST"; git -C "$DEST" init -q
  git -C "$DEST" fetch -q --depth 1 https://github.com/paullabs/historias-em-codigo "$VERSAO"
  git -C "$DEST" checkout -q -f FETCH_HEAD
fi
# Ajuste nosso: tamanho do vídeo pela variável ESCALA (1 = 1080x1920). O tamanho cheio levaria de 40 min a 2 h no GitHub.
ARQ="$DEST/skills/historias-em-codigo/cpp/historia.hpp"
if ! grep -q 'getenv("ESCALA")' "$ARQ"; then
  sed -i.antes 's/return filme(h, p, 1, p.raios/return filme(h, p, getenv("ESCALA") ? atof(getenv("ESCALA")) : 1, p.raios/' "$ARQ"
  grep -q 'getenv("ESCALA")' "$ARQ" || { echo "ERRO: não consegui ajustar o tamanho do vídeo no motor" >&2; exit 1; }
fi
# No Linux o motor só compila com clang + libc++ (com o g++ dá erro). No Mac já vem assim.
if [ "$(uname)" = "Linux" ]; then
  teste() { echo '#include <version>
int main(){}' | clang++ -stdlib=libc++ -std=c++20 -x c++ - -o /dev/null 2>/dev/null; }
  if ! teste; then
    SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
    $SUDO apt-get update -qq && $SUDO apt-get install -y -qq clang libc++-dev libc++abi-dev
    teste || { echo "ERRO: clang com libc++ não funcionou" >&2; exit 1; }
  fi
  command -v ffmpeg >/dev/null || { SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo; $SUDO apt-get install -y -qq ffmpeg; }
fi
echo "motor pronto: $DEST"
