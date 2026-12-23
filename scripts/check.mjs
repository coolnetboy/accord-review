import './sample-images.mjs'
import {readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {startBoard} from '../server/core.mjs'
const {items}=startBoard('sample')
const page=readFileSync('public/index.html','utf8')
assert(page.includes('data-app-id="accord-review"')&&page.includes('合见 ACCORD'))
for(const file of ['public/app.js','public/access.js'])assert(readFileSync(file,'utf8').includes('import {brand,'))
for(const file of ['public/ui.js','public/report.js'])assert(readFileSync(file,'utf8').includes('designed by 笃问'))
assert.equal(items.length,19)
assert.equal(items.filter(t=>t.events.length>0).length,0)
assert.equal(new Set(items.map(t=>t.pic)).size,19)
assert.equal(items.filter(t=>t.group==='main').length,19)
assert.equal(items.flatMap(t=>t.checks).length,34)
assert.equal(new Set(items.map(t=>t.id)).size,19)
for(const item of items){
  assert(item.title&&item.steps&&item.pic&&item.original&&item.checks.length)
  assert.equal(item.page,items.indexOf(item)+1)
  assert.equal(item.pic,'feedback'+String(item.page).padStart(2,'0'))
  assert(readFileSync('private/'+item.pic+'.jpg').length>1000)
}
for(const f of readdirSync('private'))assert(['bootstrap.json','list.json',...items.map(t=>t.pic+'.jpg')].includes(f),'unexpected file under private/')
for(const f of readdirSync('public')){
  assert(/^[a-z]+\.(css|js|html|svg)$/.test(f),'unexpected file under public/')
  if(f.endsWith('.js'))execFileSync(process.execPath,['--check','public/'+f])
}
execFileSync(process.execPath,['--check','netlify/functions/api.mjs'])
console.log('Ready: 19 demo cases, 34 criteria. All references verified.')
