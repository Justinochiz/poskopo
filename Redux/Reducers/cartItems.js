import {
  ADD_TO_CART,
  INCREMENT_CART_ITEM,
  DECREMENT_CART_ITEM,
  SET_CART_ITEM_QTY,
  SET_CART_ITEM_OPTIONS,
  REMOVE_FROM_CART,
  CLEAR_CART,
  SET_CART_DISCOUNT,
  SET_CART_TAX,
  LOAD_CART_STATE,
  SET_POS_SETTINGS,
  SET_PRODUCTS,
} from '../constants.js';

const initialState = {
  items: [],
  discountType: 'fixed', // 'fixed' | 'percent'
  discountValue: 0,
  taxRate: 0,
  taxInclusive: false,
};

const getMaxQtyForMode = (item) => {
  const safeStock = Math.max(0, Number(item?.maxStock) || 0);
  if (item?.sellMode === 'bulk' && (Number(item?.unitsPerBulk) || 1) > 1) {
    return Math.floor(safeStock / Math.max(1, Number(item.unitsPerBulk)));
  }
  return safeStock;
};

const clampQty = (qty, maxAllowed) => {
  const safeMax = Math.max(0, Number(maxAllowed) || 0);
  if (safeMax <= 0) return 0;
  return Math.max(1, Math.min(safeMax, Math.floor(Number(qty) || 1)));
};

const cartItems = (state = initialState, action) => {
  switch (action.type) {
    case ADD_TO_CART: {
      const incoming = action.payload;
      if (!incoming.productId || incoming.maxStock <= 0) return state;

      const existing = state.items.find((i) => i.productId === incoming.productId);
      if (existing) {
        const merged = { ...existing, ...incoming };
        const maxQty = getMaxQtyForMode(merged);
        const nextQty = clampQty(existing.quantity + incoming.quantity, maxQty);
        return {
          ...state,
          items: state.items.map((i) =>
            i.productId === incoming.productId ? { ...merged, quantity: nextQty } : i
          ),
        };
      }

      const maxQty = getMaxQtyForMode(incoming);
      const initialQty = clampQty(incoming.quantity, maxQty);
      if (initialQty <= 0) return state;
      return {
        ...state,
        items: [...state.items, { ...incoming, quantity: initialQty }],
      };
    }

    case INCREMENT_CART_ITEM: {
      const productId = action.payload;
      return {
        ...state,
        items: state.items.map((item) =>
          item.productId === productId
            ? { ...item, quantity: clampQty(item.quantity + 1, getMaxQtyForMode(item)) }
            : item
        ),
      };
    }

    case DECREMENT_CART_ITEM: {
      const productId = action.payload;
      return {
        ...state,
        items: state.items
          .map((item) =>
            item.productId === productId
              ? { ...item, quantity: item.quantity - 1 }
              : item
          )
          .filter((item) => item.quantity > 0),
      };
    }

    case SET_CART_ITEM_QTY: {
      const { productId, quantity } = action.payload;
      if (Number(quantity) <= 0) {
        return {
          ...state,
          items: state.items.filter((item) => item.productId !== productId),
        };
      }
      return {
        ...state,
        items: state.items.map((item) =>
          item.productId === productId
            ? { ...item, quantity: clampQty(quantity, getMaxQtyForMode(item)) }
            : item
        ),
      };
    }

    case SET_CART_ITEM_OPTIONS: {
      const { productId, options } = action.payload;
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.productId !== productId) return item;
          const next = { ...item, ...options };
          const maxQty = getMaxQtyForMode(next);
          return {
            ...next,
            quantity: maxQty > 0 ? clampQty(next.quantity, maxQty) : 1,
          };
        }),
      };
    }

    case REMOVE_FROM_CART: {
      const productId = action.payload;
      return {
        ...state,
        items: state.items.filter((item) => item.productId !== productId),
      };
    }

    case SET_CART_DISCOUNT:
      return {
        ...state,
        discountType: action.payload.discountType || 'fixed',
        discountValue: Math.max(0, Number(action.payload.discountValue) || 0),
      };

    case SET_CART_TAX:
      return {
        ...state,
        taxRate: Math.max(0, Number(action.payload.taxRate) || 0),
        taxInclusive: Boolean(action.payload.taxInclusive),
      };

    case LOAD_CART_STATE:
      return {
        ...initialState,
        ...(action.payload || {}),
        items: Array.isArray(action.payload?.items) ? action.payload.items : [],
      };

    case SET_POS_SETTINGS:
      return {
        ...state,
        taxRate: action.payload.defaultTaxRate ?? state.taxRate,
        taxInclusive: action.payload.taxInclusive ?? state.taxInclusive,
      };

    case SET_PRODUCTS: {
      const productMap = new Map(action.payload.map((p) => [p.id, p]));
      return {
        ...state,
        items: state.items
          .map((item) => {
            const latest = productMap.get(item.productId);
            if (!latest) return null;
            const maxStock = Number(latest.countInStock) || 0;
            if (maxStock <= 0) return null;
            const merged = {
              ...item,
              name: latest.name,
              price: Number(latest.price) || item.price,
              barcode: latest.barcode || item.barcode,
              sku: latest.sku || item.sku,
              image: latest.image || item.image,
              unitLabel: latest.unitLabel || item.unitLabel || 'pc',
              bulkUnitLabel: latest.bulkUnitLabel || item.bulkUnitLabel || '',
              unitsPerBulk: Math.max(1, Number(latest.unitsPerBulk) || 1),
              bulkPrice: Math.max(0, Number(latest.bulkPrice) || 0),
              priceTiers: Array.isArray(latest.priceTiers) ? latest.priceTiers : [],
              maxStock,
            };
            const maxModeQty = getMaxQtyForMode(merged);
            if (maxModeQty <= 0) {
              merged.sellMode = 'piece';
            }
            return {
              ...merged,
              quantity: Math.min(item.quantity, getMaxQtyForMode(merged)),
            };
          })
          .filter(Boolean),
      };
    }

    case CLEAR_CART:
      return {
        ...state,
        items: [],
        discountType: 'fixed',
        discountValue: 0,
      };

    default:
      return state;
  }
};

export default cartItems;
