export const CACHE_KEYS = {
  product: (id: string) => `product:${id}`,
  slug: (slug: string) => `product:slug:${slug}`,
  listing: (hash: string) => `products:list:${hash}`,
  productLists: "products:list:*"
};
