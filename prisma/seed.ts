import { PrismaClient, PromotionStatus, PromotionType, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting CreativeSpace database seed...");

  // Seed Core Categories
  console.log("Creating default creative categories...");
  const categories = [
    "Illustration",
    "Photography",
    "Music",
    "Writing",
    "Animation",
    "Video",
    "UI/UX",
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { name: cat },
      create: { name: cat },
      update: {},
    });
  }

  // Seed Primary Platform Administrator
  const adminEmail = "admin@creativespace.com";
  const adminPasswordHash = await bcrypt.hash("cre@t1veSpace", 12);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      username: "admin",
      displayName: "CreativeSpace Admin",
      bio: "Platform Administrator & Moderation Lead",
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      isAdmin: true,
      isSuspended: false,
      disciplines: ["Platform Operations", "Curation", "Trust & Safety"],
    },
    update: {
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      isAdmin: true,
      isSuspended: false,
      suspendedAt: null,
      suspendedReason: null,
    },
  });

  // Ensure emailVerified is populated in PostgreSQL if the column exists
  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "users" SET "emailVerified" = COALESCE("emailVerified", NOW()) WHERE "id" = $1`,
      adminUser.id
    );
  } catch {
    // Ignore if emailVerified column is not present
  }

  // Seed starter promotions if none exist yet
  const existingPromoCount = await prisma.promotion.count();
  if (existingPromoCount === 0) {
    const now = new Date();
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const sixtyDaysLater = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    await prisma.promotion.createMany({
      data: [
        {
          title: "Winter Atelier Spotlight",
          description: "Featured curation boost for independent illustrators and visual storytellers.",
          code: "WINTERATELIER",
          type: PromotionType.FeaturedCreator,
          status: PromotionStatus.Active,
          targetScope: "All Creators",
          placement: "Explore Hero & Showcase",
          impressions: 1840,
          clicks: 312,
          redemptions: 48,
          startsAt: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000),
          endsAt: thirtyDaysLater,
          createdById: adminUser.id,
        },
        {
          title: "First Commission Welcome",
          description: "10% platform fee waiver for first-time creator booking sessions.",
          code: "WELCOME10",
          type: PromotionType.BookingDiscount,
          status: PromotionStatus.Active,
          targetScope: "New Clients & Creators",
          placement: "Services & Bookings",
          discountPct: 10,
          impressions: 960,
          clicks: 184,
          redemptions: 27,
          startsAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
          endsAt: sixtyDaysLater,
          createdById: adminUser.id,
        },
      ],
    });
  }

  // Seed daily promotion stats if empty so time-bucketed telemetry reflects campaign trajectories
  const existingDailyStatCount = await prisma.promotionDailyStat.count();
  if (existingDailyStatCount === 0) {
    const promos = await prisma.promotion.findMany({
      select: { id: true, impressions: true, clicks: true, redemptions: true, startsAt: true },
    });
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const statRows: Array<{
      promotionId: string;
      date: Date;
      impressions: number;
      clicks: number;
      redemptions: number;
    }> = [];

    for (const promo of promos) {
      const daysSinceStart = Math.max(
        7,
        Math.min(
          30,
          Math.ceil((todayUtc.getTime() - new Date(promo.startsAt).getTime()) / (24 * 60 * 60 * 1000)) + 1
        )
      );
      let remImp = promo.impressions;
      let remClk = promo.clicks;
      let remRed = promo.redemptions;
      const weights = Array.from({ length: daysSinceStart }, (_, idx) => {
        // Wave + slight ramp so campaigns show realistic peaks and dips
        return 0.7 + ((idx % 5) * 0.18) + (idx / daysSinceStart) * 0.45;
      });
      const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

      for (let i = 0; i < daysSinceStart; i++) {
        const dayDate = new Date(todayUtc.getTime() - (daysSinceStart - 1 - i) * 24 * 60 * 60 * 1000);
        const isLast = i === daysSinceStart - 1;
        const share = weights[i] / totalWeight;
        const impressions = isLast ? Math.max(0, remImp) : Math.min(remImp, Math.round(promo.impressions * share));
        const clicks = isLast ? Math.max(0, remClk) : Math.min(remClk, Math.round(promo.clicks * share));
        const redemptions = isLast ? Math.max(0, remRed) : Math.min(remRed, Math.round(promo.redemptions * share));
        remImp -= impressions;
        remClk -= clicks;
        remRed -= redemptions;

        statRows.push({
          promotionId: promo.id,
          date: dayDate,
          impressions,
          clicks,
          redemptions,
        });
      }
    }

    if (statRows.length > 0) {
      await prisma.promotionDailyStat.createMany({
        data: statRows,
        skipDuplicates: true,
      });
    }
  }

  // Seed initial admin activity log entry if empty
  const existingAdminActivities = await prisma.adminActivity.count();
  if (existingAdminActivities === 0) {
    await prisma.adminActivity.create({
      data: {
        adminId: adminUser.id,
        action: "ADMIN_CONSOLE_INITIALIZED",
        targetType: "System",
        summary: "Initialized CreativeSpace Admin Console and verified platform policies.",
        metadata: { email: adminEmail },
      },
    });
  }

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Error during seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
