import type { Draft, DraftScene, ScriptRequest, Tone } from '../types'
import { productFeatureLines, productHeadline } from './product'

function scene(subtitle: string, narration: string, visualPrompt: string, duration = 6): DraftScene {
  return { subtitle, narration, visualPrompt, duration }
}

const TONE_INTRO: Record<Tone, (topic: string) => string> = {
  정보: (t) => `${t}, 그냥 쓰면 반은 버리는 거예요. 딱 하나만 바꿔도 결과가 달라집니다.`,
  썰: (t) => `${t} 때문에 그날 밤 잠을 못 잤어요. 진짜 있었던 일입니다.`,
  리뷰: (t) => `${t}, 3주 써봤습니다. 결론부터 말하면 '사기 전에 확인할 것'이 있어요.`,
  이슈: (t) => `지금 ${t} 이야기로 난리인데, 정작 중요한 건 아무도 안 말해요.`,
}

const TONE_BODY: Record<Tone, DraftScene[]> = {
  정보: [
    scene('첫 번째, 순서', '첫 번째는 순서예요. 시작 전에 30초만 확인하면 됩니다.', 'close up of hands organizing a tidy white desk, morning light, shallow depth of field, vertical 9:16'),
    scene('두 번째, 양', '두 번째는 양. 많이가 아니라 딱 필요한 만큼만 쓰세요.', 'minimal flat lay of everyday items on a beige linen surface, soft shadows, vertical 9:16'),
    scene('세 번째, 타이밍', '세 번째는 타이밍이에요. 저녁보다 오전이 확실히 낫습니다.', 'sunlight hitting a kitchen counter at early morning, warm tones, vertical 9:16'),
    scene('결과는 이렇게 달라져요', '이 세 가지만 지켜도 체감이 바로 달라져요.', 'before and after comparison of an organized living room, bright clean interior, vertical 9:16'),
  ],
  썰: [
    scene('아무도 몰랐던 이유', '처음엔 저도 그냥 지나쳤어요. 그런데 두 번째에 이상한 걸 발견했습니다.', 'quiet late night street in seoul, neon reflections on wet asphalt, cinematic, vertical 9:16'),
    scene('그때 들은 한마디', '옆에서 듣던 사람이 한마디 던졌어요. "그거, 원래 그렇게 하는 거 아니에요."', 'two cups of coffee on a small cafe table by a rainy window, moody lighting, vertical 9:16'),
    scene('반전', '알고 보니 순서가 완전히 반대였습니다. 그날 이후로 다들 제 말을 듣더라고요.', 'close up portrait of a person surprised, soft rim light, dark background, vertical 9:16'),
  ],
  리뷰: [
    scene('좋았던 점', '가장 좋았던 건 손이 덜 간다는 점. 준비 시간이 절반으로 줄었어요.', 'product detail shot on a clean white surface, studio lighting, vertical 9:16'),
    scene('아쉬운 점', '아쉬운 건 소음. 밤에 쓰기엔 조금 부담스러워요.', 'dim room with a single lamp, quiet atmosphere, vertical 9:16'),
    scene('이런 분께', '정리 자주 포기하는 분, 바쁜데 깔끔은 포기 못 하는 분께 맞아요.', 'person relaxing in a tidy living room, warm afternoon light, vertical 9:16'),
  ],
  이슈: [
    scene('사람들이 반응한 이유', '댓글 수천 개가 달린 이유는 따로 있었어요. 다들 같은 부분을 지적했습니다.', 'crowd of people looking at phones in a city square, documentary style, vertical 9:16'),
    scene('정리하면', '지금까지 확인된 건 두 가지. 나머지는 아직 확인되지 않았어요.', 'abstract newsroom desk with papers and a coffee cup, cool blue light, vertical 9:16'),
  ],
}

const CTA: Record<Tone, DraftScene> = {
  정보: scene('저장해두고 하나씩 해보세요', '오늘 하나만 해보세요. 저장해두면 나중에 보기 좋아요.', 'hand tapping a phone screen, cozy interior background, warm light, vertical 9:16'),
  썰: scene('댓글로 알려주세요', '여러분은 어땠나요? 댓글로 알려주세요.', 'person writing a comment on a phone, soft evening light, vertical 9:16'),
  리뷰: scene('살까 말까 고민된다면', '고민된다면 저장. 다음 영상에서 비교해 드릴게요.', 'phone on a table with a shopping app open, natural light, vertical 9:16'),
  이슈: scene('계속 지켜볼게요', '새 소식 나오면 바로 알려드릴게요. 팔로우해두세요.', 'city skyline at dusk, long lens, vertical 9:16'),
}

function shortTopic(topic: string): string {
  const t = topic.trim().replace(/[.!?]$/, '')
  return t.length > 16 ? `${t.slice(0, 16)}…` : t || '이 주제'
}

/* ------------------------------ 상품 리뷰 ------------------------------ */

const PRODUCT_HERO_SHOTS = [
  'hero product shot on a clean minimal beige surface, soft studio lighting, shallow depth of field, vertical 9:16',
  'close up detail shot of a product in use on a bright kitchen counter, natural morning light, vertical 9:16',
  'hand holding a product against a soft neutral background, product photography, vertical 9:16',
  'product resting on a wooden table beside a cup of coffee, warm cozy light, vertical 9:16',
]

const FALLBACK_FEATURES = [
  '매일 쓰기 부담 없는 무게와 크기',
  '설명 없이도 바로 쓰는 단순한 조작',
  '관리와 보관이 번거롭지 않은 구성',
]

function speakable(line: string, max = 30): string {
  const clean = line.replace(/\s+/g, ' ').replace(/[.!?]+$/, '').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}

function demoProductDraft(req: ScriptRequest): Draft {
  const product = req.product
  const name = shortTopic(productHeadline(product ?? { url: '', name: req.topic, price: '', features: '' }))
  const price = product?.price.trim() ?? ''
  const features = productFeatureLines(product).slice(0, 3)
  const featureList = features.length ? features : FALLBACK_FEATURES.slice(0, 3)
  const target = req.target.trim() || '매일 쓰는 물건을 바꾸려는 분'

  const hookName = name.length > 16 ? name : `${name},`
  const scenes: DraftScene[] = [
    scene(
      '사기 전에 3초',
      `${hookName} 사기 전에 3초만 보세요.`,
      PRODUCT_HERO_SHOTS[0],
      4,
    ),
    ...featureList.map((feature, i) =>
      scene(
        speakable(feature, 16),
        `${['첫째', '둘째', '셋째'][i] ?? '그리고'}, ${speakable(feature, 28)}. 이건 써 보면 차이가 보여요.`,
        PRODUCT_HERO_SHOTS[(i + 1) % PRODUCT_HERO_SHOTS.length],
        6,
      ),
    ),
    scene(
      '아쉬운 점 한 가지',
      price
        ? `${price}, 이 가격이면 부담스러울 수 있어요. 급하지 않으면 할인 때를 노리세요.`
        : '아쉬운 점도 있어요. 설명만 보고 고르면 실망할 수 있으니 후기를 꼭 보세요.',
      'dim room with a single warm lamp, product on the table, quiet honest mood, vertical 9:16',
      5,
    ),
    scene(
      '이런 분께 맞아요',
      `이런 분께 맞아요. ${speakable(target, 24)}.`,
      'person using the product in a tidy living room, warm afternoon light, vertical 9:16',
      5,
    ),
    scene(
      '고민되면 저장',
      '살까 말까 고민된다면 저장. 가격 변동은 댓글로 알려드릴게요.',
      'phone on a table with a shopping app open, natural light, vertical 9:16',
      5,
    ),
  ]

  const want = Math.max(5, Math.min(7, req.sceneCount))
  while (scenes.length > want) {
    const targetIndex = scenes.findIndex((s) => s.subtitle === '이런 분께 맞아요')
    if (targetIndex >= 0) scenes.splice(targetIndex, 1)
    else scenes.splice(scenes.length - 2, 1)
  }

  return {
    title: `${shortTopic(name)} 리뷰`.slice(0, 24),
    scenes,
  }
}

export function demoDraft(req: ScriptRequest): Draft {
  if (req.mode === 'product') return demoProductDraft(req)

  const topic = shortTopic(req.topic)
  const want = Math.max(4, Math.min(7, req.sceneCount))
  const body = TONE_BODY[req.tone].slice(0, Math.max(1, want - 2))
  const scenes: DraftScene[] = [
    scene(
      `훅 · ${topic}`,
      TONE_INTRO[req.tone](topic),
      'cinematic close up of an everyday object on a dark table, dramatic rim lighting, shallow depth of field, vertical 9:16',
      4,
    ),
    ...body,
    CTA[req.tone],
  ]

  if (req.mode === 'blog' && req.blogText.trim()) {
    const hook = req.blogText.replace(/\s+/g, ' ').trim().slice(0, 34)
    scenes[0] = scene(
      '블로그에서 가져온 한 줄',
      `${hook}… 이 글에서 제일 중요한 부분만 뽑았습니다.`,
      scenes[0].visualPrompt,
      scenes[0].duration,
    )
  }

  const trimmed = scenes.slice(0, want)
  const per = Math.max(4, Math.round(req.targetSeconds / trimmed.length))
  return {
    title: `${topic} — 30초 정리`,
    scenes: trimmed.map((s) => ({ ...s, duration: s.duration || per })),
  }
}

/* ------------------------------------------------------------------ */
/* 데모 이미지 — 키 없이도 분위기를 볼 수 있게 절차적으로 그린다.        */
/* ------------------------------------------------------------------ */

const PALETTES = [
  ['#1b1033', '#4b2a7b', '#f5a3c7', '#ffd6a5'],
  ['#0b1b2b', '#1e4f6b', '#4ecdc4', '#f7f7f2'],
  ['#2b1b12', '#7a4a2b', '#f2c14e', '#f78154'],
  ['#101010', '#2f2f3a', '#8e6cff', '#ff9ff3'],
  ['#0f2027', '#203a43', '#2c5364', '#a8e6cf'],
]

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

function rng(seed: number): () => number {
  let s = seed || 1
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

export function demoImage(prompt: string): string {
  const seed = hash(prompt)
  const palette = PALETTES[seed % PALETTES.length]
  const rand = rng(seed)
  const W = 720
  const H = 1280
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, palette[0])
  bg.addColorStop(0.55, palette[1])
  bg.addColorStop(1, palette[0])
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  for (let i = 0; i < 7; i += 1) {
    const cx = rand() * W
    const cy = rand() * H
    const r = 120 + rand() * 320
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    const color = i % 2 === 0 ? palette[2] : palette[3]
    g.addColorStop(0, `${color}66`)
    g.addColorStop(1, `${color}00`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // 빛 줄기
  ctx.save()
  ctx.translate(W * 0.2, -H * 0.1)
  ctx.rotate(-0.35)
  const beam = ctx.createLinearGradient(0, 0, W * 0.6, 0)
  beam.addColorStop(0, 'rgba(255,255,255,0)')
  beam.addColorStop(0.5, 'rgba(255,255,255,0.10)')
  beam.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = beam
  ctx.fillRect(0, 0, W * 0.6, H * 1.4)
  ctx.restore()

  // 그레인
  ctx.globalAlpha = 0.05
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000'
    ctx.fillRect(rand() * W, rand() * H, 1.5, 1.5)
  }
  ctx.globalAlpha = 1

  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.fillText('DEMO VISUAL', 40, H - 44)
  return canvas.toDataURL('image/jpeg', 0.82)
}
