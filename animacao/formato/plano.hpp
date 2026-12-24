// plano.hpp : monta as cenas pedidas em dados.hpp. Quem manda no tempo e a voz: cada cena dura o que a fala dela dura.
#pragma once
#include "lugares.hpp"
#include "personagens.hpp"
/// receita de um tipo de cena, no relogio dela: comeca em a, termina em b
struct Receita { double a, b; vector<Chave> cam; vector<Tranco> treme; vector<pair<double, double>> fo; function<void(Mundo&)> mundo; DesenhoCena (*cena)(const dados::Cena&, RelogioCena); string entra; };
inline Receita receita(const string& t) {
  if (t == "pergunta") return {0, 90, {{0, {-1.2, -2.0, .9}, {.1, .6, 1.2}, 1150}, {40, {-.3, -2.7, 1.25}, {.1, .7, 1.3}, 1130}, {99, {.7, -2.9, 1.35}, {.1, .7, 1.3}, 1130}}, {}, {{0, 2.7}, {99, 3.6}}, lugar_A, cena_pergunta, "coluna"};
  if (t == "valor") return {90, 185, {{81, {-1.5, -2.9, 1.0}, {0, .7, 1.35}, 1130}, {140, {-.2, -2.9, 1.5}, {0, .7, 1.4}, 1140}, {194, {.9, -2.7, 1.7}, {0, .7, 1.35}, 1140}}, {{150, .03, 6}}, {{81, 3.8}, {194, 3.5}}, lugar_B, cena_valor, "coluna"};
  if (t == "paredao") return {185, 300, {{176, {-2.6, -1.6, 1.4}, {-.5, 2.4, 1.6}, 1080}, {225, {-1.0, -3.0, 1.6}, {-.1, 2.4, 1.6}, 1080}, {309, {.6, -3.3, 1.6}, {.1, 2.4, 1.6}, 1080}}, {}, {{176, 4.4}, {309, 5.5}}, lugar_C, cena_paredao, "cortina"};
  if (t == "pilha") return {415, 495, {{406, {-1.6, -3.2, 1.0}, {0, .7, 1.25}, 1120}, {450, {-.3, -3.2, 1.4}, {.05, .7, 1.3}, 1120}, {504, {.8, -3.1, 1.6}, {.05, .7, 1.3}, 1130}}, {}, {{406, 4.0}, {504, 3.8}}, lugar_J, cena_pilha, "coluna"};
  if (t == "paga") return {495, 580, {{486, {-1.3, -2.6, 1.6}, {0, .6, 1.2}, 1120}, {530, {-.2, -2.3, 1.3}, {0, .6, 1.25}, 1160}, {579, {.3, -1.9, 1.3}, {0, .6, 1.27}, 1190}}, {}, {{486, 3.4}, {579, 2.5}}, lugar_K, cena_paga, "poste"};
  erro("tipo de cena desconhecido: " + t);
}
inline vector<Clipe> cenas() {
  Tons t{.csombra = "#3A3468", .esc = "#5E5A94", .luz = "#FFEBC8", .ar = {"#D8DCF0", 20, 80, .25}, .florada = .24, .vinheta = .26};  vector<Clipe> R;
  for (size_t i = 0; i < dados::CENAS.size(); i++) {
    const dados::Cena& d = dados::CENAS[i];  Receita r = receita(d.tipo);  double largo = d.q1 - d.q0, k = largo / (r.b - r.a);
    auto real = [=](double c) { return d.q0 + (c - r.a) * k; };                 // camera: espalhada pela cena inteira
    double passo = max(1., 1 / k);                                              // boneco: velocidade normal; so acelera em cena curta
    for (auto& c : r.cam) c.q = real(c.q);  for (auto& c : r.fo) c.first = real(c.first);  for (auto& c : r.treme) c.q = int(d.q0 + (c.q - r.a) / passo);
    Clipe c{.nome = "c" + std::to_string(i), .q0 = i ? d.q0 - 9 : 0, .q1 = i + 1 < dados::CENAS.size() ? d.q1 + 9 : dados::NQ - 1, .cam = r.cam, .sol = SOL, .tons = t, .treme = r.treme, .fo = r.fo, .mundo = r.mundo,
       .cena = r.cena(d, {r.a, passo, d.q0})};
    R.push_back(c);
  }
  return R;
}
inline vector<Emenda> trocas() { vector<Emenda> R;  for (size_t i = 1; i < dados::CENAS.size(); i++) R.push_back({"c" + std::to_string(i - 1), "c" + std::to_string(i), double(dados::CENAS[i].q0), 1, 0, receita(dados::CENAS[i].tipo).entra});  return R; }
