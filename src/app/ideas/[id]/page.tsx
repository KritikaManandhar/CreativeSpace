import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUserViewIdea } from "@/lib/ideas";
import { AuthenticatedNavbar } from "@/components/navigation/AuthenticatedNavbar";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { IdeaDetailView } from "@/components/ideas/IdeaDetailView";
import {
  IdeaApplicationStatus,
  IdeaInvitationStatus,
  IdeaParticipantStatus,
  IdeaStatus,
} from "@prisma/client";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ view?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const idea = await prisma.idea.findUnique({
    where: { id },
    select: { title: true, description: true },
  });

  if (!idea) {
    return { title: "Idea Not Found | CreativeSpace" };
  }

  return {
    title: `${idea.title} | CreativeSpace Ideas`,
    description: idea.description.slice(0, 160),
  };
}

export default async function IdeaDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const initialViewMode =
    resolvedSearchParams?.view === "workspace" ? ("workspace" as const) : ("opportunity" as const);

  const user = await getCurrentUser();

  const idea = await prisma.idea.findUnique({
    where: { id },
    include: {
      owner: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          bio: true,
        },
      },
      roles: {
        include: {
          participants: {
            where: { status: IdeaParticipantStatus.Active },
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                },
              },
            },
          },
          _count: {
            select: {
              participants: {
                where: { status: IdeaParticipantStatus.Active },
              },
            },
          },
        },
      },
      participants: {
        where: { status: IdeaParticipantStatus.Active },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
            },
          },
          role: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      },
    },
  });

  if (!idea) {
    notFound();
  }

  const isOwner = user?.id === idea.ownerId;
  const isParticipant =
    !!user &&
    idea.participants.some(
      (p) => p.userId === user.id && p.status === IdeaParticipantStatus.Active
    );

  // Draft Ideas are private to owner; Archived Ideas are accessible only to owner and accepted collaborators (DEC-018)
  if (!canUserViewIdea(idea, user?.id, isParticipant)) {
    notFound();
  }
  const isCollaborator = isOwner || isParticipant;
  const effectiveInitialViewMode = isCollaborator ? initialViewMode : ("opportunity" as const);

  let userApplication: any = null;
  let userInvitation: any = null;

  if (user && !isOwner) {
    [userApplication, userInvitation] = await Promise.all([
      prisma.ideaApplication.findFirst({
        where: {
          ideaId: idea.id,
          applicantId: user.id,
        },
        orderBy: { createdAt: "desc" },
        include: {
          role: { select: { id: true, title: true } },
        },
      }),
      prisma.ideaInvitation.findFirst({
        where: {
          ideaId: idea.id,
          inviteeId: user.id,
        },
        orderBy: { createdAt: "desc" },
        include: {
          role: { select: { id: true, title: true } },
          inviter: {
            select: { id: true, username: true, displayName: true },
          },
        },
      }),
    ]);
  }

  let pendingApplicationsCount = 0;
  let pendingInvitationsCount = 0;
  if (isOwner) {
    [pendingApplicationsCount, pendingInvitationsCount] = await Promise.all([
      prisma.ideaApplication.count({
        where: { ideaId: idea.id, status: IdeaApplicationStatus.Pending },
      }),
      prisma.ideaInvitation.count({
        where: { ideaId: idea.id, status: IdeaInvitationStatus.Pending },
      }),
    ]);
  }

  let activityLogs: any[] = [];
  if (isCollaborator) {
    activityLogs = await prisma.ideaActivityLog.findMany({
      where: { ideaId: idea.id },
      include: {
        actor: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
  }

  // Fetch up to 3 related public Recruiting ideas in the same category
  const relatedIdeas = await prisma.idea.findMany({
    where: {
      category: idea.category,
      id: { not: idea.id },
      status: IdeaStatus.Recruiting,
    },
    take: 3,
    orderBy: { createdAt: "desc" },
    include: {
      owner: {
        select: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
        },
      },
      roles: {
        select: {
          id: true,
          title: true,
          quantityNeeded: true,
          compensationType: true,
          compensationAmount: true,
          compensationCurrency: true,
          compensationRateType: true,
          skills: true,
          _count: {
            select: { participants: { where: { status: IdeaParticipantStatus.Active } } },
          },
        },
      },
      _count: {
        select: {
          participants: { where: { status: IdeaParticipantStatus.Active } },
        },
      },
    },
  });

  const formattedRelatedIdeas = relatedIdeas.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    coverImage: r.coverImage,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    owner: r.owner,
    roles: r.roles.map((role) => ({
      id: role.id,
      title: role.title,
      quantityNeeded: role.quantityNeeded,
      acceptedCount: role._count.participants,
      compensationType: role.compensationType,
      compensationAmount: role.compensationAmount ? Number(role.compensationAmount) : null,
      compensationCurrency: role.compensationCurrency,
      compensationRateType: role.compensationRateType,
      skills: Array.isArray(role.skills) ? (role.skills as string[]) : [],
    })),
    totalRolesNeeded: r.roles.reduce((sum, rl) => sum + rl.quantityNeeded, 0),
    totalParticipantsCount: r._count.participants,
  }));

  const formattedIdea = {
    id: idea.id,
    ownerId: idea.ownerId,
    title: idea.title,
    description: idea.description,
    category: idea.category,
    objectives: idea.objectives,
    coverImage: idea.coverImage,
    supportingMedia: idea.supportingMedia,
    guidelines: idea.guidelines,
    status: idea.status,
    createdAt: idea.createdAt.toISOString(),
    updatedAt: idea.updatedAt.toISOString(),
    owner: idea.owner,
    roles: idea.roles.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      responsibilities: r.responsibilities,
      skills: r.skills,
      quantityNeeded: r.quantityNeeded,
      acceptedCount: r._count.participants,
      compensationType: r.compensationType,
      compensationAmount: r.compensationAmount ? Number(r.compensationAmount) : null,
      compensationCurrency: r.compensationCurrency,
      compensationRateType: r.compensationRateType,
      participants: r.participants.map((p) => ({
        id: p.id,
        joinedAt: p.joinedAt.toISOString(),
        user: p.user,
      })),
    })),
    participants: idea.participants.map((p) => ({
      id: p.id,
      userId: p.userId,
      user: p.user,
      role: p.role,
      joinedVia: p.joinedVia,
      joinedAt: p.joinedAt.toISOString(),
    })),
    isOwner,
    isParticipant,
    isCollaborator,
    canAccessMessaging: isCollaborator,
    isMessagingReadOnly:
      idea.status === IdeaStatus.Completed || idea.status === IdeaStatus.Archived,
    userApplication: userApplication
      ? {
          id: userApplication.id,
          roleId: userApplication.roleId,
          roleTitle: userApplication.role.title,
          status: userApplication.status,
          message: userApplication.message,
          proposedAmount: userApplication.proposedAmount
            ? Number(userApplication.proposedAmount)
            : null,
          proposedExplanation: userApplication.proposedExplanation,
          createdAt: userApplication.createdAt.toISOString(),
        }
      : null,
    userInvitation: userInvitation
      ? {
          id: userInvitation.id,
          roleId: userInvitation.roleId,
          roleTitle: userInvitation.role.title,
          status: userInvitation.status,
          message: userInvitation.message,
          inviter: userInvitation.inviter,
          createdAt: userInvitation.createdAt.toISOString(),
        }
      : null,
    counts: {
      pendingApplications: pendingApplicationsCount,
      pendingInvitations: pendingInvitationsCount,
      participants: idea.participants.length,
    },
    activityLogs: activityLogs.map((l) => ({
      id: l.id,
      actionType: l.actionType,
      details: l.details,
      createdAt: l.createdAt.toISOString(),
      actor: l.actor,
    })),
  };

  return (
    <div className="min-h-screen w-full bg-[#FAF8F3] dark:bg-[#0C0B0A] text-[#203B35] dark:text-[#F5F0E8] flex flex-col justify-between overflow-x-clip">
      <AuthenticatedNavbar activeNav="ideas" />
      <main className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-8 lg:px-12 py-8 sm:py-12 flex-1">
        <IdeaDetailView
          idea={formattedIdea}
          relatedIdeas={formattedRelatedIdeas}
          currentUserId={user?.id}
          initialViewMode={effectiveInitialViewMode}
        />
      </main>
      <LandingFooter />
    </div>
  );
}
