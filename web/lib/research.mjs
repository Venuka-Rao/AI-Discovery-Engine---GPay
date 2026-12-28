import rows from '../app/evidence.json' with {type:'json'}
import data from '../app/insights.json' with {type:'json'}

export const ids = s => s.split(' ').filter(Boolean)
export const pool = rows.filter(r=>!['Y221','Y1023'].includes(r.id))
export const pilot = data.records.filter(r=>['partial','live'].includes(r.badge))
export const unique = new Set(data.records.map(r=>r.record_id)).size
export const pain = data.metrics.pain_points.filter((p,i,a)=>a.findIndex(q=>q.record_id===p.record_id)===i)
export const groups = {
  'Google Pay group or request experience': ids('R403 P459 R467 R595 R639 R794'),
  'Google Pay transfer mentioned only': ['R348'],
  'Splitwise listing': pool.filter(r=>r.url.includes('Splitwise')).map(r=>r.id),
  'Behaviour across products or without an app': ids('P1 P102 P192 P243 P352 P665 P668 R194 R225 R239 Y1268 Y1361 P280 P351 P474 P638 R51 R143 R149 R240 R264 R272 R298 R318 R446 Y1282 Y1372 Y1404 R35 R97 R195 Y1286 Y1313 Y1315 P481 R395 R534 Y556 P588 R129'),
  'Splitwise mentioned in a discussion': ['P363']
}
groups['Unclear product'] = pool.filter(r=>!Object.values(groups).flat().includes(r.id)).map(r=>r.id)

export const stages = [
 ['Add the expense','People reconstruct trip costs from chat. A late entry could delay reconciliation even before the clock starts.','P588 A5043','Partial'],
 ['Allocate shares','Equal shares can feel unfair when people ordered different items.','P481 Y556 R395','Direct'],
 ['Notice the balance','Finding pending splits across groups can require repeated searches.','P459','Direct'],
 ['Verify the calculation','A net transfer can look wrong even when each line appears right.','A4266 A4368 A4599 A4500','Direct'],
 ['Resolve disagreements','Groups need to agree who participated and which amount is fair.','P481 R395 A5104','Partial'],
 ['Initiate repayment','The person who paid may hesitate to raise money with friends.','P1 P102 P665 R403','Partial'],
 ['Complete payment','A person may wait for payday or for more expenses to be entered.','Y1404 P638 R143','Mostly group-led'],
 ['Record an outside payment','A transfer can be missing from the ledger or entered twice.','A4933 A5032 R129','Direct'],
 ['Close the last share','Some groups wait for the trip to end. Individual transfers cannot establish when the whole bill closed.','A4975 A5043 R272','Partial']
]
export function score([f,s,m,c,p]){
 return Math.round(5*f+4*s+5*m+3*c+3*p)
}
export function frequency(n,total){
 return 1+[2,5,10,20].filter(t=>100*n/total>=t).length
}
// Editorial assessments of the published hand-reviewed sample. Revisit after interviews.
export const ideas = [
 ['Asking friends for a share','P1 P102 P192 P243 P352 P665 P668 R225 R239 Y1361','R403 Y1268',6,
 'People who front meals sometimes absorb the cost or avoid paying first again.',
 'They may want a shared understanding of who owes what before asking feels personal.',
 'Some use humour or a manual request. Ask whether they had already agreed on the amount and when the last person paid.',
 [4,3,3,3],'Repeated chasing spans several sources. The social cost is clear, but its effect on the final share is uncertain and the group decides when to pay.'],
 ['Waiting to combine balances','P351 P638 R272 R318 A5043','R143 R298',7,
 'Flatmates and travellers sometimes wait for more entries or a group milestone.',
 'People may want to know when the ledger is complete before paying once.',
 'They batch transfers. Ask whether everyone deliberately chose a later date and whether earlier closure would help.',
 [4,4,3,2],'Several sources describe prolonged waits. A shared schedule can be intentional and difficult for the app to influence.'],
 ['Understanding net amounts','A4063 A4266 A4368 A4599 A5401','A4500 A5052',4,
 'Splitwise reviewers question proposed transfers and differing balances.',
 'Members may need to trace a net amount back to individual bills before agreeing.',
 'Some check individual balances. Ask GPay users to explain a recent split and whether uncertainty delayed payment.',
 [3,3,2,4],'Repeated confusion on one competitor listing. Showing the calculation is feasible, but delay and transferability remain uncertain.'],
 ['Matching a payment to a bill','A4120 A4234 A4566 A4812 A4933 A5032 A5502','R129',8,
 'Splitwise reviewers describe missing controls, duplicate entries and payments that do not match a bill.',
 'People paying elsewhere may need to confirm which share is still open.',
 'People use notes or a spreadsheet. Ask whether the money moved before the app showed closure and why.',
 [3,4,2,4],'Extra reconciliation can keep an entry open after payment. Recording is product-influenceable. The direct complaints come from one competitor.']
].map(([title,refs,counter,stage,observed,hypothesis,check,ratings,why])=>{
 const evidence=ids(refs)
 const factors=[frequency(evidence.length,pool.length),...ratings]
 return {title,evidence,counter:ids(counter),stage,observed,hypothesis,check,factors,why,total:score(factors)}
}).sort((a,b)=>b.total-a.total)

export const outcomes = [
 ['Completion',{'Fully settled by group':['A4975'],'Partly settled':[],'Outstanding when described':ids('P363 Y1372')}],
 ['From expense entry',{'Closed within 7 days':[],'Closed later':[],'Open beyond day 7':[],'Window incomplete':[]}],
 ['Payment and recording',{'In app':[],'External, recorded':[],'External, missing before manual note':['A4933'],'Mixed':[]}]
]
