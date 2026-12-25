import {activeWeek, courses, dateKey, live, validate, weekStart, merge} from './study.js'
import {bank} from './catalog.js'

export const $ = selector=>document.querySelector(selector)
export const esc = (s='')=>String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const formula=/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g
export function rich(text='') {
  // Only KaTeX output may supply markup. All ordinary text stays literal.
  return text.split(formula).map((part,i)=>{
    if (i%2===0) return esc(part).replaceAll('\n','<br>')
    const display=part.startsWith('$$')
    const n=display?2:1
    try {
      return window.katex.renderToString(part.slice(n,-n),{displayMode:display,trust:false,throwOnError:true,
        strict:'ignore',maxExpand:300,maxSize:8})
    } catch { return esc(part) }
  }).join('')
}
// Use a keyboard stop only when there is more content to read off-screen.
// Resizing the window or expanding a hint can change which formulas need one.
const readingAreas=new ResizeObserver(entries=>{
  const states=entries.map(({target:el})=>[el,
    el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1])
  for (const [el,scrollable] of states) {
    if (scrollable) {
      el.tabIndex=0
      el.setAttribute('role','group')
      el.setAttribute('aria-label',el.matches('.recap')?'Week’s recap':'Scrollable formula')
    } else {
      for (const attr of ['tabindex','role','aria-label']) el.removeAttribute(attr)
    }
  }
})
export function watchReadingAreas() {
  readingAreas.disconnect()
  for (const el of document.querySelectorAll('.recap,.katex-display,.katex:not(.katex-display>.katex)')) {
    if (!el.closest('button')) readingAreas.observe(el)
  }
}
export const option = (key,label,selected=false)=>`<option value="${esc(key)}"${selected?' selected':''}>${esc(label)}</option>`
export function btn(text,action,css='',value='',disabled=false) {
  return `<button type="button" data-do="${action}" data-value="${esc(value)}" class="${css}" ${disabled?'disabled':''}>${rich(text)}</button>`
}
export const source = p=>p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Open source ↗</a>` : ''
export function clip(s,n=210) {
  if (s.length<=n) return s
  // End a preview between formulas so it never shows half a LaTeX command.
  for (const part of s.matchAll(formula)) {
    if (part.index>=n) break
    const end=part.index+part[0].length
    if (end>n) {
      n=part.index>0 ? part.index : end<=n+160 ? end : 0
      break
    }
  }
  return n===s.length?s:s.slice(0,n).trimEnd()+'…'
}
export function icon(name) {
  const paths={
    note:'M5 3h10l4 4v14H5z M14 3v5h5M9 12h6M9 16h5',
    problems:'M4 6l3 3 5-6M14 7h6M4 16l3 3 5-6M14 17h6',
    calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4M17 3v4M3 10h18M7 14h3M14 14h3M7 17h3',
    past:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
    close:'M6 6l12 12M18 6 6 18'
  }
  return `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
let hide
export function status(message,error=false) {
  const target=$('#status')
  target.textContent=message
  target.hidden=false
  target.classList.toggle('error',error)
  clearTimeout(hide)
  hide=setTimeout(()=>target.hidden=true,error?8500:3400)
}
export function report(err) {
  if (err.name==='AbortError') return
  const label=$('dialog[open] .error')
  if (label) label.textContent=err.message
  else status(err.message,true)
}
export async function request(path,body) {
  let res
  try {
    res=await fetch('/api/'+path,body===undefined ? {} : {method:'POST',body})
  } catch {
    throw Error('Cannot reach Tangent Stack. Restart the Ubuntu server and try again.')
  }
  const obj=await res.json()
  if (!res.ok) throw Error(obj.error || 'Could not complete the request.')
  return obj
}
const initial=Number(localStorage.getItem('tangent-course'))
export const state={
  course:courses[initial]?initial:1, page:'week', items:[], revision:0,
  browse:null, selected:null, query:'', problem:null, folder:null, lastSync:''
}

export async function load() {
  const data=await request('data')
  state.items=validate(data)
  state.revision=data.revision
}
export const profile = (items=state.items)=>({format:'tangent-stack-v1',items})
let pending=Promise.resolve()
export function save(transform) {
  const persist=async()=>{
    const items=transform(state.items)
    const data=profile(items)
    validate(data)
    const result=await request('save',JSON.stringify({...data,revision:state.revision}))
    state.revision=result.revision
    state.items=items
  }
  const operation=pending.then(persist)
  pending=operation.catch(()=>{})
  return operation
}
export function put(...changes) {
  return save(items=>merge(items,changes.map(change=>{
    const old=items.find(x=>x.id===change.id)
    return {...change,updated:Math.max(Date.now(),(old?.updated??0)+1)}
  })))
}
export function context() {
  const c=state.course
  const items=live(state.items,c)
  const active=activeWeek(items,c)
  const drafts=items.filter(x=>x.week==='draft')
  const current=active ? items.filter(x=>x.week===active) : []
  const exercises=bank.filter(x=>x.course===c)
  const notes=current.filter(x=>x.kind==='note')
  const problems=current.filter(x=>x.kind==='problem')
  const attempts=items.filter(x=>x.kind==='attempt').sort((a,b)=>b.updated-a.updated)
  const plan=current.find(x=>x.kind==='plan')?.text || ''
  return {c, course:courses[c], items, active, drafts, current, exercises, notes, problems, attempts, plan,
    sunday:weekStart(), today:dateKey()}
}
export function download(name,body,type='text/markdown') {
  const url=URL.createObjectURL(new Blob([body],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
