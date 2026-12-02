const fs = require('node:fs')
const path = require('node:path')

function readList(directory) {
  const rows = JSON.parse(fs.readFileSync(path.join(directory, 'pending-ui-strings.json')))
  if (!Array.isArray(rows) || !rows.every(row =>
    ['file', 'source', 'text'].every(key => typeof row[key] === 'string' && row[key].length > 0))) {
    throw new Error('Invalid pending UI report: ' + directory)
  }
  return rows
}

const [previous, candidate, output] = process.argv.slice(2)
const key = row => JSON.stringify([row.file, row.source, row.text])
const known = new Set(readList(previous).map(key))
const added = readList(candidate).filter(row => !known.has(key(row)))
fs.writeFileSync(output, JSON.stringify(added, null, 2) + '\n')
console.log('New untranslated candidates: ' + added.length)
if (added.length) process.exitCode = 1
