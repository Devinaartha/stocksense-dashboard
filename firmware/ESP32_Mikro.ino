#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "HX711.h"

// ================= KONFIGURASI WI-FI & FIREBASE =================
const char* WIFI_SSID     = "NAMA_WIFI_KAMU";
const char* WIFI_PASSWORD = "PASSWORD_WIFI_KAMU";

// Tanpa "https://" dan tanpa slash di akhir
const char* DB_HOST = "stocksense-kitchen-default-rtdb.asia-southeast1.firebasedatabase.app";

// ================= PIN SENSOR =================
#define HX711_DT_PIN    22
#define HX711_SCK_PIN   23
#define ULTRASONIC_TRIG 18
#define ULTRASONIC_ECHO 19

HX711 scale;

// ================= PARAMETER KALIBRASI & KAPASITAS =================
// Sesuaikan CALIBRATION_FACTOR setelah uji beban diketahui beratnya besok
float CALIBRATION_FACTOR = 420.0f;

// Kapasitas penuh bahan (gram / ml)
const float CAPACITY_WAGYU_G   = 2500.0f;
const float CAPACITY_OLIVE_ML  = 1000.0f;

// Geometri wadah Minyak Zaitun untuk HC-SR04 (dalam cm)
// DIST_EMPTY_CM: jarak sensor ke dasar wadah saat kosong (0 ml)
// DIST_FULL_CM : jarak sensor ke permukaan minyak saat penuh (1000 ml)
const float DIST_EMPTY_CM = 20.0f;
const float DIST_FULL_CM  = 4.0f;

// Interval pengiriman (ms)
const unsigned long SENSOR_INTERVAL_MS    = 5000;   // /current & /heartbeat tiap 5 detik
const unsigned long HISTORY_INTERVAL_MS   = 60000;  // cek snapshot /history tiap 60 detik
const float         MIN_DELTA_HISTORY_G   = 15.0f;  // catat ke /history jika turun/berubah >= 15 unit

unsigned long lastSensorMs  = 0;
unsigned long lastHistoryMs = 0;

float prevWagyuVal = -1.0f;
float prevOliveVal = -1.0f;

// ================= FUNGSI BANTU =================
float clampFloat(float val, float minVal, float maxVal) {
  if (val < minVal) return minVal;
  if (val > maxVal) return maxVal;
  return val;
}

float readUltrasonicCm() {
  digitalWrite(ULTRASONIC_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(ULTRASONIC_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(ULTRASONIC_TRIG, LOW);

  long duration = pulseIn(ULTRASONIC_ECHO, HIGH, 30000); // timeout 30ms
  if (duration == 0) return -1.0f;

  float distanceCm = (duration * 0.0343f) / 2.0f;
  return distanceCm;
}

bool sendFirebaseRequest(const String& method, const String& path, const String& payload) {
  if (WiFi.status() != WL_CONNECTED) return false;

  WiFiClientSecure client;
  client.setInsecure(); // praktis untuk prototipe; ganti dengan CA cert untuk produksi

  HTTPClient https;
  String url = String("https://") + DB_HOST + path + ".json";

  if (!https.begin(client, url)) {
    Serial.println("[HTTP] Gagal memulai koneksi ke: " + url);
    return false;
  }

  https.addHeader("Content-Type", "application/json");

  int httpCode = -1;
  if (method == "PUT") {
    httpCode = https.PUT(payload);
  } else if (method == "POST") {
    httpCode = https.POST(payload);
  } else if (method == "PATCH") {
    httpCode = https.PATCH(payload);
  }

  if (httpCode > 0) {
    Serial.printf("[Firebase %s %s] HTTP %d\n", method.c_str(), path.c_str(), httpCode);
  } else {
    Serial.printf("[Firebase %s %s] Error: %s\n", method.c_str(), path.c_str(), https.errorToString(httpCode).c_str());
  }

  https.end();
  return (httpCode >= 200 && httpCode < 300);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Menghubungkan ke Wi-Fi");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 15000) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("Wi-Fi terhubung. IP: " + WiFi.localIP().toString());
    // Sinkronkan waktu NTP agar timestamp epoch akurat untuk dashboard
    configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov");
  } else {
    Serial.println("Belum terhubung ke Wi-Fi, akan dicoba lagi.");
  }
}

long long getTimestampMs() {
  time_t now;
  time(&now);
  if (now > 1700000000) {
    return (long long)now * 1000LL;
  }
  // Fallback jika NTP belum tersinkron
  return (long long)millis();
}

void pushHeartbeat() {
  StaticJsonDocument<128> doc;
  doc["timestamp"] = getTimestampMs();
  doc["device"] = "esp32-kitchen-01";
  doc["status"] = "online";

  String body;
  serializeJson(doc, body);
  sendFirebaseRequest("PUT", "/heartbeat", body);
}

void updateCurrentAndHistory(bool checkHistoryNow) {
  // 1. Baca Load Cell (HX711) -> Daging Wagyu A5
  float wagyuGrams = 0.0f;
  if (scale.is_ready()) {
    float rawUnits = scale.get_units(5);
    wagyuGrams = clampFloat(rawUnits, 0.0f, CAPACITY_WAGYU_G * 1.2f);
  }
  int wagyuPct = (int)round(clampFloat((wagyuGrams / CAPACITY_WAGYU_G) * 100.0f, 0.0f, 100.0f));

  // 2. Baca HC-SR04 -> Minyak Zaitun
  float distCm = readUltrasonicCm();
  float oliveMl = 0.0f;
  if (distCm > 0.0f) {
    float span = max(0.5f, DIST_EMPTY_CM - DIST_FULL_CM);
    float ratio = clampFloat((DIST_EMPTY_CM - distCm) / span, 0.0f, 1.0f);
    oliveMl = ratio * CAPACITY_OLIVE_ML;
  }
  int olivePct = (int)round(clampFloat((oliveMl / CAPACITY_OLIVE_ML) * 100.0f, 0.0f, 100.0f));

  long long ts = getTimestampMs();

  // Payload /current/wagyu_a5
  {
    StaticJsonDocument<256> doc;
    doc["name"] = "Daging Wagyu A5";
    doc["sensorType"] = "loadcell";
    doc["currentValue"] = round(wagyuGrams * 10.0f) / 10.0f;
    doc["capacity"] = CAPACITY_WAGYU_G;
    doc["percentage"] = wagyuPct;
    doc["unit"] = "g";
    doc["rawReading"] = String(wagyuGrams, 1) + " g";
    doc["updatedAt"] = ts;

    String body;
    serializeJson(doc, body);
    sendFirebaseRequest("PUT", "/current/wagyu_a5", body);
  }

  // Payload /current/olive_oil
  {
    StaticJsonDocument<256> doc;
    doc["name"] = "Minyak Zaitun";
    doc["sensorType"] = "ultrasonic";
    doc["currentValue"] = round(oliveMl * 10.0f) / 10.0f;
    doc["capacity"] = CAPACITY_OLIVE_ML;
    doc["percentage"] = olivePct;
    doc["unit"] = "ml";
    doc["rawReading"] = (distCm > 0.0f) ? (String(distCm, 1) + " cm") : String("timeout");
    doc["updatedAt"] = ts;

    String body;
    serializeJson(doc, body);
    sendFirebaseRequest("PUT", "/current/olive_oil", body);
  }

  // Catat ke /history secara berkala atau saat ada perubahan cukup signifikan
  if (checkHistoryNow) {
    if (prevWagyuVal < 0.0f || fabs(prevWagyuVal - wagyuGrams) >= MIN_DELTA_HISTORY_G) {
      float usedDelta = (prevWagyuVal > wagyuGrams) ? (prevWagyuVal - wagyuGrams) : 0.0f;
      StaticJsonDocument<256> hDoc;
      hDoc["itemId"] = "wagyu_a5";
      hDoc["itemName"] = "Daging Wagyu A5";
      hDoc["value"] = round(wagyuGrams * 10.0f) / 10.0f;
      hDoc["unit"] = "g";
      hDoc["usedDelta"] = round(usedDelta * 10.0f) / 10.0f;
      hDoc["timestamp"] = ts;

      String hBody;
      serializeJson(hDoc, hBody);
      sendFirebaseRequest("POST", "/history", hBody);
      prevWagyuVal = wagyuGrams;
    }

    if (prevOliveVal < 0.0f || fabs(prevOliveVal - oliveMl) >= MIN_DELTA_HISTORY_G) {
      float usedDelta = (prevOliveVal > oliveMl) ? (prevOliveVal - oliveMl) : 0.0f;
      StaticJsonDocument<256> hDoc;
      hDoc["itemId"] = "olive_oil";
      hDoc["itemName"] = "Minyak Zaitun";
      hDoc["value"] = round(oliveMl * 10.0f) / 10.0f;
      hDoc["unit"] = "ml";
      hDoc["usedDelta"] = round(usedDelta * 10.0f) / 10.0f;
      hDoc["timestamp"] = ts;

      String hBody;
      serializeJson(hDoc, hBody);
      sendFirebaseRequest("POST", "/history", hBody);
      prevOliveVal = oliveMl;
    }
  }
}

void setup() {
  Serial.begin(115200);
  delay(300);

  pinMode(ULTRASONIC_TRIG, OUTPUT);
  pinMode(ULTRASONIC_ECHO, INPUT);

  scale.begin(HX711_DT_PIN, HX711_SCK_PIN);
  scale.set_scale(CALIBRATION_FACTOR);
  scale.tare(); // pastikan load cell kosong saat boot/tare
  Serial.println("HX711 siap (tare selesai).");

  connectWiFi();
  pushHeartbeat();
  updateCurrentAndHistory(true);
}

void loop() {
  connectWiFi();

  unsigned long nowMs = millis();
  if (nowMs - lastSensorMs >= SENSOR_INTERVAL_MS) {
    lastSensorMs = nowMs;
    bool dueHistory = (nowMs - lastHistoryMs >= HISTORY_INTERVAL_MS);
    if (dueHistory) {
      lastHistoryMs = nowMs;
    }
    pushHeartbeat();
    updateCurrentAndHistory(dueHistory);
  }
}