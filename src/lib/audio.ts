let audioCtx: AudioContext | null = null

export function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    audioCtx = new Ctor()
  }
  return audioCtx
}

export async function ensureAudioRunning(): Promise<AudioContext> {
  const ctx = getAudioContext()
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume()
    } catch {
      /* 사용자 제스처가 없으면 그대로 둔다. */
    }
  }
  return ctx
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',')
  const mime = /:(.*?);/.exec(head)?.[1] ?? 'application/octet-stream'
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const body = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('파일을 읽지 못했어요.'))
    reader.readAsDataURL(blob)
  })
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** 16-bit PCM(raw)을 WAV 컨테이너로 감싼다. Gemini TTS가 헤더 없는 PCM을 줄 때 사용. */
export function pcm16ToWav(pcm: Uint8Array, sampleRate: number, channels = 1): Blob {
  const byteRate = sampleRate * channels * 2
  const blockAlign = channels * 2
  const header = new ArrayBuffer(44)
  const view = new DataView(header)
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + pcm.byteLength, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, pcm.byteLength, true)
  return new Blob([header, pcm], { type: 'audio/wav' })
}

export async function decodeAudio(dataUrl: string): Promise<{ buffer: AudioBuffer; duration: number }> {
  const ctx = getAudioContext()
  const arrayBuffer = dataUrlToArrayBuffer(dataUrl)
  const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0))
  return { buffer, duration: buffer.duration }
}

/** 키가 없을 때 자막 길이로 예상 재생 시간을 잡는다. (한국어 기준 초당 약 5.3자) */
export function estimateSpeechDuration(text: string): number {
  const chars = text.replace(/\s+/g, '').length
  return Math.min(12, Math.max(2.2, chars / 5.3 + 0.8))
}

/** 큰 이미지는 1080x1920 안으로 줄이고 JPEG로 압축해 메모리·저장공간을 아낀다. */
export async function normalizeImage(dataUrl: string, maxW = 1080, maxH = 1920): Promise<string> {
  const img = await loadImage(dataUrl)
  const ratio = Math.min(maxW / img.width, maxH / img.height, 1)
  const w = Math.round(img.width * ratio)
  const h = Math.round(img.height * ratio)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, 0, 0, w, h)
  try {
    return canvas.toDataURL('image/jpeg', 0.86)
  } catch {
    return dataUrl
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'))
    img.src = src
  })
}
