#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
// Idempotent authoring helper: install the TLS firmware generator in the City
// IoT plugin bundle and reseal the portable plugin definition.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleChecksum } from '../../scripts/lib/plugin-bundle.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const plugins = path.join(root, 'plugins');
const bundlePath = path.join(plugins, 'city-iot-network.plugin.json');
const read = (name) => fs.readFileSync(path.join(plugins, 'widgets', name), 'utf8');

export function installFirmwareGenerator(bundle) {
  const generator = {
    id: 'firmware-generator',
    type: 'code',
    title: 'Generate mã firmware IoT',
    width: 'half',
    code: {
      html: read('city-iot-firmware.html'),
      css: read('city-iot-firmware.css'),
      javascript: read('city-iot-firmware.js'),
      inputs: ['iot-table'],
      actions: [],
      height: 820,
    },
  };

  const widgets = bundle.plugin.widgets.filter((widget) =>
    !['firmware-generate', 'act-firmware-generate-submit', 'firmware-generator'].includes(widget.id));
  const registryIndex = widgets.findIndex((widget) => widget.id === 'iot-table');
  widgets.splice(registryIndex >= 0 ? registryIndex + 1 : widgets.length, 0, generator);

  const registry = widgets.find((widget) => widget.id === 'iot-table');
  if (registry) registry.width = 'half';
  const readings = widgets.find((widget) => widget.id === 'readings-table');
  if (readings) readings.width = 'full';

  const sensorCreate = widgets.find((widget) => widget.id === 'sensor-create');
  if (sensorCreate) {
    sensorCreate.title = 'Register a sensor · Sensor ID is auto-generated';
    sensorCreate.fields = (sensorCreate.fields || []).filter((field) => !['id', 'record_id'].includes(field.name));
  }

  bundle.plugin.widgets = widgets;
  bundle.plugin.roles = [...new Set([...(bundle.plugin.roles || []), 'operator'])];

  const heading = widgets.find((widget) => widget.id === 'culvert-heading');
  if (heading) heading.text = 'Mực nước cống thoát nước được ESP32 + JSN-SR04T gửi qua MQTT TLS mỗi 30 giây. Dùng Generate mã firmware IoT ngay trong plugin để nhập WiFi, mật khẩu thiết bị và tạo mã nạp.';
  const help = widgets.find((widget) => widget.id === 'mqtt-help');
  if (help) help.text = 'Broker production hiện dùng MQTT plaintext 1883 nên generator không cần CA. Generator cũng hỗ trợ TLS 8883 khi broker được cấp chứng chỉ và tài khoản thiết bị; lúc đó MQTT username là Sensor ID. iot-bridge forward sang Tier-2 telemetry ingest.';
  bundle.source.revision = '2026-11-30.iot-firmware-ui';
  bundle.checksum = bundleChecksum(bundle);
  return bundle;
}

function main() {
  const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  installFirmwareGenerator(bundle);
  fs.writeFileSync(bundlePath, `${JSON.stringify(bundle, null, 2)}\n`);
  console.log(`Installed firmware generator; roles=${bundle.plugin.roles.join(',')}; widgets=${bundle.plugin.widgets.length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
