import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeCartTotals,
  computeKahaSummary,
  findProductByScan,
  formatCurrency,
  formatReceiptText,
  getSalesSummary,
  getPaymentMethodLabel,
  getExpirationStatus,
  getStockStatus,
  getTransactionsForDay,
} from '../utils/posCalculations.js';
import {
  buildMonthlyProductMovement,
  buildInventoryReport,
  buildSalesReport,
  buildSoldProductPrintHtml,
} from '../utils/posAnalytics.js';
import { buildRestockCsvTemplate, parseRestockCsv } from '../utils/restockCsv.js';
import cartItems from '../Redux/Reducers/cartItems.js';
import {
  addToCart,
  clearCart,
  decrementCartItem,
  incrementCartItem,
  setCartDiscount,
  setCartTax,
} from '../Redux/Actions/cartActions.js';
import {
  filterProductsForCatalog,
  rankProductsForSearch,
} from '../utils/posSearch.js';

const sampleProducts = [
  {
    id: 'p1',
    name: 'FIFA 20',
    barcode: '4800001000010',
    sku: 'SKU-1001',
    price: 250,
    countInStock: 3,
    lowStockThreshold: 5,
  },
  {
    id: 'p2',
    name: 'Garden Chair',
    barcode: '4800001000020',
    sku: 'SKU-1002',
    price: 350.9,
    countInStock: 0,
    lowStockThreshold: 5,
  },
];

test('findProductByScan matches barcode or SKU case-insensitively with whitespace trimmed', () => {
  assert.equal(findProductByScan(sampleProducts, ' 4800001000010\n')?.id, 'p1');
  assert.equal(findProductByScan(sampleProducts, 'sku-1002')?.id, 'p2');
  assert.equal(findProductByScan(sampleProducts, '9999999999999'), null);
});

test('getStockStatus returns correct status tones', () => {
  assert.equal(getStockStatus({ countInStock: 0, lowStockThreshold: 5 }).tone, 'out');
  assert.equal(getStockStatus({ countInStock: 3, lowStockThreshold: 5 }).tone, 'low');
  assert.equal(getStockStatus({ countInStock: 10, lowStockThreshold: 5 }).tone, 'ok');
});

test('cashier search ranks exact barcode/SKU then name prefixes and ignores case', () => {
  const products = [
    { id: 'name', name: 'Safeguard Soap', countInStock: 4 },
    { id: 'sku', name: 'Other Item', sku: 'SAFE-1', countInStock: 4 },
    { id: 'exact', name: 'Different', barcode: 'safeguard', countInStock: 0 },
    { id: 'partial', name: 'Soap Dish', countInStock: 20 },
  ];

  assert.deepEqual(
    rankProductsForSearch(products, ' SAFEGUARD ').map((product) => product.id),
    ['exact', 'name']
  );
  assert.deepEqual(
    rankProductsForSearch(products, 'soap').map((product) => product.id),
    ['partial', 'name']
  );
  assert.deepEqual(rankProductsForSearch(products, ''), []);
});

test('cashier search surfaces name prefixes from the first typed character', () => {
  const products = [
    { id: 'soap', name: 'Safeguard', countInStock: 4 },
    { id: 'vinegar', name: 'Suka', countInStock: 8 },
    { id: 'sugar', name: 'Brown Sugar', countInStock: 12 },
  ];

  assert.deepEqual(
    rankProductsForSearch(products, 's').map((product) => product.id),
    ['soap', 'vinegar', 'sugar']
  );
});

test('cashier catalog filters by category before matching product names and barcodes', () => {
  const products = [
    { id: 'soap', name: 'Safeguard', categoryId: 'hygiene', barcode: '4801' },
    { id: 'soda', name: 'Soda', category: { id: 'drinks' }, barcode: '4802' },
  ];

  assert.deepEqual(
    filterProductsForCatalog(products, '480', 'hygiene').map((product) => product.id),
    ['soap']
  );
  assert.deepEqual(
    filterProductsForCatalog(products, '', 'drinks').map((product) => product.id),
    ['soda']
  );
});

test('cash reconciliation includes cash sales and hulog collections', () => {
  const today = new Date();
  const result = computeKahaSummary({
    openingCash: 100,
    transactions: [
      { createdAt: today.toISOString(), total: 50, paymentMethod: 'Cash' },
      { createdAt: today.toISOString(), total: 40, paymentMethod: 'Utang' },
    ],
    utangEntries: [
      { createdAt: today.toISOString(), amount: 20, entryType: 'hulog' },
    ],
  });

  assert.equal(result.cashSales, 50);
  assert.equal(result.utangSales, 40);
  assert.equal(result.expectedCash, 170);
  assert.equal('bottleRefunds' in result, false);
});

test('expiration status flags expired and near-expiry stock for rotation', () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const withinWeek = new Date();
  withinWeek.setDate(withinWeek.getDate() + 3);

  assert.equal(getExpirationStatus(yesterday.toISOString()).tone, 'expired');
  assert.equal(getExpirationStatus(withinWeek.toISOString()).tone, 'soon');
  assert.equal(getExpirationStatus(''), null);
});

test('computeCartTotals calculates subtotal, percent/fixed discount, and tax accurately', () => {
  const totals = computeCartTotals(
    [
      {
        productId: 'p1',
        name: 'FIFA 20',
        price: 250,
        quantity: 2,
        bottleDeposit: 75,
        includeBottleDeposit: true,
      },
      { productId: 'p3', name: 'Cable', price: 50, quantity: 1 },
    ],
    { discountType: 'percent', discountValue: 10, taxRate: 12, taxInclusive: false }
  );

  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 550);
  assert.equal(totals.discountAmount, 55);
  assert.equal(totals.afterDiscount, 495);
  assert.equal(totals.taxAmount, 59.4);
  assert.equal(totals.total, 554.4);
  assert.equal('bottleDepositTotal' in totals, false);
});

test('cartItems reducer merges duplicate products and clamps quantity to maxStock', () => {
  let state = cartItems(undefined, { type: '@@INIT' });
  state = cartItems(state, addToCart(sampleProducts[0], 1));
  state = cartItems(state, addToCart(sampleProducts[0], 1));
  state = cartItems(state, incrementCartItem('p1'));
  // Attempting to go past stock=3 should clamp at 3
  state = cartItems(state, incrementCartItem('p1'));

  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].quantity, 3);

  // Out of stock item should not be added
  state = cartItems(state, addToCart(sampleProducts[1], 1));
  assert.equal(state.items.length, 1);

  state = cartItems(state, decrementCartItem('p1'));
  assert.equal(state.items[0].quantity, 2);

  state = cartItems(state, setCartDiscount('fixed', 25));
  state = cartItems(state, setCartTax(12, false));
  assert.equal(state.discountValue, 25);
  assert.equal(state.taxRate, 12);

  state = cartItems(state, clearCart());
  assert.equal(state.items.length, 0);
  assert.equal(state.discountValue, 0);
});

test('formatReceiptText renders key receipt details', () => {
  const txt = formatReceiptText(
    {
      receiptNumber: 'POS-20261211-0001',
      createdAt: '2026-12-11T12:00:00.000Z',
      cashier: 'Cashier 1',
      paymentMethod: 'Cash',
      items: [{ name: 'FIFA 20', quantity: 2, unitPrice: 250, lineTotal: 500 }],
      subtotal: 500,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      total: 500,
      amountTendered: 600,
      changeDue: 100,
    },
    '₱'
  );
  assert.match(txt, /POS-20261211-0001/);
  assert.match(txt, /FIFA 20/);
  assert.match(txt, /₱500\.00/);
  assert.match(txt, /Change:\s+₱100\.00/);
  assert.equal(formatCurrency(12.5), '₱12.50');
});

test('payment method labels keep internal credit names out of customer-facing copy', () => {
  assert.equal(getPaymentMethodLabel('Utang'), 'Credit');
  assert.equal(getPaymentMethodLabel('Hulog'), 'Partial Payment');
  assert.equal(getPaymentMethodLabel('Cash'), 'Cash');
});

test('buildSalesReport aggregates sold products and generates printable HTML per product', () => {
  const txList = [
    {
      id: 'tx1',
      receiptNumber: 'POS-20261219-0001',
      createdAt: new Date().toISOString(),
      paymentMethod: 'Cash',
      cashier: 'Admin',
      total: 500,
      discountAmount: 0,
      taxAmount: 0,
      status: 'completed',
      items: [
        {
          productId: 'p1',
          name: 'FIFA 20',
          barcode: '4800001000010',
          sku: 'SKU-1001',
          unitPrice: 250,
          quantity: 2,
          lineTotal: 500,
        },
      ],
    },
  ];
  const products = [
    {
      id: 'p1',
      name: 'FIFA 20',
      barcode: '4800001000010',
      sku: 'SKU-1001',
      price: 250,
      costPrice: 175,
      countInStock: 10,
      lowStockThreshold: 5,
      categoryId: 'c1',
      category: { id: 'c1', name: 'Games' },
    },
  ];

  const report = buildSalesReport(txList, products, { datePreset: 'today' });
  assert.equal(report.kpis.revenue, 500);
  assert.equal(report.kpis.unitsSold, 2);
  assert.equal(report.soldProducts.length, 1);
  assert.equal(report.soldProducts[0].estProfit, 150);

  const html = buildSoldProductPrintHtml(report.soldProducts[0], {
    storeName: 'JAYs POS',
    currencySymbol: '₱',
  });

  assert.match(html, /FIFA 20/);
  assert.match(html, /POS-20261219-0001/);
  assert.match(html, /₱500\.00/);
  assert.match(html, /Cost/);
  assert.match(html, /Profit/);
  assert.match(html, /thermal-layout/);

  const inv = buildInventoryReport(products, [{ id: 'c1', name: 'Games' }], txList);
  assert.equal(inv.summary.totalCostValue, 1750);
  assert.equal(inv.summary.totalRetailValue, 2500);
  assert.equal(inv.summary.potentialProfit, 750);
});

test('monthly product movement counts completed sales from the last 30 days', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');
  const movement = buildMonthlyProductMovement(
    [
      { id: 'fast', name: 'Fast Item' },
      { id: 'slow', name: 'Slow Item' },
      { id: 'none', name: 'No Sales' },
    ],
    [
      {
        status: 'completed',
        createdAt: '2026-12-18T12:00:00.000Z',
        items: [{ productId: 'fast', quantity: 3, stockDeducted: 4 }],
      },
      {
        status: 'completed',
        createdAt: '2026-11-18T12:00:00.000Z',
        items: [{ productId: 'fast', quantity: 10 }],
      },
      {
        status: 'cancelled',
        createdAt: '2026-12-18T12:00:00.000Z',
        items: [{ productId: 'slow', quantity: 20 }],
      },
      {
        status: 'completed',
        createdAt: '2026-12-10T12:00:00.000Z',
        items: [{ productId: 'slow', quantity: 1 }],
      },
    ],
    now
  );

  assert.deepEqual(
    movement.map(({ id, monthlySold, movement: speed }) => [id, monthlySold, speed]),
    [
      ['fast', 4, 'fast'],
      ['slow', 1, 'slow'],
      ['none', 0, 'slow'],
    ]
  );
});

test('restock CSV imports only included rows and rejects invalid quantities', () => {
  const products = [
    { id: 'p1', name: 'Soap, Bar', costPrice: 12 },
    { id: 'p2', name: 'Rice', costPrice: 40 },
  ];
  const template = buildRestockCsvTemplate(products);
  assert.match(template, /"Soap, Bar"/);

  const csv = [
    'Include,Product ID,New Cost,Qty to Add',
    'TRUE,p1,13.5,4',
    'FALSE,p2,41,0',
  ].join('\n');
  assert.deepEqual(parseRestockCsv(csv, products), [
    { productId: 'p1', addQty: 4, newCostPrice: 13.5 },
  ]);
  assert.throws(
    () => parseRestockCsv('Include,Product ID,New Cost,Qty to Add\nTRUE,p1,13,1.5', products),
    /whole number above zero/
  );
});

test('sales report snapshots known cost and counts hulog once with filter-aware matching', () => {
  const transactions = [
    {
      id: 'tx1',
      receiptNumber: 'R-1',
      createdAt: new Date().toISOString(),
      paymentMethod: 'Cash',
      total: 20,
      status: 'completed',
      items: [
        {
          productId: 'p1',
          name: 'Safeguard',
          unitPrice: 20,
          unitCost: 8,
          quantity: 1,
          lineTotal: 20,
        },
      ],
    },
    {
      id: 'tx2',
      receiptNumber: 'R-2',
      createdAt: new Date().toISOString(),
      paymentMethod: 'Cash',
      total: 10,
      status: 'completed',
      items: [],
    },
  ];
  const report = buildSalesReport(transactions, [], {
    utangEntries: [
      {
        id: 'hulog-1',
        entryType: 'hulog',
        customerId: 'customer-1',
        amount: 15,
        createdAt: new Date().toISOString(),
      },
    ],
    utangCustomers: [{ id: 'customer-1', name: 'Maria Santos' }],
  });

  assert.equal(report.paymentBreakdown.Hulog.count, 1);
  assert.equal(report.paymentBreakdown.Hulog.total, 15);
  assert.equal(report.soldProducts[0].estCost, 8);
  assert.equal(report.soldProducts[0].profitIsEstimated, false);

  const filtered = buildSalesReport(transactions, [], {
    paymentMethod: 'Hulog',
    query: 'Maria',
    utangEntries: [
      {
        id: 'hulog-1',
        entryType: 'hulog',
        customerId: 'customer-1',
        amount: 15,
        createdAt: new Date().toISOString(),
      },
    ],
    utangCustomers: [{ id: 'customer-1', name: 'Maria Santos' }],
  });
  assert.equal(filtered.transactions.length, 0);
  assert.equal(filtered.paymentBreakdown.Hulog.total, 15);
});

test('inventory movement counts individual stock units from bulk sales', () => {
  const inventory = buildInventoryReport(
    [{ id: 'p1', name: 'Soda', countInStock: 10, price: 20, costPrice: 12 }],
    [],
    [
      {
        status: 'completed',
        items: [{ productId: 'p1', quantity: 2, stockDeducted: 24 }],
      },
    ]
  );

  assert.equal(inventory.rows[0].unitsSold, 24);
});

test('daily sales report includes only completed sales from the selected local day', () => {
  const selectedDate = new Date(2026, 11, 11, 14, 30);
  const startOfDay = new Date(2026, 11, 11, 0, 0, 0);
  const nextDay = new Date(2026, 11, 12, 0, 0, 0);
  const transactions = [
    { createdAt: startOfDay.toISOString(), total: 20, items: [{ quantity: 2 }] },
    { createdAt: new Date(2026, 11, 11, 23, 59, 59).toISOString(), total: 15, items: [{ quantity: 1 }] },
    { createdAt: nextDay.toISOString(), total: 100, items: [{ quantity: 5 }] },
    { createdAt: selectedDate.toISOString(), total: 50, status: 'voided', items: [{ quantity: 3 }] },
  ];

  const daySales = getTransactionsForDay(transactions, selectedDate);
  assert.equal(daySales.length, 2);
  assert.deepEqual(getSalesSummary(daySales), { total: 35, receipts: 2, units: 3 });
});
