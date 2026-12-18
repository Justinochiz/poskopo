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
} from '../constants.js';
import { getProductId } from '../../utils/posCalculations.js';

export const addToCart = (product, quantity = 1) => ({
  type: ADD_TO_CART,
  payload: {
    productId: product.productId || getProductId(product),
    name: product.name,
    brand: product.brand || '',
    barcode: product.barcode || '',
    sku: product.sku || '',
    price: Number(product.price) || 0,
    unitCost: Math.max(0, Number(product.costPrice) || 0),
    bulkPrice: Math.max(0, Number(product.bulkPrice) || 0),
    image: product.image || '',
    maxStock: Number(product.countInStock ?? product.maxStock ?? 0),
    quantity: Math.max(1, Number(quantity) || 1),
    unitLabel: product.unitLabel || 'pc',
    bulkUnitLabel: product.bulkUnitLabel || '',
    unitsPerBulk: Math.max(1, Number(product.unitsPerBulk) || 1),
    priceTiers: Array.isArray(product.priceTiers) ? product.priceTiers : [],
    sellMode: product.sellMode || 'piece',
  },
});

export const incrementCartItem = (productId) => ({
  type: INCREMENT_CART_ITEM,
  payload: productId,
});

export const decrementCartItem = (productId) => ({
  type: DECREMENT_CART_ITEM,
  payload: productId,
});

export const setCartItemQty = (productId, quantity) => ({
  type: SET_CART_ITEM_QTY,
  payload: { productId, quantity },
});

export const setCartItemOptions = (productId, options) => ({
  type: SET_CART_ITEM_OPTIONS,
  payload: { productId, options },
});

export const removeFromCart = (itemOrId) => ({
  type: REMOVE_FROM_CART,
  payload: typeof itemOrId === 'string' ? itemOrId : itemOrId?.productId || getProductId(itemOrId),
});

export const clearCart = () => ({
  type: CLEAR_CART,
});

export const loadCartState = (cartState) => ({
  type: LOAD_CART_STATE,
  payload: cartState,
});

export const setCartDiscount = (discountType, discountValue) => ({
  type: SET_CART_DISCOUNT,
  payload: { discountType, discountValue },
});

export const setCartTax = (taxRate, taxInclusive = false) => ({
  type: SET_CART_TAX,
  payload: { taxRate, taxInclusive },
});
