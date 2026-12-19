import { getCategoryId } from './posCalculations.js';

const normalize = (value) => String(value ?? '').trim().toLowerCase();

export const rankProductsForSearch = (products = [], query = '') => {
  const search = normalize(query);
  if (!search) return [];

  return products
    .map((product) => {
      const name = normalize(product.name);
      const brand = normalize(product.brand);
      const barcode = normalize(product.barcode);
      const sku = normalize(product.sku);
      let rank = -1;

      if (barcode === search || sku === search) rank = 0;
      else if (name === search) rank = 1;
      else if (name.startsWith(search)) rank = 2;
      else if (barcode.startsWith(search) || sku.startsWith(search)) rank = 3;
      else if (brand.startsWith(search)) rank = 4;
      else if (
        name.includes(search) ||
        brand.includes(search) ||
        barcode.includes(search) ||
        sku.includes(search)
      ) {
        rank = 5;
      }

      return { product, rank };
    })
    .filter((match) => match.rank >= 0)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(Number(b.product.countInStock) > 0) -
          Number(Number(a.product.countInStock) > 0) ||
        normalize(a.product.name).localeCompare(normalize(b.product.name))
    )
    .map(({ product }) => product);
};

export const filterProductsForCatalog = (products = [], query = '', categoryId = 'all') => {
  const categoryProducts =
    categoryId === 'all'
      ? products
      : products.filter(
          (product) =>
            (product.categoryId || getCategoryId(product.category)) === categoryId
        );

  return normalize(query)
    ? rankProductsForSearch(categoryProducts, query)
    : categoryProducts;
};
