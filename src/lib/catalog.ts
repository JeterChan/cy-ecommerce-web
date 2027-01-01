import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AppDb } from "@/db";
import {
  catalogEditions,
  catalogItems,
  categories,
  productCategories,
  productMedia,
  products,
  productTags,
  productVariants,
  tags,
} from "@/db/schema";

export interface CatalogProductCard {
  productId: string;
  slug: string;
  variantId: string;
  skuCode: string;
  variantName: string;
  name: string;
  salePrice: number | null;
  listPrice: number | null;
  unit: string;
  minOrderQty: number;
  status: "active" | "out_of_stock" | "clearance" | "discontinued";
  specsText: string;
  isRandomStyle: boolean;
  isMadeToOrder: boolean;
  isDiscountEligible: boolean;
  isOversizeShipping: boolean;
  mediaUrl: string;
  mediaAlt: string;
  editionTitle: string | null;
  pageNumber: number | null;
}

export interface CatalogListResult {
  items: CatalogProductCard[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ListCatalogParams {
  page?: number;
  pageSize?: number;
  q?: string;
  edition?: string;
  category?: string;
  tags?: string[];
  unpricedOnly?: boolean;
  mediaBaseUrl?: string;
}

export interface CatalogEditionOption {
  id: string;
  code: string;
  title: string;
}

export interface CatalogCategoryOption {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  productCount: number;
}

export interface CatalogTagOption {
  id: string;
  name: string;
  slug: string;
  tagGroup: string;
}

export interface CatalogFiltersData {
  editions: CatalogEditionOption[];
  categories: CatalogCategoryOption[];
  tags: CatalogTagOption[];
}

export function formatCatalogCardTitle(productName: string, variantName: string): string {
  const p = productName.trim();
  const v = variantName.trim();
  return v && v !== p ? `${p} · ${v}` : p;
}

export function resolveMediaUrl(localPath: string, fallbackUrl: string, baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (localPath) {
    const cleanRel = localPath.replace(/^\/+/, "");
    const encodedRel = /^https?:\/\//i.test(cleanBase)
      ? cleanRel.split("/").map(encodeURIComponent).join("/")
      : cleanRel;
    return `${cleanBase}/${encodedRel}`;
  }
  return fallbackUrl;
}

export async function listCatalogProducts(
  db: AppDb,
  params: ListCatalogParams = {},
): Promise<CatalogListResult> {
  const pageSize = Math.max(1, Math.min(100, params.pageSize ?? 20));
  const requestedPage = Math.max(1, params.page ?? 1);
  const mediaBaseUrl = params.mediaBaseUrl ?? process.env.MEDIA_BASE_URL ?? "/api/media";

  const conditions: SQL[] = [eq(products.isActive, true)];

  const query = params.q?.trim();
  if (query) {
    const pattern = `%${query}%`;
    const editionCodeSub = db
      .select({ variantId: catalogItems.variantId })
      .from(catalogItems)
      .where(ilike(catalogItems.editionProductCode, pattern));
    const searchCond = or(
      ilike(productVariants.skuCode, pattern),
      ilike(products.name, pattern),
      ilike(productVariants.specsText, pattern),
      inArray(productVariants.id, editionCodeSub),
    );
    if (searchCond) conditions.push(searchCond);
  }

  if (params.unpricedOnly) {
    conditions.push(isNull(productVariants.salePrice));
  }

  if (params.edition && params.edition !== "all") {
    const editionSub = db
      .select({ variantId: catalogItems.variantId })
      .from(catalogItems)
      .innerJoin(catalogEditions, eq(catalogEditions.id, catalogItems.editionId))
      .where(eq(catalogEditions.code, params.edition));
    conditions.push(inArray(productVariants.id, editionSub));
  }

  if (params.category && params.category !== "all") {
    const allCats = await db
      .select({
        id: categories.id,
        parentId: categories.parentId,
        slug: categories.slug,
      })
      .from(categories);
    const target = allCats.find((c) => c.slug === params.category);
    if (!target) {
      return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
    }
    // Collect target + all descendant category IDs
    const matchingIds = new Set<string>([target.id]);
    let added = true;
    while (added) {
      added = false;
      for (const c of allCats) {
        if (c.parentId && matchingIds.has(c.parentId) && !matchingIds.has(c.id)) {
          matchingIds.add(c.id);
          added = true;
        }
      }
    }
    const catProdSub = db
      .select({ productId: productCategories.productId })
      .from(productCategories)
      .where(inArray(productCategories.categoryId, Array.from(matchingIds)));
    conditions.push(inArray(products.id, catProdSub));
  }

  const tagSlugs = (params.tags ?? []).map((t) => t.trim()).filter(Boolean);
  for (const tslug of tagSlugs) {
    const tagSub = db
      .select({ productId: productTags.productId })
      .from(productTags)
      .innerJoin(tags, eq(tags.id, productTags.tagId))
      .where(eq(tags.slug, tslug));
    conditions.push(inArray(products.id, tagSub));
  }

  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(products)
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .where(whereClause);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  const rows = await db
    .select({
      productId: products.id,
      slug: products.slug,
      name: products.name,
      variantId: productVariants.id,
      skuCode: productVariants.skuCode,
      variantName: productVariants.variantName,
      salePrice: productVariants.salePrice,
      listPrice: productVariants.listPrice,
      unit: productVariants.unit,
      minOrderQty: productVariants.minOrderQty,
      status: productVariants.status,
      specsText: productVariants.specsText,
      isRandomStyle: productVariants.isRandomStyle,
      isMadeToOrder: productVariants.isMadeToOrder,
      isDiscountEligible: productVariants.isDiscountEligible,
      isOversizeShipping: productVariants.isOversizeShipping,
    })
    .from(products)
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .where(whereClause)
    .orderBy(asc(productVariants.skuCode))
    .limit(pageSize)
    .offset(offset);

  if (rows.length === 0) {
    return { items: [], total, page, pageSize, totalPages };
  }

  const productIds = rows.map((r) => r.productId);
  const variantIds = rows.map((r) => r.variantId);

  const mediaRows = await db
    .select({
      productId: productMedia.productId,
      url: productMedia.url,
      localPath: productMedia.localPath,
      altText: productMedia.altText,
    })
    .from(productMedia)
    .where(
      and(
        inArray(productMedia.productId, productIds),
        isNull(productMedia.variantId),
        eq(productMedia.isPrimary, true),
      ),
    );

  const mediaMap = new Map(mediaRows.map((m) => [m.productId, m]));

  const editionRows = await db
    .select({
      variantId: catalogItems.variantId,
      pageNumber: catalogItems.pageNumber,
      editionTitle: catalogEditions.title,
      editionCode: catalogEditions.code,
    })
    .from(catalogItems)
    .innerJoin(catalogEditions, eq(catalogEditions.id, catalogItems.editionId))
    .where(inArray(catalogItems.variantId, variantIds));

  const editionMap = new Map<string, { editionTitle: string; pageNumber: number | null }>();
  for (const er of editionRows) {
    // Prefer matching selected edition if provided
    if (!editionMap.has(er.variantId) || (params.edition && er.editionCode === params.edition)) {
      editionMap.set(er.variantId, {
        editionTitle: er.editionTitle,
        pageNumber: er.pageNumber,
      });
    }
  }

  const items: CatalogProductCard[] = rows.map((r) => {
    const media = mediaMap.get(r.productId);
    const ed = editionMap.get(r.variantId);
    return {
      productId: r.productId,
      slug: r.slug,
      variantId: r.variantId,
      skuCode: r.skuCode,
      variantName: r.variantName,
      name: r.name,
      salePrice: r.salePrice !== null ? Number(r.salePrice) : null,
      listPrice: r.listPrice !== null ? Number(r.listPrice) : null,
      unit: r.unit,
      minOrderQty: r.minOrderQty,
      status: r.status,
      specsText: r.specsText,
      isRandomStyle: r.isRandomStyle,
      isMadeToOrder: r.isMadeToOrder,
      isDiscountEligible: r.isDiscountEligible,
      isOversizeShipping: Boolean(r.isOversizeShipping),
      mediaUrl: media ? resolveMediaUrl(media.localPath, media.url, mediaBaseUrl) : "",
      mediaAlt: media?.altText || r.name,
      editionTitle: ed?.editionTitle ?? null,
      pageNumber: ed?.pageNumber ?? null,
    };
  });

  return { items, total, page, pageSize, totalPages };
}

export async function getCatalogFilters(
  db: AppDb,
  params: { edition?: string } = {},
): Promise<CatalogFiltersData> {
  const editionList = await db
    .select({
      id: catalogEditions.id,
      code: catalogEditions.code,
      title: catalogEditions.title,
    })
    .from(catalogEditions)
    .where(eq(catalogEditions.isActive, true))
    .orderBy(desc(catalogEditions.publishedAt), asc(catalogEditions.code));

  const tagList = await db
    .select({
      id: tags.id,
      name: tags.name,
      slug: tags.slug,
      tagGroup: tags.tagGroup,
    })
    .from(tags)
    .orderBy(asc(tags.tagGroup), asc(tags.name));

  // Count active products per category (scoped by edition if selected)
  const catConditions: SQL[] = [eq(products.isActive, true), eq(categories.isActive, true)];
  if (params.edition && params.edition !== "all") {
    const editionProdSub = db
      .select({ productId: productVariants.productId })
      .from(catalogItems)
      .innerJoin(catalogEditions, eq(catalogEditions.id, catalogItems.editionId))
      .innerJoin(productVariants, eq(productVariants.id, catalogItems.variantId))
      .where(eq(catalogEditions.code, params.edition));
    catConditions.push(inArray(products.id, editionProdSub));
  }

  const catCounts = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      name: categories.name,
      slug: categories.slug,
      productCount: sql<number>`count(distinct ${products.id})::int`,
    })
    .from(categories)
    .innerJoin(productCategories, eq(productCategories.categoryId, categories.id))
    .innerJoin(products, eq(products.id, productCategories.productId))
    .where(and(...catConditions))
    .groupBy(categories.id, categories.parentId, categories.name, categories.slug)
    .orderBy(desc(sql`count(distinct ${products.id})`), asc(categories.name));

  return {
    editions: editionList,
    categories: catCounts,
    tags: tagList,
  };
}
