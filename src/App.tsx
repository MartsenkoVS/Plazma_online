import { useEffect, useRef, useState } from 'react'
import {
  order,
  parseLines,
  nextPaymentStep,
  readScenario,
  snapshot,
  type Scenario,
  type Filter,
} from './model'
import { CopyNumber, Icon, Modal, Requisites } from './components/Common'
import { useWaitlist, WaitlistPanel, WaitlistNotice } from './components/Waitlist'
import { Summary } from './components/Summary'
import { Documents, PaymentGuide } from './components/Payment'
import { initialCriteria, Positions } from './components/Positions'

const titles = {
  requests: 'Мои заявки',
  documents: 'Документы',
  payer: 'Реквизиты плательщика',
  waitlist: 'Лист ожидания',
  payment: 'Оплата по счёту',
}

function load() {
  try {
    return parseLines(order)
  } catch (error) {
    console.error(error)
    return null
  }
}
const lines = load()

export default function App() {
  const [scenario, setScenario] = useState(() =>
    readScenario(location.protocol === 'file:' ? location.hash.slice(1) : location.search),
  )
  const [panel, setPanel] = useState<keyof typeof titles | null>(null)
  const [criteria, setCriteria] = useState(initialCriteria)
  const waitlist = useWaitlist()
  const trigger = useRef<HTMLElement | null>(null)

  useEffect(() => {
    document.title = `Заявка №${order.number} · Плазма Онлайн`
  }, [])

  if (!lines)
    return (
      <main className="wrap">
        <h1>Не удалось проверить заявку</h1>
        <p>Данные по товарам и счёту требуют уточнения. Обратитесь к поставщику.</p>
      </main>
    )

  const view = snapshot(scenario, lines)
  function show(value: keyof typeof titles) {
    if (!panel) trigger.current = document.activeElement as HTMLElement
    setPanel(value)
  }
  function close() {
    setPanel(null)
    const button = trigger.current
    requestAnimationFrame(() => {
      if (button?.isConnected) button.focus({ preventScroll: true })
    })
  }
  function switchScenario(key: Scenario, inline = false) {
    if (key === scenario) return
    const url = new URL(location.href)
    if (url.protocol === 'file:') {
      // Для автономной копии меняем только фрагмент локального адреса.
      url.hash = key === 'matching' ? '' : 'demo=' + key
    } else if (key === 'matching') url.searchParams.delete('demo')
    else url.searchParams.set('demo', key)
    history.replaceState(null, '', url)
    setScenario(key)
    setCriteria(initialCriteria)
    if (inline) return
    setPanel(null)
    requestAnimationFrame(() => {
      document.getElementById('process-title')?.focus({ preventScroll: true })
      document.querySelector('.heading')?.scrollIntoView({ block: 'nearest' })
    })
  }
  function showPayment() {
    show('payment')
  }
  function followLink(filter: Filter) {
    setCriteria({ filter, query: '' })
    requestAnimationFrame(() => {
      document.getElementById('items-title')?.focus({ preventScroll: true })
      document.getElementById('items')?.scrollIntoView()
    })
  }
  return (
    <>
      <header className="top">
        <div className="wrap bar">
          <div className="brand">
            <img src="./mark.svg" width="40" height="40" alt="" />
            <div>
              ПЛАЗМА ОНЛАЙН<small>расходники для резки и сварки</small>
            </div>
          </div>
          <nav aria-label="Личный кабинет">
            <button onClick={() => show('requests')} className="selected" aria-haspopup="dialog">
              <Icon name="list" />
              Мои заявки
            </button>
            <button onClick={() => show('documents')} aria-haspopup="dialog">
              <Icon name="file" />
              Документы
            </button>
          </nav>
          <button
            className="buyer"
            onClick={() => show('payer')}
            aria-label="Реквизиты покупателя"
            aria-haspopup="dialog"
          >
            <span className="avatar">
              <Icon name="building" />
            </span>
            <span className="company">
              <span>{order.payer.name}</span>
              <small>Реквизиты</small>
            </span>
            <Icon name="down" />
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="heading">
          <h1>
            Заявка №<span id="number">{order.number}</span>
          </h1>
          <CopyNumber />
          <button
            className="waitlist-btn"
            onClick={() => show('waitlist')}
            aria-label={`Лист ожидания, товаров — ${waitlist.ids.size}`}
            aria-haspopup="dialog"
          >
            <Icon name="bell" />
            <span>Лист ожидания</span>
            <strong>{waitlist.ids.size}</strong>
          </button>
        </div>
        <Summary
          view={view}
          onSelect={(key) => switchScenario(key, true)}
          onShow={followLink}
          onPayment={showPayment}
          onSettle={() => switchScenario(nextPaymentStep(view, 'settled'))}
        />
        <Positions view={view} criteria={criteria} change={setCriteria} waitlist={waitlist} />
        {!panel && <WaitlistNotice list={waitlist} />}
      </main>
      <footer className="wrap">
        Демонстрационная версия. Все данные вымышлены. Учебный счёт не предназначен для оплаты.
      </footer>
      {panel && (
        <Modal key={panel} title={titles[panel]} close={close}>
          {panel === 'payer' && (
            <>
              <Requisites />
              <p>{order.payer.note}</p>
            </>
          )}
          {panel === 'documents' && <Documents view={view} onPayment={showPayment} />}
          {panel === 'payment' && (
            <PaymentGuide
              view={view}
              onReview={() => switchScenario('offered')}
              onConfirm={() => switchScenario(nextPaymentStep(view, 'transfer'))}
            />
          )}
          {panel === 'requests' && (
            <button
              className="choice"
              onClick={() => {
                setCriteria(initialCriteria)
                close()
                window.scrollTo(0, 0)
              }}
            >
              <span>
                Заявка №{order.number}
                <small>{view.title}</small>
              </span>
              <Icon name="arrow" />
            </button>
          )}
          {panel === 'waitlist' && <WaitlistPanel list={waitlist} lines={lines} />}
        </Modal>
      )}
    </>
  )
}
