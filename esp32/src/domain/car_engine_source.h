#pragma once

#include <atomic>

#include "car_link.h"
#include "engine_source.h"
#include "measure_schedule.h"

// Interroge la voiture, une question par lecture.
class CarEngineSource : public EngineSource {
 public:
  explicit CarEngineSource(CarLink& link) : link(link) {}

  EngineReading read(uint32_t nowMs) override;

  // À partir de là, le régime passe devant presque tout le reste. Réglé depuis une autre tâche.
  void watchRpmCloselyFrom(uint16_t rpm) { closeWatchRpm = rpm; }

 private:
  CarLink& link;
  MeasureSchedule schedule;
  std::atomic<uint16_t> closeWatchRpm{UINT16_MAX};
  uint16_t lastRpm = 0;
};
