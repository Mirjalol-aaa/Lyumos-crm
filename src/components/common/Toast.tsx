import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
  type?: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ActiveToast extends ToastPayload {
  id: number;
}

const TOAST_EVENT = 'lumos:toast';

export const showToast = (payload: ToastPayload) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: payload }));
};

export const Toast: React.FC = () => {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [visible, setVisible] = useState(false);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
    if (removeTimer.current) {
      clearTimeout(removeTimer.current);
      removeTimer.current = null;
    }
  };

  const closeToast = () => {
    clearTimers();
    setVisible(false);
    removeTimer.current = setTimeout(() => {
      setToast(null);
    }, 220);
  };

  useEffect(() => {
    const handleToast = (event: Event) => {
      const customEvent = event as CustomEvent<ToastPayload>;
      const payload = customEvent.detail;
      if (!payload?.title) return;

      clearTimers();

      setToast({
        id: Date.now(),
        type: payload.type ?? 'success',
        title: payload.title,
        message: payload.message,
        duration: payload.duration ?? 3500,
      });

      setVisible(false);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setVisible(true);
        });
      });

      hideTimer.current = setTimeout(() => {
        setVisible(false);
        removeTimer.current = setTimeout(() => {
          setToast(null);
        }, 220);
      }, payload.duration ?? 3500);
    };

    window.addEventListener(TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, handleToast);
      clearTimers();
    };
  }, []);

  if (!toast) return null;

  const type = toast.type ?? 'success';

  const styles = {
    success: {
      wrapper: 'border-[#BBF7D0] bg-white',
      iconBox: 'bg-[#ECFDF5] text-[#16A36A]',
      accent: 'bg-[#16A36A]',
    },
    error: {
      wrapper: 'border-[#F5C6C2] bg-white',
      iconBox: 'bg-[#FDF2F2] text-[#C0392B]',
      accent: 'bg-[#C0392B]',
    },
    warning: {
      wrapper: 'border-[#E8D8B8] bg-white',
      iconBox: 'bg-[#F7F0E2] text-[#8A641C]',
      accent: 'bg-[#C89B3C]',
    },
    info: {
      wrapper: 'border-[#E7E1D8] bg-white',
      iconBox: 'bg-[#F7E9ED] text-[#6F1028]',
      accent: 'bg-[#6F1028]',
    },
  } as const;

  const currentStyle = styles[type];
  const Icon =
    type === 'success'
      ? CheckCircle2
      : type === 'error'
        ? XCircle
        : type === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-4 z-[9999] flex justify-center sm:inset-x-auto sm:bottom-5 sm:right-5 sm:justify-end"
    >
      <div
        className={`pointer-events-auto relative w-full sm:w-[380px] overflow-hidden rounded-2xl border shadow-xl transition-all duration-200 ${
          currentStyle.wrapper
        } ${visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
      >
        <div className={`h-1 w-full ${currentStyle.accent}`} />
        <div className="flex items-start gap-3 p-3.5 sm:p-4">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${currentStyle.iconBox}`}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-sm font-bold text-[#1F2937] leading-snug">{toast.title}</p>
            {toast.message && (
              <p className="mt-1 text-xs text-[#667085] leading-relaxed">{toast.message}</p>
            )}
          </div>
          <button
            type="button"
            onClick={closeToast}
            aria-label="Bildirishnomani yopish"
            className="shrink-0 rounded-lg p-1 text-[#98A2B3] hover:bg-[#F3EEE7] hover:text-[#1F2937] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
