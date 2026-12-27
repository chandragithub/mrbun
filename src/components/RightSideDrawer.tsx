import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface RightSideDrawerProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const RightSideDrawer: React.FC<RightSideDrawerProps> = ({
  isOpen,
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-lg',
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />
      <div
        className={`fixed top-0 bottom-0 right-0 z-10 w-full ${maxWidthClass} bg-white h-screen shadow-2xl border-l border-amber-200/80 flex flex-col animate-in slide-in-from-right duration-200`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-amber-50/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon}
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-slate-900 font-display truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-white/90 border border-transparent hover:border-slate-200 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
};
