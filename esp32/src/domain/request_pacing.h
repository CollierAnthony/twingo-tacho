#pragma once

#include <array>
#include <cstddef>
#include <cstdint>

struct RequestPauses {
  uint32_t beforeRequestMs;
  uint32_t betweenBytesMs;
};

// À quel rythme parler à la voiture. La norme ISO 14230 impose 55 ms avant chaque
// demande et 5 ms entre nos octets : les deux tiers du temps d'une lecture.
// Beaucoup de calculateurs acceptent moins. On part de la norme, on accélère cran par
// cran, et au premier raté on recule d'un cran sans plus jamais y retourner.
class RequestPacing {
 public:
  static constexpr int SUCCESSES_BEFORE_FASTER = 30;

  RequestPauses pauses() const { return STEPS[step]; }

  void succeeded() {
    successes++;
    if (successes >= SUCCESSES_BEFORE_FASTER && step < fastestAllowed) {
      step++;
      successes = 0;
    }
  }

  void failed() {
    successes = 0;
    if (step > 0) {
      step--;
      fastestAllowed = step;
    }
  }

 private:
  static constexpr std::array<RequestPauses, 4> STEPS = {{{55, 5}, {55, 0}, {30, 0}, {15, 0}}};

  size_t step = 0;
  size_t fastestAllowed = STEPS.size() - 1;
  int successes = 0;
};
