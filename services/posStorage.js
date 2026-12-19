import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import mime from 'mime';
import { decode } from 'base64-arraybuffer';
import {
  getCategoryId,
  getLocalDayRange,
  getProductId,
  normalizeCode,
  roundMoney,
} from '../utils/posCalculations';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const PRODUCT_IMAGE_BUCKET = 'product-images';
const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
const seedCategoriesRaw = require('../assets/data/categories.json');
const seedProductsRaw = require('../assets/data/products.json');

const STORAGE_KEYS = {
  PRODUCTS: 'pos:products:v1',
  CATEGORIES: 'pos:categories:v1',
  TRANSACTIONS: 'pos:transactions:v1',
  SUPPLIERS: 'pos:suppliers:v1',
  HISTORY_LOGS: 'pos:history_logs:v1',
  UTANG_CUSTOMERS: 'pos:utang_customers:v1',
  UTANG_ENTRIES: 'pos:utang_entries:v1',
  BOTTLE_DEPOSITS: 'pos:bottle_deposits:v1',
  RECONCILIATIONS: 'pos:reconciliations:v1',
  PARKED_CARTS: 'pos:parked_carts:v1',
  SETTINGS: 'pos:settings:v1',
};

const DEFAULT_SETTINGS = {
  storeName: 'JAYs POS',
  currencySymbol: '₱',
  defaultTaxRate: 0,
  taxInclusive: false,
  lowStockDefault: 5,
};

const makeSeedSuppliers = () => [
  {
    id: 'sup-1001',
    name: 'Metro Manila Wholesale Supply',
    contactPerson: 'Marco Santos',
    phone: '0917-555-0101',
    email: 'orders@mmwholesale.ph',
    address: 'Quezon City, Metro Manila',
    categories: 'Games, Electronics, Computers',
    leadTimeDays: 2,
    notes: 'Primary electronics & gaming distributor',
    totalRestocks: 0,
    totalSpent: 0,
    lastRestockedAt: null,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sup-1002',
    name: 'Prime Home & Garden Trading',
    contactPerson: 'Elena Reyes',
    phone: '0918-555-0244',
    email: 'supply@primehomegarden.ph',
    address: 'Makati City, Metro Manila',
    categories: 'Home, Garden',
    leadTimeDays: 3,
    notes: 'Outdoor & furniture bulk supplier',
    totalRestocks: 0,
    totalSpent: 0,
    lastRestockedAt: null,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sup-1003',
    name: 'Pacific Retail & Beauty Corp.',
    contactPerson: 'Carlo Mendoza',
    phone: '0919-555-0882',
    email: 'sales@pacificretail.ph',
    address: 'Pasig City, Metro Manila',
    categories: 'Beauty, General Merchandise',
    leadTimeDays: 1,
    notes: 'Same-week fast restock partner',
    totalRestocks: 0,
    totalSpent: 0,
    lastRestockedAt: null,
    updatedAt: new Date().toISOString(),
  },
];

const makeSeedUtangCustomers = () => [
  {
    id: 'suki-1001',
    name: 'Aling Nena (Kabilang Kanto)',
    phone: '0917-222-3344',
    address: 'Blk 4 Lot 9, Sampaguita St.',
    creditLimit: 1500,
    balance: 0,
    notes: 'Regular suki, nagbabayad tuwing Sabado',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'suki-1002',
    name: 'Kuya Jun (Tricycle Driver)',
    phone: '0918-444-5566',
    address: 'TODA Terminal',
    creditLimit: 800,
    balance: 0,
    notes: 'Araw-araw nagkakape at yelo',
    updatedAt: new Date().toISOString(),
  },
];

const makeSeedCategories = () =>
  seedCategoriesRaw.map((cat) => {
    const id = getCategoryId(cat) || `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return {
      id,
      _id: id,
      name: cat.name || 'General',
    };
  });

const makeSeedProducts = (categories) => {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  return seedProductsRaw.map((prod, index) => {
    const id = getProductId(prod) || `prod-${index + 1}`;
    const catId = getCategoryId(prod.category);
    const resolvedCategory = categoryMap.get(catId) || { id: catId, _id: catId, name: 'Uncategorized' };
    const seq = String(index + 1).padStart(2, '0');
    const price = Number(prod.price) || 0;
    return {
      id,
      _id: id,
      sku: prod.sku || `SKU-10${seq}`,
      barcode: prod.barcode || `4800001000${seq}0`,
      name: prod.name || `Item ${index + 1}`,
      brand: prod.brand || 'Generic',
      price,
      costPrice: prod.costPrice ?? roundMoney(price * 0.7),
      description: prod.description || '',
      image: prod.image || '',
      category: resolvedCategory,
      categoryId: resolvedCategory.id,
      countInStock: Number(prod.countInStock ?? 0),
      lowStockThreshold: Number(prod.lowStockThreshold ?? DEFAULT_SETTINGS.lowStockDefault),
      isFeatured: Boolean(prod.isFeatured),
      isTingi: Boolean(prod.isTingi),
      unitLabel: prod.unitLabel || 'pc',
      bulkUnitLabel: prod.bulkUnitLabel || '',
      unitsPerBulk: Math.max(1, Number(prod.unitsPerBulk) || 1),
      priceTiers: Array.isArray(prod.priceTiers) ? prod.priceTiers : [],
      bottleDeposit: Math.max(0, Number(prod.bottleDeposit) || 0),
      expirationDate: prod.expirationDate || null,
      updatedAt: new Date().toISOString(),
    };
  });
};

const safeParse = (raw, fallback) => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const hydrateProductsWithCategories = (products, categories) => {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  return products.map((p) => {
    const catId = p.categoryId || getCategoryId(p.category);
    const resolvedCategory =
      categoryMap.get(catId) || p.category || { id: catId, _id: catId, name: 'Uncategorized' };
    return {
      ...p,
      id: p.id || getProductId(p),
      _id: p.id || getProductId(p),
      categoryId: resolvedCategory.id || catId,
      category: resolvedCategory,
      countInStock: Math.max(0, Number(p.countInStock) || 0),
      lowStockThreshold: Math.max(0, Number(p.lowStockThreshold ?? 5)),
      price: Math.max(0, Number(p.price) || 0),
      isTingi: Boolean(p.isTingi),
      bulkPrice: Math.max(0, Number(p.bulkPrice) || 0),
      unitLabel: p.unitLabel || 'pc',
      bulkUnitLabel: p.bulkUnitLabel || '',
      unitsPerBulk: Math.max(1, Number(p.unitsPerBulk) || 1),
      priceTiers: Array.isArray(p.priceTiers) ? p.priceTiers : [],
      bottleDeposit: Math.max(0, Number(p.bottleDeposit) || 0),
      expirationDate: p.expirationDate || null,
    };
  });
};

const canonicalProductImageUrl = (value) => {
  const image = String(value ?? '').trim();
  return /^https:\/\/[^\s/?#]+(?:[/?#]|$)/i.test(image) ? image : '';
};

const mapProductFromRow = (row, categoryMap) => {
  const cat = categoryMap.get(row.category_id) || {
    id: row.category_id || '',
    _id: row.category_id || '',
    name: 'Uncategorized',
  };
  const image = canonicalProductImageUrl(row.image);
  if (row.image && !image) {
    console.warn(
      `Ignoring non-HTTPS product photo for ${row.id}; re-upload the photo from the admin form.`
    );
  }

  return {
    id: row.id,
    _id: row.id,
    sku: row.sku || '',
    barcode: row.barcode || '',
    name: row.name,
    brand: row.brand || 'Generic',
    price: Number(row.price) || 0,
    costPrice: Number(row.cost_price) || 0,
    description: row.description || '',
    image,
    imageAssetId: row.image_asset_id || '',
    categoryId: cat.id,
    category: cat,
    countInStock: Math.max(0, Number(row.count_in_stock) || 0),
    lowStockThreshold: Math.max(0, Number(row.low_stock_threshold ?? 5)),
    isFeatured: Boolean(row.is_featured),
    isTingi: Boolean(row.is_tingi),
    bulkPrice: Number(row.bulk_price) || 0,
    unitLabel: row.unit_label || 'pc',
    bulkUnitLabel: row.bulk_unit_label || '',
    unitsPerBulk: Math.max(1, Number(row.units_per_bulk) || 1),
    priceTiers: Array.isArray(row.price_tiers) ? row.price_tiers : [],
    bottleDeposit: Math.max(0, Number(row.bottle_deposit) || 0),
    expirationDate: row.expiration_date || null,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
};

const mapProductToRow = (prod) => ({
  id: prod.id,
  sku: prod.sku || '',
  barcode: prod.barcode || null,
  name: prod.name,
  brand: prod.brand || 'Generic',
  price: roundMoney(prod.price),
  cost_price: roundMoney(prod.costPrice ?? prod.price * 0.7),
  description: prod.description || '',
  image: prod.image || '',
  image_asset_id: prod.imageAssetId || '',
  category_id: prod.categoryId || null,
  count_in_stock: Math.max(0, Math.floor(Number(prod.countInStock) || 0)),
  low_stock_threshold: Math.max(0, Math.floor(Number(prod.lowStockThreshold ?? 5))),
  is_featured: Boolean(prod.isFeatured),
  is_tingi: Boolean(prod.isTingi),
  bulk_price: roundMoney(Math.max(0, Number(prod.bulkPrice) || 0)),
  unit_label: prod.unitLabel || 'pc',
  bulk_unit_label: prod.bulkUnitLabel || '',
  units_per_bulk: Math.max(1, Math.floor(Number(prod.unitsPerBulk) || 1)),
  price_tiers: Array.isArray(prod.priceTiers) ? prod.priceTiers : [],
  bottle_deposit: roundMoney(Math.max(0, Number(prod.bottleDeposit) || 0)),
  expiration_date: prod.expirationDate || null,
  updated_at: new Date().toISOString(),
});

const isDeviceImageUri = (uri) =>
  /^(file|content|ph|blob|data):/i.test(String(uri || ''));

const readImageBytes = async (uri) => {
  if (Platform.OS === 'web' || /^(blob|data):/i.test(uri)) {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error(`Unable to read the selected product photo (${response.status}).`);
    }
    return response.arrayBuffer();
  }

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return decode(base64);
};

const compressProductImage = async (uri, maxDimension, quality) => {
  const context = ImageManipulator.manipulate(uri, {
    maxWidth: maxDimension,
    maxHeight: maxDimension,
  });
  const image = await context.renderAsync();
  return image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
};

const uploadProductImage = async (uri, productId) => {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      'Connect this app to Supabase before saving product photos so they can sync across devices.'
    );
  }

  const sourceType = mime.getType(uri.split(/[?#]/, 1)[0]) || 'image/jpeg';
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(sourceType)) {
    throw new Error('Choose a JPEG, PNG, WebP, or AVIF product photo.');
  }

  let optimized = await compressProductImage(uri, 1600, 0.72);
  let bytes = await readImageBytes(optimized.uri);
  if (bytes.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
    optimized = await compressProductImage(uri, 1000, 0.55);
    bytes = await readImageBytes(optimized.uri);
  }
  if (bytes.byteLength > MAX_PRODUCT_IMAGE_BYTES) {
    throw new Error('Product photo is still over the 5 MB upload limit after compression.');
  }

  const contentType = 'image/jpeg';
  const safeProductId = String(productId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const assetId = `${safeProductId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.jpg`;
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(assetId, bytes, {
      cacheControl: '31536000',
      contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Unable to upload product photo: ${error.message}`);
  }

  const { data } = supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(assetId);
  if (!data?.publicUrl?.startsWith('https://')) {
    await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([assetId]);
    throw new Error('Supabase did not return a public HTTPS URL for the product photo.');
  }

  return { assetId, publicUrl: data.publicUrl };
};

const removeProductImage = async (assetId) => {
  if (!assetId || !supabase) return;
  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([assetId]);
  if (error) {
    console.warn('Supabase product image cleanup failed:', error.message);
  }
};

const mapTransactionFromRow = (row) => ({
  id: row.id,
  receiptNumber: row.receipt_number,
  createdAt: row.created_at,
  subtotal: Number(row.subtotal) || 0,
  discountType: row.discount_type || 'fixed',
  discountValue: Number(row.discount_value) || 0,
  discountAmount: Number(row.discount_amount) || 0,
  taxRate: Number(row.tax_rate) || 0,
  taxInclusive: Boolean(row.tax_inclusive),
  taxAmount: Number(row.tax_amount) || 0,
  bottleDepositTotal: Number(row.bottle_deposit_total) || 0,
  utangCustomerId: row.utang_customer_id || '',
  total: Number(row.total) || 0,
  paymentMethod: row.payment_method || 'Cash',
  amountTendered: Number(row.amount_tendered) || 0,
  changeDue: Number(row.change_due) || 0,
  cashier: row.cashier || 'Cashier 1',
  note: row.note || '',
  status: row.status || 'completed',
  items: (row.transaction_items || []).map((line) => ({
    productId: line.product_id,
    barcode: line.barcode || '',
    sku: line.sku || '',
    name: line.name,
    unitPrice: Number(line.unit_price) || 0,
    unitCost: line.unit_cost === null || line.unit_cost === undefined
      ? undefined
      : Number(line.unit_cost),
    quantity: Number(line.quantity) || 1,
    stockDeducted: Number(line.stock_deducted) || Number(line.quantity) || 1,
    sellMode: line.sell_mode || 'piece',
    lineDiscount: Number(line.line_discount) || 0,
    lineTotal: Number(line.line_total) || 0,
  })),
});

const mapSupplierFromRow = (row) => ({
  id: row.id,
  name: row.name,
  contactPerson: row.contact_person || '',
  phone: row.phone || '',
  email: row.email || '',
  address: row.address || '',
  categories: row.categories || '',
  leadTimeDays: Number(row.lead_time_days ?? 2),
  notes: row.notes || '',
  totalRestocks: Number(row.total_restocks) || 0,
  totalSpent: Number(row.total_spent) || 0,
  lastRestockedAt: row.last_restocked_at || null,
  updatedAt: row.updated_at || new Date().toISOString(),
});

const mapSupplierToRow = (sup) => ({
  id: sup.id,
  name: sup.name,
  contact_person: sup.contactPerson || '',
  phone: sup.phone || '',
  email: sup.email || '',
  address: sup.address || '',
  categories: sup.categories || '',
  lead_time_days: Math.max(0, Math.floor(Number(sup.leadTimeDays ?? 2))),
  notes: sup.notes || '',
  total_restocks: Math.max(0, Math.floor(Number(sup.totalRestocks) || 0)),
  total_spent: roundMoney(sup.totalSpent || 0),
  last_restocked_at: sup.lastRestockedAt || null,
  updated_at: new Date().toISOString(),
});

const mapLogFromRow = (row) => ({
  id: row.id,
  actionType: row.action_type || 'info',
  actor: row.actor || 'Admin',
  referenceId: row.reference_id || '',
  title: row.title || '',
  details: row.details || '',
  amount: Number(row.amount) || 0,
  unitsDelta: Number(row.units_delta) || 0,
  createdAt: row.created_at || new Date().toISOString(),
});

const mapUtangCustomerFromRow = (row) => ({
  id: row.id,
  name: row.name,
  phone: row.phone || '',
  address: row.address || '',
  creditLimit: Number(row.credit_limit ?? 1000),
  balance: roundMoney(row.balance || 0),
  notes: row.notes || '',
  updatedAt: row.updated_at || new Date().toISOString(),
});

const mapUtangCustomerToRow = (c) => ({
  id: c.id,
  name: c.name,
  phone: c.phone || '',
  address: c.address || '',
  credit_limit: roundMoney(Math.max(0, Number(c.creditLimit) || 0)),
  balance: roundMoney(Math.max(0, Number(c.balance) || 0)),
  notes: c.notes || '',
  updated_at: new Date().toISOString(),
});

const mapUtangEntryFromRow = (row) => ({
  id: row.id,
  customerId: row.customer_id,
  entryType: row.entry_type,
  amount: Number(row.amount) || 0,
  transactionId: row.transaction_id || '',
  note: row.note || '',
  actor: row.actor || 'Cashier 1',
  createdAt: row.created_at || new Date().toISOString(),
});

const mapBottleDepositFromRow = (row) => ({
  id: row.id,
  customerName: row.customer_name || 'Walk-in Suki',
  productId: row.product_id || '',
  itemName: row.item_name,
  qtyBottles: Number(row.qty_bottles) || 0,
  qtyCases: Number(row.qty_cases) || 0,
  depositAmount: Number(row.deposit_amount) || 0,
  status: row.status || 'held',
  transactionId: row.transaction_id || '',
  notes: row.notes || '',
  createdAt: row.created_at || new Date().toISOString(),
  returnedAt: row.returned_at || null,
});

const mapReconciliationFromRow = (row) => ({
  id: row.id,
  openingCash: Number(row.opening_cash) || 0,
  cashSales: Number(row.cash_sales) || 0,
  utangCollections: Number(row.utang_collections) || 0,
  bottleRefunds: Number(row.bottle_refunds) || 0,
  expectedCash: Number(row.expected_cash) || 0,
  countedCash: Number(row.counted_cash) || 0,
  variance: Number(row.variance) || 0,
  denominations: row.denominations || {},
  notes: row.notes || '',
  cashier: row.cashier || 'Admin',
  createdAt: row.created_at || new Date().toISOString(),
});

const loadLocalState = async () => {
  const [
    rawCats,
    rawProds,
    rawTxs,
    rawSups,
    rawLogs,
    rawUtangCusts,
    rawUtangEntries,
    rawBottles,
    rawRecons,
    rawParked,
    rawSettings,
  ] = await Promise.all([
    AsyncStorage.getItem(STORAGE_KEYS.CATEGORIES),
    AsyncStorage.getItem(STORAGE_KEYS.PRODUCTS),
    AsyncStorage.getItem(STORAGE_KEYS.TRANSACTIONS),
    AsyncStorage.getItem(STORAGE_KEYS.SUPPLIERS),
    AsyncStorage.getItem(STORAGE_KEYS.HISTORY_LOGS),
    AsyncStorage.getItem(STORAGE_KEYS.UTANG_CUSTOMERS),
    AsyncStorage.getItem(STORAGE_KEYS.UTANG_ENTRIES),
    AsyncStorage.getItem(STORAGE_KEYS.BOTTLE_DEPOSITS),
    AsyncStorage.getItem(STORAGE_KEYS.RECONCILIATIONS),
    AsyncStorage.getItem(STORAGE_KEYS.PARKED_CARTS),
    AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
  ]);

  let categories = safeParse(rawCats, null);
  if (!Array.isArray(categories) || categories.length === 0) {
    categories = makeSeedCategories();
    await AsyncStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  }

  let products = safeParse(rawProds, null);
  if (!Array.isArray(products)) {
    products = makeSeedProducts(categories);
    await AsyncStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  } else {
    products = hydrateProductsWithCategories(products, categories);
  }

  let suppliers = safeParse(rawSups, null);
  if (!Array.isArray(suppliers) || suppliers.length === 0) {
    suppliers = makeSeedSuppliers();
    await AsyncStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
  }

  let utangCustomers = safeParse(rawUtangCusts, null);
  if (!Array.isArray(utangCustomers)) {
    utangCustomers = makeSeedUtangCustomers();
    await AsyncStorage.setItem(STORAGE_KEYS.UTANG_CUSTOMERS, JSON.stringify(utangCustomers));
  }

  const transactions = safeParse(rawTxs, []);
  const historyLogs = safeParse(rawLogs, []);
  const utangEntries = safeParse(rawUtangEntries, []);
  const bottleDeposits = safeParse(rawBottles, []);
  const reconciliations = safeParse(rawRecons, []);
  const parkedCarts = safeParse(rawParked, []);
  const settings = { ...DEFAULT_SETTINGS, ...safeParse(rawSettings, {}) };

  return {
    categories,
    products,
    transactions,
    suppliers,
    historyLogs,
    utangCustomers,
    utangEntries,
    bottleDeposits,
    reconciliations,
    parkedCarts,
    settings,
    storageMode: 'local',
  };
};

const cacheLocalState = async ({
  categories,
  products,
  transactions,
  suppliers,
  historyLogs,
  utangCustomers,
  utangEntries,
  bottleDeposits,
  reconciliations,
  parkedCarts,
}) => {
  const writes = [];
  if (categories) writes.push(AsyncStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories)));
  if (products) writes.push(AsyncStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products)));
  if (transactions) writes.push(AsyncStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions)));
  if (suppliers) writes.push(AsyncStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers)));
  if (historyLogs) writes.push(AsyncStorage.setItem(STORAGE_KEYS.HISTORY_LOGS, JSON.stringify(historyLogs)));
  if (utangCustomers) writes.push(AsyncStorage.setItem(STORAGE_KEYS.UTANG_CUSTOMERS, JSON.stringify(utangCustomers)));
  if (utangEntries) writes.push(AsyncStorage.setItem(STORAGE_KEYS.UTANG_ENTRIES, JSON.stringify(utangEntries)));
  if (bottleDeposits) writes.push(AsyncStorage.setItem(STORAGE_KEYS.BOTTLE_DEPOSITS, JSON.stringify(bottleDeposits)));
  if (reconciliations) writes.push(AsyncStorage.setItem(STORAGE_KEYS.RECONCILIATIONS, JSON.stringify(reconciliations)));
  if (parkedCarts) writes.push(AsyncStorage.setItem(STORAGE_KEYS.PARKED_CARTS, JSON.stringify(parkedCarts)));
  await Promise.all(writes);
};

const appendHistoryLog = async ({
  actionType,
  actor = 'Admin',
  referenceId = '',
  title,
  details = '',
  amount = 0,
  unitsDelta = 0,
}) => {
  const entry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actionType,
    actor,
    referenceId,
    title,
    details,
    amount: roundMoney(amount),
    unitsDelta: Math.trunc(Number(unitsDelta) || 0),
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('history_logs').insert({
        id: entry.id,
        action_type: entry.actionType,
        actor: entry.actor,
        reference_id: entry.referenceId,
        title: entry.title,
        details: entry.details,
        amount: entry.amount,
        units_delta: entry.unitsDelta,
        created_at: entry.createdAt,
      });
    } catch (err) {
      console.warn('Supabase history log insert skipped:', err?.message || err);
    }
  }

  const currentLogs = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.HISTORY_LOGS), []);
  const nextLogs = [entry, ...currentLogs].slice(0, 400);
  await AsyncStorage.setItem(STORAGE_KEYS.HISTORY_LOGS, JSON.stringify(nextLogs));
  return nextLogs;
};

const fetchSupabaseState = async () => {
  const [catRes, prodRes, txRes] = await Promise.all([
    supabase.from('categories').select('id, name').order('name', { ascending: true }),
    supabase.from('products').select('*').order('updated_at', { ascending: false }),
    supabase
      .from('transactions')
      .select('*, transaction_items(*)')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (catRes.error) throw catRes.error;
  if (prodRes.error) throw prodRes.error;
  if (txRes.error) throw txRes.error;

  let categories = (catRes.data || []).map((c) => ({ id: c.id, _id: c.id, name: c.name }));
  if (categories.length === 0) {
    categories = makeSeedCategories();
    await supabase.from('categories').upsert(categories.map((c) => ({ id: c.id, name: c.name })));
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  let products = (prodRes.data || []).map((row) => mapProductFromRow(row, categoryMap));
  if (products.length === 0) {
    products = makeSeedProducts(categories);
    await supabase.from('products').upsert(products.map(mapProductToRow));
  }

  const transactions = (txRes.data || []).map(mapTransactionFromRow);

  let suppliers = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.SUPPLIERS), null);
  try {
    const supRes = await supabase.from('suppliers').select('*').order('name', { ascending: true });
    if (!supRes.error && Array.isArray(supRes.data)) {
      if (supRes.data.length === 0) {
        suppliers = makeSeedSuppliers();
        await supabase.from('suppliers').upsert(suppliers.map(mapSupplierToRow));
      } else {
        suppliers = supRes.data.map(mapSupplierFromRow);
      }
    }
  } catch {
    if (!Array.isArray(suppliers)) suppliers = makeSeedSuppliers();
  }
  if (!Array.isArray(suppliers) || suppliers.length === 0) {
    suppliers = makeSeedSuppliers();
  }

  let historyLogs = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.HISTORY_LOGS), []);
  try {
    const logRes = await supabase
      .from('history_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(250);
    if (!logRes.error && Array.isArray(logRes.data)) {
      historyLogs = logRes.data.map(mapLogFromRow);
    }
  } catch {
    // keep local fallback
  }

  let utangCustomers = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.UTANG_CUSTOMERS), null);
  try {
    const ucRes = await supabase.from('utang_customers').select('*').order('name', { ascending: true });
    if (!ucRes.error && Array.isArray(ucRes.data)) {
      utangCustomers = ucRes.data.map(mapUtangCustomerFromRow);
    }
  } catch {
    if (!Array.isArray(utangCustomers)) utangCustomers = makeSeedUtangCustomers();
  }
  if (!Array.isArray(utangCustomers)) utangCustomers = makeSeedUtangCustomers();

  let utangEntries = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.UTANG_ENTRIES), []);
  try {
    const ueRes = await supabase
      .from('utang_entries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (!ueRes.error && Array.isArray(ueRes.data)) {
      utangEntries = ueRes.data.map(mapUtangEntryFromRow);
    }
  } catch {
    // local fallback
  }

  let bottleDeposits = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.BOTTLE_DEPOSITS), []);
  try {
    const bRes = await supabase
      .from('bottle_deposits')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (!bRes.error && Array.isArray(bRes.data)) {
      bottleDeposits = bRes.data.map(mapBottleDepositFromRow);
    }
  } catch {
    // local fallback
  }

  let reconciliations = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.RECONCILIATIONS), []);
  try {
    const rRes = await supabase
      .from('cash_reconciliations')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60);
    if (!rRes.error && Array.isArray(rRes.data)) {
      reconciliations = rRes.data.map(mapReconciliationFromRow);
    }
  } catch {
    // local fallback
  }

  const parkedCarts = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.PARKED_CARTS), []);

  await cacheLocalState({
    categories,
    products,
    transactions,
    suppliers,
    historyLogs,
    utangCustomers,
    utangEntries,
    bottleDeposits,
    reconciliations,
  });

  const settings = {
    ...DEFAULT_SETTINGS,
    ...safeParse(await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS), {}),
  };

  return {
    categories,
    products,
    transactions,
    suppliers,
    historyLogs,
    utangCustomers,
    utangEntries,
    bottleDeposits,
    reconciliations,
    parkedCarts,
    settings,
    storageMode: 'supabase',
  };
};

export const loadPOSState = async () => {
  if (isSupabaseConfigured() && supabase) {
    try {
      return await fetchSupabaseState();
    } catch (err) {
      console.warn('Supabase load failed, using local cache:', err?.message || err);
    }
  }
  return loadLocalState();
};

export const fetchTransactionsForDay = async (date) => {
  const range = getLocalDayRange(date);
  if (!range) throw new Error('Invalid sales report date.');
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured.');
  }

  const pageSize = 500;
  const transactions = [];
  let offset = 0;
  let hasMore = true;

  while (hasMore) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*, transaction_items(*)')
      .eq('status', 'completed')
      .gte('created_at', range.start.toISOString())
      .lt('created_at', range.end.toISOString())
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    const page = data || [];
    transactions.push(...page.map(mapTransactionFromRow));
    hasMore = page.length === pageSize;
    offset += pageSize;
  }

  return transactions;
};

export const resetDemoData = async () => {
  const categories = makeSeedCategories();
  const products = makeSeedProducts(categories);
  const suppliers = makeSeedSuppliers();
  const utangCustomers = makeSeedUtangCustomers();
  const transactions = [];
  const historyLogs = [];
  const utangEntries = [];
  const bottleDeposits = [];
  const reconciliations = [];
  const parkedCarts = [];

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('transaction_items').delete().neq('id', 0);
      await supabase.from('transactions').delete().neq('id', '');
      await supabase.from('products').delete().neq('id', '');
      await supabase.from('categories').delete().neq('id', '');
      await supabase.from('categories').upsert(categories.map((c) => ({ id: c.id, name: c.name })));
      await supabase.from('products').upsert(products.map(mapProductToRow));
      await supabase.from('suppliers').upsert(suppliers.map(mapSupplierToRow));
      await supabase.from('utang_customers').upsert(utangCustomers.map(mapUtangCustomerToRow));
    } catch (err) {
      console.warn('Supabase reset error:', err?.message || err);
    }
  }

  await cacheLocalState({
    categories,
    products,
    transactions,
    suppliers,
    historyLogs,
    utangCustomers,
    utangEntries,
    bottleDeposits,
    reconciliations,
    parkedCarts,
  });

  return {
    categories,
    products,
    transactions,
    suppliers,
    historyLogs,
    utangCustomers,
    utangEntries,
    bottleDeposits,
    reconciliations,
    parkedCarts,
    settings: DEFAULT_SETTINGS,
    storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
  };
};

export const saveSettings = async (partial) => {
  const current = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS), DEFAULT_SETTINGS);
  const updated = { ...DEFAULT_SETTINGS, ...current, ...partial };
  await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
  return updated;
};

export const upsertProduct = async (input, actor = 'Admin') => {
  const { categories, products } = await loadPOSState();
  const id = input.id || getProductId(input) || `prod-${Date.now()}`;
  const catId = input.categoryId || getCategoryId(input.category) || (categories[0]?.id ?? '');
  const resolvedCategory = categories.find((c) => c.id === catId) || {
    id: catId,
    _id: catId,
    name: 'Uncategorized',
  };

  const barcode = normalizeCode(input.barcode);
  if (barcode) {
    const duplicate = products.find(
      (p) => p.id !== id && normalizeCode(p.barcode).toLowerCase() === barcode.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Barcode "${barcode}" is already assigned to "${duplicate.name}".`);
    }
  }

  const existing = products.find((p) => p.id === id);
  const price = roundMoney(Math.max(0, Number(input.price) || 0));
  const record = {
    ...(existing || {}),
    id,
    _id: id,
    sku: normalizeCode(input.sku) || existing?.sku || `SKU-${String(Date.now()).slice(-5)}`,
    barcode,
    name: normalizeCode(input.name),
    brand: normalizeCode(input.brand) || 'Generic',
    price,
    costPrice: roundMoney(Math.max(0, Number(input.costPrice ?? existing?.costPrice ?? price * 0.7))),
    description: input.description ?? existing?.description ?? '',
    image: input.image ?? existing?.image ?? '',
    imageAssetId: input.imageAssetId ?? existing?.imageAssetId ?? '',
    categoryId: resolvedCategory.id,
    category: resolvedCategory,
    countInStock: Math.max(0, Math.floor(Number(input.countInStock ?? existing?.countInStock ?? 0))),
    lowStockThreshold: Math.max(
      0,
      Math.floor(Number(input.lowStockThreshold ?? existing?.lowStockThreshold ?? 5))
    ),
    isFeatured: Boolean(input.isFeatured ?? existing?.isFeatured ?? false),
    isTingi: Boolean(input.isTingi ?? existing?.isTingi ?? false),
    bulkPrice: roundMoney(
      Math.max(0, Number(input.bulkPrice ?? existing?.bulkPrice ?? 0) || 0)
    ),
    unitLabel: normalizeCode(input.unitLabel) || existing?.unitLabel || 'pc',
    bulkUnitLabel: normalizeCode(input.bulkUnitLabel ?? existing?.bulkUnitLabel ?? ''),
    unitsPerBulk: Math.max(1, Math.floor(Number(input.unitsPerBulk ?? existing?.unitsPerBulk ?? 1))),
    priceTiers: Array.isArray(input.priceTiers)
      ? input.priceTiers
      : existing?.priceTiers || [],
    bottleDeposit: roundMoney(
      Math.max(0, Number(input.bottleDeposit ?? existing?.bottleDeposit ?? 0))
    ),
    expirationDate:
      input.expirationDate !== undefined
        ? normalizeCode(input.expirationDate) || null
        : existing?.expirationDate || null,
    updatedAt: new Date().toISOString(),
  };

  let uploadedAssetId = '';
  if (isDeviceImageUri(record.image)) {
    const uploaded = await uploadProductImage(record.image, id);
    record.image = uploaded.publicUrl;
    record.imageAssetId = uploaded.assetId;
    uploadedAssetId = uploaded.assetId;
  } else if (record.image && !record.image.startsWith('https://')) {
    throw new Error('Product photo URL must use HTTPS.');
  }

  if (isSupabaseConfigured() && supabase) {
    try {
      const { error } = await supabase.from('products').upsert(mapProductToRow(record));
      if (error) throw new Error(error.message);
    } catch (error) {
      if (uploadedAssetId) await removeProductImage(uploadedAssetId);
      throw error;
    }
  } else if (uploadedAssetId) {
    await removeProductImage(uploadedAssetId);
    throw new Error('Supabase is not configured; the product photo could not be saved.');
  }

  if (
    existing?.imageAssetId &&
    record.imageAssetId &&
    existing.imageAssetId !== record.imageAssetId
  ) {
    await removeProductImage(existing.imageAssetId);
  }

  const nextProducts = existing
    ? products.map((p) => (p.id === id ? record : p))
    : [record, ...products];

  await cacheLocalState({ products: nextProducts });
  const historyLogs = await appendHistoryLog({
    actionType: existing ? 'product_update' : 'product_create',
    actor,
    referenceId: record.sku || record.id,
    title: existing ? `Updated product: ${record.name}` : `Added product: ${record.name}`,
    details: `Price: ₱${record.price.toFixed(2)} • Stock: ${record.countInStock} ${record.unitLabel}`,
    amount: record.price,
    unitsDelta: existing ? record.countInStock - existing.countInStock : record.countInStock,
  });

  return { product: record, products: nextProducts, historyLogs };
};

export const adjustProductStock = async (productId, delta, actor = 'Admin') => {
  const { products } = await loadPOSState();
  const target = products.find((p) => p.id === productId);
  if (!target) throw new Error('Product not found.');

  const cleanDelta = Math.trunc(Number(delta) || 0);
  const nextStock = Math.max(0, target.countInStock + cleanDelta);
  const updated = {
    ...target,
    countInStock: nextStock,
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase
      .from('products')
      .update({ count_in_stock: nextStock, updated_at: updated.updatedAt })
      .eq('id', productId);
    if (error) throw new Error(error.message);
  }

  const nextProducts = products.map((p) => (p.id === productId ? updated : p));
  await cacheLocalState({ products: nextProducts });
  const historyLogs = await appendHistoryLog({
    actionType: 'restock',
    actor,
    referenceId: updated.sku || updated.id,
    title: `Restocked ${updated.name}`,
    details: `${target.countInStock} -> ${nextStock} units (${cleanDelta >= 0 ? `+${cleanDelta}` : cleanDelta})`,
    amount: roundMoney((updated.costPrice || 0) * Math.max(0, cleanDelta)),
    unitsDelta: cleanDelta,
  });

  return { product: updated, products: nextProducts, historyLogs };
};

export const deleteProductById = async (productId, actor = 'Admin') => {
  const { products } = await loadLocalState();
  const removed = products.find((p) => p.id === productId);

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (error) throw new Error(error.message);
  }

  if (removed?.imageAssetId) await removeProductImage(removed.imageAssetId);

  const nextProducts = products.filter((p) => p.id !== productId);
  await cacheLocalState({ products: nextProducts });
  const historyLogs = await appendHistoryLog({
    actionType: 'product_delete',
    actor,
    referenceId: removed?.sku || productId,
    title: `Deleted product: ${removed?.name || productId}`,
    details: removed ? `Removed with ${removed.countInStock} remaining units` : '',
    unitsDelta: removed ? -removed.countInStock : 0,
  });

  return { products: nextProducts, historyLogs };
};

export const upsertCategory = async (name, actor = 'Admin') => {
  const cleanName = normalizeCode(name);
  if (!cleanName) throw new Error('Category name is required.');
  const { categories } = await loadPOSState();
  const exists = categories.some((c) => c.name.toLowerCase() === cleanName.toLowerCase());
  if (exists) throw new Error(`Category "${cleanName}" already exists.`);

  const id = `cat-${Date.now()}`;
  const created = { id, _id: id, name: cleanName };

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase.from('categories').insert({ id, name: cleanName });
    if (error) throw new Error(error.message);
  }

  const nextCategories = [...categories, created];
  await cacheLocalState({ categories: nextCategories });
  const historyLogs = await appendHistoryLog({
    actionType: 'category_save',
    actor,
    referenceId: id,
    title: `Added category: ${cleanName}`,
    details: 'Catalog category created',
  });
  return { category: created, categories: nextCategories, historyLogs };
};

export const deleteCategoryById = async (categoryId, actor = 'Admin') => {
  const { categories } = await loadLocalState();
  const target = categories.find((c) => c.id === categoryId);

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase.from('categories').delete().eq('id', categoryId);
    if (error) throw new Error(error.message);
  }

  const nextCategories = categories.filter((c) => c.id !== categoryId);
  await cacheLocalState({ categories: nextCategories });
  const historyLogs = await appendHistoryLog({
    actionType: 'category_delete',
    actor,
    referenceId: categoryId,
    title: `Removed category: ${target?.name || categoryId}`,
    details: 'Catalog category deleted',
  });
  return { categories: nextCategories, historyLogs };
};

export const upsertSupplier = async (input, actor = 'Admin') => {
  const cleanName = normalizeCode(input.name);
  if (!cleanName) throw new Error('Supplier name is required.');

  const { suppliers } = await loadPOSState();
  const id = input.id || `sup-${Date.now()}`;
  const existing = suppliers.find((s) => s.id === id);

  const record = {
    ...(existing || {}),
    id,
    name: cleanName,
    contactPerson: normalizeCode(input.contactPerson),
    phone: normalizeCode(input.phone),
    email: normalizeCode(input.email),
    address: normalizeCode(input.address),
    categories: normalizeCode(input.categories),
    leadTimeDays: Math.max(0, Math.floor(Number(input.leadTimeDays ?? existing?.leadTimeDays ?? 2))),
    notes: normalizeCode(input.notes),
    totalRestocks: Number(existing?.totalRestocks || 0),
    totalSpent: roundMoney(existing?.totalSpent || 0),
    lastRestockedAt: existing?.lastRestockedAt || null,
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      const { error } = await supabase.from('suppliers').upsert(mapSupplierToRow(record));
      if (error) throw new Error(error.message);
    } catch (err) {
      console.warn('Supabase supplier upsert skipped:', err?.message || err);
    }
  }

  const nextSuppliers = existing
    ? suppliers.map((s) => (s.id === id ? record : s))
    : [record, ...suppliers];
  await cacheLocalState({ suppliers: nextSuppliers });

  const historyLogs = await appendHistoryLog({
    actionType: 'supplier_save',
    actor,
    referenceId: record.id,
    title: existing ? `Updated supplier: ${record.name}` : `Added supplier: ${record.name}`,
    details: record.contactPerson ? `Contact: ${record.contactPerson}` : 'Supplier directory updated',
  });

  return { supplier: record, suppliers: nextSuppliers, historyLogs };
};

export const deleteSupplierById = async (supplierId, actor = 'Admin') => {
  const { suppliers } = await loadLocalState();
  const target = suppliers.find((s) => s.id === supplierId);

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('suppliers').delete().eq('id', supplierId);
    } catch (err) {
      console.warn('Supabase supplier delete skipped:', err?.message || err);
    }
  }

  const nextSuppliers = suppliers.filter((s) => s.id !== supplierId);
  await cacheLocalState({ suppliers: nextSuppliers });

  const historyLogs = await appendHistoryLog({
    actionType: 'supplier_delete',
    actor,
    referenceId: supplierId,
    title: `Removed supplier: ${target?.name || supplierId}`,
    details: 'Supplier deleted from directory',
  });

  return { suppliers: nextSuppliers, historyLogs };
};

export const commitBulkRestock = async ({
  supplierId = '',
  referenceNo = '',
  notes = '',
  items = [],
  actor = 'Admin',
}) => {
  const cleanItems = items
    .map((i) => ({
      productId: i.productId,
      addQty: Math.max(0, Math.floor(Number(i.addQty) || 0)),
      newCostPrice:
        i.newCostPrice !== undefined && i.newCostPrice !== ''
          ? roundMoney(Math.max(0, Number(i.newCostPrice) || 0))
          : undefined,
    }))
    .filter((i) => i.productId && i.addQty > 0);

  if (cleanItems.length === 0) {
    throw new Error('Add at least one product with a restock quantity greater than 0.');
  }

  const { products, suppliers } = await loadPOSState();
  const itemMap = new Map(cleanItems.map((i) => [i.productId, i]));
  const nowIso = new Date().toISOString();

  let totalUnitsAdded = 0;
  let totalBatchCost = 0;
  const lineSummaries = [];

  const nextProducts = products.map((prod) => {
    const restock = itemMap.get(prod.id);
    if (!restock) return prod;
    const cost = restock.newCostPrice ?? Number(prod.costPrice ?? prod.price * 0.7);
    const nextStock = Math.max(0, Number(prod.countInStock || 0) + restock.addQty);
    totalUnitsAdded += restock.addQty;
    totalBatchCost = roundMoney(totalBatchCost + cost * restock.addQty);
    lineSummaries.push(`${prod.name} (+${restock.addQty})`);
    return {
      ...prod,
      countInStock: nextStock,
      costPrice: cost,
      updatedAt: nowIso,
    };
  });

  if (isSupabaseConfigured() && supabase) {
    const touchedRows = nextProducts.filter((p) => itemMap.has(p.id)).map(mapProductToRow);
    const { error } = await supabase.from('products').upsert(touchedRows);
    if (error) throw new Error(error.message);
  }

  let nextSuppliers = suppliers;
  const supplier = suppliers.find((s) => s.id === supplierId);
  if (supplier) {
    const updatedSupplier = {
      ...supplier,
      totalRestocks: Number(supplier.totalRestocks || 0) + 1,
      totalSpent: roundMoney(Number(supplier.totalSpent || 0) + totalBatchCost),
      lastRestockedAt: nowIso,
      updatedAt: nowIso,
    };
    nextSuppliers = suppliers.map((s) => (s.id === supplier.id ? updatedSupplier : s));
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.from('suppliers').upsert(mapSupplierToRow(updatedSupplier));
      } catch {
        // graceful fallback
      }
    }
  }

  await cacheLocalState({ products: nextProducts, suppliers: nextSuppliers });

  const poRef = normalizeCode(referenceNo) || `PO-${Date.now().toString().slice(-6)}`;
  const historyLogs = await appendHistoryLog({
    actionType: 'bulk_restock',
    actor,
    referenceId: poRef,
    title: `Bulk Restock ${poRef} (${cleanItems.length} SKUs, +${totalUnitsAdded} units)`,
    details: `${supplier ? `Supplier: ${supplier.name} • ` : ''}${lineSummaries
      .slice(0, 4)
      .join(', ')}${lineSummaries.length > 4 ? ` +${lineSummaries.length - 4} more` : ''}${
      notes ? ` • Note: ${notes}` : ''
    }`,
    amount: totalBatchCost,
    unitsDelta: totalUnitsAdded,
  });

  return {
    referenceNo: poRef,
    totalUnitsAdded,
    totalBatchCost,
    products: nextProducts,
    suppliers: nextSuppliers,
    historyLogs,
  };
};

// ---------------- UTANG LEDGER ----------------
export const upsertUtangCustomer = async (input, actor = 'Admin') => {
  const cleanName = normalizeCode(input.name);
  if (!cleanName) throw new Error('Customer name is required.');
  const { utangCustomers } = await loadLocalState();
  const id = input.id || `suki-${Date.now()}`;
  const existing = utangCustomers.find((c) => c.id === id);

  const record = {
    ...(existing || {}),
    id,
    name: cleanName,
    phone: normalizeCode(input.phone),
    address: normalizeCode(input.address),
    creditLimit: roundMoney(Math.max(0, Number(input.creditLimit ?? existing?.creditLimit ?? 1000))),
    balance: roundMoney(Math.max(0, Number(existing?.balance ?? input.balance ?? 0))),
    notes: normalizeCode(input.notes),
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      const { error } = await supabase.from('utang_customers').upsert(mapUtangCustomerToRow(record));
      if (error) throw new Error(error.message);
    } catch (err) {
      console.warn('Supabase utang customer upsert skipped:', err?.message || err);
    }
  }

  const nextCustomers = existing
    ? utangCustomers.map((c) => (c.id === id ? record : c))
    : [record, ...utangCustomers];
  await cacheLocalState({ utangCustomers: nextCustomers });

  const historyLogs = await appendHistoryLog({
    actionType: 'utang_customer',
    actor,
    referenceId: record.id,
    title: existing ? `Updated suki: ${record.name}` : `Added suki: ${record.name}`,
    details: `Credit Limit: ₱${record.creditLimit.toFixed(2)}`,
  });

  return { customer: record, utangCustomers: nextCustomers, historyLogs };
};

export const deleteUtangCustomerById = async (customerId) => {
  const { utangCustomers } = await loadLocalState();
  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('utang_customers').delete().eq('id', customerId);
    } catch {
      // fallback
    }
  }
  const nextCustomers = utangCustomers.filter((c) => c.id !== customerId);
  await cacheLocalState({ utangCustomers: nextCustomers });
  return nextCustomers;
};

export const recordUtangHulog = async ({ customerId, amount, note = '', actor = 'Cashier 1' }) => {
  const payAmount = roundMoney(Math.max(0, Number(amount) || 0));
  if (payAmount <= 0) throw new Error('Enter a valid hulog amount.');

  const { utangCustomers, utangEntries } = await loadLocalState();
  const target = utangCustomers.find((c) => c.id === customerId);
  if (!target) throw new Error('Customer not found.');
  if (payAmount > target.balance) {
    throw new Error('Hulog cannot be more than the customer balance.');
  }

  const nextBalance = roundMoney(Math.max(0, target.balance - payAmount));
  const updatedCustomer = {
    ...target,
    balance: nextBalance,
    updatedAt: new Date().toISOString(),
  };

  const entry = {
    id: `hulog-${Date.now()}`,
    customerId,
    entryType: 'hulog',
    amount: payAmount,
    transactionId: '',
    note: normalizeCode(note) || 'Utang partial payment (Hulog)',
    actor,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('utang_customers').upsert(mapUtangCustomerToRow(updatedCustomer));
      await supabase.from('utang_entries').insert({
        id: entry.id,
        customer_id: entry.customerId,
        entry_type: entry.entryType,
        amount: entry.amount,
        transaction_id: null,
        note: entry.note,
        actor: entry.actor,
        created_at: entry.createdAt,
      });
    } catch (err) {
      console.warn('Supabase hulog sync skipped:', err?.message || err);
    }
  }

  const nextCustomers = utangCustomers.map((c) => (c.id === customerId ? updatedCustomer : c));
  const nextEntries = [entry, ...utangEntries];
  await cacheLocalState({ utangCustomers: nextCustomers, utangEntries: nextEntries });

  const historyLogs = await appendHistoryLog({
    actionType: 'utang_hulog',
    actor,
    referenceId: entry.id,
    title: `Utang Hulog: ${target.name}`,
    details: `Paid ₱${payAmount.toFixed(2)} • Remaining balance: ₱${nextBalance.toFixed(2)}`,
    amount: payAmount,
  });

  return {
    utangCustomers: nextCustomers,
    utangEntries: nextEntries,
    historyLogs,
  };
};

// ---------------- BOTE / CASE DEPOSITS ----------------
export const addBottleDepositEntry = async (input, actor = 'Cashier 1') => {
  const { bottleDeposits } = await loadLocalState();
  const entry = {
    id: `bote-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    customerName: normalizeCode(input.customerName) || 'Walk-in Suki',
    productId: input.productId || '',
    itemName: normalizeCode(input.itemName) || 'Bottle / Case Deposit',
    qtyBottles: Math.max(0, Math.floor(Number(input.qtyBottles) || 0)),
    qtyCases: Math.max(0, Math.floor(Number(input.qtyCases) || 0)),
    depositAmount: roundMoney(Math.max(0, Number(input.depositAmount) || 0)),
    status: 'held',
    transactionId: input.transactionId || '',
    notes: normalizeCode(input.notes),
    createdAt: new Date().toISOString(),
    returnedAt: null,
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('bottle_deposits').insert({
        id: entry.id,
        customer_name: entry.customerName,
        product_id: entry.productId || null,
        item_name: entry.itemName,
        qty_bottles: entry.qtyBottles,
        qty_cases: entry.qtyCases,
        deposit_amount: entry.depositAmount,
        status: entry.status,
        transaction_id: entry.transactionId || null,
        notes: entry.notes,
        created_at: entry.createdAt,
      });
    } catch (err) {
      console.warn('Supabase bottle deposit skipped:', err?.message || err);
    }
  }

  const nextDeposits = [entry, ...bottleDeposits];
  await cacheLocalState({ bottleDeposits: nextDeposits });
  const historyLogs = await appendHistoryLog({
    actionType: 'bote_deposit',
    actor,
    referenceId: entry.id,
    title: `Bote Deposit Held: ${entry.customerName}`,
    details: `${entry.itemName} (${entry.qtyBottles} bote, ${entry.qtyCases} case)`,
    amount: entry.depositAmount,
  });

  return { bottleDeposits: nextDeposits, historyLogs };
};

export const refundBottleDeposit = async (depositId, actor = 'Cashier 1') => {
  const { bottleDeposits } = await loadLocalState();
  const target = bottleDeposits.find((b) => b.id === depositId);
  if (!target) throw new Error('Deposit record not found.');
  if (target.status === 'returned') return { bottleDeposits };

  const returnedAt = new Date().toISOString();
  const updated = { ...target, status: 'returned', returnedAt };

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase
        .from('bottle_deposits')
        .update({ status: 'returned', returned_at: returnedAt })
        .eq('id', depositId);
    } catch {
      // fallback
    }
  }

  const nextDeposits = bottleDeposits.map((b) => (b.id === depositId ? updated : b));
  await cacheLocalState({ bottleDeposits: nextDeposits });

  const historyLogs = await appendHistoryLog({
    actionType: 'bote_refund',
    actor,
    referenceId: depositId,
    title: `Bote Returned & Refunded: ${target.customerName}`,
    details: `${target.itemName} • Refunded ₱${Number(target.depositAmount).toFixed(2)}`,
    amount: target.depositAmount,
  });

  return { bottleDeposits: nextDeposits, historyLogs };
};

// ---------------- BILANG NG KAHA ----------------
export const saveKahaReconciliation = async (input) => {
  const { reconciliations } = await loadLocalState();
  const record = {
    id: `kaha-${Date.now()}`,
    openingCash: roundMoney(input.openingCash),
    cashSales: roundMoney(input.cashSales),
    utangCollections: roundMoney(input.utangCollections),
    bottleRefunds: roundMoney(input.bottleRefunds),
    expectedCash: roundMoney(input.expectedCash),
    countedCash: roundMoney(input.countedCash),
    variance: roundMoney(input.variance),
    denominations: input.denominations || {},
    notes: normalizeCode(input.notes),
    cashier: input.cashier || 'Admin',
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured() && supabase) {
    try {
      await supabase.from('cash_reconciliations').insert({
        id: record.id,
        opening_cash: record.openingCash,
        cash_sales: record.cashSales,
        utang_collections: record.utangCollections,
        bottle_refunds: record.bottleRefunds,
        expected_cash: record.expectedCash,
        counted_cash: record.countedCash,
        variance: record.variance,
        denominations: record.denominations,
        notes: record.notes,
        cashier: record.cashier,
        created_at: record.createdAt,
      });
    } catch (err) {
      console.warn('Supabase kaha insert skipped:', err?.message || err);
    }
  }

  const nextRecons = [record, ...reconciliations];
  await cacheLocalState({ reconciliations: nextRecons });
  const historyLogs = await appendHistoryLog({
    actionType: 'kaha_close',
    actor: record.cashier,
    referenceId: record.id,
    title: `Bilang ng Kaha Saved (Counted ₱${record.countedCash.toFixed(2)})`,
    details: `Expected: ₱${record.expectedCash.toFixed(2)} • Variance: ${
      record.variance >= 0 ? `+₱${record.variance.toFixed(2)}` : `-₱${Math.abs(record.variance).toFixed(2)}`
    }`,
    amount: record.countedCash,
  });

  return { record, reconciliations: nextRecons, historyLogs };
};

// ---------------- HOLD / PARK CART ----------------
export const saveParkedCart = async ({ label, cartState }) => {
  const current = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.PARKED_CARTS), []);
  const parked = {
    id: `park-${Date.now()}`,
    label: normalizeCode(label) || `Parked Suki #${current.length + 1}`,
    cartState,
    createdAt: new Date().toISOString(),
  };
  const next = [parked, ...current];
  await AsyncStorage.setItem(STORAGE_KEYS.PARKED_CARTS, JSON.stringify(next));
  return next;
};

export const removeParkedCart = async (parkId) => {
  const current = safeParse(await AsyncStorage.getItem(STORAGE_KEYS.PARKED_CARTS), []);
  const next = current.filter((p) => p.id !== parkId);
  await AsyncStorage.setItem(STORAGE_KEYS.PARKED_CARTS, JSON.stringify(next));
  return next;
};

const generateReceiptNumber = (existingCount) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(existingCount + 1).padStart(4, '0');
  const rand = String(Math.floor(Math.random() * 90) + 10);
  return `POS-${y}${m}${d}-${seq}-${rand}`;
};

export const completeSaleTransaction = async ({
  items,
  subtotal,
  discountType,
  discountValue,
  discountAmount,
  taxRate,
  taxInclusive,
  taxAmount,
  total,
  paymentMethod,
  utangCustomerId = '',
  amountTendered,
  changeDue,
  cashier,
  note,
}) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Cannot complete checkout with an empty cart.');
  }

  const { products, transactions, utangCustomers, utangEntries } = await loadPOSState();
  const productMap = new Map(products.map((p) => [p.id, p]));

  if (paymentMethod === 'Utang') {
    const customer = utangCustomers.find((item) => item.id === utangCustomerId);
    if (!customer) {
      throw new Error('Select an existing suki profile before charging a sale to Utang.');
    }
    const currentBalance = Math.max(0, Number(customer.balance) || 0);
    const creditLimit = Math.max(0, Number(customer.creditLimit) || 0);
    if (roundMoney(currentBalance + (Number(total) || 0)) > creditLimit) {
      throw new Error('This sale exceeds the suki credit limit.');
    }
  }

  for (const line of items) {
    const prod = productMap.get(line.productId);
    if (!prod) {
      throw new Error(`Product "${line.name}" no longer exists in inventory.`);
    }
    const stockNeeded = Math.max(1, Number(line.stockDeducted ?? line.quantity) || 1);
    if (prod.countInStock < stockNeeded) {
      throw new Error(
        `Insufficient stock for "${prod.name}" (available: ${prod.countInStock}, needed: ${stockNeeded}).`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const transaction = {
    id: `tx-${Date.now()}`,
    receiptNumber: generateReceiptNumber(transactions.length),
    createdAt: nowIso,
    items: items.map((line) => ({
      productId: line.productId,
      barcode: line.barcode || '',
      sku: line.sku || '',
      name: line.name,
      unitPrice: roundMoney(line.unitPrice ?? line.price),
      unitCost: roundMoney(
        line.unitCost ?? productMap.get(line.productId)?.costPrice ?? 0
      ),
      quantity: line.quantity,
      stockDeducted: Math.max(1, Number(line.stockDeducted ?? line.quantity) || 1),
      sellMode: line.sellMode || 'piece',
      lineDiscount: roundMoney(line.lineDiscount || 0),
      lineTotal: roundMoney(line.lineTotal),
    })),
    subtotal: roundMoney(subtotal),
    discountType,
    discountValue: Number(discountValue) || 0,
    discountAmount: roundMoney(discountAmount),
    taxRate: Number(taxRate) || 0,
    taxInclusive: Boolean(taxInclusive),
    taxAmount: roundMoney(taxAmount),
    utangCustomerId: utangCustomerId || '',
    total: roundMoney(total),
    paymentMethod: paymentMethod || 'Cash',
    amountTendered: roundMoney(amountTendered ?? total),
    changeDue: roundMoney(changeDue ?? 0),
    cashier: cashier || 'Cashier 1',
    note: note || '',
    status: 'completed',
  };

  if (isSupabaseConfigured() && supabase) {
    const { error } = await supabase.rpc('complete_pos_sale', {
      p_tx: {
        id: transaction.id,
        receiptNumber: transaction.receiptNumber,
        createdAt: transaction.createdAt,
        subtotal: transaction.subtotal,
        discountType: transaction.discountType,
        discountValue: transaction.discountValue,
        discountAmount: transaction.discountAmount,
        taxRate: transaction.taxRate,
        taxInclusive: transaction.taxInclusive,
        taxAmount: transaction.taxAmount,
        utangCustomerId: transaction.utangCustomerId,
        total: transaction.total,
        paymentMethod: transaction.paymentMethod,
        amountTendered: transaction.amountTendered,
        changeDue: transaction.changeDue,
        cashier: transaction.cashier,
        note: transaction.note,
        status: transaction.status,
      },
      p_items: transaction.items,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  const nextProducts = products.map((prod) => {
    const soldLines = items.filter((line) => line.productId === prod.id);
    if (soldLines.length === 0) return prod;
    const deducted = soldLines.reduce(
      (s, l) => s + Math.max(1, Number(l.stockDeducted ?? l.quantity) || 1),
      0
    );
    return {
      ...prod,
      countInStock: Math.max(0, prod.countInStock - deducted),
      updatedAt: nowIso,
    };
  });

  // Update Utang customer balance & entry if charged to Utang
  let nextUtangCustomers = utangCustomers;
  let nextUtangEntries = utangEntries;
  let utangCustomerName = '';
  if (transaction.paymentMethod === 'Utang' && transaction.utangCustomerId) {
    const suki = utangCustomers.find((c) => c.id === transaction.utangCustomerId);
    if (suki) {
      utangCustomerName = suki.name;
      nextUtangCustomers = utangCustomers.map((c) =>
        c.id === suki.id
          ? { ...c, balance: roundMoney(c.balance + transaction.total), updatedAt: nowIso }
          : c
      );
      nextUtangEntries = [
        {
          id: `utg-${transaction.id}`,
          customerId: suki.id,
          entryType: 'charge',
          amount: transaction.total,
          transactionId: transaction.id,
          note: transaction.receiptNumber,
          actor: transaction.cashier,
          createdAt: nowIso,
        },
        ...utangEntries,
      ];
    }
  }

  const nextTransactions = [transaction, ...transactions];
  await cacheLocalState({
    products: nextProducts,
    transactions: nextTransactions,
    utangCustomers: nextUtangCustomers,
    utangEntries: nextUtangEntries,
  });

  const totalUnits = transaction.items.reduce((s, i) => s + i.stockDeducted, 0);
  const historyLogs = await appendHistoryLog({
    actionType: 'sale',
    actor: transaction.cashier,
    referenceId: transaction.receiptNumber,
    title: `Completed sale ${transaction.receiptNumber} (${transaction.paymentMethod}${
      utangCustomerName ? `: ${utangCustomerName}` : ''
    })`,
    details: transaction.items.map((i) => `${i.quantity}x ${i.name}`).join(', '),
    amount: transaction.total,
    unitsDelta: -totalUnits,
  });

  return {
    transaction,
    products: nextProducts,
    transactions: nextTransactions,
    utangCustomers: nextUtangCustomers,
    utangEntries: nextUtangEntries,
    historyLogs,
  };
};
