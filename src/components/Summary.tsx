import { scenarioKeys, scenarios, type Scenario, type View, type Filter } from '../model'
import { Icon } from './Common'
import { Invoice } from './Payment'

function Timeline({ current, onSelect }: { current: Scenario; onSelect: (key: Scenario) => void }) {
  const step = scenarioKeys.indexOf(current)
  return (
    <div className="steps">
      <div className="step-heading">
        <strong>
          Этап {step + 1} из {scenarioKeys.length}
        </strong>
        <span>Демо · Нажмите на этап</span>
      </div>
      <ol className="timeline" aria-label="Этапы заявки в демо-режиме">
        {scenarioKeys.map((key, index) => {
          const done = index < step
          const active = key === current
          return (
            <li key={key} className={done ? 'done' : active ? 'current' : ''}>
              <button
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => onSelect(key)}
              >
                <span className="dot" aria-hidden="true">
                  {done ? <Icon name="check" /> : index + 1}
                </span>
                <span>
                  {done && <span className="sr-only">Пройдено. </span>}
                  {scenarios[key].title}
                  {key === 'offered' && <small>Оплата счёта</small>}
                  {key === 'checking' && <small>Проверка оплаты</small>}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function Summary({
  view,
  onSelect,
  onShow,
  onPayment,
  onSettle,
}: {
  view: View
  onSelect: (key: Scenario) => void
  onShow: (filter: Filter) => void
  onPayment: () => void
  onSettle: () => void
}) {
  return (
    <div className="overview">
      <section className="panel process" aria-labelledby="process-title">
        <div className="story" aria-live="polite" aria-atomic="true">
          <div className="stage-art" data-stage={view.key} aria-hidden="true" />
          <h2 id="process-title" tabIndex={-1}>
            {view.title}
          </h2>
          <p>
            {(view.key === 'matching' || (view.key === 'offered' && view.count > 0)) && (
              <>
                {view.key === 'matching' ? 'Подобрано' : 'В счёте'}{' '}
                <strong>
                  {view.count} из {view.lines.length}
                </strong>
                .{' '}
              </>
            )}
            {view.text}
          </p>
          <div className="story-actions">
            <button className="text-btn" onClick={() => onShow(view.filter)}>
              {view.link}
              <Icon name="arrow" />
            </button>
            {view.key === 'offered' && view.count > 0 && view.count < view.lines.length && (
              <button className="text-btn missing-link" onClick={() => onShow('excluded')}>
                Нет в наличии · {view.lines.length - view.count}
              </button>
            )}
          </div>
        </div>
        <Timeline current={view.key} onSelect={onSelect} />
      </section>
      <Invoice view={view} onPayment={onPayment} onSettle={onSettle} />
    </div>
  )
}
