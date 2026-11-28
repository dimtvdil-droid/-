import { useEffect, useMemo, useState } from 'react'
import type { Settings } from '../types'
import { DEFAULT_SETTINGS } from '../types'
import { listGeminiModels } from '../lib/providers'
import { IconX } from './Icons'

interface Props {
  open: boolean
  settings: Settings
  onClose: () => void
  onSave: (settings: Settings) => void
}

interface Suggestions {
  text: string[]
  image: string[]
  tts: string[]
  video: string[]
}

export function SettingsSheet({ open, settings, onClose, onSave }: Props) {
  const [draft, setDraft] = useState<Settings>(settings)
  const [showKey, setShowKey] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelError, setModelError] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null)

  useEffect(() => {
    if (open) {
      setDraft(settings)
      setSuggestions(null)
      setModelError(null)
    }
  }, [open, settings])

  const pending = useMemo(() => draft.demo || (!draft.gemini.key && !draft.openai.key), [draft])

  if (!open) return null

  const loadModels = async () => {
    setLoadingModels(true)
    setModelError(null)
    try {
      const models = await listGeminiModels(draft.gemini.key.trim())
      const pick = (re: RegExp, extra?: (m: (typeof models)[number]) => boolean) =>
        models
          .filter((m) => re.test(m.id) && (extra ? extra(m) : true))
          .map((m) => m.id)
          .slice(0, 8)
      setSuggestions({
        text: pick(/gemini-(?!.*(image|tts|embedding|vision|live|audio|banana|imagen))/),
        image: pick(/image|banana|imagen/),
        tts: pick(/tts/),
        video: pick(/veo|omni/),
      })
    } catch (err) {
      setModelError(err instanceof Error ? err.message : '모델 목록을 불러오지 못했어요.')
    } finally {
      setLoadingModels(false)
    }
  }

  const patch = (p: Partial<Settings>) => setDraft((d) => ({ ...d, ...p }))
  const patchGemini = (p: Partial<Settings['gemini']>) => setDraft((d) => ({ ...d, gemini: { ...d.gemini, ...p } }))
  const patchOpenAI = (p: Partial<Settings['openai']>) => setDraft((d) => ({ ...d, openai: { ...d.openai, ...p } }))

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="설정">
        <header className="sheet-head">
          <h2>설정</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <IconX width={18} height={18} />
          </button>
        </header>

        <div className="sheet-body">
          <div className="field-group">
            <span className="label">AI 제공자</span>
            <div className="chips">
              <button
                className={`chip ${draft.provider === 'gemini' ? 'active' : ''}`}
                onClick={() => patch({ provider: 'gemini' })}
              >
                Gemini
              </button>
              <button
                className={`chip ${draft.provider === 'openai' ? 'active' : ''}`}
                onClick={() => patch({ provider: 'openai' })}
              >
                OpenAI
              </button>
            </div>
            <p className="hint">
              대본·이미지·음성 모두 한 제공자로 처리해요. AI 영상 클립은 Gemini만 지원합니다.
            </p>
          </div>

          <label className="toggle-row">
            <input type="checkbox" checked={draft.demo} onChange={(e) => patch({ demo: e.target.checked })} />
            <div>
              <strong>데모 모드</strong>
              <p>키 없이 샘플 대본·이미지로 전체 흐름을 체험합니다. 실제 생성은 하지 않아요.</p>
            </div>
          </label>

          <div className="settings-block">
            <h3>Gemini</h3>
            <div className="field-group">
              <span className="label">API 키</span>
              <div className="input-row">
                <input
                  className="input"
                  type={showKey ? 'text' : 'password'}
                  placeholder="AIza..."
                  value={draft.gemini.key}
                  onChange={(e) => patchGemini({ key: e.target.value })}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button className="btn btn-ghost btn-sm" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? '숨기기' : '보기'}
                </button>
              </div>
              <p className="hint">
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  Google AI Studio에서 무료로 발급
                </a>{' '}
                · 키는 이 브라우저(localStorage)에만 저장되고 Google 서버로만 전송돼요.
              </p>
            </div>

            <div className="field-group">
              <div className="row-between">
                <span className="label">모델</span>
                <button className="link" onClick={loadModels} disabled={loadingModels || !draft.gemini.key.trim()}>
                  {loadingModels ? '불러오는 중…' : '모델 불러오기'}
                </button>
              </div>
              {modelError && <p className="hint error">{modelError}</p>}
              {suggestions && (
                <div className="suggestions">
                  {(['text', 'image', 'tts', 'video'] as const).map((key) => (
                    <div key={key} className="suggestion-row">
                      <span className="hint">{{ text: '대본', image: '이미지', tts: '음성', video: '영상' }[key]}</span>
                      {suggestions[key].length ? (
                        suggestions[key].map((id) => (
                          <button
                            key={id}
                            className="chip chip-xs"
                            onClick={() =>
                              patchGemini(
                                key === 'text'
                                  ? { textModel: id }
                                  : key === 'image'
                                    ? { imageModel: id }
                                    : key === 'tts'
                                      ? { ttsModel: id }
                                      : { videoModel: id },
                              )
                            }
                          >
                            {id.replace(/^gemini-/, '')}
                          </button>
                        ))
                      ) : (
                        <span className="hint">없음</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="grid-2">
                <label className="field-group">
                  <span className="label">대본 모델</span>
                  <input
                    className="input"
                    value={draft.gemini.textModel}
                    onChange={(e) => patchGemini({ textModel: e.target.value })}
                  />
                </label>
                <label className="field-group">
                  <span className="label">이미지 모델</span>
                  <input
                    className="input"
                    value={draft.gemini.imageModel}
                    onChange={(e) => patchGemini({ imageModel: e.target.value })}
                  />
                </label>
                <label className="field-group">
                  <span className="label">음성(TTS) 모델</span>
                  <input
                    className="input"
                    value={draft.gemini.ttsModel}
                    onChange={(e) => patchGemini({ ttsModel: e.target.value })}
                  />
                </label>
                <label className="field-group">
                  <span className="label">영상 모델</span>
                  <input
                    className="input"
                    value={draft.gemini.videoModel}
                    onChange={(e) => patchGemini({ videoModel: e.target.value })}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="settings-block">
            <h3>OpenAI</h3>
            <div className="field-group">
              <span className="label">API 키</span>
              <input
                className="input"
                type={showKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={draft.openai.key}
                onChange={(e) => patchOpenAI({ key: e.target.value })}
                autoComplete="off"
                spellCheck={false}
              />
              <p className="hint">
                <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">
                  OpenAI에서 키 발급
                </a>
                (유료) · 브라우저에서 바로 호출하므로 키 노출에 주의하세요.
              </p>
            </div>
            <div className="grid-2">
              <label className="field-group">
                <span className="label">대본 모델</span>
                <input
                  className="input"
                  value={draft.openai.textModel}
                  onChange={(e) => patchOpenAI({ textModel: e.target.value })}
                />
              </label>
              <label className="field-group">
                <span className="label">이미지 모델</span>
                <input
                  className="input"
                  value={draft.openai.imageModel}
                  onChange={(e) => patchOpenAI({ imageModel: e.target.value })}
                />
              </label>
              <label className="field-group">
                <span className="label">음성(TTS) 모델</span>
                <input
                  className="input"
                  value={draft.openai.ttsModel}
                  onChange={(e) => patchOpenAI({ ttsModel: e.target.value })}
                />
              </label>
            </div>
          </div>

          <div className="notice soft">
            <div>
              <strong>키 보관 안내</strong>
              <p>
                키는 서버로 보내지 않고 브라우저에만 저장돼요. 공용 PC에서는 사용 후 키를 지워 주세요.
                (설정을 비우면 데모 모드로 돌아갑니다.)
              </p>
            </div>
          </div>
        </div>

        <footer className="sheet-foot">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setDraft(structuredClone(DEFAULT_SETTINGS))
              setSuggestions(null)
            }}
          >
            초기화
          </button>
          <button className="btn btn-primary" onClick={() => onSave(draft)}>
            저장{pending ? ' (데모 모드)' : ''}
          </button>
        </footer>
      </div>
    </div>
  )
}
