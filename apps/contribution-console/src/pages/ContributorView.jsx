// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React, { useState } from 'react';
import axios from 'axios';
import { useMapLogic } from '../hooks/useMapLogic';
import { SidebarControls } from '../components/UI/SidebarControls';
import { MapView } from '../components/Map/MapView';
import { API_URL } from '../config';
import { readPublicFeatureCollection } from '../services/mapFeatureLoader.js';
import { SiteHeader } from '../components/UI/SiteHeader';
import { UnitSelect, UnitLogo } from '../components/UI/UnitSelect';
import { UNIT_OPTIONS, normalizeUnitForSubmit } from '../constants/units';

const IDENTITY_KEY = 'openinfra.contributor.v1';
const EMPTY_IDENTITY = { name: '', msv: '', unit: 'VKU', customUnit: '' };

function readSavedIdentity() {
    try {
        const raw = window.localStorage.getItem(IDENTITY_KEY);
        if (!raw) return { ...EMPTY_IDENTITY };
        const parsed = JSON.parse(raw);
        return {
            name: typeof parsed?.name === 'string' ? parsed.name : '',
            msv: typeof parsed?.msv === 'string' ? parsed.msv : '',
            unit: typeof parsed?.unit === 'string' && parsed.unit ? parsed.unit : 'VKU',
            customUnit: typeof parsed?.customUnit === 'string' ? parsed.customUnit : '',
        };
    } catch {
        return { ...EMPTY_IDENTITY };
    }
}

function persistIdentity(identity) {
    try {
        window.localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
    } catch {
        // Private mode / storage full: the form still works for this session.
    }
}

function forgetIdentity() {
    try {
        window.localStorage.removeItem(IDENTITY_KEY);
    } catch {
        // ignore storage errors
    }
}

function resolveUnit(form) {
    return normalizeUnitForSubmit(form.unit, form.customUnit);
}

const loadPublicFeatures = (signal) => readPublicFeatureCollection(`${API_URL}/api/features`, signal);

export function ContributorView() {
    const logic = useMapLogic(loadPublicFeatures);
    const { phase, denied, hasSnapshot } = logic.featureLoad;
    const featuresLoading = phase === 'loading';
    const [showContribModal, setShowContribModal] = useState(false);
    const [showIdentityModal, setShowIdentityModal] = useState(false);
    const [savedIdentity, setSavedIdentity] = useState(readSavedIdentity);
    const [form, setForm] = useState(readSavedIdentity);
    const [submitting, setSubmitting] = useState(false);

    const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const handleUnitChange = (next) => {
        setForm((current) => ({
            ...current,
            unit: next,
            // keep custom text only when "Khác" is selected
            customUnit: next === 'Khác' ? (current.customUnit || '') : '',
        }));
    };

    const openIdentityEditor = () => {
        setForm(hasSavedIdentity ? { ...savedIdentity } : { ...EMPTY_IDENTITY });
        setShowIdentityModal(true);
    };

    const saveIdentity = () => {
        const name = form.name.trim();
        const msv = form.msv.trim();
        if (!name || !msv) {
            alert('Vui lòng nhập họ tên và MSSV để lưu danh tính.');
            return;
        }
        const unit = resolveUnit(form);
        const identity = {
            name,
            msv,
            unit,
            customUnit: form.unit === 'Khác' ? (form.customUnit || '').trim() : '',
        };
        setSavedIdentity(identity);
        setForm(identity);
        persistIdentity(identity);
        setShowIdentityModal(false);
    };

    const clearSavedIdentity = () => {
        forgetIdentity();
        setSavedIdentity({ ...EMPTY_IDENTITY });
        setForm({ ...EMPTY_IDENTITY });
        setShowIdentityModal(false);
    };

    const openContribution = () => {
        if (logic.pendingFeatures.length === 0) {
            alert('Chưa có dữ liệu nào để đóng góp. Hãy vẽ trên bản đồ trước.');
            return;
        }
        setForm(savedIdentity.name || savedIdentity.msv ? savedIdentity : form);
        setShowContribModal(true);
    };

    const submitContribution = async (anonymous) => {
        if (logic.pendingFeatures.length === 0) return;
        const name = form.name.trim();
        const msv = form.msv.trim();
        const unit = resolveUnit(form);

        if (!anonymous && (!name || !msv)) {
            alert('Vui lòng nhập họ tên và MSSV, hoặc chọn "Đóng góp ẩn danh".');
            return;
        }

        setSubmitting(true);
        try {
            const features = [...logic.pendingFeatures];
            const results = await Promise.allSettled(features.map((feature) => {
                // Remove id field as backend doesn't accept it
                const featureWithoutId = { ...feature };
                delete featureWithoutId.id;
                return axios.post(`${API_URL}/api/contributions`, {
                    ...featureWithoutId,
                    ...(anonymous
                        ? { anonymous: true }
                        : { contributor_name: name, msv, unit }),
                });
            }));
            const failed = features.filter((_, index) => results[index].status === 'rejected');
            const accepted = features.length - failed.length;
            if (accepted > 0 && !anonymous) {
                const identity = {
                    name,
                    msv,
                    unit,
                    customUnit: form.unit === 'Khác' ? (form.customUnit || '').trim() : '',
                };
                setSavedIdentity(identity);
                persistIdentity(identity);
            }
            if (failed.length) {
                // Keep only the failed features so a retry cannot resubmit
                // contributions that the server already accepted.
                logic.setPendingFeatures(failed);
                alert(`Đã gửi ${accepted}/${features.length} đóng góp. ${failed.length} đóng góp chưa gửi được, vui lòng thử lại.`);
            } else {
                alert(anonymous ? 'Đã gửi đóng góp ẩn danh!' : 'Đã gửi đóng góp để duyệt!');
                logic.setPendingFeatures([]);
                setShowContribModal(false);
            }
        } catch (error) {
            console.error('Error submitting contribution:', error);
            alert('Không gửi được đóng góp. Vui lòng thử lại.');
        } finally {
            setSubmitting(false);
        }
    };

    const hasSavedIdentity = Boolean(savedIdentity.name || savedIdentity.msv);

    return (
        <div className="page">
            <SiteHeader />
            <div className="app-container">
            <div className="sidebar left-sidebar">
                <section className="section" aria-labelledby="public-map-data-heading">
                    <h3 id="public-map-data-heading">Dữ liệu trên bản đồ</h3>
                    {phase === 'error' ? (
                        <p role="alert">
                            {denied
                                ? 'Không có quyền tải dữ liệu bản đồ công khai.'
                                : 'Không tải được dữ liệu bản đồ.'}
                            {hasSnapshot && ' Đang giữ dữ liệu đã tải trước đó; có thể chưa cập nhật.'}
                        </p>
                    ) : (
                        <p role="status">
                            {featuresLoading
                                ? 'Đang tải dữ liệu bản đồ…'
                                : logic.features.length === 0
                                    ? 'Chưa có dữ liệu công khai.'
                                    : `Đã tải ${logic.features.length} đối tượng công khai.`}
                        </p>
                    )}
                    <button
                        type="button"
                        className="type-btn"
                        aria-disabled={featuresLoading}
                        onClick={() => { if (!featuresLoading) logic.fetchFeatures(); }}
                    >
                        {phase === 'error' ? 'Thử lại' : 'Làm mới dữ liệu'}
                    </button>
                </section>
                <SidebarControls logic={logic}>
                    <button onClick={openContribution} className="save-btn">
                        Đóng góp dữ liệu
                    </button>
                </SidebarControls>

                {hasSavedIdentity ? (
                    <div
                        className="identity-card"
                        role="button"
                        tabIndex={0}
                        onClick={openIdentityEditor}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openIdentityEditor();
                            }
                        }}
                        aria-label="Sửa danh tính người đóng góp"
                        title="Bấm để sửa danh tính"
                    >
                        <span className="identity-avatar" aria-hidden="true">
                            {(savedIdentity.name || '?').trim().charAt(0).toUpperCase()}
                        </span>
                        <div className="identity-copy">
                            <strong>{savedIdentity.name || 'Ẩn danh'}</strong>
                            <span className="identity-meta">
                                {savedIdentity.msv}
                                {savedIdentity.unit ? ` · ${savedIdentity.unit}` : ''}
                            </span>
                            <span className="identity-unit">
                                <UnitLogo
                                    value={UNIT_OPTIONS.some((o) => o.value === savedIdentity.unit) ? savedIdentity.unit : 'Khác'}
                                    size={16}
                                    rounded={5}
                                />
                                <span>{savedIdentity.unit || 'VKU'}</span>
                            </span>
                            <small>Tự động điền cho lần đóng góp sau</small>
                        </div>
                        <span className="identity-edit" aria-hidden="true">Sửa</span>
                        <button
                            type="button"
                            className="identity-clear"
                            onClick={(e) => {
                                e.stopPropagation();
                                clearSavedIdentity();
                            }}
                            aria-label="Xóa danh tính đã lưu"
                            title="Xóa danh tính đã lưu"
                        >
                            ×
                        </button>
                    </div>
                ) : (
                    <button type="button" className="identity-hint" onClick={openIdentityEditor}>
                        <strong>Thiết lập danh tính</strong>
                        <span>
                            Điền họ tên một lần, các lần sau sẽ tự điền. Bạn cũng có
                            thể gửi đóng góp ẩn danh mà không cần thông tin.
                        </span>
                    </button>
                )}
            </div>

            <div className="map-wrapper">
                <MapView 
                    {...logic} 
                    dbFeatures={logic.features}
                    onZoomChange={logic.setCurrentZoom} 
                    onDeleteFeature={() => {}} 
                    isAdmin={false} 
                />
            </div>

            {/* Right Sidebar - Show Pending Features */}
            <div className="sidebar right-sidebar">
                <h3>Bản nháp của bạn</h3>
                {logic.pendingFeatures.length === 0 ? (
                    <p className="empty-msg">Chưa có đối tượng nào. Bấm lên bản đồ để vẽ.</p>
                ) : (
                    <ul className="feature-list">
                        {logic.pendingFeatures.map((feature, idx) => (
                            <li key={idx} className="feature-item" onClick={() => logic.focusFeature(feature)} style={{cursor: 'pointer'}}>
                                <div className="feature-info">
                                    <strong>{feature.properties.feature_type}</strong>
                                    <span>{feature.geometry.type}</span>
                                </div>
                                <button className="delete-item-btn" onClick={(e) => {
                                    e.stopPropagation();
                                    const newFeatures = [...logic.pendingFeatures];
                                    newFeatures.splice(idx, 1);
                                    logic.setPendingFeatures(newFeatures);
                                }}>×</button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            
            {/* Identity Modal */}
            {showIdentityModal && (
                <div className="modal-overlay" role="presentation" onClick={() => setShowIdentityModal(false)}>
                    <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="identity-title" onClick={(e) => e.stopPropagation()}>
                        <h3 id="identity-title">Danh tính người đóng góp</h3>
                        <p>
                            Thông tin được lưu trên thiết bị này và tự điền vào form
                            đóng góp. Bạn có thể sửa hoặc xóa bất cứ lúc nào.
                        </p>
                        <div className="form-group">
                            <label htmlFor="identity-name">Họ và tên:</label>
                            <input
                                id="identity-name"
                                type="text"
                                autoComplete="name"
                                value={form.name}
                                onChange={(e) => updateField('name', e.target.value)}
                                placeholder="Nguyễn Văn A"
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="identity-msv">MSSV / Mã cán bộ:</label>
                            <input
                                id="identity-msv"
                                type="text"
                                autoComplete="username"
                                value={form.msv}
                                onChange={(e) => updateField('msv', e.target.value)}
                                placeholder="2212345"
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="identity-unit">Đơn vị:</label>
                            <UnitSelect
                                id="identity-unit"
                                value={form.unit}
                                customValue={form.customUnit}
                                onChange={handleUnitChange}
                                onCustomChange={(v) => updateField('customUnit', v)}
                            />
                        </div>
                        <div className="modal-footer">
                            {hasSavedIdentity && (
                                <button type="button" className="cancel-btn" onClick={clearSavedIdentity}>
                                    Xóa danh tính
                                </button>
                            )}
                            <button type="button" className="cancel-btn" onClick={() => setShowIdentityModal(false)}>
                                Hủy
                            </button>
                            <button type="button" className="confirm-btn" onClick={saveIdentity}>
                                Lưu danh tính
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Contribution Modal */}
            {showContribModal && (
                <div className="modal-overlay" role="presentation" onClick={() => !submitting && setShowContribModal(false)}>
                    <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="contribution-title" onClick={(e) => e.stopPropagation()}>
                        <h3 id="contribution-title">Gửi đóng góp</h3>
                        <p>
                            Thông tin chỉ dùng để ghi nhận đóng góp và được lưu trên
                            thiết bị này để tự điền lần sau.
                        </p>
                        <div className="form-group">
                            <label htmlFor="contributor-name">Họ và tên:</label>
                            <input
                                id="contributor-name"
                                type="text"
                                autoComplete="name"
                                value={form.name}
                                onChange={(e) => updateField('name', e.target.value)}
                                placeholder="Nguyễn Văn A"
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="contributor-msv">MSSV / Mã cán bộ:</label>
                            <input
                                id="contributor-msv"
                                type="text"
                                autoComplete="username"
                                value={form.msv}
                                onChange={(e) => updateField('msv', e.target.value)}
                                placeholder="2212345"
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="contributor-unit">Đơn vị:</label>
                            <UnitSelect
                                id="contributor-unit"
                                value={form.unit}
                                customValue={form.customUnit}
                                onChange={handleUnitChange}
                                onCustomChange={(v) => updateField('customUnit', v)}
                            />
                        </div>
                        {hasSavedIdentity && (
                            <p className="form-hint">
                                Đã điền từ danh tính lưu trên thiết bị. Bấm “×” ở thẻ
                                danh tính để xóa.
                            </p>
                        )}
                        <div className="modal-footer">
                            <button type="button" onClick={() => setShowContribModal(false)} className="cancel-btn" disabled={submitting}>
                                Hủy
                            </button>
                            <button type="button" onClick={() => submitContribution(true)} className="anon-btn" disabled={submitting}>
                                Đóng góp ẩn danh
                            </button>
                            <button type="button" onClick={() => submitContribution(false)} className="confirm-btn" disabled={submitting}>
                                {submitting ? 'Đang gửi…' : 'Gửi đóng góp'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            </div>
        </div>
    );
}
