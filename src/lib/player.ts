import type { Project } from '../types'
import { ensureAudioRunning } from './audio'
import { drawScene, SceneAssets } from './render'
import { clamp } from './utils'

export interface PlayerCallbacks {
  onTick?: (time: number, total: number, playing: boolean) => void
  onEnd?: () => void
}

/**
 * 캔버스 미리보기 재생기.
 * - 장면별 TTS 오디오를 WebAudio로 정확한 시각에 스케줄한다.
 * - 데모(브라우저 음성) 장면은 speechSynthesis로 읽는다.
 */
export class ShortsPlayer {
  private canvas: HTMLCanvasElement
  private project: Project
  private assets = new SceneAssets()
  private raf = 0
  private sources: AudioBufferSourceNode[] = []
  private startedAt = 0
  private from = 0
  private token = 0
  private spokenIndex = -1
  private cb: PlayerCallbacks
  private safeArea = false

  time = 0
  playing = false

  constructor(canvas: HTMLCanvasElement, project: Project, cb: PlayerCallbacks = {}) {
    this.canvas = canvas
    this.project = project
    this.cb = cb
  }

  get total(): number {
    return this.project.scenes.reduce((sum, s) => sum + Math.max(0.5, s.duration), 0)
  }

  setProject(project: Project): void {
    this.project = project
    this.time = clamp(this.time, 0, this.total)
    if (!this.playing) this.drawAt(this.time)
  }

  setSafeArea(on: boolean): void {
    this.safeArea = on
    if (!this.playing) this.drawAt(this.time)
  }

  sceneAt(time: number): { index: number; local: number } {
    let acc = 0
    for (let i = 0; i < this.project.scenes.length; i += 1) {
      const d = Math.max(0.5, this.project.scenes[i].duration)
      if (time < acc + d) return { index: i, local: time - acc }
      acc += d
    }
    const last = Math.max(0, this.project.scenes.length - 1)
    return { index: last, local: Math.max(0, time - (this.total - Math.max(0.5, this.project.scenes[last]?.duration ?? 0))) }
  }

  drawAt(time: number): void {
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return
    const scenes = this.project.scenes
    if (!scenes.length) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      return
    }
    const { index, local } = this.sceneAt(time)
    const scene = scenes[index]
    drawScene(ctx, {
      scene,
      style: this.project.subtitle,
      index,
      total: scenes.length,
      t: local,
      time,
      totalTime: this.total,
      image: this.assets.image(scene.image),
      video: this.assets.video(scene.video),
      watermark: this.project.watermark,
      showSafeArea: this.safeArea,
      motion: this.playing,
      hookBadge: this.project.hookBadge,
    })
  }

  async prepare(): Promise<void> {
    await this.assets.prepare(this.project)
  }

  async play(from = this.time): Promise<void> {
    if (this.playing) this.stopSources()
    await this.assets.prepare(this.project)
    const audioCtx = await ensureAudioRunning()
    const token = ++this.token
    this.from = clamp(from, 0, Math.max(0, this.total - 0.05))
    this.startedAt = audioCtx.currentTime
    this.playing = true
    this.spokenIndex = -1

    let acc = 0
    this.project.scenes.forEach((scene, i) => {
      const d = Math.max(0.5, scene.duration)
      const sceneStart = acc
      acc += d
      if (!scene.audio || scene.audioKind === 'browser') return
      const buffer = this.assets.audioBuffer(scene.audio)
      if (!buffer) return
      if (sceneStart + d <= this.from) return
      const src = audioCtx.createBufferSource()
      src.buffer = buffer
      src.connect(audioCtx.destination)
      const when = this.startedAt + Math.max(0, sceneStart - this.from)
      const offset = sceneStart >= this.from ? 0 : this.from - sceneStart
      if (offset < buffer.duration) {
        try {
          src.start(when, offset)
          this.sources.push(src)
        } catch {
          /* 스케줄 실패는 무시 */
        }
      }
      void i
    })

    const tick = () => {
      if (token !== this.token) return
      const t = this.from + (audioCtx.currentTime - this.startedAt)
      this.time = clamp(t, 0, this.total)
      const { index, local } = this.sceneAt(this.time)
      const scene = this.project.scenes[index]
      if (scene) {
        this.assets.syncVideo(scene.video, true, local)
        if (scene.audioKind === 'browser' && this.spokenIndex !== index) {
          this.spokenIndex = index
          this.speak(scene.narration)
        }
        const ctx = this.canvas.getContext('2d')
        if (ctx) {
          drawScene(ctx, {
            scene,
            style: this.project.subtitle,
            index,
            total: this.project.scenes.length,
            t: local,
            time: this.time,
            totalTime: this.total,
            image: this.assets.image(scene.image),
            video: this.assets.video(scene.video),
            watermark: this.project.watermark,
            showSafeArea: this.safeArea,
            motion: true,
            hookBadge: this.project.hookBadge,
          })
        }
      }
      this.cb.onTick?.(this.time, this.total, true)
      if (this.time >= this.total - 0.02) {
        this.finish()
        return
      }
      this.raf = requestAnimationFrame(tick)
    }
    this.cb.onTick?.(this.time, this.total, true)
    this.raf = requestAnimationFrame(tick)
  }

  private speak(text: string): void {
    if (!('speechSynthesis' in window)) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'ko-KR'
      utter.rate = 1
      window.speechSynthesis.speak(utter)
    } catch {
      /* 음성 미지원 브라우저 */
    }
  }

  private stopSources(): void {
    this.sources.forEach((s) => {
      try {
        s.stop()
      } catch {
        /* 이미 멈춘 노드 */
      }
    })
    this.sources = []
  }

  pause(): void {
    this.token += 1
    cancelAnimationFrame(this.raf)
    this.stopSources()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    this.assets.pauseVideos()
    this.playing = false
    this.cb.onTick?.(this.time, this.total, false)
    this.drawAt(this.time)
  }

  seek(time: number): void {
    const wasPlaying = this.playing
    if (wasPlaying) this.pause()
    this.time = clamp(time, 0, this.total)
    this.drawAt(this.time)
    this.cb.onTick?.(this.time, this.total, false)
  }

  private finish(): void {
    this.token += 1
    this.stopSources()
    this.assets.pauseVideos()
    this.playing = false
    this.time = this.total
    this.cb.onEnd?.()
    this.cb.onTick?.(this.time, this.total, false)
  }
}
