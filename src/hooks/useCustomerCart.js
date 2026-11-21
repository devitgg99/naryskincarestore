import { useState, useEffect, useCallback, useMemo } from 'react';

const CART_STORAGE_KEY = 'wsp_customer_cart';

/**
 * useCustomerCart — Lightweight, persistent shopping cart hook for the customer catalog.
 * Stores items in localStorage with automatic quantity aggregation and subtotal calculations.
 */
export function useCustomerCart(userId = 'guest') {
  const storageKey = `${CART_STORAGE_KEY}:${userId || 'guest'}`;
  const [cartItems, setCartItems] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter((item) => item && item.product_id && item.quantity > 0);
        }
      }
    } catch (err) {
      console.warn('Failed to parse saved customer cart from localStorage:', err);
    }
    return [];
  });

  // Sync to localStorage whenever cart changes
  useEffect(() => {
    try {
      if (cartItems.length > 0) {
        localStorage.setItem(storageKey, JSON.stringify(cartItems));
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch (err) {
      console.warn('Failed to save customer cart to localStorage:', err);
    }
  }, [cartItems, storageKey]);

  const getItemQuantity = useCallback(
    (productId) => {
      const found = cartItems.find((item) => item.product_id === productId);
      return found ? found.quantity : 0;
    },
    [cartItems]
  );

  const getItem = useCallback(
    (productId) => {
      return cartItems.find((item) => item.product_id === productId) || null;
    },
    [cartItems]
  );

  const addToCart = useCallback((product, unitPrice, deltaQty = 1) => {
    if (!product || !product.id) return;
    const price = Number(unitPrice) || 0;
    const addQty = Math.max(1, Number(deltaQty) || 1);

    setCartItems((prev) => {
      const index = prev.findIndex((item) => item.product_id === product.id);
      if (index >= 0) {
        const updated = [...prev];
        const existing = updated[index];
        const nextQty = existing.quantity + addQty;
        updated[index] = {
          ...existing,
          unit_price: price > 0 ? price : existing.unit_price,
          quantity: nextQty,
          subtotal: Number(((price > 0 ? price : existing.unit_price) * nextQty).toFixed(2)),
        };
        return updated;
      }

      // Add new item
      const newItem = {
        product_id: product.id,
        name_kh: product.name_kh || '',
        name_en: product.name_en || '',
        barcode: product.barcode || '',
        image_url: product.image_url || '',
        unit_price: price,
        quantity: addQty,
        subtotal: Number((price * addQty).toFixed(2)),
      };
      return [...prev, newItem];
    });
  }, []);

  const setCartQuantity = useCallback((productId, quantity, product = null, unitPrice = null) => {
    if (!productId) return;
    const nextQty = Number(quantity) || 0;

    setCartItems((prev) => {
      if (nextQty <= 0) {
        return prev.filter((item) => item.product_id !== productId);
      }

      const index = prev.findIndex((item) => item.product_id === productId);
      if (index >= 0) {
        const updated = [...prev];
        const existing = updated[index];
        const price = unitPrice !== null ? Number(unitPrice) : existing.unit_price;
        updated[index] = {
          ...existing,
          unit_price: price,
          quantity: nextQty,
          subtotal: Number((price * nextQty).toFixed(2)),
        };
        return updated;
      }

      // If not found and product was supplied, create it
      if (product) {
        const price = Number(unitPrice) || 0;
        return [
          ...prev,
          {
            product_id: product.id,
            name_kh: product.name_kh || '',
            name_en: product.name_en || '',
            barcode: product.barcode || '',
            image_url: product.image_url || '',
            unit_price: price,
            quantity: nextQty,
            subtotal: Number((price * nextQty).toFixed(2)),
          },
        ];
      }

      return prev;
    });
  }, []);

  const decrementItem = useCallback((productId, deltaQty = 1) => {
    if (!productId) return;
    const subQty = Math.max(1, Number(deltaQty) || 1);

    setCartItems((prev) => {
      const index = prev.findIndex((item) => item.product_id === productId);
      if (index === -1) return prev;

      const existing = prev[index];
      const nextQty = existing.quantity - subQty;
      if (nextQty <= 0) {
        return prev.filter((item) => item.product_id !== productId);
      }

      const updated = [...prev];
      updated[index] = {
        ...existing,
        quantity: nextQty,
        subtotal: Number((existing.unit_price * nextQty).toFixed(2)),
      };
      return updated;
    });
  }, []);

  const removeFromCart = useCallback((productId) => {
    setCartItems((prev) => prev.filter((item) => item.product_id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  }, [storageKey]);

  const totalItems = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }, [cartItems]);

  const uniqueItemsCount = cartItems.length;

  const subtotal = useMemo(() => {
    const sum = cartItems.reduce((acc, item) => {
      return acc + (Number(item.unit_price) || 0) * (Number(item.quantity) || 0);
    }, 0);
    return Number(sum.toFixed(2));
  }, [cartItems]);

  const isEmpty = cartItems.length === 0;

  return {
    cartItems,
    totalItems,
    uniqueItemsCount,
    subtotal,
    isEmpty,
    addToCart,
    setCartQuantity,
    decrementItem,
    removeFromCart,
    clearCart,
    getItemQuantity,
    getItem,
  };
}
