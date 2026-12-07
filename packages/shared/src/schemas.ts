import { z } from "zod";
import {
  CATEGORY_TYPES,
  RECEIPT_PAPER_WIDTHS,
  USER_ROLES,
} from "./constants.js";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi").max(64),
  password: z.string().min(1, "Password wajib diisi").max(128),
});

export const storeSettingsSchema = z.object({
  name: z.string().trim().min(1, "Nama toko wajib diisi").max(120),
  address: z.string().trim().max(300).default(""),
  phone: z.string().trim().max(40).default(""),
  receiptPaperWidth: z.enum(RECEIPT_PAPER_WIDTHS).default("58mm"),
  allowNegativeStock: z.boolean().default(false),
  receiptFooter: z.string().trim().max(240).default(""),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(1, "Nama lengkap wajib diisi").max(120),
  username: z
    .string()
    .trim()
    .min(3, "Username minimal 3 karakter")
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, garis bawah, atau strip"),
  password: z.string().min(6, "Password minimal 6 karakter").max(128),
  role: z.enum(USER_ROLES),
  isActive: z.boolean().default(true),
});

export const updateUserSchema = createUserSchema.partial({ password: true });

export const categorySchema = z
  .object({
    code: z.string().trim().min(1, "Kode wajib diisi").max(32),
    name: z.string().trim().min(1, "Nama wajib diisi").max(120),
    type: z.enum(CATEGORY_TYPES),
    priceLevel: z.coerce.number().int().min(1).max(3).nullable().optional(),
  })
  .refine(
    (data) => data.type !== "customer" || (data.priceLevel !== null && data.priceLevel !== undefined),
    { message: "Level harga (1-3) wajib diisi untuk kategori customer", path: ["priceLevel"] },
  );

export const regionSchema = z.object({
  code: z.string().trim().min(1, "Kode wilayah wajib diisi").max(32),
  name: z.string().trim().min(1, "Nama wilayah wajib diisi").max(120),
});

export const supplierSchema = z.object({
  code: z.string().trim().min(1, "Kode supplier wajib diisi").max(32),
  name: z.string().trim().min(1, "Nama supplier wajib diisi").max(150),
  address: z.string().trim().max(300).optional().default(""),
  regionId: z.coerce.number().int().positive().nullable().optional(),
  contactPerson: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  npwp: z.string().trim().max(40).optional().default(""),
  description: z.string().trim().max(300).optional().default(""),
});

export const customerSchema = z.object({
  categoryId: z.coerce.number().int().positive("Kategori wajib dipilih"),
  regionId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1, "Nama customer wajib diisi").max(150),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  npwp: z.string().trim().max(40).optional().default(""),
  creditLimit: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const productSchema = z.object({
  code: z.string().trim().min(1, "Kode / barcode wajib diisi").max(64),
  name: z.string().trim().min(1, "Nama barang wajib diisi").max(200),
  categoryId: z.coerce.number().int().positive("Kategori wajib dipilih"),
  rackId: z.coerce.number().int().positive().nullable().optional(),
  supplierId: z.coerce.number().int().positive().nullable().optional(),
  unit: z.string().trim().min(1).max(24).default("PCS"),
  purchasePrice: z.coerce.number().int().min(0, "Harga beli tidak boleh negatif"),
  salePrice1: z.coerce.number().int().min(0, "Harga jual 1 tidak boleh negatif"),
  salePrice2: z.coerce.number().int().min(0, "Harga jual 2 tidak boleh negatif"),
  salePrice3: z.coerce.number().int().min(0, "Harga jual 3 tidak boleh negatif"),
  stockTotal: z.coerce.number().int().optional(),
});

export const checkoutItemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive("Qty minimal 1"),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
});

export const checkoutSchema = z.object({
  customerId: z.coerce.number().int().positive("Customer wajib dipilih"),
  items: z.array(checkoutItemSchema).min(1, "Keranjang tidak boleh kosong"),
  paymentAmount: z.coerce.number().int().min(0, "Nominal bayar tidak boleh negatif"),
  payPriorDebt: z.boolean().default(false),
});

export const stockTakenSchema = z.object({
  productId: z.coerce.number().int().positive("Barang wajib dipilih"),
  quantity: z.coerce.number().int().positive("Jumlah minimal 1"),
  description: z.string().trim().max(300).optional().default(""),
});

export const purchaseItemSchema = z.object({
  productId: z.coerce.number().int().positive("Barang wajib dipilih"),
  quantity: z.coerce.number().int().positive("Qty minimal 1"),
  costPrice: z.coerce.number().int().min(0, "Harga beli tidak boleh negatif"),
});

export const createPurchaseSchema = z.object({
  invoice: z.string().trim().min(1, "Nomor faktur wajib diisi").max(64),
  supplierId: z.coerce.number().int().positive("Supplier wajib dipilih"),
  regionId: z.coerce.number().int().positive().nullable().optional(),
  description: z.string().trim().max(300).optional().default(""),
  items: z.array(purchaseItemSchema).min(1, "Minimal 1 barang harus ditambahkan"),
});

export const updatePurchaseItemSchema = z.object({
  quantity: z.coerce.number().int().positive("Qty minimal 1"),
  costPrice: z.coerce.number().int().min(0, "Harga beli tidak boleh negatif"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type RegionInput = z.infer<typeof regionSchema>;
export type SupplierInput = z.infer<typeof supplierSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type StockTakenInput = z.infer<typeof stockTakenSchema>;
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchaseItemInput = z.infer<typeof updatePurchaseItemSchema>;
