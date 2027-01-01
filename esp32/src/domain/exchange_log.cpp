#include "exchange_log.h"

#include <cstdio>

namespace {

constexpr size_t MAX_SECTION_LENGTH = 500;
constexpr char NEW_LINE[] = "\n";

std::string hex(char direction, uint8_t byte) {
  char text[5];
  std::snprintf(text, sizeof(text), " %c%02X", direction, byte);
  return text;
}

}  // namespace

void ExchangeLog::startWakeUp(uint32_t pulseMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  wakeUp = "reveil " + std::to_string(pulseMs) + " ms";
  latest.clear();
}

void ExchangeLog::startLine() {
  const std::lock_guard<std::mutex> lock(mutex);
  const std::string& current = latest.empty() ? wakeUp : latest;
  if (!current.empty() && current.back() != '\n') {
    add(NEW_LINE);
  }
}

void ExchangeLog::sent(uint8_t byte) {
  const std::lock_guard<std::mutex> lock(mutex);
  add(hex('>', byte));
}

void ExchangeLog::received(uint8_t byte) {
  const std::lock_guard<std::mutex> lock(mutex);
  add(hex('<', byte));
}

void ExchangeLog::nothingReceived() {
  const std::lock_guard<std::mutex> lock(mutex);
  add(" (rien)");
}

std::string ExchangeLog::wakeUpExchanges() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return wakeUp;
}

std::string ExchangeLog::latestExchanges() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return latest;
}

void ExchangeLog::add(const std::string& entry) {
  if (latest.empty() && wakeUp.size() + entry.size() <= MAX_SECTION_LENGTH) {
    wakeUp += entry;
    return;
  }
  latest += entry;
  if (latest.size() > MAX_SECTION_LENGTH) {
    latest.erase(0, latest.size() - MAX_SECTION_LENGTH);
  }
}
