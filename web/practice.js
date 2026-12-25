import {dateKey, dayPlan, displayDate, due, latest, match, nextInQueue, outcomes, recommend, stage, weak} from './study.js'
import {$, btn, clip, esc, option, rich, source, state} from './core.js'

export function history(attempts,showTitle=false) {
  if (!attempts.length) return '<p>No attempts yet.</p>'
  return attempts.map(a=>`<article class="attempt">
    <div class="row"><strong>${esc(showTitle?a.title:outcomes[a.outcome])}</strong>
    <small>${displayDate(a.date)}</small></div>
    ${showTitle?`<div class="meta">${esc(a.topic)} · ${outcomes[a.outcome]}</div>`:''}
    ${a.reflection?`<p>${esc(a.reflection)}</p>`:''}</article>`).join('')
}

export function progress(ctx) {
  const attempts=ctx.attempts
  const topics=weak(attempts)
  const recent=[...latest(attempts).values()]
  const reviews=recent.filter(a=>due(a)<=ctx.today && resolve(ctx,a.problem))
  return `<section class="panel intro"><div><h2>Practice summary</h2>
    <p>${attempts.length?`${attempts.length} ${attempts.length===1?'attempt':'attempts'} · ${recent.length} distinct ${recent.length===1?'problem':'problems'} · ${recent.filter(a=>a.outcome==='solo').length} solved independently`:
      'Log an attempt in Today to start tracking your practice.'}</p></div></section>
    <div class="pair align">
      <section class="panel"><h2>Topics to revisit</h2>
        ${topics.length?topics.map(t=>`<article class="attempt"><strong>${esc(t.topic)}</strong>
          ${t.problems.map(a=>`<div>${resolve(ctx,a.problem)?btn(a.title,'practice','link',a.problem):esc(a.title)}
          <small>${outcomes[a.outcome]} · Review ${displayDate(due(a))}</small></div>`).join('')}</article>`).join(''):
          `<p>${attempts.length?'You solved each problem independently on your latest attempt.':'Problems you found difficult or needed a hint for will appear here.'}</p>`}
        ${reviews.length?`<div class="ruled"><h3>Due for review</h3>
          ${reviews.map(a=>btn(a.title,'practice','list-link',a.problem)).join('')}</div>`:''}
      </section>
      <section class="panel"><h2>Recent attempts</h2>${history(attempts.slice(0,50),true)}</section>
    </div>`
}

export function resolve(ctx,id) {
  return [...ctx.items,...ctx.exercises].find(x=>x.id===id && x.kind==='problem')
}
export function queue(ctx) {
  if (ctx.problems.length) return ctx.problems
  if (!ctx.notes.length) return []
  const score=p=>Math.max(...ctx.notes.map(n=>match(n,p)))
  return ctx.exercises.filter(p=>score(p)>0).sort((a,b)=>score(b)-score(a))
}
export function nextProblem(ctx) {
  const p=resolve(ctx,state.problem)
  const list=(p?.id.startsWith('bank-') && !queue(ctx).includes(p)) ? ctx.exercises : queue(ctx)
  return nextInQueue(list,state.problem,ctx.attempts)
}
export function selectProblem(id) {
  state.problem=id || null
  if (id) sessionStorage.setItem('choice-'+state.course,JSON.stringify({date:dateKey(),id}))
  else sessionStorage.removeItem('choice-'+state.course)
}
function suggested(ctx) {
  const stored=JSON.parse(sessionStorage.getItem('choice-'+ctx.c) || 'null')
  const explicit=resolve(ctx, state.problem || (stored?.date===ctx.today?stored.id:null))
  const p=explicit || recommend(queue(ctx),ctx.attempts)
  state.problem=p?.id
  return p
}

function recap(ctx,p) {
  const excerpts=ctx.notes.slice(0,3).map(n=>`<p><strong>${esc(n.title)}</strong> · ${rich(clip(n.text,230))}</p>`).join('')
  const fallback=p?.note?rich(p.note):ctx.active?
    'Add a note to this week to see a recap of your class material.':'Start in Sunday reset to bring in your course notes and problems.'
  const recall=p?.recall || (ctx.notes.length?'What result from your notes could help with this problem?':'')
  return `<section class="strip">
      <h2>Week’s recap</h2>
      <div class="recap">${excerpts || `<p>${fallback}</p>`}</div>
      ${recall?`<blockquote>${rich(recall)}</blockquote>`:''}
      ${ctx.active!==ctx.sunday ? btn('Set up my week','setup','link'):''}
    </section>`
}
export function today(ctx) {
  const p=suggested(ctx)
  const related=p?ctx.notes.filter(n=>match(n,p)).sort((a,b)=>match(b,p)-match(a,p)).slice(0,3):[]
  const excerpts=related.length ? related : ctx.notes.slice(0,2)
  const part=dayPlan(ctx.plan)
  const last=ctx.attempts.find(a=>a.problem===p?.id)
  const work=ctx.items.find(x=>x.kind==='work' && x.problem===p?.id)
  const reflect=sessionStorage.getItem('reflection-'+p?.id)||''
  return `<div class="today">
    <div>
      ${recap(ctx,p)}
      <section class="strip problem">
       ${p?`<div class="row"><h2>Practice problem</h2><span class="tag">${esc(p.difficulty||'Practice')}</span></div>
       <h3>${rich(p.title)}</h3>
       <div class="meta">${esc(p.topic||ctx.course)}${p.id.startsWith('bank-')?' · Practice bank':''}</div>
       ${p.question!==p.title?`<div class="prose">${rich(p.question)}</div>`:''}
       <div class="actions">${btn('Solve & check','solve','primary',p.id)}${source(p)}
       ${nextProblem(ctx)?btn('Next problem','next','link'):btn('Browse practice bank','bank','link')}</div>
       ${work?.scratch||work?.answer?'<small>Saved work available</small>':''}
       ${last?`<small>${outcomes[last.outcome]} · Review ${displayDate(due(last))}</small>`:''}`:
       `<h2>Practice problem</h2><h3>No problem queued</h3><p>Add a question or select an exercise from the practice bank.</p>
        ${btn('Browse practice bank','bank','primary')}`}
      </section>
      <section class="strip">
       <h3 class="minor">Related notes</h3>
       ${excerpts.length?`<details><summary>Reveal my notes</summary>
        ${excerpts.map(n=>`<p><strong>${esc(n.title)}</strong><br>${rich(clip(n.text,600))}</p>`).join('')}</details>`:
         `<p>${p?.note?rich(p.note):'Your notes will be available here when you need a hint.'}</p>`}
      </section>
      ${part?`<section class="strip"><h3 class="minor">Dot’s study plan</h3><p>${rich(part)}</p></section>`:''}
    </div>
    <aside>
      <section class="panel clock">
        <h2>Study timer</h2>
        <div class="dial">
          <svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="78"/>
          <circle id="arc" cx="80" cy="80" r="78" pathLength="1800" stroke-dasharray="1800" stroke-dashoffset="1800"/></svg>
          <div id="time">30:00</div><div id="phase">Recall · first 5 minutes</div>
        </div>
        <div class="actions">${btn('Start session','time','primary')}${btn('Reset','reset')}</div>
      </section>
      <section class="log">
        <h2>Log the attempt</h2>
        <label>Choose outcome<select aria-label="Outcome" id="outcome" ${!p?'disabled':''}>
          ${option('','Choose outcome')+Object.entries(outcomes).map(([k,v])=>option(k,v)).join('')}</select></label>
        <label>What tripped you up? (optional)
          <textarea id="reflection" aria-label="Reflection" rows="3" ${!p?'disabled':''}>${esc(reflect)}</textarea>
        </label>
        ${btn('Save attempt','attempt','primary','',true)}
      </section>
    </aside>
  </div>`
}

function timerState() {
  return JSON.parse(sessionStorage.getItem('timer')) || {remaining:1800}
}
function remaining(t) {
  return t.end?Math.max(0,Math.ceil((t.end-Date.now())/1000)):t.remaining
}
export function toggleTimer(reset=false) {
  const t=timerState()
  const seconds=remaining(t)
  const next=reset?{remaining:1800}:t.end && seconds ? {remaining:seconds}:{end:Date.now()+(seconds||1800)*1000}
  sessionStorage.setItem('timer',JSON.stringify(next))
  tick()
}
export function tick() {
  const time=$('#time')
  if (!time) return
  const t=timerState()
  const seconds=remaining(t)
  const phase=stage(seconds)
  const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
  time.textContent=clock
  $('#arc').setAttribute('stroke-dashoffset',seconds)
  $('#phase').textContent={Recall:'Recall · first 5 minutes',Solve:'Solve · 20 minutes',Reflect:'Reflect · last 5 minutes',Complete:'Session complete'}[phase]
  $('[data-do=time]').textContent=!seconds?'Start again':t.end?'Pause':seconds===1800?'Start session':'Resume'
}
