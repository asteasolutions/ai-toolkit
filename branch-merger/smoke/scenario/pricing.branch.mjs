// Order pricing helpers.

export function calculateSubtotal(items) {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export function total(items, discount = 0) {
  return calculateSubtotal(items) * (1 - discount);
}
