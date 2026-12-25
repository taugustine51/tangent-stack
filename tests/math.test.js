import test from 'node:test'
import assert from 'node:assert/strict'
import katex from 'katex'

const load = path => import(path).catch(e => {
  if (e.code==='ERR_MODULE_NOT_FOUND') return {}
  throw e
})
const {check, calculate} = await load('../web/math.js')
const {bank=[]} = await load('../web/catalog.js')
test('fractions, scientific numbers, implicit multiplication and precedence',()=>{
  assert.equal(calculate?.('-2^2 + 2^-2'),-3.75)
  assert.equal(calculate('2^3^2'),512)
  assert.equal(calculate('3(x+1)+2x',{x:2}),13)
  assert.equal(calculate('2e-3'),0.002)
  assert.equal(check('2π/4','pi/2').status,'correct')
  assert.equal(check('3/8','0.38').status,'different')
  assert.equal(check('−√(9)','-3').status,'correct')
  assert.equal(check('log(e)','1').status,'correct')
})
test('vectors, text verdicts and expressions',()=>{
  assert.equal(check?.('<2, 5/2, -1>','(2,2.5,-1)').status,'correct')
  assert.equal(check('2, 5','(5,2)').status,'different')
  assert.equal(check('Converges','converges').status,'correct')
  assert.equal(check('diverges','converges').status,'different')
  assert.equal(check('2x(x+1)','2x^2 + 2x').status,'consistent')
  assert.equal(check('y*2x','2*x*y').status,'consistent')
  assert.equal(check('x','x^2').status,'different')
  assert.equal(check('x^2+C','x^2+C').status,'consistent')
  assert.equal(check('ln(x)','log(x)').status,'consistent')
})
test('no code, malformed input, nonfinite and missing keys do not get a grade',()=>{
  assert.ok(check)
  for (const text of ['','Infinity','1/0','NaN','(3+1','alert(2)','globalThis','1+','sin()','(2,3,)', 'x'.repeat(2000)]) {
    assert.equal(check(text,'3').status,'ungraded',text)
  }
  assert.equal(check('2','').status,'ungraded')
  assert.equal(check('0','1/0').status,'ungraded')
})
test('all three courses have original, checkable, typeset problems',()=>{
  for (const course of [1,2,3]) assert.ok(bank.filter(p=>p.course===course).length>=12)
  assert.equal(new Set(bank.map(p=>p.id)).size,bank.length)
  for (const p of bank) {
    for (const key of ['title','topic','question','hint','solution','answer','recall','note']) {
      assert.ok(p[key]?.trim(),p.id+' '+key)
      const text=p[key]
      assert.equal(text.split('$').length%2,1,p.id)
      for (const m of text.matchAll(/\$([^$]+)\$/g)) katex.renderToString(m[1],{throwOnError:true,trust:false})
    }
    assert.ok(['correct','consistent'].includes(check(p.answer,p.answer).status),p.id)
    assert.equal(check('987654',p.answer).status,'different',p.id)
  }
})
