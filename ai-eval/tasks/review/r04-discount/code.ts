export interface Line { unitPriceKobo: number; quantity: number }

export function checkoutTotal(lines: Line[], percentOff: number): number {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPriceKobo * l.quantity, 0);
  const discounted = subtotal - subtotal * (percentOff / 100);
  const withVat = discounted * 1.075;
  return Math.round(withVat);
}
