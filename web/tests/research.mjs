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
