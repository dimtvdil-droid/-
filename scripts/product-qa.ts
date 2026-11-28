/**
 * 상품 리뷰 모드 QA (개발용): 링크 수집 텍스트 파싱 + 데모 상품 대본을 검사한다.
 *   npx tsx scripts/product-qa.ts
 */
import { demoDraft } from '../src/lib/demo'
import { parseProductText } from '../src/lib/product'
import type { ScriptRequest } from '../src/types'

const checks: [string, boolean][] = []

const coupang = `Title: 삼성전자 비스포크 무선청소기 VS20A9572PD | 쿠팡

URL Source: https://www.coupang.com/vp/products/123456

Markdown Content:
삼성전자 비스포크 무선청소기

판매가 599,000원
정가 749,000원
무료배송

- 220W 강력 흡입력으로 카펫 속 먼지까지 잡아요
- 1.9kg 경량 설계라 한 손으로도 청소가 편해요
- 먼지통 자동 비움이라 손댈 일이 거의 없어요
- 배송비 무료`
const parsed1 = parseProductText(coupang, 'https://www.coupang.com/vp/products/123456')
checks.push(['쿠팡 상품명에서 사이트명 제거', parsed1.name === '삼성전자 비스포크 무선청소기 VS20A9572PD'])
checks.push(['쿠팡 판매가 추출', parsed1.price === '599,000원'])
checks.push(['쿠팡 특징 3개 이상', parsed1.features.split('\n').length >= 3])
checks.push(['배송 문구는 특징에서 제외', !parsed1.features.includes('배송')])

const naver = `Title: [무료배송] 접이식 빨래건조대 대형 - 네이버 스마트스토어

URL Source: https://smartstore.naver.com/example/products/987

Markdown Content:
정가 45,000원
할인가 29,900원

- 3단 높이 조절로 원룸에도 딱 맞아요
- 접으면 10cm 두께로 좁은 틈에 들어가요`
const parsed2 = parseProductText(naver, 'https://smartstore.naver.com/example/products/987')
checks.push(['네이버 상품명 정리', parsed2.name === '접이식 빨래건조대 대형'])
checks.push(['네이버 할인가 추출', parsed2.price === '29,900원'])
checks.push(['네이버 특징 추출', parsed2.features.split('\n').length === 2])

let blocked = false
try {
  parseProductText('Title: Access Denied\n\nURL Source: https://www.coupang.com\n\nMarkdown Content:\nAccess Denied. You do not have permission.', 'https://www.coupang.com/x')
} catch {
  blocked = true
}
checks.push(['봇 차단 페이지는 오류로 처리', blocked])

const base: ScriptRequest = {
  mode: 'product',
  topic: '',
  target: '20~30대 1인 가구',
  tone: '리뷰',
  blogText: '',
  product: parsed1,
  sceneCount: 6,
  targetSeconds: 40,
  style: 'slides',
}
const draft = demoDraft(base)
checks.push(['데모 상품 대본 5~7장면', draft.scenes.length >= 5 && draft.scenes.length <= 7])
checks.push(['첫 장면 훅 3~5초', draft.scenes[0].duration >= 3 && draft.scenes[0].duration <= 5])
checks.push(['첫 장면에 상품명', draft.scenes[0].narration.includes('무선청소기')])
checks.push(['아쉬운 점 장면 있음', draft.scenes.some((s) => s.subtitle.includes('아쉬운'))])
checks.push(['마지막 장면이 CTA', draft.scenes[draft.scenes.length - 1].narration.includes('저장')])
checks.push(['가격이 아쉬운 점에 반영', draft.scenes.some((s) => s.narration.includes('599,000원'))])
checks.push(['특징이 장면에 반영', draft.scenes.some((s) => s.narration.includes('220W'))])
checks.push(['제목에 상품명', draft.title.includes('무선청소기')])

const noFeatures = demoDraft({ ...base, product: { url: '', name: '휴대용 선풍기', price: '', features: '' } })
checks.push(['특징 없이도 5장면 이상', noFeatures.scenes.length >= 5])
checks.push(['특징 없으면 일반 장점 사용', noFeatures.scenes.some((s) => s.subtitle.includes('무게') || s.narration.includes('조작'))])
checks.push(['가격 없으면 가격 언급 안 함', noFeatures.scenes.every((s) => !s.narration.includes('원,'))])

const many = demoDraft({ ...base, sceneCount: 7, product: { url: '', name: '공기청정기', price: '199,000원', features: 'a특징 하나입니다\nb특징 둘입니다\nc특징 셋입니다\nd특징 넷입니다' } })
checks.push(['7장면 요청 시 7장면 이하', many.scenes.length <= 7])
checks.push(['특징은 최대 3개 반영', many.scenes.filter((s) => /특징 [하둘셋]/u.test(s.narration)).length === 3])

let failed = 0
for (const [name, ok] of checks) {
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
}
if (failed) {
  console.log(JSON.stringify({ parsed1, draft: draft.scenes.map((s) => [s.subtitle, s.narration]) }, null, 2))
}
process.exit(failed ? 1 : 0)
