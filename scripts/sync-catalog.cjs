const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');

const root = resolve(__dirname, '..');
const source = readFileSync(resolve(root, 'js/data.js'), 'utf8');
const [products, details] = runInNewContext(source + '\n[PRODUCTS, PRODUCT_DETAILS]');
const catalog = products.map(
  ([title, description, category, price, , , type, , brand, image, items]) => {
    const id = title.toLowerCase().replaceAll(' & ', ' and ').replaceAll('+', '').replaceAll(' ', '-');
    const { alt, specs, prototype } = details[id] || {};
    return {
      id,
      title,
      description,
      category,
      price,
      brand,
      image,
      type,
      alt,
      specs,
      prototype,
      ...(items && { items }),
    };
  },
);
writeFileSync(resolve(root, 'backend/catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
