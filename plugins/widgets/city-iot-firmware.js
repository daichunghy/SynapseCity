// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
// DX workspace code widget: authenticated TLS MQTT firmware generator.
// Credentials stay in this isolated worker and are never sent to DX or stored.
const MCUS = [
  ['esp32', 'ESP32 DevKit V1'],
  ['esp32-s3', 'ESP32-S3'],
  ['esp32-c3', 'ESP32-C3'],
  ['esp8266', 'ESP8266 NodeMCU'],
];
const SENSOR_KINDS = [
  ['water_level_jsn', 'Mực nước JSN-SR04T'],
  ['water_level_float', 'Phao mực nước'],
  ['dht22', 'DHT22 nhiệt độ/độ ẩm'],
  ['ds18b20', 'DS18B20 chống nước'],
  ['turbidity', 'Độ đục TSW-20M'],
  ['ph4502c', 'pH PH-4502C'],
  ['rain', 'Cảm biến mưa'],
  ['pressure', 'Áp suất 4–20mA'],
  ['flow_yfs201', 'Lưu lượng YF-S201'],
  ['vibration', 'Rung SW-420'],
  ['mq135', 'Chất lượng không khí MQ-135'],
  ['soil', 'Độ ẩm đất capacitive'],
];
const state = {
  sensors: [], sensorId: '', sensorCode: '', sensorKind: 'water_level_jsn', mcu: 'esp32',
  wifiSsid: '', wifiPass: '', showWifiPass: false,
  connection: 'plain', mqttHost: 'synapsecity.sbs', mqttPort: '1883', mqttPass: '', mqttCa: '',
  interval: '60', code: '', filename: '', error: '', notice: '',
};
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const cpp = (value) => String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
const normalizeKind = (value) => {
  const kind = String(value || '').trim().toLowerCase();
  if (SENSOR_KINDS.some(([id]) => id === kind)) return kind;
  const aliases = { water_level: 'water_level_jsn', temperature: 'dht22', humidity: 'dht22', rainfall: 'rain', flow: 'flow_yfs201', air_quality: 'mq135', soil_moisture: 'soil', ph: 'ph4502c' };
  return aliases[kind] || 'water_level_jsn';
};
const selected = (value, current) => value === current ? ' selected' : '';

function sensorBlock(kind, mcu) {
  const analog = mcu === 'esp8266' ? 'A0' : '34';
  const analogMax = mcu === 'esp8266' ? 1023 : 4095;
  const analogSetup = mcu === 'esp8266' ? '' : 'analogReadResolution(12);';
  if (kind === 'water_level_jsn') {
    const trig = mcu === 'esp32-s3' || mcu === 'esp32-c3' ? 4 : mcu === 'esp8266' ? 12 : 18;
    const echo = mcu === 'esp32-s3' || mcu === 'esp32-c3' ? 5 : mcu === 'esp8266' ? 13 : 19;
    return `#define TRIG_PIN ${trig}\n#define ECHO_PIN ${echo}\n#define CULVERT_DEPTH_CM 220.0f\n// ECHO 5V phải qua cầu phân áp 1k/2k trước GPIO 3.3V.\nvoid sensorSetup() { pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT); }\nfloat readSensor() {\n  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2); digitalWrite(TRIG_PIN, HIGH);\n  delayMicroseconds(10); digitalWrite(TRIG_PIN, LOW);\n  unsigned long us = pulseIn(ECHO_PIN, HIGH, 30000UL);\n  if (!us) return NAN;\n  float level = CULVERT_DEPTH_CM - us / 58.0f;\n  return constrain(level, 0.0f, CULVERT_DEPTH_CM);\n}`;
  }
  if (kind === 'water_level_float' || kind === 'vibration') return `#define DIGITAL_PIN 13\nvoid sensorSetup() { pinMode(DIGITAL_PIN, INPUT_PULLUP); }\nfloat readSensor() { return digitalRead(DIGITAL_PIN) == LOW ? 1.0f : 0.0f; }`;
  if (kind === 'dht22') return `#include <DHT.h>\n#define DHTPIN 15\n#define DHTTYPE DHT22\nDHT dht(DHTPIN, DHTTYPE);\nvoid sensorSetup() { dht.begin(); }\nfloat readSensor() { float t = dht.readTemperature(); return isnan(t) ? NAN : t; }`;
  if (kind === 'ds18b20') return `#include <OneWire.h>\n#include <DallasTemperature.h>\n#define ONE_WIRE_BUS 4\nOneWire oneWire(ONE_WIRE_BUS);\nDallasTemperature sensors(&oneWire);\nvoid sensorSetup() { sensors.begin(); }\nfloat readSensor() { sensors.requestTemperatures(); return sensors.getTempCByIndex(0); }`;
  if (kind === 'rain') return `#define RAIN_PIN 14\nvoid sensorSetup() { pinMode(RAIN_PIN, INPUT_PULLUP); }\nfloat readSensor() { return digitalRead(RAIN_PIN) == LOW ? 0.2794f : 0.0f; }`;
  if (kind === 'flow_yfs201') return `#define FLOW_PIN 27\nvolatile unsigned long pulses = 0;\nvoid sensorSetup() { pinMode(FLOW_PIN, INPUT_PULLUP); attachInterrupt(digitalPinToInterrupt(FLOW_PIN), [](){ pulses++; }, FALLING); }\nfloat readSensor() { pulses = 0; delay(1000); return pulses / 7.5f; }`;
  if (kind === 'turbidity') return `#define ANALOG_PIN ${analog}\nvoid sensorSetup() { ${analogSetup} }\nfloat readSensor() { int raw = analogRead(ANALOG_PIN); return (${analogMax}.0f - raw) * 1000.0f / ${analogMax}.0f; }`;
  if (kind === 'ph4502c') return `#define ANALOG_PIN ${analog}\nvoid sensorSetup() { ${analogSetup} }\nfloat readSensor() { float voltage = analogRead(ANALOG_PIN) * 3.3f / ${analogMax}.0f; return 7.0f + (2.5f - voltage) * 3.5f; }`;
  if (kind === 'pressure') return `#define ANALOG_PIN ${analog}\nvoid sensorSetup() { ${analogSetup} }\nfloat readSensor() { return analogRead(ANALOG_PIN) * 1000.0f / ${analogMax}.0f; }`;
  if (kind === 'mq135') return `#define ANALOG_PIN ${analog}\nvoid sensorSetup() { ${analogSetup} }\nfloat readSensor() { return 10.0f + analogRead(ANALOG_PIN) * 990.0f / ${analogMax}.0f; }`;
  return `#define ANALOG_PIN ${analog}\nvoid sensorSetup() { ${analogSetup} }\nfloat readSensor() { return 100.0f - analogRead(ANALOG_PIN) * 100.0f / ${analogMax}.0f; }`;
}

function validate() {
  if (!/^[A-Za-z0-9_.:@-]{1,128}$/.test(state.sensorId)) return 'Nhập Sensor ID hợp lệ (không chứa khoảng trắng, + hoặc #).';
  if (!state.wifiSsid.trim() || state.wifiSsid.length > 64) return 'WiFi SSID là bắt buộc và tối đa 64 ký tự.';
  if (state.wifiPass.length > 64) return 'Mật khẩu WiFi tối đa 64 ký tự.';
  if (!['plain', 'tls'].includes(state.connection)) return 'Chọn chế độ MQTT Plain hoặc TLS.';
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(state.mqttHost)) return 'MQTT host chỉ được là hostname/IP, không có scheme, path hoặc port.';
  const port = Number(state.mqttPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return 'MQTT port phải là số từ 1 đến 65535.';
  if (state.connection === 'tls') {
    if (!state.mqttPass || state.mqttPass.length > 256) return 'Nhập mật khẩu MQTT của thiết bị (1–256 ký tự).';
    const ca = state.mqttCa.trim();
    if (!ca.includes('-----BEGIN CERTIFICATE-----') || !ca.includes('-----END CERTIFICATE-----')) return 'Dán đúng chứng chỉ CA PEM của MQTT broker.';
    if (ca.length > 12000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(ca)) return 'Chứng chỉ CA không hợp lệ hoặc quá dài.';
  }
  const interval = Number(state.interval);
  if (!Number.isInteger(interval) || interval < 5 || interval > 3600) return 'Chu kỳ gửi phải là số nguyên từ 5 đến 3600 giây.';
  if (!MCUS.some(([id]) => id === state.mcu)) return 'MCU không được hỗ trợ.';
  if (!SENSOR_KINDS.some(([id]) => id === state.sensorKind)) return 'Loại cảm biến không được hỗ trợ.';
  return '';
}

function generate() {
  state.error = validate();
  state.notice = '';
  if (state.error) { state.code = ''; state.filename = ''; render(); return; }
  const sensorCode = state.sensorCode || state.sensorId;
  const topic = `city/sensors/${state.sensorId}/data`;
  const interval = Number(state.interval);
  const tls = state.connection === 'tls';
  const filename = `${sensorCode}_${state.mcu}_${state.sensorKind}.ino`.replace(/[^A-Za-z0-9_.-]/g, '_');
  const secureInclude = tls ? '#include <WiFiClientSecure.h>\n' : '';
  const authDefines = tls
    ? `const char* MQTT_USER = "${cpp(state.sensorId)}";\nconst char* MQTT_PASS = "${cpp(state.mqttPass)}";\nconst char* MQTT_CA = "${cpp(state.mqttCa.trim())}";\n`
    : '';
  const clientDeclaration = tls ? 'WiFiClientSecure mqttClient;' : 'WiFiClient mqttClient;';
  const connectCall = tls ? 'mqtt.connect(MQTT_USER, MQTT_PASS)' : 'mqtt.connect()';
  const caSetup = tls ? '  mqttClient.setCACert(MQTT_CA);\n' : '';
  const code = `// Auto-generated by SynapseCity IoT workspace plugin
// SPDX-License-Identifier: Apache-2.0
// Sensor: ${sensorCode.replace(/[\r\n]/g, ' ')}
// MCU: ${state.mcu} | Sensor: ${state.sensorKind}
// Connection: ${tls ? 'MQTT TLS' : 'MQTT plaintext (legacy broker)'}
// Install PubSubClient and the sensor libraries noted below in Arduino IDE.
#include <WiFi.h>
${secureInclude}#include <PubSubClient.h>
#include <time.h>

const char* WIFI_SSID = "${cpp(state.wifiSsid)}";
const char* WIFI_PASS = "${cpp(state.wifiPass)}";
const char* MQTT_HOST = "${cpp(state.mqttHost)}";
const uint16_t MQTT_PORT = ${Number(state.mqttPort)};
${authDefines}const char* MQTT_TOPIC = "${cpp(topic)}";
const unsigned long INTERVAL_MS = ${interval}000UL;

${clientDeclaration}
PubSubClient mqtt(mqttClient);

${sensorBlock(state.sensorKind, state.mcu)}

void ensureMqtt() {
  while (!mqtt.connected()) {
    if (${connectCall}) return;
    delay(2000);
  }
}

void setup() {
  Serial.begin(115200);
  sensorSetup();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
${caSetup}  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(2048);
  Serial.println("SynapseCity IoT device ready");
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(1000);
    return;
  }
  ensureMqtt();
  mqtt.loop();
  float value = readSensor();
  if (isnan(value)) {
    Serial.println("Sensor read failed");
    delay(INTERVAL_MS);
    return;
  }
  time_t now = time(nullptr);
  if (now < 1700000000) {
    delay(1000);
    return;
  }
  char timestamp[32];
  strftime(timestamp, sizeof(timestamp), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));
  char payload[512];
  snprintf(payload, sizeof(payload), "{\\"value\\":%.3f,\\"timestamp\\":\\"%s\\",\\"metadata\\":{\\"source\\":\\"synapsecity-firmware\\"}}", value, timestamp);
  if (mqtt.publish(MQTT_TOPIC, payload, 1)) Serial.println("Reading published");
  else Serial.println("Publish failed; QoS 1 will retry after reconnect");
  delay(INTERVAL_MS);
}
`;
  state.code = code;
  state.filename = filename;
  state.notice = `Đã tạo ${filename}. Sao chép mã bên dưới vào Arduino IDE.`;
  render();
}

function render() {
  const passType = state.showWifiPass ? 'text' : 'password';
  const tls = state.connection === 'tls';
  const connectionNote = tls
    ? 'MQTT username luôn là <strong>Sensor ID</strong>. Mật khẩu WiFi, mật khẩu MQTT và CA chỉ nằm trong phiên làm việc này; plugin không gửi hay lưu chúng. Không commit file firmware chứa mật khẩu.'
    : 'Broker hiện tại dùng <strong>MQTT plaintext 1883</strong> nên không cần CA hay mật khẩu MQTT. Dữ liệu chưa được mã hóa; chỉ nên dùng chế độ này để test. Chuyển sang TLS 8883 trước khi triển khai thực tế.';
  const tlsFields = tls ? `
        <label>Mật khẩu MQTT của thiết bị<input id="fw-mqtt-pass" data-event="field" type="password" value="${escapeHtml(state.mqttPass)}" maxlength="256" autocomplete="new-password" required></label>
        <label class="iot-fw-full">MQTT CA certificate (PEM)<textarea id="fw-mqtt-ca" data-event="field" maxlength="12000" autocomplete="off" placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----">${escapeHtml(state.mqttCa)}</textarea></label>` : '';
  const sensorOptions = state.sensors.map((row) => `<option value="${escapeHtml(row.id)}"${selected(String(row.id), state.sensorId)}>${escapeHtml(row.sensor_code || row.id)} · ${escapeHtml(row.sensor_type || 'IoT')}</option>`).join('');
  const code = state.code ? `<div class="iot-fw-output"><div class="iot-fw-output-head"><strong>${escapeHtml(state.filename)}</strong><span>Arduino · MQTT TLS</span></div><pre id="fw-code">${escapeHtml(state.code)}</pre></div>` : '<div class="iot-fw-output"><div class="iot-fw-empty">Mã firmware sẽ xuất hiện ở đây sau khi Generate.</div></div>';
  studio.render(`<section class="iot-fw">
    <header class="iot-fw-head"><div><h2>Generate mã firmware IoT</h2><p>Nhập WiFi và thông tin thiết bị, sau đó sao chép mã Arduino vào IDE để nạp.</p></div><span class="iot-fw-badge">MQTT TLS · QoS 1</span></header>
    <div class="iot-fw-grid">
      <label>Sensor ID<input id="fw-sensor-id" data-event="field" value="${escapeHtml(state.sensorId)}" maxlength="128" placeholder="cong-nc-001-wl" required></label>
      <label>Chọn cảm biến đã đăng ký<select id="fw-sensor-select" data-event="sensor"><option value="">Nhập Sensor ID thủ công</option>${sensorOptions}</select></label>
      <label>MCU<select id="fw-mcu" data-event="field">${MCUS.map(([id, label]) => `<option value="${id}"${selected(id, state.mcu)}>${label}</option>`).join('')}</select></label>
      <label>Loại cảm biến<select id="fw-sensor-kind" data-event="field">${SENSOR_KINDS.map(([id, label]) => `<option value="${id}"${selected(id, state.sensorKind)}>${label}</option>`).join('')}</select></label>
      <label>WiFi SSID<input id="fw-wifi-ssid" data-event="field" value="${escapeHtml(state.wifiSsid)}" maxlength="64" autocomplete="off" placeholder="TenWiFi" required></label>
      <label>Mật khẩu WiFi<div class="iot-fw-pass"><input id="fw-wifi-pass" data-event="field" type="${passType}" value="${escapeHtml(state.wifiPass)}" maxlength="64" autocomplete="new-password" placeholder="Để trống nếu WiFi mở"><label class="iot-fw-check"><input id="fw-show-wifi-pass" data-event="toggle-wifi" type="checkbox"${state.showWifiPass ? ' checked' : ''}>Hiện</label></div></label>
    </div>
    <details class="iot-fw-advanced">
      <summary>Advanced / MQTT</summary>
      <div class="iot-fw-grid">
        <label>Chế độ kết nối<select id="fw-mqtt-mode" data-event="connection"><option value="plain"${selected('plain', state.connection)}>Plain 1883 · broker hiện tại</option><option value="tls"${selected('tls', state.connection)}>TLS 8883 · khuyến nghị</option></select></label>
        <label>MQTT host<input id="fw-mqtt-host" data-event="field" value="${escapeHtml(state.mqttHost)}" maxlength="128" autocomplete="off" required></label>
        <label>MQTT port<input id="fw-mqtt-port" data-event="field" type="number" min="1" max="65535" value="${escapeHtml(state.mqttPort)}" required></label>
        <label>Chu kỳ gửi (giây)<input id="fw-interval" data-event="field" type="number" min="5" max="3600" value="${escapeHtml(state.interval)}" required></label>
        ${tlsFields}
      </div>
    </details>
    <div class="iot-fw-note">${connectionNote}</div>
    <div class="iot-fw-actions"><button class="primary" data-event="generate">Generate code</button><button data-event="clear">Xóa mật khẩu & mã</button></div>
    <div class="iot-fw-status ${state.error ? 'error' : state.notice ? 'ok' : ''}" aria-live="polite">${escapeHtml(state.error || state.notice)}</div>
    ${code}
  </section>`);
}

const fields = {
  'fw-sensor-id': 'sensorId', 'fw-sensor-kind': 'sensorKind', 'fw-mcu': 'mcu',
  'fw-wifi-ssid': 'wifiSsid', 'fw-wifi-pass': 'wifiPass', 'fw-mqtt-host': 'mqttHost',
  'fw-mqtt-port': 'mqttPort', 'fw-mqtt-pass': 'mqttPass', 'fw-mqtt-ca': 'mqttCa', 'fw-interval': 'interval',
};
studio.on('field', (event) => { if (fields[event.id]) state[fields[event.id]] = event.value; });
studio.on('connection', (event) => {
  state.connection = event.value === 'tls' ? 'tls' : 'plain';
  state.mqttPort = state.connection === 'tls' ? '8883' : '1883';
  render();
});
studio.on('sensor', (event) => {
  const row = state.sensors.find((item) => String(item.id) === event.value);
  state.sensorId = row ? String(row.id) : '';
  state.sensorCode = row ? String(row.sensor_code || row.id || '') : '';
  if (row) state.sensorKind = normalizeKind(row.sensor_type);
  render();
});
studio.on('toggle-wifi', (event) => { state.showWifiPass = !!event.checked; render(); });
studio.on('generate', generate);
studio.on('clear', () => {
  state.wifiPass = ''; state.mqttPass = ''; state.mqttCa = ''; state.code = ''; state.filename = '';
  state.error = ''; state.notice = ''; state.showWifiPass = false; render();
});

async function load() {
  try {
    const page = await studio.query('iot-table', { limit: 100, sortBy: 'sensor_code', sortDirection: 'asc' });
    state.sensors = (Array.isArray(page && page.rows) ? page.rows : []).filter((row) => row && row.id);
    const preferred = state.sensors.find((row) => row.id === 'cong-nc-001-wl') || state.sensors[0];
    if (preferred) {
      state.sensorId = String(preferred.id);
      state.sensorCode = String(preferred.sensor_code || preferred.id);
      state.sensorKind = normalizeKind(preferred.sensor_type);
    }
  } catch (error) {
    state.error = 'Không tải được danh sách cảm biến. Bạn vẫn có thể nhập Sensor ID thủ công.';
  }
  render();
}
load();
