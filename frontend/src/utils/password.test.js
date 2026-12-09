import assert from 'node:assert/strict'
import test from 'node:test'

import { generatePassword } from './password.js'

test('generated passwords have the requested length and every character class', () => {
  const upper = /[A-Z]/
  const lower = /[a-z]/
  const nums = /[0-9]/
  const sym = /[!@#$%^&*\-_=+]/

  for (let i = 0; i < 20; i += 1) {
    const password = generatePassword(20)
    assert.equal(password.length, 20)
    assert.match(password, upper)
    assert.match(password, lower)
    assert.match(password, nums)
    assert.match(password, sym)
    assert.equal(password, password.replace(/[^A-Za-z0-9!@#$%^&*\-_=+]/g, ''))
  }
})

test('two generated passwords are not identical', () => {
  const seen = new Set(Array.from({ length: 5 }, () => generatePassword()))
  assert.equal(seen.size, 5)
})
