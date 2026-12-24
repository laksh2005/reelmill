// The most you can pay for ads per order placed before losing money.
// Refused items go back into stock, so a refusal costs delivery and return only.
export function breakEvenCost({ price, product_cost, delivery_cost, return_cost, refused_rate }) {
  const deliveredProfit = price - product_cost - delivery_cost
  const refusedLoss = delivery_cost + return_cost
  return (1 - refused_rate) * deliveredProfit - refused_rate * refusedLoss
}
