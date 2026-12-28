import {pool, groups, stages, ids, ideas, outcomes, unique, pilot} from '../lib/research.mjs'

function Sources({list,label='Evidence'}){
 const records=list.map(id=>pool.find(r=>r.id===id))
 if(!list.length) return <p>{label} · 0</p>
 return <details><summary>{label} · {list.length} records across {new Set(records.map(r=>r.source)).size} sources</summary>
 {records.map(r=><article key={r.id}><a href={r.url} target="_blank" rel="noreferrer">{r.id} · {r.source}</a> · {r.theme}
 <p>{r.summary}</p>{r.quote && <blockquote>“{r.quote}”</blockquote>}</article>)}</details>
}
export function Objective(){
 return <section className="card research"><small>GOOGLE PAY INDIA · GROWTH RESEARCH</small>
 <h2>How can more shared expenses close within seven days?</h2>
 <p>Count a bill once every share is paid in the app or marked paid after an outside transfer. Divide bills closed within 168 hours of entry by all bills with a full seven days of observation. Multiply by 100.</p>
 <h3>Start with people who pay for group meals</h3>
 <p>{ideas[0].observed} Compare their last quick and delayed meals across colleagues and friends. If the amount was clear and everyone agreed to wait, explore intentional batching instead.</p>
 <Sources list={ideas[0].evidence}/>
 <h3>Settlement outcomes</h3>
 <p>These {pool.length} hand-reviewed records exclude two how-to questions. No verified entry-to-final-share timeline is available. We cannot estimate GPay’s rate. A four-week trip does not tell us when the bill was added.</p>
 {outcomes.map(([name,buckets])=>{
 const n=Object.values(buckets).flat().length
 return <details key={name}><summary>{name} · {n} known / {pool.length-n} unclear</summary>
 {Object.entries(buckets).map(([key,list])=><Sources key={key} list={list} label={key}/>)}</details>})}
 <p>Counts reflect explicit evidence in published summaries and excerpts. Each dimension stands alone. Zero means no qualifying example in this sample.</p></section>
}
export function Journey(){
 return <div className="stack research journey-grid"><p className="page-lead">Explore where a bill might stall. Stages overlap and counts measure mentions. Direct and partial refer to GPay’s ability to help. Treat each link to delay as a hypothesis.</p>
 {stages.map(([name,desc,refs,control],i)=><section key={name} className="card">
 <small>STEP {i+1} · {control} · {ids(refs).length>1?'Multiple examples':'Limited evidence'}</small><h2>{name}</h2><p>{desc}</p>
 <Sources list={ids(refs)}/></section>)}</div>
}
export function Products(){
 return <section className="card research"><h2>Google Pay relevance</h2>
 <p>Of seven GPay mentions, one describes a transfer only. P459 describes searching across groups. Other users value group splitting. Ask whether finding a pending share led to faster closure.</p>
 {Object.entries(groups).map(([key,list])=><Sources key={key} label={key} list={list}/>)}
 <p>Each of the {pool.length} records has one primary context. A switch between apps counts under the experience described. PhonePe has no separate confirmed example here. Verify competitor concerns with GPay users.</p></section>
}
export function Quality(){
 return <section className="card research"><h2>AI quality check</h2>
 <p>{unique} distinct IDs across 74 hand reviews and {pilot.length} AI outputs. A4047 appears twice. Sentiment counts describe analyses. The opportunity comparison uses only the {pool.length} eligible hand reviews.</p>
 <p>Independent labels pending. A complete response can still be wrong. Check classification, role, payment, timeline, theme, quoted text and unsupported claims against the original. Report unknowns separately.</p>
 <p>R143 offers a quick payment example and R51 a delayed one. Neither establishes group closure from entry. Public complaints miss quiet successes. Recruit both kinds of groups to test the hypotheses.</p></section>
}
export function Cards(){
 return <div className="stack research insight-grid">{ideas.map(o=><section className="card" key={o.title}>
 <small>{stages[o.stage-1][0]} · {o.factors[3]===2?'Competitor evidence · limited confidence':'Cross-platform behaviour · moderate confidence'}</small>
 <h2>{o.title} · {o.total}/100</h2>
 <h3>What we observed</h3><p>{o.observed}</p><Sources list={o.evidence}/>
 <h3>What we think it means</h3><p>{o.hypothesis} {o.why}</p>
 <h3>What to validate</h3><p>{o.check}</p><Sources list={o.counter} label="Contrasting examples"/>
 </section>)}</div>
}
export default function Opportunities(){
 return <div className="stack research"><p className="page-lead">Compare four user problems and review the evidence behind each score.</p><section className="card">
 <h2>Investigate {ideas[0].title.toLowerCase()} first</h2>
 <p>Interview people who fronted a meal in the last three months. Deliberate batching may be a preference. The other two concerns need direct GPay evidence. If people spoke freely and the last payment still stalled, revisit this ranking.</p>
 <div style={{overflowX:'auto'}}><table><thead><tr>{['Opportunity','Mentions','Frequency','Severity','7-day link','Confidence','Control','Score'].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{ideas.map(o=><tr key={o.title}><td>{o.title}</td><td>{o.evidence.length}/{pool.length}</td>{o.factors.map((v,i)=><td key={i}>{v}</td>)}<td><strong>{o.total}</strong></td></tr>)}</tbody></table></div>
 <details><summary>Frequency by severity and scoring method</summary>
 {[5,4,3,2,1].map(s=><div key={s}>Severity {s} {ideas.filter(o=>o.factors[1]===s).map(o=><p key={o.title}><meter min="0" max="5" value={o.factors[0]}/> {o.factors[0]}/5 · {o.title}</p>)}</div>)}
 <p>Frequency rises from 1 to 5 at 2%, 5%, 10% and 20% of the curated sample. Each record counts once per issue. Weights in table order are 25%, 20%, 25%, 15% and 15%. Multiply the weighted average by 20.</p>
 <p>The last four ratings are PM judgements on a 1–5 scale, from inconvenience to blocked closure, indirect to verified delay, isolated to independently validated, and outside control to directly addressable. These scores guide research and cannot predict lift.</p></details>
 <p>All four can be investigated through understanding balances and group agreements without automated nudges, rewards, gamification or payment changes. Other themes remain unranked until evidence supports comparison.</p></section><Cards/></div>
}
