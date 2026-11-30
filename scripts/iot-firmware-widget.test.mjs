// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { validateBundle } from './lib/plugin-bundle.mjs';
import { installFirmwareGenerator } from '../plugins/widgets/inject-iot-firmware.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'plugins/widgets/city-iot-firmware.js'), 'utf8');
const HTML_SOURCE = fs.readFileSync(path.join(ROOT, 'plugins/widgets/city-iot-firmware.html'), 'utf8');
const CSS_SOURCE = fs.readFileSync(path.join(ROOT, 'plugins/widgets/city-iot-firmware.css'), 'utf8');
const CA = '-----BEGIN CERTIFICATE-----\nMIIBfake\n-----END CERTIFICATE-----';

async function harness(rows = [{ id: 'cong-nc-001-wl', sensor_code: 'CONG-NC-001', sensor_type: 'water_level' }]) {
  const handlers = new Map();
  const queries = [];
  const results = [];
  let html = '';
  const studio = {
    on: (name, handler) => handlers.set(name, handler),
    query: async (id, values) => { queries.push({ id, values }); return { rows, total: rows.length }; },
    render: (value) => { html = value; },
    result: (value) => results.push(value),
  };
  await vm.runInNewContext(SOURCE, { studio }, { timeout: 1000 });
  return { handlers, queries, results, get html() { return html; } };
}

function fill(app, overrides = {}) {
  app.handlers.get('connection')({ value: 'tls' });
  const values = {
    'fw-wifi-ssid': 'City WiFi',
    'fw-wifi-pass': 'wifi-secret',
    'fw-mqtt-pass': 'device-secret',
    'fw-mqtt-ca': CA,
    ...overrides,
  };
  for (const [id, value] of Object.entries(values)) app.handlers.get('field')({ id, value });
}

function generatedCode(app) {
  const match = app.html.match(/<pre id="fw-code">([\s\S]*?)<\/pre>/);
  assert.ok(match, 'generated code block');
  return match[1]
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

test('firmware widget loads registered sensors and masks WiFi password', async () => {
  const app = await harness();
  assert.equal(app.queries.length, 1);
  assert.equal(app.queries[0].id, 'iot-table');
  assert.equal(app.queries[0].values.limit, 100);
  assert.equal(app.queries[0].values.sortBy, 'sensor_code');
  assert.equal(app.queries[0].values.sortDirection, 'asc');
  assert.match(app.html, /id="fw-wifi-pass"[^>]*type="password"/);
  assert.match(app.html, /cong-nc-001-wl/);
  assert.match(app.html, /Plain 1883/);
  assert.doesNotMatch(app.html, /id="fw-mqtt-ca"/);
});

test('primary fields stay visible while preset MQTT fields are inside collapsed Advanced details', async () => {
  const app = await harness();
  app.handlers.get('connection')({ value: 'tls' });
  const details = app.html.match(/<details\b([^>]*)>([\s\S]*?)<\/details>/);
  assert.ok(details, 'Advanced / MQTT details section');
  assert.doesNotMatch(details[1], /\bopen\b/, 'advanced section must start collapsed');
  assert.match(details[2], /<summary>Advanced \/ MQTT<\/summary>/);
  for (const id of ['fw-mqtt-mode', 'fw-mqtt-host', 'fw-mqtt-port', 'fw-interval', 'fw-mqtt-pass', 'fw-mqtt-ca']) {
    assert.match(details[2], new RegExp(`id="${id}"`), `${id} must be advanced`);
  }
  const main = app.html.replace(details[0], '');
  for (const id of ['fw-sensor-id', 'fw-sensor-select', 'fw-mcu', 'fw-sensor-kind', 'fw-wifi-ssid', 'fw-wifi-pass']) {
    assert.match(main, new RegExp(`id="${id}"`), `${id} must remain in the main area`);
    assert.doesNotMatch(details[2], new RegExp(`id="${id}"`), `${id} must not be advanced`);
  }
  assert.match(HTML_SOURCE, /<details class="iot-fw-advanced">\s*<summary>Advanced \/ MQTT<\/summary>/);
  assert.match(CSS_SOURCE, /\.iot-fw-advanced summary/);
});

test('WiFi password can be revealed without losing entered values', async () => {
  const app = await harness();
  fill(app);
  app.handlers.get('toggle-wifi')({ checked: true });
  assert.match(app.html, /id="fw-wifi-pass"[^>]*type="text"/);
  assert.match(app.html, /value="City WiFi"/);
  assert.match(app.html, /value="wifi-secret"/);
});

test('generate creates a TLS QoS 1 Arduino sketch with escaped credentials', async () => {
  const app = await harness();
  fill(app, { 'fw-wifi-ssid': 'Cafe "A"', 'fw-wifi-pass': 'a"b\\c' });
  app.handlers.get('generate')();
  const code = generatedCode(app);
  assert.match(app.html, /CONG-NC-001_esp32_water_level_jsn\.ino/);
  assert.match(code, /#include <WiFiClientSecure\.h>/);
  assert.match(code, /#include <PubSubClient\.h>/);
  assert.match(code, /mqttClient\.setCACert\(MQTT_CA\)/);
  assert.match(code, /const uint16_t MQTT_PORT = 8883;/);
  assert.match(code, /mqtt\.setServer\(MQTT_HOST, MQTT_PORT\)/);
  assert.match(code, /mqtt\.connect\(MQTT_USER, MQTT_PASS\)/);
  assert.match(code, /mqtt\.publish\(MQTT_TOPIC, payload, 1\)/);
  assert.match(code, /city\/sensors\/cong-nc-001-wl\/data/);
  assert.match(code, /WIFI_SSID = "Cafe \\"A\\""/);
  assert.match(code, /WIFI_PASS = "a\\"b\\\\c"/);
  assert.doesNotMatch(code, /setInsecure|:1883/);
  assert.equal(app.results.length, 0, 'credentials and generated source must stay inside the sandbox');
  assert.match(app.html, /Đã tạo CONG-NC-001_esp32_water_level_jsn\.ino/);
});

test('plain mode generates code for the current 1883 broker without CA or MQTT credentials', async () => {
  const app = await harness();
  app.handlers.get('field')({ id: 'fw-wifi-ssid', value: 'City WiFi' });
  app.handlers.get('generate')();
  const code = generatedCode(app);
  assert.match(code, /#include <WiFi\.h>/);
  assert.doesNotMatch(code, /WiFiClientSecure|MQTT_USER|MQTT_PASS|MQTT_CA|setCACert/);
  assert.match(code, /WiFiClient mqttClient;/);
  assert.match(code, /const uint16_t MQTT_PORT = 1883;/);
  assert.match(code, /mqtt\.connect\(\)/);
  assert.match(code, /city\/sensors\/cong-nc-001-wl\/data/);
  assert.match(app.html, /MQTT plaintext 1883/);
  assert.equal(app.results.length, 0);
});

test('advanced MQTT values still validate and generate firmware', async () => {
  const app = await harness();
  fill(app, { 'fw-mqtt-host': 'mqtt.example.test', 'fw-mqtt-port': '8884', 'fw-interval': '30' });
  app.handlers.get('generate')();
  const code = generatedCode(app);
  assert.match(code, /const char\* MQTT_HOST = "mqtt\.example\.test";/);
  assert.match(code, /const uint16_t MQTT_PORT = 8884;/);
  assert.match(code, /const unsigned long INTERVAL_MS = 30000UL;/);
  assert.doesNotMatch(app.html, /<details class="iot-fw-advanced" open>/);

  const invalid = [
    ['fw-mqtt-host', 'https://broker.example.test', /MQTT host/],
    ['fw-mqtt-port', '65536', /MQTT port/],
    ['fw-interval', '4', /Chu kỳ gửi/],
  ];
  for (const [id, value, message] of invalid) {
    const invalidApp = await harness();
    fill(invalidApp, { [id]: value });
    invalidApp.handlers.get('generate')();
    assert.match(invalidApp.html, message, `${id} validation`);
    assert.doesNotMatch(invalidApp.html, /id="fw-code"/, 'invalid advanced settings must not generate code');
    assert.equal(invalidApp.results.length, 0);
  }
});

test('generator validates device credentials, CA and MQTT topic safety', async () => {
  const app = await harness();
  app.handlers.get('field')({ id: 'fw-sensor-id', value: 'bad+sensor' });
  fill(app);
  app.handlers.get('generate')();
  assert.match(app.html, /Sensor ID hợp lệ/);
  assert.equal(app.results.length, 0);

  app.handlers.get('field')({ id: 'fw-sensor-id', value: 'sensor-1' });
  app.handlers.get('field')({ id: 'fw-mqtt-ca', value: 'not a certificate' });
  app.handlers.get('generate')();
  assert.match(app.html, /chứng chỉ CA PEM/);
  assert.equal(app.results.length, 0);
});

test('all advertised sensor kinds generate code without unresolved placeholders', async () => {
  const app = await harness();
  fill(app);
  const kinds = ['water_level_jsn', 'water_level_float', 'dht22', 'ds18b20', 'turbidity', 'ph4502c', 'rain', 'pressure', 'flow_yfs201', 'vibration', 'mq135', 'soil'];
  for (const kind of kinds) {
    app.handlers.get('field')({ id: 'fw-sensor-kind', value: kind });
    app.handlers.get('generate')();
    const code = generatedCode(app);
    assert.match(code, /float readSensor\(\)/, kind);
    assert.doesNotMatch(code, /@@|\$\{/, kind);
  }
  assert.equal(app.results.length, 0);

  app.handlers.get('field')({ id: 'fw-mcu', value: 'esp8266' });
  app.handlers.get('field')({ id: 'fw-sensor-kind', value: 'soil' });
  app.handlers.get('generate')();
  const esp8266Code = generatedCode(app);
  assert.match(esp8266Code, /#define ANALOG_PIN A0/);
  assert.match(esp8266Code, /1023\.0f/);
  assert.doesNotMatch(esp8266Code, /analogReadResolution/);
});

test('clear removes WiFi/MQTT secrets and generated code from the widget', async () => {
  const app = await harness();
  fill(app);
  app.handlers.get('generate')();
  app.handlers.get('clear')();
  assert.doesNotMatch(app.html, /wifi-secret|device-secret|MIIBfake/);
  assert.match(app.html, /Mã firmware sẽ xuất hiện/);
});

test('City IoT bundle places the registry and generator side by side and exposes the generator to operators', () => {
  const bundle = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/city-iot-network.plugin.json'), 'utf8'));
  assert.deepEqual(validateBundle(bundle).errors, []);
  assert.ok(bundle.plugin.roles.includes('admin'));
  assert.ok(bundle.plugin.roles.includes('manager'));
  assert.ok(bundle.plugin.roles.includes('operator'));
  const widgets = bundle.plugin.widgets;
  const registryIndex = widgets.findIndex((widget) => widget.id === 'iot-table');
  const generator = widgets[registryIndex + 1];
  assert.equal(generator.id, 'firmware-generator');
  assert.equal(widgets[registryIndex].width, 'half');
  assert.equal(generator.width, 'half');
  assert.equal(widgets.find((widget) => widget.id === 'readings-table').width, 'full');
  assert.equal(generator.type, 'code');
  assert.deepEqual(generator.code.inputs, ['iot-table']);
  assert.equal(generator.code.html, HTML_SOURCE);
  assert.equal(generator.code.css, CSS_SOURCE);
  assert.equal(generator.code.javascript, SOURCE);
  assert.equal(widgets.some((widget) => widget.id === 'firmware-generate'), false);
  assert.equal(widgets.some((widget) => widget.id === 'act-firmware-generate-submit'), false);
  assert.match(widgets.find((widget) => widget.id === 'mqtt-help').text, /plaintext 1883/);
  assert.match(widgets.find((widget) => widget.id === 'mqtt-help').text, /TLS 8883/);
  const sensorCreate = widgets.find((widget) => widget.id === 'sensor-create');
  assert.match(sensorCreate.title, /Sensor ID is auto-generated/);
  assert.equal(sensorCreate.fields.some((field) => field.name === 'id' || field.name === 'record_id'), false);
});

test('firmware injection is idempotent and repairs layout, order and create fields', () => {
  const bundle = structuredClone(JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/city-iot-network.plugin.json'), 'utf8')));
  const widgets = bundle.plugin.widgets;
  const generator = widgets.find((widget) => widget.id === 'firmware-generator');
  generator.width = 'full';
  bundle.plugin.widgets = [generator, ...widgets.filter((widget) => widget.id !== generator.id)];
  widgets.find((widget) => widget.id === 'iot-table').width = 'full';
  widgets.find((widget) => widget.id === 'readings-table').width = 'half';
  widgets.find((widget) => widget.id === 'sensor-create').fields.push({ name: 'id', label: 'Sensor ID', type: 'text' });
  bundle.plugin.widgets.push({ id: 'firmware-generate', type: 'form', title: 'Legacy firmware', width: 'full', action: 'execute', resource: 'iot', fields: [{ name: 'record_id', label: 'Sensor ID', type: 'text' }] });

  installFirmwareGenerator(bundle);
  const firstRun = JSON.stringify(bundle);
  installFirmwareGenerator(bundle);
  assert.equal(JSON.stringify(bundle), firstRun, 'rerunning the injector must be byte-stable');
  assert.deepEqual(validateBundle(bundle).errors, []);
  const registryIndex = bundle.plugin.widgets.findIndex((widget) => widget.id === 'iot-table');
  assert.equal(bundle.plugin.widgets[registryIndex + 1].id, 'firmware-generator');
  assert.equal(bundle.plugin.widgets[registryIndex].width, 'half');
  assert.equal(bundle.plugin.widgets[registryIndex + 1].width, 'half');
  assert.equal(bundle.plugin.widgets.find((widget) => widget.id === 'readings-table').width, 'full');
  assert.equal(bundle.plugin.widgets.some((widget) => widget.id === 'firmware-generate'), false);
  assert.equal(bundle.plugin.widgets.find((widget) => widget.id === 'sensor-create').fields.some((field) => field.name === 'id'), false);
});
