import { readFile } from 'node:fs/promises'

// Reads rows as objects. The named columns become numbers.
// shortcut: values cannot contain commas, use a CSV parser if a row ever needs one.
export async function readCsv(file, numbers) {
  const [header, ...rows] = (await readFile(file, 'utf8')).trim().split(/\r?\n/)
  const columns = header.split(',')
  return rows.map((row) => {
    const values = row.split(',')
    return Object.fromEntries(columns.map((column, i) => [column, numbers.includes(column) ? Number(values[i]) : values[i]]))
  })
}
