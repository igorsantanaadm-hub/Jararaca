#!/usr/bin/env python3
# 🎯 Momento de cada palavra da narração (para a legenda karaokê), com faster-whisper na CPU.
# Uso: python3 ferramentas/palavras.py pedido.json
# pedido.json: { "modelo": "base", "blocos": [ { "audio": "voz-01.wav", "texto": "fala do roteiro" }, ... ] }
# Saída (última linha): [ [ { "p": "palavra do ROTEIRO", "ini": 0.12, "fim": 0.40 }, ... ], ... ]  (um item por bloco)
#
# A legenda mostra sempre o TEXTO DO ROTEIRO (o que foi checado), nunca o que o reconhecimento "ouviu":
# o reconhecimento só empresta os horários. As palavras do roteiro são casadas com as reconhecidas
# (difflib); as que não casam ganham horário interpolado entre as vizinhas.
import difflib
import json
import re
import sys
import unicodedata

from faster_whisper import WhisperModel


def norm(w):
    w = unicodedata.normalize('NFD', w.lower())
    w = ''.join(c for c in w if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]', '', w)


def alinhar(roteiro, reconhecidas, duracao):
    """roteiro: lista de palavras (texto); reconhecidas: [(palavra, ini, fim)] → [(palavra, ini, fim)]"""
    a = [norm(w) for w in roteiro]
    b = [norm(w) for w, _, _ in reconhecidas]
    tempos = [None] * len(roteiro)
    for bloco in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(bloco.size):
            _, ini, fim = reconhecidas[bloco.b + k]
            tempos[bloco.a + k] = (ini, fim)
    # preenche as que não casaram: reparte o intervalo entre as conhecidas, pelo tamanho da palavra
    i = 0
    n = len(roteiro)
    while i < n:
        if tempos[i] is not None:
            i += 1
            continue
        j = i
        while j < n and tempos[j] is None:
            j += 1
        ini = tempos[i - 1][1] if i > 0 else 0.0
        fim = tempos[j][0] if j < n else duracao
        if fim < ini:
            fim = ini
        pesos = [max(2, len(roteiro[k])) for k in range(i, j)]
        total = sum(pesos)
        t = ini
        for k, p in zip(range(i, j), pesos):
            d = (fim - ini) * p / total
            tempos[k] = (t, t + d)
            t += d
        i = j
    return [(w, round(s, 3), round(e, 3)) for w, (s, e) in zip(roteiro, tempos)]


def main(caminho):
    with open(caminho, encoding='utf-8') as f:
        p = json.load(f)
    modelo = WhisperModel(p.get('modelo', 'base'), device='cpu', compute_type='int8')
    saida = []
    for b in p['blocos']:
        roteiro = b['texto'].split()
        segs, info = modelo.transcribe(b['audio'], language='pt', word_timestamps=True, beam_size=1,
                                       vad_filter=False, initial_prompt=b['texto'][:200])
        reconhecidas = [(w.word.strip(), w.start, w.end) for s in segs for w in (s.words or [])]
        saida.append([{'p': w, 'ini': s, 'fim': e} for w, s, e in alinhar(roteiro, reconhecidas, info.duration)])
        print('  bloco: %d palavras do roteiro, %d reconhecidas' % (len(roteiro), len(reconhecidas)), file=sys.stderr)
    print(json.dumps(saida, ensure_ascii=False))


if __name__ == '__main__':
    main(sys.argv[1])
