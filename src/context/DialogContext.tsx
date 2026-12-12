import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { AlertTriangle, Trash2, Info, CheckCircle2, X } from 'lucide-react';

export type DialogVariant = 'danger' | 'warning' | 'info' | 'success';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: DialogVariant;
}

export interface AlertOptions {
  title?: string;
  message: string;
  buttonText?: string;
  variant?: DialogVariant;
}

interface DialogContextType {
  showConfirm: (options: ConfirmOptions | string) => Promise<boolean>;
  showAlert: (options: AlertOptions | string) => Promise<void>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

interface ActiveDialog {
  type: 'confirm' | 'alert';
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  variant: DialogVariant;
}

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const resolverRef = useRef<((value: any) => void) | null>(null);

  const showConfirm = useCallback((options: ConfirmOptions | string): Promise<boolean> => {
    const opts: ConfirmOptions = typeof options === 'string' ? { message: options } : options;
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        type: 'confirm',
        title: opts.title || 'Confirm Action',
        message: opts.message,
        confirmText: opts.confirmText || 'Delete',
        cancelText: opts.cancelText || 'Cancel',
        variant: opts.variant || 'danger',
      });
    });
  }, []);

  const showAlert = useCallback((options: AlertOptions | string): Promise<void> => {
    const opts: AlertOptions = typeof options === 'string' ? { message: options } : options;
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        type: 'alert',
        title: opts.title || 'Notice',
        message: opts.message,
        confirmText: opts.buttonText || 'OK',
        cancelText: 'Cancel',
        variant: opts.variant || 'warning',
      });
    });
  }, []);

  const handleClose = (result: boolean) => {
    setDialog(null);
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  };

  const iconMap: Record<DialogVariant, React.ReactNode> = {
    danger: <Trash2 className="w-6 h-6 text-red-600" />,
    warning: <AlertTriangle className="w-6 h-6 text-amber-600" />,
    info: <Info className="w-6 h-6 text-blue-600" />,
    success: <CheckCircle2 className="w-6 h-6 text-emerald-600" />,
  };

  const badgeBgMap: Record<DialogVariant, string> = {
    danger: 'bg-red-100 border-red-200',
    warning: 'bg-amber-100 border-amber-200',
    info: 'bg-blue-100 border-blue-200',
    success: 'bg-emerald-100 border-emerald-200',
  };

  const confirmBtnMap: Record<DialogVariant, string> = {
    danger: 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20',
    warning: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20',
    info: 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20',
    success: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20',
  };

  return (
    <DialogContext.Provider value={{ showConfirm, showAlert }}>
      {children}

      {dialog && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => handleClose(false)}
        >
          <div
            className="relative bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-amber-200/80 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleClose(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${badgeBgMap[dialog.variant]}`}>
                {iconMap[dialog.variant]}
              </div>
              <div className="min-w-0 pt-0.5 pr-6">
                <h3 className="text-base font-black text-slate-900">{dialog.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed break-words">{dialog.message}</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              {dialog.type === 'confirm' && (
                <button
                  type="button"
                  onClick={() => handleClose(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
                >
                  {dialog.cancelText}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleClose(true)}
                className={`px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-md transition ${confirmBtnMap[dialog.variant]}`}
              >
                {dialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};

export const useDialog = (): DialogContextType => {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
};
