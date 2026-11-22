#!/usr/bin/env python3
# 🎼 Trilhas próprias do Jararaca, compostas por código (sem direito autoral: nada é baixado, tudo é sintetizado aqui).
# Uso: python3 ferramentas/compor.py <pasta_saida> [estilo ...]
# Gera um WAV de ~64 s por estilo (o robô repete em loop se o Reel for maior, e a música abaixa quando a voz fala).
# Estilos: tensao, trap, documentario, pulso, suspense — todos em tom menor, no clima de notícia/crítica.
import sys

import numpy as np
import soundfile as sf

SR = 44100
rng = np.random.default_rng(2026)


# ------------------------------------------------------------------ utilidades (tudo vetorizado, só numpy)
def hz(nota):
    """nota MIDI → frequência"""
    return 440.0 * 2 ** ((nota - 69) / 12)


def filtro(x, corte_baixo=None, corte_alto=None):
    """passa-faixa suave pelo espectro (FFT): bom o bastante para música de fundo"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones_like(f)
    if corte_alto:
        g *= 1 / (1 + (f / corte_alto) ** 4)
    if corte_baixo:
        g *= 1 / (1 + (corte_baixo / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X * g, len(x))


def eco(x, tamanho=1.8, mistura=0.25):
    """reverberação: convolução com ruído que decai (sala), via FFT"""
    n = int(tamanho * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (n / 5))
    ir = filtro(ir, 200, 6000)
    ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    tam = 1 << (m - 1).bit_length()
    molhado = np.fft.irfft(np.fft.rfft(x, tam) * np.fft.rfft(ir, tam), tam)[:len(x)]
    return x * (1 - mistura) + molhado * mistura * 1.6


def env(n, ataque=0.005, queda=0.3, sustento=0.0):
    t = np.arange(n) / SR
    e = np.exp(-t / max(queda, 1e-3)) * (1 - sustento) + sustento
    a = int(ataque * SR)
    if a > 0:
        e[:a] *= np.linspace(0, 1, a)
    fim = min(n, int(0.01 * SR))
    e[-fim:] *= np.linspace(1, 0, fim)
    return e


def por(mix, pos, som, vol=1.0):
    p = int(pos * SR)
    if p >= len(mix):
        return
    k = min(len(som), len(mix) - p)
    mix[p:p + k] += som[:k] * vol


# ------------------------------------------------------------------ instrumentos
def bumbo(peso=1.0):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    f = 45 + 95 * np.exp(-t * 30)
    corpo = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
    clique = rng.standard_normal(n) * np.exp(-t * 300) * 0.3
    return (corpo + clique) * peso


def palma():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    r = filtro(rng.standard_normal(n), 900, 5000)
    e = np.exp(-t * 25) + 0.6 * np.exp(-((t - 0.012) * 300) ** 2) + 0.5 * np.exp(-((t - 0.024) * 300) ** 2)
    return r * e * 0.5


def chimbal(aberto=False):
    n = int((0.25 if aberto else 0.06) * SR)
    t = np.arange(n) / SR
    r = filtro(rng.standard_normal(n), 7000, None)
    return r * np.exp(-t * (12 if aberto else 70)) * 0.35


def baixo808(nota, dur, desliza_de=None):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = np.full(n, hz(nota))
    if desliza_de is not None:
        f = hz(nota) + (hz(desliza_de) - hz(nota)) * np.exp(-t * 18)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR)
    s = np.tanh(s * 1.8)                       # um pouco de saturação: o 808 aparece no celular
    return s * env(n, 0.005, dur * 0.8, 0.3) * 0.7


def piano(nota, dur, vol=0.5):
    """piano "de feltro": parciais com decaimento diferente e um leve martelo"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f0 = hz(nota)
    s = np.zeros(n)
    for k, a in enumerate([1, 0.45, 0.25, 0.12, 0.06], start=1):
        s += a * np.sin(2 * np.pi * f0 * k * t * (1 + 0.0004 * k * k)) * np.exp(-t * (1.2 + 0.9 * k))
    s += rng.standard_normal(n) * np.exp(-t * 200) * 0.02
    return filtro(s, None, 3500) * env(n, 0.003, 9, 0) * vol


def pad(notas, dur, vol=0.12, brilho=1400):
    """acorde longo de "cordas sintéticas": dente-de-serra desafinado, filtrado, entrada lenta"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for nota in notas:
        for d in (-0.08, 0.0, 0.07):
            f = hz(nota + d)
            s += 2 * ((f * t) % 1) - 1
    s = filtro(s / (3 * len(notas)), 120, brilho)
    e = np.minimum(1, t / 0.8) * np.minimum(1, (dur - t) / 0.6).clip(0, 1)
    return s * e * vol


def pluck(nota, dur=0.35, vol=0.18):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(nota)
    s = (2 * ((f * t) % 1) - 1) * 0.6 + np.sin(2 * np.pi * f * t)
    return filtro(s, 150, 2500) * np.exp(-t * 9) * vol


def tambor(dur=1.2):
    """tímpano grave, para o suspense"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(38) * (1 + 0.15 * np.exp(-t * 20))
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * filtro(rng.standard_normal(n), 60, 400)
    return s * np.exp(-t * 3.5) * 0.6


# ------------------------------------------------------------------ estilos
# progressões em Lá menor / Dó menor (notas MIDI): cada acorde dura 1 compasso
AM = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]          # Am F C G
CM = [[60, 63, 67], [56, 60, 63], [58, 62, 65], [55, 59, 62]]          # Cm Ab Bb G


def compasso_loop(bpm, segundos, fn):
    batida = 60 / bpm
    total = int(segundos * SR)
    mix = np.zeros(total)
    c = 0
    while c * 4 * batida < segundos:
        fn(mix, c, c * 4 * batida, batida)
        c += 1
    return mix


def tensao(seg):
    def f(mix, c, t0, b):
        acorde = AM[c % 4]
        por(mix, t0, pad([x - 12 for x in acorde], 4 * b, 0.14))
        for i in range(4):
            por(mix, t0 + i * b, bumbo(0.9 if i % 2 == 0 else 0.5))
            if i % 2 == 1:
                por(mix, t0 + i * b, palma(), 0.6)
            for m in (0, 0.5):
                swing = 0.06 * b if m else 0
                por(mix, t0 + (i + m) * b + swing, chimbal(), 0.7 if m else 0.45)
            por(mix, t0 + i * b, baixo808(acorde[0] - 24, b * 0.95), 0.5)
        if c >= 2:   # arpejo entra depois de 2 compassos
            for i, nota in enumerate((acorde * 3)[:8]):
                por(mix, t0 + i * b / 2, pluck(nota + 12), 0.8)
    return compasso_loop(92, seg, f)


def trap(seg):
    def f(mix, c, t0, b):
        acorde = CM[c % 4]
        por(mix, t0, pad(acorde, 4 * b, 0.09, 1100))
        por(mix, t0, bumbo(1.0))
        por(mix, t0 + 2.5 * b, bumbo(0.8))
        por(mix, t0 + 2 * b, palma(), 0.9)
        for i in range(16):                               # chimbal em semicolcheias, com "rolagem" no fim
            por(mix, t0 + i * b / 4, chimbal(), 0.55 if i % 2 == 0 else 0.35)
        if c % 2 == 1:
            for j in range(6):
                por(mix, t0 + 3.5 * b + j * b / 12, chimbal(), 0.35)
        por(mix, t0, baixo808(acorde[0] - 24, 2.2 * b, desliza_de=acorde[0] - 19 if c % 2 else None), 0.9)
        por(mix, t0 + 2.5 * b, baixo808(acorde[0] - 24, 1.4 * b), 0.7)
        melodia = [acorde[2] + 12, acorde[1] + 12, acorde[0] + 12, acorde[1] + 12]
        for i, nota in enumerate(melodia):                  # sino em tom menor
            por(mix, t0 + i * b, piano(nota, 1.2, 0.22))
    return compasso_loop(140 / 2, seg, f)                   # meio tempo: sensação de 140


def documentario(seg):
    def f(mix, c, t0, b):
        acorde = AM[c % 4]
        por(mix, t0, pad([x - 12 for x in acorde], 4 * b, 0.10, 900))
        por(mix, t0, piano(acorde[0] - 12, 3.5, 0.35))
        for i, nota in enumerate([acorde[0], acorde[1], acorde[2], acorde[1]]):
            por(mix, t0 + i * b + (0.02 if i else 0), piano(nota + 12, 2.0, 0.28))
        por(mix, t0, bumbo(0.45))
        por(mix, t0 + 2 * b, bumbo(0.3))
    return compasso_loop(80, seg, f)


def pulso(seg):
    def f(mix, c, t0, b):
        acorde = AM[c % 4]
        por(mix, t0, pad(acorde, 4 * b, 0.10, 1800))
        for i in range(4):
            por(mix, t0 + i * b, bumbo(0.8))
            por(mix, t0 + (i + 0.5) * b, chimbal(aberto=True), 0.35)
        for i in range(16):                               # baixo pulsando em semicolcheias
            nota = acorde[0] - 24 + (12 if i % 4 == 2 else 0)
            por(mix, t0 + i * b / 4, pluck(nota, 0.18, 0.35))
        if c % 4 >= 2:
            for i, nota in enumerate((acorde * 2)[:6]):
                por(mix, t0 + i * b * 2 / 3, pluck(nota + 12, 0.3, 0.14))
    return compasso_loop(110, seg, f)


def suspense(seg):
    def f(mix, c, t0, b):
        acorde = AM[c % 4]
        por(mix, t0, pad([acorde[0] - 12, acorde[0] - 5], 4 * b, 0.16, 700))
        por(mix, t0, tambor(), 0.9)
        if c % 2 == 1:
            por(mix, t0 + 2.5 * b, tambor(0.8), 0.5)
        for i in range(8):                                 # "relógio" em colcheias
            por(mix, t0 + i * b / 2, chimbal(), 0.5 if i % 2 == 0 else 0.25)
        for i, nota in enumerate([acorde[0], acorde[0] + 1, acorde[0], acorde[0] - 1]):   # ostinato de meio-tom
            por(mix, t0 + i * b, piano(nota, 1.0, 0.2))
    return compasso_loop(70, seg, f)


ESTILOS = {'tensao': tensao, 'trap': trap, 'documentario': documentario, 'pulso': pulso, 'suspense': suspense}


def finalizar(x):
    x = eco(x, 1.6, 0.22)
    fade = int(1.5 * SR)
    x[:int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))
    x[-fade:] *= np.linspace(1, 0, fade)
    x /= max(1e-6, np.max(np.abs(x))) / 0.85
    # estéreo: um atraso mínimo num canal dá largura sem mudar o som
    d = int(0.012 * SR)
    dir_ = np.concatenate([np.zeros(d), x[:-d]])
    return np.stack([x, 0.7 * x + 0.3 * dir_], axis=1)


if __name__ == '__main__':
    pasta = sys.argv[1]
    nomes = sys.argv[2:] or list(ESTILOS)
    for nome in nomes:
        sf.write(pasta + '/' + nome + '.wav', finalizar(ESTILOS[nome](64)), SR)
        print('ok', nome)
