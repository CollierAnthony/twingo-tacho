#include <Arduino.h>

// Ici, on choisit seulement les pièces et les broches.
// Le programme actif dépend de l'environnement choisi dans VS Code
// (voiture, table ou interface, voir platformio.ini).

constexpr uint8_t POTENTIOMETER_PIN = 34;
constexpr uint8_t KLINE_RX_PIN = 16;  // étiquette RX2 sur la carte
constexpr uint8_t KLINE_TX_PIN = 17;  // étiquette TX2 sur la carte
constexpr uint8_t BOX_STRAP_PIN = 13;
constexpr uint32_t MONITOR_BAUD = 115200;

// Dans le boîtier, D13 est relié à GND. Sur la breadboard, rien n'y est branché.
// Un seul programme convient donc aux deux montages, sans réglage à oublier.
bool isInBox() {
  pinMode(BOX_STRAP_PIN, INPUT_PULLUP);
  delay(1);
  return digitalRead(BOX_STRAP_PIN) == LOW;
}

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
  bus.begin(isInBox() ? KLineStage::L9637D : KLineStage::TwoTransistors);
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
    Serial.println("  => AUCUN ÉCHO : pile, masse commune, transistor à l'envers ou puce mal branchée");
  } else {
    Serial.println("  => ÉCHO FAUX : vérifie les valeurs des résistances");
  }
  delay(1000);
}

#else

#include <atomic>

#include "adapters/battery_voltmeter.h"
#include "adapters/bluetooth_maintenance.h"
#include "adapters/bluetooth_server.h"
#include "adapters/bluetooth_tachometer.h"
#include "adapters/boot_button.h"
#include "adapters/led_bar.h"
#include "adapters/ota_firmware_storage.h"
#include "adapters/shift_settings_memory.h"
#include "adapters/sleep.h"
#include "domain/exchange_log.h"
#include "domain/firmware_update.h"
#include "domain/rpm_monitor.h"
#include "domain/shift_light.h"
#include "domain/shift_settings.h"
#include "domain/standby.h"

// Deux tâches en parallèle, pour que les LED et le téléphone restent fluides
// pendant que l'ESP32 attend la voiture :
//   readEngine   demande le régime en continu
//   loop         anime les LED, prévient le téléphone et suit les mises à jour

ExchangeLog exchangeLog;

#if defined(RPM_FROM_CAR)
#include "adapters/uart_kline_bus.h"
#include "domain/kline_rpm_source.h"
UartKLineBus bus(KLINE_RX_PIN, KLINE_TX_PIN, exchangeLog);
KLineRpmSource engine(bus, KLineRpmSource::WakeUp::Slow);
constexpr uint32_t PAUSE_BETWEEN_READINGS_MS = 1;  // le protocole impose déjà ses pauses
#else
#include "adapters/potentiometer_rpm_source.h"
PotentiometerRpmSource engine(POTENTIOMETER_PIN);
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

// Dans le boîtier seulement : lui reste branché quand la voiture est garée.
constexpr uint8_t BATTERY_PIN = 34;
constexpr uint32_t NAP_MS = 2000;
bool mustSaveBattery = false;
StandbyRule standbyRule;

RpmMonitor monitor;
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
    const RpmReading reading = engine.read();
    monitor.record(reading, millis());
    delay(PAUSE_BETWEEN_READINGS_MS);
  }
}

void followShiftSettings() {
  static ShiftSettings applied;

  const ShiftSettings chosen = shiftSettings;
  if (chosen == applied) {
    return;
  }
  applied = chosen;
  shiftLight.use(thresholdsFor(chosen));
  shiftSettingsMemory.save(chosen);
}

void publishTachometer(uint32_t nowMs) {
  static uint32_t publishedReadings = 0;
  static uint32_t publishedAtMs = 0;

  const std::optional<uint16_t> rpm = monitor.currentRpm(nowMs);
  ledBar.show(shiftLight.update(rpm, nowMs));

  const uint32_t readings = monitor.readingCount();
  if (readings != publishedReadings || nowMs - publishedAtMs >= MAX_SILENCE_MS) {
    bluetoothTachometer.publish(encodeTachometerFrame(rpm, shiftLight.litLamps()));
    publishedReadings = readings;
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

void sleepWhenParked(uint32_t nowMs) {
  const bool isUseful = monitor.currentRpm(nowMs).has_value() || isPhoneConnected();
  if (mustSaveBattery && standbyRule.mustSleep(isUseful, nowMs)) {
    Serial.println("Voiture garée : je dors");
    fallAsleep();
  }
}

void napUntilNeeded() {
  const BatteryVoltmeter battery(BATTERY_PIN);
  EngineStartDetector engineStart;
  while (!bootButton.isPressed() && !engineStart.hasStarted(battery.readMillivolts())) {
    nap(NAP_MS);
  }
}

void setup() {
  Serial.begin(MONITOR_BAUD);
  const bool isBox = isInBox();
  bootButton.begin();
  mustSaveBattery = isBox;
  if (mustSaveBattery && wasPutToSleep()) {
    napUntilNeeded();
  }

  Serial.printf("Programme %s, version %s, sur %s\n", PROGRAM_NAME, DISPLAYED_VERSION,
                isBox ? "le boîtier" : "la breadboard");
  shiftSettings = shiftSettingsMemory.load();
  ledBar.begin();
  ledBar.playStartupSweep();
#if defined(RPM_FROM_CAR)
  bus.begin(isBox ? KLineStage::L9637D : KLineStage::TwoTransistors);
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
  sleepWhenParked(nowMs);
  delay(10);
}

#endif
