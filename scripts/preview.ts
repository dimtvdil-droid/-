/**
 * 캔버스 렌더러 시각 검수용 스크립트 (개발용, 앱 번들에는 포함되지 않음)
 *   FONT_PATH=./scripts/myfont.ttf OUT_DIR=./out npx tsx scripts/preview.ts
 * 결과: OUT_DIR(기본 ./out/preview) 아래 PNG
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { createCanvas, GlobalFonts, loadImage, type Canvas } from '@napi-rs/canvas'
import { drawScene } from '../src/lib/render'
import { templateStyle } from '../src/lib/templates'
import type { Scene, SubtitleStyle, SubtitleTemplate } from '../src/types'

const FONT = process.env.FONT_PATH ?? new URL('./fonts/NotoSansKR.ttf', import.meta.url).pathname
GlobalFonts.registerFromPath(FONT, 'Noto Sans KR')
GlobalFonts.registerFromPath(FONT, 'Pretendard')
GlobalFonts.registerFromPath(FONT, 'Apple SD Gothic Neo')

const OUT = process.env.OUT_DIR ?? 'out/preview'
mkdirSync(OUT, { recursive: true })

function photo(seed: number): Canvas {
  const c = createCanvas(1080, 1920)
  const ctx = c.getContext('2d')
  const palettes = [
    ['#2b1d3f', '#0f0b17', '#c084fc'],
    ['#12303a', '#07131a', '#5eead4'],
    ['#3a2416', '#150c07', '#fbbf24'],
    ['#1b1b28', '#0a0a12', '#f472b6'],
  ]
  const [a, b, accent] = palettes[seed % palettes.length]
  const g = ctx.createLinearGradient(0, 0, 1080, 1920)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 1080, 1920)
  for (let i = 0; i < 5; i += 1) {
    const cx = 120 + ((seed * 137 + i * 251) % 840)
    const cy = 200 + ((seed * 311 + i * 397) % 1500)
    const r = 180 + ((seed * 53 + i * 97) % 320)
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    rg.addColorStop(0, `${accent}55`)
    rg.addColorStop(1, `${accent}00`)
    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // 창문 느낌의 사각형
  ctx.fillStyle = 'rgba(255,255,255,0.07)'
  ctx.fillRect(140, 320, 380, 620)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.fillRect(560, 700, 320, 420)
  return c
}

const scene = (subtitle: string, duration = 6): Scene => ({
  id: 's1',
  subtitle,
  narration: subtitle.replace(/\n/g, ' '),
  visualPrompt: 'test',
  duration,
  status: 'done',
})

async function renderFrame(
  subtitle: string,
  style: SubtitleStyle,
  index: number,
  hook: boolean,
  withImage: boolean,
  file: string,
): Promise<void> {
  const canvas = createCanvas(1080, 1920)
  const ctx = canvas.getContext('2d')
  const img = withImage ? await loadImage((await photo(index).encode('png')) as Buffer) : null
  drawScene(ctx as unknown as CanvasRenderingContext2D, {
    scene: scene(subtitle),
    style,
    index,
    total: 6,
    t: 1.4,
    time: index * 6 + 1.4,
    totalTime: 36,
    image: img as unknown as HTMLImageElement | null,
    video: null,
    watermark: '@dimtvdil',
    hookBadge: hook,
  })
  writeFileSync(`${OUT}/${file}.png`, await canvas.encode('png'))
  console.log('saved', file)
}

function sheet(tiles: Canvas[], name: string): Promise<void> {
  const cell = { w: 540, h: 960 }
  const c = createCanvas(cell.w * 2 + 24, cell.h * 2 + 24)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#050508'
  ctx.fillRect(0, 0, c.width, c.height)
  tiles.forEach((tile, i) => {
    const x = 8 + (i % 2) * (cell.w + 8)
    const y = 8 + Math.floor(i / 2) * (cell.h + 8)
    ctx.drawImage(tile as unknown as CanvasImageSource, x, y, cell.w, cell.h)
  })
  return c.encode('png').then((buf) => {
    writeFileSync(`${OUT}/${name}.png`, buf as Buffer)
    console.log('saved', name)
  })
}

const TWO_LINE = '주방 수납, 이거 하나면 끝\n3초면 정리 끝'

const main = async () => {
  const templates: SubtitleTemplate[] = ['clean', 'highlight', 'news', 'soft']
  const tiles: Canvas[] = []
  for (const [i, tpl] of templates.entries()) {
    const canvas = createCanvas(1080, 1920)
    const ctx = canvas.getContext('2d')
    const img = await loadImage((await photo(i + 1).encode('png')) as Buffer)
    drawScene(ctx as unknown as CanvasRenderingContext2D, {
      scene: scene(TWO_LINE),
      style: templateStyle(tpl),
      index: 1,
      total: 6,
      t: 1.4,
      time: 7.4,
      totalTime: 36,
      image: img as unknown as HTMLImageElement,
      video: null,
      watermark: '@dimtvdil',
      hookBadge: false,
    })
    tiles.push(canvas)
  }
  await sheet(tiles, 'templates')

  await renderFrame('이거 모르고 쓰면\n손해예요', templateStyle('clean'), 0, true, true, 'hook')
  await renderFrame('이미지가 아직 없어도\n자막은 이렇게 보여요', templateStyle('highlight'), 3, false, false, 'no-image')
  await renderFrame(
    '아주 긴 자막이 들어오면 이렇게 두 줄 세 줄로 자연스럽게 나눠지고 아래 여백 안에 들어옵니다',
    templateStyle('clean'),
    2,
    false,
    true,
    'long-text',
  )
  await renderFrame('가운데 배치 · 큰 글씨', { ...templateStyle('highlight'), position: 'middle', fontSize: 82 }, 4, false, true, 'middle')
}

void main()
