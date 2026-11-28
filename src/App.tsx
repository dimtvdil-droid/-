import { useCallback, useEffect, useRef, useState } from 'react'
import type { Project, Scene, Settings, StyleKind } from './types'
import { emptyProject, loadProject, loadSettings, saveProject, saveSettings } from './lib/storage'
import {
  generateImage,
  generateScript,
  generateSpeech,
  generateVideo,
  isDemo,
  scenesFromDraft,
} from './lib/providers'
import { blobToDataUrl, estimateSpeechDuration, normalizeImage } from './lib/audio'
import { isProductReady, productHeadline } from './lib/product'
import { clamp, uid } from './lib/utils'
import { PreviewCard } from './components/PreviewCard'
import { SetupStep } from './components/SetupStep'
import { ScriptStep, type BatchState } from './components/ScriptStep'
import { StyleStep } from './components/StyleStep'
import { ExportStep } from './components/ExportStep'
import { SettingsSheet } from './components/SettingsSheet'
import { IconSettings, IconSparkles, IconX } from './components/Icons'

const STEPS = ['기획', '대본 편집', '스타일·목소리', '내보내기'] as const

interface Toast {
  kind: 'ok' | 'err' | 'info'
  text: string
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : '알 수 없는 오류가 발생했어요.'
}

function buildImagePrompt(scene: Scene, style: StyleKind): string {
  const core = scene.visualPrompt.trim() || scene.subtitle.trim() || 'everyday Korean lifestyle scene'
  return `${core}. Vertical 9:16 composition, 1080x1920, ${style === 'video' ? 'cinematic film still, ' : ''}high detail, natural lighting, no text, no captions, no watermark, no logo.`
}

const PRESETS = {
  smallroom: {
    mode: 'channel' as const,
    topic: '주방 수납, 이거 하나면 끝',
    target: '30~40대 주부',
    tone: '정보' as const,
    style: 'slides' as const,
  },
  aitools: {
    mode: 'channel' as const,
    topic: '요즘 실무에 쓰는 AI 툴 3개',
    target: '20~30대 직장인',
    tone: '정보' as const,
    style: 'slides' as const,
  },
  issue: {
    mode: 'channel' as const,
    topic: '이번 주 난리 난 이슈',
    target: '20~30대 뉴스 소비자',
    tone: '이슈' as const,
    style: 'video' as const,
  },
  product: {
    mode: 'product' as const,
    topic: '',
    target: '20~30대 1인 가구',
    tone: '리뷰' as const,
    style: 'slides' as const,
    product: {
      url: '',
      name: '무선 핸디 청소기',
      price: '39,900원',
      features: '무선이라 계단·차 안까지 그냥 들고 가요\n먼지통을 통째로 빼서 물로 씻어요\n무게가 가벼워 한 손으로도 됩니다',
    },
  },
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => loadSettings())
  const [project, setProject] = useState<Project>(() => loadProject() ?? emptyProject())
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [batch, setBatch] = useState<BatchState | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [sceneCount, setSceneCount] = useState(6)
  const [targetSeconds, setTargetSeconds] = useState(40)
  const [saved, setSaved] = useState<'idle' | 'saved' | 'partial'>('idle')

  const projectRef = useRef(project)
  projectRef.current = project
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const demo = isDemo(settings)

  const showToast = useCallback((kind: Toast['kind'], text: string) => {
    setToast({ kind, text })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 4200)
  }, [])

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  useEffect(() => {
    const id = setTimeout(() => {
      setSaved(saveProject(project) === 'full' ? 'saved' : 'partial')
    }, 600)
    return () => clearTimeout(id)
  }, [project])

  useEffect(() => {
    if (saved === 'idle') return
    const id = setTimeout(() => setSaved('idle'), 2200)
    return () => clearTimeout(id)
  }, [saved])

  const patchProject = useCallback((patch: Partial<Project>) => {
    setProject((p) => ({ ...p, ...patch }))
  }, [])

  const updateScene = useCallback((id: string, patch: Partial<Scene>) => {
    setProject((p) => ({
      ...p,
      scenes: p.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }))
  }, [])

  const replaceScenes = useCallback((scenes: Scene[]) => {
    setProject((p) => ({ ...p, scenes }))
  }, [])

  /* ---------------------------- 대본 ---------------------------- */

  const handleGenerate = async () => {
    const p = projectRef.current
    const isProductMode = p.mode === 'product'
    if (isProductMode ? !isProductReady(p.product) : !p.topic.trim() && !p.blogText.trim()) {
      showToast(
        'info',
        isProductMode ? '상품명을 넣거나 상품 정보를 먼저 가져와 주세요.' : '주제나 블로그 본문을 먼저 넣어 주세요.',
      )
      return
    }
    setBusy('대본을 쓰는 중…')
    try {
      const draft = await generateScript(settingsRef.current, {
        mode: p.mode,
        topic: isProductMode ? p.product.name.trim() || productHeadline(p.product) : p.topic,
        target: p.target,
        tone: p.tone,
        blogText: p.blogText,
        product: p.product,
        sceneCount,
        targetSeconds,
        style: p.style,
      })
      setProject((prev) => ({
        ...prev,
        title: draft.title || prev.title,
        scenes: scenesFromDraft(draft, prev.scenes),
      }))
      setStep(1)
      showToast('ok', `장면 ${draft.scenes.length}개 대본을 만들었어요.`)
    } catch (err) {
      showToast('err', errMessage(err))
    } finally {
      setBusy(null)
    }
  }

  /* ---------------------------- 미디어 ---------------------------- */

  const makeImage = useCallback(
    async (id: string) => {
      const scene = projectRef.current.scenes.find((s) => s.id === id)
      if (!scene) return
      updateScene(id, { status: 'image', error: undefined })
      try {
        const raw = await generateImage(settingsRef.current, buildImagePrompt(scene, projectRef.current.style))
        if (!raw) throw new Error('이미지를 받지 못했어요.')
        const image = await normalizeImage(raw)
        updateScene(id, { image, status: 'done' })
      } catch (err) {
        updateScene(id, { status: 'error', error: errMessage(err) })
        showToast('err', errMessage(err))
      }
    },
    [showToast, updateScene],
  )

  const makeVoice = useCallback(
    async (id: string) => {
      const scene = projectRef.current.scenes.find((s) => s.id === id)
      if (!scene) return
      const text = (scene.narration || scene.subtitle).trim()
      if (!text) {
        updateScene(id, { status: 'error', error: '읽을 말이 비어 있어요.' })
        return
      }
      updateScene(id, { status: 'voice', error: undefined })
      const s = settingsRef.current
      const p = projectRef.current
      const voice = s.provider === 'gemini' ? p.voice.geminiVoice : p.voice.openaiVoice
      try {
        if (isDemo(s)) {
          const duration = estimateSpeechDuration(text)
          updateScene(id, {
            audio: undefined,
            audioKind: 'browser',
            audioDuration: duration,
            duration: clamp(Math.round(duration + 0.6), 3, 20),
            status: 'done',
          })
          return
        }
        const { dataUrl, duration } = await generateSpeech(s, text, voice)
        updateScene(id, {
          audio: dataUrl,
          audioKind: 'clip',
          audioDuration: duration,
          duration: clamp(Math.round(duration + 0.5), 3, 20),
          status: 'done',
        })
      } catch (err) {
        updateScene(id, { status: 'error', error: errMessage(err) })
        showToast('err', errMessage(err))
      }
    },
    [showToast, updateScene],
  )

  const makeClip = useCallback(
    async (id: string) => {
      const scene = projectRef.current.scenes.find((s) => s.id === id)
      if (!scene) return
      const s = settingsRef.current
      if (isDemo(s)) {
        // 데모: 실제 영상 대신 이미지에 줌·패닝을 넣어 클립처럼 보여준다.
        await makeImage(id)
        showToast('info', '데모 모드예요. AI 클립 대신 이미지에 움직임을 넣었어요.')
        return
      }
      updateScene(id, { status: 'video', error: undefined })
      setBusy('AI 클립 생성 중…')
      try {
        const prompt = `${scene.visualPrompt || scene.subtitle}. Vertical 9:16 short-form video clip, 8 seconds, cinematic camera movement, no text, no watermark.`
        const result = await generateVideo(s, prompt, (msg) => setBusy(msg))
        updateScene(id, { video: result.url, status: 'done' })
        if (result.note && result.note !== 'demo') showToast('info', result.note)
        else showToast('ok', '클립을 만들었어요.')
      } catch (err) {
        updateScene(id, { status: 'error', error: errMessage(err) })
        showToast('err', errMessage(err))
      } finally {
        setBusy(null)
      }
    },
    [makeImage, showToast, updateScene],
  )

  const handleUpload = useCallback(
    async (id: string, file: File, kind: 'image' | 'video') => {
      try {
        if (kind === 'image') {
          const raw = await blobToDataUrl(file)
          const image = await normalizeImage(raw)
          updateScene(id, { image, status: 'done', error: undefined })
        } else {
          const url = file.size > 15 * 1024 * 1024 ? URL.createObjectURL(file) : await blobToDataUrl(file)
          updateScene(id, { video: url, status: 'done', error: undefined })
        }
        showToast('ok', kind === 'image' ? '이미지를 넣었어요.' : '영상을 넣었어요.')
      } catch (err) {
        showToast('err', errMessage(err))
      }
    },
    [showToast, updateScene],
  )

  const runBatch = useCallback(
    async (label: string, ids: string[], task: (id: string) => Promise<void>) => {
      if (!ids.length) {
        showToast('info', '먼저 대본을 만들어 주세요.')
        return
      }
      setBatch({ label, done: 0, total: ids.length })
      try {
        for (let i = 0; i < ids.length; i += 1) {
          await task(ids[i])
          setBatch({ label, done: i + 1, total: ids.length })
        }
        showToast('ok', `${label} 완료 (${ids.length}개)`)
      } finally {
        setBatch(null)
      }
    },
    [showToast],
  )

  const makeAllImages = () =>
    runBatch(
      '이미지 생성',
      projectRef.current.scenes.filter((s) => !s.image && !s.video).map((s) => s.id),
      makeImage,
    )

  const makeAllVoices = () =>
    runBatch(
      '목소리 생성',
      projectRef.current.scenes.filter((s) => s.audioKind !== 'clip' && !s.audio).map((s) => s.id),
      makeVoice,
    )

  const fitDurations = () => {
    const scenes = projectRef.current.scenes.map((s) =>
      s.audioDuration ? { ...s, duration: clamp(Math.round(s.audioDuration + 0.5), 2, 20) } : s,
    )
    replaceScenes(scenes)
    showToast('ok', '목소리 길이에 장면 시간을 맞췄어요.')
  }

  /* ---------------------------- 장면 편집 ---------------------------- */

  const addScene = () => {
    const last = projectRef.current.scenes[projectRef.current.scenes.length - 1]
    const scene: Scene = {
      id: uid(),
      subtitle: '새 장면 자막',
      narration: '',
      visualPrompt: last?.visualPrompt ?? 'everyday Korean lifestyle scene, natural light, vertical 9:16',
      duration: 5,
      status: 'idle',
    }
    replaceScenes([...projectRef.current.scenes, scene])
  }

  const deleteScene = (id: string) => {
    if (projectRef.current.scenes.length <= 1) {
      showToast('info', '장면이 최소 1개는 있어야 해요.')
      return
    }
    replaceScenes(projectRef.current.scenes.filter((s) => s.id !== id))
  }

  const moveScene = (id: string, dir: -1 | 1) => {
    const scenes = [...projectRef.current.scenes]
    const index = scenes.findIndex((s) => s.id === id)
    const next = index + dir
    if (index < 0 || next < 0 || next >= scenes.length) return
    const [item] = scenes.splice(index, 1)
    scenes.splice(next, 0, item)
    replaceScenes(scenes)
  }

  const applyPreset = (key: keyof typeof PRESETS) => {
    setProject((p) => ({ ...p, ...PRESETS[key] }))
  }

  const handleSaveSettings = (next: Settings) => {
    setSettings(next)
    setSettingsOpen(false)
    showToast('ok', next.demo || (!next.gemini.key && !next.openai.key) ? '데모 모드로 저장했어요.' : 'API 설정을 저장했어요.')
  }

  const totalSeconds = project.scenes.reduce((sum, s) => sum + (s.duration || 0), 0)

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark">
              <IconSparkles width={18} height={18} />
            </span>
            <div className="brand-text">
              <strong>AI 쇼츠 스튜디오</strong>
              <span>블로그·상품 → 30초 쇼츠</span>
            </div>
          </div>
          <div className="topbar-actions">
            <span className={`save-dot ${saved === 'partial' ? 'warn' : ''}`}>
              {saved === 'partial' ? '텍스트만 저장됨' : saved === 'saved' ? '자동 저장됨' : demo ? '데모 모드' : 'API 연결'}
            </span>
            <button className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="설정">
              <IconSettings width={19} height={19} />
            </button>
          </div>
        </div>
      </header>

      <div className="app-inner">
        <nav className="steps" aria-label="진행 단계">
          {STEPS.map((label, i) => (
            <button
              key={label}
              className={`step ${step === i ? 'active' : ''} ${i < step ? 'done' : ''}`}
              onClick={() => setStep(i)}
            >
              <span className="step-num">{i < step ? '✓' : i + 1}</span>
              <span className="step-label">{label}</span>
            </button>
          ))}
        </nav>

        <div className="content">
          <main className="main">
            {step === 0 && (
              <SetupStep
                project={project}
                settings={settings}
                demo={demo}
                busy={busy}
                sceneCount={sceneCount}
                targetSeconds={targetSeconds}
                onSceneCount={setSceneCount}
                onTargetSeconds={setTargetSeconds}
                onPatch={patchProject}
                onGenerate={handleGenerate}
                onPreset={applyPreset}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {step === 1 &&
              (project.scenes.length ? (
                <ScriptStep
                  project={project}
                  busy={busy}
                  batch={batch}
                  demo={demo}
                  onPatchScene={updateScene}
                  onAddScene={addScene}
                  onDeleteScene={deleteScene}
                  onMoveScene={moveScene}
                  onMakeImage={makeImage}
                  onMakeVoice={makeVoice}
                  onMakeClip={makeClip}
                  onUpload={handleUpload}
                  onMakeAllImages={makeAllImages}
                  onMakeAllVoices={makeAllVoices}
                  onFitDurations={fitDurations}
                />
              ) : (
                <div className="empty-state">
                  <h2>아직 대본이 없어요</h2>
                  <p>1단계에서 주제나 블로그 글을 넣고 AI 대본을 만들어 보세요.</p>
                  <button className="btn btn-primary" onClick={() => setStep(0)}>
                    기획으로 돌아가기
                  </button>
                </div>
              ))}

            {step === 2 && (
              <StyleStep
                project={project}
                settings={settings}
                demo={demo}
                busy={busy}
                onPatch={patchProject}
                onVoiceAll={makeAllVoices}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {step === 3 && (
              <ExportStep
                project={project}
                settings={settings}
                demo={demo}
                busy={busy}
                onPatch={patchProject}
                onLoadProject={(p) => {
                  setProject(p)
                  setStep(1)
                  showToast('ok', '프로젝트를 불러왔어요.')
                }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            <div className="step-nav">
              <button className="btn btn-ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
                이전
              </button>
              <span className="hint">
                {project.scenes.length}장면 · 약 {Math.round(totalSeconds)}초
              </span>
              <button
                className="btn btn-soft"
                onClick={() => setStep(Math.min(STEPS.length - 1, step + 1))}
                disabled={step === STEPS.length - 1 || (step === 1 && !project.scenes.length)}
              >
                다음
              </button>
            </div>
          </main>

          <aside className="aside">
            <div className="aside-inner">
              <div className="aside-head">
                <h3>미리보기</h3>
                <span className="badge">{project.style === 'slides' ? '슬라이드' : 'AI 클립'}</span>
              </div>
              <PreviewCard project={project} />
              <p className="hint tiny">
                세로 9:16 · 자막 위치는 '스타일' 단계에서 조절할 수 있어요.
              </p>
            </div>
          </aside>
        </div>
      </div>

      <button className="fab" onClick={() => setPreviewOpen(true)}>
        미리보기
      </button>

      {previewOpen && (
        <div className="sheet-backdrop" onClick={() => setPreviewOpen(false)} role="presentation">
          <div className="preview-sheet" onClick={(e) => e.stopPropagation()}>
            <header className="sheet-head">
              <h2>미리보기</h2>
              <button className="icon-btn" onClick={() => setPreviewOpen(false)} aria-label="닫기">
                <IconX width={18} height={18} />
              </button>
            </header>
            <PreviewCard project={project} />
          </div>
        </div>
      )}

      <SettingsSheet
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      {busy && (
        <div className="busy-pill">
          <span className="spinner" />
          {busy}
        </div>
      )}

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  )
}
