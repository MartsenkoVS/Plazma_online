import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Заявка №853933' })).toBeVisible()
})

test('сумма счёта не зависит от поиска и фильтра', async ({ page }) => {
  const rows = page.locator('tbody tr')
  const amount = page.locator('.amount')
  await expect(rows).toHaveCount(10)
  await expect(amount).toHaveText('131 786 ₽')
  await expect(page.locator('.invoice .badge')).toHaveText('Не оплачен')
  await page.getByRole('button', { name: 'Показать товары в подборе' }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Тройник DN160/110 45°')
  await expect(rows).toContainText('Цена и срок уточняются')
  await expect(rows).not.toContainText('₽')
  await expect(page.locator('.total')).not.toContainText('₽')
  await page.getByRole('button', { name: 'Все 10' }).click()
  const input = page.getByRole('searchbox')
  await input.fill('demo008')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Труба DN160, 3 м')
  await expect(rows).toContainText('5–7 рабочих дней')
  await expect(page.locator('.total')).toContainText('48 700 ₽')
  await expect(amount).toHaveText('131 786 ₽')
  await input.fill('Нет такого товара')
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click()
  await expect(rows).toHaveCount(10)
})

test('кнопка скачивает точную копию учебного PDF', async ({ page }) => {
  const promise = page.waitForEvent('download')
  await page.getByRole('link', { name: /Скачать счёт/ }).click()
  const file = await promise
  expect(file.suggestedFilename()).toBe('invoice-demo.pdf')
  expect(await readFile(await file.path())).toEqual(await readFile('public/materials/invoice-demo.pdf'))
})

test('диалог реквизитов открывается с клавиатуры и возвращает фокус', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Реквизиты покупателя' })
  await expect(page.locator('main dl')).toHaveCount(0)
  await expect(button).toContainText('Реквизиты')
  await button.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('buyer@example.com')
  await expect(dialog).toContainText('0000000000')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(button).toBeFocused()
})

test('меняются этап, оплата, доступность счёта и состав', async ({ page }) => {
  const stages = page.getByRole('list', { name: /Этапы заявки/ })
  const buttons = stages.getByRole('button')
  await expect(buttons).toHaveCount(6)
  await expect(buttons.nth(2)).toContainText('Оплата счёта')
  await expect(buttons.nth(3)).toContainText('Проверка оплаты')
  const choose = async (label: string) => {
    const step = stages.getByRole('button', { name: label })
    await step.click()
    await expect(step).toHaveAttribute('aria-current', 'step')
    await expect(page.locator('#process-title')).toHaveText(label)
    await expect(page.locator('.overview')).not.toContainText('DN160')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await choose('Заявка принята')
  await expect(page.locator('tbody .pending')).toHaveCount(10)
  await expect(page.getByRole('link', { name: /Скачать счёт/ })).toHaveCount(0)
  await choose('Предложение готово')
  await expect(page.locator('tbody tr.excluded')).toHaveCount(1)
  await expect(page.locator('.invoice .badge')).toHaveText('Не оплачен')
  await choose('Предложение согласовано')
  await expect(page.locator('.invoice .badge')).toHaveText('На проверке')
  await choose('Готовим к отгрузке')
  await page.reload()
  await expect(page.locator('.invoice .badge')).toHaveText('Оплачен')
  await choose('Товары отгружены')
  await expect(page.locator('.timeline .done')).toHaveCount(5)
  await choose('Подбираем товары')
  await expect(page.locator('tbody .pending')).toHaveCount(1)
  await expect(page.locator('.timeline [aria-current]')).toHaveAccessibleName('Подбираем товары')
  await page.getByRole('button', { name: 'Документы' }).click()
  await expect(page.getByRole('dialog').getByRole('link')).toHaveAttribute(
    'download',
    'invoice-demo.pdf',
  )
})

test('без горизонтальной прокрутки, все иллюстрации загрузились', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready)
  await expect
    .poll(() =>
      page
        .locator('img')
        .evaluateAll((nodes) => nodes.every((img) => img.complete && img.naturalWidth > 0)),
    )
    .toBe(true)
  for (const width of [320, 360, 390, 580, 600, 768, 820, 921, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 840 })
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(scrollWidth, 'Ширина окна ' + width).toBeLessThanOrEqual(width)
    const buttonsFit = await page
      .locator('.timeline button')
      .evaluateAll((nodes) =>
        nodes.every((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight >= 44),
      )
    expect(buttonsFit, 'Размер кнопок этапов при ширине ' + width).toBe(true)
  }
})

test('покупатель проходит путь от частичного счёта до подтверждённого платежа', async ({ page }) => {
  const dialog = page.getByRole('dialog')
  const invoice = page.locator('#invoice')
  const pay = page.getByRole('button', { name: 'Оплатить по счёту' })
  const transfer = dialog.getByRole('button', { name: 'Смоделировать перевод' })
  await expect(pay).toHaveCount(0)
  await invoice.getByRole('button', { name: 'Как оплатить?' }).click()
  await expect(dialog).toContainText('Дождитесь подтверждения менеджера')
  await expect(transfer).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Посмотреть готовое предложение' }).click()
  await pay.click()
  await expect(dialog).toContainText('131 786 ₽')
  await expect(dialog).not.toContainText('DN160/110')
  await expect(dialog).toContainText('ООО Учебный покупатель')
  await expect(dialog).toContainText('Реального перевода и списания денег не будет')
  await dialog.locator('summary').click()
  await expect(dialog.locator('.bill-lines li')).toHaveCount(9)
  await expect(dialog.locator('.bill-lines')).not.toContainText('Тройник DN160/110')
  await page.keyboard.press('Escape')
  await expect(invoice.locator('.badge')).toHaveText('Не оплачен')
  await pay.click()
  await transfer.click()
  await expect(invoice.locator('.badge')).toHaveText('На проверке')
  await expect(pay).toHaveCount(0)
  await page.reload()
  await expect(invoice).toContainText('Повторно платить не нужно')
  await invoice.getByRole('button', { name: /Показать зачисление/ }).click()
  await expect(invoice.locator('.badge')).toHaveText('Оплачен')
  await expect(page.getByRole('heading', { name: 'Готовим к отгрузке' })).toBeVisible()
  await expect(pay).toHaveCount(0)
  await expect(invoice.getByRole('link')).toHaveAttribute('download', 'invoice-demo.pdf')
})

test('иллюстрация на каждом этапе уникальна и загружается на узком экране', async ({ page }) => {
  const positions = new Set<string>()
  for (const key of ['received', 'matching', 'offered', 'checking', 'packing', 'shipped']) {
    await page.goto('./?demo=' + key)
    const art = page.locator('.stage-art')
    await expect(art).toHaveAttribute('data-stage', key)
    await expect(art).toBeVisible()
    const position = await art.evaluate(async (element) => {
      const style = getComputedStyle(element)
      const image = new Image()
      image.src = style.backgroundImage.slice(5, -2)
      await image.decode()
      if (image.naturalWidth * 2 !== image.naturalHeight * 3)
        throw new Error('Неверные пропорции иллюстраций')
      return style.backgroundPosition
    })
    positions.add(position)
  }
  expect(positions.size).toBe(6)
})

test('после фильтра можно вернуться к счёту и восстановить список', async ({ page }) => {
  await expect(page.locator('.shipping-summary')).toContainText('2–3 рабочих дня · 7 позиций')
  await expect(page.locator('.shipping-summary')).toContainText('5–7 рабочих дней · 2 позиции')
  await page.getByRole('searchbox').fill('demo008')
  await expect(page.locator('.total')).toContainText('48 700 ₽')
  await page.getByRole('button', { name: /К счёту на 131\s786/ }).click()
  await expect(page.locator('#invoice')).toBeFocused()
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
  await page.getByRole('button', { name: 'Показать все' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(10)
  await expect(page.getByRole('searchbox')).toHaveValue('')
})

test('лист ожидания доступен после отгрузки и перезагрузки, не меняет счёт и позволяет отписаться', async ({
  page,
}) => {
  const list = page.getByRole('button', { name: /^Лист ожидания/ })
  const add = page.getByRole('button', { name: /Сообщить о поступлении/ })
  const stages = page.locator('.timeline')
  const offered = stages.getByRole('button', { name: /Предложение готово/ })
  await expect(add).toHaveCount(0)
  await expect(list).toContainText('0')
  await offered.focus()
  await page.keyboard.press('Enter')
  await expect(offered).toBeFocused()
  await expect(page.locator('.story')).toContainText('В счёте 9 из 10')
  const row = page.locator('tbody tr.excluded')
  const active = page.getByRole('button', { name: 'Все 10' })
  await expect(row).toHaveCSS(
    'background-color',
    await active.evaluate((el) => getComputedStyle(el).backgroundColor),
  )
  await expect(row).toContainText('Не входит в счёт')
  await page.getByRole('button', { name: 'Нет в наличии · 1' }).click()
  await expect(page.getByRole('button', { name: 'Не включены 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await add.click()
  await expect(page.locator('.wait-notice')).toContainText('Когда товар появится в наличии')
  await expect(page.locator('.wait-notice')).toContainText('buyer@example.com')
  await expect(page.locator('.wait-notice')).toContainText('письма не отправляются')
  await expect(row).toContainText('В листе ожидания')
  await expect(list).toContainText('1')
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
  await stages.getByRole('button', { name: /Товары отгружены/ }).click()
  await expect(row).toContainText('В листе ожидания')
  await page.reload()
  await expect(list).toContainText('1')
  await page.getByRole('button', { name: 'Подобраны 9' }).click()
  await expect(row).toHaveCount(0)
  await list.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Тройник DN160/110')
  await expect(dialog).toContainText('4 шт.')
  await dialog.getByRole('button', { name: /Удалить из листа ожидания/ }).click()
  await expect(dialog).toContainText('Лист ожидания пуст')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(list).toContainText('0')
  await expect(add).toBeVisible()
  await expect(page.locator('.amount')).toHaveText('131 786 ₽')
})

test('если хранение в браузере заблокировано, лист доступен в пределах страницы', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new Error('Storage disabled')
      },
    })
  })
  await page.goto('./?demo=offered')
  await page.getByRole('button', { name: /Сообщить о поступлении/ }).click()
  await expect(page.locator('.wait-notice')).toContainText('до перезагрузки страницы')
  await page
    .locator('.timeline')
    .getByRole('button', { name: /Готовим к отгрузке/ })
    .click()
  await page
    .locator('tbody')
    .getByRole('button', { name: /Удалить из листа ожидания/ })
    .click()
  await expect(page.locator('.waitlist-btn')).toContainText('0')
})
