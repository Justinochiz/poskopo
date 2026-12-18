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
  SET_BOTTLE_DEPOSITS,
  SET_RECONCILIATIONS,
  SET_PARKED_CARTS,
  SET_POS_SETTINGS,
  SET_STORAGE_MODE,
} from '../constants.js';

const initialState = {
  loading: true,
  storageMode: 'local', // 'supabase' | 'local'
  products: [],
  categories: [],
  transactions: [],
  suppliers: [],
  historyLogs: [],
  utangCustomers: [],
  utangEntries: [],
  bottleDeposits: [],
  reconciliations: [],
  parkedCarts: [],
  settings: {
    storeName: 'JAYs POS',
    currencySymbol: '₱',
    defaultTaxRate: 0,
    taxInclusive: false,
    lowStockDefault: 5,
  },
};

const posReducer = (state = initialState, action) => {
  switch (action.type) {
    case SET_POS_LOADING:
      return { ...state, loading: Boolean(action.payload) };
    case LOAD_POS_STATE_SUCCESS:
      return {
        ...state,
        loading: false,
        storageMode: action.payload.storageMode || state.storageMode,
        products: action.payload.products || [],
        categories: action.payload.categories || [],
        transactions: action.payload.transactions || [],
        suppliers: action.payload.suppliers || [],
        historyLogs: action.payload.historyLogs || [],
        utangCustomers: action.payload.utangCustomers || [],
        utangEntries: action.payload.utangEntries || [],
        bottleDeposits: action.payload.bottleDeposits || [],
        reconciliations: action.payload.reconciliations || [],
        parkedCarts: action.payload.parkedCarts || [],
        settings: action.payload.settings || state.settings,
      };
    case SET_PRODUCTS:
      return { ...state, products: action.payload };
    case SET_CATEGORIES:
      return { ...state, categories: action.payload };
    case SET_TRANSACTIONS:
      return { ...state, transactions: action.payload };
    case SET_SUPPLIERS:
      return { ...state, suppliers: action.payload };
    case SET_HISTORY_LOGS:
      return { ...state, historyLogs: action.payload };
    case SET_UTANG_CUSTOMERS:
      return { ...state, utangCustomers: action.payload };
    case SET_UTANG_ENTRIES:
      return { ...state, utangEntries: action.payload };
    case SET_BOTTLE_DEPOSITS:
      return { ...state, bottleDeposits: action.payload };
    case SET_RECONCILIATIONS:
      return { ...state, reconciliations: action.payload };
    case SET_PARKED_CARTS:
      return { ...state, parkedCarts: action.payload };
    case SET_POS_SETTINGS:
      return { ...state, settings: action.payload };
    case SET_STORAGE_MODE:
      return { ...state, storageMode: action.payload };
    default:
      return state;
  }
};

export default posReducer;
