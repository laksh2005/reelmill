import { askJson } from '../lib/llm.js'

const MIN_WORDS = 130
const MAX_WORDS = 185
const MAX_CLIPS = 3

const text = (description) => ({ type: 'string', description })

const shot = {
  type: 'object',
  required: ['type', 'text', 'detail', 'fact'],
  properties: {
    type: { type: 'string', enum: ['clip', 'source', 'number', 'text'] },
    text: text('Words on screen, at most 6. For a number shot, only the number, such as $999'),
    detail: text('clip: what the camera sees, with no text, logos or real people. number: a label of at most 5 words. Otherwise empty'),
    fact: { type: 'integer', description: 'The fact this shot shows, or 0 if none' },
  },
}

const scene = {
  type: 'object',
  required: ['role', 'narration', 'facts', 'shots'],
  properties: {
    role: { type: 'string', enum: ['hook', 'point', 'cta'] },
    narration: text('What the presenter says'),
    facts: { type: 'array', items: { type: 'integer' }, description: 'IDs of every fact used' },
    shots: { type: 'array', minItems: 1, maxItems: 4, items: shot },
  },
}

const schema = {
  type: 'object',
  required: ['headline', 'scenes', 'caption', 'hashtags'],
  properties: {
    headline: text('At most 7 words'),
    scenes: { type: 'array', minItems: 5, maxItems: 7, items: scene },
    caption: text('Instagram caption, 2 or 3 short sentences'),
    hashtags: { type: 'array', minItems: 4, maxItems: 8, items: { type: 'string' } },
  },
}

const RULES = `Structure: one hook, then three to five points, then one cta.
- hook: at most 12 words, the most surprising fact, spoken in 3 to 4 seconds. One or two shots.
- point: 25 to 40 words and three or four shots, because the picture must change every 3 seconds.
- cta: at most 15 words, asks viewers to follow for daily AI news. One text shot.
Total narration: ${MIN_WORDS + 10} to ${MAX_WORDS - 10} words.
Shots: "clip" is an AI video, use 2 or 3 in the whole reel, each showing an ordinary person, place or object that matches the words, such as a shopkeeper in Mumbai typing on a phone. Never abstract graphics, and never a visible screen, sign or paper, because AI video cannot write. Show phones from behind. "source" shows the article with the fact highlighted. "number" is a big figure. "text" is animated words. Use at least three types.
Voice: a friend explaining news to a friend in India. Short spoken sentences, simple English, no hype, no emojis. Write numbers and years as digits.
Truth: use only the facts listed. Do not add motives, effects or opinions. Write large numbers the way the facts do, such as 500 million. List every fact you use. Never add a number, name or claim that is not there.`

const countWords = (value) => value.trim().split(/\s+/).length
const findNumbers = (value) => (value.match(/\d[\d,.]*/g) ?? []).map((number) => number.replace(/[,.]+$/, '').replaceAll(',', ''))

export function checkScript({ scenes, headline }, facts) {
  const problems = []
  const roles = scenes.map((item) => item.role)
  const points = scenes.filter((item) => item.role === 'point')
  const shots = scenes.flatMap((item) => item.shots)
  const words = scenes.reduce((total, item) => total + countWords(item.narration), 0)
  const byId = new Map(facts.map((fact) => [fact.id, fact]))

  if (roles[0] !== 'hook' || roles.at(-1) !== 'cta' || points.length !== scenes.length - 2) {
    problems.push('The order must be one hook, then points, then one cta')
  }
  if (points.length < 3 || points.length > 5) problems.push(`There are ${points.length} points, there must be 3 to 5`)
  if (words < MIN_WORDS || words > MAX_WORDS) problems.push(`The narration has ${words} words, it must have ${MIN_WORDS} to ${MAX_WORDS}`)
  if (new Set(shots.map((item) => item.type)).size < 3) problems.push('Use at least three types of shot')
  if (shots.filter((item) => item.type === 'clip').length > MAX_CLIPS) problems.push(`Use at most ${MAX_CLIPS} clips`)
  if (points.some((item) => item.shots.length < 2)) problems.push('Every point needs at least two shots')
  if (points.some((item) => !item.facts.length)) problems.push('Every point must cite a fact')

  for (const [index, item] of scenes.entries()) {
    const cited = [...item.facts, ...item.shots.map((entry) => entry.fact).filter(Boolean)]
    const unknown = cited.filter((id) => !byId.has(id))
    if (unknown.length) problems.push(`Scene ${index + 1} cites facts that do not exist: ${unknown}`)
    if (item.shots.some((entry) => entry.type === 'source' && !entry.fact)) problems.push(`Scene ${index + 1} has a source shot with no fact`)

    const allowed = findNumbers(cited.map((id) => `${byId.get(id)?.fact} ${byId.get(id)?.quote}`).join(' '))
    const used = findNumbers([item.narration, ...item.shots.map((entry) => entry.text)].join(' '))
    const invented = used.filter((number) => !allowed.includes(number))
    if (invented.length) problems.push(`Scene ${index + 1} uses numbers that are not in its facts: ${invented}`)
  }
  const known = findNumbers(facts.map((fact) => `${fact.fact} ${fact.quote}`).join(' '))
  if (findNumbers(headline).some((number) => !known.includes(number))) problems.push('The headline uses a number that is not in the facts')

  if (problems.length) throw new Error(problems.join('. '))
}

const listFacts = (facts) => facts.map(({ id, fact, quote }) => `${id}. ${fact} (quote: "${quote}")`).join('\n')

const mistakesSchema = {
  type: 'object',
  required: ['mistakes'],
  properties: {
    mistakes: {
      type: 'array',
      items: {
        type: 'object',
        required: ['words', 'problem'],
        properties: { words: text('The exact words that are wrong'), problem: text('What the facts say instead') },
      },
    },
  },
}

// A second reading catches changed meanings, such as "sued" for "complained", that rules cannot.
async function checkMeaning({ headline, scenes, caption }, facts) {
  const lines = [headline, ...scenes.flatMap((item) => [item.narration, ...item.shots.map((entry) => `${entry.text} ${entry.type === 'number' ? entry.detail : ''}`)]), caption]
  const { mistakes } = await askJson({
    schema: mistakesSchema,
    check: () => {},
    prompt: `You are a strict fact checker. List every statement below that says more than the facts, or something different.
Look for changed verbs (complained is not sued), wrong timing, causes, motives, effects or links the facts do not state (who is hurt, how people use something), and claims reported as proven.
Ignore style, short labels that paraphrase a fact, simplifications that keep the meaning, and requests to follow. Return an empty list if everything is supported.

Facts:
${listFacts(facts)}

Statements:
${lines.join('\n')}`,
  })
  if (mistakes.length) throw new Error(mistakes.map(({ words, problem }) => `"${words}" is wrong: ${problem}`).join('. '))
}

async function checkAll(script, facts) {
  checkScript(script, facts)
  await checkMeaning(script, facts)
}

export function writeScript({ title, facts }) {
  return askJson({
    schema,
    check: (script) => checkAll(script, facts),
    prompt: `Write a 60 second vertical reel about this story.\n\n${RULES}\n\nStory: ${title}\nFacts:\n${listFacts(facts)}`,
  })
}

const revisionSchema = {
  type: 'object',
  required: ['scene', 'fix', 'script'],
  properties: {
    scene: { type: 'integer', description: 'The number of the scene to fix, counting from 1' },
    fix: {
      type: 'string',
      enum: ['words', 'visuals', 'presenter'],
      description: 'words: narration or on-screen text. visuals: the shots. presenter: the face or lip sync looks wrong',
    },
    script: schema,
  },
}

// Applies a reviewer's comment to one scene. Everything else is taken from the approved script, whatever the model returns.
export async function reviseScript({ script, facts, comment }) {
  const merge = ({ scene, fix, script: revised }) => {
    const current = script.scenes[scene - 1]
    if (!current || !revised.scenes[scene - 1]) throw new Error(`There is no scene ${scene}`)
    const next = {
      words: { ...revised.scenes[scene - 1], take: current.take },
      visuals: { ...current, shots: revised.scenes[scene - 1].shots },
      presenter: { ...current, take: (current.take ?? 1) + 1 },
    }[fix]
    return { ...script, scenes: script.scenes.with(scene - 1, next) }
  }
  const answer = await askJson({
    schema: revisionSchema,
    check: (result) => checkAll(merge(result), facts),
    prompt: `A reviewer rejected this reel. Decide which one scene the comment is about and what kind of fix it needs, then return the whole script with only that scene changed.

Comment: ${comment}

${RULES}

Facts:
${listFacts(facts)}

Current script:
${JSON.stringify(script)}`,
  })
  return { scene: answer.scene, fix: answer.fix, script: merge(answer) }
}
