import { useEffect, useState } from 'react'
import { order, type Line } from '../model'
import { Icon } from './Common'

const storageKey = `plazma:waitlist:${order.number}`
const explanation = `Когда товар появится в наличии, мы отправим письмо на ${order.payer.email}.`

function readWaitlist() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(saved)) {
      return new Set(
        order.items
          .filter((item) => item.status === 'pending' && saved.includes(item.id))
          .map((item) => item.id),
      )
    }
  } catch {
    // Без доступа к хранилищу лист остаётся доступен на открытой странице.
  }
  return new Set<number>()
}

export function useWaitlist() {
  const [ids, setIds] = useState(readWaitlist)
  const [localOnly, setLocalOnly] = useState(false)
  const [notice, setNotice] = useState<{ id: number; added: boolean } | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6500)
    return () => clearTimeout(timer)
  }, [notice])

  function toggle(id: number) {
    const next = new Set(ids)
    const added = !next.has(id)
    if (added) next.add(id)
    else next.delete(id)
    setIds(next)
    setNotice({ id, added })
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]))
      setLocalOnly(false)
    } catch {
      setLocalOnly(true)
    }
  }

  return { ids, toggle, notice, localOnly }
}

export type Waitlist = ReturnType<typeof useWaitlist>

export function WaitlistNotice({ list }: { list: Waitlist }) {
  return (
    <div role="status" className="notice wait-notice">
      {list.notice && (
        <>
          <strong>
            {list.notice.added ? 'Товар в листе ожидания' : 'Товар удалён из листа ожидания'}
          </strong>
          {list.notice.added && <span>{explanation} В демо письма не отправляются.</span>}
          {list.localOnly && <span>Изменения сохранятся только до перезагрузки страницы.</span>}
        </>
      )}
    </div>
  )
}

export function WaitlistPanel({ list, lines }: { list: Waitlist; lines: Line[] }) {
  const saved = lines.filter((line) => list.ids.has(line.id))
  return (
    <>
      {saved.length ? (
        <>
          <p>{explanation} Товары из листа ожидания не входят в счёт.</p>
          <ul className="saved-items">
            {saved.map((line) => (
              <li key={line.id}>
                <span>
                  {line.clientName}
                  <small>
                    {line.quantity} {line.unit}
                  </small>
                </span>
                <button
                  className="icon-btn"
                  aria-label={`Удалить из листа ожидания — ${line.clientName}`}
                  onClick={() => list.toggle(line.id)}
                >
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          Лист ожидания пуст. Когда подбор завершится, в строке недоступного товара можно будет нажать
          «Сообщить о поступлении».
        </p>
      )}
      <p className="demo-note">
        Демо. Письма не отправляются.{' '}
        {list.localOnly
          ? 'Изменения сохранятся только до перезагрузки страницы.'
          : 'Список хранится в этом браузере.'}
      </p>
    </>
  )
}
