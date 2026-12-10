import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiSuccess, apiError, handleApiError } from "@/lib/api-response";
import { CreateServiceSchema } from "@/lib/validations/service";
import {
  USER_PUBLIC_SELECT,
  parseDurationFromLabel,
  serializeService,
  toMinorUnits,
} from "@/lib/booking-backend";

export const dynamic = "force-dynamic";

/**
 * GET /api/services
 * Lists services.
 * - mine=true: lists all services belonging to the authenticated user (published & paused/draft).
 * - Otherwise: lists published services (`isActive: true`), optionally filtered by `creatorId`, `username`, `category`, `q`.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);

    const mine = searchParams.get("mine") === "true";
    const creatorId = searchParams.get("creatorId")?.trim();
    const username = searchParams.get("username")?.trim();
    const category = searchParams.get("category")?.trim();
    const query = searchParams.get("q")?.trim();
    const includeUnpublished = searchParams.get("includeUnpublished") === "true";

    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CreatorServiceWhereInput = {};

    if (mine) {
      if (!user) {
        return apiError("UNAUTHORIZED", "Authentication required to view your services", 401);
      }
      where.creatorId = user.id;
    } else {
      if (creatorId) {
        where.creatorId = creatorId;
      }
      if (username) {
        where.creator = { username: { equals: username, mode: "insensitive" } };
      }

      const viewingOwnById = Boolean(user && creatorId && creatorId === user.id);
      const viewingOwnByUsername = Boolean(
        user && username && username.toLowerCase() === user.username.toLowerCase()
      );
      if (!(includeUnpublished && (viewingOwnById || viewingOwnByUsername))) {
        where.isActive = true;
        where.isRemoved = false;
      }
    }

    if (category && category !== "All") {
      where.category = { equals: category, mode: "insensitive" };
    }

    if (query) {
      where.OR = [
        { title: { contains: query, mode: "insensitive" } },
        { shortDescription: { contains: query, mode: "insensitive" } },
        { description: { contains: query, mode: "insensitive" } },
        { category: { contains: query, mode: "insensitive" } },
      ];
    }

    const [total, services] = await Promise.all([
      prisma.creatorService.count({ where }),
      prisma.creatorService.findMany({
        where,
        include: {
          creator: { select: USER_PUBLIC_SELECT },
        },
        orderBy: [{ updatedAt: "desc" }],
        skip,
        take: limit,
      }),
    ]);

    return apiSuccess({
      services: services.map(serializeService),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * POST /api/services
 * Any authenticated user (unified USER account) can create and publish a creative service.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return apiError("UNAUTHORIZED", "Authentication required to create a service", 401);
    }

    const body = await req.json();
    const parsed = CreateServiceSchema.parse(body);

    const descriptionText = (
      parsed.fullDescription ||
      parsed.description ||
      parsed.shortDescription ||
      ""
    ).trim();

    const durationMinutes = parseDurationFromLabel(
      parsed.estimatedDuration,
      parsed.durationMinutes
    );

    const priceInMinorUnits = toMinorUnits(
      parsed.priceAmount,
      parsed.priceInMinorUnits
    );

    const isActive =
      typeof parsed.isPublished === "boolean"
        ? parsed.isPublished
        : typeof parsed.isActive === "boolean"
        ? parsed.isActive
        : parsed.availabilityStatus !== "Paused";

    const created = await prisma.creatorService.create({
      data: {
        creatorId: user.id,
        title: parsed.title,
        category: parsed.category,
        shortDescription:
          parsed.shortDescription?.trim() || descriptionText.slice(0, 180),
        description: descriptionText,
        coverUrl: parsed.coverUrl || null,
        coverAlt: parsed.coverAlt || parsed.title,
        pricingModel: parsed.pricingModel,
        durationMinutes,
        estimatedDuration:
          parsed.estimatedDuration || `${durationMinutes} mins`,
        priceInMinorUnits,
        currency: parsed.currency.toUpperCase(),
        bufferMinutes: parsed.bufferMinutes,
        minNoticeHours: parsed.minNoticeHours,
        maxAdvanceDays: parsed.maxAdvanceDays,
        availabilityStatus: parsed.availabilityStatus,
        availabilityDetail: parsed.availabilityDetail || null,
        sessionFormat: parsed.sessionFormat,
        revisionsIncluded: parsed.revisionsIncluded,
        deliverables: parsed.deliverables,
        availabilitySlots: parsed.availabilitySlots,
        isActive,
        publishedAt: isActive ? new Date() : null,
      },
      include: {
        creator: { select: USER_PUBLIC_SELECT },
      },
    });

    return apiSuccess({ service: serializeService(created) }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
