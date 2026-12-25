import {activeWeek, displayDate, material, weeks} from './study.js'
import {btn, clip, esc, icon, option, rich, source, state} from './core.js'
import {history} from './practice.js'

// Geometry of y = sin(x), its tangent and integral, or a sampled saddle surface.
function diagram(course) {
  const line = points=>'M'+points.map(([x,y])=>x.toFixed(1)+','+y.toFixed(1)).join('L')
  const sample = (n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
  const curve=x=>61-36*Math.sin((x-115)/45)
  const path=line(sample(100,t=>[30+t*310,curve(30+t*310)]))
  const area=line(sample(60,t=>[115+t*141,curve(115+t*141)]))
  const a=149, m=-36/45*Math.cos((a-115)/45)
  const tangent=x=>curve(a)+m*(x-a)
  const proj=(x,y)=>[181+74*x+57*y,58+22*y-13*x-25*(x*x-y*y)]
  const mesh=sample(14,i=>{
    const v=2*i-1
    return line(sample(26,t=>proj(v,2*t-1)))+line(sample(26,t=>proj(2*t-1,v)))
  }).join(' ')
  const axes=`<path class="axes" d="M10 61H350M115 5V116"/>`
  return `<svg class="plot" aria-hidden="true" viewBox="0 0 360 120" fill="none">
    ${course===3 ? `<path class="mesh" d="${mesh}"/><path class="curve" d="${line(sample(40,t=>proj(2*t-1,0)))}"/>`
    : axes+`<path class="curve" d="${path}"/>`+(course===2 ?
      `<path class="area" d="${area}V61Z"/>` :
      `<path class="tangent" d="M30 ${tangent(30)}L230 ${tangent(230)}"/>
       <path class="axes" stroke-dasharray="3,3" d="M${a} 61V${curve(a)}"/>
       <circle cx="${a}" cy="${curve(a)}" r="4.4"/>`)}
  </svg>`
}

function draftPanel(ctx,kind) {
  const notes=kind==='note'
  const entries=ctx.drafts.filter(x=>x.kind===kind)
  return `<section class="panel draft">
    <h2>${icon(notes?'note':'problems')}${notes?'Course notes':'Practice problems'}</h2>
    ${entries.length ? `<div class="draft-list">${entries.map(item=>btn(item.title,'edit','list-link',item.id)).join('')}</div>`
      : `<p>No ${kind}s queued.</p>`}
    <div class="actions">${btn(notes?'Add a note':'Add a problem','add','',kind)}
      ${btn(notes?'Import notes':'Import problems','import','',kind)}
      ${notes?'':btn('Paste list','paste','link')}</div>
    <small>${notes?'Text, Markdown or Word (.docx)':'Text, Markdown, CSV or TSV'}</small>
  </section>`
}

export function week(ctx) {
  const past=weeks(state.items,ctx.c).filter(w=>w!==ctx.sunday)
  const same=ctx.active===ctx.sunday
  return `<section class="panel intro">
    <div><h2>Prepare a study week</h2><p>${same?
      'Add more material to this week. Your existing notes and problems will stay in place.':
      'Add your class notes, assigned problems, or both to get started.'}</p></div>
      ${diagram(ctx.c)}
    </section>
    <div class="pair">${draftPanel(ctx,'note')}${draftPanel(ctx,'problem')}</div>
    <div class="actions start">${btn(same?'Add to study week':'Start study week','activate','primary','',!ctx.drafts.length)}
    ${btn('Browse practice bank','bank','link')}</div>
    <section class="panel"><h2>${icon('past')}Past weeks</h2>
      ${past.length ? past.map(w=>{
        const data=material(state.items,ctx.c,w)
        return `<div class="row"><span>Week of ${displayDate(w)}</span><div class="actions">
          ${btn(data.filter(x=>x.kind==='note').length+' notes','notesWeek','link',w)}
          ${btn(data.filter(x=>x.kind==='problem').length+' problems','problemsWeek','link',w)}</div></div>`
        }).join('') : '<p>Previous study weeks will appear here.</p>'}
    </section>`
}

export function library(ctx,notes) {
  const kind=notes?'note':'problem'
  const current=activeWeek(state.items,ctx.c)
  const name=notes?'notes':'problems'
  const builtin=!notes && state.browse==='bank'
  const view=state.browse || current || 'draft'
  const dates=weeks(state.items,ctx.c)
  const scope=`<label class="inline">Study week<select id="week" aria-label="Study week">
    ${option('draft','Sunday draft',view==='draft')}
    ${dates.map(w=>option(w,'Week of '+displayDate(w),view===w)).join('')}
    ${notes?'':option('bank','Practice bank',builtin)}</select></label>`
  return `<div class="row toolbar">${scope}
    <div class="actions">
      ${notes?'':btn('Practice bank','bank',builtin?'active':'')}
      ${builtin?'':btn('Import '+name,'import','',kind)+(notes?'':btn('Paste list','paste'))+btn('Add a '+kind,'add','primary',kind)}
    </div></div>
    <div class="library">
      <section class="panel catalogue">
        <h2>${builtin?ctx.course+' practice bank':'Course '+name}</h2>
        <input type="search" id="search" placeholder="Search ${name}" aria-label="Search ${name}" value="${esc(state.query)}">
        <div id="results"></div>
      </section>
      <section class="panel detail" id="detail"></section>
    </div>`
}

export function libraryResults(ctx,notes) {
  const built=!notes && state.browse==='bank'
  const list=built ? ctx.exercises : material(state.items,ctx.c,state.browse||ctx.active||'draft')
    .filter(x=>x.kind===(notes?'note':'problem'))
  const query=state.query.toLowerCase().trim()
  const filtered=list.filter(x=>[x.title,x.topic,x.text,x.question,x.difficulty].join(' ').toLowerCase().includes(query))
  const item=filtered.find(x=>x.id===state.selected) || filtered[0]
  state.selected=item?.id
  const results=filtered.map(x=>`<button type="button" class="entry" aria-pressed="${x===item}" data-do="select" data-value="${esc(x.id)}">
    <strong>${esc(x.title)}</strong>
    <small>${esc(notes?clip(x.text,60):[x.topic,x.difficulty].filter(Boolean).join(' · '))}</small>
    </button>`).join('') || `<p>${query?'No matches. Try a different search.':'Nothing here yet. Add your course material above.'}</p>`
  if (!item) return [results,`<h2>${notes?'Your notes':'Problem details'}</h2>
    <p>${notes?'Choose a note to read or edit it.':'Choose a problem to review its details and practice history.'}</p>
    ${notes?'':btn('Browse practice bank','bank','link')}`]
  const attempts=ctx.attempts.filter(a=>a.problem===item.id)
  const detail=`<h2>${esc(item.title)}</h2>
    ${notes?'':`<p class="meta">${esc([item.topic,item.difficulty].filter(Boolean).join(' · '))}</p>`}
    <div class="prose">${rich(notes?item.text:item.question)}</div>
    <div class="actions">
      ${notes?'':btn('Practice in Today','practice','primary',item.id)+source(item)}
      ${built?btn('Add to Sunday draft','queue','',item.id,ctx.drafts.some(x=>x.original===item.id)):
        btn(notes?'Edit note':'Edit','edit','',item.id)+btn('Delete','delete','link',item.id)}
    </div>
    ${notes?'':`<div class="ruled"><h3>Practice history</h3>${history(attempts)}</div>`}`
  return [results,detail]
}
