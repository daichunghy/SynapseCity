// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useState } from "react";
import { Button } from "../ui/button";
import {
    X,
    HelpCircle,
    CheckCircle,
    AlertTriangle,
    XCircle,
    Archive,
    Wrench,
    ShieldCheck,
    UserCheck,
    Sparkles,
} from "lucide-react";

interface IncidentWorkflowInfoProps {
    currentStatus: string;
    aiVerificationStatus?: string;
    resolutionType?: string;
    resolutionNotes?: string;
}

const workflowSteps = [
    {
        status: "unverified",
        label: "Chưa kiểm tra (AI Sàng lọc)",
        icon: Sparkles,
        color: "text-amber-600",
        bgColor: "bg-amber-50",
        borderColor: "border-amber-200",
        description:
            "Sự cố mới gửi vào hàng đợi Chưa kiểm tra. SynapseFlow Cron sẽ chạy Synapse Decision Engine để kiểm tra spam và đề xuất Duyệt hoặc Từ chối.",
        actions: ["AI gợi ý Duyệt / Từ chối", "Xác nhận", "Từ chối"],
    },
    {
        status: "acknowledged",
        label: "Đã tiếp nhận",
        icon: ShieldCheck,
        color: "text-blue-600",
        bgColor: "bg-blue-50",
        borderColor: "border-blue-200",
        description:
            "Sự cố đã qua bước sàng lọc, được cán bộ quản lý xác nhận hợp lệ và đưa vào hàng đợi điều phối.",
        actions: ["Phân công kỹ thuật viên", "Từ chối"],
    },
    {
        status: "assigned",
        label: "Đã phân công",
        icon: UserCheck,
        color: "text-indigo-600",
        bgColor: "bg-indigo-50",
        borderColor: "border-indigo-200",
        description:
            "Ticket đã được giao cho kỹ thuật viên phụ trách thực địa.",
        actions: ["Điều tra / Tạo lệnh bảo trì"],
    },
    {
        status: "investigating",
        label: "Đang xử lý",
        icon: Wrench,
        color: "text-purple-600",
        bgColor: "bg-purple-50",
        borderColor: "border-purple-200",
        description:
            "Kỹ thuật viên đang kiểm tra hiện trường và khắc phục sự cố.",
        actions: ["Đánh dấu đã khắc phục"],
    },
    {
        status: "resolved",
        label: "Đã khắc phục",
        icon: CheckCircle,
        color: "text-emerald-600",
        bgColor: "bg-emerald-50",
        borderColor: "border-emerald-200",
        description:
            "Sự cố đã được xử lý xong, chờ kiểm tra nghiệm thu và đóng ticket.",
        actions: ["Đóng ticket"],
    },
    {
        status: "closed",
        label: "Đã đóng",
        icon: Archive,
        color: "text-slate-600",
        bgColor: "bg-slate-50",
        borderColor: "border-slate-200",
        description: "Sự cố đã hoàn tất và lưu trữ vào hồ sơ vận hành.",
        actions: [],
    },
    {
        status: "rejected",
        label: "Đã từ chối (Spam / Không hợp lệ)",
        icon: XCircle,
        color: "text-red-600",
        bgColor: "bg-red-50",
        borderColor: "border-red-200",
        description: "Sự cố đã bị từ chối vì là spam, trùng lặp hoặc không hợp lệ.",
        actions: [],
    },
];

function normalizeWorkflowStage(
    currentStatus: string,
    aiVerificationStatus?: string,
    resolutionType?: string,
    resolutionNotes?: string,
): { stage: string; isRejected: boolean } {
    const status = String(currentStatus || "reported").toLowerCase();
    const ai = String(aiVerificationStatus || "").toLowerCase();
    const notes = String(resolutionNotes || "").toLowerCase();
    const isRejected =
        status === "rejected" ||
        ai === "rejected" ||
        resolutionType === "not_an_issue" ||
        notes.includes("rejected") ||
        notes.includes("từ chối");
    if (isRejected) return { stage: "rejected", isRejected: true };
    if (status === "closed") return { stage: "closed", isRejected: false };
    if (status === "resolved") return { stage: "resolved", isRejected: false };
    if (["investigating", "in_progress", "waiting_approval"].includes(status)) {
        return { stage: "investigating", isRejected: false };
    }
    if (status === "assigned") return { stage: "assigned", isRejected: false };
    if (status === "acknowledged" || ai === "verified") {
        return { stage: "acknowledged", isRejected: false };
    }
    return { stage: "unverified", isRejected: false };
}

export const IncidentWorkflowInfo: React.FC<IncidentWorkflowInfoProps> = ({
    currentStatus,
    aiVerificationStatus,
    resolutionType,
    resolutionNotes,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const { stage: displayStatus, isRejected } = normalizeWorkflowStage(
        currentStatus,
        aiVerificationStatus,
        resolutionType,
        resolutionNotes,
    );

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                onClick={() => setIsOpen(true)}
                className="gap-1.5 text-slate-700 hover:text-slate-900 dark:text-slate-200"
            >
                <HelpCircle className="h-4 w-4" />
                Xem quy trình chuẩn
            </Button>

            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                        onClick={() => setIsOpen(false)}
                    />

                    <div className="relative max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-widest text-teal-600">
                                    SynapseCity · SynapseFlow
                                </p>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                    Quy trình xử lý ticket sự cố
                                </h2>
                            </div>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                                aria-label="Đóng"
                            >
                                <X className="h-5 w-5 text-slate-500" />
                            </button>
                        </div>

                        <div className="max-h-[calc(90vh-136px)] overflow-y-auto p-6">
                            <p className="mb-5 text-sm text-slate-600 dark:text-slate-300">
                                Mỗi ticket sự cố đi qua 6 giai đoạn chuẩn. Ở bước đầu tiên, SynapseFlow Cron tự động gọi{" "}
                                <strong>Synapse Decision Engine</strong> để phát hiện spam và gợi ý duyệt trước khi cán bộ tiếp nhận.
                            </p>

                            <div className="space-y-3">
                                {workflowSteps
                                    .filter((step) => (step.status === "rejected" ? isRejected : true))
                                    .map((step, index, filteredSteps) => {
                                        const Icon = step.icon;
                                        const isCurrentStep = step.status === displayStatus;
                                        const currentFilteredIndex = filteredSteps.findIndex(
                                            (s) => s.status === displayStatus,
                                        );
                                        const isPastStep =
                                            currentFilteredIndex >= 0 &&
                                            index < currentFilteredIndex &&
                                            step.status !== "rejected";

                                        return (
                                            <div key={step.status} className="relative">
                                                {index < filteredSteps.length - 1 && (
                                                    <div
                                                        className={`absolute top-12 left-5 h-6 w-0.5 ${
                                                            isPastStep
                                                                ? "bg-emerald-300"
                                                                : "bg-slate-200 dark:bg-slate-700"
                                                        }`}
                                                    />
                                                )}

                                                <div
                                                    className={`flex items-start gap-4 rounded-xl border p-4 transition-all ${
                                                        isCurrentStep
                                                            ? `${step.bgColor} ${step.borderColor} ring-2 ring-offset-1 ${
                                                                  isRejected && step.status === "rejected"
                                                                      ? "ring-red-400"
                                                                      : "ring-teal-500"
                                                              }`
                                                            : isPastStep
                                                              ? "border-emerald-200 bg-emerald-50/70"
                                                              : "border-slate-200 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-950/40"
                                                    }`}
                                                >
                                                    <div
                                                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                                            isCurrentStep
                                                                ? `${step.bgColor} ${step.color}`
                                                                : isPastStep
                                                                  ? "bg-emerald-100 text-emerald-700"
                                                                  : "bg-slate-100 text-slate-400 dark:bg-slate-800"
                                                        }`}
                                                    >
                                                        {isPastStep ? (
                                                            <CheckCircle className="h-5 w-5" />
                                                        ) : (
                                                            <Icon className="h-5 w-5" />
                                                        )}
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <h3
                                                                className={`font-semibold ${
                                                                    isCurrentStep
                                                                        ? step.color
                                                                        : isPastStep
                                                                          ? "text-emerald-800"
                                                                          : "text-slate-600 dark:text-slate-300"
                                                                }`}
                                                            >
                                                                {step.label}
                                                            </h3>
                                                            {isCurrentStep && (
                                                                <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                                                    Giai đoạn hiện tại
                                                                </span>
                                                            )}
                                                            {isPastStep && (
                                                                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                                                    Hoàn thành
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                                                            {step.description}
                                                        </p>
                                                        {step.actions.length > 0 && (
                                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                                {step.actions.map((action) => (
                                                                    <span
                                                                        key={action}
                                                                        className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                                                                            action.includes("Từ chối")
                                                                                ? "bg-red-100 text-red-700"
                                                                                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                                        }`}
                                                                    >
                                                                        {action}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                            </div>

                            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                                <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                                    Quy tắc sàng lọc thông minh
                                </h4>
                                <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">
                                    Báo cáo mới luôn nằm ở trạng thái <strong>Chưa kiểm tra</strong>. Cron SynapseFlow tự động
                                    đánh giá bằng <strong>Synapse Decision Engine</strong> để gợi ý <strong>Duyệt</strong> hoặc{" "}
                                    <strong>Từ chối (Spam)</strong>; cán bộ vận hành là người ra quyết định cuối cùng.
                                </p>
                            </div>
                        </div>

                        <div className="border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950">
                            <Button onClick={() => setIsOpen(false)} className="w-full">
                                Đã hiểu
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
