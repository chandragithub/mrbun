import { CategoryItem, MenuSortMode, Product } from '../types';

export interface MenuSortOptions {
  sortMode?: MenuSortMode;
  groupByCategory?: boolean;
}

/**
 * Sort menu products according to Admin-configured category grouping,
 * diet/highlight preference (Veg First, Non-Veg First, Popular, Price),
 * and manual swap order (`orderIndex`).
 */
export function sortMenuProducts(
  products: Product[],
  categories: CategoryItem[] = [],
  options: MenuSortOptions = {}
): Product[] {
  const sortMode: MenuSortMode = options.sortMode || 'custom';
  const groupByCategory = Boolean(options.groupByCategory);

  const sortedCats = [...categories].sort(
    (a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999)
  );
  const categoryOrderMap = new Map<string, number>();
  sortedCats.forEach((cat, idx) => {
    categoryOrderMap.set(cat.id, cat.orderIndex ?? idx);
  });

  const indexed = products.map((product, index) => ({ product, index }));

  indexed.sort((a, b) => {
    if (groupByCategory) {
      const catA = categoryOrderMap.get(a.product.category) ?? Number.MAX_SAFE_INTEGER;
      const catB = categoryOrderMap.get(b.product.category) ?? Number.MAX_SAFE_INTEGER;
      if (catA !== catB) return catA - catB;
    }

    switch (sortMode) {
      case 'veg_first': {
        const diff = Number(Boolean(b.product.isVeg)) - Number(Boolean(a.product.isVeg));
        if (diff !== 0) return diff;
        break;
      }
      case 'non_veg_first': {
        const diff = Number(Boolean(a.product.isVeg)) - Number(Boolean(b.product.isVeg));
        if (diff !== 0) return diff;
        break;
      }
      case 'popular_first': {
        const diff = Number(Boolean(b.product.isPopular)) - Number(Boolean(a.product.isPopular));
        if (diff !== 0) return diff;
        break;
      }
      case 'price_low': {
        const diff = (Number(a.product.price) || 0) - (Number(b.product.price) || 0);
        if (diff !== 0) return diff;
        break;
      }
      case 'price_high': {
        const diff = (Number(b.product.price) || 0) - (Number(a.product.price) || 0);
        if (diff !== 0) return diff;
        break;
      }
      case 'custom':
      default:
        break;
    }

    const ordA = Number(a.product.orderIndex ?? 0);
    const ordB = Number(b.product.orderIndex ?? 0);
    if (ordA !== ordB) return ordA - ordB;

    return a.index - b.index;
  });

  return indexed.map((entry) => entry.product);
}
