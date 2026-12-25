import test from 'node:test'
import assert from 'node:assert/strict'
const s = await import('../web/study.js').catch(e => {
  if (e.code === 'ERR_MODULE_NOT_FOUND') return {}
  throw e
})
const saturday = new Date(2026, 11, 26, 23, 59)
const sunday = new Date(2026, 11, 27, 0, 1)
const week = '2026-12-20'
const p = {id:'p', kind:'problem', course:1, week:'draft', title:'Find the limit', question:'Evaluate', topic:'Limits', updated:1}
const n = {id:'n', kind:'note', course:1, week:'draft', title:'Week 1', text:'Use a limit at a removable discontinuity.', updated:1}
const a = {id:'a', kind:'attempt', course:1, problem:'p', date:'2026-12-20', topic:'Limits', title:p.title, outcome:'stuck', updated:3}
test('Sunday starts locally at midnight', () => {
  assert.equal(s.weekStart?.(saturday), week)
  assert.equal(s.weekStart(sunday), '2026-12-27')
})
test('a staged week is isolated by course, merges and preserves history', () => {
  const other = {...n,id:'n2',course:2}
  let rows = s.activate?.([p, other],1,week)
  assert.equal(rows?.[0].week, week)
  assert.equal(rows[1].week,'draft')
  rows = s.activate([...rows,n],1,week)
  assert.equal(s.material(rows,1,week).length,2)
  rows = s.activate([...rows,{...p,id:'p2'}],1,'2026-12-27')
  assert.equal(s.material(rows,1,week).length,2)
  assert.equal(s.activeWeek(rows,1,'2026-12-27'),'2026-12-27')
  assert.equal(s.activeWeek(rows,2,week),null)
  assert.throws(()=>s.activate([],1,week),/Add/)
})
test('avoid duplicate problems on the same Sunday, preserve different questions', () => {
  const rows = s.activate?.([{...p,week}, {...p,id:'copy'}, {...p,id:'diff',question:'Evaluate 2'}],1,week)
  assert.equal(rows?.filter(x=>!x.deleted).length,2)
})
test('due after 2 / 3 / 7 calendar days, prioritize new work until then', () => {
  assert.equal(s.due?.(a),'2026-12-22')
  assert.equal(s.due({...a,outcome:'hint'}),'2026-12-23')
  assert.equal(s.due({...a,outcome:'solo'}),'2026-12-27')
  const q = {...p,id:'q'}
  assert.equal(s.recommend([p,q],[a],'2026-12-21').id,'q')
  assert.equal(s.recommend([p,q],[a],'2026-12-22').id,'p')
  assert.equal(s.recommend([],[],'2026-12-22'),null)
  assert.equal(s.weak([a]).length,1)
  assert.equal(s.weak([a,{...a,id:'b',updated:4,outcome:'solo'}]).length,0)
})
test('notes-only queue finds related concepts and excerpts', () => {
  assert.ok(s.match?.(n,p)>0)
  assert.equal(s.match(n,{topic:'Partial fractions',title:'Integrate'}),0)
  assert.ok(s.match({...n,text:'Find a limit.'},p)>0)
})
test('recall, solve, reflect, complete', () => {
  assert.deepEqual([1800,1501,1500,301,300,1,0].map(sec=>s.stage?.(sec)),
    ['Recall','Recall','Solve','Solve','Reflect','Reflect','Complete'])
})
test('Coach shows just today’s weekday or numbered section', () => {
  assert.equal(s.dayPlan?.('## Sunday\nRead.\n## Monday\nTry it.', sunday), 'Read.')
  assert.equal(s.dayPlan('# Plan\n## Day 1 – Learn\nRead.\n## Day 2\nTry it.',sunday),'Read.')
})
test('merge by newest version and keep tombstones', () => {
  const dead={id:n.id,kind:'note',course:1,deleted:true,updated:11}
  const rows=s.merge?.([dead,p],[n,a])
  assert.equal(rows?.length,3)
  assert.equal(rows.find(r=>r.id===n.id).deleted,true)
  assert.equal(s.material(rows,1,'draft').length,1)
  assert.throws(()=>s.validate({format:'something-else',items:[]}))
  assert.throws(()=>s.validate({format:'tangent-stack-v1',items:[{...p,url:'javascript:alert(0)'}]}))
  assert.throws(()=>s.validate({format:'tangent-stack-v1',items:[{...n,text:43}]}))
  assert.equal(s.validate({format:'tangent-stack-v1',items:rows}).length,3)
})

test('a key or hint supplied later cannot disappear during activation',()=>{
  const revised={...p,id:'new',answer:'6',hint:'Factor'}
  const rows=s.activate([{...p,week},revised],1,week)
  assert.ok(s.material(rows,1,week).some(x=>x.answer==='6' && x.hint==='Factor'))
})
test('Next problem cycles through the entire queue', async()=>{
  const {nextInQueue}=await import('../web/study.js')
  const queue=[p,{...p,id:'b'},{...p,id:'c'}]
  assert.equal(nextInQueue?.(queue,'b',[])?.id,'c')
  assert.equal(nextInQueue(queue,'c',[]).id,'p')
  assert.equal(nextInQueue([p],'p',[]),null)
})

test('exercise matching reflects edits after reusing a lecture', () => {
  const note = {...n}
  const first = s.match(note,p)
  assert.ok(first>0)
  assert.equal(s.match(note,p),first)
  note.text = 'Product rule for derivatives'
  assert.equal(s.match(note,p),0)
  note.title = 'Limits'
  assert.ok(s.match(note,p)>0)
})
