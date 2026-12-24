// Videos are made one at a time to stay within memory and free GPU limits.
let last = Promise.resolve()

export function enqueue(work) {
  last = last.then(work).catch(console.error)
}
