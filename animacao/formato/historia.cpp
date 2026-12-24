// Reel animado "Quanto custa?". O som vem pronto do robo (som/mix.wav): voz, trilha e efeitos iguais aos dos outros Reels.
#include "historia.hpp"
#include "./plano.hpp"
Historia historia() {
  EL()["contrib"] = Personagem(personagem("trab2")).usa("palheta2");
  EL()["autorid"] = Personagem(personagem("magn"));
  return {.nq = dados::NQ, .clipes = cenas(), .emendas = trocas(), .som = nullptr};
}
