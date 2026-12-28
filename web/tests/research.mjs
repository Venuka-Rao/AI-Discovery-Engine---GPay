import test from 'node:test'
import assert from 'node:assert/strict'
import {pool,groups,ideas,outcomes,ids,stages,frequency,score,pain,unique} from '../lib/research.mjs'
test('published sources and scoring pool reconcile',()=>{
 assert.equal(unique,83)
 assert.equal(pool.length,72)
 assert.deepEqual(Object.values(groups).flat().sort(),pool.map(r=>r.id).sort())
 assert.equal(new Set(pain.map(r=>r.record_id)).size,pain.length)
})
test('all citations resolve, no duplicated mentions or invented deadlines',()=>{
 for(const list of [...stages.map(s=>ids(s[2])),...ideas.flatMap(o=>[o.evidence,o.counter]),...outcomes.map(o=>Object.values(o[1]).flat())]){
 assert.equal(new Set(list).size,list.length)
 for(const id of list)assert.ok(pool.some(r=>r.id===id))
 }
 assert.equal(Object.values(outcomes[1][1]).flat().length,0)
})
test('scores follow the stated weights',()=>{
 assert.equal(score([5,5,5,5,5]),100)
 assert.equal(score([1,2,3,4,5]),55)
 assert.deepEqual([1,2,5,10,20].map(n=>frequency(n,100)),[1,2,3,4,5])
 assert.deepEqual(ideas.map(o=>o.total),[69,66,65,60])
})

import second from '../app/review50.json' with {type:'json'}
import original from '../app/insights.json' with {type:'json'}
import checks from '../app/agreement.json' with {type:'json'}
test('second sample is distinct and preserves unknown deadlines',()=>{
 assert.equal(new Set(second.map(r=>r.id)).size,50)
 assert.equal(second.length,50)
 assert.ok(second.every(r=>r.seven_days==='unknown'&&!original.records.some(x=>x.record_id===r.id)))
 assert.equal(second.filter(r=>r.gpay).length,5)
 assert.deepEqual(['Reddit','Google Play','YouTube'].map(s=>second.filter(r=>r.source===s).length),[18,18,14])
 assert.deepEqual(['rules','ask','access','balances','timing','turns','tracking'].map(k=>second.filter(r=>r.theme===k).length),[16,8,8,6,6,3,3])
})
test('exact matches separate shared unknowns',()=>{
 assert.equal(Object.keys(checks).length,6)
 for(const [n,u,k] of Object.values(checks))assert.ok(n===u+k&&n<=20)
 assert.deepEqual(checks.seven_days,[19,19,0])
})
