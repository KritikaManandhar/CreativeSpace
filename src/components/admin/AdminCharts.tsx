"use client";

import React, { useId, useState } from "react";
import type {
  BookingActivityPoint,
  ContentGrowthPoint,
  PromotionActivityPoint,
  UserGrowthPoint,
} from "@/lib/features/admin";

function ChartCardShell({
  eyebrow,
  title,
  subtitle,
  legend,
  readout,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  legend: Array<{ label: string; color: string }>;
  readout?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-[#203B35]/12 bg-[#FAF8F3] p-5 sm:p-6 shadow-[0_2px_10px_rgba(32,59,53,0.04)] flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#5D635F]">{eyebrow}</p>
          <h3 className="font-serif text-[20px] leading-tight text-[#203B35] mt-0.5">{title}</h3>
          <p className="text-[12.5px] text-[#5D635F] mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {legend.map((item) => (
            <span
              key={item.label}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#282B2A]/80"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {readout ? (
        <div
          aria-live="polite"
          className="mb-3 rounded-xl bg-[#EFECE2]/80 border border-[#203B35]/10 px-3 py-2 text-[12px] text-[#282B2A] min-h-[34px] flex items-center justify-between gap-2 flex-wrap"
        >
          {readout}
        </div>
      ) : null}

      <div className="flex-1 min-h-[210px]">{children}</div>
    </div>
  );
}

const CHART_WIDTH = 520;
const CHART_HEIGHT = 220;
const CHART_PADDING = { top: 18, right: 16, bottom: 32, left: 36 };
const CHART_PLOT_W = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
const CHART_PLOT_H = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;

function ChartGridFrame({
  ariaLabel,
  maxValue,
  labels,
  xForIndex,
  defs,
  children,
}: {
  ariaLabel: string;
  maxValue: number;
  labels: string[];
  xForIndex: (index: number) => number;
  defs?: React.ReactNode;
  children: React.ReactNode;
}) {
  const safeMax = Math.max(1, maxValue);

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      className="w-full h-[220px] overflow-visible"
      role="img"
      aria-label={ariaLabel}
    >
      {defs}

      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = CHART_PADDING.top + CHART_PLOT_H * (1 - t);
        return (
          <g key={t}>
            <line
              x1={CHART_PADDING.left}
              y1={y}
              x2={CHART_WIDTH - CHART_PADDING.right}
              y2={y}
              stroke="#203B35"
              strokeOpacity="0.1"
              strokeDasharray={t === 0 ? undefined : "3 4"}
            />
            <text
              x={CHART_PADDING.left - 8}
              y={y + 3}
              textAnchor="end"
              className="fill-[#92958F] text-[10px] font-mono"
            >
              {Math.round(safeMax * t)}
            </text>
          </g>
        );
      })}

      {children}

      {labels.map((label, idx) => (
        <text
          key={`${label}-${idx}`}
          x={xForIndex(idx)}
          y={CHART_HEIGHT - 8}
          textAnchor="middle"
          className="fill-[#5D635F] text-[10.5px] font-mono"
        >
          {label}
        </text>
      ))}
    </svg>
  );
}

function getBucketA11yProps(
  idx: number,
  ariaLabel: string,
  activeIdx: number | null,
  setActiveIdx: React.Dispatch<React.SetStateAction<number | null>>
) {
  return {
    tabIndex: 0,
    role: "button" as const,
    "aria-label": ariaLabel,
    "aria-pressed": activeIdx === idx,
    onMouseEnter: () => setActiveIdx(idx),
    onMouseLeave: () => setActiveIdx((prev) => (prev === idx ? null : prev)),
    onFocus: () => setActiveIdx(idx),
    onBlur: () => setActiveIdx((prev) => (prev === idx ? null : prev)),
    onClick: () => setActiveIdx((prev) => (prev === idx ? null : idx)),
    onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setActiveIdx((prev) => (prev === idx ? null : idx));
      }
    },
    className: "cursor-pointer outline-none focus-visible:opacity-100",
  };
}

export function UserGrowthChart({ data }: { data: UserGrowthPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const gradId = useId();

  const maxTotal = Math.max(4, ...data.map((d) => d.totalUsers));
  const stepX = data.length > 1 ? CHART_PLOT_W / (data.length - 1) : CHART_PLOT_W / 2;

  const pointsTotal = data.map((d, i) => ({
    x: CHART_PADDING.left + (data.length > 1 ? i * stepX : CHART_PLOT_W / 2),
    y: CHART_PADDING.top + CHART_PLOT_H - (d.totalUsers / maxTotal) * CHART_PLOT_H,
  }));

  const pointsNew = data.map((d, i) => ({
    x: CHART_PADDING.left + (data.length > 1 ? i * stepX : CHART_PLOT_W / 2),
    y: CHART_PADDING.top + CHART_PLOT_H - (d.newUsers / maxTotal) * CHART_PLOT_H,
  }));

  const totalLinePath = pointsTotal
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const newLinePath = pointsNew
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const totalAreaPath =
    pointsTotal.length > 0
      ? `${totalLinePath} L ${pointsTotal[pointsTotal.length - 1].x.toFixed(1)} ${(CHART_PADDING.top + CHART_PLOT_H).toFixed(1)} L ${pointsTotal[0].x.toFixed(1)} ${(CHART_PADDING.top + CHART_PLOT_H).toFixed(1)} Z`
      : "";

  const inspected = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <ChartCardShell
      eyebrow="User Trajectory"
      title="User Growth"
      subtitle="Cumulative accounts and period registrations"
      legend={[
        { label: "Total Registered", color: "#203B35" },
        { label: "New Signups", color: "#9DB5A5" },
      ]}
      readout={
        inspected ? (
          <>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5D635F]">
              {inspected.label}
            </span>
            <span className="flex items-center gap-3 text-[12px]">
              <span>
                Total: <strong className="text-[#203B35]">{inspected.totalUsers}</strong>
              </span>
              <span>
                New: <strong className="text-[#203B35]">+{inspected.newUsers}</strong>
              </span>
              <span>
                Active: <strong className="text-[#203B35]">{inspected.activeUsers}</strong>
              </span>
            </span>
          </>
        ) : (
          <span className="text-[#5D635F]">No user timeline data yet</span>
        )
      }
    >
      <ChartGridFrame
        ariaLabel="User growth line chart"
        maxValue={maxTotal}
        labels={data.map((d) => d.label)}
        xForIndex={(i) => pointsTotal[i]?.x ?? CHART_PADDING.left}
        defs={
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9DB5A5" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#9DB5A5" stopOpacity="0.02" />
            </linearGradient>
          </defs>
        }
      >
        {totalAreaPath ? <path d={totalAreaPath} fill={`url(#${gradId})`} /> : null}

        {totalLinePath ? (
          <path
            d={totalLinePath}
            fill="none"
            stroke="#203B35"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {newLinePath ? (
          <path
            d={newLinePath}
            fill="none"
            stroke="#9DB5A5"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
        ) : null}

        {data.map((pt, i) => {
          const pTotal = pointsTotal[i];
          const pNew = pointsNew[i];
          const isActive = hoveredIdx === i;
          return (
            <g
              key={pt.label}
              {...getBucketA11yProps(
                i,
                `${pt.label}: ${pt.totalUsers} total users, ${pt.newUsers} new signups, ${pt.activeUsers} active`,
                hoveredIdx,
                setHoveredIdx
              )}
            >
              <rect
                x={pTotal.x - Math.max(18, stepX / 2)}
                y={CHART_PADDING.top}
                width={Math.max(36, stepX)}
                height={CHART_PLOT_H}
                fill="transparent"
              />
              {isActive ? (
                <line
                  x1={pTotal.x}
                  y1={CHART_PADDING.top}
                  x2={pTotal.x}
                  y2={CHART_PADDING.top + CHART_PLOT_H}
                  stroke="#203B35"
                  strokeOpacity="0.28"
                  strokeDasharray="2 2"
                />
              ) : null}
              <circle
                cx={pTotal.x}
                cy={pTotal.y}
                r={isActive ? 5.5 : 3.8}
                fill="#203B35"
                stroke="#FAF8F3"
                strokeWidth="1.8"
              />
              <circle
                cx={pNew.x}
                cy={pNew.y}
                r={isActive ? 4.5 : 3}
                fill="#9DB5A5"
                stroke="#FAF8F3"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </ChartGridFrame>
    </ChartCardShell>
  );
}

export function ContentGrowthChart({ data }: { data: ContentGrowthPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxTotal = Math.max(4, ...data.map((d) => d.total));
  const groupW = data.length > 0 ? CHART_PLOT_W / data.length : CHART_PLOT_W;
  const barW = Math.min(34, groupW * 0.56);

  const inspected = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <ChartCardShell
      eyebrow="Creative Output"
      title="Content Growth"
      subtitle="Ideas, projects, posts, and services published"
      legend={[
        { label: "Ideas", color: "#C8BDE0" },
        { label: "Projects", color: "#203B35" },
        { label: "Posts", color: "#9DB5A5" },
        { label: "Services", color: "#5D635F" },
      ]}
      readout={
        inspected ? (
          <>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5D635F]">
              {inspected.label}
            </span>
            <span className="flex flex-wrap items-center gap-2.5 text-[12px]">
              <span>Ideas: <strong>{inspected.ideas}</strong></span>
              <span>Projects: <strong>{inspected.projects}</strong></span>
              <span>Posts: <strong>{inspected.posts}</strong></span>
              <span>Services: <strong>{inspected.services}</strong></span>
            </span>
          </>
        ) : (
          <span className="text-[#5D635F]">No content timeline yet</span>
        )
      }
    >
      <ChartGridFrame
        ariaLabel="Content growth stacked bar chart"
        maxValue={maxTotal}
        labels={data.map((d) => d.label)}
        xForIndex={(idx) => CHART_PADDING.left + idx * groupW + groupW / 2}
      >
        {data.map((pt, idx) => {
          const cx = CHART_PADDING.left + idx * groupW + groupW / 2;
          const x = cx - barW / 2;
          const baseBottom = CHART_PADDING.top + CHART_PLOT_H;
          const segments = [
            { value: pt.ideas, color: "#C8BDE0" },
            { value: pt.projects, color: "#203B35" },
            { value: pt.posts, color: "#9DB5A5" },
            { value: pt.services, color: "#5D635F" },
          ];

          let currentY = baseBottom;
          const isActive = hoveredIdx === idx;

          return (
            <g
              key={pt.label}
              {...getBucketA11yProps(
                idx,
                `${pt.label}: ${pt.ideas} ideas, ${pt.projects} projects, ${pt.posts} posts, ${pt.services} services`,
                hoveredIdx,
                setHoveredIdx
              )}
            >
              <rect
                x={cx - groupW / 2}
                y={CHART_PADDING.top}
                width={groupW}
                height={CHART_PLOT_H}
                fill={isActive ? "#203B35" : "transparent"}
                fillOpacity={isActive ? 0.05 : 0}
                rx={6}
              />
              {segments.map((seg, sIdx) => {
                if (seg.value <= 0) return null;
                const h = Math.max(3, (seg.value / maxTotal) * CHART_PLOT_H);
                currentY -= h;
                return (
                  <rect
                    key={sIdx}
                    x={x}
                    y={currentY}
                    width={barW}
                    height={h}
                    rx={sIdx === segments.length - 1 ? 4 : 1.5}
                    fill={seg.color}
                    fillOpacity={isActive ? 1 : 0.9}
                  />
                );
              })}
            </g>
          );
        })}
      </ChartGridFrame>
    </ChartCardShell>
  );
}

export function BookingActivityChart({ data }: { data: BookingActivityPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxVal = Math.max(
    4,
    ...data.map((d) => Math.max(d.total, d.active + d.completed + d.other))
  );
  const groupW = data.length > 0 ? CHART_PLOT_W / data.length : CHART_PLOT_W;
  const barW = Math.min(14, groupW * 0.24);

  const inspected = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <ChartCardShell
      eyebrow="Service Marketplace"
      title="Booking Activity"
      subtitle="Active negotiations, confirmed sessions, and completions"
      legend={[
        { label: "Active", color: "#203B35" },
        { label: "Completed", color: "#9DB5A5" },
        { label: "Declined/Other", color: "#C8BDE0" },
      ]}
      readout={
        inspected ? (
          <>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5D635F]">
              {inspected.label}
            </span>
            <span className="flex items-center gap-3 text-[12px]">
              <span>Active: <strong>{inspected.active}</strong></span>
              <span>Completed: <strong>{inspected.completed}</strong></span>
              <span>Other: <strong>{inspected.other}</strong></span>
            </span>
          </>
        ) : (
          <span className="text-[#5D635F]">No bookings in this range</span>
        )
      }
    >
      <ChartGridFrame
        ariaLabel="Booking activity grouped bar chart"
        maxValue={maxVal}
        labels={data.map((d) => d.label)}
        xForIndex={(idx) => CHART_PADDING.left + idx * groupW + groupW / 2}
      >
        {data.map((pt, idx) => {
          const cx = CHART_PADDING.left + idx * groupW + groupW / 2;
          const baseBottom = CHART_PADDING.top + CHART_PLOT_H;
          const hActive = (pt.active / maxVal) * CHART_PLOT_H;
          const hCompleted = (pt.completed / maxVal) * CHART_PLOT_H;
          const hOther = (pt.other / maxVal) * CHART_PLOT_H;
          const isActive = hoveredIdx === idx;

          return (
            <g
              key={pt.label}
              {...getBucketA11yProps(
                idx,
                `${pt.label}: ${pt.active} active bookings, ${pt.completed} completed, ${pt.other} other`,
                hoveredIdx,
                setHoveredIdx
              )}
            >
              <rect
                x={cx - groupW / 2}
                y={CHART_PADDING.top}
                width={groupW}
                height={CHART_PLOT_H}
                fill={isActive ? "#203B35" : "transparent"}
                fillOpacity={isActive ? 0.05 : 0}
                rx={6}
              />
              <rect
                x={cx - barW * 1.65}
                y={baseBottom - hActive}
                width={barW}
                height={Math.max(pt.active > 0 ? 3 : 0, hActive)}
                rx={3}
                fill="#203B35"
              />
              <rect
                x={cx - barW * 0.45}
                y={baseBottom - hCompleted}
                width={barW}
                height={Math.max(pt.completed > 0 ? 3 : 0, hCompleted)}
                rx={3}
                fill="#9DB5A5"
              />
              <rect
                x={cx + barW * 0.75}
                y={baseBottom - hOther}
                width={barW}
                height={Math.max(pt.other > 0 ? 3 : 0, hOther)}
                rx={3}
                fill="#C8BDE0"
              />
            </g>
          );
        })}
      </ChartGridFrame>
    </ChartCardShell>
  );
}

export function PromotionActivityChart({ data }: { data: PromotionActivityPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const gradId = useId();

  const maxImp = Math.max(10, ...data.map((d) => d.impressions));
  const stepX = data.length > 1 ? CHART_PLOT_W / (data.length - 1) : CHART_PLOT_W / 2;

  const impPts = data.map((d, i) => ({
    x: CHART_PADDING.left + (data.length > 1 ? i * stepX : CHART_PLOT_W / 2),
    y: CHART_PADDING.top + CHART_PLOT_H - (d.impressions / maxImp) * CHART_PLOT_H,
  }));

  const impPath = impPts
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const impArea =
    impPts.length > 0
      ? `${impPath} L ${impPts[impPts.length - 1].x.toFixed(1)} ${(CHART_PADDING.top + CHART_PLOT_H).toFixed(1)} L ${impPts[0].x.toFixed(1)} ${(CHART_PADDING.top + CHART_PLOT_H).toFixed(1)} Z`
      : "";

  const maxClicks = Math.max(5, ...data.map((d) => d.clicks));
  const clickPts = data.map((d, i) => ({
    x: CHART_PADDING.left + (data.length > 1 ? i * stepX : CHART_PLOT_W / 2),
    y: CHART_PADDING.top + CHART_PLOT_H - (d.clicks / maxClicks) * (CHART_PLOT_H * 0.72),
  }));
  const clickPath = clickPts
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  const inspected = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <ChartCardShell
      eyebrow="Campaign Telemetry"
      title="Promotion Activity"
      subtitle="Recorded impressions, clicks, and campaign redemptions"
      legend={[
        { label: "Impressions", color: "#C8BDE0" },
        { label: "Clicks", color: "#203B35" },
      ]}
      readout={
        inspected ? (
          <>
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#5D635F]">
              {inspected.label}
            </span>
            <span className="flex flex-wrap items-center gap-3 text-[12px]">
              <span>Active: <strong>{inspected.activePromotions}</strong></span>
              <span>Impressions: <strong>{inspected.impressions}</strong></span>
              <span>Clicks: <strong>{inspected.clicks}</strong></span>
              <span>Redemptions: <strong>{inspected.redemptions}</strong></span>
            </span>
          </>
        ) : (
          <span className="text-[#5D635F]">No promotion telemetry yet</span>
        )
      }
    >
      <ChartGridFrame
        ariaLabel="Promotion activity telemetry chart"
        maxValue={maxImp}
        labels={data.map((d) => d.label)}
        xForIndex={(i) => impPts[i]?.x ?? CHART_PADDING.left}
        defs={
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C8BDE0" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#C8BDE0" stopOpacity="0.05" />
            </linearGradient>
          </defs>
        }
      >
        {impArea ? <path d={impArea} fill={`url(#${gradId})`} /> : null}
        {impPath ? (
          <path
            d={impPath}
            fill="none"
            stroke="#7A639E"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ) : null}
        {clickPath ? (
          <path
            d={clickPath}
            fill="none"
            stroke="#203B35"
            strokeWidth="2"
            strokeDasharray="4 3"
            strokeLinecap="round"
          />
        ) : null}

        {data.map((pt, i) => {
          const pImp = impPts[i];
          const pClk = clickPts[i];
          const isActive = hoveredIdx === i;
          return (
            <g
              key={pt.label}
              {...getBucketA11yProps(
                i,
                `${pt.label}: ${pt.impressions} impressions, ${pt.clicks} clicks, ${pt.redemptions} redemptions`,
                hoveredIdx,
                setHoveredIdx
              )}
            >
              <rect
                x={pImp.x - Math.max(18, stepX / 2)}
                y={CHART_PADDING.top}
                width={Math.max(36, stepX)}
                height={CHART_PLOT_H}
                fill="transparent"
              />
              {isActive ? (
                <line
                  x1={pImp.x}
                  y1={CHART_PADDING.top}
                  x2={pImp.x}
                  y2={CHART_PADDING.top + CHART_PLOT_H}
                  stroke="#7A639E"
                  strokeOpacity="0.3"
                  strokeDasharray="2 2"
                />
              ) : null}
              <circle
                cx={pImp.x}
                cy={pImp.y}
                r={isActive ? 5 : 3.5}
                fill="#7A639E"
                stroke="#FAF8F3"
                strokeWidth="1.6"
              />
              <circle
                cx={pClk.x}
                cy={pClk.y}
                r={isActive ? 4.5 : 3}
                fill="#203B35"
                stroke="#FAF8F3"
                strokeWidth="1.4"
              />
            </g>
          );
        })}
      </ChartGridFrame>
    </ChartCardShell>
  );
}
