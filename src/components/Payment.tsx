import { money, order, positionsLabel, type View } from '../model'
import { Icon } from './Common'

function Download({ secondary = false }: { secondary?: boolean }) {
  const { filename } = order.invoice
  return (
    <a
      className={secondary ? 'download-button secondary' : 'download-button'}
      href={`./materials/${filename}`}
      download={filename}
    >
      <Icon name="download" /> Скачать счёт <span>PDF</span>
    </a>
  )
}

export function Documents({ view, onPayment }: { view: View; onPayment: () => void }) {
  if (view.payment === 'none')
    return (
      <p>
        Пока нет документов.{' '}
        {view.selectionComplete
          ? 'В заявке нет доступных товаров.'
          : 'Счёт появится после подтверждения цен.'}
      </p>
    )
  return (
    <>
      <div className="doc">
        <Icon name="file" />
        <span>
          Счёт № {order.invoice.number}
          <small>
            Заявка №{order.number} · {money(view.total)}
          </small>
        </span>
      </div>
      <Download />
      {view.payment === 'unpaid' && (
        <button className="text-btn" onClick={onPayment}>
          Как оплатить счёт?
          <Icon name="arrow" />
        </button>
      )}
      <p>
        {order.invoice.note}{' '}
        {view.payment === 'paid' && 'Оплата получена. В PDF указан статус до оплаты.'}
        {view.payment === 'checking' && 'Платёж на проверке. Повторно платить не нужно.'}
      </p>
    </>
  )
}

export function PaymentGuide({
  view,
  onConfirm,
  onReview,
}: {
  view: View
  onConfirm: () => void
  onReview: () => void
}) {
  if (view.payment !== 'unpaid') return null
  const offered = view.key === 'offered'
  return (
    <div className="payment-guide">
      <div className="payment-summary">
        <div>Счёт № {order.invoice.number}</div>
        <strong>{money(view.total)}</strong>
        <div>
          {order.payer.name} · ИНН {order.payer.inn}
        </div>
      </div>
      {offered ? (
        <p>Сверьте состав счёта с заявкой. В счёт входят только подобранные товары.</p>
      ) : (
        <p>
          <strong>Оплачивать пока рано.</strong> Дождитесь подтверждения менеджера. Сейчас в счёте только
          подобранные товары, сумма заявки ещё может измениться.
        </p>
      )}
      <details className="bill-lines">
        <summary>
          Состав счёта · {positionsLabel(view.count)}
          <Icon name="down" />
        </summary>
        <ol>
          {view.lines.map(
            (line) =>
              line.status === 'matched' && (
                <li key={line.id}>
                  <span>
                    {line.supplierName}
                    <small>
                      {line.quantity} {line.unit} × {money(line.unitPriceKopecks)}
                    </small>
                  </span>
                  <strong>{money(line.lineTotalKopecks)}</strong>
                </li>
              ),
          )}
        </ol>
      </details>
      <ol className="instructions">
        <li>
          <b>Проверьте счёт</b>Сверьте товары, сумму и реквизиты плательщика. При расхождениях запросите
          исправленный счёт у менеджера.
        </li>
        <li>
          <b>Передайте счёт в бухгалтерию</b>Перевод оформляют в банке организации по реквизитам из
          подтверждённого счёта. Чтобы сохранить резерв и цены, магазин просит оплатить его в течение
          трёх банковских дней.
        </li>
        <li>
          <b>Дождитесь зачисления</b>После подтверждения платежа статус изменится на «Оплачен» и начнётся
          сборка.
        </li>
      </ol>
      <Download secondary />
      <div className="demo-note">
        Демо. В PDF нет банковских реквизитов. Реального перевода и списания денег не будет.
      </div>
      <button className="primary-action" onClick={offered ? onConfirm : onReview}>
        {offered ? 'Смоделировать перевод' : 'Посмотреть готовое предложение'}
        <Icon name="arrow" />
      </button>
    </div>
  )
}

const labels = { unpaid: 'Не оплачен', checking: 'На проверке', paid: 'Оплачен' }

export function Invoice({
  view,
  onPayment,
  onSettle,
}: {
  view: View
  onPayment: () => void
  onSettle: () => void
}) {
  const offered = view.key === 'offered'
  const checking = view.payment === 'checking'
  const paid = view.payment === 'paid'
  return (
    <section className="panel invoice" id="invoice" tabIndex={-1} aria-labelledby="bill-title">
      {view.payment === 'none' ? (
        <>
          <h2 id="bill-title">Счёт</h2>
          <div className="no-bill">
            <Icon name="file" />
            <strong>Счёт не выставлен</strong>
            <p>
              {view.selectionComplete
                ? 'В заявке нет доступных товаров.'
                : 'Здесь появится PDF, когда поставщик подтвердит цены.'}
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="bill-head">
            <h2 id="bill-title">Счёт № {order.invoice.number}</h2>
            <span className={`badge ${view.payment}`}>
              <Icon name={paid ? 'check' : 'clock'} />
              {labels[view.payment]}
            </span>
          </div>
          <strong className="amount">{money(view.total)}</strong>
          <p>
            {checking
              ? 'Ждём зачисления денег на счёт поставщика. Повторно платить не нужно.'
              : paid
                ? 'Платёж получен. В PDF указан статус до оплаты.'
                : offered
                  ? `В счёте ${positionsLabel(view.count)}. Срок оплаты — 3 банковских дня.`
                  : `В счёте ${positionsLabel(view.count)}. Пока идёт подбор, сумма заявки может измениться.`}
          </p>
          <div className="bill-actions">
            {offered && (
              <button className="primary-action" aria-haspopup="dialog" onClick={onPayment}>
                Оплатить по счёту
                <Icon name="arrow" />
              </button>
            )}
            <Download secondary={offered} />
            {!offered && view.payment === 'unpaid' && (
              <button className="text-btn" aria-haspopup="dialog" onClick={onPayment}>
                Как оплатить?
              </button>
            )}
            {checking && (
              <button className="text-btn" onClick={onSettle}>
                Демо · Показать зачисление
                <Icon name="arrow" />
              </button>
            )}
          </div>
          <small>Учебный счёт, не для оплаты</small>
        </>
      )}
    </section>
  )
}
