import React from "react";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";

const STATUS_STYLES = {
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Low: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "In Progress": "bg-sky-50 text-sky-700 border-sky-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  SIMULATED: "bg-amber-50 text-amber-700 border-amber-200",
  Planned: "bg-slate-100 text-slate-700 border-slate-200",
  "Not Started": "bg-slate-100 text-slate-700 border-slate-200",
  "On Hold": "bg-slate-100 text-slate-700 border-slate-200",
  Delayed: "bg-rose-50 text-rose-700 border-rose-200",
  High: "bg-rose-50 text-rose-700 border-rose-200",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusBadge({ value }) {
  const cls = STATUS_STYLES[value] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {value}
    </span>
  );
}

export function LoadingSpinner({ label = "Loading data..." }) {
  return (
    <div className="flex items-center justify-center py-12 text-slate-500 gap-2.5">
      <Loader2 className="h-5 w-5 animate-spin text-[#0D9488]" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function ErrorBanner({ message, onClose }) {
  if (!message) return null;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
        <span>{message}</span>
      </div>
      {onClose && (
        <button onClick={onClose} className="text-rose-500 hover:text-rose-700">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, onClose }) {
  if (!message) return null;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" />
        <span>{message}</span>
      </div>
      {onClose && (
        <button onClick={onClose} className="text-emerald-600 hover:text-emerald-800">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function StatCard({ title, value, subtitle, icon: Icon, accent = "navy" }) {
  const accentMap = {
    navy: "bg-slate-900/5 text-[#0F172A]",
    teal: "bg-teal-50 text-[#0D9488]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    rose: "bg-rose-50 text-rose-600",
    blue: "bg-blue-50 text-blue-700",
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`rounded-lg p-2.5 ${accentMap[accent] || accentMap.navy}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}

export function Modal({ open, title, onClose, children, maxWidth = "max-w-2xl" }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className={`w-full ${maxWidth} rounded-xl bg-white shadow-xl border border-slate-200 max-h-[90vh] flex flex-col`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function formatCurrencyINR(amount) {
  const num = Number(amount || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${num.toLocaleString("en-IN")}`;
}
