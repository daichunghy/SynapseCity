// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
// Logo chính thức:
// - VKU: https://vku.udn.vn/wp-content/uploads/2023/08/Logo.svg (site chính thức VKU)
// - FPT Software: https://upload.wikimedia.org/wikipedia/commons/e/ea/FPT_Software_logo.svg
//   (Wikimedia Commons, logo thương hiệu FPT Software)
// - VIC: logo tự thiết kế cho CLB Lập trình VIC (chưa có logo công bố chính thức),
//   phong cách </> trên nền tối.
// - Đại học Duy Tân: https://duytan.edu.vn/truyen-thong/bieu-tuong-sd6 (trang biểu tượng chính thức)
// - mgm technology partners: https://www.mgm-tp.com/images/mgm-Logo-2016-CYMK-schwarz.svg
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
    value: 'Đại học Duy Tân',
    label: 'Đại học Duy Tân (DTU)',
    short: 'DTU',
    logo: '/logos/duytan.png',
    color: '#0b5cad',
    wide: false,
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
    value: 'mgm technology partners',
    label: 'mgm technology partners',
    short: 'mgm',
    logo: '/logos/mgm.svg',
    color: '#0077b3',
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
  if (!v || v.toLowerCase() === 'khác') {
    return UNIT_OPTIONS.find((o) => o.value === 'Khác') || UNIT_OPTIONS[UNIT_OPTIONS.length - 1];
  }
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
