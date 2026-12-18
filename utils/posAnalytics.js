import {
  formatCurrency,
  getCategoryId,
  getPaymentMethodLabel,
  getStockStatus,
  roundMoney,
} from './posCalculations.js';

export const getDateCutoff = (preset) => {
  const now = new Date();
  if (preset === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  return null;
};

export const buildSalesReport = (
  transactions = [],
  products = [],
  {
    datePreset = 'all',
    paymentMethod = 'All',
    query = '',
    utangEntries = [],
    utangCustomers = [],
  } = {}
) => {
  const cutoff = getDateCutoff(datePreset);
  const q = String(query || '').trim().toLowerCase();
  const productMap = new Map(products.map((p) => [p.id, p]));
  const utangCustomerMap = new Map(utangCustomers.map((customer) => [customer.id, customer]));

  const filteredTx = transactions.filter((tx) => {
    if (!tx || (tx.status && tx.status !== 'completed')) return false;
    const createdAt = new Date(tx.createdAt);
    if (cutoff && createdAt < cutoff) return false;
    if (paymentMethod !== 'All' && paymentMethod !== 'Hulog' && tx.paymentMethod !== paymentMethod) return false;
    if (paymentMethod === 'Hulog') return false;
    if (q) {
      const hitReceipt = tx.receiptNumber?.toLowerCase().includes(q);
      const hitCashier = tx.cashier?.toLowerCase().includes(q);
      const hitItem = (tx.items || []).some(
        (i) =>
          i.name?.toLowerCase().includes(q) ||
          i.barcode?.toLowerCase().includes(q) ||
          i.sku?.toLowerCase().includes(q)
      );
      if (!hitReceipt && !hitCashier && !hitItem) return false;
    }
    return true;
  });

  let revenue = 0;
  let discountsTotal = 0;
  let taxTotal = 0;
  let unitsSold = 0;
  let estimatedCost = 0;

  const paymentBreakdown = {
    Cash: { count: 0, total: 0 },
    Utang: { count: 0, total: 0 },
    Hulog: { count: 0, total: 0 },
    Card: { count: 0, total: 0 },
    'E-Wallet': { count: 0, total: 0 },
  };

  const soldProductMap = new Map();
  let hasEstimatedProfit = false;

  filteredTx.forEach((tx) => {
    const txTotal = Number(tx.total) || 0;
    const discountRate =
      Number(tx.subtotal) > 0
        ? Math.min(1, (Number(tx.discountAmount) || 0) / Number(tx.subtotal))
        : 0;
    revenue = roundMoney(
      revenue + Math.max(0, txTotal - (Number(tx.taxAmount) || 0) - (Number(tx.bottleDepositTotal) || 0))
    );
    discountsTotal = roundMoney(discountsTotal + (Number(tx.discountAmount) || 0));
    taxTotal = roundMoney(taxTotal + (Number(tx.taxAmount) || 0));

    const method = tx.paymentMethod || 'Cash';
    if (!paymentBreakdown[method]) {
      paymentBreakdown[method] = { count: 0, total: 0 };
    }
    paymentBreakdown[method].count += 1;
    paymentBreakdown[method].total = roundMoney(paymentBreakdown[method].total + txTotal);

    (tx.items || []).forEach((line) => {
      if (q) {
        const lineMatches =
          line.name?.toLowerCase().includes(q) ||
          line.barcode?.toLowerCase().includes(q) ||
          line.sku?.toLowerCase().includes(q) ||
          tx.receiptNumber?.toLowerCase().includes(q);
        if (!lineMatches) return;
      }

      const qty = Number(line.quantity) || 0;
      const stockQty = Number(line.stockDeducted ?? qty) || 0;
      const lineRevenue = roundMoney(
        Math.max(0, (Number(line.lineTotal) || 0) - (Number(line.lineDeposit) || 0)) *
          (1 - discountRate)
      );
      const product = productMap.get(line.productId);
      const hasUnitCost = line.unitCost !== null && line.unitCost !== undefined;
      const unitCost = Number(
        hasUnitCost
          ? line.unitCost
          : product?.costPrice ?? (line.unitPrice || 0) * 0.7
      );
      if (!hasUnitCost) hasEstimatedProfit = true;
      const lineCost = roundMoney(
        unitCost * (hasUnitCost ? qty : stockQty)
      );

      unitsSold += stockQty;
      estimatedCost = roundMoney(estimatedCost + lineCost);

      const key = line.productId || line.name;
      const existing = soldProductMap.get(key) || {
        productId: line.productId || key,
        name: line.name,
        barcode: line.barcode || product?.barcode || '',
        sku: line.sku || product?.sku || '',
        categoryName: product?.category?.name || 'General',
        qtySold: 0,
        unitPrice: Number(line.unitPrice) || 0,
        grossRevenue: 0,
        estCost: 0,
        estProfit: 0,
        profitIsEstimated: false,
        lastSoldAt: tx.createdAt,
        salesLines: [],
      };

      existing.qtySold += qty;
      existing.grossRevenue = roundMoney(existing.grossRevenue + lineRevenue);
      existing.estCost = roundMoney(existing.estCost + lineCost);
      existing.estProfit = roundMoney(existing.grossRevenue - existing.estCost);
      existing.profitIsEstimated = existing.profitIsEstimated || !hasUnitCost;
      if (new Date(tx.createdAt) > new Date(existing.lastSoldAt)) {
        existing.lastSoldAt = tx.createdAt;
      }
      existing.salesLines.push({
        receiptNumber: tx.receiptNumber,
        createdAt: tx.createdAt,
        quantity: qty,
        unitPrice: Number(line.unitPrice) || 0,
        unitCost: hasUnitCost ? Number(line.unitCost) : null,
        lineTotal: lineRevenue,
        paymentMethod: tx.paymentMethod || 'Cash',
        cashier: tx.cashier || 'Cashier 1',
      });

      soldProductMap.set(key, existing);
    });

  });

  if (paymentMethod === 'All' || paymentMethod === 'Hulog') {
    utangEntries
      .filter((entry) => {
        if (entry.entryType !== 'hulog') return false;
        const createdAt = new Date(entry.createdAt);
        if (cutoff && createdAt < cutoff) return false;
        if (!q) return true;
        const customer = utangCustomerMap.get(entry.customerId);
        return [customer?.name, entry.customerId, entry.note]
          .some((value) => String(value || '').toLowerCase().includes(q));
      })
      .forEach((entry) => {
        paymentBreakdown.Hulog.count += 1;
        paymentBreakdown.Hulog.total = roundMoney(
          paymentBreakdown.Hulog.total + (Number(entry.amount) || 0)
        );
      });
  }

  const soldProducts = Array.from(soldProductMap.values()).sort(
    (a, b) => b.grossRevenue - a.grossRevenue
  );

  const estimatedProfit = roundMoney(revenue - estimatedCost);
  const avgOrderValue = filteredTx.length > 0 ? roundMoney(revenue / filteredTx.length) : 0;
  const profitMarginPct = revenue > 0 ? roundMoney((estimatedProfit / revenue) * 100) : 0;

  // Build 7-day rolling series from all completed transactions
  const dailySeries = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    d.setHours(0, 0, 0, 0);
    const next = new Date(d);
    next.setDate(d.getDate() + 1);

    const dayTotal = transactions.reduce((sum, tx) => {
      if (!tx || (tx.status && tx.status !== 'completed')) return sum;
      const dt = new Date(tx.createdAt);
      if (dt >= d && dt < next) {
        return roundMoney(sum + (Number(tx.total) || 0));
      }
      return sum;
    }, 0);

    dailySeries.push({
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      dateKey: d.toISOString().slice(0, 10),
      total: dayTotal,
    });
  }

  return {
    transactions: filteredTx,
    soldProducts,
    dailySeries,
    paymentBreakdown,
    kpis: {
      revenue,
      receiptsCount: filteredTx.length,
      unitsSold,
      avgOrderValue,
      discountsTotal,
      taxTotal,
      estimatedCost,
      estimatedProfit,
      profitMarginPct,
      hasEstimatedProfit,
    },
  };
};

export const buildInventoryReport = (products = [], categories = [], transactions = []) => {
  const soldQtyMap = new Map();
  transactions.forEach((tx) => {
    if (!tx || (tx.status && tx.status !== 'completed')) return;
    (tx.items || []).forEach((line) => {
      const id = line.productId || line.name;
      const units = Number(line.stockDeducted ?? line.quantity) || 0;
      soldQtyMap.set(id, (soldQtyMap.get(id) || 0) + units);
    });
  });

  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let healthyCount = 0;

  const categoryTotals = new Map();
  categories.forEach((c) => {
    categoryTotals.set(c.id, {
      id: c.id,
      name: c.name,
      skus: 0,
      units: 0,
      costValue: 0,
      retailValue: 0,
    });
  });

  const rows = products.map((p) => {
    const stock = Math.max(0, Number(p.countInStock) || 0);
    const price = Math.max(0, Number(p.price) || 0);
    const costPrice = Math.max(0, Number(p.costPrice ?? price * 0.7));
    const costVal = roundMoney(stock * costPrice);
    const retailVal = roundMoney(stock * price);
    const status = getStockStatus(p);

    totalUnits += stock;
    totalCostValue = roundMoney(totalCostValue + costVal);
    totalRetailValue = roundMoney(totalRetailValue + retailVal);

    if (status.tone === 'out') outOfStockCount += 1;
    else if (status.tone === 'low') lowStockCount += 1;
    else healthyCount += 1;

    const catId = p.categoryId || getCategoryId(p.category) || 'uncategorized';
    const catName = p.category?.name || 'Uncategorized';
    const catEntry = categoryTotals.get(catId) || {
      id: catId,
      name: catName,
      skus: 0,
      units: 0,
      costValue: 0,
      retailValue: 0,
    };
    catEntry.skus += 1;
    catEntry.units += stock;
    catEntry.costValue = roundMoney(catEntry.costValue + costVal);
    catEntry.retailValue = roundMoney(catEntry.retailValue + retailVal);
    categoryTotals.set(catId, catEntry);

    return {
      ...p,
      costPrice,
      costValue: costVal,
      retailValue: retailVal,
      potentialProfit: roundMoney(retailVal - costVal),
      unitsSold: soldQtyMap.get(p.id) || 0,
      status,
    };
  });

  const categoryBreakdown = Array.from(categoryTotals.values())
    .filter((c) => c.skus > 0)
    .sort((a, b) => b.retailValue - a.retailValue);

  return {
    rows,
    categoryBreakdown,
    summary: {
      totalSkus: products.length,
      totalUnits,
      totalCostValue,
      totalRetailValue,
      potentialProfit: roundMoney(totalRetailValue - totalCostValue),
      lowStockCount,
      outOfStockCount,
      healthyCount,
    },
  };
};

export const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const buildSoldProductPrintHtml = (
  soldProduct,
  { storeName = 'JAYs POS', currencySymbol = '₱', dateLabel = 'All Time' } = {}
) => {
  const linesHtml = (soldProduct.salesLines || [])
    .map((line) => {
      const lineCost = roundMoney(
        line.unitCost !== null && line.unitCost !== undefined
          ? Number(line.unitCost) * Number(line.quantity || 0)
          : Number(line.unitPrice || 0) * 0.7 * Number(line.quantity || 0)
      );
      const lineProfit = roundMoney(Number(line.lineTotal || 0) - lineCost);
      return `
      <tr>
        <td>${escapeHtml(line.receiptNumber)}</td>
        <td>${escapeHtml(new Date(line.createdAt).toLocaleString())}</td>
        <td>${escapeHtml(getPaymentMethodLabel(line.paymentMethod))}</td>
        <td style="text-align:right">${line.quantity}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(line.unitPrice, currencySymbol))}</td>
        <td style="text-align:right;font-weight:700">${escapeHtml(
          formatCurrency(line.lineTotal, currencySymbol)
        )}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(lineCost, currencySymbol))}${
          line.unitCost === null || line.unitCost === undefined ? ' (est.)' : ''
        }</td>
        <td style="text-align:right;font-weight:700">${escapeHtml(
          formatCurrency(lineProfit, currencySymbol)
        )}</td>
      </tr>`
    })
    .join('');
  const thermalLinesHtml = (soldProduct.salesLines || [])
    .map((line) => {
      const lineCost = roundMoney(
        line.unitCost !== null && line.unitCost !== undefined
          ? Number(line.unitCost) * Number(line.quantity || 0)
          : Number(line.unitPrice || 0) * 0.7 * Number(line.quantity || 0)
      );
      const lineProfit = roundMoney(Number(line.lineTotal || 0) - lineCost);
      return `
        <article class="thermal-item">
          <strong>${escapeHtml(line.receiptNumber)}</strong>
          <div>${escapeHtml(new Date(line.createdAt).toLocaleString())} · ${escapeHtml(
            getPaymentMethodLabel(line.paymentMethod)
          )}</div>
          <div>${line.quantity} × ${escapeHtml(formatCurrency(line.unitPrice, currencySymbol))} = 
          ${escapeHtml(formatCurrency(line.lineTotal, currencySymbol))}</div>
          <div>Cost ${escapeHtml(formatCurrency(lineCost, currencySymbol))}${
            line.unitCost === null || line.unitCost === undefined ? ' (est.)' : ''
          } · Profit ${escapeHtml(formatCurrency(lineProfit, currencySymbol))}${
            line.unitCost === null || line.unitCost === undefined ? ' (est.)' : ''
          }</div>
        </article>`;
    })
    .join('');

  return `
    <div class="header">
      <h1>${escapeHtml(storeName)} — Sold Product Sheet</h1>
      <p>Period: ${escapeHtml(dateLabel)} • Printed: ${escapeHtml(new Date().toLocaleString())}</p>
    </div>
    <section class="summary-layout">
      <div class="summary-grid">
        <div class="box"><span>Product</span><strong>${escapeHtml(soldProduct.name)}</strong></div>
        <div class="box"><span>Barcode / SKU</span><strong>${escapeHtml(
          soldProduct.barcode || soldProduct.sku || '—'
        )}</strong></div>
        <div class="box"><span>Total Qty Sold</span><strong>${soldProduct.qtySold}</strong></div>
        <div class="box"><span>Sales</span><strong>${escapeHtml(
          formatCurrency(soldProduct.grossRevenue, currencySymbol)
        )}</strong></div>
        <div class="box"><span>${soldProduct.profitIsEstimated ? 'Est. Cost' : 'Cost'}</span><strong>${escapeHtml(
          formatCurrency(soldProduct.estCost, currencySymbol)
        )}</strong></div>
        <div class="box"><span>${soldProduct.profitIsEstimated ? 'Est. Profit' : 'Profit'}</span><strong>${escapeHtml(
          formatCurrency(soldProduct.estProfit, currencySymbol)
        )}</strong></div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Receipt #</th>
            <th>Date / Time</th>
            <th>Payment</th>
            <th style="text-align:right">Qty</th>
            <th style="text-align:right">Unit Price</th>
            <th style="text-align:right">Sales</th>
            <th style="text-align:right">Cost</th>
            <th style="text-align:right">Profit</th>
          </tr>
        </thead>
        <tbody>${linesHtml}</tbody>
      </table>
    </section>
    <section class="thermal-layout">
      <h2>${escapeHtml(soldProduct.name)} · ${soldProduct.qtySold} sold</h2>
      <p>Sales ${escapeHtml(formatCurrency(soldProduct.grossRevenue, currencySymbol))}</p>
      <p>Cost ${escapeHtml(formatCurrency(soldProduct.estCost, currencySymbol))}</p>
      <p>Profit ${escapeHtml(formatCurrency(soldProduct.estProfit, currencySymbol))}</p>
      ${thermalLinesHtml || '<p>No sales in this period</p>'}
    </section>
  `;
};

export const buildMonthlyProductMovement = (products = [], transactions = [], now = new Date()) => {
  const nowTime = new Date(now).getTime();
  if (!Number.isFinite(nowTime)) {
    throw new Error('Product movement reference date must be valid.');
  }

  const cutoff = nowTime - 30 * 24 * 60 * 60 * 1000;
  const unitsByProductId = new Map();
  const unitsByProductName = new Map();

  transactions.forEach((transaction) => {
    if (!transaction || (transaction.status && transaction.status !== 'completed')) return;
    const createdAt = new Date(transaction.createdAt).getTime();
    if (!Number.isFinite(createdAt) || createdAt < cutoff || createdAt > nowTime) return;

    (transaction.items || []).forEach((item) => {
      const units = Math.max(0, Number(item.stockDeducted ?? item.quantity) || 0);
      if (item.productId) {
        unitsByProductId.set(
          item.productId,
          (unitsByProductId.get(item.productId) || 0) + units
        );
      } else {
        const name = String(item.name || '').trim().toLowerCase();
        if (name) {
          unitsByProductName.set(name, (unitsByProductName.get(name) || 0) + units);
        }
      }
    });
  });

  const totalUnitsSold = products.reduce((sum, product) => {
    const name = String(product.name || '').trim().toLowerCase();
    return (
      sum +
      (unitsByProductId.get(product.id) ??
        (name ? unitsByProductName.get(name) : undefined) ??
        0)
    );
  }, 0);
  const averageMonthlySold = products.length > 0 ? totalUnitsSold / products.length : 0;

  return products.map((product) => {
    const name = String(product.name || '').trim().toLowerCase();
    const monthlySold =
      unitsByProductId.get(product.id) ??
      (name ? unitsByProductName.get(name) : undefined) ??
      0;
    return {
      ...product,
      monthlySold,
      movement: monthlySold > averageMonthlySold ? 'fast' : 'slow',
    };
  });
};

export const buildSalesReportPrintHtml = (
  report,
  {
    storeName = 'JAYs POS',
    currencySymbol = '₱',
    dateLabel = 'All Time',
    paperFormat = 'a4',
  } = {}
) => {
  const rowsHtml = report.soldProducts
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.barcode || item.sku || '—')}</td>
        <td style="text-align:right">${item.qtySold}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(item.grossRevenue, currencySymbol))}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(item.estCost, currencySymbol))}</td>
        <td style="text-align:right;font-weight:700">${escapeHtml(
          formatCurrency(item.estProfit, currencySymbol)
        )}${item.profitIsEstimated ? ' (est.)' : ''}</td>
      </tr>`
    )
    .join('');
  const paymentRowsHtml = Object.entries(report.paymentBreakdown)
    .filter(([, values]) => values.count > 0)
    .map(
      ([method, values]) => `
        <tr><td>${escapeHtml(displayPaymentMethod(method))}</td><td>${values.count}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(values.total, currencySymbol))}</td></tr>`
    )
    .join('');
  const thermalRowsHtml = report.soldProducts
    .map(
      (item) => `
        <article class="thermal-item">
          <strong>${escapeHtml(item.name)}</strong>
          <div>${item.qtySold} sold · ${escapeHtml(
            formatCurrency(item.grossRevenue, currencySymbol)
          )}</div>
          <div>Cost ${escapeHtml(formatCurrency(item.estCost, currencySymbol))} ·
          ${item.profitIsEstimated ? 'Est. Profit' : 'Profit'}
          ${escapeHtml(formatCurrency(item.estProfit, currencySymbol))}</div>
        </article>`
    )
    .join('');

  return `
    <div class="sales-report format-${escapeHtml(paperFormat)}">
      <header class="header">
        <h1>${escapeHtml(storeName)} — Sales Report</h1>
        <p>Period: ${escapeHtml(dateLabel)} · Printed: ${escapeHtml(new Date().toLocaleString())}</p>
      </header>
      <section class="summary-layout">
        <div class="summary-grid">
          <div class="box"><span>Sales</span><strong>${escapeHtml(
            formatCurrency(report.kpis.revenue, currencySymbol)
          )}</strong></div>
          <div class="box"><span>Receipts</span><strong>${report.kpis.receiptsCount}</strong></div>
          <div class="box"><span>Units Sold</span><strong>${report.kpis.unitsSold}</strong></div>
          <div class="box"><span>${report.kpis.hasEstimatedProfit ? 'Est. Profit' : 'Profit'}</span><strong>${escapeHtml(
            formatCurrency(report.kpis.estimatedProfit, currencySymbol)
          )}</strong></div>
        </div>
        <h2>Payment Breakdown</h2>
        <table class="payment-table">
          <thead><tr><th>Payment</th><th>Count</th><th>Total</th></tr></thead>
          <tbody>${paymentRowsHtml || '<tr><td colspan="3">No payments in this period</td></tr>'}</tbody>
        </table>
        <h2>Itemized Sales</h2>
        <table class="sales-table">
          <thead><tr><th>Product</th><th>Barcode / SKU</th><th>Qty</th><th>Sales</th><th>Cost</th><th>Profit</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot><tr class="totals-row"><th colspan="3">Totals</th>
          <th>${escapeHtml(formatCurrency(report.kpis.revenue, currencySymbol))}</th>
          <th>${escapeHtml(formatCurrency(report.kpis.estimatedCost, currencySymbol))}</th>
          <th>${escapeHtml(formatCurrency(report.kpis.estimatedProfit, currencySymbol))}</th></tr></tfoot>
        </table>
      </section>
      <section class="thermal-layout">
        <h2>Payment Breakdown</h2>
        ${Object.entries(report.paymentBreakdown)
          .filter(([, values]) => values.count > 0)
          .map(
            ([method, values]) =>
              `<p>${escapeHtml(displayPaymentMethod(method))} (${values.count}) ${escapeHtml(
                formatCurrency(values.total, currencySymbol)
              )}</p>`
          )
          .join('')}
        <p>Sales ${escapeHtml(formatCurrency(report.kpis.revenue, currencySymbol))}</p>
        <p>Cost ${escapeHtml(formatCurrency(report.kpis.estimatedCost, currencySymbol))}</p>
        <p>Profit ${escapeHtml(formatCurrency(report.kpis.estimatedProfit, currencySymbol))}</p>
        <h2>Itemized Products</h2>
        ${thermalRowsHtml || '<p>No sales in this period</p>'}
      </section>
    </div>
  `;
};

export const buildInventoryReportPrintHtml = (
  invReport,
  { storeName = 'JAYs POS', currencySymbol = '₱' } = {}
) => {
  const rowsHtml = invReport.rows
    .map(
      (p) => `
      <tr>
        <td>${escapeHtml(p.name)}</td>
        <td>${escapeHtml(p.barcode || p.sku || '—')}</td>
        <td>${escapeHtml(p.category?.name || 'Uncategorized')}</td>
        <td style="text-align:right">${p.countInStock}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(p.costValue, currencySymbol))}</td>
        <td style="text-align:right">${escapeHtml(formatCurrency(p.retailValue, currencySymbol))}</td>
        <td>${escapeHtml(p.status.label)}</td>
      </tr>`
    )
    .join('');

  return `
    <div class="header">
      <h1>${escapeHtml(storeName)} — Inventory Valuation Report</h1>
      <p>Generated: ${escapeHtml(new Date().toLocaleString())}</p>
    </div>
    <div class="summary-grid">
      <div class="box"><span>Total SKUs</span><strong>${invReport.summary.totalSkus}</strong></div>
      <div class="box"><span>Total Units</span><strong>${invReport.summary.totalUnits}</strong></div>
      <div class="box"><span>Cost Valuation</span><strong>${escapeHtml(
        formatCurrency(invReport.summary.totalCostValue, currencySymbol)
      )}</strong></div>
      <div class="box"><span>Retail Valuation</span><strong>${escapeHtml(
        formatCurrency(invReport.summary.totalRetailValue, currencySymbol)
      )}</strong></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Product</th>
          <th>Barcode / SKU</th>
          <th>Category</th>
          <th style="text-align:right">Stock</th>
          <th style="text-align:right">Cost Value</th>
          <th style="text-align:right">Retail Value</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
};

export const toCsvString = (headers, rows) => {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
};
