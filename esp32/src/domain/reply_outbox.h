#pragma once

#include <cstdint>
#include <deque>
#include <mutex>
#include <optional>

#include "kwp_frame.h"

struct TimedReply {
  uint32_t atMs;
  Bytes bytes;
};

// Les réponses de la voiture en attente d'envoi au téléphone. Une tâche les dépose,
// une autre les envoie, d'où le verrou. Si l'envoi prend du retard, les plus vieilles sautent.
class ReplyOutbox {
 public:
  static constexpr size_t CAPACITY = 16;

  void put(TimedReply reply) {
    const std::lock_guard<std::mutex> lock(mutex);
    if (replies.size() == CAPACITY) {
      replies.pop_front();
    }
    replies.push_back(std::move(reply));
  }

  std::optional<TimedReply> take() {
    const std::lock_guard<std::mutex> lock(mutex);
    if (replies.empty()) {
      return std::nullopt;
    }
    TimedReply oldest = std::move(replies.front());
    replies.pop_front();
    return oldest;
  }

 private:
  std::mutex mutex;
  std::deque<TimedReply> replies;
};
