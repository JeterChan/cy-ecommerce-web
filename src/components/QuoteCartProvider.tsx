"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { calculateQuoteTotals, type QuoteTotals } from "@/lib/quote-pricing";
import {
  addCartItem,
  parseStoredQuoteDraft,
  removeCartItem,
  updateCartItemCustomRequest,
  updateCartItemQuantity,
  type AddableQuoteItem,
  type QuoteDraftItem,
} from "@/lib/quote-cart";
import { QuoteDrawer } from "@/components/QuoteDrawer";

export type { AddableQuoteItem, QuoteDraftItem };

interface QuoteCartContextValue {
  items: QuoteDraftItem[];
  isOpen: boolean;
  totalItemCount: number;
  totals: QuoteTotals;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: AddableQuoteItem, qty?: number) => void;
  updateQuantity: (variantId: string, qty: number) => void;
  updateCustomRequest: (variantId: string, customRequest: string) => void;
  removeItem: (variantId: string) => void;
  clearCart: () => void;
}

const STORAGE_KEY = "cy_quote_draft_v1";

const QuoteCartContext = createContext<QuoteCartContextValue | null>(null);

export function QuoteCartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<QuoteDraftItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = parseStoredQuoteDraft(raw);
      if (parsed.length > 0) {
        setItems(parsed);
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback((item: AddableQuoteItem, qty?: number) => {
    setItems((prev) => addCartItem(prev, item, qty));
  }, []);

  const updateQuantity = useCallback((variantId: string, qty: number) => {
    setItems((prev) => updateCartItemQuantity(prev, variantId, qty));
  }, []);

  const updateCustomRequest = useCallback((variantId: string, customRequest: string) => {
    setItems((prev) => updateCartItemCustomRequest(prev, variantId, customRequest));
  }, []);

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => removeCartItem(prev, variantId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalItemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const totals = useMemo(
    () =>
      calculateQuoteTotals(
        items.map((item) => ({
          unitPrice: item.salePrice,
          quantity: item.quantity,
          isDiscountEligible: item.isDiscountEligible,
          isOversizeShipping: item.isOversizeShipping,
        })),
      ),
    [items],
  );

  const value = useMemo<QuoteCartContextValue>(
    () => ({
      items,
      isOpen,
      totalItemCount,
      totals,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      updateCustomRequest,
      removeItem,
      clearCart,
    }),
    [
      items,
      isOpen,
      totalItemCount,
      totals,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      updateCustomRequest,
      removeItem,
      clearCart,
    ],
  );

  return (
    <QuoteCartContext.Provider value={value}>
      {children}
      <QuoteDrawer />
    </QuoteCartContext.Provider>
  );
}

export function useQuoteCart(): QuoteCartContextValue {
  const ctx = useContext(QuoteCartContext);
  if (!ctx) {
    throw new Error("useQuoteCart must be used within QuoteCartProvider");
  }
  return ctx;
}
