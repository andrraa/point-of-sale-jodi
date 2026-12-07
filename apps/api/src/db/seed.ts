import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { createDb } from "./client.js";
import { categories, customers, storeSettings, users } from "./schema.js";
import { hashPassword } from "../lib/password.js";

config({ path: "../../.env" });

async function seed() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DIRECT_URL or DATABASE_URL must be set in .env");
  }

  const { db, close } = createDb(url);

  try {
    await db
      .insert(storeSettings)
      .values({
        id: 1,
        name: "Toko POS",
        address: "Jl. Contoh No. 1, Jakarta",
        phone: "081234567890",
        receiptPaperWidth: "58mm",
        allowNegativeStock: false,
        receiptFooter: "Terima kasih atas kunjungan Anda",
      })
      .onConflictDoNothing();

    const adminHash = await hashPassword("admin123");
    const cashierHash = await hashPassword("kasir123");

    await db
      .insert(users)
      .values([
        {
          fullName: "Administrator",
          username: "admin",
          passwordHash: adminHash,
          role: "admin",
          isActive: true,
        },
        {
          fullName: "Kasir Utama",
          username: "kasir",
          passwordHash: cashierHash,
          role: "cashier",
          isActive: true,
        },
      ])
      .onConflictDoNothing({ target: users.username });

    await db
      .insert(categories)
      .values([
        { code: "CUST-UMUM", name: "Umum", type: "customer", priceLevel: 1 },
        { code: "CUST-GROSIR", name: "Grosir", type: "customer", priceLevel: 2 },
        { code: "CUST-GUDANG", name: "Gudang", type: "customer", priceLevel: 3 },
      ])
      .onConflictDoNothing({ target: categories.code });

    const [umumCategory] = await db
      .select()
      .from(categories)
      .where(eq(categories.code, "CUST-UMUM"))
      .limit(1);

    if (umumCategory) {
      const [existingWalkIn] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(eq(customers.isWalkIn, true))
        .limit(1);

      if (!existingWalkIn) {
        await db.insert(customers).values({
          categoryId: umumCategory.id,
          name: "Umum",
          isWalkIn: true,
          isActive: true,
        });
      }
    }

    console.log("Seed completed successfully.");
  } finally {
    await close();
  }
}

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
