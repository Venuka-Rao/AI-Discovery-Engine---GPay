// Run from web/. Private files stay outside the repository.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import Papa from 'papaparse'
import {analyseV2} from '../lib/v2/provider.mjs'
import {safe} from '../lib/analyse.mjs'
import {pilot} from '../lib/research.mjs'

const [mode='prepare',dir='../../settlement-private',size='200']=process.argv.slice(2)
const root=fs.realpathSync(dir)
if(root.startsWith(path.resolve('..')+path.sep)||root===path.resolve('..')) throw Error('Choose a private directory outside the checkout')
const file=name=>path.join(root,name)
const read=name=>{
 const r=Papa.parse(fs.readFileSync(file(name),'utf8'),{header:true,skipEmptyLines:'greedy'})
 if(r.errors.length||new Set(r.data.map(x=>x.record_id)).size!==r.data.length)throw Error('Check CSV and unique IDs in '+name)
 return r.data
}
const save=(name,rows)=>{
 if(!fs.existsSync(file(name)))fs.writeFileSync(file(name),Papa.unparse(rows,{escapeFormulae:true}),{flag:'wx',mode:0o600})
}
const fields={relevance:'relevance.classification',theme:'discovery.primary_theme',role:'context.role',method:'journey.payment_method',status:'settlement.payment_state',seven_days:'settlement.within_seven_days'}
const digest=s=>createHash('sha256').update(s).digest('hex')
const limit=Number(size)
if(!Number.isInteger(limit)||limit<1)throw Error('Enter a positive batch size')
const log=file('results.jsonl')
const results=new Map()
if(fs.existsSync(log))for(const line of fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean)){
 const item=JSON.parse(line)
 results.set(item.id,item)
}
const holdout=read('golden_set.csv')
if(holdout.length!==20)throw Error('Expected 20 reserved IDs')
const exclude=new Set([...holdout.map(x=>x.record_id),...pilot.map(x=>x.record_id)])
const item=({record_id,source,feedback_text})=>({record_id,source,feedback_text,approved:''})
if(mode==='prepare'){
 const seen=new Set()
 const strata=Object.groupBy(read('relevant_feedback.csv').filter(r=>{
  const key=r.feedback_text.trim().toLowerCase()
  if(exclude.has(r.record_id)||seen.has(key)||!safe(r.feedback_text))return false
  seen.add(key)
  return true
 }),r=>r.source)
 for(const list of Object.values(strata))list.sort((a,b)=>digest(a.record_id).localeCompare(digest(b.record_id)))
 const sample=[]
 while(sample.length<limit&&Object.values(strata).some(a=>a.length))
  for(const list of Object.values(strata))if(list.length&&sample.length<limit)sample.push(item(list.shift()))
 save('sample.csv',sample)
 save('blind.csv',holdout.map(r=>({...item(r),...Object.fromEntries(Object.keys(fields).map(f=>[f,''])),quotes_exact:'',unsupported_claims:'',notes:''})))
 console.log('Files preserved if already present. Sample',read('sample.csv').length,'Blind',read('blind.csv').length)
}else if(['run','validate'].includes(mode)){
 const blind=mode==='validate'
 const rows=read(blind?'blind.csv':'sample.csv')
 const allowed=new Set((blind?holdout:read('relevant_feedback.csv')).map(r=>r.record_id))
 let done=0
 for(const r of rows){
  const id=r.record_id
  if(!allowed.has(id)||(!blind&&exclude.has(id)))throw Error('Unexpected ID '+id)
  if(done>=limit||r.approved!=='yes'||!safe(r.feedback_text))continue
  if(blind&&Object.keys(fields).some(f=>!r[f]))continue
  if(results.get(id)?.analysis)continue
  if(!process.env.GROQ_API_KEY)throw Error('Set a private, free-only Groq key')
  let result
  for(let retry=0;retry<=3;retry++){
   result=await analyseV2(r.feedback_text,{includeV1:false})
   if(result.status!==502||retry===3)break
   await wait(2000*2**retry)
  }
  if(result.quota_exhausted){console.log('Provider quota reached. Resume later.');break}
  const status=result.ok?(result.analysis.review.requires_human_review==='yes'?'review':'complete'):result.status===422?'incomplete':'failed'
  const entry={id,status,hash:digest(r.feedback_text),analysis:result.analysis,version:result.promptVersion,model:result.model}
  fs.appendFileSync(log,JSON.stringify(entry)+'\n',{mode:0o600})
  results.set(id,entry)
  console.log(++done,id,status)
  await wait(2000)
 }
}else if(mode!=='report')throw Error('Use prepare, run, validate or report')

const sample=read('sample.csv')
const buckets=Object.groupBy(sample,r=>results.get(r.record_id)?.status||'pending')
console.table(Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,v.length])))
const compared=read('blind.csv').filter(r=>holdout.some(h=>h.record_id===r.record_id)&&results.get(r.record_id)?.analysis&&results.get(r.record_id).hash===digest(r.feedback_text))
const summary={}
for(const [field,key] of Object.entries(fields)){
 const pairs=compared.filter(r=>r[field]).map(r=>[r[field],key.split('.').reduce((a,k)=>a[k],results.get(r.record_id).analysis)])
 const correct=pairs.filter(([a,b])=>a===b).length
 const known=pairs.filter(([a])=>a!=='unknown')
 summary[field]={n:pairs.length,correct,incorrect:pairs.length-correct,aiUnknown:pairs.filter(([,b])=>b==='unknown').length,bothUnknown:pairs.filter(([a,b])=>a===b&&a==='unknown').length,knownCorrect:known.filter(([a,b])=>a===b).length,knownN:known.length,agreement:pairs.length?(100*correct/pairs.length).toFixed(1)+'%':'pending'}
}
console.table(summary)
for(const key of ['quotes_exact','unsupported_claims'])console.log(key,Object.fromEntries(Object.entries(Object.groupBy(compared,r=>r[key]||'pending')).map(([k,v])=>[k,v.length])))
