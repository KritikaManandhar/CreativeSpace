import { PrismaClient } from "@prisma/client";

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
