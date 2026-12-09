// Password generation for stored credentials. Math.random is not suitable
// here: it is not a CSPRNG, and sorting with it is a biased shuffle.

function randomIndex(max) {
  const buf = new Uint32Array(1)
  const limit = Math.floor(0x100000000 / max) * max
  let value
  do {
    crypto.getRandomValues(buf)
    value = buf[0]
  } while (value >= limit)
  return value % max
}

export function generatePassword(length = 16) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const nums = '23456789'
  const sym = '!@#$%^&*-_=+'
  const all = upper + lower + nums + sym
  // One character from each class, so the result cannot be shorter than 4.
  const size = Math.max(length, 4)

  const chars = [
    upper[randomIndex(upper.length)],
    lower[randomIndex(lower.length)],
    nums[randomIndex(nums.length)],
    sym[randomIndex(sym.length)]
  ]
  while (chars.length < size) {
    chars.push(all[randomIndex(all.length)])
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}
