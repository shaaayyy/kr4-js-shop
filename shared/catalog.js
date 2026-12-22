import { PRODUCTS, PRODUCT_DETAILS } from './catalog-data.js';

export const items = PRODUCTS.map(
  ([
    title,
    description,
    category,
    price,
    ,
    ,
    type,
    badge,
    brand,
    image,
    members,
  ]) => {
    const id = title
      .toLowerCase()
      .replaceAll(' & ', ' and ')
      .replaceAll('+', '')
      .replaceAll(' ', '-');
    return {
      id,
      title,
      description,
      category,
      price,
      type,
      badge,
      brand,
      image,
      members,
      ...PRODUCT_DETAILS[id],
    };
  },
);
export const find = (id) => items.find((p) => p.id === id);
