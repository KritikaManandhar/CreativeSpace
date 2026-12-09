import { ReportStatus, ReportTargetType, UserRole } from "@prisma/client";
import { z } from "zod";
import { apiError } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";

export const CreateReportSchema = z.object({
  targetType: z.nativeEnum(ReportTargetType).default(ReportTargetType.User),
  targetId: z.string().uuid("Invalid target ID").optional(),
  targetUsername: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().max(120).optional(),
  reason: z
    .string()
    .trim()
    .min(5, "Please provide a reason of at least 5 characters")
    .max(1000, "Reason must be 1000 characters or fewer"),
  sourceContext: z.string().trim().max(200).optional(),
});

export type CreateReportInput = z.infer<typeof CreateReportSchema>;

function formatStoredReason(input: CreateReportInput): string {
  const parts: string[] = [];
  if (input.category) {
    parts.push(`[${input.category}]`);
  }
  parts.push(input.reason);
  if (input.sourceContext) {
    parts.push(`(Source: ${input.sourceContext})`);
  }
  return parts.join(" ").slice(0, 1000);
}

export async function createModerationReport(
  reporterId: string,
  rawBody: unknown
) {
  const parsed = CreateReportSchema.parse(rawBody);

  let resolvedTargetId = parsed.targetId;

  if (parsed.targetType === ReportTargetType.User) {
    const normalizedUsername = parsed.targetUsername
      ?.trim()
      .replace(/^@+/, "")
      .toLowerCase();

    const targetUser = resolvedTargetId
      ? await prisma.user.findUnique({
          where: { id: resolvedTargetId },
          select: { id: true, role: true, isAdmin: true },
        })
      : normalizedUsername
      ? await prisma.user.findUnique({
          where: { username: normalizedUsername },
          select: { id: true, role: true, isAdmin: true },
        })
      : null;

    if (!resolvedTargetId && !normalizedUsername) {
      return {
        error: apiError(
          "VALIDATION_ERROR",
          "Creator ID or username is required to report a profile",
          400
        ),
      };
    }

    if (!targetUser) {
      return {
        error: apiError("NOT_FOUND", "Creator profile not found", 404),
      };
    }

    if (targetUser.id === reporterId) {
      return {
        error: apiError(
          "VALIDATION_ERROR",
          "You cannot report your own profile",
          400
        ),
      };
    }

    if (targetUser.role === UserRole.ADMIN || targetUser.isAdmin) {
      return {
        error: apiError(
          "VALIDATION_ERROR",
          "Administrator accounts cannot be reported",
          400
        ),
      };
    }

    resolvedTargetId = targetUser.id;
  } else if (!resolvedTargetId) {
    return {
      error: apiError("VALIDATION_ERROR", "Target ID is required", 400),
    };
  }

  const report = await prisma.report.create({
    data: {
      reporterId,
      targetType: parsed.targetType,
      targetId: resolvedTargetId,
      reason: formatStoredReason(parsed),
      status: ReportStatus.Open,
    },
  });

  return { report };
}
