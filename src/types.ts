export type Mode = 'blog' | 'channel' | 'product'
export type Tone = '정보' | '썰' | '리뷰' | '이슈'
export type StyleKind = 'slides' | 'video'
export type Provider = 'gemini' | 'openai'
export type SceneStatus = 'idle' | 'image' | 'voice' | 'video' | 'done' | 'error'
export type SubtitleTemplate = 'clean' | 'highlight' | 'news' | 'soft'

export interface SubtitleStyle {
  template: SubtitleTemplate
  fontSize: number
  color: string
  bg: 'none' | 'box' | 'pill' | 'bar'
  bgColor: string
  bgOpacity: number
  position: 'top' | 'middle' | 'bottom'
  bold: boolean
  stroke: number
  shadow: boolean
}

export interface Scene {
  id: string
  subtitle: string
  narration: string
  visualPrompt: string
  duration: number
  image?: string
  video?: string
  audio?: string
  audioKind?: 'clip' | 'browser'
  audioDuration?: number
  status: SceneStatus
  error?: string
}

export interface VoiceSettings {
  geminiVoice: string
  openaiVoice: string
  rate: number
}

export interface ProductInfo {
  /** 상품 페이지 주소 (자동 수집에 쓴 링크) */
  url: string
  /** 상품명 — 비어 있으면 직접 입력이 필요한 상태 */
  name: string
  /** 가격 표시 문자열 (예: "29,900원") */
  price: string
  /** 핵심 특징 — 한 줄에 하나씩 */
  features: string
}

export interface Project {
  id: string
  title: string
  mode: Mode
  tone: Tone
  style: StyleKind
  topic: string
  target: string
  blogSource: string
  blogText: string
  product: ProductInfo
  scenes: Scene[]
  subtitle: SubtitleStyle
  voice: VoiceSettings
  watermark: string
  /** 첫 장면에 후킹 배지를 영상에 함께 그릴지 */
  hookBadge: boolean
  updatedAt: number
}

export interface Settings {
  provider: Provider
  demo: boolean
  gemini: {
    key: string
    textModel: string
    imageModel: string
    ttsModel: string
    videoModel: string
  }
  openai: {
    key: string
    textModel: string
    imageModel: string
    ttsModel: string
  }
}

export interface ScriptRequest {
  mode: Mode
  topic: string
  target: string
  tone: Tone
  blogText: string
  product?: ProductInfo
  sceneCount: number
  targetSeconds: number
  style: StyleKind
}

export interface DraftScene {
  subtitle: string
  narration: string
  visualPrompt: string
  duration: number
}

export interface Draft {
  title: string
  scenes: DraftScene[]
}

export const DEFAULT_SUBTITLE: SubtitleStyle = {
  template: 'clean',
  fontSize: 62,
  color: '#ffffff',
  bg: 'box',
  bgColor: '#0b0b12',
  bgOpacity: 0.55,
  position: 'bottom',
  bold: true,
  stroke: 6,
  shadow: true,
}

export const TONES: Tone[] = ['정보', '썰', '리뷰', '이슈']

export const EMPTY_PRODUCT: ProductInfo = { url: '', name: '', price: '', features: '' }

export const GEMINI_VOICES = [
  'Kore',
  'Puck',
  'Charon',
  'Aoede',
  'Leda',
  'Fenrir',
  'Zephyr',
  'Sulafat',
  'Orus',
  'Callirrhoe',
]

export const OPENAI_VOICES = ['nova', 'shimmer', 'alloy', 'coral', 'sage', 'verse', 'ballad']

export const DEFAULT_SETTINGS: Settings = {
  provider: 'gemini',
  demo: true,
  gemini: {
    key: '',
    textModel: 'gemini-3.5-flash-lite',
    imageModel: 'gemini-2.5-flash-image',
    ttsModel: 'gemini-2.5-flash-preview-tts',
    videoModel: 'veo-3.1-fast-generate-preview',
  },
  openai: {
    key: '',
    textModel: 'gpt-4.1-mini',
    imageModel: 'gpt-image-1',
    ttsModel: 'gpt-4o-mini-tts',
  },
}
