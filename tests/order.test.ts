import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import {
  money,
  order,
  parseLines,
  readScenario,
  select,
  snapshot,
  totals,
  nextPaymentStep,
  shippingGroups,
  positionsLabel,
  scenarioKeys,
} from '../src/model.ts'

const original = parseLines(order)

test('9 предложений по 10 строкам дают ровно 131 786 рублей', () => {
  const view = snapshot('matching', original)
  assert.equal(view.payment, 'unpaid')
  assert.equal(view.lines.length, 10)
  assert.equal(view.count, 9)
  assert.equal(view.total, 13_178_600)
  for (const line of view.lines) {
    if (line.status === 'matched') {
      assert.equal(line.lineTotalKopecks, line.unitPriceKopecks * line.quantity)
    }
  }
})

test('неизвестная цена не превращается в ноль', () => {
  const pending = select(original, 'pending', '')
  assert.deepEqual(pending, [
    { id: 10, clientName: 'Тройник DN160/110 45°', quantity: 4, unit: 'шт.', status: 'pending' },
  ])
  assert.equal(totals(pending).total, null)
  assert.equal(money(null), '—')
  assert.equal(money(0), '0 ₽')
  assert.equal(money(1001), '10,01 ₽')
  assert.equal(money(13_178_600), '131 786 ₽')
})

test('поиск учитывает названия обеих сторон, артикул и активный фильтр', () => {
  assert.deepEqual(
    select(original, 'all', 'Ду 110').map((x) => x.id),
    [1, 2],
  )
  assert.deepEqual(
    select(original, 'all', 'siniKON').map((x) => x.id),
    [1],
  )
  assert.equal(totals(select(original, 'matched', 'demo 008')).total, 4_870_000)
  assert.deepEqual(select(original, 'pending', 'demo-008'), [])
  assert.equal(totals(original).total, 13_178_600)
})

test('принятая заявка не содержит предложений или счёта', () => {
  const view = snapshot('received', original)
  assert.equal(view.total, null)
  assert.equal(view.payment, 'none')
  assert.equal(view.count, 0)
  assert.ok(view.lines.every((x) => x.status === 'pending' && !('supplierSku' in x)))
})

test('поздние сценарии не меняют исходные данные или содержимое счёта', () => {
  for (const key of ['offered', 'packing', 'shipped'] as const) {
    const view = snapshot(key, original)
    assert.equal(view.payment, key === 'offered' ? 'unpaid' : 'paid')
    assert.equal(view.total, order.totalKopecks)
    assert.equal(view.lines.at(-1)?.status, 'excluded')
  }
  assert.equal(original.at(-1)?.status, 'pending')
  assert.deepEqual(original, parseLines(order))
})

test('неизвестный сценарий открывает исходное состояние', () => {
  assert.equal(readScenario(''), 'matching')
  assert.equal(readScenario('?demo=constructor'), 'matching')
  assert.equal(readScenario('?demo=packing'), 'packing')
})

test('не показываем покупателю противоречивые данные', () => {
  for (const mutate of [
    (source: typeof order) => {
      source.items[0]!.quantity++
    },
    (source: typeof order) => {
      source.items[0]!.unitPriceKopecks = null
    },
    (source: typeof order) => {
      source.items[9]!.lineTotalKopecks = 0
    },
    (source: typeof order) => {
      source.items[9]!.id = 1
    },
    (source: typeof order) => {
      source.totalKopecks -= 1
    },
    (source: typeof order) => {
      source.processedCount = 10
    },
    (source: typeof order) => {
      source.currency = 'USD'
    },
  ]) {
    const source = structuredClone(order)
    mutate(source)
    assert.throws(() => parseLines(source))
  }
})

test('приложен исходный PDF без модификаций', () => {
  const pdf = readFileSync('public/materials/' + order.invoice.filename)
  assert.equal(pdf.toString('ascii', 0, 5), '%PDF-')
  assert.equal(
    createHash('sha256').update(pdf).digest('hex'),
    '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd',
  )
})

test('демо перевода и подтверждение поступления являются разными событиями', () => {
  const ready = snapshot('offered', original)
  const waiting = snapshot(nextPaymentStep(ready, 'transfer'), original)
  assert.equal(waiting.key, 'checking')
  assert.equal(waiting.payment, 'checking')
  assert.equal(waiting.total, 13178600)
  assert.equal(scenarioKeys.indexOf(waiting.key), scenarioKeys.indexOf(ready.key) + 1)
  assert.equal(readScenario('?demo=checking'), 'checking')
  assert.deepEqual(waiting.lines, ready.lines)
  const confirmed = snapshot(nextPaymentStep(waiting, 'settled'), original)
  assert.equal(confirmed.key, 'packing')
  assert.equal(confirmed.payment, 'paid')
  assert.equal(confirmed.total, waiting.total)
})

test('нельзя подтвердить непроведённый перевод, платить до сверки или повторно', () => {
  for (const key of scenarioKeys) {
    const view = snapshot(key, original)
    if (key !== 'offered') assert.equal(nextPaymentStep(view, 'transfer'), key)
    if (key !== 'checking') assert.equal(nextPaymentStep(view, 'settled'), key)
  }
  const offered = snapshot('offered', original)
  assert.equal(nextPaymentStep({ ...offered, total: 0 }, 'transfer'), 'offered')
  assert.equal(nextPaymentStep({ ...offered, lines: original }, 'transfer'), 'offered')
})

test('в сводку сроков попадают только оценённые позиции, без неподобранной строки', () => {
  assert.deepEqual(shippingGroups(original), [
    ['2–3 рабочих дня', 7],
    ['5–7 рабочих дней', 2],
  ])
  assert.deepEqual(shippingGroups(snapshot('received', original).lines), [])
  assert.deepEqual(shippingGroups(snapshot('checking', original).lines), shippingGroups(original))
  assert.deepEqual([1, 2, 7, 11, 21].map(positionsLabel), [
    '1 позиция',
    '2 позиции',
    '7 позиций',
    '11 позиций',
    '21 позиция',
  ])
})

test('любое количество недоступных товаров остаётся в заявке и не влияет на счёт', () => {
  const available = original.filter((line) => line.status === 'matched')
  for (const count of [0, 1, 2, 21, 50]) {
    const requests = Array.from({ length: count }, (_, i) => ({
      id: 100 + i,
      status: 'pending' as const,
      clientName: 'Товар ' + i,
      unit: 'шт.',
      quantity: i + 1,
    }))
    const source = [...available, ...requests]
    const matching = snapshot('matching', source)
    assert.equal(matching.filter, count ? 'pending' : 'all')
    assert.equal(select(matching.lines, 'pending', '').length, count)
    for (const key of ['offered', 'checking', 'packing', 'shipped'] as const) {
      const view = snapshot(key, source)
      assert.equal(view.count, available.length)
      assert.equal(view.total, order.totalKopecks)
      assert.equal(view.lines.length, available.length + count)
      assert.equal(select(view.lines, 'excluded', '').length, count)
      assert.equal(totals(select(view.lines, 'excluded', '')).total, null)
      assert.equal(select(view.lines, 'pending', '').length, 0)
      assert.doesNotMatch(view.text, /Товар [0-9]|DN160|DEMO-/)
    }
  }
})

test('если подобрать ничего не удалось, счёт и перевод недоступны', () => {
  const view = snapshot('offered', select(original, 'pending', ''))
  assert.equal(view.total, null)
  assert.equal(view.payment, 'none')
  assert.equal(view.filter, 'all')
  assert.doesNotMatch(view.text, /оплатите/)
  assert.equal(nextPaymentStep(view, 'transfer'), 'offered')
})
