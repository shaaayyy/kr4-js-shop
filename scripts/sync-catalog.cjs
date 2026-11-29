const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');

const root = resolve(__dirname, '..');
const source = readFileSync(resolve(root, 'js/data.js'), 'utf8');
const catalog = runInNewContext(source + '\nPRODUCTS').map(
  ([title, description, category, price, , , , , brand, image, items]) => ({
    id: title.toLowerCase().replaceAll(' & ', ' and ').replaceAll('+', '').replaceAll(' ', '-'),
    title,
    description,
    category,
    price,
    brand,
    image,
    ...(items && { items }),
  }),
);
writeFileSync(resolve(root, 'backend/catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
