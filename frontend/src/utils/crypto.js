// AES-256-GCM encryption with a key derived from a master password via PBKDF2.
//
// This is the piece that makes the whole system zero-knowledge: the key is
// derived entirely client-side and never transmitted. Django only ever
// stores/returns {iv, data} ciphertext blobs it cannot read. Losing the
// master password means losing the data - there is no server-side reset.

// SHA-256, 250,000 iterations. Web Crypto has no Argon2. Raising this
// constant changes the derived key, so existing vaults would not unlock.
export const PBKDF2_ITERATIONS = 250000
const VERIFIER_PLAINTEXT = 'vault-unlock-check'

function bufToBase64(buf) {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

function base64ToBuf(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

export function generateSalt() {
  return bufToBase64(crypto.getRandomValues(new Uint8Array(16)))
}

export async function deriveKeyFromPassword(password, saltB64) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBuf(saltB64),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

async function encryptString(key, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const enc = new TextEncoder()
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  )
  return { iv: bufToBase64(iv), data: bufToBase64(ciphertext) }
}

async function decryptString(key, blob) {
  const iv = base64ToBuf(blob.iv)
  const data = base64ToBuf(blob.data)
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
  return new TextDecoder().decode(plainBuf)
}

export async function createVerifier(key) {
  return encryptString(key, VERIFIER_PLAINTEXT)
}

export async function checkVerifier(key, blob) {
  try {
    const text = await decryptString(key, blob)
    return text === VERIFIER_PLAINTEXT
  } catch {
    return false
  }
}

// One vault entry ({app, username, password, notes}) <-> one ciphertext blob.
// Each entry is its own DB row on the backend, so it gets its own IV.
export async function encryptEntry(key, entryFields) {
  return encryptString(key, JSON.stringify(entryFields))
}

export async function decryptEntry(key, blob) {
  const text = await decryptString(key, blob)
  return JSON.parse(text)
}
