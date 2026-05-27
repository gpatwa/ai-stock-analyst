import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.company.upsert({
    where: { ticker: "NVDA" },
    update: {},
    create: {
      ticker: "NVDA",
      name: "NVIDIA Corporation",
      industry: "Semiconductors"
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
