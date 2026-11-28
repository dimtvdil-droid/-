import type { Project, Settings, SubtitleStyle } from '../types'
import { GEMINI_VOICES, OPENAI_VOICES } from '../types'
import { SUBTITLE_TEMPLATES } from '../lib/templates'
import { IconMic, IconSparkles } from './Icons'

interface Props {
  project: Project
  settings: Settings
  demo: boolean
  busy: string | null
  onPatch: (patch: Partial<Project>) => void
  onVoiceAll: () => void
  onOpenSettings: () => void
}

const COLORS = ['#ffffff', '#ffe066', '#ff8fab', '#8ef6c4', '#9ad6ff', '#141414']

export function StyleStep({ project, settings, demo, busy, onPatch, onVoiceAll, onOpenSettings }: Props) {
  const style = project.subtitle
  const patchStyle = (patch: Partial<SubtitleStyle>) => onPatch({ subtitle: { ...style, ...patch } })
  const voices = settings.provider === 'gemini' ? GEMINI_VOICES : OPENAI_VOICES
  const selectedVoice = settings.provider === 'gemini' ? project.voice.geminiVoice : project.voice.openaiVoice

  const setVoice = (voice: string) =>
    onPatch({
      voice:
        settings.provider === 'gemini'
          ? { ...project.voice, geminiVoice: voice }
          : { ...project.voice, openaiVoice: voice },
    })

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <span className="step-no">3</span>
          <div>
            <h2>자막 디자인</h2>
            <p>버튼 한 번으로 분위기를 바꾸고, 아래에서 세부 조정하세요.</p>
          </div>
        </div>

        <div className="template-grid">
          {SUBTITLE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              className={`template-card ${style.template === tpl.id ? 'active' : ''}`}
              onClick={() => onPatch({ subtitle: { ...tpl.style } })}
            >
              <div className={`tpl-preview tpl-${tpl.id}`}>
                <span className="tpl-sample">이거 하나면 끝</span>
              </div>
              <strong>{tpl.name}</strong>
              <span className="tpl-desc">{tpl.desc}</span>
            </button>
          ))}
        </div>

        <div className="field-group">
          <div className="row-between">
            <span className="label">글자 크기</span>
            <span className="hint">{style.fontSize}px</span>
          </div>
          <input
            className="range"
            type="range"
            min={34}
            max={96}
            step={2}
            value={style.fontSize}
            onChange={(e) => patchStyle({ fontSize: Number(e.target.value) })}
          />
        </div>

        <div className="grid-2">
          <div className="field-group">
            <span className="label">글자 색</span>
            <div className="swatches">
              {COLORS.map((color) => (
                <button
                  key={color}
                  className={`swatch ${style.color === color ? 'active' : ''}`}
                  style={{ background: color }}
                  onClick={() => patchStyle({ color })}
                  aria-label={`글자색 ${color}`}
                />
              ))}
              <input
                type="color"
                className="swatch-custom"
                value={style.color}
                onChange={(e) => patchStyle({ color: e.target.value })}
                aria-label="직접 고르기"
              />
            </div>
          </div>
          <div className="field-group">
            <span className="label">위치</span>
            <div className="chips">
              {([
                ['top', '위'],
                ['middle', '가운데'],
                ['bottom', '아래'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  className={`chip ${style.position === value ? 'active' : ''}`}
                  onClick={() => patchStyle({ position: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {style.template === 'clean' && (
          <div className="field-group">
            <span className="label">배경</span>
            <div className="chips">
              {([
                ['none', '없음'],
                ['box', '박스'],
                ['pill', '알약'],
                ['bar', '가로 바'],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  className={`chip ${style.bg === value ? 'active' : ''}`}
                  onClick={() => patchStyle({ bg: value })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid-2">
          <div className="field-group">
            <span className="label">
              {style.template === 'highlight' ? '강조 색' : '배경 색'}
            </span>
            <div className="swatches">
              {['#ffe066', '#000000', '#ff2d55', '#0b0b12', '#1f2937'].map((color) => (
                <button
                  key={color}
                  className={`swatch ${style.bgColor === color ? 'active' : ''}`}
                  style={{ background: color }}
                  onClick={() => patchStyle({ bgColor: color })}
                  aria-label={`배경색 ${color}`}
                />
              ))}
              <input
                type="color"
                className="swatch-custom"
                value={style.bgColor}
                onChange={(e) => patchStyle({ bgColor: e.target.value })}
                aria-label="배경색 직접 고르기"
              />
            </div>
          </div>
          <div className="field-group">
            <div className="row-between">
              <span className="label">
                {style.template === 'highlight' ? '강조 진하기' : '배경 불투명도'}
              </span>
              <span className="hint">{Math.round(style.bgOpacity * 100)}%</span>
            </div>
            <input
              className="range"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={style.bgOpacity}
              onChange={(e) => patchStyle({ bgOpacity: Number(e.target.value) })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <div className="row-between">
              <span className="label">외곽선</span>
              <span className="hint">{style.stroke}px</span>
            </div>
            <input
              className="range"
              type="range"
              min={0}
              max={16}
              step={1}
              value={style.stroke}
              onChange={(e) => patchStyle({ stroke: Number(e.target.value) })}
            />
          </div>
          <div className="field-group">
            <span className="label">글자 굵기</span>
            <div className="chips">
              <button className={`chip ${!style.bold ? 'active' : ''}`} onClick={() => patchStyle({ bold: false })}>
                보통
              </button>
              <button className={`chip ${style.bold ? 'active' : ''}`} onClick={() => patchStyle({ bold: true })}>
                굵게
              </button>
              <button
                className={`chip ${style.shadow ? 'active' : ''}`}
                onClick={() => patchStyle({ shadow: !style.shadow })}
              >
                그림자
              </button>
            </div>
          </div>
        </div>

        <label className="toggle-row compact">
          <input
            type="checkbox"
            checked={project.hookBadge}
            onChange={(e) => onPatch({ hookBadge: e.target.checked })}
          />
          <div>
            <strong>
              <IconSparkles width={15} height={15} /> 첫 장면 훅 강조
            </strong>
            <p>영상 첫 장면에 '첫 3초 훅' 배지와 노란 코너 프레임을 함께 그려요. (기본은 꺼짐)</p>
          </div>
        </label>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="step-no">4</span>
          <div>
            <h2>AI 목소리</h2>
            <p>
              {settings.provider === 'gemini' ? 'Gemini TTS' : 'OpenAI TTS'} ·{' '}
              <button className="link" onClick={onOpenSettings}>
                제공자·키 변경
              </button>
            </p>
          </div>
        </div>

        <div className="field-group">
          <span className="label">보이스</span>
          <select className="input" value={selectedVoice} onChange={(e) => setVoice(e.target.value)}>
            {voices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          {demo && <p className="hint">데모 모드에서는 이 브라우저의 한국어 음성으로 읽어 줘요.</p>}
        </div>

        <button className="btn btn-soft" onClick={onVoiceAll} disabled={!!busy || !project.scenes.length}>
          <IconMic width={18} height={18} /> 모든 장면 목소리 다시 만들기
        </button>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="step-no">5</span>
          <div>
            <h2>브랜드 표시</h2>
            <p>영상 왼쪽 위에 작게 표시돼요. 비워두면 나오지 않습니다.</p>
          </div>
        </div>
        <input
          className="input"
          placeholder="@dimtvdil · 작은방 연구소"
          value={project.watermark}
          onChange={(e) => onPatch({ watermark: e.target.value })}
          maxLength={24}
        />
      </section>
    </div>
  )
}
