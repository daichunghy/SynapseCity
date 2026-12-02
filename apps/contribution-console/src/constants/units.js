// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
// Logo chính thức:
// - VKU: https://vku.udn.vn/wp-content/uploads/2023/08/Logo.svg (site chính thức VKU)
// - FPT Software: https://upload.wikimedia.org/wikipedia/commons/e/ea/FPT_Software_logo.svg
//   (Wikimedia Commons, logo thương hiệu FPT Software)
// - VIC: logo tự thiết kế cho CLB Lập trình VIC (chưa có logo công bố chính thức),
//   phong cách </> trên nền tối.
export const UNIT_OPTIONS = [
  {
    value: 'VKU',
    label: 'VKU — Trường ĐH CNTT & TT Việt-Hàn',
    short: 'VKU',
    logo: '/logos/vku.svg',
    color: '#374f8a',
    wide: true,
  },
  {
    value: 'FPT Software',
    label: 'FPT Software',
    short: 'FPT',
    logo: '/logos/fpt-software.svg',
    color: '#f27226',
    wide: true,
  },
  {
    value: 'VIC',
    label: 'VIC — CLB Lập trình VIC',
    short: 'VIC',
    logo: '/logos/vic.svg',
    color: '#7c3aed',
    wide: false,
  },
  {
    value: 'Khác',
    label: 'Khác (tự nhập)',
    short: 'Khác',
    logo: null,
    color: '#64748b',
  },
];

export function isKnownUnit(value) {
  if (!value) return false;
  return UNIT_OPTIONS.some((o) => o.value.toLowerCase() === String(value).trim().toLowerCase());
}

export function unitMeta(value) {
  const v = String(value || '').trim();
  const found = UNIT_OPTIONS.find((o) => o.value.toLowerCase() === v.toLowerCase());
  if (found) return found;
  if (!v || v.toLowerCase() === 'khác') return UNIT_OPTIONS[3];
  // Custom unit typed by user
  return { value: v, label: v, short: v.slice(0, 8), logo: null, color: '#64748b', custom: true };
}

export function normalizeUnitForSubmit(selected, customText) {
  const sel = String(selected || '').trim();
  if (!sel || sel.toLowerCase() === 'khác') {
    const custom = String(customText || '').trim();
    return custom || 'Khác';
  }
  return sel;
}
