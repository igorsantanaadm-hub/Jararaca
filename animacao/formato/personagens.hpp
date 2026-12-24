// personagens.hpp : contribuinte de amarelo e autoridade generica de cartola. Ninguem real, nenhum logotipo.
#pragma once
#include "historia.hpp"
#include "dados.hpp"   // gerado por robo/animado.js a partir da pauta
/// celular generico: origem no centro, altura 2, sem marca
inline void celular(Canvas& c, const string& a = "#5CB4F0", const string& b = "#2E5AC8", const string& borda = "#2A2E3C", bool trinca = false, double esp = .05) {
  cheio(c, ret(-.52, -1, .52, 1, .15), F(borda), esp);  c.drawPath(ret(-.43, -.88, .43, .88, .07), F(gl({-.4, -.9}, {.4, .9}, {a, b})));  c.drawPath(ret(-.13, -.83, .13, -.76, .03), F("#12141C"));  c.drawPath(pol({{-.43, -.3}, {-.43, -.62}, {.18, -.88}, {.43, -.88}}), F("#FFFFFF", .16));
  if (trinca) for (const Linha& l : {Linha{{.05, -.15}, {-.15, -.42}, {-.10, -.62}, {-.34, -.86}}, Linha{{.05, -.15}, {.24, -.36}, {.40, -.40}}, Linha{{.05, -.15}, {-.20, .02}, {-.24, .30}, {-.42, .42}}, Linha{{.05, -.15}, {.18, .20}, {.10, .48}, {.26, .84}}, Linha{{-.15, -.42}, {.10, -.52}, {.24, -.36}}}) c.drawPath(pol(l, false), S(.035, "#F4F8FF"));
}
/// conta de papel generica, para assuntos que nao sao celular. Mesma area do celular
inline void papel(Canvas& c, const string& a, const string& b, bool rasgado = false, double esp = .05) {
  cheio(c, ret(-.62, -1, .62, 1, .04), F(gl({0, -1}, {0, 1}, {a, b})), esp);  for (int i = 0; i < 4; i++) c.drawPath(ret(-.46, -.82 + i * .13, i % 2 ? .20 : .44, -.77 + i * .13), F("#1A2036", .28));
  if (rasgado) c.drawPath(pol({{.62, -.30}, {.20, -.12}, {.34, .02}, {-.02, .16}}, false), S(.035, "#1A2036"));
}
/// o objeto do video: "celular" ou "conta"
inline void objeto(Canvas& c, const string& a = "#5CB4F0", const string& b = "#2E5AC8", const string& borda = "#2A2E3C", bool gasto = false, double esp = .05) {
  if (string(dados::OBJETO) == "celular") celular(c, a, b, borda, gasto, esp); else papel(c, a, b, gasto, esp);
}
inline void texto(Quadro& Q, const string& s, double y, double t, const string& cor = "#FFD23E", double larg = 960) { Q.pinta([&](Canvas& c) { letra(c, s, 540, y, t, cor, larg); }); }
/// numero com ponto de milhar e virgula decimal: 4957905 -> 4.957.905 ; 28.5 -> 28,5
inline string numero(double v, int casas) {
  string s = fmt("%.*f", casas, v), dec;  if (casas) { dec = "," + s.substr(s.size() - casas);  s = s.substr(0, s.size() - casas - 1); }
  string o;  for (size_t i = 0; i < s.size(); i++) { if (i && (s.size() - i) % 3 == 0) o += ".";  o += s[i]; } return o + dec;
}
// Dois relogios: q e o quadro do filme (camera, projecao) e t e o relogio da cena (gestos e numeros). O texto vem da pauta.
struct RelogioCena { double a, passo; int q0;  int q(double t) const { return int(std::lround(q0 + (t - a) / passo)); }  int t(int q) const { return int(std::lround(a + (q - q0) * passo)); } };
using DesenhoCena = function<void(Quadro&, int)>;
inline DesenhoCena cena_pergunta(const dados::Cena& d, RelogioCena R) {
  const Ator p("contrib", V3(-.62, .7, 0), {{R.q(0), G().r(20)}, {R.q(16), G().E(-.5, .4).D(.5, .2).inc(-5)}, {R.q(58), G().E(-.60, -.35).D(.60, -.35)}}, {{R.q(0), "duvida"}, {R.q(14), "susto"}, {R.q(58), "confuso"}}, R.q(0) - 40, R.q0 + 3000, Op().U(.64).olhar({{R.q(0), V3(.6, .7, 1.4)}, {R.q(60), nullptr}}));
  return [=, &d](Quadro& Q, int q) { const int t = R.t(q);
  pinta(Q, q, p);  double k = .75 + .25 * salta(t + 4.);  parede(Q, q, V3(.62, .8, 1.12), .92 * k, [t](Canvas& c) { c.rotate(3.5 * std::sin(t * 1.3) * (t % 40 < 22)); objeto(c); letra(c, "CONTA", 0, -.02, .22, "#FFFFFF", .8, .12); letra(c, "?", 0, .68, .66, "#FFD23E", 0, .12); }, Caixa{-.9, .9, -1.3, 1.3});
  texto(Q, d.titulo, 330, 150 * salta(t + 6.));
  }; }
/// o numero sobe e, no fim, vira exatamente o texto da tela aprovada
inline DesenhoCena cena_valor(const dados::Cena& d, RelogioCena R) {
  const Ator m("autorid", {{R.q(81), {0, .75, .42}}}, {{R.q(81), G().E(-.5, .3).D(.5, .3)}, {R.q(150), G().E(-.62, -.5).D(.62, -.5)}}, {{R.q(81), "esperto"}, {R.q(150), "feliz"}}, R.q(81) - 40, R.q0 + 3000, Op().U(.62).pes("fixo").chao(.42));
  return [=, &d](Quadro& Q, int q) { const int t = R.t(q);
  pinta(Q, q, m);  bool fim = t >= 150;  double b = fim ? 1 + .12 * std::exp(-(t - 150) * .15) : 1;
  if (fim || d.valor <= 0) texto(Q, d.titulo, 340, 150 * b);
  else texto(Q, d.prefixo + numero(d.valor * suav((t - 96) / 54.), d.casas) + d.sufixo, 340, 150, "#FFFFFF");
  if (fim) { moedas(Q, q, R.q(150), V3(-.5, .6, 1.65), V3(-1.4, .4, .1), 9);  moedas(Q, q, R.q(152), V3(.5, .6, 1.65), V3(1.4, .4, .1), 9, 2, 22, 1, .065, 3); }
  }; }
/// um objeto por unidade, numa parede
inline DesenhoCena cena_paredao(const dados::Cena& d, RelogioCena R) {
  const int T = d.total;  const vector<int> pos = [T] { vector<int> o(T), v(T); for (int i = 0; i < T; i++) o[i] = i; Sorte r(11); for (int i = T - 1; i > 0; i--) std::swap(o[i], o[int(r.entre(0, i + .999))]); for (int i = 0; i < T; i++) v[o[i]] = i; return v; }();
  const int col = max(1, int(std::ceil(std::sqrt(T * 1.45)))), lin = (T + col - 1) / col;  const double dx = 4.75 / col, dy = 3.4 / lin, ey = min(dy * .46, dx * .92), ex = min(dx * .80, ey * 1.6);
  return [=, &d](Quadro& Q, int q) { const int t = R.t(q);
  int n = limita(int(T * suav((t - 192) / 60.) + .5), 0, T);
  parede(Q, q, V3(0, 2.50, 1.78), 1, [&](Canvas& c) { for (int i = 0; i < T; i++) { if (pos[i] >= n) continue;  c.save();  c.translate((i % col - (col - 1) / 2.) * dx, (i / col - (lin - 1) / 2.) * dy);  c.scale(ex, ey);  objeto(c, "#7CA8E0", "#3E5EA8", "#1A2036", false, .08);  c.restore(); } }, Caixa{-2.5, 2.5, -1.8, 1.8});
  texto(Q, n == T ? d.titulo : std::to_string(n) + " " + d.rotulo, 330, 130, n == T ? "#FFD23E" : "#FFFFFF");
  }; }
inline DesenhoCena cena_pilha(const dados::Cena& d, RelogioCena R) {
  const Ator p("contrib", V3(-.55, .7, 0), {{R.q(406), G().E(-.5, .3)}, {R.q(444), G().E(-.4, .9).D(.4, .9).fr(6)}}, {{R.q(406), "neutro"}, {R.q(440), "cansado"}}, R.q(406) - 40, R.q0 + 3000, Op().U(.64).olhar({{R.q(406), V3(.6, .7, 2.2)}}));
  return [=, &d](Quadro& Q, int q) { const int t = R.t(q);
  pinta(Q, q, p);  int n = int(24 * suav((t - 420) / 40.));
  parede(Q, q, V3(.62, .8, 0), .5, [n](Canvas& c) { for (int i = 0; i < n; i++) { c.save(); c.translate(.05 * std::sin(i * 2.1), -.09 - i * .165); c.rotate(3 * std::sin(i * 1.7)); cheio(c, ret(-.66, -.085, .66, .085, .02), F(i % 2 ? "#3A72C8" : "#2E5EAE"), .03); c.drawPath(ret(-.2, -.03, .2, .02), F("#F2D27A")); c.restore(); } }, Caixa{-1, 1, -4.4, .2}, {1, 0, 0}, Sp().chao(0));
  texto(Q, d.titulo, 330, 140);
  }; }
inline DesenhoCena cena_paga(const dados::Cena& d, RelogioCena R) {
  const Ator p("contrib", V3(0, .6, 0), {{R.q(486), G().E(-.42, .9).D(.42, .45)}, {R.q(546), G().E(-.42, .9).D(.42, .45).cab(6)}}, {{R.q(486), "duvida"}, {R.q(526), "triste"}, {R.q(548), "bravo"}}, R.q(486) - 40, R.q0 + 3000, Op().U(.66).olhar({{R.q(486), V3(.35, -.2, .8)}, {R.q(540), nullptr}}).frente([](Canvas& c, const EmCena& e) { c.save(); c.translate(e.D.x + .06, e.D.y - .22); c.rotate(8); c.scale(.36); objeto(c, "#7A8AA8", "#46506E", "#2A2E3C", true, .10); c.restore(); }));
  return [=, &d](Quadro& Q, int q) { const int t = R.t(q);
  pinta(Q, q, p);  if (t >= 500) texto(Q, d.titulo, 340, 155 * salta(t - 500.));
  }; }
