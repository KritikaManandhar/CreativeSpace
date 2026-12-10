import { parseApiResponse } from "./api-client";

export interface AdminCategoryCount {
  category: string;
  count: number;
}

export interface AdminStatsData {
  totalUsers: number;
  totalProjects: number;
  totalAssets: number;
  totalVersions: number;
  totalComments: number;
  totalLikes: number;
  pendingReports: number;
  totalStorageBytes: number;
  totalStorageMB: number;
  projectsByCategory: AdminCategoryCount[];
}

export type ModerationReportStatus = "Open" | "Resolved" | "Dismissed";

export interface AdminReportRecord {
  id: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: ModerationReportStatus;
  resolutionNote?: string | null;
  resolvedById?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  targetTitle?: string | null;
  targetSubtitle?: string | null;
  targetHref?: string | null;
  reporter?: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
  } | null;
}

export interface AdminCategoryRecord {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
  usageCount?: {
    ideas: number;
    projects: number;
    services: number;
    total: number;
  };
}

export type AdminContentType = "Idea" | "Project" | "Service";
export type AdminContentVisibility = "Public" | "Private" | "CollaboratorsOnly";

export interface AdminContentItem {
  id: string;
  contentType: AdminContentType;
  title: string;
  description?: string | null;
  category: string;
  coverImage?: string | null;
  visibility: AdminContentVisibility;
  status: string;
  isRemoved: boolean;
  removedAt?: string | null;
  removedReason?: string | null;
  removedById?: string | null;
  restoredAt?: string | null;
  createdAt: string;
  publishedAt?: string | null;
  updatedAt: string;
  owner: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
    avatarUrl?: string | null;
    isSuspended: boolean;
  };
  publicHref: string;
  openReportsCount: number;
  totalReportsCount: number;
  metrics: {
    primaryLabel: string;
    primaryValue: number | string;
    secondaryLabel: string;
    secondaryValue: number | string;
  };
}

export interface AdminContentSummary {
  totalIdeas: number;
  activeIdeas: number;
  removedIdeas: number;
  totalProjects: number;
  publicProjects: number;
  removedProjects: number;
  totalServices: number;
  activeServices: number;
  removedServices: number;
  totalRemoved: number;
  openContentReports: number;
}

export interface AdminContentDetailPayload {
  item: AdminContentItem & {
    objectives?: string | null;
    guidelines?: string | null;
    owner: AdminContentItem["owner"] & { createdAt?: string };
    details?: Record<string, any>;
  };
  reports: AdminReportRecord[];
  moderationHistory: AdminActivityRecord[];
}

export interface AdminDashboardSnapshot {
  stats: AdminStatsData;
  reports: AdminReportRecord[];
  categories: AdminCategoryRecord[];
}

export interface AdminOverviewDeltas {
  bucketLabel: string;
  prevBucketLabel: string | null;
  newUsers: number;
  prevNewUsers: number;
  newContent: number;
  prevNewContent: number;
  newIdeas: number;
  newProjects: number;
  newServices: number;
  newBookings: number;
  prevNewBookings: number;
  completedBookings: number;
  prevCompletedBookings: number;
  promoImpressions: number;
  prevPromoImpressions: number;
  promoRedemptions: number;
  prevPromoRedemptions: number;
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  standingActiveUsers: number;
  activeUsers7d: number;
  activeUsers30d: number;
  suspendedUsers: number;
  recentUsersCount: number;
  newUsersLast30Days: number;
  totalIdeas: number;
  totalProjects: number;
  totalServices: number;
  activeServices: number;
  totalBookings: number;
  activeBookings: number;
  completedBookings: number;
  closedBookings: number;
  pendingReports: number;
  resolvedReports: number;
  dismissedReports: number;
  totalReports: number;
  activePromotions: number;
  totalPromotions: number;
  totalCategories: number;
  totalAssets: number;
  totalStorageMB: number;
  deltas: AdminOverviewDeltas;
}

export interface UserGrowthPoint {
  label: string;
  newUsers: number;
  totalUsers: number;
  activeUsers: number;
}

export interface ContentGrowthPoint {
  label: string;
  ideas: number;
  projects: number;
  services: number;
  total: number;
}

export interface BookingActivityPoint {
  label: string;
  total: number;
  active: number;
  completed: number;
  other: number;
}

export interface PromotionActivityPoint {
  label: string;
  activePromotions: number;
  impressions: number;
  clicks: number;
  redemptions: number;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  role: "USER" | "ADMIN" | "CREATOR" | "VIEWER";
  isSuspended: boolean;
  suspendedAt?: string | null;
  suspendedReason?: string | null;
  disciplines?: unknown;
  lastActiveAt?: string | null;
  createdAt: string;
  openReportsCount?: number;
  totalReportsCount?: number;
  moderationHistoryCount?: number;
  _count?: {
    createdProjects: number;
    createdIdeas: number;
    createdPosts?: number;
    creatorServices: number;
    bookingsAsClient: number;
    bookingsAsCreator: number;
  };
}

export interface AdminUsersSummary {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  recentUsers: number;
  reportedUsers?: number;
  openReportedUsers?: number;
  filteredCount?: number;
}

export interface AdminUserPortfolioProjectItem {
  id: string;
  featured: boolean;
  displayOrder: number;
  project: {
    id: string;
    title: string;
    description?: string | null;
    category: string;
    status: string;
    visibility: string;
    createdAt: string;
    _count?: {
      likes: number;
      comments: number;
      versions: number;
    };
  };
}

export interface AdminUserDetailResponse {
  user: AdminUserRecord & {
    bio?: string | null;
    socialLinks?: Record<string, string> | null;
    socialPrivacy?: string;
    timezone?: string;
    isAdmin?: boolean;
    updatedAt?: string;
    _count?: {
      createdProjects: number;
      createdIdeas: number;
      createdPosts: number;
      creatorServices: number;
      bookingsAsClient: number;
      bookingsAsCreator: number;
      followers: number;
      following: number;
      reports: number;
    };
    portfolio?: {
      id: string;
      customSlug?: string | null;
      createdAt: string;
      portfolioProjects: AdminUserPortfolioProjectItem[];
    } | null;
    createdProjects: Array<{
      id: string;
      title: string;
      description?: string | null;
      category: string;
      status: string;
      visibility: string;
      createdAt: string;
      _count?: {
        likes: number;
        comments: number;
        versions: number;
      };
    }>;
    creatorServices: Array<{
      id: string;
      title: string;
      category: string;
      shortDescription?: string | null;
      pricingModel: string;
      durationMinutes: number;
      priceInMinorUnits: number;
      currency: string;
      availabilityStatus: string;
      isActive: boolean;
      createdAt: string;
    }>;
  };
  reportsAgainst: AdminReportRecord[];
  reportsSubmitted: Array<{
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    status: ModerationReportStatus;
    resolutionNote?: string | null;
    resolvedAt?: string | null;
    createdAt: string;
  }>;
  moderationHistory: AdminActivityRecord[];
}

export interface AdminBookingRecord {
  id: string;
  status: string;
  projectTitle?: string | null;
  agreedPriceInMinorUnits: number;
  currency: string;
  durationMinutes?: number;
  scheduledDateLabel?: string | null;
  timeSlotLabel?: string | null;
  requestedStartsAt?: string;
  confirmedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  service?: { id?: string; title: string; category?: string } | null;
  creator?: { id: string; username: string; displayName: string } | null;
  client?: { id: string; username: string; displayName: string } | null;
}

export type PromotionStatusValue =
  | "Draft"
  | "Pending"
  | "Active"
  | "Scheduled"
  | "Paused"
  | "Expired"
  | "Rejected"
  | "Ended";
export type PromotionTypeValue =
  | "FeaturedCreator"
  | "PlatformBanner"
  | "CampaignBoost"
  | "BookingDiscount"
  | "SpotlightChallenge";
export type PromotionTargetTypeValue = "Project" | "Idea" | "Service";
export type PromotionPlacementValue = "Home" | "Explore" | "HomeAndExplore";
export type PromotionPaymentStatusValue =
  | "Pending"
  | "Initiated"
  | "Completed"
  | "Failed"
  | "Expired"
  | "Refunded";

export interface AdminPromotionPackageRecord {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  priceNpr: number;
  currency: string;
  durationDays: number;
  priorityWeight: number;
  defaultPlacement: PromotionPlacementValue;
  supportedContentTypes: PromotionTargetTypeValue[];
  badgeLabel: string;
  features: string[];
  isActive: boolean;
  sortOrder: number;
  _count?: {
    promotions: number;
    payments: number;
  };
}

export interface AdminPromotionPaymentRecord {
  id: string;
  promotionId: string;
  payerId?: string | null;
  packageId?: string | null;
  provider: string;
  pidx?: string | null;
  purchaseOrderId: string;
  transactionId?: string | null;
  amountNpr: number;
  amountPaisa: number;
  status: PromotionPaymentStatusValue;
  paymentUrl?: string | null;
  verifiedByAdminId?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  payer?: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
  } | null;
  package?: {
    id: string;
    name: string;
    priceNpr: number;
    durationDays: number;
  } | null;
  promotion?: {
    id: string;
    title: string;
    status: PromotionStatusValue;
    targetType?: PromotionTargetTypeValue | null;
    targetId?: string | null;
    targetTitle?: string | null;
  } | null;
}

export interface PromotionEligibilityResult {
  eligible: boolean;
  targetTitle: string | null;
  targetHandle: string | null;
  targetHref: string | null;
  checks: Array<{
    key: string;
    label: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface AdminPromotionRecord {
  id: string;
  title: string;
  description?: string | null;
  code?: string | null;
  type: PromotionTypeValue;
  status: PromotionStatusValue;
  targetScope: string;
  placement: string;
  placementScope?: PromotionPlacementValue;
  priorityScore?: number;
  durationDays?: number;
  targetType?: PromotionTargetTypeValue | null;
  targetId?: string | null;
  targetTitle?: string | null;
  targetSlugOrHandle?: string | null;
  eligibilityChecked?: boolean;
  eligibilityNotes?: string | null;
  rejectionReason?: string | null;
  reviewedAt?: string | null;
  isFeaturedPlacement?: boolean;
  discountPct?: number | null;
  impressions: number;
  clicks: number;
  redemptions: number;
  ctr?: number;
  remainingHours?: number | null;
  startsAt: string;
  endsAt?: string | null;
  createdAt: string;
  createdBy?: { id: string; username: string; displayName: string } | null;
  creator?: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
    avatarUrl?: string | null;
    isSuspended?: boolean;
  } | null;
  reviewedBy?: { id: string; username: string; displayName: string } | null;
  package?: {
    id: string;
    slug: string;
    name: string;
    priceNpr: number;
    durationDays: number;
    priorityWeight: number;
    defaultPlacement: PromotionPlacementValue;
    badgeLabel: string;
  } | null;
  latestPayment?: AdminPromotionPaymentRecord | null;
  eligibility?: PromotionEligibilityResult;
}

export interface AdminActivityRecord {
  id: string;
  adminId: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  admin?: {
    id: string;
    username: string;
    displayName: string;
    email?: string | null;
    avatarUrl?: string | null;
  } | null;
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats;
  charts: {
    range: "30d" | "6m";
    userGrowth: UserGrowthPoint[];
    contentGrowth: ContentGrowthPoint[];
    bookingActivity: BookingActivityPoint[];
    promotionActivity: PromotionActivityPoint[];
  };
  users: {
    activeCount: number;
    suspendedCount: number;
    recent: AdminUserRecord[];
    suspended: AdminUserRecord[];
  };
  bookings: {
    active: AdminBookingRecord[];
    completed: AdminBookingRecord[];
  };
  moderation: {
    pendingReports: AdminReportRecord[];
    unresolvedCount: number;
  };
  promotions: {
    active: AdminPromotionRecord[];
    all: AdminPromotionRecord[];
  };
  recentAdminActivities: AdminActivityRecord[];
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardSnapshot> {
  const [statsRes, reportsRes, categoriesRes] = await Promise.all([
    fetch("/api/admin/stats", { cache: "no-store" }),
    fetch("/api/admin/reports", { cache: "no-store" }),
    fetch("/api/admin/categories", { cache: "no-store" }),
  ]);

  const [stats, reports, categories] = await Promise.all([
    parseApiResponse<AdminStatsData>(statsRes, "Failed to load platform stats"),
    parseApiResponse<AdminReportRecord[]>(reportsRes, "Failed to load moderation reports"),
    parseApiResponse<AdminCategoryRecord[]>(categoriesRes, "Failed to load categories"),
  ]);

  return { stats, reports, categories };
}

export async function fetchAdminOverview(
  range: "30d" | "6m" = "6m"
): Promise<AdminOverviewResponse> {
  const res = await fetch(`/api/admin/overview?range=${encodeURIComponent(range)}`, {
    cache: "no-store",
  });
  return parseApiResponse<AdminOverviewResponse>(res, "Failed to load admin overview");
}

export async function fetchAdminUsers(params?: {
  status?: "all" | "active" | "suspended" | "reported" | "recent";
  role?: "all" | "USER" | "ADMIN";
  dateRange?: "all" | "7d" | "30d" | "90d" | "custom";
  registeredFrom?: string;
  registeredTo?: string;
  q?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.role && params.role !== "all") sp.set("role", params.role);
  if (params?.dateRange && params.dateRange !== "all" && params.dateRange !== "custom") {
    sp.set("dateRange", params.dateRange);
  }
  if (params?.registeredFrom) sp.set("registeredFrom", params.registeredFrom);
  if (params?.registeredTo) sp.set("registeredTo", params.registeredTo);
  if (params?.q) sp.set("q", params.q);
  const res = await fetch(`/api/admin/users?${sp.toString()}`, { cache: "no-store" });
  return parseApiResponse<{
    summary: AdminUsersSummary;
    users: AdminUserRecord[];
  }>(res, "Failed to load platform users");
}

export async function fetchAdminUserDetail(userId: string) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    cache: "no-store",
  });
  return parseApiResponse<AdminUserDetailResponse>(res, "Failed to load user details");
}

export async function updateAdminUser(
  userId: string,
  payload: {
    action: "suspend" | "unsuspend" | "set_role";
    reason?: string;
    role?: "USER" | "ADMIN";
  }
) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminUserRecord>(res, "Failed to update user status");
}

export async function deleteAdminUser(userId: string, reason: string) {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  });
  return parseApiResponse<{ deleted: boolean; id: string; username: string; email: string }>(
    res,
    "Failed to permanently delete user"
  );
}

export async function fetchAdminContent(params?: {
  q?: string;
  type?: "ALL" | AdminContentType;
  visibility?: "ALL" | AdminContentVisibility;
  status?: string;
  category?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.q) sp.set("q", params.q);
  if (params?.type && params.type !== "ALL") sp.set("type", params.type);
  if (params?.visibility && params.visibility !== "ALL") sp.set("visibility", params.visibility);
  if (params?.status && params.status !== "ALL") sp.set("status", params.status);
  if (params?.category && params.category !== "ALL") sp.set("category", params.category);

  const res = await fetch(`/api/admin/content?${sp.toString()}`, { cache: "no-store" });
  return parseApiResponse<{
    summary: AdminContentSummary;
    items: AdminContentItem[];
    ideas: any[];
    projects: any[];
    services: any[];
    moderationHistory: AdminActivityRecord[];
  }>(res, "Failed to load platform content");
}

export async function fetchAdminContentDetail(
  type: AdminContentType,
  id: string
): Promise<AdminContentDetailPayload> {
  const res = await fetch(
    `/api/admin/content/${encodeURIComponent(type.toLowerCase())}/${encodeURIComponent(id)}`,
    { cache: "no-store" }
  );
  return parseApiResponse<AdminContentDetailPayload>(res, "Failed to load content details");
}

export async function moderateAdminContent(payload: {
  targetType: AdminContentType;
  targetId: string;
  action: "remove" | "restore";
  reason?: string;
  resolveOpenReports?: boolean;
}) {
  const res = await fetch("/api/admin/content", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<{
    targetType: AdminContentType;
    targetId: string;
    isRemoved: boolean;
  }>(res, payload.action === "remove" ? "Failed to remove content" : "Failed to restore content");
}

export interface AdminPromotionsSummary {
  totalPromotions: number;
  activePromotions: number;
  pendingPromotions: number;
  expiredPromotions: number;
  rejectedPromotions: number;
  totalImpressions: number;
  totalClicks: number;
  totalRedemptions: number;
  averageCtr: number;
  totalRevenueNpr: number;
  completedPaymentsCount: number;
  pendingPaymentsCount: number;
  contentBreakdown: Array<{
    targetType: PromotionTargetTypeValue;
    total: number;
    active: number;
    pending: number;
    impressions: number;
    clicks: number;
    ctr: number;
  }>;
}

export async function fetchAdminPromotions(params?: {
  status?: PromotionStatusValue | "ALL";
  targetType?: PromotionTargetTypeValue | "ALL";
  q?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== "ALL") sp.set("status", params.status);
  if (params?.targetType && params.targetType !== "ALL") sp.set("targetType", params.targetType);
  if (params?.q?.trim()) sp.set("q", params.q.trim());
  const qs = sp.toString();
  const res = await fetch(`/api/admin/promotions${qs ? `?${qs}` : ""}`, {
    cache: "no-store",
  });
  return parseApiResponse<{
    summary: AdminPromotionsSummary;
    packages: AdminPromotionPackageRecord[];
    promotions: AdminPromotionRecord[];
    payments: AdminPromotionPaymentRecord[];
  }>(res, "Failed to load promotions");
}

export async function createAdminPromotion(payload: {
  title: string;
  description?: string | null;
  code?: string | null;
  type: PromotionTypeValue;
  status: PromotionStatusValue;
  targetScope: string;
  placement: string;
  placementScope?: PromotionPlacementValue;
  packageId?: string | null;
  targetType?: PromotionTargetTypeValue | null;
  targetId?: string | null;
  durationDays?: number;
  priorityScore?: number;
  discountPct?: number | null;
  endsAt?: string | null;
}) {
  const res = await fetch("/api/admin/promotions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminPromotionRecord>(res, "Failed to create promotion");
}

export async function updateAdminPromotion(
  id: string,
  payload: {
    action?: "approve" | "reject" | "pause" | "resume" | "expire" | "update";
    status?: PromotionStatusValue;
    title?: string;
    description?: string | null;
    placement?: string;
    placementScope?: PromotionPlacementValue;
    priorityScore?: number;
    isFeaturedPlacement?: boolean;
    targetScope?: string;
    endsAt?: string | null;
    rejectionReason?: string | null;
    eligibilityNotes?: string | null;
  }
) {
  const res = await fetch(`/api/admin/promotions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminPromotionRecord>(res, "Failed to update promotion");
}

export async function deleteAdminPromotion(id: string) {
  const res = await fetch(`/api/admin/promotions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  return parseApiResponse<{ deleted: boolean; id: string }>(res, "Failed to delete promotion");
}

export async function createAdminPromotionPackage(payload: {
  name: string;
  tagline?: string | null;
  description?: string | null;
  priceNpr: number;
  durationDays: number;
  priorityWeight: number;
  defaultPlacement: PromotionPlacementValue;
  supportedContentTypes: PromotionTargetTypeValue[];
  badgeLabel: string;
  features: string[];
  isActive: boolean;
  sortOrder?: number;
}) {
  const res = await fetch("/api/admin/promotions/packages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminPromotionPackageRecord>(res, "Failed to create package");
}

export async function updateAdminPromotionPackage(
  id: string,
  payload: Partial<{
    name: string;
    tagline: string | null;
    description: string | null;
    priceNpr: number;
    durationDays: number;
    priorityWeight: number;
    defaultPlacement: PromotionPlacementValue;
    supportedContentTypes: PromotionTargetTypeValue[];
    badgeLabel: string;
    features: string[];
    isActive: boolean;
    sortOrder: number;
  }>
) {
  const res = await fetch(`/api/admin/promotions/packages/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminPromotionPackageRecord>(res, "Failed to update package");
}

export async function deleteAdminPromotionPackage(id: string) {
  const res = await fetch(`/api/admin/promotions/packages/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  return parseApiResponse<{ deleted?: boolean; archived?: boolean }>(
    res,
    "Failed to delete package"
  );
}

export async function verifyAdminPromotionPayment(paymentId: string) {
  const res = await fetch(
    `/api/admin/promotions/payments/${encodeURIComponent(paymentId)}/verify`,
    {
      method: "POST",
    }
  );
  return parseApiResponse<{
    payment: AdminPromotionPaymentRecord;
    lookup: {
      pidx: string;
      status: string;
      total_amount: number;
      transaction_id?: string | null;
    };
  }>(res, "Failed to verify Khalti payment");
}

export async function fetchAdminReports(status?: ModerationReportStatus) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await fetch(`/api/admin/reports${query}`, { cache: "no-store" });
  return parseApiResponse<AdminReportRecord[]>(res, "Failed to load moderation reports");
}

export async function resolveAdminReport(
  reportId: string,
  status: "Resolved" | "Dismissed" | "Open",
  resolutionNote?: string
): Promise<AdminReportRecord> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, ...(resolutionNote ? { resolutionNote } : {}) }),
  });
  return parseApiResponse<AdminReportRecord>(res, "Failed to update report status");
}

export async function fetchAdminCategories(): Promise<AdminCategoryRecord[]> {
  const res = await fetch("/api/admin/categories", { cache: "no-store" });
  return parseApiResponse<AdminCategoryRecord[]>(res, "Failed to load categories");
}

export async function createAdminCategory(payload: {
  name: string;
  description?: string | null;
  isActive?: boolean;
}): Promise<AdminCategoryRecord> {
  const res = await fetch("/api/admin/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: payload.name.trim(),
      description: payload.description?.trim() || null,
      isActive: payload.isActive ?? true,
    }),
  });
  return parseApiResponse<AdminCategoryRecord>(res, "Failed to create category");
}

export async function updateAdminCategory(
  id: string,
  payload: {
    name?: string;
    description?: string | null;
    isActive?: boolean;
    syncContentCategories?: boolean;
  }
): Promise<AdminCategoryRecord> {
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<AdminCategoryRecord>(res, "Failed to update category");
}

export async function deleteAdminCategory(id: string): Promise<{ deleted: boolean; id: string }> {
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  return parseApiResponse<{ deleted: boolean; id: string }>(res, "Failed to delete category");
}

export interface FetchAdminActivitiesParams {
  limit?: number;
  q?: string;
  action?: string;
  targetType?: string;
  dateRange?: string;
}

export async function fetchAdminActivities(arg: number | FetchAdminActivitiesParams = 50) {
  const params: FetchAdminActivitiesParams = typeof arg === "number" ? { limit: arg } : arg;
  const search = new URLSearchParams();
  search.set("limit", String(params.limit ?? 100));
  if (params.q) search.set("q", params.q);
  if (params.action && params.action !== "ALL") search.set("action", params.action);
  if (params.targetType && params.targetType !== "ALL") {
    search.set("targetType", params.targetType);
  }
  if (params.dateRange && params.dateRange !== "ALL") {
    search.set("dateRange", params.dateRange);
  }
  const res = await fetch(`/api/admin/activity?${search.toString()}`, { cache: "no-store" });
  return parseApiResponse<{
    activities: AdminActivityRecord[];
    filters?: { actions: string[]; targetTypes: string[] };
  }>(res, "Failed to load administrative activity logs");
}
