import { askJson } from '../lib/llm.js'

const text = (description) => ({ type: 'string', description })

const part = {
  type: 'object',
  required: ['voice', 'screen', 'motion'],
  properties: {
    voice: text('What the voice says'),
    screen: text('Words on screen, at most 7'),
    motion: text('What moves in this shot, starting from the product photo. No text, screens or faces'),
  },
}

const schema = {
  type: 'object',
  required: ['ads'],
  properties: {
    ads: {
      type: 'array',
      minItems: 2,
      maxItems: 2,
      items: {
        type: 'object',
        required: ['angle', 'hooks', 'body', 'primary_text', 'headline'],
        properties: {
          angle: { type: 'integer', description: 'Number of the angle used' },
          hooks: { type: 'array', minItems: 2, maxItems: 2, items: part },
          body: { type: 'array', minItems: 3, maxItems: 3, items: part },
          primary_text: text('Text above the ad on Meta, at most 125 characters'),
          headline: text('Headline under the ad, at most 40 characters'),
        },
      },
    },
  },
}

const BANNED = [
  [/\b(only|just|last) \d+ (left|pieces|units|in stock)/i, 'fake scarcity'],
  [/\b(hurry|limited (time|stock|offer)|today only|selling fast)\b/i, 'fake urgency'],
  [/\d\s?% off|\bdiscount|\bsale\b|\bwas ₹|\bfree\b/i, 'a discount or free offer that does not exist'],
  [/\b(customers|users|people) (love|say|rate)|\b(best.?seller|#1|rated|reviews?|stars?|trusted by)\b/i, 'an invented review or rating'],
  [/\b(i|my|me|we|our)\b/i, 'a voice that sounds like a customer'],
]

// Returns the reason a line is not honest, or undefined.
export const findBannedClaim = (line) => BANNED.find(([pattern]) => pattern.test(line))?.[1]

const countWords = (parts) => parts.reduce((total, item) => total + item.voice.trim().split(/\s+/).length, 0)

export function checkAds({ ads }, product, angleCount) {
  const problems = []
  const numbers = ads.map((ad) => ad.angle)
  if (new Set(numbers).size !== ads.length || numbers.some((number) => number < 1 || number > angleCount)) {
    problems.push('Use two different angles from the list')
  }
  for (const [index, ad] of ads.entries()) {
    const name = `Ad ${index + 1}`
    for (const part of [...ad.hooks, ...ad.body]) {
      for (const line of [part.voice, part.screen]) {
        const reason = findBannedClaim(line)
        if (reason) problems.push(`${name}: "${line}" contains ${reason}`)
        const wrong = (line.match(/\d+/g) ?? []).filter((number) => Number(number) !== product.price)
        if (wrong.length) problems.push(`${name}: "${line}" uses a number other than the price`)
      }
    }
    for (const line of [ad.primary_text, ad.headline]) {
      const reason = findBannedClaim(line)
      if (reason) problems.push(`${name}: "${line}" contains ${reason}`)
    }
    if (!ad.body.at(-1).screen.includes(`₹${product.price}`)) problems.push(`${name}: the last screen text must show ₹${product.price}`)
    if (ad.hooks.some((hook) => countWords([hook]) > 9)) problems.push(`${name}: a hook may have at most 9 words`)
    const words = countWords(ad.body)
    if (words < 28 || words > 42) problems.push(`${name}: the body has ${words} words, it must have 28 to 42`)
  }
  if (problems.length) throw new Error(problems.join('. '))
}

export function writeAds(product, angles) {
  return askJson({
    schema,
    check: (answer) => checkAds(answer, product, angles.length),
    prompt: `Write two video ads for Meta Reels in India, each on a different angle. Choose the highest ranked angles that suit video.

Product: ${product.name}, ₹${product.price}, cash on delivery
True facts: ${product.facts.join('; ')}
Angles, best first:
${angles.map(({ problem, angle }, index) => `${index + 1}. ${problem} -> ${angle}`).join('\n')}

Each ad has two different hooks that can both lead into the same body.
- hook: at most 9 spoken words. The problem or the result is visible straight away.
- body: three shots, 28 to 42 spoken words in total. First the product in use, then the one benefit, then the price ₹${product.price}, cash on delivery and "Order now".
One message only: one problem, one benefit, one offer, one call to action.
It must make sense with the sound off, so the screen text carries the message.
Say only what the true facts support. No battery life, size, strength or material claims. No reviews, ratings, discounts or urgency.
The voice is the store, not a customer: never use I, my, we or our.
Plain spoken English. Numbers: only the price.`,
  })
}
