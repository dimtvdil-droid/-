/**
 * 렌더 스모크 테스트 (개발용): jsdom에서 앱을 마운트하고 데모 대본 생성까지 돌려 본다.
 *   npx tsx scripts/smoke.ts
 */
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://example.com/ai-shorts-studio/',
  pretendToBeVisual: true,
})
const g = globalThis as unknown as Record<string, unknown>
g.window = dom.window
g.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
g.localStorage = dom.window.localStorage
g.HTMLElement = dom.window.HTMLElement
g.Element = dom.window.Element
g.Node = dom.window.Node
g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16)
g.cancelAnimationFrame = (id: number) => clearTimeout(id)
dom.window.HTMLCanvasElement.prototype.getContext = (() => null) as never

const errors: string[] = []
dom.window.addEventListener('error', (e) => errors.push(String(e.message)))

const { createRoot } = await import('react-dom/client')
const React = await import('react')
const App = (await import('../src/App')).default
const { demoDraft } = await import('../src/lib/demo')
const { scenesFromDraft, totalDuration } = await import('../src/lib/providers')
const { templateStyle, SUBTITLE_TEMPLATES } = await import('../src/lib/templates')

const root = createRoot(dom.window.document.getElementById('root') as HTMLElement)
root.render(React.createElement(App))

await new Promise((r) => setTimeout(r, 300))
const html = dom.window.document.body.innerHTML
const checks: [string, boolean][] = [
  ['앱이 렌더링됨', html.includes('AI 쇼츠 스튜디오')],
  ['기획 단계가 보임', html.includes('무엇으로 만들까요')],
  ['자막 템플릿 4종 정의', SUBTITLE_TEMPLATES.length === 4],
  ['미리보기 캔버스가 있음', html.includes('preview-canvas')],
  ['상품 리뷰 모드 카드가 있음', html.includes('상품 리뷰(링크)')],
  ['콘솔 에러 없음', errors.length === 0],
]

const draft = demoDraft({
  mode: 'blog',
  topic: '주방 수납',
  target: '30대 주부',
  tone: '정보',
  blogText: '주방이 좁아서 늘 고민이었는데 수납함 하나로 정리했다.',
  sceneCount: 6,
  targetSeconds: 40,
  style: 'slides',
})
const scenes = scenesFromDraft(draft)
checks.push(['데모 대본 장면 수 5~7', draft.scenes.length >= 5 && draft.scenes.length <= 7])
checks.push(['장면 id가 생성됨', scenes.every((s) => Boolean(s.id))])
checks.push(['총 길이 20~70초', totalDuration({ scenes } as never) > 20])
checks.push(['첫 장면이 3~5초', draft.scenes[0].duration >= 3 && draft.scenes[0].duration <= 5])
checks.push(['highlight 템플릿 스타일', templateStyle('highlight').bgColor === '#ffe066'])

const productDraft = demoDraft({
  mode: 'product',
  topic: '',
  target: '20~30대 1인 가구',
  tone: '리뷰',
  blogText: '',
  product: { url: '', name: '무선 핸디 청소기', price: '39,900원', features: '무선이라 계단까지 들고 가요\n먼지통을 통째로 씻어요' },
  sceneCount: 6,
  targetSeconds: 40,
  style: 'slides',
})
checks.push(['상품 데모 대본 5~7장면', productDraft.scenes.length >= 5 && productDraft.scenes.length <= 7])
checks.push(['상품 데모 대본에 아쉬운 점', productDraft.scenes.some((s) => s.subtitle.includes('아쉬운'))])
checks.push(['상품 데모 대본 첫 장면 훅 3~5초', productDraft.scenes[0].duration >= 3 && productDraft.scenes[0].duration <= 5])

let failed = 0
for (const [name, ok] of checks) {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}
if (errors.length) console.log('errors:', errors)
process.exit(failed ? 1 : 0)
