#include <Arduino.h>

// Ici, on choisit seulement les pièces et les broches.
// Le programme actif dépend de l'environnement choisi dans VS Code
// (voiture, table ou interface, voir platformio.ini).

constexpr uint8_t POTENTIOMETER_PIN = 34;
constexpr uint8_t KLINE_RX_PIN = 16;  // étiquette RX2 sur la carte
constexpr uint8_t KLINE_TX_PIN = 17;  // étiquette TX2 sur la carte
constexpr uint32_t MONITOR_BAUD = 115200;

#if defined(CHECK_INTERFACE)

#include "adapters/uart_kline_bus.h"
#include "domain/exchange_log.h"

// Envoie quelques octets sur le fil K et vérifie qu'ils reviennent intacts.

ExchangeLog exchangeLog;
UartKLineBus bus(KLINE_RX_PIN, KLINE_TX_PIN, exchangeLog);

constexpr uint8_t TEST_BYTES[] = {0x55, 0xAA, 0x00, 0xFF, 0xC1};
constexpr uint32_t ECHO_TIMEOUT_MS = 20;

void setup() {
  Serial.begin(MONITOR_BAUD);
  bus.begin();
}

void loop() {
  int echoes = 0;
  int correctEchoes = 0;

  bus.discardReceived();
  for (const uint8_t sent : TEST_BYTES) {
    bus.send(sent);
    const int received = bus.receive(ECHO_TIMEOUT_MS);
    if (received != KLineBus::NOTHING_RECEIVED) {
      echoes++;
    }
    if (received == sent) {
      correctEchoes++;
    }
  }

  const int expected = sizeof(TEST_BYTES);
  if (correctEchoes == expected) {
    Serial.println("  => OK, l'étage parle et écoute");
  } else if (echoes == 0) {
    Serial.println("  => AUCUN ÉCHO : pile, masse commune ou transistor à l'envers");
  } else {
    Serial.println("  => ÉCHO FAUX : vérifie les valeurs des résistances");
  }
  delay(1000);
}

#else

#include <atomic>

#include "adapters/bluetooth_maintenance.h"
#include "adapters/bluetooth_server.h"
#include "adapters/bluetooth_tachometer.h"
#include "adapters/boot_button.h"
#include "adapters/led_bar.h"
#include "adapters/ota_firmware_storage.h"
#include "adapters/shift_settings_memory.h"
#include "domain/engine_monitor.h"
#include "domain/exchange_log.h"
#include "domain/firmware_update.h"
#include "domain/reply_outbox.h"
#include "domain/shift_light.h"
#include "domain/shift_settings.h"

// Deux tâches en parallèle, pour que les LED et le téléphone restent fluides
// pendant que l'ESP32 attend la voiture :
//   readEngine   interroge la voiture en continu
//   loop         anime les LED, prévient le téléphone et suit les mises à jour

ExchangeLog exchangeLog;

#if defined(RPM_FROM_CAR)
#include "adapters/uart_kline_bus.h"
#include "domain/car_engine_source.h"
#include "domain/kline_car_link.h"
UartKLineBus bus(KLINE_RX_PIN, KLINE_TX_PIN, exchangeLog);
KLineCarLink car(bus, KLineCarLink::WakeUp::Slow);
CarEngineSource engine(car);
constexpr uint32_t PAUSE_BETWEEN_READINGS_MS = 1;  // le protocole impose déjà ses pauses
#else
#include "adapters/potentiometer_engine_source.h"
PotentiometerEngineSource engine(POTENTIOMETER_PIN);
constexpr uint32_t PAUSE_BETWEEN_READINGS_MS = 100;
#endif

// Trois vertes, deux jaunes, une rouge : six broches voisines sur la carte.
constexpr LampPins LAMP_PINS = {32, 33, 25, 26, 27, 14};

constexpr char BLUETOOTH_NAME[] = "Twingo-ESP32";

// Vide quand on compile depuis VS Code : seul GitHub numérote les versions.
constexpr const char* DISPLAYED_VERSION = sizeof(PROGRAM_VERSION) > 1 ? PROGRAM_VERSION : "locale";

constexpr uint32_t ENGINE_STACK_BYTES = 8192;
constexpr UBaseType_t ENGINE_PRIORITY = 2;  // les délais de la voiture passent avant le reste

// Sans nouvelle lecture, on envoie quand même un message de temps en temps :
// le téléphone distingue ainsi « moteur muet » de « liaison coupée ».
constexpr uint32_t MAX_SILENCE_MS = 300;

// Le temps que le téléphone reçoive « c'est installé ».
constexpr uint32_t PAUSE_BEFORE_RESTART_MS = 1000;

// Choisi sur le téléphone. Le Bluetooth l'écrit et loop l'applique, d'où l'atomic.
std::atomic<ShiftSettings> shiftSettings{ShiftSettings{}};
ShiftSettingsMemory shiftSettingsMemory;

EngineMonitor monitor;
ReplyOutbox outbox;
ShiftLight shiftLight(thresholdsFor(ShiftSettings{}));
LedBar ledBar(LAMP_PINS);
BluetoothTachometer bluetoothTachometer(exchangeLog);

BootButton bootButton;
OtaFirmwareStorage firmwareStorage;
FirmwareUpdate firmwareUpdate(firmwareStorage);
BluetoothMaintenance bluetoothMaintenance(firmwareUpdate, shiftSettings, PROGRAM_NAME, DISPLAYED_VERSION,
                                          keepRunningProgram);

void readEngine(void*) {
  constexpr uint32_t PAUSE_DURING_UPDATE_MS = 100;
  while (true) {
    if (firmwareUpdate.isWriting()) {
      delay(PAUSE_DURING_UPDATE_MS);
      continue;
    }
    const EngineReading reading = engine.read(millis());
    const uint32_t nowMs = millis();
    monitor.record(reading, nowMs);
    for (const Bytes& reply : reading.replies) {
      outbox.put({nowMs, reply});
    }
    delay(PAUSE_BETWEEN_READINGS_MS);
  }
}

void followShiftSettings() {
  static ShiftSettings saved = shiftSettings;

  const ShiftSettings chosen = shiftSettings;
  if (!(chosen == saved)) {
    shiftSettingsMemory.save(chosen);
    saved = chosen;
  }
  const ShiftThresholds thresholds = thresholdsFor(chosen, monitor.isCold());
  shiftLight.use(thresholds);
#if defined(RPM_FROM_CAR)
  engine.watchRpmCloselyFrom(thresholds.front());
#endif
}

void publishTachometer(uint32_t nowMs) {
  static uint32_t publishedAtMs = 0;

  const std::optional<uint16_t> rpm = monitor.currentRpm(nowMs);
  ledBar.show(shiftLight.update(rpm, nowMs));

  const std::optional<TimedReply> reply = outbox.take();
  if (reply || nowMs - publishedAtMs >= MAX_SILENCE_MS) {
    bluetoothTachometer.publish(encodeTachometerFrame(rpm, shiftLight.litLamps(), reply));
    publishedAtMs = nowMs;
  }
}

void followUpdate(uint32_t nowMs) {
  static uint32_t publishedRevision = 0;

  if (bootButton.wasJustPressed()) {
    firmwareUpdate.pressButton(nowMs);
  }
  firmwareUpdate.watchDeadlines(nowMs);

  const UpdateStatus status = firmwareUpdate.status();
  if (status.revision == publishedRevision) {
    return;
  }
  publishedRevision = status.revision;
  bluetoothMaintenance.publish(status);
  if (status.phase == UpdatePhase::Installed) {
    delay(PAUSE_BEFORE_RESTART_MS);
    ESP.restart();
  }
}

void setup() {
  Serial.begin(MONITOR_BAUD);
  Serial.printf("Programme %s, version %s\n", PROGRAM_NAME, DISPLAYED_VERSION);
  shiftSettings = shiftSettingsMemory.load();
  bootButton.begin();
  ledBar.begin();
  ledBar.playStartupSweep();
#if defined(RPM_FROM_CAR)
  bus.begin();
#endif

  BLEServer& server = openBluetoothServer(BLUETOOTH_NAME);
  bluetoothTachometer.addTo(server);
  bluetoothMaintenance.addTo(server);
  startAdvertising(BluetoothTachometer::SERVICE_UUID);

  xTaskCreatePinnedToCore(readEngine, "moteur", ENGINE_STACK_BYTES, nullptr, ENGINE_PRIORITY, nullptr, APP_CPU_NUM);
}

void loop() {
  const uint32_t nowMs = millis();
  followShiftSettings();
  publishTachometer(nowMs);
  followUpdate(nowMs);
  delay(10);
}

#endif
