"use client";

import React, { forwardRef } from "react";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
  label?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className = "", error, label, hint, id, rows = 4, ...props }, ref) => {
    const textareaId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={textareaId}
            className="block text-[12.5px] font-medium text-[#203B35]"
          >
            {label}
          </label>
        )}
        <textarea
          id={textareaId}
          ref={ref}
          rows={rows}
          className={`w-full rounded-xl border bg-[#FAF8F3] p-3.5 text-[13.5px] text-[#282B2A] placeholder:text-[#92958F] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#203B35]/15 ${
            error
              ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
              : "border-[#203B35]/15 focus:border-[#203B35]"
          } ${className}`}
          {...props}
        />
        {hint && !error && (
          <p className="text-[11.5px] text-[#5D635F]">{hint}</p>
        )}
        {error && <p className="text-[11.5px] text-rose-600 font-medium">{error}</p>}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
