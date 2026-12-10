import assert from 'node:assert/strict'
import test from 'node:test'

import {
  PBKDF2_ITERATIONS,
  checkVerifier,
  createVerifier,
  decryptEntry,
  deriveKeyFromPassword,
  encryptEntry,
  generateSalt
} from './crypto.js'

test('PBKDF2 work factor is 250000 SHA-256 iterations', () => {
  assert.equal(PBKDF2_ITERATIONS, 250000)
})

test('salt is 16 random bytes and is not reused', () => {
  const salts = new Set(Array.from({ length: 5 }, () => generateSalt()))
  assert.equal(salts.size, 5)
  for (const salt of salts) {
    assert.equal(Buffer.from(salt, 'base64').length, 16)
  }
})

test('entries round-trip and each encryption gets its own IV', async () => {
  const salt = generateSalt()
  const key = await deriveKeyFromPassword('correct horse battery', salt)
  const fields = {
    app: 'Email',
    username: 'ada@example.com',
    password: 'pässwörd-✓',
    notes: 'x'.repeat(8000)
  }

  const first = await encryptEntry(key, fields)
  const second = await encryptEntry(key, fields)
  assert.notEqual(first.iv, second.iv)
  assert.notEqual(first.data, second.data)
  assert.equal(Buffer.from(first.iv, 'base64').length, 12)

  const opened = await decryptEntry(key, first)
  assert.deepEqual(opened, fields)

  const flipped = first.data.slice(0, -1) + (first.data.endsWith('A') ? 'B' : 'A')
  await assert.rejects(() => decryptEntry(key, { iv: first.iv, data: flipped }))
})

test('verifier accepts only the key derived from the same password and salt', async () => {
  const salt = generateSalt()
  const key = await deriveKeyFromPassword('master-password-1', salt)
  const verifier = await createVerifier(key)
  assert.equal(await checkVerifier(key, verifier), true)

  const wrong = await deriveKeyFromPassword('master-password-2', salt)
  assert.equal(await checkVerifier(wrong, verifier), false)

  const otherSalt = await deriveKeyFromPassword('master-password-1', generateSalt())
  assert.equal(await checkVerifier(otherSalt, verifier), false)
})
