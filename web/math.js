// Deliberately small arithmetic grammar. No eval, Function or property access.
const functions = {
  sin:Math.sin, cos:Math.cos, tan:Math.tan, asin:Math.asin, acos:Math.acos, atan:Math.atan,
  sqrt:Math.sqrt, cbrt:Math.cbrt, ln:Math.log, log:Math.log, exp:Math.exp, abs:Math.abs,
  sec:x=>1/Math.cos(x), csc:x=>1/Math.sin(x), cot:x=>1/Math.tan(x)
}
const normalize = value => value.toLowerCase().replaceAll('π','pi').replaceAll('√','sqrt')
  .replaceAll('²','^2').replaceAll('³','^3').replace(/[−–]/g,'-').replace(/[·×]/g,'*').replaceAll('÷','/').trim()

export function calculate(input, variables = {}) {
  const text=normalize(input)
  if (!text || text.length>400) throw Error('Enter a short expression.')
  const parts=text.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|sqrt|cbrt|asin|acos|atan|sin|cos|tan|csc|sec|cot|ln|log|exp|abs|pi|[exyztc]|[^\s]/g)
  let i=0
  function take(value) {
    if (parts[i]!==value) return false
    i++
    return true
  }
  function expect(value) {
    if (!take(value)) throw Error('Expected '+value)
  }
  function atom() {
    if (take('(')) {
      const n=add()
      expect(')')
      return n
    }
    const v=parts[i++]
    if (v==='pi') return Math.PI
    if (v==='e') return Math.E
    if (Object.hasOwn(variables,v)) return variables[v]
    if (Object.hasOwn(functions,v)) {
      expect('(')
      const n=add()
      expect(')')
      return functions[v](n)
    }
    if (v && /^[\d.]/.test(v) && Number.isFinite(+v)) return +v
    throw Error('Unsupported symbol')
  }
  function power() {
    if (take('-')) return -power()
    if (take('+')) return power()
    const n=atom()
    return take('^') ? n**power() : n
  }
  function product() {
    let n=power()
    while (i<parts.length) {
      if (take('*')) n*=power()
      else if (take('/')) n/=power()
      else if (/^[a-z(]/.test(parts[i])) n*=power()
      else break
    }
    return n
  }
  function add() {
    let n=product()
    while (i<parts.length) {
      if (take('+')) n+=product()
      else if (take('-')) n-=product()
      else break
    }
    return n
  }
  const n=add()
  if (i!==parts.length || !Number.isFinite(n)) throw Error('Undefined value')
  return n
}

function components(text) {
  if (!text.includes(',')) return [text]
  const pairs = {'<':'>','[':']','(':')','⟨':'⟩'}
  if (pairs[text[0]]===text.at(-1)) text=text.slice(1,-1)
  const parts=text.split(',').map(s=>s.trim())
  if (parts.length>4 || parts.some(s=>!s)) throw Error('Check your vector.')
  return parts
}

const points = [
  [0.23,1.17,2.38], [1.52,0.47,0.83], [2.77,3.21,1.68], [4.31,2.27,3.05],
  [-1.41,0.61,2.08], [-2.62,-1.23,0.15], [0.74,-2.35,1.87], [0.93,0.54,0.38],
  [0.44,0.27,0.87], [0.68,0.82,0.57]
]
const different = {status:'different',message:'This differs from the answer key. Check your signs, grouping and units.'}
const correct = {status:'correct',message:'Matches the answer key.'}
const unsupported = {status:'ungraded',message:'Couldn’t check this expression. Use * for products, ^ for powers and parentheses for functions. You can also compare with the solution.'}

export function check(value, expected) {
  if (!expected?.trim()) return {status:'ungraded',message:'No answer key yet. Compare with your notes and log how it went.'}
  if (!value?.trim()) return {status:'ungraded',message:'Enter an answer first.'}
  const key=normalize(expected)
  const input=normalize(value)
  if (/^(converges|diverges|yes|no|dne|infinity)$/.test(key)) return input===key ? correct : different
  try {
    const left=components(input), right=components(key)
    if (left.length!==right.length) return different
    const symbolic = /[xyztc]/.test((input+' '+key).replace(/exp|tan|sqrt|cos|acos|cbrt|atan|cot|sec|csc/g,''))
    const evaluate = (parts,env)=>parts.map(s=>calculate(s,env))
    let count=0
    for (const [x,y,z] of points) {
      const vars=symbolic ? {x,y,z,t:x+y/3,c:2*z-y} : {}
      let b
      try { b=evaluate(right,vars) } catch { continue }
      const a=evaluate(left,vars)
      if (a.some((v,i)=>Math.abs(v-b[i])>1e-6*Math.max(1,Math.abs(b[i])))) return different
      if (!symbolic) return correct
      count++
    }
    if (count<4) return unsupported
    return {status:'consistent',message:`Matches at ${count} sample points. Check the algebra and domain before you log it.`}
  } catch { return unsupported }
}
