import { and, asc, desc, eq, inArray } from "drizzle-orm";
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
import { resolveMediaUrl } from "@/lib/catalog";

export interface VariantEditionAppearance {
  editionCode: string;
  editionTitle: string;
  editionProductCode: string;
  pageNumber: number | null;
  editionPriceText: string;
}

export interface ProductDetailVariant {
  id: string;
  skuCode: string;
  variantName: string;
  listPrice: number | null;
  salePrice: number | null;
  unit: string;
  isDiscountEligible: boolean;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  isOversizeShipping: boolean;
  specsJson: Record<string, unknown>;
  specsText: string;
  status: "active" | "out_of_stock" | "clearance" | "discontinued";
  stockQty: number | null;
  minOrderQty: number;
  isRandomStyle: boolean;
  isMadeToOrder: boolean;
  notes: string;
  editions: VariantEditionAppearance[];
}

export interface ProductDetailMedia {
  id: string;
  variantId: string | null;
  url: string;
  altText: string;
  isPrimary: boolean;
}

export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  categories: { id: string; name: string; slug: string }[];
  tags: { id: string; name: string; slug: string; tagGroup: string }[];
  media: ProductDetailMedia[];
  variants: ProductDetailVariant[];
}

export async function getProductDetailBySlug(
  db: AppDb,
  slug: string,
  options: { mediaBaseUrl?: string } = {},
): Promise<ProductDetail | null> {
  const mediaBaseUrl =
    options.mediaBaseUrl ?? process.env.MEDIA_BASE_URL ?? "/api/media";

  const [prod] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      subtitle: products.subtitle,
      description: products.description,
    })
    .from(products)
    .where(and(eq(products.slug, slug), eq(products.isActive, true)))
    .limit(1);

  if (!prod) return null;

  const [variantRows, mediaRows, catRows, tagRows] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, prod.id))
      .orderBy(asc(productVariants.sortOrder), asc(productVariants.skuCode)),
    db
      .select()
      .from(productMedia)
      .where(eq(productMedia.productId, prod.id))
      .orderBy(desc(productMedia.isPrimary), asc(productMedia.sortOrder)),
    db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(productCategories)
      .innerJoin(categories, eq(categories.id, productCategories.categoryId))
      .where(eq(productCategories.productId, prod.id)),
    db
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
        tagGroup: tags.tagGroup,
      })
      .from(productTags)
      .innerJoin(tags, eq(tags.id, productTags.tagId))
      .where(eq(productTags.productId, prod.id)),
  ]);

  const variantIds = variantRows.map((v) => v.id);
  const editionMap = new Map<string, VariantEditionAppearance[]>();

  if (variantIds.length > 0) {
    const ciRows = await db
      .select({
        variantId: catalogItems.variantId,
        editionCode: catalogEditions.code,
        editionTitle: catalogEditions.title,
        editionProductCode: catalogItems.editionProductCode,
        pageNumber: catalogItems.pageNumber,
        editionPriceText: catalogItems.editionPriceText,
      })
      .from(catalogItems)
      .innerJoin(catalogEditions, eq(catalogEditions.id, catalogItems.editionId))
      .where(inArray(catalogItems.variantId, variantIds));

    for (const row of ciRows) {
      const list = editionMap.get(row.variantId) ?? [];
      list.push({
        editionCode: row.editionCode,
        editionTitle: row.editionTitle,
        editionProductCode: row.editionProductCode,
        pageNumber: row.pageNumber,
        editionPriceText: row.editionPriceText,
      });
      editionMap.set(row.variantId, list);
    }
  }

  return {
    id: prod.id,
    slug: prod.slug,
    name: prod.name,
    subtitle: prod.subtitle,
    description: prod.description,
    categories: catRows,
    tags: tagRows,
    media: mediaRows.map((m) => ({
      id: m.id,
      variantId: m.variantId,
      url: resolveMediaUrl(m.localPath, m.url, mediaBaseUrl),
      altText: m.altText || prod.name,
      isPrimary: m.isPrimary,
    })),
    variants: variantRows.map((v) => ({
      id: v.id,
      skuCode: v.skuCode,
      variantName: v.variantName,
      listPrice: v.listPrice !== null ? Number(v.listPrice) : null,
      salePrice: v.salePrice !== null ? Number(v.salePrice) : null,
      unit: v.unit,
      isDiscountEligible: v.isDiscountEligible,
      lengthCm: v.lengthCm !== null ? Number(v.lengthCm) : null,
      widthCm: v.widthCm !== null ? Number(v.widthCm) : null,
      heightCm: v.heightCm !== null ? Number(v.heightCm) : null,
      isOversizeShipping: Boolean(v.isOversizeShipping),
      specsJson: v.specsJson,
      specsText: v.specsText,
      status: v.status,
      stockQty: v.stockQty,
      minOrderQty: v.minOrderQty,
      isRandomStyle: v.isRandomStyle,
      isMadeToOrder: v.isMadeToOrder,
      notes: v.notes,
      editions: editionMap.get(v.id) ?? [],
    })),
  };
}
