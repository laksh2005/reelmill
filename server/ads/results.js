// Rules of thumb for a new store. Adjust them once the account has its own averages.
const ENOUGH_IMPRESSIONS = 1000
const GOOD_HOOK = 0.25 // 3-second plays per impression
const GOOD_BODY = 0.04 // clicks per 3-second play
const percent = (value) => `${(value * 100).toFixed(1)}%`
const rupees = (value) => `₹${Math.round(value)}`

// Decides what to do with one ad. breakEven is the most an order may cost in ads.
export function judge({ spend, impressions, plays_3s, clicks, purchases }, breakEven) {
  if (impressions < ENOUGH_IMPRESSIONS) return { decision: 'keep', reason: `Only ${impressions} impressions, too early to judge` }

  const cost = spend / purchases
  if (purchases && cost <= breakEven) {
    return { decision: 'keep', reason: `An order costs ${rupees(cost)}, below the ${rupees(breakEven)} break-even` }
  }
  if (spend < breakEven) return { decision: 'keep', reason: `Spent ${rupees(spend)}, less than one break-even order, so it needs more time` }

  const result = purchases ? `An order costs ${rupees(cost)}, above the ${rupees(breakEven)} break-even` : `Spent ${rupees(spend)} with no orders`
  const hook = plays_3s / impressions
  const body = plays_3s ? clicks / plays_3s : 0
  const weakHook = hook < GOOD_HOOK
  const weakBody = body < GOOD_BODY
  if (weakHook && weakBody) return { decision: 'stop', reason: `${result}. Few people stop (${percent(hook)}) and few of them click (${percent(body)})` }
  if (weakHook) return { decision: 'remake', reason: `${result}. Weak hook: only ${percent(hook)} watch 3 seconds, but ${percent(body)} of them click` }
  if (weakBody) return { decision: 'remake', reason: `${result}. Weak body: ${percent(hook)} watch 3 seconds, but only ${percent(body)} of them click` }
  return { decision: 'stop', reason: `${result}. The ad works (${percent(hook)} watch, ${percent(body)} click), so check the product page and price` }
}

// The winner is the ad with the cheapest orders among those worth keeping.
export function findWinner(results) {
  return results
    .filter((result) => result.decision === 'keep' && result.purchases)
    .sort((a, b) => a.spend / a.purchases - b.spend / b.purchases)[0]
}
