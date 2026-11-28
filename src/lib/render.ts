import type { Project, Scene, SubtitleStyle } from '../types'
import { getAudioContext, loadImage } from './audio'
import { clamp, wrapText } from './utils'

export const VIDEO_W = 1080
export const VIDEO_H = 1920
export const FONT_STACK =
  "'Pretendard', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif"

const SCENE_GRADIENTS = [
  ['#241246', '#0d0b18'],
  ['#0e2b3d', '#08131a'],
  ['#3a1f13', '#150b07'],
  ['#1a1a26', '#0a0a10'],
  ['#12302a', '#07120f'],
]

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const int = parseInt(full || '000000', 16)
  const r = (int >> 16) & 255
  const g = (int >> 8) & 255
  const b = int & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  W: number,
  H: number,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
): void {
  if (!sw || !sh) return
  const ratio = Math.max(W / sw, H / sh) * scale
  const w = sw * ratio
  const h = sh * ratio
  ctx.drawImage(source, (W - w) / 2 + offsetX, (H - h) / 2 + offsetY, w, h)
}

export interface DrawParams {
  scene: Scene
  style: SubtitleStyle
  index: number
  total: number
  /** 장면 안에서의 경과 시간(초) */
  t: number
  /** 전체 영상에서의 경과 시간(초) */
  time: number
  totalTime: number
  image?: HTMLImageElement | null
  video?: HTMLVideoElement | null
  watermark?: string
  showSafeArea?: boolean
  motion?: boolean
  hookBadge?: boolean
}

export function drawScene(ctx: CanvasRenderingContext2D, p: DrawParams): void {
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const k = W / VIDEO_W // 캔버스 크기에 맞춘 배율
  const duration = Math.max(0.2, p.scene.duration || 5)
  const progress = clamp(p.t / duration, 0, 1)

  ctx.save()
  ctx.clearRect(0, 0, W, H)

  // 1) 배경
  const videoReady = p.video && p.video.readyState >= 2 && p.video.videoWidth > 0
  const imageReady = p.image && p.image.complete && p.image.naturalWidth > 0

  if (videoReady && p.video) {
    drawCover(ctx, p.video, p.video.videoWidth, p.video.videoHeight, W, H, 1.02)
  } else if (imageReady && p.image) {
    const motionOn = p.motion !== false
    const zoom = motionOn ? 1.06 + 0.1 * progress : 1.02
    const drift = motionOn ? (p.index % 2 === 0 ? 1 : -1) * 18 * k * progress : 0
    drawCover(ctx, p.image, p.image.naturalWidth, p.image.naturalHeight, W, H, zoom, drift, -10 * k * progress)
  } else {
    const [c1, c2] = SCENE_GRADIENTS[p.index % SCENE_GRADIENTS.length]
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, c1)
    g.addColorStop(1, c2)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)

    // 아직 이미지가 없을 때: 큰 번호와 안내
    ctx.globalAlpha = 0.08
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${Math.round(520 * k)}px ${FONT_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(p.index + 1).padStart(2, '0'), W / 2, H / 2)
    ctx.globalAlpha = 1
  }

  // 2) 가독성 오버레이
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.34)
  top.addColorStop(0, 'rgba(0,0,0,0.55)')
  top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, W, H * 0.34)

  const bottom = ctx.createLinearGradient(0, H * 0.42, 0, H)
  bottom.addColorStop(0, 'rgba(0,0,0,0)')
  bottom.addColorStop(0.55, 'rgba(0,0,0,0.35)')
  bottom.addColorStop(1, 'rgba(0,0,0,0.78)')
  ctx.fillStyle = bottom
  ctx.fillRect(0, H * 0.42, W, H * 0.58)

  // 3) 진입 페이드
  if (p.t < 0.22) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - p.t / 0.22) * 0.55})`
    ctx.fillRect(0, 0, W, H)
  }

  // 4) 클립 라벨(워터마크) + 장면 번호
  const pad = 64 * k
  if (p.watermark) {
    ctx.save()
    ctx.globalAlpha = 0.72
    ctx.font = `700 ${Math.round(28 * k)}px ${FONT_STACK}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#ffffff'
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 12 * k
    ctx.fillText(p.watermark.slice(0, 24), pad, 74 * k)
    ctx.restore()
  }

  ctx.save()
  ctx.globalAlpha = 0.6
  ctx.font = `600 ${Math.round(26 * k)}px ${FONT_STACK}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#ffffff'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 10 * k
  ctx.fillText(`${p.index + 1}/${p.total}`, W - pad, 78 * k)
  ctx.restore()

  // 4-1) 첫 장면 훅 배지 (원할 때만 영상에 함께 그린다)
  if (p.hookBadge && p.index === 0) drawHookFrame(ctx, k, W, H)

  // 5) 자막
  drawSubtitle(ctx, p, k, W, H)

  // 6) 진행 바
  const barH = Math.max(4, 7 * k)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(0, 0, W, barH)
  if (p.totalTime > 0) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, (p.time / p.totalTime) * W, barH)
  }

  // 7) 안전 영역 가이드 (미리보기 전용)
  if (p.showSafeArea) {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'
    ctx.setLineDash([14 * k, 12 * k])
    ctx.lineWidth = 2 * k
    ctx.strokeRect(48 * k, 120 * k, W - 96 * k, H - 240 * k)
    ctx.restore()
  }

  ctx.restore()
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, px: number): void {
  const target = ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  try {
    target.letterSpacing = `${px}px`
  } catch {
    /* 지원하지 않는 브라우저는 무시 */
  }
}

/** 첫 장면을 알리는 코너 프레임 + HOOK 배지 */
function drawHookFrame(ctx: CanvasRenderingContext2D, k: number, W: number, H: number): void {
  const m = 26 * k
  const len = 90 * k
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.9)'
  ctx.lineWidth = 7 * k
  ctx.lineCap = 'round'
  const corners: [number, number, number, number][] = [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [m, H - m, 1, -1],
    [W - m, H - m, -1, -1],
  ]
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(x + len * dx, y)
    ctx.lineTo(x, y)
    ctx.lineTo(x, y + len * dy)
    ctx.stroke()
  }

  const label = '첫 3초 훅'
  ctx.font = `800 ${Math.round(27 * k)}px ${FONT_STACK}`
  const textW = ctx.measureText(label).width
  const pillW = textW + 44 * k
  const pillH = 54 * k
  const px = W - m - pillW
  const py = 140 * k
  ctx.fillStyle = '#ffd166'
  roundRect(ctx, px, py, pillW, pillH, pillH / 2)
  ctx.fill()
  ctx.fillStyle = '#141414'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, px + pillW / 2, py + pillH / 2 + 1 * k)
  ctx.restore()
}

function drawSubtitle(ctx: CanvasRenderingContext2D, p: DrawParams, k: number, W: number, H: number): void {
  const text = p.scene.subtitle.trim()
  if (!text) return

  const style = p.style
  const template = style.template ?? 'clean'
  const fontSize = Math.round(style.fontSize * k)
  const maxWidth = W - 200 * k
  const lineHeight = Math.round(fontSize * (template === 'soft' ? 1.42 : 1.3))

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `${template === 'soft' ? 600 : style.bold ? 800 : 600} ${fontSize}px ${FONT_STACK}`
  setLetterSpacing(ctx, template === 'soft' ? Math.round(2 * k) : 0)

  const lines = wrapText(ctx, text, maxWidth)
  const blockH = lines.length * lineHeight
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))

  const padX = 44 * k
  const padY = 26 * k
  let top: number
  if (style.position === 'top') top = 240 * k
  else if (style.position === 'middle') top = (H - blockH) / 2
  else top = H - 320 * k - blockH

  if (template === 'news') top = H - 280 * k - blockH

  ctx.globalAlpha = clamp(p.t / 0.18, 0, 1)

  if (template === 'highlight') {
    // 형광펜: 줄마다 노란 박스
    lines.forEach((line, i) => {
      const w = ctx.measureText(line).width
      const rectH = lineHeight * 0.94
      const y0 = top + i * lineHeight + (lineHeight - rectH) / 2
      ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity)
      roundRect(ctx, (W - w) / 2 - 26 * k, y0, w + 52 * k, rectH, 10 * k)
      ctx.fill()
    })
  } else if (template === 'news') {
    // 뉴스 띠: 검정 바 + 빨간 포인트
    const bandH = blockH + 70 * k
    const bandTop = top - 35 * k
    ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity)
    ctx.fillRect(0, bandTop, W, bandH)
    ctx.fillStyle = '#ff2d55'
    ctx.fillRect(0, bandTop, W, 7 * k)
    ctx.fillRect(0, bandTop, 13 * k, bandH)
  } else if (template === 'soft') {
    // 배경 없이 부드럽게
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = 26 * k
    ctx.shadowOffsetY = 6 * k
  } else if (style.bg !== 'none') {
    ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity)
    if (style.bg === 'bar') {
      ctx.fillRect(0, top - padY, W, blockH + padY * 2)
    } else if (style.bg === 'box') {
      roundRect(ctx, (W - widest) / 2 - padX, top - padY, widest + padX * 2, blockH + padY * 2, 28 * k)
      ctx.fill()
    } else {
      lines.forEach((line, i) => {
        const w = ctx.measureText(line).width
        roundRect(ctx, (W - w) / 2 - 36 * k, top + i * lineHeight - lineHeight / 2, w + 72 * k, lineHeight, lineHeight / 2)
        ctx.fill()
      })
    }
  }

  lines.forEach((line, i) => {
    const y = top + i * lineHeight + lineHeight / 2
    if (template !== 'news' && style.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.65)'
      ctx.shadowBlur = 18 * k
      ctx.shadowOffsetY = 4 * k
    }
    if (style.stroke > 0 && template !== 'highlight') {
      ctx.lineJoin = 'round'
      ctx.miterLimit = 2
      ctx.lineWidth = style.stroke * k
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.strokeText(line, W / 2, y)
    }
    ctx.fillStyle = style.color
    ctx.fillText(line, W / 2, y)
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
  })

  // 첫 장면은 자막 아래 강조 밑줄을 하나 그어 훅 느낌을 준다.
  if (p.index === 0 && (template === 'clean' || template === 'highlight')) {
    const hasBoxBg = template === 'clean' && (style.bg === 'box' || style.bg === 'bar' || style.bg === 'pill')
    const gap = hasBoxBg ? padY + 14 * k : 22 * k
    const y = top + blockH + gap
    const w = Math.min(widest, 420 * k)
    ctx.fillStyle = template === 'highlight' ? '#ffe066' : 'rgba(255,255,255,0.92)'
    ctx.fillRect((W - w) / 2, y, w, 7 * k)
  }

  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* 미디어 준비                                                          */
/* ------------------------------------------------------------------ */

export class SceneAssets {
  private images = new Map<string, HTMLImageElement>()
  private videos = new Map<string, HTMLVideoElement>()
  private audio = new Map<string, AudioBuffer>()

  async prepare(project: Project, onProgress?: (ratio: number) => void): Promise<void> {
    const jobs: Promise<void>[] = []
    const scenes = project.scenes
    const total = Math.max(1, scenes.length)
    const report = () => onProgress?.(clamp(jobs.length / total, 0, 1))

    scenes.forEach((scene, i) => {
      if (scene.image && !this.images.has(scene.image)) {
        jobs.push(
          loadImage(scene.image)
            .then((img) => {
              this.images.set(scene.image as string, img)
            })
            .catch(() => undefined)
            .finally(() => onProgress?.(clamp((i + 1) / total, 0, 1))),
        )
      }
      if (scene.video && !this.videos.has(scene.video)) {
        jobs.push(
          this.loadVideo(scene.video)
            .then((v) => {
              if (v) this.videos.set(scene.video as string, v)
            })
            .finally(() => onProgress?.(clamp((i + 1) / total, 0, 1))),
        )
      }
      if (scene.audio && !this.audio.has(scene.audio)) {
        jobs.push(
          this.loadAudio(scene.audio)
            .then((b) => {
              if (b) this.audio.set(scene.audio as string, b)
            })
            .finally(() => onProgress?.(clamp((i + 1) / total, 0, 1))),
        )
      }
    })
    report()
    await Promise.all(jobs)
  }

  private loadVideo(src: string): Promise<HTMLVideoElement | null> {
    return new Promise((resolve) => {
      const video = document.createElement('video')
      video.src = src
      video.muted = true
      video.loop = true
      video.playsInline = true
      video.preload = 'auto'
      video.crossOrigin = 'anonymous'
      const done = () => resolve(video)
      video.onloadeddata = done
      video.onerror = () => resolve(null)
      setTimeout(() => resolve(video.readyState >= 2 ? video : null), 8000)
    })
  }

  private async loadAudio(src: string): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(src)
      const buffer = await res.arrayBuffer()
      return await getAudioContext().decodeAudioData(buffer)
    } catch {
      return null
    }
  }

  image(src?: string): HTMLImageElement | null {
    return src ? this.images.get(src) ?? null : null
  }

  video(src?: string): HTMLVideoElement | null {
    return src ? this.videos.get(src) ?? null : null
  }

  audioBuffer(src?: string): AudioBuffer | null {
    return src ? this.audio.get(src) ?? null : null
  }

  pauseVideos(): void {
    this.videos.forEach((v) => v.pause())
  }

  /** 장면에 맞는 비디오만 재생하고 나머지는 멈춘다. */
  syncVideo(src: string | undefined, playing: boolean, t: number): void {
    this.videos.forEach((video, key) => {
      if (key !== src) {
        video.pause()
        return
      }
      if (!playing) {
        video.pause()
        return
      }
      if (video.paused) {
        try {
          video.currentTime = t % Math.max(0.1, video.duration || 8)
        } catch {
          /* 메타데이터가 아직 없으면 무시 */
        }
        void video.play().catch(() => undefined)
      }
    })
  }
}

/* ------------------------------------------------------------------ */
/* 내보내기                                                             */
/* ------------------------------------------------------------------ */

export interface ExportOptions {
  width?: number
  fps?: number
  onProgress?: (info: { phase: string; ratio: number }) => void
  signal?: AbortSignal
}

export interface ExportResult {
  blob: Blob
  mime: string
  ext: string
  width: number
  height: number
  duration: number
}

export function pickRecorderMime(): { mime: string; ext: string } {
  const candidates: { mime: string; ext: string }[] = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ]
  if (typeof MediaRecorder === 'undefined') return candidates[candidates.length - 1]
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c
  }
  return { mime: '', ext: 'webm' }
}

export async function exportProject(project: Project, opts: ExportOptions = {}): Promise<ExportResult> {
  const width = opts.width ?? 1080
  const height = Math.round((width * 16) / 9)
  const fps = opts.fps ?? 30
  const scenes = project.scenes.filter((s) => s.subtitle || s.narration)
  if (!scenes.length) throw new Error('내보낼 장면이 없어요. 대본을 먼저 만들어 주세요.')

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('이 브라우저는 영상 녹화(MediaRecorder)를 지원하지 않아요. Chrome·Safari 최신 버전에서 시도해 주세요.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  if (typeof canvas.captureStream !== 'function') {
    throw new Error('이 브라우저는 캔버스 녹화(captureStream)를 지원하지 않아요. iOS는 16.4 이상 Safari, 또는 Chrome에서 시도해 주세요.')
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('캔버스를 만들지 못했어요.')

  opts.onProgress?.({ phase: '미디어를 준비하는 중…', ratio: 0 })
  const assets = new SceneAssets()
  await assets.prepare(project, (r) => opts.onProgress?.({ phase: '미디어를 준비하는 중…', ratio: r * 0.25 }))

  const audioCtx = getAudioContext()
  if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => undefined)
  const dest = audioCtx.createMediaStreamDestination()
  const silent = audioCtx.createConstantSource()
  silent.offset.value = 0
  silent.connect(dest)
  silent.start()

  const startTimes: number[] = []
  let acc = 0
  for (const s of scenes) {
    startTimes.push(acc)
    acc += Math.max(0.5, s.duration)
  }
  const total = acc

  const stream = canvas.captureStream(fps)
  const mixed = new MediaStream([...stream.getVideoTracks(), ...dest.stream.getAudioTracks()])
  const { mime, ext } = pickRecorderMime()
  const recorder = new MediaRecorder(mixed, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: width >= 1080 ? 6_000_000 : 4_000_000,
    audioBitsPerSecond: 128_000,
  })
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data)
  }

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve()
  })

  const leadIn = 0.18
  const zero = audioCtx.currentTime + leadIn

  scenes.forEach((scene, i) => {
    if (!scene.audio) return
    const buffer = assets.audioBuffer(scene.audio)
    if (!buffer) return
    const src = audioCtx.createBufferSource()
    src.buffer = buffer
    src.connect(dest)
    src.start(zero + startTimes[i] + 0.04)
  })

  const t0 = performance.now() + Math.max(0, (zero - audioCtx.currentTime) * 1000)
  let frames = 0
  let stoppedByUser = false

  opts.onProgress?.({ phase: '녹화 중…', ratio: 0.25 })
  recorder.start(500)

  await new Promise<void>((resolve) => {
    const tick = () => {
      if (opts.signal?.aborted) {
        stoppedByUser = true
        resolve()
        return
      }
      const elapsed = (performance.now() - t0) / 1000
      const time = clamp(elapsed, 0, total)
      let index = scenes.length - 1
      for (let i = 0; i < scenes.length; i += 1) {
        const end = startTimes[i] + Math.max(0.5, scenes[i].duration)
        if (time < end) {
          index = i
          break
        }
      }
      const scene = scenes[index]
      if (!scene) {
        resolve()
        return
      }
      const localT = time - startTimes[index]
      assets.syncVideo(scene.video, true, localT)
      drawScene(ctx, {
        scene,
        style: project.subtitle,
        index,
        total: scenes.length,
        t: localT,
        time,
        totalTime: total,
        image: assets.image(scene.image),
        video: assets.video(scene.video),
        watermark: project.watermark,
        hookBadge: project.hookBadge,
      })
      frames += 1
      if (frames % 6 === 0) {
        opts.onProgress?.({ phase: '녹화 중…', ratio: 0.25 + (time / total) * 0.7 })
      }
      if (time >= total) {
        resolve()
        return
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })

  assets.pauseVideos()
  await new Promise((r) => setTimeout(r, 220))
  if (recorder.state !== 'inactive') recorder.stop()
  await stopped
  silent.stop()
  stream.getTracks().forEach((t) => t.stop())

  const blob = new Blob(chunks, { type: mime || 'video/webm' })
  opts.onProgress?.({ phase: '완료', ratio: 1 })
  if (stoppedByUser) throw new Error('내보내기를 취소했어요.')
  return { blob, mime: blob.type || mime, ext, width, height, duration: total }
}
