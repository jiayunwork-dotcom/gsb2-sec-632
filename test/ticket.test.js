import test from 'node:test'
import assert from 'node:assert/strict'
import { ticket } from '../src/ticket.js'

test('团体票显示张数', () => assert.equal(ticket('河流', 3), '河流 × 3'))
test('空团不出票', () => assert.throws(() => ticket('河流', 0), RangeError))
