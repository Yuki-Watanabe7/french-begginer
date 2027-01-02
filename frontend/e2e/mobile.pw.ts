import { expect, test, type Page } from '@playwright/test'
import { EMPTY_SOURCE_LEARNING_SUMMARY } from '../src/test/sourceLearningSummaryFixtures'
import { EMPTY_REVIEW_QUEUE } from '../src/test/reviewQueueFixtures'
import { todayPlanFixture } from '../src/test/todayPlanFixtures'

test('フル機能版の起動先・名称・アイコン', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
  await expect(page).toHaveTitle('フランス語練習')
  const link = async (rel: string) => {
    const href = await page.locator(`link[rel="${rel}"]`).getAttribute('href')
    if (!href) throw new Error(`link[rel="${rel}"] の href がありません`)
    return href
  }
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'フランス語練習')
  const response = await page.request.get(await link('manifest'))
  expect(response.ok()).toBe(true)
  const manifest = await response.json()
  expect(manifest).toMatchObject({
    short_name: 'フランス語練習', start_url: '/', scope: '/', display: 'standalone',
  })
  const icons = [
    { src: await link('apple-touch-icon'), size: 180 },
    { src: await link('icon'), size: 32 },
    { src: '/icon-192.png', size: 192 },
    { src: '/icon-512.png', size: 512 },
  ]
  for (const { src, size } of icons) {
    if (size >= 192) {
      expect(manifest.icons).toContainEqual({ src, sizes: `${size}x${size}`, type: 'image/png' })
    }
    const dimensions = await page.evaluate(async url => {
      const image = new Image()
      image.src = url
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    }, src)
    expect(dimensions).toEqual([size, size])
  }
})

async function checkLayout(page: Page) {
  const problems = await page.evaluate(() => {
    const issues: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('body, main, header, main *, header *')) {
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height) continue
      const label = el.tagName + ' ' + el.innerText?.slice(0, 15)
      if (box.left < -1 || box.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1) {
        issues.push('横幅: ' + label)
      }
      if (el.matches('button, label:has(input[type=radio])') && (box.height < 44 || box.width < 44)) {
        issues.push('タップ領域: ' + label)
      }
    }
    return issues
  })
  expect(problems).toEqual([])
}

const source = {
  id: 'example', title: 'Cours' + 'abc'.repeat(40), source_type: 'manual_text',
  language: 'fr', created_at: '2026-08-23T14:00:00Z', content_preview: 'En classe',
}
const noun = { noun: 'bibliothèque', meaning_ja: '図書館', article_indefinite: 'une' }
const verb = { verb: 'commencer', tense: 'présent', pronoun: 'nous' }

test('共有されたモードのリンクから、ブラウザの履歴がなくてもホームに戻れる', async ({ page }) => {
  await page.goto('/#verb')
  await expect(page.getByText('全動詞', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'ホーム' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByText('練習モードを選択')).toBeVisible()
})

for (const width of [320, 375, 390, 430, 1280]) {
  test(`${width}px で各モードから学習・教材追加画面へ移動して戻れる`, async ({ browser }) => {
    const mobile = width < 500
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 700 : 900 }, isMobile: mobile, hasTouch: mobile,
    })
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname
      const responses: Record<string, unknown> = {
        '/api/questions/session': Array(5).fill(verb),
        '/api/answers/check': { correct: false, expected: 'commençons', given: 'commencons' },
        '/api/nouns/session': Array(5).fill(noun),
        '/api/nouns/article/session': Array(5).fill(noun),
        '/api/tutor/sources': [source],
        '/api/tutor/sources/example': { ...source, content: 'Bonjour !', metadata: {} },
        '/api/tutor/sources/example/candidates': [],
        '/api/tutor/sources/example/learning-summary': { ...EMPTY_SOURCE_LEARNING_SUMMARY, source_id: source.id },
        '/api/tutor/today': todayPlanFixture({ review_count: 1, new_count: 1 }),
        '/api/tutor/reviews/queue': EMPTY_REVIEW_QUEUE,
      }
      if (!(path in responses)) throw new Error('未定義のテスト用 API: ' + path)
      return route.fulfill({ json: responses[path] })
    })
    await page.goto('/')
    expect(await page.evaluate(() => window.innerWidth)).toBe(width)
    const open = async (text: string) => {
      const target = page.getByText(text, { exact: true })
      await target.waitFor()
      await checkLayout(page)
      if (mobile) await target.tap()
      else await target.click()
    }
    await open('動詞活用練習')
    await open('次へ →')
    await open('戻る')
    await open('次へ →')
    await open('5問')
    await expect(page.getByText(verb.verb)).toBeVisible()
    await page.getByRole('textbox').fill('commencons')
    await open('判定する')
    await expect(page.getByText('commençons', { exact: true })).toBeVisible()
    if (width === 320) {
      for (let i = 1; i < 5; i++) {
        await open('次の問題 →')
        await page.getByRole('textbox').fill('commencons')
        await open('判定する')
      }
      await open('復習へ →')
      await page.route('**/api/answers/check', route =>
        route.fulfill({ json: { correct: true, expected: 'commençons', given: 'commençons' } }),
      )
      await page.getByRole('textbox').fill('commençons')
      await open('判定する')
      await open('結果を見る →')
      await expect(page.getByRole('table')).toBeVisible()
    }
    await open('ホーム')
    for (const mode of ['名詞の性クイズ', '冠詞付き名詞']) {
      await open(mode)
      await open('全名詞')
      await open('5問')
      await expect(page.getByText(noun.meaning_ja)).toBeVisible()
      await open('ホーム')
    }
    await open('自分の教材')
    await open(source.title)
    await expect(page.getByText('Bonjour !', { exact: true })).toBeVisible()
    await open('一覧に戻る')
    await open('教材を追加')
    await page.locator('textarea').first().fill('Bonjour !')
    await open('一覧に戻る')
    await page.reload()
    await expect(page.getByText(source.title)).toBeVisible()
    await checkLayout(page)
    await page.goBack()
    await expect(page.getByText('練習モードを選択')).toBeVisible()
    await checkLayout(page)
    await page.context().close()
  })
}
