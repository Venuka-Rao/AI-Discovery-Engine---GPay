import test from 'node:test'
import assert from 'node:assert/strict'
import {valid,safe} from '../lib/analyse.mjs'
import rows from '../app/evidence.json' with {type:'json'}
const t='My flatmate paid on Friday.'
const x={sentiment:'neutral',theme:'Timing',settlement:'unknown',within_seven_days:'unknown',relevance:'relevant',observation:'Reported payment',evidence:'paid on Friday'}
test('preserve unknown timing',()=>assert.ok(valid(x,t)))
test('reject invented quote',()=>assert.ok(!valid({...x,evidence:'week'},t)))
test('reject contradictory closure',()=>assert.ok(!valid({...x,within_seven_days:'yes'},t)))
test('contact filter',()=>assert.ok(safe(t)&&!safe('email hello@example.org')&&!safe('call 1234567890')))
test('evidence integrity',()=>{assert.equal(new Set(rows.map(x=>x.id)).size,74);assert.equal(rows.filter(x=>x.quote).length,22);assert.ok(rows.every(x=>x.url.startsWith('https://')))})
