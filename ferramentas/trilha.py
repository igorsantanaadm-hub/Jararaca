#!/usr/bin/env python3
# 🎵 Trilha e efeitos do Reel, compostos na hora (sem direito autoral: é tudo gerado aqui, nada é baixado).
# Uso: python3 ferramentas/trilha.py <pasta> <segundos> [semente]
# Grava na pasta: trilha.wav (batida + baixo + fundo de tensão), whoosh.wav (corte) e tum.wav (número).
import sys

import numpy as np
import soundfile as sf

SR = 44100


def env(n, ataque, queda):
    """envelope simples: sobe em `ataque` amostras e cai exponencialmente"""
    t = np.arange(n)
    e = np.exp(-t / max(1, queda))
    if ataque:
        e[:ataque] *= np.linspace(0, 1, ataque)
    return e


def passa_baixa(x, corte):
    """filtro de 1 polo (vetorizado em blocos pequenos não precisa: o sinal é curto)"""
    a = np.exp(-2 * np.pi * corte / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def bumbo():
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    freq = 45 + 85 * np.exp(-t * 28)          # cai de 130 Hz para 45 Hz
    fase = 2 * np.pi * np.cumsum(freq) / SR
    return np.sin(fase) * env(n, 30, 0.16 * SR) * 0.9


def chimbal(rng):
    n = int(0.05 * SR)
    r = rng.standard_normal(n)
    r = r - passa_baixa(r, 6000)               # só o agudo
    return r * env(n, 5, 0.012 * SR) * 0.18


def nota(f, dur, tipo, vol):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if tipo == 'baixo':
        s = np.sign(np.sin(2 * np.pi * f * t)) * 0.35 + np.sin(2 * np.pi * f * t)
        s = passa_baixa(s, 220)
        return s * env(n, int(0.01 * SR), dur * SR * 0.7) * vol
    # fundo: três senos levemente desafinados, entrada lenta
    s = sum(np.sin(2 * np.pi * f * k * t + k) for k in (1.0, 1.003, 0.997)) / 3
    e = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.4).clip(0, 1)
    return s * e * vol


def trilha(segundos, semente):
    rng = np.random.default_rng(semente)
    bpm = 96
    batida = 60 / bpm
    total = int((segundos + 1) * SR)
    mix = np.zeros(total)
    # Lá menor → Fá → Dó → Sol (tensão de noticiário), um acorde por compasso
    acordes = [(110.0, [220.0, 261.6, 329.6]), (87.3, [174.6, 220.0, 261.6]),
               (130.8, [261.6, 329.6, 392.0]), (98.0, [196.0, 246.9, 293.7])]
    k = bumbo()
    i = 0
    t = 0.0
    while t < segundos + 1:
        compasso = int(t / (4 * batida))
        raiz, triade = acordes[compasso % 4]
        pos = int(t * SR)
        if i % 4 == 0:                          # início do compasso: baixo e fundo
            for f in triade:
                pad = nota(f, 4 * batida, 'fundo', 0.05)
                mix[pos:pos + len(pad)] += pad[:max(0, total - pos)]
        if i % 2 == 0 or rng.random() < 0.15:   # bumbo nos tempos 1 e 3 (e às vezes no meio)
            mix[pos:pos + len(k)] += k[:max(0, total - pos)]
        b = nota(raiz, batida * 0.9, 'baixo', 0.22)
        mix[pos:pos + len(b)] += b[:max(0, total - pos)]
        for meio in (0, 0.5):                   # chimbal em colcheias
            p2 = int((t + meio * batida) * SR)
            h = chimbal(rng)
            mix[p2:p2 + len(h)] += h[:max(0, total - p2)]
        i += 1
        t += batida
    mix = mix[:int(segundos * SR)]
    fade = int(1.5 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)
    mix /= max(1e-6, np.max(np.abs(mix))) / 0.8
    return np.stack([mix, mix], axis=1)


def whoosh(semente):
    rng = np.random.default_rng(semente + 1)
    n = int(0.4 * SR)
    r = rng.standard_normal(n)
    t = np.arange(n) / SR
    # ruído que "passa": filtro abrindo e fechando
    corte = 300 + 5000 * np.sin(np.pi * t / t[-1]) ** 2
    y = np.empty(n)
    acc = 0.0
    for i in range(n):
        a = np.exp(-2 * np.pi * corte[i] / SR)
        acc = (1 - a) * r[i] + a * acc
        y[i] = acc
    y *= np.sin(np.pi * t / t[-1]) ** 2
    y /= np.max(np.abs(y)) / 0.6
    return np.stack([y, y], axis=1)


def tum():
    n = int(0.7 * SR)
    t = np.arange(n) / SR
    freq = 40 + 70 * np.exp(-t * 18)
    y = np.sin(2 * np.pi * np.cumsum(freq) / SR) * env(n, 40, 0.28 * SR)
    y /= np.max(np.abs(y)) / 0.9
    return np.stack([y, y], axis=1)


def efeitos(segundos, cortes, numeros, semente):
    """faixa de efeitos: whoosh em cada corte, tum em cada número que aparece"""
    total = int((segundos + 1) * SR)
    mix = np.zeros((total, 2))
    w, t = whoosh(semente), tum()
    for c in cortes:
        p = max(0, int((c - 0.18) * SR))   # o whoosh chega um pouco antes do corte
        mix[p:p + len(w)] += w[:max(0, total - p)] * 0.5
    for c in numeros:
        p = max(0, int(c * SR))
        mix[p:p + len(t)] += t[:max(0, total - p)] * 0.8
    return mix[:int(segundos * SR)]


if __name__ == '__main__':
    # uso 1: python3 trilha.py <pasta> <segundos> [semente]
    # uso 2: python3 trilha.py <pedido.json>  →  {pasta, segundos, semente, cortes: [s], numeros: [s]}
    if sys.argv[1].endswith('.json'):
        import json
        with open(sys.argv[1], encoding='utf-8') as f:
            p = json.load(f)
        pasta, seg, semente = p['pasta'], float(p['segundos']), int(p.get('semente', 7))
        sf.write(pasta + '/efeitos.wav', efeitos(seg, p.get('cortes', []), p.get('numeros', []), semente), SR)
    else:
        pasta, seg = sys.argv[1], float(sys.argv[2])
        semente = int(sys.argv[3]) if len(sys.argv) > 3 else 7
    sf.write(pasta + '/trilha.wav', trilha(seg, semente), SR)
    print('ok')
