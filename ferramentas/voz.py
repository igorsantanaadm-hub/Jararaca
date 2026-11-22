#!/usr/bin/env python3
# 🎙️ Gera a narração com Kokoro-82M (mesmo script do robô Sabia Não?, voz masculina aqui) (roda na CPU, sem internet depois de baixar o modelo).
# Uso: python3 ferramentas/voz.py pedido.json
# O pedido.json tem: { "modelo": "...", "vozes": "...", "voz": "pm_alex", "velocidade": 1.0,
#                      "trechos": [ { "texto": "...", "destino": "/tmp/a1.wav" }, ... ] }
# Devolve no terminal um JSON com a duração de cada trecho.
import json
import re
import sys
import time

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

PAUSA_FIM = 0.26    # respiro no fim de cada trecho
PAUSA_FRASE = 0.22  # respiro ENTRE as frases de um mesmo trecho
PAUSA_VIRGULA = 0.10


def em_frases(texto):
    """Quebra o trecho em frases. O Kokoro lê tudo de uma vez e fica sem fôlego:
    narrando frase a frase, com um respiro no meio, a fala ganha ritmo de locução."""
    partes = [f.strip() for f in re.split(r'(?<=[.!?])\s+', texto) if f.strip()]
    saida = []
    for f in partes:
        # frase muito longa também cansa: quebra nas vírgulas, mas só se passar de 110 caracteres
        if len(f) > 110:
            pedacos, atual = [], ''
            for p in re.split(r'(?<=,)\s+', f):
                if atual and len(atual) + len(p) > 110:
                    pedacos.append((atual.strip(), PAUSA_VIRGULA)); atual = p
                else:
                    atual = (atual + ' ' + p).strip()
            if atual:
                pedacos.append((atual.strip(), PAUSA_FRASE))
            saida.extend(pedacos)
        else:
            saida.append((f, PAUSA_FRASE))
    if saida:
        saida[-1] = (saida[-1][0], PAUSA_FIM)
    return saida or [(texto, PAUSA_FIM)]


def main(caminho_pedido):
    with open(caminho_pedido, encoding='utf-8') as f:
        p = json.load(f)
    k = Kokoro(p['modelo'], p['vozes'])
    saida = []
    for i, t in enumerate(p['trechos']):
        inicio = time.time()
        pedacos = []
        sr = 24000
        frases = []   # onde cada frase começa e termina (o Reel dinâmico corta a tela no ritmo da fala)
        pos = 0
        for frase, pausa in em_frases(t['texto']):
            a, sr = k.create(frase, voice=p.get('voz', 'pm_alex'),
                             speed=float(p.get('velocidade', 1.0)), lang='pt-br')
            frases.append({'texto': frase, 'ini': round(pos / sr, 3), 'fim': round((pos + len(a)) / sr, 3)})
            pos += len(a) + int(sr * pausa)
            pedacos.append(a)
            pedacos.append(np.zeros(int(sr * pausa), dtype=a.dtype))
        audio = np.concatenate(pedacos)
        sf.write(t['destino'], audio, sr)
        dur = len(audio) / sr
        saida.append({'destino': t['destino'], 'duracao': round(dur, 3), 'frases': frases})
        print('  trecho %d/%d: %.2f s de áudio (gerado em %.1f s)' % (i + 1, len(p['trechos']), dur, time.time() - inicio),
              file=sys.stderr)
    print(json.dumps(saida))


if __name__ == '__main__':
    main(sys.argv[1])
