'use client'
import {useState} from 'react'
import rows from '../app/review50.json'
import agreement from '../app/agreement.json'

const themes={rules:'How to divide the bill',ask:'Asking for repayment',access:'App access and limits',balances:'Understanding balances',timing:'Repayment expectations',turns:'Taking turns',tracking:'Keeping a record'}
const count=(key,value)=>rows.filter(r=>r[key]===value).length
export function Brief(){
 return <section className="card research">
 <small>SECOND SAMPLE · {rows.length} COMMENTS REVIEWED WITH CHATGPT</small>
 <h2>Does a request settle the bill, or just start the conversation?</h2>
 <div className="kpi-grid">{[['ask','about asking'],['rules','about splitting rules'],['balances','about balances']].map(([key,label])=><div className="kpi-card" key={key}><strong className="kpi-value">{count('theme',key)}</strong>{label}</div>)}</div>
 <p>Of eight comments about asking, five give advice. Two describe avoiding future outings or fronting the bill (R540, R232). R465 describes using a GPay request. None establishes when the last person paid.</p>
 <p>Five mention GPay. All 18 store reviews concern Splitwise. Use these patterns to plan the survey analysis. The original opportunity ranking uses its own 72 records.</p>
 </section>
}
export function Findings(){
 return <section className="card research"><h2>What the second sample changes</h2>
 <h3>Separate agreeing on a share from collecting it</h3>
 <p>16 of 50 comments focus on splitting rules. Y1794 objects to covering others’ orders. Y1520 describes choosing who pays in advance. In contrast, R792 describes taking turns without an explicit discussion. Check whether groups agreed on amounts before anyone asked for money.</p>
 <h3>A clearer balance can help even before repayment</h3>
 <p>Six Splitwise reviews concern balances. A5350 describes calculating shares during a trip. A5817 describes a missing debt. A5868 reports an incorrect history after settling. A history problem after payment cannot explain a delay before payment.</p>
 <h3>Account for source bias</h3>
 <p>All eight comments about asking come from Reddit. All six balance comments come from one competitor listing. The selection favoured repayment language. A theme count measures what appeared in this sample, not how often GPay users experience it.</p>
 <details><summary>All seven primary themes</summary>{Object.entries(themes).map(([k,v])=><p key={k}>{v} · {count('theme',k)} of 50</p>)}</details>
 </section>
}
export function Explorer(){
 const [filters,set]=useState({})
 const [q,search]=useState('')
 const fields={source:'Source',theme:'Theme',kind:'Evidence type',group:'Context',role:'Role',state:'Payment status',method:'Method',gpay:'GPay mention'}
 const label=(k,v)=>k==='theme'?themes[v]:k==='gpay'?(v?'Mentions GPay':'No GPay mention'):v
 const visible=rows.filter(r=>Object.entries(filters).every(([k,v])=>!v||String(r[k])===v)&&[r.id,r.summary].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 return <section className="card research"><h2>Explore the 50 additional comments</h2>
 <p>ChatGPT paraphrases. Each row has one primary theme. A report describes a personal experience or habit. Payment status can refer to one share. All 50 group deadlines are unknown.</p>
 <div className="line"><input aria-label="Find a new record" placeholder="ID or keyword" value={q} onChange={e=>search(e.target.value)}/>
 {Object.entries(fields).map(([k,name])=><label key={k}>{name}<select value={filters[k]||''} onChange={e=>set({...filters,[k]:e.target.value})}><option value="">All</option>{[...new Set(rows.map(r=>r[k]))].map(v=><option key={String(v)} value={String(v)}>{label(k,v)}</option>)}</select></label>)}
 <button type="button" className="ghost" onClick={()=>{set({});search('')}}>Reset sample</button></div>
 <details key={JSON.stringify([q,filters])} open={visible.length<rows.length}><summary>{visible.length} of 50 · View matching records</summary>
 {visible.map(r=><article key={r.id}><strong>{r.id} · {r.source} · {themes[r.theme]}</strong><p>{r.summary}</p><small>{r.kind} · {r.group} · Role {r.role} · Status {r.state} · Method {r.method}</small></article>)}
 {!visible.length&&<p>Remove a filter to broaden the sample.</p>}</details></section>
}
export function Segments(){
 return <section className="card research"><h2>What we can tell about the group</h2>
 <p>Among 50 additional comments, {count('role','participant')} identify a participant, {count('role','payer')} a payer and {count('role','observer')} an observer. The role is unclear in {count('role','unknown')}. Context includes friends, dining, trips and households. Use Read the evidence to filter these records.</p>
 <h3>Fast share versus delayed share</h3>
 <p>In the earlier sample R239 reports paying a personal share in five minutes. R51 describes a forgotten share repaid after two months. R272 describes deliberately clearing balances in batches. The same open balance can reflect forgetfulness or agreement to wait.</p>
 <p>In the new sample {count('state','paid')} describe payment, {count('state','open')} describe money owed and {count('state','unknown')} lack a clear outcome. There is no verified whole-bill comparison by day seven. Group size, amount and frequency are too sparse for a reliable split.</p>
 <details><summary>Where size, amount and frequency are explicit</summary>
 <p><b>Size.</b> A5817 mentions a five-member group with a balance mismatch. One case cannot show that larger groups settle more slowly.</p>
 <p><b>Amount.</b> R792 describes taking turns for outings and sharing more expensive bills. Y1607 also changes the arrangement with the amount. Neither gives a closure timeline.</p>
 <p><b>Frequency.</b> A4203 describes home expense tracking on one or two days per month. A5350 describes working out shares during a trip. Recording frequency alone cannot establish repayment speed.</p></details></section>
}
export function Check(){
 const labels=['Relevance','Theme','Writer role','Payment method','Payment status','Closed in 7 days']
 return <section className="card research"><h2>Human and ChatGPT review · 20 comments</h2>
 <p>A human labelled all 20 first. ChatGPT then reviewed the same text with those labels visible. This measures agreement. The Groq pilot used different records and has no accuracy estimate here.</p>
 <div style={{overflowX:'auto'}}><table><thead><tr><th>Field</th><th>Matches / 20</th><th>Both unknown</th><th>Other matches</th></tr></thead>
 <tbody>{Object.values(agreement).map(([n,u,k],i)=><tr key={labels[i]}><td>{labels[i]}</td><td>{n}/20</td><td>{u}</td><td>{k}</td></tr>)}</tbody></table></div>
 <p>Every match on timing was unknown. R143 reports quick digital payments but never establishes when every share closed. R129 describes a spreadsheet for tracking, which gives no evidence of the transfer channel. Broad theme labels and overlapping roles also reduce exact matches.</p>
 <h3>Errors found in the original pilot</h3><ul>
 <li>A4017 praised splitting, but the partial AI output left sentiment unknown. Check short praise against the source before treating it as missing.</li>
 <li>A4011 praised usability and criticised the cost of extra entries. The positive tag hides that criticism. Retain both observations.</li>
 <li>A4021 produced two descriptions of the same balance problem. The dashboard now shows one pain point per record.</li></ul>
 <p>Original outputs are preserved. These examples illustrate failure modes. They cannot establish an error rate for another model.</p></section>
}
export function Survey(){
 return <section className="card research"><h2>What to check in the survey</h2>
 <p>Start with people who fronted a group meal in the last three months. Compare friends and colleagues where responses allow. Include people who settled quietly as well as those with open balances.</p>
 <ol><li>Did people who felt awkward asking report longer delays even when shares were clear? If comfortable groups also waited, check other reasons.</li>
 <li>Did uncertainty about an amount come before the delay? If it appeared only after payment, investigate recording separately.</li>
 <li>Did groups agree to wait, or did a paid share remain open in the app? Separate intentional batching from missed recording.</li></ol>
 <p>Use only questions actually asked. Check the last share against the entry date. Keep incomplete observation windows and unknown dates separate. No final problem or solution has been selected.</p>
 <p>All four opportunities must preserve payment and UPI behaviour and exclude automated debtor nudges, incentives, rewards and gamification.</p></section>
}
