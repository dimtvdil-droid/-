import { DEFAULT_SETTINGS, DEFAULT_SUBTITLE, EMPTY_PRODUCT } from '../types'
import type { ProductInfo, Project, Settings, VoiceSettings } from '../types'
import { uid } from './utils'

function mergeProduct(p?: Partial<ProductInfo> | null): ProductInfo {
  return {
    url: typeof p?.url === 'string' ? p.url : '',
    name: typeof p?.name === 'string' ? p.name : '',
    price: typeof p?.price === 'string' ? p.price : '',
    features: typeof p?.features === 'string' ? p.features : '',
  }
}

function mergeVoice(v?: Partial<VoiceSettings> | null): VoiceSettings {
  return {
    geminiVoice: v?.geminiVoice || 'Kore',
    openaiVoice: v?.openaiVoice || 'nova',
    rate: v?.rate || 1,
  }
}

const SETTINGS_KEY = 'ass.settings.v1'
const PROJECT_KEY = 'ass.project.v1'

export function emptyProject(): Project {
  return {
    id: uid(),
    title: '',
    mode: 'channel',
    tone: '정보',
    style: 'slides',
    topic: '',
    target: '',
    blogSource: '',
    blogText: '',
    product: { ...EMPTY_PRODUCT },
    scenes: [],
    subtitle: { ...DEFAULT_SUBTITLE },
    voice: { geminiVoice: 'Kore', openaiVoice: 'nova', rate: 1 },
    watermark: '',
    hookBadge: false,
    updatedAt: Date.now(),
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return structuredClone(DEFAULT_SETTINGS)
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      gemini: { ...DEFAULT_SETTINGS.gemini, ...(parsed.gemini ?? {}) },
      openai: { ...DEFAULT_SETTINGS.openai, ...(parsed.openai ?? {}) },
    }
  } catch {
    return structuredClone(DEFAULT_SETTINGS)
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    /* 저장 실패는 조용히 무시 — 설정은 세션에서만 유지된다. */
  }
}

/** 새로고침 후에도 대본·스타일은 남도록 저장. 용량이 넘치면 미디어를 빼고 다시 시도. */
export function saveProject(project: Project): 'full' | 'text-only' | 'failed' {
  const payload = { ...project, updatedAt: Date.now() }
  try {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(payload))
    return 'full'
  } catch {
    const stripped: Project = {
      ...payload,
      scenes: payload.scenes.map((s) => ({
        ...s,
        image: undefined,
        video: undefined,
        audio: undefined,
        audioKind: undefined,
        audioDuration: undefined,
      })),
    }
    try {
      localStorage.setItem(PROJECT_KEY, JSON.stringify(stripped))
      return 'text-only'
    } catch {
      return 'failed'
    }
  }
}

export function loadProject(): Project | null {
  try {
    const raw = localStorage.getItem(PROJECT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Project
    if (!parsed || !Array.isArray(parsed.scenes)) return null
    return {
      ...emptyProject(),
      ...parsed,
      product: mergeProduct(parsed.product),
      subtitle: { ...DEFAULT_SUBTITLE, ...(parsed.subtitle ?? {}) },
      voice: mergeVoice(parsed.voice),
    }
  } catch {
    return null
  }
}

export function clearProject(): void {
  localStorage.removeItem(PROJECT_KEY)
}

export function downloadProjectFile(project: Project): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `shorts-project-${Date.now()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function readProjectFile(file: File): Promise<Project> {
  const text = await file.text()
  const parsed = JSON.parse(text) as Project
  if (!parsed || !Array.isArray(parsed.scenes)) throw new Error('프로젝트 파일 형식이 아니에요.')
  return {
    ...emptyProject(),
    ...parsed,
    product: mergeProduct(parsed.product),
    subtitle: { ...DEFAULT_SUBTITLE, ...(parsed.subtitle ?? {}) },
    voice: mergeVoice(parsed.voice),
  }
}
