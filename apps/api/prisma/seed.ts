import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: { email: "demo@example.com" },
    update: {},
    create: {
      email: "demo@example.com",
      passwordHash: await bcrypt.hash("demo-password-123", 12)
    }
  });

  await prisma.company.upsert({
    where: { ticker: "NVDA" },
    update: { ownerId: user.id },
    create: {
      ticker: "NVDA",
      name: "NVIDIA Corporation",
      industry: "Semiconductors",
      ownerId: user.id
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
