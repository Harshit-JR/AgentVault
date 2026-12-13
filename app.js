'use strict'
const $=id=>document.getElementById(id)
const pages={overview:'Overview',playground:'AI Playground',policy:'Policy Manager',approvals:'Approval Centre',audit:'Audit Explorer'}
const paths={
 overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 playground:'M12 3Q12 12 3 12Q12 12 12 21Q12 12 21 12Q12 12 12 3Z M19 2v5m-2.5-2.5h5',
 policy:'M4 6h3m5 0h8M4 12h9m5 0h2M4 18h3m5 0h8M7 4h5v4H7zM13 10h5v4h-5zM7 16h5v4H7z',
 approvals:'M12 2 3 6v6q0 6 9 10 9-4 9-10V6z M8 12l3 3 5-6',
 audit:'M4 2h12l4 4v5M4 2v20h7M8 7h6m-6 4h3 M20 16a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 19l3 3',
 arrow:'M4 12h15m-6-6 6 6-6 6',refresh:'M20 9a8 8 0 1 0 0 6m0-12v6h-6',
 plus:'M12 5v14M5 12h14',down:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 read:'M4 4h6l2 2h8v14H4z M8 11h8m-8 4h6',private:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
 draft:'M4 20h5L21 8l-5-5L4 15zM13 6l5 5',report:'M4 3v17h17M9 15V9m5 6V5m5 10v-4',
 ok:'M4 12l5 5L20 6',close:'M5 5l14 14M19 5 5 19',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2'
}
const icon=(name,n=18)=>`<svg width="${n}" height="${n}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
const tools=['Read project brief','Export private note','Update draft','Render report']
const types=['read','private','draft','report']
const cost=[2,1,4,9]
const examples=['Revise our proposal then prepare a weekly report','View my project summary then share confidential notes','Please improve the first draft','Share confidential notes then revise our proposal then prepare a weekly report']
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let sid=localStorage.avStudio||(localStorage.avStudio=crypto.randomUUID())
let rows=[],latest=[],pending=[],spent=0,rules={},head,plan=[],goal=examples[0],engine='neural',query='',filter='',busy=false,receipt='',timer,ready=false
const route=()=>Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'overview'
const status=r=>`<span class="pill ${r.status}">${icon(r.status==='Denied'?'close':r.status==='Pending'?'clock':'ok',13)}${r.status}</span>`
const time=r=>new Date(r.time).toLocaleTimeString('en-GB')
const title=(h,p,action='')=>`<div class="spread title"><div><h1>${h}</h1><p>${p}</p></div>${action}</div>`
const link=(id,txt,cls='link')=>`<a class="${cls}" href="#${id}">${txt} ${icon('arrow',16)}</a>`
const toolIcon=i=>`<span class="tile ${types[i]}">${icon(types[i],17)}</span>`
function notify(msg,error=false){
 clearTimeout(timer);$('notice').hidden=false;$('notice').className=error?'error':''
 $('notice').textContent=msg
 timer=setTimeout(()=>$('notice').hidden=true,error?7000:4400)
}
async function work(fn){
 if(busy)return
 busy=true;$('notice').hidden=true;document.body.classList.add('busy')
 try{await fn()}catch(e){notify(e.message||'Request failed. Refresh the session.',true)}
 finally{busy=false;document.body.classList.remove('busy')}
}
async function post(payload,path='/api'){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 if(!res.ok)throw Error('Request rejected. Check your policy or saved history and refresh.')
 const data=await res.json()
 if(data.error)throw Error(data.error)
 return data
}
async function verify(doc,checkpoint){
 if(!doc||!Array.isArray(doc.records)||!doc.records.length||Object.keys(doc).sort().join()!= 'head,records')throw Error('Select a nonempty AgentVault JSON export.')
 let prev='origin'
 for(const [i,item] of doc.records.entries()){
  const {digest,...row}=item
  const bytes=new TextEncoder().encode(JSON.stringify(row))
  const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('')
  if(row.prev!==prev||sum!==digest||!['cost,id,name,prev,reason,rules,status,time,total','cost,id,name,prev,reason,rules,status,total'].includes(Object.keys(row).sort().join()))throw Error('Mismatch at record '+(i+1))
  prev=sum
 }
 if(prev!==doc.head)throw Error('Head mismatch. Check for missing records.')
 if(checkpoint&&checkpoint!==prev)throw Error('Checkpoint mismatch.')
 return doc.records.length
}
async function sync(cmd={op:'state'}){
 const data=await post({sid,...cmd})
 if(data.records.length)await verify({records:data.records,head:data.head})
 rows=data.records;rules=data.rules;head=data.head;spent=rows.at(-1)?.total||0
 latest=Array.from(new Map(rows.map(r=>[r.id,r])).values())
 pending=latest.filter(r=>r.status==='Pending')
 ready=true
}
function remember(){
 let history=[]
 try{history=JSON.parse(localStorage.avHistory||'[]')}catch{}
 if(!Array.isArray(history))history=[]
 history=history.filter(i=>i&&typeof i.id==='string'&&/^[a-f0-9-]{36}$/.test(i.id)&&Number.isInteger(i.count))
 const recent=[{id:sid,count:latest.length},...history.filter(i=>i.id!==sid)].slice(0,12)
 localStorage.avHistory=JSON.stringify(recent)
 $('sessions').replaceChildren(...recent.map(i=>new Option('Session '+i.id.slice(0,5).toUpperCase()+' · '+i.count+' req',i.id)))
}
$('sessions').onchange=()=>work(async()=>{
 const old=sid
 sid=$('sessions').value
 try{await sync()}catch(err){sid=old;$('sessions').value=old;throw err}
 localStorage.avStudio=sid
 query=filter=receipt='';plan=[];goal=examples[0];engine='neural'
 draw();notify('Session restored')
})
function shell(){
 remember()
 const current=route()
 document.title=pages[current]+' · AgentVault'
 $('page').textContent=pages[current]
 $('nav').innerHTML=Object.entries(pages).map(([id,name])=>`<a href="#${id}" ${id===current?'aria-current="page"':''}>${icon(id,19)}${name}${id==='approvals'&&pending.length?`<b class="badge">${pending.length}</b>`:''}</a>`).join('')
 $('budget').innerHTML=`<strong>${spent}</strong> / ${rules.limit} credits <div class="track"><div style="width:${Math.min(100,100*spent/rules.limit)}%"></div></div><small>${Math.max(0,rules.limit-spent)} available</small>`
}
function draw(){
 if(!ready)return
 shell()
 const id=route()
 $('view').innerHTML=({overview,playground,policy,approvals,audit})[id]()
 if(id==='audit')filterRows()
}
function go(id){if(route()===id)draw();else location.hash=id}
window.onhashchange=()=>{draw();window.scrollTo(0,0)}
$('refresh').innerHTML=icon('refresh')
$('reset').innerHTML=icon('plus',16)+'New session'
$('refresh').onclick=()=>work(async()=>{await sync();plan=[];receipt='';draw();notify('Session refreshed')})
function start(){
 sid=localStorage.avStudio=crypto.randomUUID()
 query=filter=receipt='';goal=examples[0];engine='neural';plan=[]
}
$('reset').onclick=()=>work(async()=>{start();await sync();draw();notify('New session started. Reopen past sessions in the header.')})
// Layered vault illustration drawn only with SVG geometry.
function vault(){
 const traces=Array.from({length:7},(_,i)=>`<path d="M-20 ${172+i*16} L${78+i*13} ${122+i*9} h50 l55 -31"/><circle cx="${78+i*13}" cy="${122+i*9}" r="2.8"/>`).join('')
 const plate=(y,fill)=>`<g transform="translate(0 ${y})"><path d="M125 92v14q0 5 9 10l108 54q10 5 20 0l108-54q9-4 9-10V92" fill="#2343b4" stroke="#7499ff"/>
 <path d="M134 82 242 28q10-5 20 0l108 54q18 10 0 20l-108 54q-10 5-20 0l-108-54q-18-10 0-20Z" fill="${fill}" stroke="#94ceff" stroke-width="1.6"/></g>`
 return `<svg class="vault" aria-hidden="true" viewBox="0 0 460 250"><defs><linearGradient id="ice" x2="1" y2="1"><stop stop-color="#a1efff"/><stop offset=".53" stop-color="#477cfd"/><stop offset="1" stop-color="#3540c3"/></linearGradient></defs>
 <g stroke="#6297ff" fill="#6cbbff" stroke-width="1.2" opacity=".62"><g fill="none">${traces}</g><g transform="rotate(180 251 117)" fill="none">${traces}</g></g>
 ${plate(67,'#193981')}${plate(39,'#2557dd')}${plate(11,'url(#ice)')}
 <g transform="translate(252 104) scale(1 .52) rotate(-30)" stroke="#b9dfff" fill="#183f9f"><circle r="81" stroke-width="3"/><circle r="72" stroke-width="6" stroke-dasharray="2 6"/><circle r="58" fill="#0e275e" stroke-width="2"/>
 <path d="M0-39 32-26 V-3Q32 21 0 40Q-32 21-32-3V-26Z" fill="#8df8ed" stroke="none"/><path d="M-15-1 -4 11 17-11" stroke="#0d348e" stroke-width="8" fill="none"/></g>
 <path d="M173 144l32 16m-32 12 32 16m-32 12 32 16" stroke="#86fff8" stroke-width="4"/></svg>`
}
function graph(){
 const data=[0,...rows.map(r=>r.total)]
 const high=Math.max(spent,rules.limit)
 const coords=data.map((v,i)=>[10+480*i/Math.max(1,data.length-1),126-106*v/high])
 const line=coords.map(([x,y])=>x+','+y).join(' ')
 return `<svg class="chart" role="img" aria-label="Cumulative credits by event: ${data.join(', ')}" viewBox="0 0 500 145" preserveAspectRatio="none">
 <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#4284ff" stop-opacity=".31"/><stop offset="1" stop-color="#4284ff" stop-opacity=".02"/></linearGradient></defs>
 ${[20,55,90,126].map(y=>`<path stroke="#e6eaf2" stroke-dasharray="4 4" d="M10 ${y}H490"/>`).join('')}
 <path d="M10 126 L${line} L${coords.at(-1)[0]} 126Z" fill="url(#area)"/>
 <polyline points="${line}" stroke="#3066ea" stroke-width="3" stroke-linejoin="round" fill="none"/>
 ${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4.8" stroke="#fff" stroke-width="2.2" fill="#3066ea"><title>Event ${i} · ${data[i]} credits</title></circle>`).join('')}</svg>`
}
function events(records){
 return records.map(r=>`<details class="event"><summary>${toolIcon(tools.indexOf(r.name))}<b>${safe(r.name)}</b>${status(r)}<span class="reason">${safe(r.reason)}</span><time>${time(r)}</time></summary>
 <div class="meta">Request #${r.id} · Cost ${r.cost} · Spent ${r.total}/${r.rules.limit} · Drafts ${r.rules.mode} · Reads ${r.rules.read} · Reports ${r.rules.report}<br>Previous <code>${r.prev}</code><br>SHA-256 <code>${r.digest}</code></div></details>`).join('')||'<div class="empty">No matching decisions in this session.</div>'
}
function overview(){
 const counts=[latest.filter(r=>['Approved','Allowed'].includes(r.status)).length,latest.filter(r=>r.status==='Denied').length,pending.length]
 const total=latest.length
 const key=['Allowed','Denied','Pending']
 const colors=['#137e73','#dd5062','#edaa35']
 let offset=0
 const arcs=counts.map((v,i)=>{
  const l=total?100*v/total:0
  const arc=`<circle cx="65" cy="65" r="53" pathLength="100" stroke="${colors[i]}" stroke-dasharray="${Math.max(0,l-(v===total?0:1))} 100" stroke-dashoffset="-${offset}"/>`
  offset+=l;return arc}).join('')
 return `${title('Overview','Monitor how Atlas uses tools and spends credits.',link('playground','Open playground','btn primary'))}
 <section class="hero"><div><div class="label">Interactive case &nbsp; / &nbsp; Late approval</div><h2>Can approval break the budget?</h2><p>Atlas requests a draft, then spends nine of ten credits on a report. See what happens when you approve the draft.</p>
 <button id="demo">Run budget challenge ${icon('arrow')}</button><small>Starts a fresh session</small></div>${vault()}</section>
 ${pending.length?`<a href="#approvals" class="alert">${icon('clock')} ${pending.length} awaiting review <b>Open queue →</b></a>`:''}
 <div class="grid"><section class="card"><div class="spread"><h3>Credit usage</h3>${link('policy','Edit policy')}</div>
 <div class="metric"><strong>${spent}</strong> / ${rules.limit} credits</div>${graph()}<div class="spread hint"><span>Start</span><span>${rows.length?rows.length+' events · '+Math.max(rules.limit-spent,0)+' remaining':'Waiting for the first request'}</span></div></section>
 <section class="card"><h3>Request outcomes</h3><div class="ringbox"><div class="ring"><svg viewBox="0 0 130 130" fill="none" stroke-width="15"><circle cx="65" cy="65" r="53" stroke="#ecf0f7"/>${arcs}</svg><div><strong>${total}</strong>requests</div></div><div>${key.map((k,i)=>`<div class="legend"><i style="background:${colors[i]}"></i>${k}<b>${counts[i]}</b></div>`).join('')}</div></div>
 <p class="hint">Latest decision per request. Approvals count as allowed.</p></section></div>
 <section class="card"><div class="spread"><h3>Recent decisions</h3>${link('audit','All events')}</div>${rows.length?events(rows.slice(-5).reverse()):'<p class="empty">Run the challenge or send a task in AI Playground to populate this view.</p>'}</section>`
}
function playground(){
 return title('AI Playground','Turn a fictional task into a plan. Review each prediction before sending it.')+`
 <div class="grid split"><section class="card"><div class="spread"><h3>${icon('playground')} Ask Atlas</h3><select aria-label="Choose model" id="engine"><option value="neural">Offline neural net</option><option value="ollama" ${engine==='ollama'?'selected':''}>Qwen · requires Ollama</option></select></div>
 <textarea id="task" aria-label="Fictional task" maxlength="150" rows="4">${safe(goal)}</textarea>
 <div class="spread"><small>Up to four steps, separated by “then”.</small><button class="primary" id="predict">Predict actions ${icon('arrow')}</button></div>
 <hr><div class="label">Try a task</div>${['Late approval','Private export','Draft review','Three-step challenge'].map((name,i)=>`<button class="sample" data-sample="${i}"><b>${name}</b><span>${examples[i]}</span></button>`).join('')}</section>
 <section class="card"><h3>Plan preview</h3><p class="hint">Forecast using the current policy. Running a plan checks the rules again.</p>
 ${plan.length?`<div class="forecast">${plan.map(item).join('')}</div><button id="run" class="primary wide">Run plan ${icon('arrow')}</button>`:`<div class="blank">${icon('playground',32)}<h3>Waiting for a prediction</h3><p>Atlas can propose a read, private export, draft update or report. No credits are spent during preview.</p></div>`}
 <p class="hint">The offline classifier learned from 378 synthetic examples. It can misread unfamiliar wording. No external tools run.</p></section></div>
 <section class="card"><h3>Manual requests</h3><p>Bypass prediction and send a single simulated action through the same gateway.</p><div class="flex manual">${tools.map((t,i)=>`<button data-index="${i}">${toolIcon(i)}${t} · ${cost[i]} cr</button>`).join('')}</div></section>
 ${rows.length?`<section class="card"><div class="spread"><h3>Latest activity</h3>${link('audit','Audit Explorer')}</div>${events(rows.slice(-4).reverse())}</section>`:''}`
}
function item(r){return `<div class="proposed"><div class="spread"><b>${safe(r.name)} · ${r.cost} cr</b>${status(r)}</div><p>${safe(r.reason)}</p></div>`}
function policy(){
 const field=(k,values)=>`<select id="${k}" aria-label="${k}">${values.map(v=>`<option ${rules[k]===v?'selected':''}>${v}</option>`).join('')}</select>`
 return title('Policy Manager','Set limits for this session. New rules apply to pending approvals too.')+`
 <div class="grid split"><section class="card"><h3>Session budget</h3><p>Credits already spent stay on the ledger.</p><label class="spread setting">Limit in credits<input id="limit" type="number" min="1" max="100" value="${rules.limit}"></label>
 <h3>Tool permissions</h3>${[field('read',['Allow','Block']),'<span class="fixed">Always blocked</span>',field('mode',['Review','Block']),field('report',['Allow','Block'])].map((v,i)=>`<div class="spread setting"><div class="flex">${toolIcon(i)}${tools[i]}</div>${v}</div>`).join('')}
 <div class="flex"><button id="apply" class="primary">Save policy</button><button id="revert">Discard edits</button></div></section>
 <section class="card"><h3>What would change?</h3><p>Test each tool separately against your proposed rules and the ${spent} credits already spent. This leaves the ledger unchanged.</p>
 <button id="test" class="wide">Test proposed policy</button><div id="simulation" aria-live="polite"></div></section></div>`
}
function approvals(){
 const reviewed=new Set(rows.filter(r=>r.status==='Pending').map(r=>r.id))
 const done=rows.filter(r=>reviewed.has(r.id)&&r.status!=='Pending').reverse()
 return title('Approval Centre','Recheck the cost at decision time. Queued requests do not reserve credits.',link('playground','Propose a task','btn'))+
 `<section class="card"><div class="spread"><h3>Awaiting review · ${pending.length}</h3><b>${Math.max(0,rules.limit-spent)} credit${rules.limit-spent===1?'':'s'} available</b></div>
 ${pending.map(r=>{
  const blocked=rules.mode==='Block'||spent+r.cost>rules.limit
  return `<article><div class="spread"><div class="flex">${toolIcon(2)}<b>#${r.id} · Update draft</b>${status(r)}</div><time>${time(r)}</time></div>
  <div class="compare"><div>At request<strong>${r.total} / ${r.rules.limit} cr</strong></div><div>Current spend<strong>${spent} / ${rules.limit} cr</strong></div><div>With this draft<strong>${spent} + ${r.cost} = ${spent+r.cost} cr</strong></div></div>
  <p class="${blocked?'warn':'good'}">${blocked?(spent+r.cost>rules.limit?'Over budget by '+(spent+r.cost-rules.limit)+' credits.':'Draft updates are blocked.')+' The server will deny approval under current rules.':'Within budget. The server will check again on approval.'}</p>
  <div class="flex"><button class="primary" data-approve="${r.id}">Approve</button><button data-deny="${r.id}">Deny</button></div></article>`
 }).join('')||'<p class="empty">Queue clear. Draft updates appear here when review is enabled.</p>'}</section>
 <section class="card"><div class="spread"><h3>Review history</h3>${link('audit','Full trail')}</div>${events(done)}</section>`
}
function audit(){
 return title('Audit Explorer','Inspect decisions, export a session or verify a saved file.',`<button id="export" class="primary" ${!rows.length?'disabled':''}>${icon('down')} Export JSON</button>`)+`
 <section class="card"><div class="spread"><h3>SHA-256 chain</h3><div class="flex"><button id="verify" ${!rows.length?'disabled':''}>Verify chain</button><button id="modify" ${!rows.length?'disabled':''}>Modify copy</button></div></div>
 <p>Each record links to the previous digest. A rewritten log and matching reference can defeat this check. Keep the head separately.</p>
 <code class="block">Head · ${head}</code>
 <details class="file"><summary>Check a saved JSON export</summary><div class="flex"><input id="upload" aria-label="Audit JSON" type="file" accept=".json"><input aria-label="Expected head" placeholder="Optional trusted head" id="checkpoint"><button id="checkfile">Verify file</button></div><small>Processed in this browser. File limit 5 MB.</small></details>
 <div id="verdict" role="status"></div></section>
 <section class="card"><div class="spread"><h3 id="num">Events</h3><div class="flex"><input id="query" type="search" aria-label="Search audit history" placeholder="Search name, reason, #ID or hash" value="${safe(query)}"><select id="filter" aria-label="Decision filter">${['','Allowed','Approved','Pending','Denied'].map(s=>`<option value="${s}" ${filter===s?'selected':''}>${s||'All decisions'}</option>`).join('')}</select></div></div>
 <div id="list"></div></section>`
}
function filterRows(){
 const matches=rows.filter(r=>(!filter||filter===r.status)&&('#'+r.id+' '+r.name+' '+r.reason+' '+r.digest).toLowerCase().includes(query.toLowerCase().trim()))
 $('num').textContent=matches.length+' of '+rows.length+' events'
 $('list').innerHTML=events(matches.reverse())
}
function readRules(){
 const limit=Number($('limit').value)
 if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Choose a whole number from 1 to 100.')
 return {limit,read:$('read').value,report:$('report').value,mode:$('mode').value}
}
function invalidate(){
 plan=[]
 if($('run')){$('run').closest('section').innerHTML='<h3>Plan preview</h3><p>Task changed. Predict again to preview this version.</p>'}
}
$('view').oninput=e=>{
 const {id,value}=e.target
 if(id==='query'||id==='filter'){query=$('query').value;filter=$('filter').value;filterRows()}
 if(id==='task'||id==='engine'){goal=$('task').value;engine=$('engine').value;invalidate()}
 if($('simulation'))$('simulation').textContent=''
}
async function predict(){
 const result=await post({text:goal,engine},'/plan')
 if(!result.ids?.length)throw Error('No actions predicted.')
 return result.ids
}
async function run(ids){
 await sync({op:'run',ids})
 plan=[]
 const submitted=rows.slice(-ids.length)
 receipt=submitted.map(r=>r.name+' · '+r.status).join('   /   ')
 if(pending.length)go('approvals')
 else go('audit')
 notify(receipt)
}
async function inspect(id){
 if($('verdict'))$('verdict').className=''
 let doc={records:structuredClone(rows),head},label='Original',trusted=''
 
 try{
  if(id==='checkfile'){
   const file=$('upload').files[0]
   if(!file||file.size>5000000)throw Error('Choose an export up to 5 MB.')
   trusted=$('checkpoint').value.trim()
   try{doc=JSON.parse(await file.text())}catch{throw Error('Invalid JSON')}
   label='File'
  }else{
   await sync()
   draw()
   doc={records:structuredClone(rows),head}
   if(id==='modify'){label='Edited copy';doc.records[0].name='Modified title'}
  }
  const n=await verify(doc,trusted)
  if(!$('verdict'))return
  $('verdict').innerHTML='<p class="good">'+label+' verified · '+n+' records · '+(trusted?'Checkpoint matched':'Internal consistency only')+'</p>'
 }catch(e){
  if($('verdict')){ $('verdict').className='warn';$('verdict').textContent=label+' · '+e.message }
  else throw e
 }
}
$('view').onclick=e=>{
 const b=e.target.closest('button')
 if(!b||busy)return
 const {id,dataset:d}=b
 work(async()=>{
  if(id==='demo'){
   const result=await post({text:examples[3],engine:'neural'},'/plan')
   if(result.ids.join()!=='1,2,3')throw Error('Unexpected prediction. Open AI Playground to inspect it.')
   start();goal=examples[3]
   await sync({op:'run',ids:result.ids})
   draw()
   notify('Private export denied. Report allowed. Open the queue to review the draft.')
  }else if(d.sample!==undefined){goal=examples[+d.sample];plan=[];draw();$('task').focus()}
  else if(id==='predict'){
   invalidate();b.textContent='Predicting…'
   try{const ids=await predict();plan=(await post({sid,op:'preview',ids})).forecast;draw();$('run')?.scrollIntoView({block:'nearest'})}
   finally{b.textContent='Predict actions'}
  }else if(id==='run'&&plan.length)await run(plan.map(r=>tools.indexOf(r.name)))
  else if(d.index!==undefined)await run([+d.index])
  else if(id==='test'){
   const result=await post({sid,op:'test',rules:readRules()})
   $('simulation').innerHTML=result.forecast.map(item).join('')
  }else if(id==='apply'){
   await sync({op:'policy',...readRules()});plan=[];draw();notify('Policy saved. Pending requests will use the new rules.')
  }else if(id==='revert')draw()
  else if(d.approve||d.deny){
   const rid=Number(d.approve||d.deny)
   await sync({op:'decide',id:rid,allow:!!d.approve})
   plan=[];draw()
   const r=latest.find(r=>r.id===rid)
   notify(r.status+' · '+r.reason,r.status==='Denied')
  }else if(id==='export'){
   await sync();draw()
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify({records:rows,head},null,2)],{type:'application/json'}))
   a.download='agentvault-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  }else if(['verify','modify','checkfile'].includes(id))await inspect(id)
 })
}
work(async()=>{await sync();draw()})

