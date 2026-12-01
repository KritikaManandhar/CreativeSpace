"use client";

import React from "react";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "sage" | "lavender" | "forest" | "cream" | "outline" | "draft";
  size?: "sm" | "md";
  dot?: boolean;
}

export function Badge({
  className = "",
  variant = "sage",
  size = "md",
  dot = false,
  children,
  ...props
}: BadgeProps) {
  const variantStyles = {
    sage: "bg-[#9DB5A5]/25 text-[#203B35] border border-[#203B35]/12",
    lavender: "bg-[#C8BDE0]/30 text-[#203B35] border border-[#203B35]/12",
    forest: "bg-[#203B35] text-[#F6F3EB]",
    cream: "bg-[#F6F3EB]/95 backdrop-blur-sm text-[#203B35] border border-[#203B35]/12",
    outline: "bg-transparent text-[#203B35] border border-[#203B35]/20",
    draft: "bg-[#FAF8F3] text-[#5D635F] border border-[#203B35]/15",
  };

  const dotColors = {
    sage: "bg-[#203B35]",
    lavender: "bg-[#203B35]",
    forest: "bg-[#9DB5A5]",
    cream: "bg-[#203B35]",
    outline: "bg-[#203B35]",
    draft: "bg-[#92958F]",
  };

  const sizeStyles = {
    sm: "px-2 py-0.5 text-[10.5px]",
    md: "px-2.5 py-1 text-[11.5px]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium tracking-[0.02em] select-none ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotColors[variant]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
