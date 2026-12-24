// lugares.hpp : salao de marmore generico e uma rua. Nenhum predio real.
#pragma once
#include "industria.hpp"
#include "interior.hpp"
#include "joias.hpp"
const V3 SOL{-.50, .60, -.62};
inline void salao(Mundo& m) {
  m.ceu("ceu4_dia", {.amb = "#A8B4F0", .forca = .85, .rot = 60, .chao = "#C8B0A8"});  m.sol(SOL, 3.6, "#FFE6BE");
  auto mar = mat("#F0EAE2", {.rug = .5}), ouro = mat("#E4B44A", {.rug = .35, .met = .5});
  m.chapa(-14, -8, 14, 4.2, 0, mtex("xadrez", {.35, .35}, {.rug = .35, .esp = .6}));
  m.caixa({28, .3, 7}, {0, 4.2, 3.5}, mat("#3C6E8E", {.rug = .8}));  m.caixa({28, .12, .16}, {0, 4.0, 1.0}, ouro);  m.caixa({28, .12, 1.0}, {0, 4.02, .5}, mar);
  for (int i = -3; i <= 3; i++) if (i) { m.cil(.26, 5.6, {i * 2.0, 3.6, 2.8}, mar, {.n = 26});  m.caixa({.8, .8, .3}, {i * 2.0, 3.6, .15}, mar);  m.caixa({.8, .8, .24}, {i * 2.0, 3.6, 5.6}, ouro); }
}
inline void lugar_A(Mundo& m) { salao(m);  moedas(m, {-1.0, -.5, 0}, {{0, 0, 12}, {.15, .03, 7}, {-.14, .05, 15}}, 1.5); }
inline void lugar_B(Mundo& m) { salao(m);  Sorte r(4);  for (int i = 0; i < 26; i++) { double a = r.entre(0, 6.28), d = r.entre(.2, 1.5);  moedas(m, {d * std::cos(a), .75 + d * .5 * std::sin(a), 0}, {{0, 0, 26 - d * 13}, {.14, .03, 20 - d * 10}, {-.13, .06, 22 - d * 12}}, 1.7); } }
inline void lugar_C(Mundo& m) { salao(m);  m.caixa({4.9, .16, 3.5}, {0, 2.6, 1.78}, mat("#2A3658", {.rug = .7})); }
inline void rua(Mundo& m) {
  m.ceu("ceu4_por", {.amb = "#A08CE0", .forca = .8, .rot = 40, .chao = "#B08890"});  m.sol(SOL, 3.8, "#FFD0A0");
  m.chapa(-60, -20, 60, 90, 0, mtex("paver", {.45, .45}, {.alt = "paver", .fb = .4, .rug = .9}));
  const char* C[] = {"#E0A878", "#8FB0C8", "#D88A7A", "#A8B88A"};  for (int i = 0; i < 8; i++) predio(m, {-21 + i * 6.0, 15 + (i % 2) * 3.0, 0}, 5.2, 5, 7 + (i * 5 % 4) * 2.2, "arranha", C[i % 4], i % 3);
  poste(m, {-2.0, 2.6, 0});  poste(m, {3.4, 4.2, 0});  arvore(m, {2.4, 5.5, 0}, .9, 7);
}
inline void lugar_J(Mundo& m) { rua(m);  caixote(m, {-1.7, -.7, 0}, {.6, .45, .4}, .15); }
inline void lugar_K(Mundo& m) { rua(m);  banco(m, {1.6, 1.9, 0}); }
