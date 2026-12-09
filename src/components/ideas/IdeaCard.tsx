"use client";

import React from "react";
import Link from "next/link";
import { Users, Sparkles, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ReportCreatorButton } from "@/components/reports/ReportProfileModal";

export interface IdeaCardRole {
  id: string;
  title: string;
  quantityNeeded: number;
  acceptedCount: number;
  compensationType: "Fixed" | "Negotiable" | "Unpaid";
  compensationAmount: number | null;
  compensationCurrency: string;
  compensationRateType: "PerPerson" | "Total";
  skills?: string[];
}

export interface IdeaCardData {
  id: string;
  title: string;
  description: string;
  category: string;
  coverImage?: string | null;
  status: "Draft" | "Recruiting" | "InProgress" | "Completed" | "Archived";
  createdAt: string | Date;
  owner: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
  };
  roles: IdeaCardRole[];
  totalRolesNeeded?: number;
  totalParticipantsCount?: number;
}

interface IdeaCardProps {
  idea: IdeaCardData;
}

export function IdeaCard({ idea }: IdeaCardProps) {
  const totalNeeded = idea.roles.reduce((acc, r) => acc + r.quantityNeeded, 0);
  const totalAccepted = idea.roles.reduce((acc, r) => acc + r.acceptedCount, 0);

  const renderStatusBadge = () => {
    switch (idea.status) {
      case "Recruiting":
        return (
          <Badge variant="sage" size="sm" dot>
            Recruiting
          </Badge>
        );
      case "InProgress":
        return (
          <Badge variant="lavender" size="sm" dot>
            In Progress
          </Badge>
        );
      case "Completed":
        return (
          <Badge variant="forest" size="sm">
            Completed
          </Badge>
        );
      case "Draft":
        return (
          <Badge variant="draft" size="sm" dot>
            Draft
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" size="sm">
            {idea.status}
          </Badge>
        );
    }
  };

  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#203B35]/12 bg-[#FAF8F3] shadow-[0_2px_8px_rgba(32,59,53,0.04)] hover:border-[#203B35]/25 hover:shadow-[0_12px_32px_-12px_rgba(32,59,53,0.12)] transition-all duration-300">
      {/* Top Media / Banner */}
      <div className="relative h-48 w-full overflow-hidden bg-[#EFECE2]">
        {idea.coverImage ? (
          <img
            src={idea.coverImage}
            alt={idea.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center">
            <Sparkles className="h-10 w-10 text-[#203B35]/25 mb-2" />
          </div>
        )}

        {/* Status Badge & Category */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          {renderStatusBadge()}
          <span className="inline-flex items-center rounded-full bg-[#FAF8F3]/95 backdrop-blur-sm px-2.5 py-0.5 text-[11px] font-medium text-[#203B35] border border-[#203B35]/12">
            {idea.category}
          </span>
        </div>
      </div>

      {/* Content Section */}
      <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
        <div className="space-y-2">
          <Link href={`/ideas/${idea.id}`} className="block">
            <h3 className="font-serif text-lg font-medium text-[#203B35] group-hover:text-[#162A26] transition-colors line-clamp-1">
              {idea.title}
            </h3>
          </Link>
          <p className="text-[13px] leading-relaxed text-[#282B2A]/75 line-clamp-2">
            {idea.description}
          </p>
        </div>

        {/* Roles & Compensation Preview */}
        <div className="space-y-2.5 pt-2 border-t border-[#203B35]/08">
          <div className="flex items-center justify-between text-xs text-[#5D635F]">
            <span className="font-medium flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[#203B35]" />
              Roles Needed ({idea.roles.length})
            </span>
            <span className="font-mono text-[11px] text-[#203B35]">
              {totalAccepted} / {totalNeeded} creators
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-hidden">
            {idea.roles.slice(0, 3).map((role) => (
              <span
                key={role.id}
                className="inline-flex items-center gap-1 rounded-full bg-[#EFECE2] border border-[#203B35]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#203B35]"
              >
                <span>{role.title}</span>
                <span className="text-[10px] text-[#5D635F]">
                  • {role.compensationType === "Fixed" && role.compensationAmount
                    ? `${role.compensationCurrency} ${role.compensationAmount.toLocaleString()}`
                    : role.compensationType}
                </span>
              </span>
            ))}
            {idea.roles.length > 3 && (
              <span className="inline-flex items-center rounded-full bg-[#FAF8F3] border border-[#203B35]/15 px-2 py-0.5 text-[10.5px] text-[#5D635F]">
                +{idea.roles.length - 3} more
              </span>
            )}
          </div>
        </div>

        {/* Card Footer: Creator info and CTA */}
        <div className="flex items-center justify-between pt-3 border-t border-[#203B35]/08">
          <div className="flex items-center gap-2">
            {idea.owner.avatarUrl ? (
              <img
                src={idea.owner.avatarUrl}
                alt={idea.owner.displayName || idea.owner.username}
                className="h-6 w-6 rounded-full object-cover border border-[#203B35]/15"
              />
            ) : (
              <div className="h-6 w-6 rounded-full bg-[#203B35] flex items-center justify-center text-[10px] font-semibold text-[#F6F3EB]">
                {(idea.owner.displayName || idea.owner.username).charAt(0).toUpperCase()}
              </div>
            )}
            <span className="text-xs font-medium text-[#203B35] truncate max-w-[120px]">
              {idea.owner.displayName || idea.owner.username}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ReportCreatorButton
              creatorId={idea.owner.id}
              creatorUsername={idea.owner.username}
              creatorDisplayName={idea.owner.displayName || idea.owner.username}
              sourceContext={`Idea card: ${idea.title}`}
            />
            <Link
              href={`/ideas/${idea.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/20 bg-[#FAF8F3] px-3.5 py-1 text-xs font-medium text-[#203B35] hover:bg-[#EFECE2] hover:border-[#203B35] transition-all"
            >
              <span>Explore</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
