import {$, btn, context, esc, icon, option, put, report, request, rich, source, state, status, watchReadingAreas} from './core.js'
import {addMaterial, addPlan} from './files.js'
import {check} from './math.js'
import {safeLink} from './study.js'

function input(key,label,value,required=false,rows=0,example='') {
  const attrs=`name="${key}" aria-label="${label}" placeholder="${esc(example)}" ${required?'required':''}`
  const control=rows?`<textarea rows="${rows}" ${attrs}>${esc(value)}</textarea>`:
    `<input ${attrs} value="${esc(value)}">`
  return `<label>${label}${required?'<span class="required" aria-hidden="true">(required)</span>':''}${control}</label>`
}
function open(title,body,confirm,submit,done) {
  const dialog=$('dialog')
  const form=$('dialog form')
  form.innerHTML=`<div class="row"><h2 id="dialog-title">${rich(title)}</h2>
    <button type="button" class="close" aria-label="Close">${icon('close')}</button></div>
    ${body}<div role="alert" class="error"></div>
    <div class="actions foot"><button class="primary" type="submit">${confirm}</button>
    ${confirm==='Save & close'?'':'<button class="cancel" type="button">Cancel</button>'}</div>`
  const close=()=>dialog.close()
  form.querySelectorAll('.close,.cancel').forEach(b=>b.onclick=close)
  form.onsubmit=async event=>{
    event.preventDefault()
    const data=Object.fromEntries(new FormData(form))
    for (const key in data) data[key]=data[key].trim()
    const empty=[...form.querySelectorAll('[required]')].find(x=>!x.value.trim())
    if (empty) { empty.focus(); report(Error('Fill in the required fields.')); return }
    const button=form.querySelector('[type=submit]')
    button.disabled=true
    try {
      const changed=await submit(data)
      close()
      if (changed!==false) done()
    } catch (err) { report(err) }
    finally { button.disabled=false }
  }
  dialog.onclose=null
  $('#status').hidden=true
  dialog.showModal()
  watchReadingAreas()
  form.querySelector('input,textarea')?.focus()
}

function preview(area) {
  $('#preview').innerHTML=area.value.includes('$')?rich(area.value.slice(0,3000)):''
  watchReadingAreas()
}

export function edit(kind,week,done,old) {
  const notes=kind==='note'
  const x=old || {}
  const common=input('title','Title',x.title,true)
  const details=notes?input('text','Note',x.text,true,10,'Paste your lecture notes here…'):
    input('question','Question',x.question,true,3,'Write a question or a reference to a textbook exercise.')+
    `<div class="pair">${input('topic','Topic',x.topic,false,0,'e.g. Chain rule')}
    <label>Difficulty<select name="difficulty">${['Easy','Medium','Hard'].map(d=>option(d,d,d===(x.difficulty||'Medium'))).join('')}</select></label></div>`+
    input('answer','Answer key',x.answer,false,0,'Optional, e.g. 2*x or pi/3')+
    `<details><summary>Hint, solution and source</summary>
      ${input('hint','Hint',x.hint,false,2)}
      ${input('solution','Worked solution',x.solution,false,3)}
      ${input('url','Source link',x.url,false,0,'https://…')}</details>`
  open((old?'Edit ':'Add a ')+kind,common+details+
    `<small>Use $…$ around LaTeX in your ${notes?'note':'question'}. ${notes?'':'Leave the key blank to self-assess.'}</small><div id="preview"></div>`,
    'Save '+kind,async data=>{
      if (data.url && !safeLink(data.url)) throw Error('Enter a full http or https source link.')
      if (old) await put({...old,...data})
      else await addMaterial([data],kind,week)
      status(notes?'Note saved.':'Problem saved.')
    },done)
  const area=$('dialog textarea')
  area.oninput=()=>preview(area)
  area.oninput()
}

export function paste(week,done) {
  open('Paste a problem list',`<p>Enter one question or link per line, or use a CSV or TSV header.</p>
    <code>title,question,topic,difficulty,answer,hint,solution,url</code>
    ${input('text','Problems','',true,8)}`,'Add problems',async data=>{
      const result=await request('problems',data.text)
      await addMaterial(result.rows,'problem',week)
      status('Problems added.')
    },done)
}
export function plan(done) {
  open('Paste a study plan',input('text','Study plan',context().plan,true,13,'## Sunday\n…\n## Monday\n…'),
    'Save plan',async data=>{await addPlan(data.text);status('Study plan saved.')},done)
}

export function solve(p,done) {
  const ctx=context()
  const id='work-'+p.id
  const saved=ctx.items.find(x=>x.id===id)
  const localKey='tangent-draft-'+id
  const draft=JSON.parse(sessionStorage.getItem(localKey) || 'null') || saved || {}
  let edited=sessionStorage.getItem(localKey)!==null
  const snapshot=()=>({scratch:$('dialog [name=scratch]').value,answer:$('dialog [name=answer]').value})
  async function persist() {
    if (!edited) return false
    const data=snapshot()
    await put({kind:'work',id,problem:p.id,course:ctx.c,...data})
    sessionStorage.removeItem(localKey)
    const indicator=$('#saved-work')
    if (indicator && state.problem===p.id) indicator.hidden=!(data.scratch||data.answer)
    edited=false
  }
  open(p.title,`<div class="session" hidden><span id="work-phase" role="status"></span>
      <span id="work-time" role="timer" aria-label="Session time remaining"></span></div>
    <div class="prose">${rich(p.question)}</div>${source(p)}
    ${input('scratch','Scratchpad',draft.scratch,false,5,'Work through the steps. Use $…$ for LaTeX.')}
    <div id="preview"></div>
    ${input('answer','Your answer',draft.answer,false,0,ctx.c===3?'e.g. (1,2,3) or pi/3':'e.g. 1/2, 2*x^2 or sqrt(5)')}
    ${p.answer?`<div class="actions">${btn('Check answer','check')}</div>
      <div id="result" role="status"></div>
      <small>Use radians and natural logs. Expressions are compared at sample points.</small>`:
      '<small>No answer key for this question. Check your notes, then log your attempt.</small>'}
    <div class="actions">
      ${p.hint?btn('Show hint','hint','link'):''}
      ${p.solution||p.answer?btn('Show solution','solution','link'):''}
    </div>
    <div id="hint" hidden>${rich(p.hint)}</div>
    <div id="solution" hidden>${rich(p.solution)}${p.answer?`<p>Answer key · <code>${esc(p.answer)}</code></p>`:''}</div>`,
    'Save & close',persist,done)
  const area=$('dialog [name=scratch]')
  const answer=$('dialog [name=answer]')
  preview(area)
  area.oninput=answer.oninput=event=>{
    edited=true
    sessionStorage.setItem(localKey,JSON.stringify(snapshot()))
    if ($('#result')) $('#result').textContent=''
    if (event.target===area) preview(area)
  }
  $('dialog').onclose=()=>{
    if (edited) persist().then(done).catch(report)
  }
  if (p.answer) {
    const checkAnswer=()=>{
      const result=check(answer.value,p.answer)
      $('#result').className=result.status
      $('#result').textContent=result.message
    }
    $('[data-do=check]').onclick=checkAnswer
    answer.onkeydown=event=>{ if (event.key==='Enter') {event.preventDefault();checkAnswer()} }
  }
  for (const section of ['hint','solution']) {
    const toggle=$('[data-do='+section+']')
    if (!toggle) continue
    toggle.setAttribute('aria-controls',section)
    toggle.setAttribute('aria-expanded','false')
    toggle.onclick=()=>{
      const box=$('#'+section)
      box.hidden=!box.hidden
      toggle.setAttribute('aria-expanded',String(!box.hidden))
      toggle.textContent=(box.hidden?'Show ':'Hide ')+section
      if (!box.hidden) box.scrollIntoView({block:'nearest'})
    }
  }
}
