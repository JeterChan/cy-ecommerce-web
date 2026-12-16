"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { calculateQuoteTotals, type QuoteTotals } from "@/lib/quote-pricing";
import { QuoteDrawer } from "@/components/QuoteDrawer";

export interface QuoteDraftItem {
  variantId: string;
  productSlug: string;
  skuCode: string;
  productName: string;
  variantName: string;
  unit: string;
  salePrice: number | null;
  isDiscountEligible: boolean;
  isOversizeShipping: boolean;
  minOrderQty: number;
  mediaUrl: string;
  quantity: number;
  customRequest: string;
}

export type AddableQuoteItem = Omit<QuoteDraftItem, "quantity" | "customRequest">;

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
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      // Ignore malformed storage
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
    const minQty = Math.max(1, item.minOrderQty || 1);
    const addQty = Math.max(minQty, Math.floor(qty ?? minQty));

    setItems((prev) => {
      const existing = prev.find((i) => i.variantId === item.variantId);
      if (existing) {
        return prev.map((i) =>
          i.variantId === item.variantId
            ? { ...i, quantity: i.quantity + (qty ? Math.max(1, Math.floor(qty)) : 1) }
            : i,
        );
      }
      return [...prev, { ...item, minOrderQty: minQty, quantity: addQty, customRequest: "" }];
    });
  }, []);

  const updateQuantity = useCallback((variantId: string, qty: number) => {
    setItems((prev) =>
      prev.map((i) => {
        if (i.variantId !== variantId) return i;
        const nextQty = Math.max(i.minOrderQty, Math.floor(qty || i.minOrderQty));
        return { ...i, quantity: nextQty };
      }),
    );
  }, []);

  const updateCustomRequest = useCallback(
    (variantId: string, customRequest: string) => {
      setItems((prev) =>
        prev.map((i) =>
          i.variantId === variantId ? { ...i, customRequest } : i,
        ),
      );
    },
    [],
  );

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((i) => i.variantId !== variantId));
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
