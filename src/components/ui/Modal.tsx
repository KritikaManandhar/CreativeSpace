"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: string;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl";
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  eyebrow,
  children,
  maxWidth = "lg",
  className = "",
}: ModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const maxWidthStyles = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
    "3xl": "max-w-3xl",
    "4xl": "max-w-4xl",
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#203B35]/40 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative w-full ${maxWidthStyles[maxWidth]} rounded-2xl sm:rounded-3xl border border-[#203B35]/15 bg-[#FAF8F3] shadow-2xl flex flex-col overflow-hidden max-h-[90vh] z-10 animate-in zoom-in-95 duration-200 ${className}`}
      >
        {/* Header */}
        {(title || eyebrow) && (
          <div className="flex items-start justify-between border-b border-[#203B35]/10 bg-[#F6F3EB] px-6 py-4.5">
            <div>
              {eyebrow && (
                <div className="inline-flex items-center gap-2 mb-1">
                  <CelestialSpark className="h-3 w-3 text-[#9DB5A5]" />
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#203B35]/75">
                    {eyebrow}
                  </span>
                </div>
              )}
              {title && (
                <h3 className="font-serif text-lg sm:text-xl font-normal tracking-tight text-[#203B35]">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="mt-0.5 text-[12.5px] text-[#5D635F]">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="rounded-full p-2 text-[#5D635F] hover:bg-[#EFECE2] hover:text-[#203B35] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-5">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
