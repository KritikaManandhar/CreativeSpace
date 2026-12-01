import {
  type ProfileProjectItem,
  type ProfileServiceItem,
  type ProfilePostItem,
} from "@/data/mockProfiles";

export type BookingStatus = "Pending" | "Confirmed" | "Completed" | "Declined";

export interface DashboardBookingItem {
  id: string;
  clientName: string;
  clientHandle: string;
  clientRole: string;
  clientInitials: string;
  clientAvatarTone: string;
  clientAvatarAccent: string;
  clientAvatarUrl?: string | null;
  serviceId: string;
  serviceTitle: string;
  serviceCategory: string;
  status: BookingStatus;
  dateRequested: string;
  scheduledDate: string;
  timeSlot: string;
  priceAmount: number;
  currency: string;
  clientNote: string;
  deliverables: string[];
  sessionFormat: string;
}

export type IdeaStage =
  | "Spark"
  | "Concept & Moodboard"
  | "Active Production"
  | "Review & Polish"
  | "Completed";

export interface DashboardIdeaCollaborator {
  name: string;
  username: string;
  initials: string;
  tone: string;
  accent: string;
  role: string;
}

export interface DashboardIdeaItem {
  id: string;
  title: string;
  spark: string;
  discipline: string;
  stage: IdeaStage;
  stageProgress: number; // 0 - 100
  role: "Owner" | "Collaborator";
  leadName: string;
  leadUsername: string;
  collaborators: DashboardIdeaCollaborator[];
  tags: string[];
  lastUpdate: string;
  nextMilestone: string;
  openRolesNeeded?: string[];
}

export type ActivityCategory =
  | "booking"
  | "project"
  | "service"
  | "idea"
  | "collaboration"
  | "post"
  | "comment";

export interface DashboardActivityItem {
  id: string;
  category: ActivityCategory;
  title: string;
  description: string;
  timestamp: string;
  actorName: string;
  actorHandle: string;
  actorInitials: string;
  actorTone: string;
  actorAccent: string;
  targetSection: "projects" | "services" | "bookings" | "posts" | "ideas";
  unread?: boolean;
}

export const INITIAL_DASHBOARD_BOOKINGS: DashboardBookingItem[] = [];

export const INITIAL_DASHBOARD_IDEAS: DashboardIdeaItem[] = [];

export const INITIAL_DASHBOARD_ACTIVITY: DashboardActivityItem[] = [];

export const INITIAL_DASHBOARD_PROJECTS: ProfileProjectItem[] = [];

export const INITIAL_DASHBOARD_SERVICES: ProfileServiceItem[] = [];

export const INITIAL_DASHBOARD_POSTS: ProfilePostItem[] = [];
