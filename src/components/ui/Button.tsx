"use client";

import React, { forwardRef } from "react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className = "",
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "group inline-flex items-center justify-center gap-2 font-medium transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F3EB] disabled:opacity-50 disabled:pointer-events-none select-none";

    const variantStyles = {
      primary:
        "rounded-full bg-[#203B35] text-[#F6F3EB] hover:bg-[#162A26] active:bg-[#162A26] shadow-sm",
      secondary:
        "rounded-full border border-[#203B35]/25 bg-[#FAF8F3] text-[#203B35] hover:border-[#203B35] hover:bg-[#EFECE2]",
      outline:
        "rounded-full border border-[#203B35]/25 bg-transparent text-[#203B35] hover:border-[#203B35] hover:bg-[#EFECE2]",
      ghost:
        "rounded-full text-[#282B2A]/80 hover:text-[#203B35] hover:bg-[#203B35]/5 focus-visible:ring-[#203B35]/40",
      destructive:
        "rounded-full border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 hover:border-rose-400 focus-visible:ring-rose-500",
    };

    const sizeStyles = {
      sm: "px-4 py-1.5 text-[12.5px]",
      md: "px-5 sm:px-6 py-2.5 sm:py-3 text-[13.5px] sm:text-[14px]",
      lg: "px-7 py-3.5 text-[14.5px] sm:text-[15px]",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
        {...props}
      >
        {isLoading && (
          <svg
            className="h-4 w-4 animate-spin text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
