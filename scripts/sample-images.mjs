// Restore just the bundled demo illustrations for preview, tests and Netlify builds.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

for (const file of readdirSync('samples').filter(f=>/^cards-\d{2}-\d{2}\.json$/.test(f))) {
  const batch=JSON.parse(readFileSync('samples/'+file,'utf8'))
  for (const [name,card] of Object.entries(batch)) {
    if (!/^feedback(0[1-9]|1\d)\.jpg$/.test(name)) throw Error('Invalid demo image name')
    const path='private/'+name
    if (existsSync(path)) continue
    const jpeg=Buffer.from(card.data.join(''),'base64')
    const digest=createHash('sha256').update(jpeg).digest('hex')
    if (digest!==card.sha256) throw Error('Corrupt demo image in '+file)
    writeFileSync(path,jpeg,{flag:'wx'})
  }
}
