import { toCsvString } from './posAnalytics.js';

const RESTOCK_HEADERS = [
  'Include',
  'Product ID',
  'Product Name',
  'Barcode',
  'SKU',
  'Category',
  'Monthly Sold (30 Days)',
  'Current Stock',
  'Previous Cost',
  'New Cost',
  'Qty to Add',
];

const parseCsvRows = (content) => {
  const rows = [];
  let row = [];
  let value = '';
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];

    if (inQuotes) {
      if (character === '"' && content[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        inQuotes = false;
      } else {
        value += character;
      }
      continue;
    }

    if (character === '"') {
      if (value.length > 0) throw new Error('CSV contains a misplaced quote.');
      inQuotes = true;
    } else if (character === ',') {
      row.push(value);
      value = '';
    } else if (character === '\n' || character === '\r') {
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      if (character === '\r' && content[index + 1] === '\n') index += 1;
    } else {
      value += character;
    }
  }

  if (inQuotes) throw new Error('CSV has an unclosed quoted value.');
  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return rows;
};

const normalizeHeader = (header) => String(header || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const buildRestockCsvTemplate = (products = []) =>
  toCsvString(
    RESTOCK_HEADERS,
    products.map((product) => [
      'FALSE',
      product.id,
      product.name,
      product.barcode,
      product.sku,
      product.category?.name || 'Uncategorized',
      product.monthlySold || 0,
      product.countInStock || 0,
      product.costPrice ?? '',
      product.costPrice ?? Number(product.price || 0) * 0.7,
      '',
    ])
  );

export const parseRestockCsv = (content, products = []) => {
  const rows = parseCsvRows(String(content || ''));
  const headers = rows.shift();
  if (!headers?.length) throw new Error('CSV is empty or missing its header row.');

  const columnIndex = new Map(headers.map((header, index) => [normalizeHeader(header), index]));
  const requiredColumns = ['include', 'productid', 'newcost', 'qtytoadd'];
  const missingColumn = requiredColumns.find((column) => !columnIndex.has(column));
  if (missingColumn) {
    throw new Error(`CSV is missing the required "${missingColumn}" column.`);
  }

  const productById = new Map(products.map((product) => [String(product.id), product]));
  const seenIds = new Set();
  const includedItems = [];

  rows.forEach((cells, index) => {
    if (cells.every((cell) => !String(cell || '').trim())) return;
    const getCell = (column) => String(cells[columnIndex.get(column)] ?? '').trim();
    const includeValue = getCell('include').toLowerCase();
    if (!['true', '1', 'yes', 'y'].includes(includeValue)) return;

    const rowNumber = index + 2;
    const productId = getCell('productid');
    const product = productById.get(productId);
    if (!product) throw new Error(`CSV row ${rowNumber}: product ID "${productId}" was not found.`);
    if (seenIds.has(productId)) {
      throw new Error(`CSV row ${rowNumber}: product "${product.name}" is included more than once.`);
    }

    const addQtyText = getCell('qtytoadd');
    const addQty = Number(addQtyText);
    if (!addQtyText || !Number.isInteger(addQty) || addQty <= 0) {
      throw new Error(`CSV row ${rowNumber}: quantity to add must be a whole number above zero.`);
    }

    const newCostText = getCell('newcost');
    const newCostPrice = newCostText === '' ? undefined : Number(newCostText);
    if (
      newCostPrice !== undefined &&
      (!Number.isFinite(newCostPrice) || newCostPrice < 0)
    ) {
      throw new Error(`CSV row ${rowNumber}: new cost must be zero or a positive amount.`);
    }

    seenIds.add(productId);
    includedItems.push({ productId, addQty, newCostPrice });
  });

  if (includedItems.length === 0) {
    throw new Error('No products were included. Set Include to TRUE and enter a quantity to add.');
  }
  return includedItems;
};
