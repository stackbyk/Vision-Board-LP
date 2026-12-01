// Server-only prices, in rupees. Browser-supplied prices are ignored.
export const PRODUCTS = Object.freeze({
  workshop: Object.freeze({
    name: "Vision Board Workshop", price: 999, currency: "INR",
    requiresShipping: false, maxQuantity: 1,
  }),
  "brag-book": Object.freeze({
    name: "The Brag Book Journal", price: 1499, mrp: 1899, currency: "INR",
    requiresShipping: true, maxQuantity: 10,
  }),
});
