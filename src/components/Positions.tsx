import { useRef } from 'react'
import {
  type Filter,
  type Line,
  type View,
  money,
  select,
  totals,
  formatEta,
  positionsLabel,
  shippingGroups,
} from '../model'
import type { Waitlist } from './Waitlist'
import { Icon } from './Common'

export type Criteria = { filter: Filter; query: string }
export const initialCriteria: Criteria = { filter: 'all', query: '' }
const products: Record<number, string> = {
  1: 'pipe',
  2: 'pipe',
  3: 'elbow',
  4: 'bend',
  5: 'tee',
  6: 'coupling',
  7: 'plug',
  8: 'pipe',
  9: 'valve',
  10: 'tee',
}

function Position({ line, shipped, waitlist }: { line: Line; shipped: boolean; waitlist: Waitlist }) {
  const saved = waitlist.ids.has(line.id)
  const matched = line.status === 'matched'
  const pending = line.status === 'pending'
  const eta = matched ? formatEta(line.shippingEta) : null
  return (
    <tr className={line.status}>
      <th scope="row">{line.id}</th>
      <td className="request">
        <div className="line-name">
          {products[line.id] && (
            <img width="52" height="52" src={`./products.svg#${products[line.id]}`} alt="" />
          )}
          <div>
            <small>Ваша заявка · № {line.id}</small>
            {line.clientName}
          </div>
        </div>
      </td>
      <td className="supplier">
        <small>Предложение поставщика</small>
        {matched ? (
          <>
            {line.supplierName}
            <span className="sku">Арт. {line.supplierSku}</span>
          </>
        ) : pending ? (
          <>
            <span className="badge">
              <Icon name="clock" />В подборе
            </span>
            <span className="sku">Цена и срок уточняются</span>
          </>
        ) : (
          <div className="unavailable">
            <strong>Нет в наличии</strong>
            <span>Не входит в счёт</span>
            <button
              type="button"
              className="notify-btn"
              aria-pressed={saved}
              aria-label={`${saved ? 'Удалить из листа ожидания' : 'Сообщить о поступлении'} — ${line.clientName}`}
              onClick={() => waitlist.toggle(line.id)}
            >
              <Icon name={saved ? 'check' : 'bell'} />
              {saved ? (
                <>
                  В листе ожидания <span>Убрать</span>
                </>
              ) : (
                'Сообщить о поступлении'
              )}
            </button>
          </div>
        )}
      </td>
      <td className="qty">
        <small>Кол-во</small>
        {line.quantity} {line.unit}
      </td>
      <td className="unit">
        <small>Цена за ед.</small>
        {money(matched ? line.unitPriceKopecks : null)}
      </td>
      <td className="line-total">
        <small>Сумма</small>
        {money(matched ? line.lineTotalKopecks : null)}
      </td>
      <td className="shipping">
        <small>
          <Icon name="truck" />
          {shipped ? 'Отгрузка' : 'Отгрузка после оплаты'}
        </small>
        {shipped && matched ? 'Отгружено' : eta || (line.status === 'excluded' ? '—' : 'Уточняется')}
      </td>
    </tr>
  )
}

export function Positions({
  view,
  criteria,
  waitlist,
  change,
}: {
  view: View
  criteria: Criteria
  waitlist: Waitlist
  change: (criteria: Criteria) => void
}) {
  const search = useRef<HTMLInputElement>(null)
  const { lines, count } = view
  const { filter, query } = criteria
  const visible = select(lines, filter, query)
  const { total } = totals(visible)
  const shipped = view.key === 'shipped'
  const tabs: [Filter, string, number][] = [
    ['all', 'Все', lines.length],
    ['matched', 'Подобраны', count],
    view.selectionComplete
      ? ['excluded', 'Не включены', lines.length - count]
      : ['pending', 'В подборе', lines.length - count],
  ]
  return (
    <section className="panel positions" id="items" aria-labelledby="items-title">
      <div className="tools">
        <h2 id="items-title" tabIndex={-1}>
          Состав заявки
        </h2>
        <div className="filters" role="group" aria-label="Фильтр по статусу">
          {tabs.map(([value, name, size]) => (
            <button
              key={value}
              data-filter={value}
              aria-pressed={value === filter}
              disabled={!size}
              onClick={() => change({ filter: value, query })}
            >
              {name} <span>{size}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <Icon name="search" />
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(event) => change({ filter, query: event.target.value })}
            placeholder="Название или артикул"
            aria-label="Найти по названию или артикулу"
            autoComplete="off"
          />
        </label>
      </div>
      {(filter === 'all' || filter === 'matched') && !query.trim() && <ShippingSummary view={view} />}
      {visible.length > 0 ? (
        <table aria-labelledby="items-title">
          <thead>
            <tr>
              <th scope="col">№</th>
              <th scope="col">Ваша заявка</th>
              <th scope="col">Предложение поставщика</th>
              <th scope="col">Кол-во</th>
              <th scope="col">Цена за ед.</th>
              <th scope="col">Сумма</th>
              <th scope="col">Отгрузка {!shipped && <span>после оплаты</span>}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((line) => (
              <Position key={line.id} line={line} shipped={shipped} waitlist={waitlist} />
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <h3>Позиции не найдены</h3>
          <button
            className="text-btn"
            onClick={() => {
              change(initialCriteria)
              search.current?.focus()
            }}
          >
            Сбросить фильтры
          </button>
        </div>
      )}
      <div className="total" role="status">
        <div className="result-count">
          <span>
            Показано {visible.length} из {lines.length}
          </span>
          {(filter !== 'all' || query) && visible.length > 0 && (
            <button
              type="button"
              className="reset"
              onClick={() => {
                change(initialCriteria)
                document.getElementById('items-title')?.focus({ preventScroll: true })
                document.getElementById('items')?.scrollIntoView()
              }}
            >
              Показать все
            </button>
          )}
        </div>
        {total != null && (
          <span>
            {visible.length !== lines.length ? 'По фильтру' : 'Итого по подобранным позициям'}
            <strong>{money(total)}</strong>
          </span>
        )}
      </div>
      {view.total != null && (
        <div className="return-bill">
          <button
            className="text-btn"
            onClick={() => {
              const bill = document.getElementById('invoice')
              bill?.focus({ preventScroll: true })
              bill?.scrollIntoView({ block: 'center' })
            }}
          >
            <Icon name="arrow" />К счёту на {money(view.total)}
          </button>
        </div>
      )}
    </section>
  )
}

function ShippingSummary({ view }: { view: View }) {
  if (view.total == null || view.key === 'shipped') return null
  return (
    <div className="shipping-summary">
      <span>
        <Icon name="truck" />
        Отгрузка после оплаты
      </span>
      <ul>
        {shippingGroups(view.lines).map(([time, count]) => (
          <li key={time}>
            <b>{time}</b> · {positionsLabel(count)}
          </li>
        ))}
      </ul>
    </div>
  )
}
