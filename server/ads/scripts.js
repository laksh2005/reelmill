import { askJson } from '../lib/llm.js'

// Every ad for a product is cut from the same few shots, so each one is only generated once.
export const SHOTS = ['problem', 'in_use', 'result', 'product']

const text = (description) => ({ type: 'string', description })

const part = {
  type: 'object',
  required: ['voice', 'screen', 'shot'],
  properties: {
    voice: text('What the voice says'),
    screen: text('Words on screen, at most 7'),
    shot: { type: 'string', enum: SHOTS, description: 'Which of the shared shots to show' },
  },
}

const schema = {
  type: 'object',
  required: ['scenes', 'ads'],
  properties: {
    scenes: {
      type: 'object',
      required: ['problem', 'in_use', 'result'],
      properties: {
        problem: text('Photo of the problem in an Indian home, without the product. No text or faces'),
        in_use: text('Photo of the product being used in the same place, with at most one hand. No text or faces'),
        result: text('Photo of the same place after using the product, with the product visible. No text or faces'),
      },
    },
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

// Returns what is wrong with a spoken or on-screen line, or undefined.
function findLineProblem(line, price) {
  const reason = findBannedClaim(line)
  if (reason) return `"${line}" contains ${reason}`
  if ((line.match(/\d+/g) ?? []).some((number) => Number(number) !== price)) return `"${line}" uses a number other than the price`
}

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
        const problem = findLineProblem(line, product.price)
        if (problem) problems.push(`${name}: ${problem}`)
      }
    }
    for (const line of [ad.primary_text, ad.headline]) {
      const reason = findBannedClaim(line)
      if (reason) problems.push(`${name}: "${line}" contains ${reason}`)
    }
    if (ad.body[0].shot !== 'in_use') problems.push(`${name}: the body must start with the in_use shot`)
    if (!ad.body.at(-1).screen.includes(`₹${product.price}`)) problems.push(`${name}: the last screen text must show ₹${product.price}`)
    if (ad.hooks.some((hook) => countWords([hook]) > 9)) problems.push(`${name}: a hook may have at most 9 words`)
    const words = countWords(ad.body)
    if (words < 36 || words > 48) problems.push(`${name}: the body has ${words} words, it must have 36 to 48`)
    if (ad.hooks.some((hook) => hook.shot === 'product')) problems.push(`${name}: a hook must open on the problem or the result, not the product`)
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
Shots: every part uses one of problem, in_use, result or product (a plain photo of it). Give the two hooks of an ad different shots, never the product shot.
- body: three shots, 36 to 48 spoken words in total. First the in_use shot, then the one benefit, then the price ₹${product.price}, cash on delivery and "Order now".
One message only: one problem, one benefit, one offer, one call to action.
It must make sense with the sound off, so the screen text carries the message.
Say only what the true facts support. No battery life, size, strength or material claims. No reviews, ratings, discounts or urgency.
The voice is the store, not a customer: never use I, my, we or our.
Plain spoken English. Numbers: only the price.`,
  })
}

const hooksSchema = {
  type: 'object',
  required: ['hooks'],
  properties: { hooks: { type: 'array', minItems: 3, maxItems: 3, items: text('Spoken hook, at most 9 words') } },
}

// Writes new openings for an ad that already sells, to test next.
export async function writeHooks(product, ad) {
  const { hooks } = await askJson({
    schema: hooksSchema,
    check: ({ hooks }) => {
      const problems = hooks.map((hook) => findLineProblem(hook, product.price)).filter(Boolean)
      if (hooks.some((hook) => countWords([{ voice: hook }]) > 9)) problems.push('A hook may have at most 9 words')
      if (problems.length) throw new Error(problems.join('. '))
    },
    prompt: `This hook is winning for a video ad: "${ad.hook}".
Write three new hooks to test on the same ad. Keep the buyer problem, change the way it opens.

Product: ${product.name}
True facts: ${product.facts.join('; ')}
Buyer problem: ${ad.angle}

Say only what the true facts support. No reviews, ratings, discounts or urgency.
The voice is the store, not a customer: never use I, my, we or our. Plain spoken English.`,
  })
  return hooks
}
