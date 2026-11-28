import type { ProductInfo } from '../types'
import { ApiError } from './providers'

/**
 * 상품 페이지 → 상품명·가격·핵심 특징 추출.
 * 쿠팡·네이버 쇼핑 같은 페이지는 브라우저에서 바로 못 읽고(CORS·봇 차단),
 * r.jina.ai 리더 프록시로 텍스트를 받아 온 뒤 규칙으로 뽑는다.
 * 뽑지 못한 값은 비워 두고, 화면에서 직접 입력으로 채우게 한다.
 */

export interface ProductFetchResult {
  info: ProductInfo
  /** 일부만 가져왔을 때 사용자에게 보여 줄 안내 */
  note?: string
}

const FETCH_TIMEOUT_MS = 25_000

/** 상품과 무관한 페이지 잡음(배송·결제·리뷰 안내 등) */
const NOISE = [
  '배송',
  '무료배송',
  '도착',
  '교환',
  '반품',
  '환불',
  '쿠폰',
  '적립',
  '카드',
  '할인',
  '이벤트',
  '리뷰',
  '평점',
  '별점',
  '후기',
  '옵션',
  '수량',
  '장바구니',
  '바로구매',
  '찜',
  '문의',
  '판매자',
  '광고',
  '추천',
  '순위',
  '구매',
  '결제',
  '회원',
  '로그인',
  '다운로드',
  '공유',
  '신고',
  '검색',
  '카테고리',
  '전체보기',
  '더보기',
  '알림',
  '날씨',
  '게임',
  '새 창',
  '새창',
  '이미지',
  '로그아웃',
  ' 바로가기',
  '고객센터',
  '상품번호',
  '제조일자',
  '출시일자',
  '출시년도',
  '원산지',
  '인증정보',
  '보증서',
  '네이버',
  'MYBOX',
  '뉴스',
  '스토어',
  '배너',
  '쇼핑',
  '페이',
  '브랜드',
  '관심고객',
  '도움말',
  '모델명',
  '품번',
  '추가 구성',
]

const SITE_NAME = /(?:쿠팡|Coupang|네이버|NAVER|스마트스토어|G마켓|11번가|SSG|롯데온|올리브영|무신사|오늘의집|이마트|홈플러스|알리익스프레스|AliExpress|아마존|Amazon)/i

const BLOCK_MARKERS: RegExp[] = [
  /access\s*denied/i,
  /captcha/i,
  /자동\s*입력\s*방지/i,
  /로봇이\s*아닙니다/i,
  /비정상적인\s*(?:접근|요청)/i,
  /잠시\s*후\s*다시\s*시도/i,
  /403\s*forbidden/i,
  /warning:\s*target url returned error/i,
  /\b40[34]\b[^\n]{0,20}(?:forbidden|not found)/i,
  /사용권한이\s*(?:없|제한)/,
  /권한이\s*없는\s*페이지/,
  /service\s*(?:temporarily\s*)?unavailable/i,
  /페이지를\s*찾을\s*수\s*없/,
  /상품을\s*찾을\s*수\s*없/,
]

/** 정가·원가 대신 실제 판매가를 고르기 위한 맥락 단어 */
const SALE_PRICE_CONTEXT = /(?:판매가|상품\s*가격|할인가|할인\s*가격|최저가|현재가|구독가|판매\s*가격|상품가)/
const ORIGINAL_PRICE_CONTEXT = /(?:할인\s*전|정가|소비자가|원가|정상가)/
const OTHER_AMOUNT_CONTEXT = /(?:적립|배송비|무이자|개월|쿠폰|카드|포인트)/

/** 스펙 표에서 특징으로 쓸 만한 항목 */
const SPEC_KEY =
  /^(?:유무선(?:\s*여부)?|사용\s*시간|소비\s*전력|무게|용량|배터리(?:\s*탈착)?|충전(?:\s*시간)?|모터(?:\s*종류)?|필터|소음|크기|재질|구성|색상|전압|출력|흡입력|방수|타입|종류|형태|거치대(?:\s*종류)?|먼지통(?:\s*분리)?|LED\s*라이트(?:\s*여부)?|틈새\s*헤드)$/


function squish(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function stripMarkdown(line: string): string {
  return squish(
    line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s*/, '')
      .replace(/[*_`>]/g, ''),
  )
}

function cleanName(raw: string): string {
  let name = stripMarkdown(raw)
  name = name.replace(/^\[[^\]]{0,24}\]\s*/, (match) =>
    /무료배송|특가|당일|세일|할인|이벤트|쿠폰|핫딜/.test(match) ? '' : match,
  )
  name = name.replace(/\s*[|｜]\s*[^|｜]{0,24}$/u, (match) => (SITE_NAME.test(match) ? '' : match))
  name = name.replace(/\s+[-–—]\s+[^-–—]{0,20}$/u, (match) => (SITE_NAME.test(match) ? '' : match))
  name = name.replace(/\s*[:：]\s*([^:：]{1,24})$/u, (match, suffix: string) => {
    const head = name.slice(0, Math.max(0, name.length - match.length))
    const drop =
      SITE_NAME.test(suffix) ||
      /브랜드|스토어|공식|몰/.test(suffix) ||
      (suffix.trim().length >= 2 && head.replace(/\s+/g, '').startsWith(suffix.replace(/\s+/g, '')))
    return drop ? '' : match
  })
  name = name.replace(/^(?:상품명|상품 이름|제목)\s*[:：]\s*/i, '')
  return squish(name).slice(0, 90)
}

function isNoise(line: string): boolean {
  if (line.replace(/[\s\d,원%~+()\-]/g, '').length < 4) return true
  if (/\[x\]/i.test(line)) return true
  const core = line.replace(/^[\s\-–—•*·▪◦]+/, '')
  if (/^[\[【]|^https?:/i.test(core)) return true
  if (/\p{Extended_Pictographic}/u.test(line)) return true
  if (/하위\s*메뉴|기획전|이달의|혜택|특가|세일|배너|프로모션|브랜드관|카테고리/.test(line)) return true
  if (/\+\s*[\d,]+\s*원/.test(line)) return true // 옵션 추가금
  if (!/\s/.test(line) && line.length <= 12) return true // 카테고리 라벨 한 단어
  return NOISE.some((word) => line.includes(word))
}

/** 상품 설명처럼 보이는 줄만 남긴다. (메뉴·배너 문구 걷어내기) */
function looksLikeFeature(line: string): boolean {
  if (/\d/.test(line)) return true
  return /(해요|합니다|됩니다|돼요|가능|지원|편해|좋아|줄어|없어|있어|없음|있음|분리|자동|무선|경량|슬림|저소음|간편|포함|겸용|전용)/.test(
    line,
  )
}

/** "29,900원" 형태로 맞춘 가격 문자열 */
function normalizeWon(value: number): string {
  return `${value.toLocaleString('ko-KR')}원`
}

function pickPrice(text: string): string {
  const hits: { value: number; index: number; score: number }[] = []
  const wonPattern = /([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,9})\s*원/g
  let match: RegExpExecArray | null
  while ((match = wonPattern.exec(text))) {
    const value = Number(match[1].replace(/,/g, ''))
    if (!Number.isFinite(value) || value < 1000 || value > 200_000_000) continue
    const before = text.slice(Math.max(0, match.index - 30), match.index)
    const lineStart = text.lastIndexOf('\n', match.index) + 1
    const line = text.slice(lineStart, match.index + match[0].length)
    let score = 0
    if (SALE_PRICE_CONTEXT.test(before)) score += 5
    else if (before.includes('가격')) score += 2
    if (ORIGINAL_PRICE_CONTEXT.test(before)) score -= 6
    if (OTHER_AMOUNT_CONTEXT.test(before)) score -= 6
    if (line.includes('~~')) score -= 8
    hits.push({ value, index: match.index, score })
  }

  if (hits.length) {
    hits.sort((a, b) => b.score - a.score || a.index - b.index)
    return normalizeWon(hits[0].value)
  }

  const dollar = /\$\s?([0-9][0-9,]*\.?[0-9]{0,2})/.exec(text)
  if (dollar) return `$${dollar[1]}`
  return ''
}

function pickFeatures(text: string, productName = ''): string {
  const unique: string[] = []
  const seen = new Set<string>()
  const nameKey = productName.replace(/\s+/g, '')
  const push = (line: string) => {
    const clean = stripMarkdown(line).replace(/[.!?。]+$/, '').trim()
    if (clean.length < 5) return
    // 상품명 자체(모델명·옵션 이름)는 특징이 아니다.
    const cleanKey = clean.replace(/\s+/g, '')
    if (nameKey && cleanKey.length <= 30 && (nameKey.includes(cleanKey) || cleanKey === nameKey)) return
    const key = clean.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 24)
    if (!key || seen.has(key)) return
    seen.add(key)
    unique.push(clean.slice(0, 80))
  }

  // 1) 스펙 표: "유무선 여부: 무선", "소비전력: 520W"
  const specPattern = /^\s*(?:[-•*·▪◦]\s*)?([가-힣A-Za-z][가-힣A-Za-z\s]{1,12})\s*[:：]\s*(.{1,40})$/gm
  for (const m of text.matchAll(specPattern)) {
    const key = squish(m[1])
    const value = squish(m[2])
    if (!SPEC_KEY.test(key) || !value || isNoise(`${key} ${value}`)) continue
    push(`${key} ${value}`)
    if (unique.length >= 4) break
  }

  // 2) 불릿 줄
  if (unique.length < 4) {
    const bullets = [...text.matchAll(/^\s*(?:[-•*·▪◦]|\d{1,2}[.)])\s+(.{6,140})$/gm)]
      .map((m) => stripMarkdown(m[1]))
      .filter(
        (line) =>
          line.length >= 6 &&
          /[가-힣]/.test(line) && // 한글 없는 UI 문구·플레이어 설정값 제외
          !isNoise(line) &&
          looksLikeFeature(line),
      )
    for (const line of bullets) {
      push(line)
      if (unique.length >= 4) break
    }
  }

  return unique.join('\n')
}

function looksBlocked(text: string): boolean {
  if (text.replace(/\s+/g, '').length < 120) return true
  const head = text.slice(0, 1200)
  return BLOCK_MARKERS.some((marker) => marker.test(head))
}

/** r.jina.ai가 돌려준 텍스트에서 상품 정보를 뽑는다. (테스트에서 직접 호출) */
export function parseProductText(rawText: string, url: string): ProductInfo {
  const text = rawText.replace(/\r\n/g, '\n')
  if (looksBlocked(text)) {
    throw new ApiError('상품 페이지가 자동 수집을 막고 있어요. 아래에 상품명·가격을 직접 적어 주세요.', 'blocked')
  }

  const titleLine = /^Title:\s*(.+)$/im.exec(text)?.[1] ?? ''
  const heading = /^#{1,3}\s+(.+)$/m.exec(text)?.[1] ?? ''
  const firstLine =
    text
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line && !/^(?:Title|URL Source|Published Time|Markdown Content):/i.test(line) && !/^https?:\/\//i.test(line) && !line.startsWith('![')) ?? ''

  const name = cleanName(titleLine || heading || firstLine)
  const price = pickPrice(text)
  const features = pickFeatures(text, name)

  if (!name || (SITE_NAME.test(name) && name.length <= 12 && !price && !features)) {
    throw new ApiError('상품 정보를 읽지 못했어요. 아래에 상품명·가격을 직접 적어 주세요.', 'unknown')
  }

  return { url, name, price, features }
}

async function readViaReader(url: string): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`https://r.jina.ai/${url}`, {
      headers: { Accept: 'text/plain', 'X-Return-Format': 'markdown' },
      signal: controller.signal,
    })
    if (res.status === 429) {
      throw new ApiError('링크 수집 요청이 잠시 몰렸어요(요청 한도). 조금 뒤 다시 시도하거나, 아래에 직접 적어 주세요.', 'quota')
    }
    if (!res.ok) {
      throw new ApiError('상품 페이지를 열지 못했어요. 쿠팡·네이버는 봇 차단이 잦아요. 아래에 직접 적어 주세요.', 'network')
    }
    return await res.text()
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('상품 페이지 응답이 너무 늦어요. 아래에 직접 적어 주세요.', 'network')
    }
    throw new ApiError('상품 페이지에 연결하지 못했어요. 아래에 직접 적어 주세요.', 'network')
  } finally {
    clearTimeout(timer)
  }
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

export async function fetchProductInfo(rawUrl: string): Promise<ProductFetchResult> {
  const url = rawUrl.trim()
  if (!url) throw new ApiError('상품 링크를 넣어 주세요.', 'unknown')
  if (!/^https?:\/\//i.test(url)) throw new ApiError('http로 시작하는 상품 주소를 넣어 주세요.', 'unknown')

  const text = await readViaReader(url)
  let info: ProductInfo
  try {
    info = parseProductText(text, url)
  } catch (err) {
    if (err instanceof ApiError && /coupang\.com$/i.test(safeHost(url))) {
      throw new ApiError('쿠팡은 외부에서 상품 페이지 읽기를 막고 있어요. 링크 대신 아래에 상품명·가격·특징을 적어 주세요.', 'blocked')
    }
    throw err
  }

  const missing: string[] = []
  if (!info.price) missing.push('가격')
  if (!info.features) missing.push('핵심 특징')

  return {
    info,
    note: missing.length
      ? `${missing.join('·')} 항목은 자동으로 찾지 못했어요. 직접 채워 주세요.`
      : '가져온 정보가 맞는지 확인하고, 필요하면 고쳐 주세요.',
  }
}

/** 핵심 특징 입력값을 한 줄씩 배열로 */
export function productFeatureLines(product?: ProductInfo | null): string[] {
  if (!product?.features) return []
  return product.features
    .split('\n')
    .map((line) => squish(line.replace(/^[-•*·]\s*/, '')))
    .filter(Boolean)
}

export function isProductReady(product?: ProductInfo | null): boolean {
  return Boolean(product?.name.trim() || productFeatureLines(product).length)
}

/** 대본 프롬프트·상품명 자리에 쓰는 한 줄 요약 */
export function productHeadline(product: ProductInfo): string {
  const name = squish(product.name)
  if (name) return name
  return productFeatureLines(product)[0]?.slice(0, 40) || '이 상품'
}
