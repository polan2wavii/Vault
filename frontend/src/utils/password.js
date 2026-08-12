export function generatePassword(length = 16) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnpqrstuvwxyz'
  const nums = '23456789'
  const sym = '!@#$%^&*-_=+'
  const all = upper + lower + nums + sym

  const pick = (set) => set[Math.floor(Math.random() * set.length)]

  let chars = [pick(upper), pick(lower), pick(nums), pick(sym)]
  while (chars.length < length) {
    chars.push(pick(all))
  }

  return chars.sort(() => Math.random() - 0.5).join('')
}
