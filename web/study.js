export const courses = ['','Calc I','Calc II','Calc III']
export const outcomes = { solo: 'Solved independently', hint: 'Solved with a hint', stuck: 'Still stuck' }
export const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

export function dateKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()].map(v=>String(v).padStart(2,'0')).join('-')
}
export function weekStart(date = new Date()) {
  const d = new Date(date)
  d.setDate(d.getDate() - d.getDay())
  return dateKey(d)
}
export function displayDate(key) {
  if (key === 'draft') return 'Sunday draft'
  return new Date(key+'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'})
}
export function stage(seconds) {
  return seconds>1500 ? 'Recall' : seconds>300 ? 'Solve' : seconds>0 ? 'Reflect' : 'Complete'
}

export const live = (items,course) => items.filter(x=>!x.deleted && x.course===course)
export const material = (items,course,week) => live(items,course)
  .filter(x=>['problem','note'].includes(x.kind) && x.week===week)

export function weeks(items, course) {
  return [...new Set(live(items,course).filter(x=>x.week && x.week!=='draft')
    .map(x=>x.week))].sort().reverse()
}
export function activeWeek(items,course,when = weekStart()) {
  return weeks(items,course).find(w=>w<=when) || null
}

export function tombstone(item) {
  return {id:item.id,kind:item.kind,course:item.course,deleted:true,updated:Math.max(Date.now(),item.updated+1)}
}
export function signature(item) {
  return JSON.stringify([item.kind, item.title.trim().toLowerCase(), item.text || item.question || '', item.url || '',
    item.answer || '', item.hint || '', item.solution || '', item.topic || '', item.difficulty || ''])
}
export function activate(items,course,week = weekStart()) {
  const staged = material(items,course,'draft')
  if (!staged.length) throw new Error('Add a note or problem before starting the week.')
  const seen = new Set(material(items,course,week).map(signature))
  return items.map(item=>{
    if (!staged.includes(item)) return item
    const key = signature(item)
    if (seen.has(key)) return tombstone(item)
    seen.add(key)
    return {...item, week, updated:Math.max(Date.now(),item.updated+1)}
  })
}

function words(text) {
  return new Set(text.toLowerCase().match(/[a-z]{4,}/g)?.map(s=>s.replace(/s$/,''))
    .filter(s=>!['find','that','with','this','what','from','where','when','your','evaluate','using','then','answer','solve','which','given'].includes(s)))
}
// A lecture can be many pages long. Reuse its vocabulary across exercises.
const vocabulary = new WeakMap()
export function match(note,problem) {
  let cached = vocabulary.get(note)
  if (!cached || cached.title!==note.title || cached.text!==note.text) {
    cached = {title:note.title,text:note.text,source:words(note.title+' '+note.text)}
    vocabulary.set(note,cached)
  }
  const {source} = cached
  const count = s=>[...words(s)].filter(word=>source.has(word)).length
  return 3*count(problem.topic || '') + count(problem.title+' '+(problem.question || ''))
}

export function due(attempt) {
  const d = new Date(attempt.date+'T12:00:00')
  d.setDate(d.getDate()+({stuck:2,hint:3,solo:7})[attempt.outcome])
  return dateKey(d)
}
export function latest(attempts) {
  const byProblem = new Map()
  for (const a of attempts) {
    if ((byProblem.get(a.problem)?.updated ?? -1) < a.updated) byProblem.set(a.problem,a)
  }
  return byProblem
}
function ranked(problems,attempts,today = dateKey()) {
  const last = latest(attempts.filter(a=>a.date<=today))
  const score = p=>{
    const a = last.get(p.id)
    if (!a) return 5
    if (due(a)<=today) return a.outcome==='solo' ? 5 : 6
    return {stuck:4,hint:3,solo:1}[a.outcome]
  }
  return [...problems].sort((a,b)=>score(b)-score(a) ||
    (last.get(a.id)?.updated || 0)-(last.get(b.id)?.updated || 0))
}
export function recommend(problems,attempts,today = dateKey()) {
  return ranked(problems,attempts,today)[0] || null
}
export function nextInQueue(problems,id,attempts) {
  const order=ranked(problems,attempts)
  const index=order.findIndex(p=>p.id===id)
  if (index<0) return order[0] || null
  return order.length>1 ? order[(index+1)%order.length] : null
}
export function weak(attempts) {
  const topics = new Map()
  for (const a of latest(attempts).values()) {
    if (a.outcome==='solo') continue
    const topic = a.topic || 'Other'
    if (!topics.has(topic)) topics.set(topic,{topic,count:0,weight:0,problems:[]})
    const entry = topics.get(topic)
    entry.count++
    entry.weight += a.outcome==='stuck' ? 2 : 1
    entry.problems.push(a)
  }
  return [...topics.values()].sort((a,b)=>b.weight-a.weight)
}

export function dayPlan(text,date = new Date()) {
  let inside = false
  const lines = []
  for (const line of text.split(/\r?\n/)) {
    const heading = line.match(/^\s*(?:#{1,6}\s*)?(?:\*\*)?(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Day\s+[1-7])\b/i)
    if (!heading) { if (inside) lines.push(line); continue }
    if (inside) break
    const name = heading[1].toLowerCase()
    inside = name===days[date.getDay()].toLowerCase() || name.replace(/\s/g,'')==='day'+(date.getDay()+1)
    if (inside && /^\s*[:–-]/.test(line.slice(heading[0].length)) && !line.trim().startsWith('#')) {
      lines.push(line.slice(heading[0].length).replace(/^\s*[:–-]\s*/,''))
    }
  }
  return lines.join('\n').trim()
}

export function merge(local, remote) {
  const records = new Map(local.map(x=>[x.id,x]))
  for (const item of remote) {
    const previous = records.get(item.id)
    if (!previous || item.updated > previous.updated ||
      (item.updated === previous.updated && JSON.stringify(item)>JSON.stringify(previous))) records.set(item.id,item)
  }
  return [...records.values()]
}

export function safeLink(input) {
  try { return ['https:','http:'].includes(new URL(input).protocol) } catch { return false }
}
export function validate(profile) {
  const bad = ()=>{throw new Error('Invalid Tangent Stack study file. No changes were made.')}
  if (profile?.format!=='tangent-stack-v1' || !Array.isArray(profile.items)) bad()
  const fields = {
    attempt:['problem','title','date','outcome'], note:['title','text','week'],
    problem:['title','question','week'], plan:['week','text'], work:['problem']
  }
  const ids = new Set()
  for (const x of profile.items) {
    if (!x || !Object.hasOwn(fields,x.kind) || typeof x.id!=='string' || !/^[\w:-]{1,150}$/.test(x.id)
      || ids.has(x.id) || ![1,2,3].includes(x.course) || !Number.isSafeInteger(x.updated) || x.updated<0) bad()
    ids.add(x.id)
    if ('deleted' in x && typeof x.deleted!=='boolean') bad()
    if (x.deleted) continue
    for (const [key,value] of Object.entries(x)) {
      if (!['updated','course','deleted'].includes(key) && typeof value!=='string') bad()
    }
    if (fields[x.kind].some(field=>!x[field]?.trim())) bad()
    if (x.week && x.week!=='draft' && !/^\d{4}-\d{2}-\d{2}$/.test(x.week)) bad()
    if (x.kind==='attempt' && (!Object.hasOwn(outcomes,x.outcome) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date))) bad()
    if (x.url && !safeLink(x.url)) bad()
  }
  return profile.items
}
