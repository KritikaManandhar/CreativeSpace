"use client";

import React, { forwardRef } from "react";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  label?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", error, label, hint, id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-[12.5px] font-medium text-[#203B35]"
          >
            {label}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`w-full rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 text-[13.5px] text-[#282B2A] placeholder:text-[#92958F] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#203B35]/15 ${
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

Input.displayName = "Input";
