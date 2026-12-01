"use client";

import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "paper" | "linen" | "interactive";
}

export function Card({
  className = "",
  variant = "default",
  children,
  ...props
}: CardProps) {
  const variantStyles = {
    default:
      "rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] shadow-[0_2px_8px_rgba(32,59,53,0.04)]",
    paper:
      "rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3]",
    linen:
      "rounded-2xl border border-[#203B35]/10 bg-[#EFECE2]",
    interactive:
      "rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] shadow-[0_2px_8px_rgba(32,59,53,0.04)] hover:border-[#203B35]/25 hover:shadow-[0_12px_32px_-12px_rgba(32,59,53,0.12)] transition-all duration-300",
  };

  return (
    <div className={`${variantStyles[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`p-5 sm:p-6 pb-3 border-b border-[#203B35]/08 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`font-serif text-lg sm:text-xl font-normal tracking-[-0.015em] text-[#203B35] ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`mt-1 text-[13.5px] leading-relaxed text-[#282B2A]/75 ${className}`}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-5 sm:p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`p-5 sm:p-6 pt-3 border-t border-[#203B35]/08 flex items-center justify-between gap-3 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
