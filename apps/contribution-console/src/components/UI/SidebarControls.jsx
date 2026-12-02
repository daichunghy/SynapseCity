// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import React from 'react';
import { INFRASTRUCTURE_TYPES } from '../../constants';

const PROP_LABELS = {
    ampe_ke: 'Ampe kế (A)',
    cam_bien_do_nghieng: 'Cảm biến độ nghiêng',
    voltage: 'Điện áp (V)',
    phan_anh: 'Mô tả / Phản ánh',
    thoi_han_bao_tri: 'Thời hạn bảo trì',
    muc_nuoc: 'Mực nước',
    toc_do_nuoc: 'Tốc độ dòng chảy',
    cam_bien_ap_suat_nuoc: 'Cảm biến áp suất nước',
    cong_dich_vu_du_lieu: 'Cổng dịch vụ dữ liệu',
};

function formatPropLabel(prop) {
    if (PROP_LABELS[prop]) return PROP_LABELS[prop];
    return prop.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const SidebarControls = ({ logic, children }) => {
    const handleDeleteLast = () => {
        if (logic.currentLinePoints.length > 0) logic.setCurrentLinePoints(logic.currentLinePoints.slice(0, -1));
        else if (logic.pendingFeatures.length > 0) logic.setPendingFeatures(logic.pendingFeatures.slice(0, -1));
    };

    return (
        <>
            <div className="section">
                <h3>1. Chọn loại hạ tầng</h3>
                <div className="toggle-container">
                    <label className="switch">
                        <input type="checkbox" checked={logic.showAllFeatures} onChange={(e) => logic.setShowAllFeatures(e.target.checked)} />
                        <span className="slider"></span>
                    </label>
                    <span>Hiện tất cả đối tượng</span>
                </div>
                <div className="type-selector">
                    {Object.keys(INFRASTRUCTURE_TYPES).map(type => (
                        <button key={type} className={`type-btn ${logic.selectedType === type ? 'active' : ''}`}
                            onClick={() => logic.setSelectedType(type)}
                            style={{ borderLeft: `5px solid ${INFRASTRUCTURE_TYPES[type].color}` }}>
                            {type}
                        </button>
                    ))}
                </div>
            </div>
            <div className="section">
                <h3>2. Thuộc tính chi tiết</h3>
                {INFRASTRUCTURE_TYPES[logic.selectedType].props.map(prop => {
                    const label = formatPropLabel(prop);
                    return (
                        <div key={prop} className="form-group">
                            <label>{label}:</label>
                            <input type="text" name={prop} value={logic.featureProperties[prop] || ''}
                                onChange={(e) => logic.setFeatureProperties(prev => ({ ...prev, [e.target.name]: e.target.value }))}
                                placeholder={`Nhập ${label.toLowerCase()}...`} />
                        </div>
                    );
                })}
            </div>
            <div className="section">
                <h3>3. Thao tác vẽ</h3>
                <div className="action-buttons">
                    {INFRASTRUCTURE_TYPES[logic.selectedType].type === "LineString" && (
                        <button onClick={logic.finishLine} disabled={logic.currentLinePoints.length < 2} className="btn btn-primary">Hoàn tất vẽ tuyến</button>
                    )}
                    <button onClick={handleDeleteLast} className="delete-btn">Xóa bước vừa vẽ</button>
                </div>
            </div>
            <div className="section footer-actions">
                {children}
            </div>
        </>
    );
};
