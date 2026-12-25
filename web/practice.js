import {dateKey, dayPlan, displayDate, due, latest, match, nextInQueue, outcomes, recommend, stage, weak} from './study.js'
import {$, btn, clip, esc, option, rich, source, state} from './core.js'

export function history(attempts,showTitle=false) {
  if (!attempts.length) return '<p>No attempts yet.</p>'
  return attempts.map(a=>`<article class="attempt">
    <div class="row"><strong>${rich(showTitle?a.title:outcomes[a.outcome])}</strong>
    <small>${displayDate(a.date)}</small></div>
    ${showTitle?`<div class="meta">${esc(a.topic)} · ${outcomes[a.outcome]}</div>`:''}
    ${a.reflection?`<p>${rich(a.reflection)}</p>`:''}</article>`).join('')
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
          ${t.problems.map(a=>`<div>${resolve(ctx,a.problem)?btn(a.title,'practice','link',a.problem):rich(a.title)}
          <small>${outcomes[a.outcome]} · Review ${displayDate(due(a))}</small></div>`).join('')}</article>`).join(''):
          `<p>${attempts.length?'You solved each problem independently on your latest attempt.':'Review problems you found difficult or solved with a hint.'}</p>`}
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
  return ctx.exercises.map(problem=>({
    problem, score:ctx.notes.reduce((best,n)=>Math.max(best,match(n,problem)),0)
  })).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.problem)
}
export function nextProblem(ctx,assigned=queue(ctx)) {
  const p=resolve(ctx,state.problem)
  const list=(p?.id.startsWith('bank-') && !assigned.includes(p)) ? ctx.exercises : assigned
  return nextInQueue(list,state.problem,ctx.attempts)
}
export function selectProblem(id) {
  state.problem=id || null
  if (id) sessionStorage.setItem('choice-'+state.course,JSON.stringify({date:dateKey(),id}))
  else sessionStorage.removeItem('choice-'+state.course)
}
function suggested(ctx,assigned) {
  const stored=JSON.parse(sessionStorage.getItem('choice-'+ctx.c) || 'null')
  const explicit=resolve(ctx, state.problem || (stored?.date===ctx.today?stored.id:null))
  const p=explicit || recommend(assigned,ctx.attempts)
  state.problem=p?.id
  return p
}

function recap(ctx,p) {
  const excerpts=ctx.notes.slice(0,3).map(n=>`<p><strong>${rich(n.title)}</strong> · ${rich(clip(n.text,230))}</p>`).join('')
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
  const assigned=queue(ctx)
  const p=suggested(ctx,assigned)
  const related=p?ctx.notes.map(note=>({note,score:match(note,p)}))
    .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.note):[]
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
       <h3 tabindex="-1">${rich(p.title)}</h3>
       <div class="meta">${esc(p.topic||ctx.course)}${p.id.startsWith('bank-')?' · Practice bank':''}</div>
       ${p.question!==p.title?`<div class="prose">${rich(p.question)}</div>`:''}
       <div class="actions">${btn('Solve & check','solve','primary',p.id)}${source(p)}
       ${nextProblem(ctx,assigned)?btn('Next problem','next','link'):btn('Browse practice bank','bank','link')}</div>
       <small id="saved-work" ${work?.scratch||work?.answer?'':'hidden'}>Saved work available</small>
       ${last?`<small>${outcomes[last.outcome]} · Review ${displayDate(due(last))}</small>`:''}`:
       `<h2>Practice problem</h2><h3>No problem queued</h3><p>Add a question or select an exercise from the practice bank.</p>
        ${btn('Browse practice bank','bank','primary')}`}
      </section>
      ${!excerpts.length&&p?.note?'':`<section class="strip">
       <h3 class="minor">Related notes</h3>
       ${excerpts.length?`<details><summary>Reveal my notes</summary>
        ${excerpts.map(n=>`<p><strong>${rich(n.title)}</strong><br>${rich(clip(n.text,600))}</p>`).join('')}</details>`:
         '<p>Your notes will be available here when you need a hint.</p>'}
      </section>`}
      ${part?`<section class="strip"><h3 class="minor">Dot’s study plan</h3><p>${rich(part)}</p></section>`:''}
    </div>
    <aside>
      <section class="panel clock">
        <h2>Study timer</h2>
        <div class="dial">
          <svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="78"/>
          <circle id="arc" cx="80" cy="80" r="78" pathLength="1800" stroke-dasharray="1800" stroke-dashoffset="1800"/></svg>
          <div id="time" role="timer" aria-label="Time remaining">30:00</div>
          <div id="phase" role="status">Recall · 5 min</div>
        </div>
        <div class="actions">${btn('Start session','time','primary')}${btn('Reset','reset')}</div>
      </section>
      <section class="log">
        <h2>Log the attempt</h2>
        <label for="outcome">Outcome</label>
        <select required id="outcome" ${!p?'disabled':''}>
          ${option('','Choose outcome')+Object.entries(outcomes).map(([k,v])=>option(k,v)).join('')}</select>
        <label>Reflection <span aria-hidden="true">(optional)</span>
          <textarea id="reflection" aria-label="Reflection" placeholder="What tripped you up?" rows="3" ${!p?'disabled':''}>${esc(reflect)}</textarea>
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
let nextTick
export function tick() {
  clearTimeout(nextTick)
  const time=$('#time')
  if (!time) return
  const t=timerState()
  const seconds=remaining(t)
  const phase=stage(seconds)
  const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
  const label={Recall:'Recall · 5 min',Solve:'Solve · 20 min',Reflect:'Reflect · 5 min',Complete:'Session complete'}[phase]
  const write=(node,value)=>{if (node.textContent!==value) node.textContent=value}
  write(time,clock)
  $('#arc').setAttribute('stroke-dashoffset',seconds)
  write($('#phase'),label)
  write($('[data-do=time]'),!seconds?'Start again':t.end?'Pause':seconds===1800?'Start session':'Resume')
  const session=$('dialog[open] .session')
  if (session) {
    session.hidden=!t.end && seconds===1800
    write($('#work-phase'),!seconds?label:t.end?phase:'Paused')
    write($('#work-time'),clock)
  }
  if (t.end && seconds) {
    // Recompute from the deadline after a background tab wakes up.
    nextTick=setTimeout(tick,Math.max(16,t.end-Date.now()-(seconds-1)*1000))
  }
}
