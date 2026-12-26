import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readingSetup } from '../server/validation.mjs'
import { questions, applyReadingAction } from '../src/reading/engine.ts'
import { sessionId, summarize } from '../src/reading/session.ts'
import { gameRounds } from '../src/reading/games.ts'

for (const unitId of ['road', 'garden']) {
  for (const work of ['solo', 'pair', 'transfer']) {
    test(unitId + ' / ' + work, () => {
      const basic = { kind: 'lesson', work, unitId }
      const setup = readingSetup({ ...basic, clearView: true })
      assert.equal(setup.clearView, true)
      assert.deepEqual(readingSetup({ ...basic, clearView: 'false' }), basic)
      assert.notEqual(sessionId('ABC', basic), sessionId('ABC', setup))
      assert.equal(sessionId('ABC', basic), 'ABC:lesson:' + unitId + ':' + work)
      const items = questions(setup)
      assert.equal(items.length, work === 'transfer' ? 1 : 3)
      let s = { setup, attempts: {}, audioPlayed: {}, itemCount: items.length }
      const act = action => { s = applyReadingAction(s, action) }
      if (work !== 'transfer') act({ type: 'show-model' })
      for (const q of items) {
        assert.equal(new Set(q.choices).size, 3)
        assert.ok(q.evidence[q.evidenceAnswer])
        act({ type: 'answer', itemId: q.id, answer: q.answer, evidence: q.evidenceAnswer })
        if (s.pendingReview) act({ type: 'continue', itemId: q.id })
      }
      act({ type: 'finish' })
      assert.equal(summarize(s).complete, true)
      assert.equal(summarize(s).correct, items.length)
    })
  }
}
test('competition records completion only', () => {
  const setup = readingSetup({ kind: 'game', gameId: 'clues' })
  assert.equal(gameRounds[setup.gameId].prompts.length, 3)
  assert.ok(applyReadingAction({ setup }, { type: 'finish' }).finished)
  assert.equal(readingSetup({ kind: 'game', gameId: 'unknown' }), null)
})
