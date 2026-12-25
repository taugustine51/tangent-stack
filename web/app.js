import {$, context, esc, icon, load, put, report, save, state, status, watchReadingAreas} from './core.js'
import {activate, displayDate, tombstone} from './study.js'
import {library, libraryResults, week} from './library.js'
import {nextProblem, progress, resolve, selectProblem, tick, today, toggleTimer} from './practice.js'
import {coach, fileAction, importFiles, sync, addMaterial} from './files.js'
import {edit, paste, plan, solve} from './forms.js'

const pages={
  today:['Today','Today’s practice','',today],
  notes:['Notes','Your notes','Revisit your course notes and key formulas.',ctx=>library(ctx,true)],
  problems:['Problems','Problem library','Keep your assignments and review problems together.',ctx=>library(ctx,false)],
  progress:['Progress','Your progress','Use your attempts to decide what to practice again.',progress],
  coach:['Coach','Study with Dot','Share a study brief and bring your Dot’s plan back here.',coach],
  week:['Sunday reset','Sunday reset','Gather your course material for a fresh practice week.',week],
  sync:['Sync','Sync across PCs','Pick up your study history on another PC.',sync]
}
function results(selecting=false) {
  const [list,detail]=libraryResults(context(),state.page==='notes',selecting)
  if (selecting) {
    // Keep the list, its scroll position and the focused button in place.
    for (const entry of document.querySelectorAll('#results .entry')) {
      entry.setAttribute('aria-pressed',String(entry.dataset.value===state.selected))
    }
  } else $('#results').innerHTML=list
  $('#detail').innerHTML=detail
  watchReadingAreas()
}
function render(trigger) {
  const previous=trigger?.isConnected && trigger.dataset
  const ctx=context()
  const [,title,sub,view]=pages[state.page]
  document.title=title+' · Tangent Stack'
  $('#course').value=ctx.c
  if (!$('nav').childElementCount) {
    $('nav').innerHTML=Object.entries(pages).map(([key,[label]])=>`<a href="#${key}">${label}</a>`).join('')
  }
  $('nav [aria-current]')?.removeAttribute('aria-current')
  $('nav a[href="#'+state.page+'"]').setAttribute('aria-current','page')
  const when=state.page==='week'?ctx.sunday:ctx.active
  const date=state.page==='today'?new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}):
    when?'Week of '+displayDate(when):'No active week'
  $('main').innerHTML=`<div class="pagehead">
    <div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div>
    <div class="date">${icon('calendar')}${date}</div>
    </div>${view(ctx)}`
  if ($('#search')) {
    results()
    $('#search').oninput=e=>{state.query=e.target.value;results()}
    $('#week').onchange=e=>navigate(state.page,e.target.value)
  } else watchReadingAreas()
  tick()
  if ($('#time')) {
    $('#outcome').onchange=e=>{$('[data-do=attempt]').disabled=!e.target.value}
    $('#reflection').oninput=e=>sessionStorage.setItem('reflection-'+state.problem,e.target.value)
  }
  if (previous) {
    const same=[...document.querySelectorAll('main button:enabled')].find(b=>
      b.dataset.do===previous.do && b.dataset.value===previous.value)
    const target={attempt:$('#outcome'),next:$('.problem h3'),disconnect:$('[data-do=folder]'),
      folder:$('[data-do=syncNow]')}[previous.do] || same || $('#results [aria-pressed=true]') || $('#search') || $('main')
    target.focus()
  }
}
function navigate(page,browse=null,push=true) {
  $('#status').hidden=true
  const next=Object.hasOwn(pages,page)?page:'week'
  Object.assign(state,{page:next,browse,query:'',selected:null})
  if (push && location.hash!=='#'+next) history.pushState(null,'','#'+next)
  render()
  $('main').focus({preventScroll:true})
  window.scrollTo(0,0)
}
function selectFiles(kind,week,refresh) {
  const input=$('#file')
  input.value=''
  input.accept={note:'.docx,.md,.txt,.markdown',problem:'.txt,.md,.csv,.tsv,.markdown',plan:'.md,.txt,.markdown',backup:'.json'}[kind]
  input.multiple=['note','problem'].includes(kind)
  input.onchange=async()=>{
    if (!input.files.length) return
    try {
      const message=await importFiles([...input.files],kind,week)
      if (message) {refresh();status(message)}
    } catch(err) {report(err)}
  }
  input.click()
}

async function run(trigger) {
  const {do:action,value}=trigger.dataset
  const refresh=()=>render(trigger)
  const ctx=context()
  const item=ctx.items.find(x=>x.id===value)
  const w=state.page==='week'?'draft':state.browse||ctx.active||'draft'
  switch(action) {
    case 'add': return edit(value,w,refresh)
    case 'edit': return edit(item.kind,item.week,refresh,item)
    case 'delete':
      if (!confirm('Delete “'+item.title+'”? Previous attempts will remain in Progress.')) return
      await put(tombstone(item))
      status('Deleted.')
      break
    case 'paste': return paste(w,refresh)
    case 'import': return selectFiles(value,w,refresh)
    case 'setup': return navigate('week')
    case 'bank': return navigate('problems','bank')
    case 'notesWeek': return navigate('notes',value)
    case 'problemsWeek': return navigate('problems',value)
    case 'select':
      state.selected=value
      results(true)
      if (matchMedia('(max-width:759px)').matches) {
        $('#detail').focus({preventScroll:true})
        $('#detail').scrollIntoView({block:'start'})
      }
      return
    case 'queue':
      await addMaterial([{...resolve(ctx,value),original:value}],'problem','draft')
      status('Problem added to your Sunday draft.')
      break
    case 'activate':
      await save(items=>activate(items,ctx.c,ctx.sunday))
      selectProblem(null)
      navigate('today')
      return status('Study week opened.')
    case 'practice':
      selectProblem(value)
      return navigate('today')
    case 'next':
      selectProblem(nextProblem(ctx)?.id)
      break
    case 'solve':
      solve(resolve(ctx,value),()=>status('Work saved.'))
      return tick()
    case 'time': return toggleTimer()
    case 'reset': return toggleTimer(true)
    case 'attempt': {
      const p=resolve(ctx,state.problem)
      const outcome=$('#outcome').value
      if (!p || !outcome) return
      await put({kind:'attempt',id:crypto.randomUUID(),course:ctx.c,problem:p.id,title:p.title,topic:p.topic||'Other',
        outcome,date:ctx.today,reflection:$('#reflection').value.trim()})
      sessionStorage.removeItem('reflection-'+p.id)
      status('Attempt saved in Progress.')
      break
    }
    case 'plan': return plan(refresh)
    case 'backup': case 'copy': case 'exportPlan': return fileAction(action,ctx)
    default: await fileAction(action,ctx)
  }
  refresh()
}

async function start() {
  await load()
  document.fonts.addEventListener('loadingdone',watchReadingAreas)
  const requested=location.hash.slice(1)
  navigate(requested || (context().active?'today':'week'),null,false)
  history.replaceState(null,'','#'+state.page)
  $('.skip').onclick=e=>{e.preventDefault();$('main').focus();$('main').scrollIntoView()}
  $('nav').onclick=e=>{
    const link=e.target.closest('a')
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    navigate(link.hash.slice(1))
  }
  addEventListener('popstate',()=>navigate(location.hash.slice(1),null,false))
  $('#course').onchange=e=>{
    state.course=Number(e.target.value)
    localStorage.setItem('tangent-course',state.course)
    state.problem=null
    navigate(state.page,state.browse==='bank'?'bank':null)
  }
  $('main').onclick=async e=>{
    const b=e.target.closest('button[data-do]')
    if (!b || b.disabled || b.ariaBusy==='true') return
    b.ariaBusy='true'
    try { await run(b) }
    catch (err) { report(err) }
    finally { b.ariaBusy='false' }
  }
}
start().catch(err=>{
  $('main').innerHTML=`<h1>Couldn’t open your study desk</h1><p>${esc(err.message)}</p><a href="">Try again</a>`
  console.error(err)
})
