import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getQuoteByShareToken } from "@/lib/quotes";
import { PublicQuoteView } from "@/components/PublicQuoteView";

export const dynamic = "force-dynamic";

interface QuotePageProps {
  params: Promise<{ shareToken: string }>;
}

export default async function PublicQuotePage({ params }: QuotePageProps) {
  const { shareToken } = await params;
  const db = getDb();
  const quote = await getQuoteByShareToken(db, decodeURIComponent(shareToken));

  if (!quote) {
    notFound();
  }

  return <PublicQuoteView initialQuote={quote} />;
}
