"use client";

import React from "react";

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface TabsProps<T extends string = string> {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  className?: string;
  size?: "sm" | "md";
}

export function Tabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className = "",
  size = "md",
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center overflow-x-auto rounded-full border border-[#203B35]/15 bg-[#FAF8F3] p-1 gap-1 scrollbar-none select-none ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;

        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`group inline-flex items-center gap-2 rounded-full font-medium transition-all duration-200 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35] ${
              size === "sm"
                ? "px-3 py-1 text-[12px]"
                : "px-4 py-1.5 text-[13px]"
            } ${
              isActive
                ? "bg-[#203B35] text-[#F6F3EB] shadow-sm"
                : "text-[#282B2A]/75 hover:text-[#203B35] hover:bg-[#EFECE2]"
            }`}
          >
            {Icon && (
              <Icon
                className={`h-3.5 w-3.5 transition-colors ${
                  isActive ? "text-[#9DB5A5]" : "text-[#5D635F] group-hover:text-[#203B35]"
                }`}
              />
            )}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[10.5px] font-mono ${
                  isActive
                    ? "bg-[#162A26] text-[#9DB5A5]"
                    : "bg-[#EFECE2] text-[#5D635F]"
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
