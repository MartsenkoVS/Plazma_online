import order from './order.json' with { type: 'json' }

type RequestLine = Pick<(typeof order.items)[number], 'id' | 'clientName' | 'quantity' | 'unit'>

export type Line = RequestLine &
  (
    | {
        status: 'matched'
        supplierName: string
        supplierSku: string
        unitPriceKopecks: number
        lineTotalKopecks: number
        shippingEta: string | null
      }
    | { status: 'pending' | 'excluded' }
  )

export const scenarios = {
  received: {
    title: 'Заявка принята',
    payment: 'none',
    text: 'Проверяем список товаров. Затем уточним наличие, цены и сроки у поставщиков. От вас пока ничего не требуется.',
    link: 'Посмотреть заявку',
    filter: 'all',
  },
  matching: {
    title: 'Подбираем товары',
    payment: order.paymentStatus === 'paid' ? 'paid' : 'unpaid',
    text: 'Уточняем наличие, цены и сроки отгрузки. Дождитесь готового предложения перед оплатой.',
    link: 'Показать товары в подборе',
    filter: 'pending',
  },
  offered: {
    title: 'Предложение готово',
    payment: 'unpaid',
    text: 'Проверьте товары, цены и сроки отгрузки. Если всё подходит, оплатите счёт.',
    link: 'Сверить товары',
    filter: 'all',
  },
  checking: {
    title: 'Предложение согласовано',
    payment: 'checking',
    text: 'Перевод отправлен. Когда поставщик подтвердит поступление денег, начнём собирать заказ.',
    link: 'Посмотреть состав',
    filter: 'matched',
  },
  packing: {
    title: 'Готовим к отгрузке',
    payment: 'paid',
    text: 'Получили оплату и собираем согласованные товары. От вас пока ничего не требуется.',
    link: 'Посмотреть сроки отгрузки',
    filter: 'matched',
  },
  shipped: {
    title: 'Товары отгружены',
    payment: 'paid',
    text: 'Передали все оплаченные товары перевозчику. При получении сверьте их со списком.',
    link: 'Сверить состав',
    filter: 'matched',
  },
} as const

export type Scenario = keyof typeof scenarios
export type Filter = 'all' | Line['status']
export const scenarioKeys = Object.keys(scenarios) as Scenario[]

export function readScenario(search: string): Scenario {
  const key = new URLSearchParams(search).get('demo')
  return scenarioKeys.find((value) => value === key) ?? 'matching'
}

// Проверяем внешние данные до формирования состояния интерфейса.
export function parseLines(source: typeof order): Line[] {
  const ids = new Set<number>()
  const rows = source.items.map((item): Line => {
    const {
      id,
      quantity,
      unit,
      clientName,
      status,
      supplierName,
      supplierSku,
      unitPriceKopecks,
      lineTotalKopecks,
      shippingEta,
    } = item
    const base = { id, quantity, unit, clientName }
    if (ids.has(id) || !Number.isSafeInteger(quantity) || quantity <= 0 || !clientName || !unit) {
      throw new Error('Некорректная строка заявки')
    }
    ids.add(id)
    if (
      status === 'pending' &&
      [supplierName, supplierSku, unitPriceKopecks, lineTotalKopecks, shippingEta].every(
        (value) => value === null,
      )
    )
      return { ...base, status }

    if (
      status !== 'matched' ||
      !supplierName ||
      !supplierSku ||
      unitPriceKopecks == null ||
      !Number.isSafeInteger(unitPriceKopecks) ||
      unitPriceKopecks < 0 ||
      lineTotalKopecks !== quantity * unitPriceKopecks ||
      !Number.isSafeInteger(lineTotalKopecks)
    ) {
      throw new Error('Проверьте предложение по строке ' + id)
    }
    return {
      ...base,
      status,
      supplierName,
      supplierSku,
      unitPriceKopecks,
      lineTotalKopecks,
      shippingEta,
    }
  })
  const summary = totals(rows)
  if (
    source.currency !== 'RUB' ||
    !['paid', 'unpaid'].includes(source.paymentStatus) ||
    source.totalCount !== rows.length ||
    source.processedCount !== summary.count ||
    source.totalKopecks !== summary.total
  )
    throw new Error('Сводные данные расходятся с позициями')
  return rows
}

export function totals(lines: Line[]) {
  const priced = lines.filter((line) => line.status === 'matched')
  return {
    count: priced.length,
    total: priced.length ? priced.reduce((value, row) => value + row.lineTotalKopecks, 0) : null,
  }
}

export function snapshot(key: Scenario, source: Line[]) {
  const scenario = scenarios[key]
  const selectionComplete = key !== 'received' && key !== 'matching'
  const lines = source.map((line): Line => {
    if (key === 'received') {
      const { id, quantity, unit, clientName } = line
      return { id, quantity, unit, clientName, status: 'pending' }
    }
    // В демонстрации по завершении подбора в счёт входят только доступные товары.
    if (selectionComplete && line.status === 'pending') return { ...line, status: 'excluded' }
    return line
  })
  const summary = totals(lines)
  const showAll =
    (scenario.filter === 'pending' && summary.count === lines.length) ||
    (scenario.filter === 'matched' && summary.count === 0)
  const noOffer = selectionComplete && !summary.count
  return {
    ...scenario,
    ...summary,
    key,
    lines,
    selectionComplete,
    title: noOffer ? 'Подбор завершён' : scenario.title,
    text: noOffer
      ? 'К сожалению, подходящих товаров нет в наличии. Добавьте их в лист ожидания, чтобы узнать о поступлении.'
      : scenario.text,
    payment: summary.total == null ? ('none' as const) : scenario.payment,
    filter: showAll ? ('all' as const) : scenario.filter,
    link: showAll || noOffer ? 'Посмотреть заявку' : scenario.link,
  }
}

export type View = ReturnType<typeof snapshot>

// Действия покупателя и подтверждение от поставщика — разные события.
// В прототипе оба события можно проиграть локально.
export function nextPaymentStep(view: View, event: 'transfer' | 'settled'): Scenario {
  if (
    view.total == null ||
    view.total !== order.totalKopecks ||
    view.lines.some((line) => line.status === 'pending')
  )
    return view.key
  if (view.key === 'offered' && view.payment === 'unpaid' && event === 'transfer') return 'checking'
  if (view.key === 'checking' && view.payment === 'checking' && event === 'settled') return 'packing'
  return view.key
}

export function shippingGroups(lines: Line[]) {
  const groups = new Map<string, number>()
  for (const item of lines) {
    if (item.status !== 'matched') continue
    const eta = formatEta(item.shippingEta)
    groups.set(eta, (groups.get(eta) ?? 0) + 1)
  }
  return [...groups.entries()]
}

export function formatEta(eta: string | null) {
  return eta?.replace(' после оплаты', '').replace(/(\d)-(\d)/, '$1–$2') || 'Уточняется'
}

const plurals = new Intl.PluralRules('ru')
export function positionsLabel(count: number) {
  const form = plurals.select(count)
  return `${count} ${form === 'one' ? 'позиция' : form === 'few' ? 'позиции' : 'позиций'}`
}

function normalize(value: string) {
  return value
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .replace(/[\s\-‐–]/g, '')
}

export function select(lines: Line[], filter: Filter, search: string) {
  const query = normalize(search)
  return lines.filter((line) => {
    if (filter !== 'all' && line.status !== filter) return false
    const values = [line.clientName]
    if (line.status === 'matched') values.push(line.supplierName, line.supplierSku)
    return values.some((value) => normalize(value).includes(query))
  })
}

const rubles = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
const fractional = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function money(kopecks: number | null) {
  if (kopecks == null) return '—'
  return (kopecks % 100 ? fractional : rubles).format(kopecks / 100) + '\u00a0₽'
}

export { order }
