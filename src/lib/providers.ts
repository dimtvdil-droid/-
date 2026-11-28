import type { Draft, DraftScene, Project, ScriptRequest, Settings, Scene, Tone } from '../types'
import { arrayBufferToBase64, blobToDataUrl, decodeAudio, estimateSpeechDuration, pcm16ToWav } from './audio'
import { clamp, sleep, uid } from './utils'

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
const OPENAI_BASE = 'https://api.openai.com/v1'

export type ErrorKind = 'auth' | 'quota' | 'notfound' | 'network' | 'blocked' | 'unknown'

export class ApiError extends Error {
  kind: ErrorKind
  constructor(message: string, kind: ErrorKind = 'unknown') {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
  }
}

function kindForStatus(status: number): ErrorKind {
  if (status === 401 || status === 403) return 'auth'
  if (status === 429) return 'quota'
  if (status === 404) return 'notfound'
  if (status === 400 || status === 422) return 'unknown'
  return 'unknown'
}

function friendly(provider: 'Gemini' | 'OpenAI', status: number, message: string): ApiError {
  const kind = kindForStatus(status)
  const map: Record<ErrorKind, string> = {
    auth: `${provider} API 키가 올바르지 않거나 권한이 없어요. 설정에서 키를 다시 확인해 주세요.`,
    quota: `${provider} API 사용 한도(쿼터)를 넘었어요. 잠시 후 다시 시도하거나 결제 설정을 확인해 주세요.`,
    notfound: `${provider}에서 해당 모델을 찾지 못했어요. 설정에서 모델 이름을 바꾸거나 '모델 불러오기'를 눌러 주세요.`,
    network: `${provider}에 연결하지 못했어요. 네트워크(또는 사내망 차단)를 확인해 주세요.`,
    blocked: `${provider}가 이 요청을 안전 정책으로 거부했어요. 문구를 조금 바꿔 다시 시도해 주세요.`,
    unknown: `${provider} 요청 오류: ${message}`,
  }
  return new ApiError(map[kind], kind)
}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  } catch {
    throw new ApiError('네트워크에 연결하지 못했어요. (오프라인이거나 방화벽일 수 있어요)', 'network')
  }
  return res
}

async function readError(res: Response, provider: 'Gemini' | 'OpenAI'): Promise<ApiError> {
  let message = res.statusText
  try {
    const data = (await res.json()) as { error?: { message?: string; status?: string } }
    message = data.error?.message ?? message
  } catch {
    /* 본문이 JSON이 아닐 수 있다. */
  }
  return friendly(provider, res.status, message)
}

/* ------------------------------------------------------------------ */
/* 대본 생성                                                           */
/* ------------------------------------------------------------------ */

const TONE_GUIDE: Record<Tone, string> = {
  정보: '쓸모 있는 정보를 명확하게. 숫자·기간·주의점을 먼저 말한다.',
  썰: '이야기하듯 친근하게. "있잖아요" 같은 구어 리듬과 반전을 살린다.',
  리뷰: '직접 써 본 사람의 말투로. 장점 → 아쉬운 점 → 누구에게 맞는지 순서로.',
  이슈: '지금 화제라는 긴장감을 유지. 팩트 → 사람들 반응 → 남은 질문 순서로.',
}

export function buildScriptPrompt(req: ScriptRequest): string {
  const isProduct = req.mode === 'product'
  const product = req.product
  const featureLines = (product?.features ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

  const modeLine =
    req.mode === 'blog'
      ? `[모드] 네이버 블로그 글을 쇼츠로 재가공한다. 원문의 정보를 그대로 읽지 말고, 핵심만 뽑아 시청자 관점으로 다시 쓴다. 원문에 없는 사실은 만들지 않는다.`
      : isProduct
        ? `[모드] 상품 리뷰 쇼츠. 주어진 상품 정보를 소개하는 대본이다. 주어지지 않은 스펙·수치·판매량·후기는 지어내지 않는다. 모르는 값은 언급하지 않거나 "직접 확인"으로 처리한다. "최고", "완벽", "1위" 같은 광고성 단정은 쓰지 않는다.`
        : `[모드] 새 쇼츠 채널용 독립 대본. 주제만 주어졌으니 흥미로운 관점과 구체적 예시를 스스로 구성한다. 확인되지 않은 사실을 단정하지 않는다.`

  const blogBlock =
    req.mode === 'blog' && req.blogText.trim()
      ? `\n[원문]\n${req.blogText.slice(0, 7000)}\n`
      : req.mode === 'blog'
        ? `\n[원문 없음] 주제만으로 일반적인 정보를 구성한다.\n`
        : ''

  const productBlock = isProduct
    ? `\n[상품 정보]\n- 상품명: ${product?.name.trim() || '(없음 — 상품명 없이 일반적인 소개로 구성)'}\n- 가격: ${
        product?.price.trim() || '(모름 — 가격을 말하지 않는다)'
      }\n- 핵심 특징: ${
        featureLines.length
          ? `\n${featureLines
              .slice(0, 8)
              .map((line) => `  · ${line}`)
              .join('\n')}`
          : '(없음 — 상품명만 보고 누구나 공감할 장점 2~3개를 구성)'
      }\n`
    : ''

  const productRules = isProduct
    ? `1. 1번 장면은 3초 훅. "이거 사기 전에", "광고 아님"처럼 구매 직전의 망설임을 건드리는 공감·문제 제기로 시작한다. 인사 금지. 이 장면 duration은 3~4초.
2. 2~${Math.max(3, req.sceneCount - 2)}번 장면에서 핵심 스펙·장점을 2~3개 보여 준다. 한 장면에 하나만. 숫자·용량·재질은 [상품 정보]에 있는 것만 쓴다.
3. 마지막에서 두 번째 장면은 솔직한 아쉬운 점 한 줄. 상품 특성에 맞는 흔한 단점(무게·소음·크기·가격·배터리·세척 등)을 담백하게 말한다.
4. 마지막 장면은 구매 유도 CTA. 저장·댓글(가격 문의)·장바구니 중 하나를 부담 없이 권한다.
5. 전체 ${Math.max(5, req.sceneCount)}장면, 훅 → 장점 → 아쉬운 점 → CTA 순서를 지킨다.`
    : `1. 1번 장면은 3초 안에 손가락을 멈추게 하는 훅이다. 질문·반전·숫자 중 하나로 시작하고, 인사(\"안녕하세요\") 금지. 이 장면의 duration은 3~4초로 짧게 한다.
2. 2~${Math.max(2, req.sceneCount - 1)}번 장면은 한 장면에 한 가지 메시지. 정보는 구체적으로(숫자, 기간, 방법).
3. 마지막 장면은 CTA. 저장·팔로우·댓글 유도 중 하나를 자연스럽게.`

  return `너는 한국어 숏폼(유튜브 쇼츠·릴스·틱톡) 대본 작가다. 아래 조건으로 ${req.sceneCount}개 장면짜리 세로형 쇼츠 대본을 만든다.

${modeLine}
[주제] ${req.topic || (isProduct ? '상품 리뷰' : '')}
[타깃 시청자] ${req.target || '20~30대 한국인, 짧은 영상으로 정보를 얻고 싶은 사람'}
[톤] ${req.tone} — ${TONE_GUIDE[req.tone]}
[총 길이] 약 ${req.targetSeconds}초 (장면 ${req.sceneCount}개, 각 4~8초)
[화면 스타일] ${req.style === 'video' ? 'AI 영상 클립 위에 자막' : 'AI 이미지 슬라이드 위에 자막'}
${blogBlock}${productBlock}
[구성 규칙]
${productRules}
${isProduct ? 6 : 4}. narration은 실제로 읽을 말. 10~45자, 말하듯 자연스러운 구어체. 마침표로 끝낸다.
${isProduct ? 7 : 5}. subtitle은 화면에 띄울 자막. narration보다 짧게 8~22자, 핵심 단어만. 1번 장면 subtitle은 더 짧고 강하게(6~14자). 두 줄로 나눌 땐 "\\n" 사용.
${isProduct ? 8 : 6}. visualPrompt는 이미지/영상 생성용 영어 프롬프트. 장면 분위기, 피사체, 배경, 조명, 색감, 카메라를 구체적으로. 9:16 세로 구도. 글자·워터마크·로고는 넣지 말 것. 사람이 나오면 한국인 외모로 묘사.${
    isProduct ? ' 상품이 나오는 장면은 실제 제품 사진 같은 스튜디오 클로즈업으로 묘사한다.' : ''
  }
${isProduct ? 9 : 7}. duration은 그 장면의 초(정수). narration을 ${'`'}${'`'}${'`'}소리 내어 읽었을 때 길이에 맞춘다.
${isProduct ? 10 : 8}. 모든 장면의 duration 합이 ${Math.max(20, req.targetSeconds - 8)}~${req.targetSeconds + 8}초가 되게 한다.

[출력] 설명 없이 아래 JSON만 출력한다.
{"title":"영상 제목(20자 이내, 클릭하고 싶게)","scenes":[{"subtitle":"화면 자막","narration":"읽을 말","visualPrompt":"english visual prompt, vertical 9:16","duration":6}]}`
}

function coerceDraft(raw: unknown, sceneCount: number): Draft {
  const data = raw as { title?: unknown; scenes?: unknown }
  const list = Array.isArray(data?.scenes) ? data.scenes : []
  const scenes: DraftScene[] = list.slice(0, 12).map((item) => {
    const s = item as Record<string, unknown>
    const narration = String(s.narration ?? s.script ?? s.text ?? '').trim()
    const subtitle = String(s.subtitle ?? s.caption ?? s.onScreenText ?? narration).trim()
    const visualPrompt = String(s.visualPrompt ?? s.visual ?? s.imagePrompt ?? s.prompt ?? '').trim()
    const duration = clamp(Math.round(Number(s.duration ?? 6) || 6), 3, 12)
    return {
      subtitle: subtitle || narration.slice(0, 22),
      narration: narration || subtitle,
      visualPrompt: visualPrompt || `cinematic vertical 9:16 scene, ${subtitle}`,
      duration,
    }
  })
  const cleaned = scenes.filter((s) => s.subtitle || s.narration)
  if (!cleaned.length) throw new ApiError('대본을 읽지 못했어요. 다시 생성해 주세요.', 'unknown')
  cleaned[0].duration = clamp(cleaned[0].duration, 3, 5)
  return {
    title: String(data?.title ?? '').trim() || '새 쇼츠',
    scenes: cleaned.slice(0, Math.max(3, Math.min(8, sceneCount))),
  }
}

function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  const candidate = fenced ? fenced[1] : text
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) throw new ApiError('AI 응답에서 대본 JSON을 찾지 못했어요.', 'unknown')
  const slice = candidate.slice(start, end + 1)
  try {
    return JSON.parse(slice)
  } catch {
    throw new ApiError('AI 응답 형식이 예상과 달라요. 다시 생성해 주세요.', 'unknown')
  }
}

function geminiText(model: string, prompt: string, key: string): Promise<string> {
  return geminiTextWithFallback(key, model, prompt)
}

async function geminiTextOnce(key: string, model: string, prompt: string): Promise<string> {
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.95, responseMimeType: 'application/json', maxOutputTokens: 4096 },
  }
  let res = await postJson(url, { 'x-goog-api-key': key }, body)
  if (res.status === 400) {
    // 일부 모델은 responseMimeType을 지원하지 않는다.
    res = await postJson(url, { 'x-goog-api-key': key }, {
      contents: body.contents,
      generationConfig: { temperature: 0.95, maxOutputTokens: 4096 },
    })
  }
  if (!res.ok) throw await readError(res, 'Gemini')
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
    promptFeedback?: { blockReason?: string }
  }
  if (data.promptFeedback?.blockReason) throw new ApiError('Gemini가 이 주제를 안전 정책으로 거부했어요.', 'blocked')
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim()
  if (!text) throw new ApiError('Gemini가 빈 응답을 보냈어요. 다시 시도해 주세요.', 'unknown')
  return text
}

async function geminiTextWithFallback(key: string, model: string, prompt: string): Promise<string> {
  const chain = Array.from(
    new Set([model, 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-2.0-flash'].filter(Boolean)),
  )
  let lastError: unknown = null
  for (const m of chain) {
    try {
      return await geminiTextOnce(key, m, prompt)
    } catch (err) {
      lastError = err
      const kind = err instanceof ApiError ? err.kind : 'unknown'
      if (kind !== 'notfound') throw err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('대본 생성에 실패했어요.')
}

async function openaiText(settings: Settings, prompt: string): Promise<string> {
  const chain = Array.from(new Set([settings.openai.textModel, 'gpt-4.1-mini', 'gpt-4o-mini'].filter(Boolean)))
  let lastError: unknown = null
  for (const model of chain) {
    try {
      const res = await postJson(
        `${OPENAI_BASE}/chat/completions`,
        { Authorization: `Bearer ${settings.openai.key}` },
        {
          model,
          temperature: 0.95,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: '너는 한국어 숏폼 대본 작가다. 반드시 JSON 객체만 출력한다.' },
            { role: 'user', content: prompt },
          ],
        },
      )
      if (!res.ok) throw await readError(res, 'OpenAI')
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      const text = data.choices?.[0]?.message?.content?.trim()
      if (!text) throw new ApiError('OpenAI가 빈 응답을 보냈어요.', 'unknown')
      return text
    } catch (err) {
      lastError = err
      const kind = err instanceof ApiError ? err.kind : 'unknown'
      if (kind !== 'notfound') throw err
    }
  }
  throw lastError instanceof Error ? lastError : new Error('대본 생성에 실패했어요.')
}

export function isDemo(settings: Settings): boolean {
  if (settings.provider === 'gemini') return settings.demo || !settings.gemini.key.trim()
  return settings.demo || !settings.openai.key.trim()
}

export async function generateScript(settings: Settings, req: ScriptRequest): Promise<Draft> {
  if (isDemo(settings)) {
    const { demoDraft } = await import('./demo')
    await sleep(700)
    return demoDraft(req)
  }
  const prompt = buildScriptPrompt(req)
  const text =
    settings.provider === 'gemini'
      ? await geminiText(settings.gemini.textModel, prompt, settings.gemini.key.trim())
      : await openaiText(settings, prompt)
  return coerceDraft(extractJson(text), req.sceneCount)
}

/* ------------------------------------------------------------------ */
/* 이미지                                                              */
/* ------------------------------------------------------------------ */

async function geminiImageOnce(
  key: string,
  model: string,
  prompt: string,
  withConfig: boolean,
  modalities: string[] = ['IMAGE'],
): Promise<string> {
  const generationConfig: Record<string, unknown> = { responseModalities: modalities }
  if (withConfig) generationConfig.imageConfig = { aspectRatio: '9:16', imageSize: '1K' }
  const res = await postJson(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig,
  })
  if (!res.ok) throw await readError(res, 'Gemini')
  const data = (await res.json()) as {
    candidates?: {
      content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] }
      finishReason?: string
    }[]
  }
  for (const part of data.candidates?.[0]?.content?.parts ?? []) {
    const inline = part.inlineData
    if (inline?.data && inline.mimeType?.startsWith('image/')) {
      return `data:${inline.mimeType};base64,${inline.data}`
    }
  }
  throw new ApiError('이미지가 응답에 없어요. 프롬프트를 바꿔 다시 시도해 주세요.', 'blocked')
}

export async function generateImage(settings: Settings, prompt: string): Promise<string> {
  if (isDemo(settings)) {
    const { demoImage } = await import('./demo')
    await sleep(350)
    return demoImage(prompt)
  }
  if (settings.provider === 'gemini') {
    const key = settings.gemini.key.trim()
    const model = settings.gemini.imageModel
    try {
      return await geminiImageOnce(key, model, prompt, true)
    } catch (err) {
      const kind = err instanceof ApiError ? err.kind : 'unknown'
      if (kind === 'notfound') {
        return await geminiImageOnce(key, 'gemini-2.5-flash-image', prompt, true)
      }
      if (kind === 'unknown') {
        // imageConfig 또는 IMAGE 단독 모달리티를 지원하지 않는 모델을 위한 재시도
        try {
          return await geminiImageOnce(key, model, prompt, false)
        } catch {
          return await geminiImageOnce(key, model, prompt, true, ['TEXT', 'IMAGE'])
        }
      }
      throw err
    }
  }

  const res = await postJson(
    `${OPENAI_BASE}/images/generations`,
    { Authorization: `Bearer ${settings.openai.key}` },
    { model: settings.openai.imageModel, prompt, size: '1024x1536', n: 1 },
  )
  if (!res.ok) throw await readError(res, 'OpenAI')
  const data = (await res.json()) as { data?: { b64_json?: string; url?: string }[] }
  const item = data.data?.[0]
  if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`
  if (item?.url) {
    const img = await fetch(item.url)
    if (!img.ok) throw new ApiError('이미지를 내려받지 못했어요.', 'network')
    return await blobToDataUrl(await img.blob())
  }
  throw new ApiError('이미지가 응답에 없어요.', 'unknown')
}

/* ------------------------------------------------------------------ */
/* 음성(TTS)                                                           */
/* ------------------------------------------------------------------ */

function audioFromInline(mimeType: string, base64: string): string {
  const mime = mimeType.toLowerCase()
  if (mime.includes('wav')) return `data:audio/wav;base64,${base64}`
  if (mime.includes('mp3') || mime.includes('mpeg')) return `data:audio/mpeg;base64,${base64}`
  const rateMatch = /rate=(\d+)/.exec(mimeType)
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000
  const pcm = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const wav = pcm16ToWav(pcm, sampleRate)
  return URL.createObjectURL(wav)
}

async function geminiSpeechOnce(key: string, model: string, text: string, voice: string, voiceShape: 'prebuilt' | 'flat') {
  const voiceConfig = voiceShape === 'prebuilt' ? { prebuiltVoiceConfig: { voiceName: voice } } : { voice }
  const res = await postJson(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, {
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig },
    },
  })
  if (!res.ok) throw await readError(res, 'Gemini')
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] } }[]
  }
  for (const part of data.candidates?.[0]?.content?.parts ?? []) {
    const inline = part.inlineData
    if (inline?.data && (inline.mimeType?.startsWith('audio/') || !inline.mimeType)) {
      return audioFromInline(inline.mimeType ?? 'audio/L16;rate=24000', inline.data)
    }
  }
  throw new ApiError('음성이 응답에 없어요. 문장을 짧게 나눠 다시 시도해 주세요.', 'blocked')
}

export async function generateSpeech(
  settings: Settings,
  text: string,
  voice: string,
): Promise<{ dataUrl: string; duration: number }> {
  if (isDemo(settings)) {
    return { dataUrl: '', duration: estimateSpeechDuration(text) }
  }
  if (settings.provider === 'gemini') {
    const key = settings.gemini.key.trim()
    const model = settings.gemini.ttsModel
    let dataUrl: string
    try {
      dataUrl = await geminiSpeechOnce(key, model, text, voice, 'prebuilt')
    } catch (err) {
      const kind = err instanceof ApiError ? err.kind : 'unknown'
      if (kind === 'notfound') {
        dataUrl = await geminiSpeechOnce(key, 'gemini-2.5-flash-preview-tts', text, voice, 'prebuilt')
      } else if (kind === 'unknown') {
        dataUrl = await geminiSpeechOnce(key, model, text, voice, 'flat')
      } else {
        throw err
      }
    }
    try {
      const { duration } = await decodeAudio(dataUrl)
      return { dataUrl, duration }
    } catch {
      return { dataUrl, duration: estimateSpeechDuration(text) }
    }
  }

  const res = await postJson(
    `${OPENAI_BASE}/audio/speech`,
    { Authorization: `Bearer ${settings.openai.key}` },
    { model: settings.openai.ttsModel, voice, input: text, response_format: 'mp3' },
  )
  if (!res.ok) throw await readError(res, 'OpenAI')
  const blob = await res.blob()
  const dataUrl = await blobToDataUrl(blob)
  try {
    const { duration } = await decodeAudio(dataUrl)
    return { dataUrl, duration }
  } catch {
    return { dataUrl, duration: estimateSpeechDuration(text) }
  }
}

/* ------------------------------------------------------------------ */
/* 비디오 클립 (실험적)                                                 */
/* ------------------------------------------------------------------ */

export interface VideoResult {
  url: string
  note?: string
}

export async function generateVideo(
  settings: Settings,
  prompt: string,
  onProgress?: (message: string) => void,
): Promise<VideoResult> {
  if (isDemo(settings)) {
    // 데모 모드에서는 실제 영상 대신 정지 이미지에 줌·패닝을 넣은 클립처럼 보여준다.
    onProgress?.('데모 클립을 준비하는 중…')
    await sleep(600)
    return { url: '', note: 'demo' }
  }
  if (settings.provider !== 'gemini') {
    throw new ApiError('AI 영상 클립 생성은 Gemini API에서만 지원돼요. OpenAI는 이미지+자막 스타일을 사용해 주세요.', 'unknown')
  }
  const key = settings.gemini.key.trim()
  const model = settings.gemini.videoModel
  onProgress?.('영상 생성을 요청하는 중…')
  const res = await postJson(`${GEMINI_BASE}/models/${encodeURIComponent(model)}:predictLongRunning`, { 'x-goog-api-key': key }, {
    instances: [{ prompt }],
    parameters: { aspectRatio: '9:16', durationSeconds: '8', resolution: '720p' },
  })
  if (!res.ok) {
    const err = await readError(res, 'Gemini')
    if (err.kind === 'notfound') {
      throw new ApiError(
        `'${model}' 모델을 쓸 수 없어요. 설정에서 '모델 불러오기'로 Veo 계열 모델을 확인하거나, 클립을 직접 업로드해 주세요.`,
        'notfound',
      )
    }
    throw err
  }
  const op = (await res.json()) as { name?: string }
  if (!op.name) throw new ApiError('영상 생성 요청이 접수되지 않았어요.', 'unknown')

  const deadline = Date.now() + 6 * 60 * 1000
  while (Date.now() < deadline) {
    await sleep(8000)
    const poll = await fetch(`${GEMINI_BASE}/${op.name}`, { headers: { 'x-goog-api-key': key } })
    if (!poll.ok) throw await readError(poll, 'Gemini')
    const data = (await poll.json()) as {
      done?: boolean
      error?: { message?: string }
      response?: {
        generateVideoResponse?: {
          generatedSamples?: { video?: { uri?: string } }[]
          raiMediaFilteredReasons?: string[]
        }
      }
    }
    onProgress?.('영상 클립을 만드는 중… (최대 6분)')
    if (data.done) {
      const filtered = data.response?.generateVideoResponse?.raiMediaFilteredReasons
      if (filtered?.length) throw new ApiError(`안전 필터로 영상이 만들어지지 않았어요: ${filtered[0]}`, 'blocked')
      const uri = data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri
      if (!uri) throw new ApiError(data.error?.message ?? '영상 주소를 받지 못했어요.', 'unknown')
      let fileRes = await fetch(uri, { headers: { 'x-goog-api-key': key } }).catch(() => null)
      if (!fileRes || !fileRes.ok) {
        // CORS/헤더 문제가 있으면 키를 쿼리로 붙여 다시 시도한다.
        const sep = uri.includes('?') ? '&' : '?'
        fileRes = await fetch(`${uri}${sep}key=${encodeURIComponent(key)}`).catch(() => null)
      }
      if (!fileRes || !fileRes.ok) throw new ApiError('영상 파일을 내려받지 못했어요. (파일 접근 권한)', 'auth')
      const blob = await fileRes.blob()
      const tooBig = blob.size > 12 * 1024 * 1024
      return {
        url: tooBig ? URL.createObjectURL(blob) : await blobToDataUrl(blob),
        note: tooBig ? '용량이 커서 현재 세션에서만 유지돼요.' : undefined,
      }
    }
  }
  throw new ApiError('영상 생성이 6분 안에 끝나지 않았어요. 잠시 후 다시 시도해 주세요.', 'network')
}

/* ------------------------------------------------------------------ */
/* 유틸                                                                */
/* ------------------------------------------------------------------ */

export interface RemoteModel {
  id: string
  methods: string[]
}

export async function listGeminiModels(key: string): Promise<RemoteModel[]> {
  const res = await fetch(`${GEMINI_BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } })
  if (!res.ok) throw await readError(res, 'Gemini')
  const data = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] }
  return (data.models ?? [])
    .map((m) => ({
      id: (m.name ?? '').replace(/^models\//, ''),
      methods: m.supportedGenerationMethods ?? [],
    }))
    .filter((m) => m.id)
}

/** 네이버 블로그 등 CORS가 막힌 페이지를 텍스트로 가져오기 (r.jina.ai 리더 사용). */
export async function importFromUrl(rawUrl: string): Promise<string> {
  const url = rawUrl.trim()
  if (!/^https?:\/\//i.test(url)) throw new ApiError('http로 시작하는 주소를 넣어 주세요.', 'unknown')
  let res: Response
  try {
    res = await fetch(`https://r.jina.ai/${url}`, { headers: { Accept: 'text/plain' } })
  } catch {
    throw new ApiError('본문을 가져오지 못했어요. 블로그 글을 복사해 붙여넣어 주세요.', 'network')
  }
  if (!res.ok) throw new ApiError('본문을 가져오지 못했어요. 글 전체를 복사해 붙여넣어 주세요.', 'network')
  const text = (await res.text())
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 이미지 마크다운 제거
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/[*_`>]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (text.length < 80) throw new ApiError('본문이 너무 짧아요. 글 전체를 복사해 붙여넣어 주세요.', 'unknown')
  return text.slice(0, 12000)
}

export function scenesFromDraft(draft: Draft, previous?: Scene[]): Scene[] {
  return draft.scenes.map((s, i) => {
    const prev = previous?.[i]
    return {
      id: prev?.id ?? uid(),
      subtitle: s.subtitle,
      narration: s.narration,
      visualPrompt: s.visualPrompt,
      duration: s.duration,
      image: prev?.image,
      video: prev?.video,
      audio: prev?.audio,
      audioKind: prev?.audioKind,
      audioDuration: prev?.audioDuration,
      status: prev?.status ?? 'idle',
      error: undefined,
    }
  })
}

export function totalDuration(project: Project): number {
  return project.scenes.reduce((sum, s) => sum + (s.duration || 0), 0)
}

export { arrayBufferToBase64 }
