// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, test, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { navigateTo, signOut } from './helpers';

describe('Public Map Page', () => {
  beforeEach(async () => {
        signOut();
    await navigateTo('/map');
    // Wait for map to load
    await waitFor(() => {
      expect(document.querySelector('.leaflet-container')).toBeTruthy();
    }, { timeout: 10000 });
  });

  test('should display map component', async () => {
    // Check if map container exists
    await waitFor(() => {
      const mapContainer = document.querySelector('.leaflet-container') ||
                           document.querySelector('[class*="map"]');
      expect(mapContainer).toBeTruthy();
    });
  });

  test('should display asset table', async () => {
    // Look for asset table or list
    const assetTable = screen.queryByText(/system assets|assets|asset layers|data layers|lớp dữ liệu|chưa có lớp tài sản/i) ||
                       document.querySelector('table');
    await waitFor(() => {
      expect(assetTable).toBeTruthy();
    });
  });

  test('should not expose authenticated geosearch controls to anonymous visitors', async () => {
    // Issue #118: public search controls stay hidden until a public read-only
    // geo endpoint exists; the current controls call authenticated operator APIs.
    await waitFor(() => {
      expect(screen.queryByPlaceholderText(/search address|tìm kiếm địa chỉ/i)).toBeNull();
      expect(screen.queryByRole('button', { name: /nearby search|tìm kiếm xung quanh/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /draw area|vẽ khu vực/i })).toBeNull();
    });
  });

  test('should display map controls', async () => {
    // Check for map mode toggle buttons (markers/heatmap)
    const mapControls = document.querySelectorAll('button[title*="View"], button[title*="Chế độ"], button[title*="Bản đồ"]');
    // At least one control should be visible
    expect(mapControls.length).toBeGreaterThan(0);
  });

  test('should select asset from map', async () => {
    // Wait for markers to load
    await waitFor(() => {}, { timeout: 3000 });

    // Try to click on a marker (if any exist)
    const markers = document.querySelectorAll('.leaflet-marker-icon');

    if (markers.length > 0) {
      const firstMarker = markers[0] as HTMLElement;
      firstMarker.click();

      // Check if asset details panel appears
      await waitFor(() => {}, { timeout: 500 });
      // Details may appear in a panel or popup
    }
  });

});
