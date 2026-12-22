import { useEffect, useRef, useState, type ReactNode } from 'react'
import { order } from '../model'

type SymbolId =
  | 'list'
  | 'file'
  | 'building'
  | 'down'
  | 'bell'
  | 'copy'
  | 'arrow'
  | 'check'
  | 'download'
  | 'clock'
  | 'search'
  | 'close'
  | 'truck'

export function Icon({ name }: { name: SymbolId }) {
  return (
    <svg aria-hidden="true" className={`icon-${name}`}>
      <use href={`#${name}`} />
    </svg>
  )
}

export function CopyNumber() {
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 2600)
    return () => clearTimeout(id)
  }, [notice])
  async function copy() {
    try {
      await navigator.clipboard.writeText(order.number)
      setNotice('Номер заявки скопирован')
    } catch {
      const selection = window.getSelection()
      const range = document.createRange()
      range.selectNodeContents(document.getElementById('number')!)
      selection?.removeAllRanges()
      selection?.addRange(range)
      setNotice('Номер выделен. Скопируйте его вручную.')
    }
  }
  return (
    <>
      <button
        className="icon-btn copy-number"
        title="Скопировать номер заявки"
        aria-label="Скопировать номер заявки"
        onClick={copy}
      >
        <Icon name="copy" />
      </button>
      <div role="status" className="notice">
        {notice}
      </div>
    </>
  )
}

export function Requisites() {
  const payer = order.payer
  const fields = [
    ['Организация', payer.name],
    ['ИНН', payer.inn],
    ['КПП', payer.kpp],
    ['Адрес', payer.address],
    ['Электронная почта', payer.email],
  ] as const
  return (
    <dl>
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="modal-body">
        <div className="dialog-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" onClick={close} aria-label="Закрыть">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
