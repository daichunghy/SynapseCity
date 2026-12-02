// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React from 'react';
import { UNIT_OPTIONS } from '../../constants/units';

export function UnitLogo({ value, size = 22, rounded = 6 }) {
  const opt = UNIT_OPTIONS.find((o) => o.value === value);
  if (!opt || !opt.logo) {
    const short = (opt && opt.value !== 'Khác' ? opt.short || opt.value : (value || 'Khác')).slice(0, 3).toUpperCase();
    return (
      <span
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: rounded,
          display: 'inline-grid',
          placeItems: 'center',
          background: '#f1f5f9',
          border: '1px solid #e2e8f0',
          color: '#475569',
          fontSize: Math.max(10, size * 0.38),
          fontWeight: 800,
          flex: '0 0 auto',
        }}
      >
        {short}
      </span>
    );
  }
  // Logo chính thức có tỉ lệ rộng (VKU 487x68, FPT 315x128) — giữ đúng tỉ lệ,
  // cố định chiều cao, chiều rộng tự động để không méo/bẹp logo.
  const wide = opt.wide === true;
  return (
    <img
      src={opt.logo}
      alt={`${opt.label} logo`}
      height={size}
      loading="lazy"
      style={{
        height: size,
        width: wide ? 'auto' : size,
        maxWidth: wide ? size * 3.2 : size,
        borderRadius: rounded,
        objectFit: 'contain',
        background: '#fff',
        border: '1px solid #e2e8f0',
        padding: wide ? '2px 4px' : 0,
        flex: '0 0 auto',
      }}
    />
  );
}

export function UnitSelect({ id, value, customValue, onChange, onCustomChange, required = false }) {
  const isCustomMode = value === 'Khác' || (!UNIT_OPTIONS.some((o) => o.value === value) && Boolean(value || customValue));
  const selectValue = UNIT_OPTIONS.some((o) => o.value === value) ? value : (value || customValue ? 'Khác' : '');

  return (
    <div className="unit-field">
      <div className="unit-select-row">
        <select
          id={id}
          className="form-control unit-select"
          value={selectValue}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Đơn vị"
        >
          <option value="">— Chọn đơn vị —</option>
          {UNIT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {selectValue && selectValue !== 'Khác' && (
          <UnitLogo value={selectValue} size={32} rounded={8} />
        )}
      </div>

      {selectValue && (
        <div className="unit-preview" aria-live="polite">
          {selectValue !== 'Khác' ? (
            <>
              <UnitLogo value={selectValue} size={20} rounded={6} />
              <span>{UNIT_OPTIONS.find((o) => o.value === selectValue)?.label}</span>
            </>
          ) : (
            <span>Đơn vị khác — vui lòng nhập tên đơn vị bên dưới</span>
          )}
        </div>
      )}

      {(selectValue === 'Khác' || isCustomMode) && (
        <input
          type="text"
          className="form-control unit-custom"
          value={selectValue === 'Khác' ? (customValue ?? '') : (value ?? '')}
          onChange={(e) => {
            const v = e.target.value;
            if (selectValue === 'Khác') onCustomChange(v);
            else onChange(v);
          }}
          placeholder="Nhập tên đơn vị của bạn…"
          autoComplete="organization"
          maxLength={80}
        />
      )}
    </div>
  );
}
