import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "cashier"]);
export const categoryTypeEnum = pgEnum("category_type", ["customer", "item", "rack"]);
export const paymentTypeEnum = pgEnum("payment_type", ["cash", "credit"]);
export const saleStatusEnum = pgEnum("sale_status", ["paid", "credit", "cancelled"]);
export const creditStatusEnum = pgEnum("credit_status", ["unpaid", "paid"]);
export const stockDirectionEnum = pgEnum("stock_direction", ["in", "out"]);
export const receiptPaperWidthEnum = pgEnum("receipt_paper_width", ["58mm", "80mm"]);
export const stockLogReferenceEnum = pgEnum("stock_log_reference", [
  "sale",
  "sale_edit",
  "sale_cancel",
  "purchase",
  "purchase_edit",
  "purchase_cancel",
  "stock_taken",
  "manual_adjustment",
  "stock_reset",
]);

export const saleInvoiceSeq = pgSequence("sale_invoice_seq", {
  startWith: 1,
  increment: 1,
});

export const storeSettings = pgTable("store_settings", {
  id: smallint("id").primaryKey().default(1),
  name: varchar("name", { length: 120 }).notNull(),
  address: text("address").notNull().default(""),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  receiptPaperWidth: receiptPaperWidthEnum("receipt_paper_width").notNull().default("58mm"),
  allowNegativeStock: boolean("allow_negative_stock").notNull().default(false),
  receiptFooter: varchar("receipt_footer", { length: 240 }).notNull().default("Terima kasih atas kunjungan Anda"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable("users", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  fullName: varchar("full_name", { length: 120 }).notNull(),
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").notNull().default("cashier"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const sessions = pgTable(
  "sessions",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const regions = pgTable("regions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const categories = pgTable(
  "categories",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    type: categoryTypeEnum("type").notNull(),
    priceLevel: smallint("price_level"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("categories_type_idx").on(table.type)],
);

export const suppliers = pgTable(
  "suppliers",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 150 }).notNull(),
    address: text("address").notNull().default(""),
    regionId: bigint("region_id", { mode: "number" }).references(() => regions.id, {
      onDelete: "set null",
    }),
    contactPerson: varchar("contact_person", { length: 120 }).notNull().default(""),
    phone: varchar("phone", { length: 40 }).notNull().default(""),
    npwp: varchar("npwp", { length: 40 }).notNull().default(""),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("suppliers_region_id_idx").on(table.regionId)],
);

export const customers = pgTable(
  "customers",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    categoryId: bigint("category_id", { mode: "number" })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    regionId: bigint("region_id", { mode: "number" }).references(() => regions.id, {
      onDelete: "set null",
    }),
    name: varchar("name", { length: 150 }).notNull(),
    address: text("address").notNull().default(""),
    phone: varchar("phone", { length: 40 }).notNull().default(""),
    npwp: varchar("npwp", { length: 40 }).notNull().default(""),
    creditLimit: bigint("credit_limit", { mode: "number" }).notNull().default(0),
    isWalkIn: boolean("is_walk_in").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("customers_category_id_idx").on(table.categoryId),
    index("customers_region_id_idx").on(table.regionId),
    uniqueIndex("customers_single_walk_in_idx")
      .on(table.isWalkIn)
      .where(sql`${table.isWalkIn} = true`),
  ],
);

export const products = pgTable(
  "products",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    code: varchar("code", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 200 }).notNull(),
    categoryId: bigint("category_id", { mode: "number" })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    rackId: bigint("rack_id", { mode: "number" }).references(() => categories.id, {
      onDelete: "set null",
    }),
    supplierId: bigint("supplier_id", { mode: "number" }).references(() => suppliers.id, {
      onDelete: "set null",
    }),
    unit: varchar("unit", { length: 24 }).notNull().default("PCS"),
    purchasePrice: bigint("purchase_price", { mode: "number" }).notNull().default(0),
    salePrice1: bigint("sale_price_1", { mode: "number" }).notNull().default(0),
    salePrice2: bigint("sale_price_2", { mode: "number" }).notNull().default(0),
    salePrice3: bigint("sale_price_3", { mode: "number" }).notNull().default(0),
    stockTotal: integer("stock_total").notNull().default(0),
    stockIn: integer("stock_in").notNull().default(0),
    stockOut: integer("stock_out").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("products_category_id_idx").on(table.categoryId),
    index("products_rack_id_idx").on(table.rackId),
    index("products_supplier_id_idx").on(table.supplierId),
    index("products_stock_total_idx").on(table.stockTotal),
  ],
);

export const stockLogs = pgTable(
  "stock_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    productId: bigint("product_id", { mode: "number" })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    direction: stockDirectionEnum("direction").notNull(),
    referenceType: stockLogReferenceEnum("reference_type").notNull(),
    referenceId: bigint("reference_id", { mode: "number" }),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("stock_logs_product_id_idx").on(table.productId),
    index("stock_logs_created_at_idx").on(table.createdAt),
  ],
);

export const stockTakens = pgTable(
  "stock_takens",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    productId: bigint("product_id", { mode: "number" })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    categoryId: bigint("category_id", { mode: "number" })
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    productCodeSnapshot: varchar("product_code_snapshot", { length: 64 }).notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
    unitPriceSnapshot: bigint("unit_price_snapshot", { mode: "number" }).notNull(),
    quantity: integer("quantity").notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("stock_takens_product_id_idx").on(table.productId),
    index("stock_takens_created_at_idx").on(table.createdAt),
  ],
);

export const purchases = pgTable(
  "purchases",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    invoice: varchar("invoice", { length: 64 }).notNull().unique(),
    supplierId: bigint("supplier_id", { mode: "number" })
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    regionId: bigint("region_id", { mode: "number" }).references(() => regions.id, {
      onDelete: "set null",
    }),
    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull().default(0),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("purchases_supplier_id_idx").on(table.supplierId),
    index("purchases_created_at_idx").on(table.createdAt),
  ],
);

export const purchaseItems = pgTable(
  "purchase_items",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    purchaseId: bigint("purchase_id", { mode: "number" })
      .notNull()
      .references(() => purchases.id, { onDelete: "cascade" }),
    productId: bigint("product_id", { mode: "number" })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productCodeSnapshot: varchar("product_code_snapshot", { length: 64 }).notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
    categoryNameSnapshot: varchar("category_name_snapshot", { length: 120 }).notNull(),
    costPrice: bigint("cost_price", { mode: "number" }).notNull(),
    salePriceSnapshot: bigint("sale_price_snapshot", { mode: "number" }).notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: bigint("line_total", { mode: "number" }).notNull(),
  },
  (table) => [
    index("purchase_items_purchase_id_idx").on(table.purchaseId),
    index("purchase_items_product_id_idx").on(table.productId),
  ],
);

export const sales = pgTable(
  "sales",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    invoice: varchar("invoice", { length: 64 }).notNull().unique(),
    customerId: bigint("customer_id", { mode: "number" })
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    cashierId: bigint("cashier_id", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    paymentType: paymentTypeEnum("payment_type").notNull(),
    subtotal: bigint("subtotal", { mode: "number" }).notNull(),
    discountTotal: bigint("discount_total", { mode: "number" }).notNull().default(0),
    totalPrice: bigint("total_price", { mode: "number" }).notNull(),
    totalPayment: bigint("total_payment", { mode: "number" }).notNull(),
    totalDebt: bigint("total_debt", { mode: "number" }).notNull().default(0),
    totalChange: bigint("total_change", { mode: "number" }).notNull().default(0),
    priorDebtPaid: bigint("prior_debt_paid", { mode: "number" }).notNull().default(0),
    status: saleStatusEnum("status").notNull().default("paid"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sales_customer_id_idx").on(table.customerId),
    index("sales_cashier_id_idx").on(table.cashierId),
    index("sales_status_idx").on(table.status),
    index("sales_created_at_idx").on(table.createdAt),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    saleId: bigint("sale_id", { mode: "number" })
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    productId: bigint("product_id", { mode: "number" })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    productCodeSnapshot: varchar("product_code_snapshot", { length: 64 }).notNull(),
    productNameSnapshot: varchar("product_name_snapshot", { length: 200 }).notNull(),
    categoryNameSnapshot: varchar("category_name_snapshot", { length: 120 }).notNull(),
    costPrice: bigint("cost_price", { mode: "number" }).notNull(),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    discountPercent: numeric("discount_percent", { precision: 5, scale: 2 })
      .notNull()
      .default("0"),
    discountAmount: bigint("discount_amount", { mode: "number" }).notNull().default(0),
    quantity: integer("quantity").notNull(),
    lineTotal: bigint("line_total", { mode: "number" }).notNull(),
  },
  (table) => [
    index("sale_items_sale_id_idx").on(table.saleId),
    index("sale_items_product_id_idx").on(table.productId),
  ],
);

export const customerCredits = pgTable(
  "customer_credits",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    customerId: bigint("customer_id", { mode: "number" })
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    saleId: bigint("sale_id", { mode: "number" })
      .notNull()
      .unique()
      .references(() => sales.id, { onDelete: "cascade" }),
    invoice: varchar("invoice", { length: 64 }).notNull(),
    totalPurchase: bigint("total_purchase", { mode: "number" }).notNull(),
    totalPaid: bigint("total_paid", { mode: "number" }).notNull().default(0),
    remainingDebt: bigint("remaining_debt", { mode: "number" }).notNull(),
    status: creditStatusEnum("status").notNull().default("unpaid"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    paidByUserId: bigint("paid_by_user_id", { mode: "number" }).references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("customer_credits_customer_status_idx").on(table.customerId, table.status),
  ],
);
