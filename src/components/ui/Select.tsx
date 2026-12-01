"use client";

import React, { forwardRef } from "react";
import { ChevronDown } from "lucide-react";

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: string;
  label?: string;
  hint?: string;
  options?: Array<{ label: string; value: string }>;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className = "", error, label, hint, id, children, options, ...props }, ref) => {
    const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-[12.5px] font-medium text-[#203B35]"
          >
            {label}
          </label>
        )}
        <div className="relative">
          <select
            id={selectId}
            ref={ref}
            className={`w-full appearance-none rounded-xl border bg-[#FAF8F3] px-3.5 py-2.5 pr-9 text-[13.5px] text-[#282B2A] transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#203B35]/15 ${
              error
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                : "border-[#203B35]/15 focus:border-[#203B35]"
            } ${className}`}
            {...props}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-[#5D635F]">
            <ChevronDown className="h-4 w-4" />
          </div>
        </div>
        {hint && !error && (
          <p className="text-[11.5px] text-[#5D635F]">{hint}</p>
        )}
        {error && <p className="text-[11.5px] text-rose-600 font-medium">{error}</p>}
      </div>
    );
  }
);

Select.displayName = "Select";
