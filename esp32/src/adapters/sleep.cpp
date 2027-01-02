#include "sleep.h"

#include <Arduino.h>
#include <driver/gpio.h>
#include <esp_sleep.h>

void fallAsleep() {
  constexpr uint64_t AN_INSTANT_US = 1000;
  Serial.flush();
  esp_deep_sleep(AN_INSTANT_US);
}

bool wasPutToSleep() { return esp_reset_reason() == ESP_RST_DEEPSLEEP; }

void nap(uint32_t durationMs) {
  constexpr auto BOOT_GPIO = static_cast<gpio_num_t>(BOOT_PIN);

  // Les broches 16 et 17, qui parlent à la voiture, partagent l'alimentation de la mémoire.
  // Coupée, elle tirerait l'entrée du L9637D vers le bas, et le fil K avec toute la nuit.
  esp_sleep_pd_config(ESP_PD_DOMAIN_VDDSDIO, ESP_PD_OPTION_ON);

  esp_sleep_enable_timer_wakeup(uint64_t{durationMs} * 1000);
  gpio_wakeup_enable(BOOT_GPIO, GPIO_INTR_LOW_LEVEL);
  esp_sleep_enable_gpio_wakeup();

  Serial.flush();
  esp_light_sleep_start();

  gpio_wakeup_disable(BOOT_GPIO);
}
