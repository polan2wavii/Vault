import { api } from './client.js'

// All payloads here are opaque ciphertext {iv, data} produced by
// src/utils/crypto.js on the client. This module never sees, and the
// Django backend never sees, a plaintext password or entry.

export function fetchVaultProfile() {
  return api.get('/vault/profile/')
}

export function createVaultProfile({ salt, verifier }) {
  return api.post('/vault/profile/', {
    salt,
    verifier_iv: verifier.iv,
    verifier_data: verifier.data
  })
}

export function fetchEntries() {
  return api.get('/vault/entries/')
}

export function createEntry(blob) {
  return api.post('/vault/entries/', { iv: blob.iv, data: blob.data })
}

export function updateEntry(id, blob) {
  return api.put(`/vault/entries/${id}/`, { iv: blob.iv, data: blob.data })
}

export function deleteEntry(id) {
  return api.delete(`/vault/entries/${id}/`)
}
