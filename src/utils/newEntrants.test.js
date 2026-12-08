import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newEntrants } from './newEntrants.js'

test('flags only ids new to the top list, never on first load', () => {
  const rows = [{ id: 1 }, { id: 2 }]
  assert.deepEqual(newEntrants(null, rows), []) // first load: baseline, no sound
  assert.deepEqual(newEntrants(new Set([1, 2]), [{ id: 2 }, { id: 1 }]), []) // reorder only
  assert.deepEqual(newEntrants(new Set([1, 2]), [{ id: 3 }, { id: 1 }]).map((r) => r.id), [3]) // 3 entered, 2 dropped out
  assert.deepEqual(newEntrants(new Set(), [{ id: 7 }]).map((r) => r.id), [7]) // first ever finisher
})
