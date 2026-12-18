import {
  SET_POS_LOADING,
  LOAD_POS_STATE_SUCCESS,
  SET_PRODUCTS,
  SET_CATEGORIES,
  SET_TRANSACTIONS,
  SET_SUPPLIERS,
  SET_HISTORY_LOGS,
  SET_UTANG_CUSTOMERS,
  SET_UTANG_ENTRIES,
  SET_RECONCILIATIONS,
  SET_PARKED_CARTS,
  SET_POS_SETTINGS,
} from '../constants';
import { addToCart, clearCart, loadCartState } from './cartActions';
import {
  adjustProductStock,
  commitBulkRestock,
  completeSaleTransaction,
  deleteCategoryById,
  deleteProductById,
  deleteSupplierById,
  deleteUtangCustomerById,
  loadPOSState,
  recordUtangHulog,
  removeParkedCart,
  resetDemoData,
  saveKahaReconciliation,
  saveParkedCart,
  saveSettings,
  upsertCategory,
  upsertProduct,
  upsertSupplier,
  upsertUtangCustomer,
} from '../../services/posStorage';
import { computeCartTotals, findProductByScan, getProductId } from '../../utils/posCalculations';

export const bootstrapPOS = () => async (dispatch) => {
  dispatch({ type: SET_POS_LOADING, payload: true });
  try {
    const data = await loadPOSState();
    dispatch({ type: LOAD_POS_STATE_SUCCESS, payload: data });
    dispatch({ type: SET_POS_SETTINGS, payload: data.settings });
    return data;
  } finally {
    dispatch({ type: SET_POS_LOADING, payload: false });
  }
};

export const tryAddProductToCart = (product, quantity = 1) => (dispatch, getState) => {
  if (!product) {
    return { ok: false, reason: 'not_found' };
  }
  const productId = getProductId(product);
  const { pos, cartItems } = getState();
  const latestProduct = pos.products.find((p) => p.id === productId) || product;
  const available = Math.max(0, Number(latestProduct.countInStock) || 0);

  if (available <= 0) {
    return { ok: false, reason: 'out_of_stock', product: latestProduct };
  }

  const existing = cartItems.items.find((i) => i.productId === productId);
  const currentUnits = existing
    ? existing.quantity * (existing.sellMode === 'bulk' ? Math.max(1, existing.unitsPerBulk || 1) : 1)
    : 0;

  if (currentUnits + quantity > available) {
    return {
      ok: false,
      reason: 'stock_limit',
      product: latestProduct,
      available,
      currentQty: existing ? existing.quantity : 0,
    };
  }

  dispatch(addToCart(latestProduct, quantity));
  return { ok: true, product: latestProduct, nextQty: (existing ? existing.quantity : 0) + quantity };
};

export const scanBarcodeToCart = (rawCode) => (dispatch, getState) => {
  const { pos } = getState();
  const match = findProductByScan(pos.products, rawCode);
  if (!match) {
    return { ok: false, reason: 'not_found', code: String(rawCode || '').trim() };
  }
  return dispatch(tryAddProductToCart(match, 1));
};

export const saveProduct = (productInput, actor = 'Admin') => async (dispatch) => {
  const { product, products, historyLogs } = await upsertProduct(productInput, actor);
  dispatch({ type: SET_PRODUCTS, payload: products });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
  return product;
};

export const restockProduct = (productId, delta, actor = 'Admin') => async (dispatch) => {
  const { product, products, historyLogs } = await adjustProductStock(productId, delta, actor);
  dispatch({ type: SET_PRODUCTS, payload: products });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
  return product;
};

export const removeProduct = (productId, actor = 'Admin') => async (dispatch) => {
  const { products, historyLogs } = await deleteProductById(productId, actor);
  dispatch({ type: SET_PRODUCTS, payload: products });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
};

export const saveCategory = (name, actor = 'Admin') => async (dispatch) => {
  const { category, categories, historyLogs } = await upsertCategory(name, actor);
  dispatch({ type: SET_CATEGORIES, payload: categories });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
  return category;
};

export const removeCategory = (categoryId, actor = 'Admin') => async (dispatch) => {
  const { categories, historyLogs } = await deleteCategoryById(categoryId, actor);
  dispatch({ type: SET_CATEGORIES, payload: categories });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
};

export const saveSupplier = (supplierInput, actor = 'Admin') => async (dispatch) => {
  const { supplier, suppliers, historyLogs } = await upsertSupplier(supplierInput, actor);
  dispatch({ type: SET_SUPPLIERS, payload: suppliers });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
  return supplier;
};

export const removeSupplier = (supplierId, actor = 'Admin') => async (dispatch) => {
  const { suppliers, historyLogs } = await deleteSupplierById(supplierId, actor);
  dispatch({ type: SET_SUPPLIERS, payload: suppliers });
  if (historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: historyLogs });
};

export const submitBulkRestock = (payload) => async (dispatch) => {
  const res = await commitBulkRestock(payload);
  dispatch({ type: SET_PRODUCTS, payload: res.products });
  dispatch({ type: SET_SUPPLIERS, payload: res.suppliers });
  if (res.historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: res.historyLogs });
  return res;
};

export const saveUtangCustomer = (input, actor = 'Admin') => async (dispatch) => {
  const res = await upsertUtangCustomer(input, actor);
  dispatch({ type: SET_UTANG_CUSTOMERS, payload: res.utangCustomers });
  if (res.historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: res.historyLogs });
  return res.customer;
};

export const removeUtangCustomer = (customerId) => async (dispatch) => {
  const next = await deleteUtangCustomerById(customerId);
  dispatch({ type: SET_UTANG_CUSTOMERS, payload: next });
};

export const submitUtangHulog = (payload) => async (dispatch) => {
  const res = await recordUtangHulog(payload);
  dispatch({ type: SET_UTANG_CUSTOMERS, payload: res.utangCustomers });
  dispatch({ type: SET_UTANG_ENTRIES, payload: res.utangEntries });
  if (res.historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: res.historyLogs });
  return res;
};

export const submitKahaReconciliation = (payload) => async (dispatch) => {
  const res = await saveKahaReconciliation(payload);
  dispatch({ type: SET_RECONCILIATIONS, payload: res.reconciliations });
  if (res.historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: res.historyLogs });
  return res.record;
};

export const parkCurrentCart = (label) => async (dispatch, getState) => {
  const { cartItems } = getState();
  if (!cartItems.items || cartItems.items.length === 0) {
    throw new Error('Cannot hold an empty cart.');
  }
  const parkedCarts = await saveParkedCart({ label, cartState: cartItems });
  dispatch({ type: SET_PARKED_CARTS, payload: parkedCarts });
  dispatch(clearCart());
  return parkedCarts;
};

export const resumeParkedCart = (parkedItem) => async (dispatch) => {
  if (!parkedItem) return;
  dispatch(loadCartState(parkedItem.cartState));
  const parkedCarts = await removeParkedCart(parkedItem.id);
  dispatch({ type: SET_PARKED_CARTS, payload: parkedCarts });
};

export const discardParkedCart = (parkId) => async (dispatch) => {
  const parkedCarts = await removeParkedCart(parkId);
  dispatch({ type: SET_PARKED_CARTS, payload: parkedCarts });
};

export const updatePOSSettings = (partial) => async (dispatch) => {
  const settings = await saveSettings(partial);
  dispatch({ type: SET_POS_SETTINGS, payload: settings });
  return settings;
};

export const checkoutSale = ({
  paymentMethod = 'Cash',
  utangCustomerId = '',
  amountTendered,
  cashier = 'Cashier 1',
  note = '',
}) => async (dispatch, getState) => {
  const { cartItems } = getState();
  const totals = computeCartTotals(cartItems.items, {
    discountType: cartItems.discountType,
    discountValue: cartItems.discountValue,
    taxRate: cartItems.taxRate,
    taxInclusive: cartItems.taxInclusive,
  });

  if (paymentMethod === 'Utang' && !utangCustomerId) {
    throw new Error('Please select a customer (suki) for Utang checkout.');
  }

  const tendered =
    paymentMethod === 'Cash'
      ? Number(amountTendered ?? totals.total)
      : paymentMethod === 'Utang'
        ? 0
        : totals.total;

  if (paymentMethod === 'Cash' && tendered < totals.total) {
    throw new Error('Cash tendered is less than the total amount due.');
  }

  const changeDue = paymentMethod === 'Cash' ? Math.max(0, tendered - totals.total) : 0;

  const result = await completeSaleTransaction({
    items: totals.items,
    subtotal: totals.subtotal,
    discountType: cartItems.discountType,
    discountValue: cartItems.discountValue,
    discountAmount: totals.discountAmount,
    taxRate: cartItems.taxRate,
    taxInclusive: cartItems.taxInclusive,
    taxAmount: totals.taxAmount,
    total: totals.total,
    paymentMethod,
    utangCustomerId,
    amountTendered: tendered,
    changeDue,
    cashier,
    note,
  });

  dispatch({ type: SET_PRODUCTS, payload: result.products });
  dispatch({ type: SET_TRANSACTIONS, payload: result.transactions });
  if (result.utangCustomers) dispatch({ type: SET_UTANG_CUSTOMERS, payload: result.utangCustomers });
  if (result.utangEntries) dispatch({ type: SET_UTANG_ENTRIES, payload: result.utangEntries });
  if (result.historyLogs) dispatch({ type: SET_HISTORY_LOGS, payload: result.historyLogs });
  dispatch(clearCart());

  return result.transaction;
};

export const resetDemoStore = () => async (dispatch) => {
  const data = await resetDemoData();
  dispatch(clearCart());
  dispatch({ type: LOAD_POS_STATE_SUCCESS, payload: data });
  return data;
};
