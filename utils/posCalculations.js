/**
 * Shared POS pricing, tax, discount, currency, and barcode lookup helpers.
 */

export const roundMoney = (value) => {
  const num = Number(value) || 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

export const formatCurrency = (value, symbol = '₱') => {
  const rounded = roundMoney(value);
  return `${symbol}${rounded.toFixed(2)}`;
};

export const getPaymentMethodLabel = (method) =>
  method === 'Utang' ? 'Credit' : method === 'Hulog' ? 'Partial Payment' : method || 'Cash';

export const getLocalDayRange = (date) => {
  const start = new Date(date);
  if (Number.isNaN(start.getTime())) return null;

  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};

export const getTransactionsForDay = (transactions = [], date) => {
  const range = getLocalDayRange(date);
  if (!range) return [];

  return transactions.filter((transaction) => {
    if (!transaction || (transaction.status && transaction.status !== 'completed')) {
      return false;
    }
    const createdAt = new Date(transaction.createdAt);
    return createdAt >= range.start && createdAt < range.end;
  });
};

export const getSalesSummary = (transactions = []) =>
  transactions.reduce(
    (summary, transaction) => {
      summary.total = roundMoney(summary.total + (Number(transaction.total) || 0));
      summary.receipts += 1;
      summary.units += (transaction.items || []).reduce(
        (units, item) => units + (Number(item.quantity) || 0),
        0
      );
      return summary;
    },
    { total: 0, receipts: 0, units: 0 }
  );

export const normalizeCode = (raw) => {
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
};

export const getProductId = (item) => {
  if (!item) return '';
  if (typeof item.id === 'string' && item.id) return item.id;
  if (typeof item._id === 'string' && item._id) return item._id;
  if (item._id && typeof item._id.$oid === 'string') return item._id.$oid;
  return '';
};

export const getCategoryId = (category) => {
  if (!category) return '';
  if (typeof category === 'string') return category;
  if (typeof category.id === 'string' && category.id) return category.id;
  if (typeof category._id === 'string' && category._id) return category._id;
  if (category._id && typeof category._id.$oid === 'string') return category._id.$oid;
  return '';
};

/**
 * Finds a product matching an exact barcode or SKU (case-insensitive).
 */
export const findProductByScan = (products = [], rawCode) => {
  const code = normalizeCode(rawCode).toLowerCase();
  if (!code) return null;

  return (
    products.find((item) => {
      const barcode = normalizeCode(item.barcode).toLowerCase();
      const sku = normalizeCode(item.sku).toLowerCase();
      return (barcode && barcode === code) || (sku && sku === code);
    }) || null
  );
};

/**
 * Computes tiered bundle pricing when a product has priceTiers (e.g. 1 pc = ₱8, 3 pcs = ₱22).
 * Uses largest bundle tiers first so 4 pcs with (3 for ₱22) = ₱22 + ₱8 = ₱30.
 */
export const computeTieredLineTotal = (unitPrice, quantity, priceTiers = []) => {
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const basePrice = Math.max(0, Number(unitPrice) || 0);
  const tiers = Array.isArray(priceTiers)
    ? priceTiers
        .map((t) => ({
          minQty: Math.floor(Number(t.minQty) || 0),
          bundlePrice: roundMoney(Math.max(0, Number(t.bundlePrice) || 0)),
        }))
        .filter((t) => t.minQty > 1 && t.bundlePrice >= 0)
        .sort((a, b) => b.minQty - a.minQty)
    : [];

  if (tiers.length === 0) {
    return {
      grossTotal: roundMoney(basePrice * qty),
      tierSavings: 0,
      appliedTierLabel: '',
    };
  }

  let remaining = qty;
  let total = 0;
  const labels = [];

  for (const tier of tiers) {
    if (remaining >= tier.minQty) {
      const bundles = Math.floor(remaining / tier.minQty);
      total = roundMoney(total + bundles * tier.bundlePrice);
      remaining -= bundles * tier.minQty;
      labels.push(`${bundles}×(${tier.minQty} for ₱${tier.bundlePrice})`);
    }
  }

  total = roundMoney(total + remaining * basePrice);
  const regularTotal = roundMoney(basePrice * qty);
  const savings = roundMoney(Math.max(0, regularTotal - total));

  return {
    grossTotal: savings > 0 ? total : regularTotal,
    tierSavings: savings,
    appliedTierLabel: savings > 0 ? labels.join(' + ') : '',
  };
};

/**
 * Computes line totals, subtotal, discount, tax, and grand total for a POS cart.
 */
export const computeCartTotals = (
  items = [],
  { discountType = 'fixed', discountValue = 0, taxRate = 0, taxInclusive = false } = {}
) => {
  let tierSavingsTotal = 0;

  const normalizedItems = items.map((item) => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const sellMode = item.sellMode === 'bulk' && (Number(item.unitsPerBulk) || 1) > 1 ? 'bulk' : 'piece';
    const unitsPerSale = sellMode === 'bulk' ? Math.max(1, Math.floor(Number(item.unitsPerBulk) || 1)) : 1;
    const stockDeducted = qty * unitsPerSale;

    const unitPrice =
      sellMode === 'bulk'
        ? roundMoney(Math.max(0, Number(item.bulkPrice ?? (Number(item.price) || 0) * unitsPerSale)))
        : Math.max(0, Number(item.price) || 0);
    const unitCost = roundMoney(
      Math.max(0, Number(item.unitCost ?? item.costPrice) || 0) * unitsPerSale
    );

    const tiered =
      sellMode === 'piece'
        ? computeTieredLineTotal(unitPrice, qty, item.priceTiers)
        : { grossTotal: roundMoney(unitPrice * qty), tierSavings: 0, appliedTierLabel: '' };

    const lineDiscount = Math.max(0, Math.min(tiered.grossTotal, Number(item.lineDiscount) || 0));
    const lineTotal = roundMoney(tiered.grossTotal - lineDiscount);
    tierSavingsTotal = roundMoney(tierSavingsTotal + tiered.tierSavings);

    return {
      ...item,
      quantity: qty,
      sellMode,
      unitsPerSale,
      stockDeducted,
      unitPrice,
      unitCost,
      tierSavings: tiered.tierSavings,
      appliedTierLabel: tiered.appliedTierLabel,
      lineDiscount,
      lineTotal,
    };
  });

  const subtotal = roundMoney(
    normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );

  const rawDiscount = Math.max(0, Number(discountValue) || 0);
  const discountAmount =
    discountType === 'percent'
      ? roundMoney(subtotal * (Math.min(100, rawDiscount) / 100))
      : roundMoney(Math.min(subtotal, rawDiscount));

  const afterDiscount = roundMoney(Math.max(0, subtotal - discountAmount));
  const rate = Math.max(0, Number(taxRate) || 0) / 100;

  let taxAmount = 0;
  let total = afterDiscount;
  if (rate > 0) {
    if (taxInclusive) {
      taxAmount = roundMoney(afterDiscount - afterDiscount / (1 + rate));
      total = afterDiscount;
    } else {
      taxAmount = roundMoney(afterDiscount * rate);
      total = roundMoney(afterDiscount + taxAmount);
    }
  }

  const itemCount = normalizedItems.reduce((sum, item) => sum + item.quantity, 0);

  return {
    items: normalizedItems,
    itemCount,
    subtotal,
    discountAmount,
    afterDiscount,
    taxAmount,
    tierSavingsTotal,
    total,
  };
};

export const getExpirationStatus = (expirationDate) => {
  if (!expirationDate) return null;
  const exp = new Date(expirationDate);
  if (Number.isNaN(exp.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);
  const diffDays = Math.round((exp.getTime() - today.getTime()) / 86400000);

  if (diffDays < 0) {
    return {
      label: `Expired (${Math.abs(diffDays)}d ago)`,
      tone: 'expired',
      daysLeft: diffDays,
      color: '#DC2626',
      bg: '#FEE2E2',
    };
  }
  if (diffDays <= 7) {
    return {
      label: diffDays === 0 ? 'Expires Today' : `Exp in ${diffDays}d`,
      tone: 'soon',
      daysLeft: diffDays,
      color: '#DC2626',
      bg: '#FEE2E2',
    };
  }
  if (diffDays <= 30) {
    return {
      label: `Exp in ${diffDays}d`,
      tone: 'warn',
      daysLeft: diffDays,
      color: '#D97706',
      bg: '#FEF3C7',
    };
  }
  return {
    label: `Exp ${expirationDate}`,
    tone: 'ok',
    daysLeft: diffDays,
    color: '#059669',
    bg: '#D1FAE5',
  };
};

export const buildUtangReminderText = (customer, storeName = 'JAYs POS', currencySymbol = '₱') => {
  const balance = formatCurrency(customer?.balance || 0, currencySymbol);
  return (
    `Hello ${customer?.name || 'Customer'}, this is a reminder from ${storeName} ` +
    `that your outstanding credit balance is ${balance}. Please contact us if you need ` +
    'to discuss payment. Thank you.'
  );
};

export const computeKahaSummary = ({
  transactions = [],
  utangEntries = [],
  openingCash = 0,
  date = new Date(),
} = {}) => {
  const dayTxs = getTransactionsForDay(transactions, date);
  const range = getLocalDayRange(date);

  const cashSales = roundMoney(
    dayTxs
      .filter((tx) => (tx.paymentMethod || 'Cash') === 'Cash')
      .reduce((s, tx) => s + (Number(tx.total) || 0), 0)
  );

  const utangSales = roundMoney(
    dayTxs
      .filter((tx) => tx.paymentMethod === 'Utang')
      .reduce((s, tx) => s + (Number(tx.total) || 0), 0)
  );

  const utangCollections = roundMoney(
    utangEntries
      .filter((e) => {
        if (e.entryType !== 'hulog' || !range) return false;
        const dt = new Date(e.createdAt);
        return dt >= range.start && dt < range.end;
      })
      .reduce((s, e) => s + (Number(e.amount) || 0), 0)
  );

  const expectedCash = roundMoney((Number(openingCash) || 0) + cashSales + utangCollections);

  return {
    openingCash: roundMoney(openingCash),
    cashSales,
    utangSales,
    utangCollections,
    expectedCash,
  };
};

export const getStockStatus = (product) => {
  const stock = Number(product?.countInStock) || 0;
  const threshold = Number(product?.lowStockThreshold ?? 5);
  if (stock <= 0) {
    return { label: 'Out of Stock', tone: 'out', color: '#DC2626', bg: '#FEE2E2' };
  }
  if (stock <= threshold) {
    return { label: 'Low Stock', tone: 'low', color: '#D97706', bg: '#FEF3C7' };
  }
  return { label: 'In Stock', tone: 'ok', color: '#059669', bg: '#D1FAE5' };
};

export const formatReceiptText = (tx, currencySymbol = '₱') => {
  const lines = [
    '==============================',
    '        JAYs POS           ',
    '==============================',
    `Receipt: ${tx.receiptNumber}`,
    `Date:    ${new Date(tx.createdAt).toLocaleString()}`,
    `Cashier: ${tx.cashier || 'Counter 1'}`,
    `Payment: ${getPaymentMethodLabel(tx.paymentMethod)}`,
    '------------------------------',
  ];

  tx.items.forEach((item) => {
    lines.push(`${item.name}`);
    lines.push(
      `  ${item.quantity} x ${formatCurrency(item.unitPrice, currencySymbol)} = ${formatCurrency(
        item.lineTotal,
        currencySymbol
      )}`
    );
  });

  lines.push('------------------------------');
  lines.push(`Subtotal: ${formatCurrency(tx.subtotal, currencySymbol)}`);
  if (tx.discountAmount > 0) {
    lines.push(`Discount: -${formatCurrency(tx.discountAmount, currencySymbol)}`);
  }
  if (tx.taxAmount > 0) {
    lines.push(`Tax (${tx.taxRate}%): ${formatCurrency(tx.taxAmount, currencySymbol)}`);
  }
  lines.push(`TOTAL:    ${formatCurrency(tx.total, currencySymbol)}`);
  if (tx.paymentMethod === 'Cash') {
    lines.push(`Tendered: ${formatCurrency(tx.amountTendered, currencySymbol)}`);
    lines.push(`Change:   ${formatCurrency(tx.changeDue, currencySymbol)}`);
  }
  lines.push('==============================');
  lines.push('   Thank you for shopping!    ');
  return lines.join('\n');
};
