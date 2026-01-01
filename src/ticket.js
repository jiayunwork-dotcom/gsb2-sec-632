export function ticket(name, visitors) {
  if (!Number.isInteger(visitors) || visitors < 1) throw new RangeError('人数须为正整数')
  return `${name} × ${visitors}`
}
