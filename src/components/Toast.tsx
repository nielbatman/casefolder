import React from 'react';
import type { ToastMessage } from '../types/case';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => {
        let Icon = CheckCircle2;
        let accentBar = 'bg-emerald-500';
        let iconWrap = 'bg-emerald-500/12 text-emerald-600 ring-1 ring-emerald-500/25 dark:bg-emerald-500/20 dark:text-emerald-400 dark:ring-emerald-400/30';
        let cardBorder = 'border-slate-200/90 dark:border-emerald-500/30';
        let titleColor = 'text-emerald-700 dark:text-emerald-300';

        if (toast.type === 'error') {
          Icon = AlertCircle;
          accentBar = 'bg-rose-500';
          iconWrap = 'bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/25 dark:bg-rose-500/20 dark:text-rose-400 dark:ring-rose-400/30';
          cardBorder = 'border-slate-200/90 dark:border-rose-500/30';
          titleColor = 'text-rose-700 dark:text-rose-300';
        } else if (toast.type === 'warning') {
          Icon = AlertTriangle;
          accentBar = 'bg-amber-500';
          iconWrap = 'bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/25 dark:bg-amber-500/20 dark:text-amber-400 dark:ring-amber-400/30';
          cardBorder = 'border-slate-200/90 dark:border-amber-500/30';
          titleColor = 'text-amber-700 dark:text-amber-300';
        } else if (toast.type === 'info') {
          Icon = Info;
          accentBar = 'bg-blue-600';
          iconWrap = 'bg-blue-500/12 text-blue-600 ring-1 ring-blue-500/25 dark:bg-blue-500/20 dark:text-blue-400 dark:ring-blue-400/30';
          cardBorder = 'border-slate-200/90 dark:border-blue-500/30';
          titleColor = 'text-blue-700 dark:text-blue-300';
        }

        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto relative overflow-hidden flex items-center gap-3 p-3.5 pl-4 rounded-2xl border bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl shadow-slate-900/12 dark:shadow-black/50 transition-all duration-300 animate-slide-up ${cardBorder}`}
          >
            {/* Left Accent Stripe */}
            <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${accentBar}`} />

            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${iconWrap}`}>
              <Icon className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <div className={`font-bold text-[11px] tracking-wider uppercase ${titleColor}`}>
                {toast.title}
              </div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mt-0.5 leading-snug break-words">
                {toast.message}
              </div>
            </div>

            <button
              onClick={() => onDismiss(toast.id)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
