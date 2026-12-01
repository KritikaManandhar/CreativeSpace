"use client";

import React, { useState } from "react";
import { CheckCircle2, BarChart2, Lock } from "lucide-react";
import type { PostPollItem } from "@/lib/features/posts";

interface PostPollCardProps {
  poll: PostPollItem;
  postId: string;
  isCreator?: boolean;
  onVote?: (postId: string, optionId: string) => Promise<void> | void;
}

export function PostPollCard({
  poll,
  postId,
  isCreator = false,
  onVote,
}: PostPollCardProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasVoted = Boolean(poll.userVotedOptionId);
  const isClosed = Boolean(poll.closedAt && new Date() > new Date(poll.closedAt));
  const showResults = hasVoted || isCreator || isClosed;

  const handleVote = async (optionId: string) => {
    if (hasVoted || isClosed || isSubmitting) return;
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSelectedOptionId(optionId);
      if (onVote) {
        await onVote(postId, optionId);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit vote");
      setSelectedOptionId(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="my-3.5 rounded-2xl border border-[#203B35]/15 bg-[#F6F3EB]/70 p-4 transition-all">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-[#203B35]" />
          <h4 className="text-[14px] font-semibold text-[#203B35]">
            {poll.question}
          </h4>
        </div>
        {isClosed && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5D635F] bg-[#EFECE2] px-2 py-0.5 rounded-full">
            <Lock className="h-3 w-3" /> Closed
          </span>
        )}
      </div>

      <div className="space-y-2">
        {poll.options.map((option) => {
          const isUserChoice =
            poll.userVotedOptionId === option.id || selectedOptionId === option.id;

          if (showResults) {
            return (
              <div
                key={option.id}
                className={`relative overflow-hidden rounded-xl border p-3 transition-all ${
                  isUserChoice
                    ? "border-[#203B35] bg-[#203B35]/5 ring-1 ring-[#203B35]/30"
                    : "border-[#203B35]/10 bg-white/70"
                }`}
              >
                {/* Progress bar background fill */}
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-500 ${
                    isUserChoice ? "bg-[#9DB5A5]/35" : "bg-[#203B35]/8"
                  }`}
                  style={{ width: `${option.percentage}%` }}
                />

                <div className="relative flex items-center justify-between gap-3 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    {isUserChoice && (
                      <CheckCircle2 className="h-4 w-4 text-[#203B35] shrink-0" />
                    )}
                    <span className="font-medium text-[#203B35] truncate">
                      {option.text}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-xs text-[#5D635F]">
                    <span>{option.voteCount} votes</span>
                    <span className="font-semibold text-[#203B35]">
                      {option.percentage}%
                    </span>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <button
              key={option.id}
              type="button"
              disabled={isSubmitting || isClosed}
              onClick={() => handleVote(option.id)}
              className="w-full text-left rounded-xl border border-[#203B35]/15 bg-white/80 p-3 text-xs sm:text-sm font-medium text-[#203B35] hover:border-[#203B35] hover:bg-[#F6F3EB] active:scale-[0.99] transition-all flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
            >
              <span>{option.text}</span>
              <span className="text-[11px] text-[#5D635F] font-mono opacity-0 group-hover:opacity-100 transition-opacity">
                Vote
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#5D635F] font-mono">
        <span>{poll.totalVotes} total votes</span>
        {hasVoted && <span className="text-[#203B35] font-sans font-medium">✓ You voted</span>}
      </div>

      {errorMessage && (
        <p className="mt-2 text-xs text-rose-600 bg-rose-50 p-2 rounded-lg border border-rose-200">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
