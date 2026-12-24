import { spawn } from 'node:child_process'
import { buffer } from 'node:stream/consumers'

// Runs a program, passing input on stdin, and returns what it prints.
export async function run(command, args, input = '', env = process.env) {
  const child = spawn(command, args, { timeout: 300_000, env })
  const exited = new Promise((resolve, reject) => child.on('close', resolve).on('error', reject))
  child.stdin.end(input)
  const [output, errors, code] = await Promise.all([buffer(child.stdout), buffer(child.stderr), exited])
  if (code !== 0) throw new Error(`${command} failed: ${errors.toString().trim().split('\n').at(-1)}`)
  return output.toString()
}
