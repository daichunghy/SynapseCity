// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, test, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { navigateTo, signOut } from './helpers';

describe('Public map geospatial contract', () => {
  beforeEach(async () => {
    signOut();
    await navigateTo('/map');
    await waitFor(() => {
      expect(document.querySelector('.leaflet-container')).toBeTruthy();
    }, { timeout: 10000 });
  });

  test('does not expose authenticated geosearch controls to anonymous visitors', async () => {
    // Issue #118: the public map must not advertise address/nearby/polygon
    // search until a public read-only endpoint exists. The controls call
    // authenticated /v1/geo/* operator APIs and return 401 for anonymous users.
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/search address|tìm kiếm địa chỉ/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /nearby search|tìm kiếm xung quanh/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /draw area|vẽ khu vực/i })).toBeNull();
    });
  });

  test('keeps the public map and its view controls usable', async () => {
    const mapContainer = document.querySelector('.leaflet-container');
    expect(mapContainer).toBeTruthy();
    expect(
      document.querySelectorAll('button[title*="View"], button[title*="Chế độ"], button[title*="Bản đồ"]').length,
    ).toBeGreaterThan(0);
  });
});
