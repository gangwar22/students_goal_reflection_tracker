const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
<<<<<<< HEAD
const { PrismaClient } = require("@reflectai/prisma");
=======
const { PrismaClient } = require("../node_modules/@reflectai/prisma");
>>>>>>> 5a6d525 (Add the changes in admin dashbaord mentor dashboard)
const bcrypt = require("bcryptjs");

if (process.env.NODE_ENV === "production") {
  throw new Error("The demo seed is disabled in production.");
}

const prisma = new PrismaClient();

async function main() {
  console.log("Ensuring default system settings and admin account...");

  const existingSettings = await prisma.systemSetting.findFirst();
  if (!existingSettings) {
    await prisma.systemSetting.create({
      data: {
        minWeeklyGoals: 3,
        maxWeeklyGoals: 10,
        lockTime: "Monday 23:59",
        reminderTime: "20:00",
        scoreThresholdAchieved: 80,
        scoreThresholdPartial: 40,
        promptVersion: "v1.2",
        aiProvider: "auto",
        leaderboardEnabled: true,
      },
    });
  }

  const existingAdmin = await prisma.user.findUnique({
    where: { email: "admin@tracker.com" },
  });

  const hashedAdminPassword = await bcrypt.hash("Admin@123", 10);

  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        name: "Program Director Admin",
        email: "admin@tracker.com",
        passwordHash: hashedAdminPassword,
        role: "admin",
        isActive: true,
        timezone: "Asia/Kolkata",
      },
    });
    console.log("Created Admin account: admin@tracker.com");
  } else {
    await prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        passwordHash: hashedAdminPassword,
        role: "admin",
        isActive: true,
      },
    });
    console.log("Updated Admin account password: admin@tracker.com");
  }

  console.log("Seed complete (no dummy data created).");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
