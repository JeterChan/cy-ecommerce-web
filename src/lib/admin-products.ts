import { and, asc, count, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  catalogEditions,
  catalogItems,
  products,
  productVariants,
} from "@/db/schema";

export type VariantStatus =
  | "active"
  | "out_of_stock"
  | "clearance"
  | "discontinued";

export interface AdminProductRow {
  productId: string;
  productSlug: string;
  productName: string;
  isActive: boolean;
  variantId: string;
  skuCode: string;
  variantName: string;
  salePrice: number | null;
  listPrice: number | null;
  unit: string;
  isDiscountEligible: boolean;
  status: VariantStatus;
  notes: string;
  editions: string[];
}

export interface ListAdminProductsParams {
  q?: string;
  edition?: string;
  status?: string;
  active?: "all" | "active" | "inactive";
  page?: number;
  pageSize?: number;
}

export interface ListAdminProductsResult {
  items: AdminProductRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  editions: { id: string; code: string; title: string }[];
}

export interface UpdateAdminProductInput {
  isActive: boolean;
}

export interface UpdateAdminVariantInput {
  salePrice?: number | null;
  listPrice?: number | null;
  status?: VariantStatus;
  isDiscountEligible?: boolean;
  notes?: string;
}

export class AdminProductValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminProductValidationError";
  }
}

export class AdminProductNotFoundError extends Error {
  constructor(message = "找不到對應的商品或規格") {
    super(message);
    this.name = "AdminProductNotFoundError";
  }
}

const VALID_VARIANT_STATUSES = new Set<VariantStatus>([
  "active",
  "out_of_stock",
  "clearance",
  "discontinued",
]);

export async function listAdminProducts(
  db: AppDb,
  params: ListAdminProductsParams = {},
): Promise<ListAdminProductsResult> {
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const requestedPage = Math.max(1, params.page ?? 1);

  const conditions: SQL[] = [];

  if (params.active === "active") {
    conditions.push(eq(products.isActive, true));
  } else if (params.active === "inactive") {
    conditions.push(eq(products.isActive, false));
  }

  if (
    params.status &&
    params.status !== "all" &&
    VALID_VARIANT_STATUSES.has(params.status as VariantStatus)
  ) {
    conditions.push(eq(productVariants.status, params.status as VariantStatus));
  }

  const q = params.q?.trim();
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      ilike(productVariants.skuCode, pattern),
      ilike(products.name, pattern),
      ilike(productVariants.variantName, pattern),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (params.edition && params.edition !== "all") {
    const edSub = db
      .select({ variantId: catalogItems.variantId })
      .from(catalogItems)
      .innerJoin(
        catalogEditions,
        eq(catalogEditions.id, catalogItems.editionId),
      )
      .where(eq(catalogEditions.code, params.edition));
    conditions.push(inArray(productVariants.id, edSub));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [[{ total }], allEditions] = await Promise.all([
    db
      .select({ total: count() })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(whereClause),
    db
      .select({
        id: catalogEditions.id,
        code: catalogEditions.code,
        title: catalogEditions.title,
      })
      .from(catalogEditions)
      .orderBy(asc(catalogEditions.code)),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  const rows = await db
    .select({
      productId: products.id,
      productSlug: products.slug,
      productName: products.name,
      isActive: products.isActive,
      variantId: productVariants.id,
      skuCode: productVariants.skuCode,
      variantName: productVariants.variantName,
      salePrice: productVariants.salePrice,
      listPrice: productVariants.listPrice,
      unit: productVariants.unit,
      isDiscountEligible: productVariants.isDiscountEligible,
      status: productVariants.status,
      notes: productVariants.notes,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(whereClause)
    .orderBy(asc(productVariants.skuCode))
    .limit(pageSize)
    .offset(offset);

  const variantIds = rows.map((r) => r.variantId);
  const editionMap = new Map<string, string[]>();
  if (variantIds.length > 0) {
    const ciRows = await db
      .select({
        variantId: catalogItems.variantId,
        editionTitle: catalogEditions.title,
      })
      .from(catalogItems)
      .innerJoin(
        catalogEditions,
        eq(catalogEditions.id, catalogItems.editionId),
      )
      .where(inArray(catalogItems.variantId, variantIds));

    for (const row of ciRows) {
      const list = editionMap.get(row.variantId) ?? [];
      if (!list.includes(row.editionTitle)) {
        list.push(row.editionTitle);
      }
      editionMap.set(row.variantId, list);
    }
  }

  return {
    items: rows.map((r) => ({
      productId: r.productId,
      productSlug: r.productSlug,
      productName: r.productName,
      isActive: r.isActive,
      variantId: r.variantId,
      skuCode: r.skuCode,
      variantName: r.variantName,
      salePrice: r.salePrice !== null ? Number(r.salePrice) : null,
      listPrice: r.listPrice !== null ? Number(r.listPrice) : null,
      unit: r.unit,
      isDiscountEligible: r.isDiscountEligible,
      status: r.status,
      notes: r.notes,
      editions: editionMap.get(r.variantId) ?? [],
    })),
    total,
    page,
    pageSize,
    totalPages,
    editions: allEditions,
  };
}

export async function updateAdminProduct(
  db: AppDb,
  productId: string,
  input: UpdateAdminProductInput,
): Promise<{ id: string; isActive: boolean }> {
  if (typeof input.isActive !== "boolean") {
    throw new AdminProductValidationError("isActive 必須為布林值");
  }

  const [updated] = await db
    .update(products)
    .set({
      isActive: input.isActive,
      updatedAt: new Date(),
    })
    .where(eq(products.id, productId))
    .returning({ id: products.id, isActive: products.isActive });

  if (!updated) {
    throw new AdminProductNotFoundError("找不到對應的商品");
  }
  return updated;
}

export async function updateAdminVariant(
  db: AppDb,
  variantId: string,
  input: UpdateAdminVariantInput,
): Promise<{
  id: string;
  salePrice: number | null;
  listPrice: number | null;
  status: VariantStatus;
  isDiscountEligible: boolean;
  notes: string;
}> {
  const patch: Partial<typeof productVariants.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.salePrice !== undefined) {
    if (input.salePrice === null) {
      patch.salePrice = null;
    } else {
      const val = Number(input.salePrice);
      if (!Number.isFinite(val) || val < 0) {
        throw new AdminProductValidationError("售價不可為負數或無效數值");
      }
      patch.salePrice = val.toFixed(2);
    }
  }

  if (input.listPrice !== undefined) {
    if (input.listPrice === null) {
      patch.listPrice = null;
    } else {
      const val = Number(input.listPrice);
      if (!Number.isFinite(val) || val < 0) {
        throw new AdminProductValidationError("定價不可為負數或無效數值");
      }
      patch.listPrice = val.toFixed(2);
    }
  }

  if (input.status !== undefined) {
    if (!VALID_VARIANT_STATUSES.has(input.status)) {
      throw new AdminProductValidationError("無效的規格狀態");
    }
    patch.status = input.status;
  }

  if (input.isDiscountEligible !== undefined) {
    if (typeof input.isDiscountEligible !== "boolean") {
      throw new AdminProductValidationError("isDiscountEligible 必須為布林值");
    }
    patch.isDiscountEligible = input.isDiscountEligible;
  }

  if (input.notes !== undefined) {
    patch.notes = String(input.notes).trim();
  }

  const [updated] = await db
    .update(productVariants)
    .set(patch)
    .where(eq(productVariants.id, variantId))
    .returning({
      id: productVariants.id,
      salePrice: productVariants.salePrice,
      listPrice: productVariants.listPrice,
      status: productVariants.status,
      isDiscountEligible: productVariants.isDiscountEligible,
      notes: productVariants.notes,
    });

  if (!updated) {
    throw new AdminProductNotFoundError("找不到對應的商品規格");
  }

  return {
    id: updated.id,
    salePrice: updated.salePrice !== null ? Number(updated.salePrice) : null,
    listPrice: updated.listPrice !== null ? Number(updated.listPrice) : null,
    status: updated.status,
    isDiscountEligible: updated.isDiscountEligible,
    notes: updated.notes,
  };
}
