"use client";

import React, { useMemo, useState } from "react";
import { Briefcase } from "lucide-react";
import {
  type ProfilePerspective,
  type ProfileServiceItem,
} from "@/data/mockProfiles";
import { ProfileServiceCard, getAvailabilityStyle } from "./ProfileServiceCard";

export { getAvailabilityStyle };

interface ProfileServicesTabProps {
  services: ProfileServiceItem[];
  perspective: ProfilePerspective;
  ownerId?: string;
  ownerUsername?: string;
  ownerDisplayName: string;
  canReport?: boolean;
  onSelectService: (service: ProfileServiceItem, initialMode?: "details" | "booking") => void;
}

export function ProfileServicesTab({
  services,
  perspective,
  ownerId,
  ownerUsername,
  ownerDisplayName,
  canReport = false,
  onSelectService,
}: ProfileServicesTabProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  // Never display unpublished/draft services on Profile page
  const visibleServices = useMemo(() => {
    return services.filter((s) => s.isPublished);
  }, [services]);

  const categories = useMemo(() => {
    const set = new Set<string>(visibleServices.map((s) => s.category));
    return ["All", ...Array.from(set)];
  }, [visibleServices]);

  const activeFilter = categories.includes(categoryFilter) ? categoryFilter : "All";

  const filteredServices = useMemo(() => {
    if (activeFilter === "All") return visibleServices;
    return visibleServices.filter((s) => s.category === activeFilter);
  }, [visibleServices, activeFilter]);

  return (
    <div
      id="panel-services"
      role="tabpanel"
      aria-labelledby="tab-services"
      className="mt-7 space-y-6"
    >
      {/* Category Filter Strip + Owner Visibility Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
          aria-label="Filter services by category"
        >
          {categories.map((cat) => {
            const active = activeFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 ${
                  active
                    ? "bg-[#203B35] text-[#F6F3EB] font-medium"
                    : "border border-[#203B35]/15 bg-[#FAF8F3] text-[#282B2A]/80 hover:border-[#203B35]/30 hover:text-[#203B35]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>


      </div>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="rounded-2xl border border-[#203B35]/15 bg-[#FAF8F3] px-6 py-14 text-center">
          <Briefcase className="h-5 w-5 text-[#9DB5A5] mx-auto mb-3" />
          <p className="font-serif text-2xl text-[#203B35]">
            No published services available right now
          </p>
          <p className="mt-2 text-[14px] text-[#5D635F] max-w-md mx-auto">
            {ownerDisplayName} does not have active offerings listed in this category yet.
          </p>
          {activeFilter !== "All" && (
            <button
              type="button"
              onClick={() => setCategoryFilter("All")}
              className="mt-5 rounded-full bg-[#203B35] px-5 py-2 text-[13px] font-medium text-[#F6F3EB] hover:bg-[#162A26] transition-colors"
            >
              Show All Services
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {filteredServices.map((service) => (
            <ProfileServiceCard
              key={service.id}
              service={service}
              ownerId={ownerId}
              ownerUsername={ownerUsername}
              ownerDisplayName={ownerDisplayName}
              canReport={canReport}
              onSelectService={onSelectService}
            />
          ))}
        </div>
      )}
    </div>
  );
}
