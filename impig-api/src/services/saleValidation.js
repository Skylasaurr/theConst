export function aggregateSaleQuantities(items, parseProductId) {
  const quantities = new Map();
  for (const item of items) {
    const productId = parseProductId(item?.productId);
    const quantity = Number(item?.qty);
    if (!Number.isSafeInteger(quantity) || quantity < 1)
      throw new Error("Item quantity must be a positive whole number.");
    const combined = (quantities.get(productId) ?? 0) + quantity;
    if (!Number.isSafeInteger(combined))
      throw new Error("Item quantity is too large.");
    quantities.set(productId, combined);
  }
  return quantities;
}
