"use client";

import { useMemo, useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  formatServicePrice,
  type ProfileServiceItem,
} from "@/data/mockProfiles";
import { PromoteContentModal } from "@/components/promotions/PromoteContentModal";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


export interface MyServicesSectionProps {
  services: ProfileServiceItem[];
  username?: string;
  onCreateService: () => void;
  onTogglePublication?: (serviceId: string, nextPublished: boolean) => void;
  onDeleteService?: (serviceId: string) => void;
  onEditService?: (service: ProfileServiceItem) => void;
}

type ServiceFilter = "all" | "published" | "draft";

export function MyServicesSection({
  services,
  onCreateService,
  onTogglePublication,
  onDeleteService,
  onEditService,
}: MyServicesSectionProps) {
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [brokenCoverUrls, setBrokenCoverUrls] = useState<Record<string, string>>({});
  const [promotingService, setPromotingService] = useState<ProfileServiceItem | null>(null);

  const counts = useMemo(() => {
    const published = services.filter((s) => s.isPublished).length;
    return {
      all: services.length,
      published,
      draft: services.length - published,
    };
  }, [services]);

  const filteredServices = useMemo(() => {
    if (filter === "published") return services.filter((s) => s.isPublished);
    if (filter === "draft") return services.filter((s) => !s.isPublished);
    return services;
  }, [services, filter]);

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#203B35]/10 pb-3.5">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-xl sm:text-2xl font-normal tracking-tight text-[#203B35]">
              My Services
            </h2>
            <span className="inline-flex items-center rounded-full bg-[#EFECE2] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#203B35]">
              {counts.all}
            </span>
          </div>
          <p className="mt-0.5 text-xs sm:text-[13px] text-[#5D635F]">
            Publish commissionable offerings, adjust rates and scope, or keep drafts tucked away until ready.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateService}
          className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-[#203B35] px-4 py-2 text-xs font-semibold text-[#FAF8F3] hover:bg-[#162A26] transition-colors shadow-sm"
        >
          <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
          <span>New Service</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {(
          [
            { id: "all", label: "All", count: counts.all },
            { id: "published", label: "Published", count: counts.published },
            { id: "draft", label: "Drafts", count: counts.draft },
          ] as const
        ).map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                isActive
                  ? "bg-[#203B35] text-[#FAF8F3] shadow-sm"
                  : "bg-[#EFECE2]/70 text-[#203B35]/80 hover:bg-[#EFECE2] hover:text-[#203B35]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[10px] rounded-full px-1.5 py-0.2 ${
                  isActive
                    ? "bg-[#FAF8F3]/20 text-[#FAF8F3]"
                    : "bg-[#203B35]/10 text-[#203B35]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredServices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#203B35]/20 bg-[#FAF8F3] p-10 text-center">
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full border border-[#203B35]/10 bg-[#EFECE2]">
            <Briefcase className="h-5 w-5 text-[#203B35]" />
          </div>
          <h3 className="font-serif text-xl text-[#203B35]">
            {filter === "all"
              ? "No services published yet"
              : filter === "published"
              ? "No published services yet"
              : "No service drafts"}
          </h3>
          <p className="mt-1.5 text-xs text-[#5D635F] max-w-md mx-auto leading-relaxed">
            {filter === "all"
              ? "Create your first commissionable service with transparent pricing and deliverables so other creators can send booking requests."
              : filter === "published"
              ? "Publish a draft service or create a new offering to make it bookable on your profile."
              : "All of your services are currently live on your profile."}
          </p>
          {filter === "all" && (
            <button
              type="button"
              onClick={onCreateService}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#203B35] px-5 py-2 text-xs font-medium text-[#FAF8F3] hover:bg-[#162A26] transition-colors"
            >
              <Plus className="h-3.5 w-3.5 text-[#9DB5A5]" />
              <span>Create First Service</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredServices.map((service) => {
            const isLive = service.isPublished;
            const trimmedCover = (service.coverUrl || "").trim();
            const hasCover = Boolean(
              trimmedCover && brokenCoverUrls[service.id] !== trimmedCover
            );
            const deliverables = Array.isArray(service.deliverables)
              ? service.deliverables
              : [];
            const shownDeliverables = deliverables.slice(0, 2);
            const extraDeliverables = deliverables.length - shownDeliverables.length;

            const availabilityDotClass =
              service.availabilityStatus === "Available"
                ? "bg-emerald-500"
                : service.availabilityStatus === "Limited Slots"
                ? "bg-amber-500"
                : "bg-slate-400";

            return (
              <article
                key={service.id}
                className={`group relative flex flex-col justify-between rounded-2xl border overflow-hidden shadow-sm transition-all ${
                  isLive
                    ? "border-[#203B35]/12 bg-[#FAF8F3] hover:border-[#203B35]/30 hover:shadow-md"
                    : "border-dashed border-[#203B35]/25 bg-[#F6F3EB]/75 hover:border-[#203B35]/40"
                }`}
              >
                {/* Cover Image Header */}
                <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-[#203B35]/10 bg-[#EFECE2]">
                  {hasCover ? (
                    <img
                      src={trimmedCover}
                      alt={service.coverAlt || service.title}
                      onError={() =>
                        setBrokenCoverUrls((prev) => ({
                          ...prev,
                          [service.id]: trimmedCover,
                        }))
                      }
                      className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                        isLive ? "" : "opacity-80 saturate-[80%]"
                      }`}
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-end p-3.5"
                      style={{
                        background:
                          "radial-gradient(circle at 82% 20%, rgba(200,189,224,0.34) 0%, transparent 45%), radial-gradient(circle at 18% 82%, rgba(157,181,165,0.34) 0%, transparent 48%), linear-gradient(135deg, #203B35 0%, #2D4A43 60%, #415852 100%)",
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#F6F3EB]/85">
                        <Sparkles className="h-3 w-3 text-[#9DB5A5]" />
                        <span>{service.category}</span>
                      </span>
                    </div>
                  )}

                  {/* Subtle bottom vignette when image is shown */}
                  {hasCover && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/35 via-black/10 to-transparent"
                    />
                  )}

                  {/* Top-left Category Badge */}
                  <span className="absolute top-3 left-3 max-w-[58%] truncate font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#FAF8F3] bg-black/50 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-white/15">
                    {service.category}
                  </span>

                  {/* Top-right Publication Status Pill */}
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm ${
                      isLive
                        ? "border border-[#9DB5A5]/60 bg-[#FAF8F3]/95 text-[#203B35]"
                        : "border border-white/20 bg-black/60 text-[#FAF8F3]"
                    }`}
                  >
                    {isLive ? (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-[#4E9F76]" />
                        <span>Published</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3 text-[#C8BDE0]" />
                        <span>Draft</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Content body */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[#5D635F]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        {isLive ? (
                          <>
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${availabilityDotClass}`}
                            />
                            <span className="text-[#203B35]/80">
                              {service.availabilityStatus}
                            </span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 text-[#5D635F]" />
                            <span>Hidden from profile</span>
                          </>
                        )}
                      </span>
                    </div>

                    <h3 className="font-serif text-lg font-normal text-[#203B35] line-clamp-1 group-hover:text-[#162A26] transition-colors">
                      {service.title}
                    </h3>

                    <p className="mt-1 text-xs text-[#5D635F] line-clamp-2 leading-relaxed">
                      {service.shortDescription || service.fullDescription}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {/* Structured Pricing & Turnaround Strip */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#203B35]/10 bg-[#F6F3EB]/90 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5D635F] truncate">
                          {service.pricingModel}
                        </p>
                        <p className="mt-0.5 font-serif text-lg leading-none text-[#203B35] tabular-nums">
                          {formatServicePrice(service)}
                        </p>
                      </div>

                      <div className="text-right space-y-0.5 shrink-0">
                        {service.estimatedDuration && (
                          <p className="inline-flex items-center justify-end gap-1 text-[11px] font-medium text-[#203B35]">
                            <Clock className="h-3 w-3 text-[#5D635F]" />
                            <span>{service.estimatedDuration}</span>
                          </p>
                        )}
                        {service.revisionsIncluded && (
                          <p className="flex items-center justify-end gap-1 text-[10.5px] text-[#5D635F]">
                            <RefreshCw className="h-2.5 w-2.5 text-[#9DB5A5]" />
                            <span>{service.revisionsIncluded}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Deliverables Strip */}
                    {shownDeliverables.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {shownDeliverables.map((item) => (
                          <span
                            key={item}
                            className="inline-flex items-center gap-1 rounded-md border border-[#203B35]/10 bg-[#EFECE2]/65 px-2 py-0.5 text-[10.5px] text-[#203B35]"
                          >
                            <CheckCircle2 className="h-2.5 w-2.5 text-[#416E5D] shrink-0" />
                            <span className="truncate max-w-[130px]">{item}</span>
                          </span>
                        ))}
                        {extraDeliverables > 0 && (
                          <span className="rounded-md border border-[#203B35]/10 bg-[#FAF8F3] px-1.5 py-0.5 font-mono text-[10px] text-[#5D635F]">
                            +{extraDeliverables}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Bar: Publication Toggle + Edit / Delete */}
                <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-2.5 flex items-center justify-between gap-2 border-t border-[#203B35]/06">
                  <div className="flex items-center gap-2">
                    {onTogglePublication ? (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isLive}
                        aria-label={
                          isLive
                            ? `Unpublish ${service.title}`
                            : `Publish ${service.title}`
                        }
                        onClick={() => onTogglePublication(service.id, !isLive)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                          isLive
                            ? "border-[#203B35] bg-[#203B35]"
                            : "border-[#203B35]/25 bg-[#EFECE2]"
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full transition-transform ${
                            isLive
                              ? "translate-x-4 bg-[#9DB5A5]"
                              : "translate-x-0.5 bg-[#5D635F]"
                          }`}
                        />
                      </button>
                    ) : null}
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5D635F]">
                      {isLive ? (
                        <>
                          <Eye className="h-3 w-3 text-[#416E5D]" />
                          <span className="text-[#203B35]">Live</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3 text-[#5D635F]" />
                          <span>Draft</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {onDeleteService && (
                      <button
                        type="button"
                        onClick={() => onDeleteService(service.id)}
                        title="Delete or archive service"
                        aria-label={`Delete ${service.title}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#203B35]/12 bg-[#FAF8F3] text-[#5D635F] hover:border-[#ae361c]/35 hover:bg-[#ae361c]/8 hover:text-[#ae361c] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {UUID_REGEX.test(service.id) && (
                      <button
                        type="button"
                        onClick={() => setPromotingService(service)}
                        title="Optional: Promote service on Home & Explore via Khalti"
                        className="inline-flex items-center gap-1 rounded-full border border-[#9DB5A5]/60 bg-[#9DB5A5]/20 px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#203B35] hover:text-[#FAF8F3] transition-colors"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Promote</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditService?.(service)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#203B35]/15 bg-[#FAF8F3] px-3 py-1.5 text-[11.5px] font-medium text-[#203B35] hover:bg-[#EFECE2] transition-colors"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {promotingService && (
        <PromoteContentModal
          isOpen={Boolean(promotingService)}
          onClose={() => setPromotingService(null)}
          targetType="Service"
          targetId={promotingService.id}
          targetTitle={promotingService.title}
          isEligible={Boolean(promotingService.isPublished)}
          eligibilityWarning="Publish this service live before promoting it so clients can discover & book it."
        />
      )}
    </div>
  );
}
