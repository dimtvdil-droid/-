import { useRef } from 'react'
import type { Project, Scene } from '../types'
import { totalDuration } from '../lib/providers'
import { formatTime } from '../lib/utils'
import { IconImage, IconMic, IconPlus, IconTrash, IconUpload, IconVideo } from './Icons'

export interface BatchState {
  label: string
  done: number
  total: number
}

interface Props {
  project: Project
  busy: string | null
  batch: BatchState | null
  demo: boolean
  onPatchScene: (id: string, patch: Partial<Scene>) => void
  onAddScene: () => void
  onDeleteScene: (id: string) => void
  onMoveScene: (id: string, dir: -1 | 1) => void
  onMakeImage: (id: string) => void
  onMakeVoice: (id: string) => void
  onMakeClip: (id: string) => void
  onUpload: (id: string, file: File, kind: 'image' | 'video') => void
  onMakeAllImages: () => void
  onMakeAllVoices: () => void
  onFitDurations: () => void
}

const STATUS_LABEL: Record<Scene['status'], string> = {
  idle: '대기',
  image: '이미지 생성 중',
  voice: '음성 생성 중',
  video: '클립 생성 중',
  done: '준비됨',
  error: '오류',
}

export function ScriptStep({
  project,
  busy,
  batch,
  demo,
  onPatchScene,
  onAddScene,
  onDeleteScene,
  onMoveScene,
  onMakeImage,
  onMakeVoice,
  onMakeClip,
  onUpload,
  onMakeAllImages,
  onMakeAllVoices,
  onFitDurations,
}: Props) {
  const noImages = project.scenes.filter((s) => !s.image && !s.video).length
  const noVoice = project.scenes.filter((s) => !s.audio && s.audioKind !== 'browser').length
  const total = totalDuration(project)

  return (
    <div className="stack">
      <div className="card card-tight">
        <div className="row-between wrap">
          <div>
            <h2 className="h2-inline">장면 {project.scenes.length}개</h2>
            <span className="hint"> · 총 {formatTime(total)} (약 {Math.round(total)}초)</span>
          </div>
          <div className="row gap-8 wrap">
            <button className="btn btn-soft btn-sm" onClick={onMakeAllImages} disabled={!!busy || !project.scenes.length}>
              <IconImage width={16} height={16} /> 이미지 전체
            </button>
            <button className="btn btn-soft btn-sm" onClick={onMakeAllVoices} disabled={!!busy || !project.scenes.length}>
              <IconMic width={16} height={16} /> 음성 전체
            </button>
            <button className="btn btn-soft btn-sm" onClick={onFitDurations} disabled={!project.scenes.length}>
              음성 길이에 맞추기
            </button>
          </div>
        </div>

        {batch && (
          <div className="batch">
            <div className="row-between">
              <span>{batch.label}</span>
              <span className="hint">
                {batch.done}/{batch.total}
              </span>
            </div>
            <div className="progress">
              <div className="progress-fill" style={{ width: `${(batch.done / Math.max(1, batch.total)) * 100}%` }} />
            </div>
          </div>
        )}

        {(noImages > 0 || noVoice > 0) && (
          <p className="hint">
            {noImages > 0 ? `이미지 없는 장면 ${noImages}개` : ''}
            {noImages > 0 && noVoice > 0 ? ' · ' : ''}
            {noVoice > 0 ? `목소리 없는 장면 ${noVoice}개` : ''}
            {demo && ' — 데모 모드에서는 목소리가 브라우저 음성으로만 재생되고 영상에는 들어가지 않아요.'}
          </p>
        )}
      </div>

      {project.scenes.map((scene, index) => (
        <SceneCard
          key={scene.id}
          scene={scene}
          index={index}
          total={project.scenes.length}
          styleKind={project.style}
          busy={!!busy}
          demo={demo}
          onPatch={(patch) => onPatchScene(scene.id, patch)}
          onDelete={() => onDeleteScene(scene.id)}
          onMove={(dir) => onMoveScene(scene.id, dir)}
          onMakeImage={() => onMakeImage(scene.id)}
          onMakeVoice={() => onMakeVoice(scene.id)}
          onMakeClip={() => onMakeClip(scene.id)}
          onUpload={(file, kind) => onUpload(scene.id, file, kind)}
        />
      ))}

      <button className="btn btn-ghost btn-block" onClick={onAddScene}>
        <IconPlus width={18} height={18} /> 장면 추가
      </button>
    </div>
  )
}

interface SceneCardProps {
  scene: Scene
  index: number
  total: number
  styleKind: Project['style']
  busy: boolean
  demo: boolean
  onPatch: (patch: Partial<Scene>) => void
  onDelete: () => void
  onMove: (dir: -1 | 1) => void
  onMakeImage: () => void
  onMakeVoice: () => void
  onMakeClip: () => void
  onUpload: (file: File, kind: 'image' | 'video') => void
}

function SceneCard({
  scene,
  index,
  total,
  styleKind,
  busy,
  demo,
  onPatch,
  onDelete,
  onMove,
  onMakeImage,
  onMakeVoice,
  onMakeClip,
  onUpload,
}: SceneCardProps) {
  const imageInput = useRef<HTMLInputElement>(null)
  const videoInput = useRef<HTMLInputElement>(null)
  const busyThis = scene.status === 'image' || scene.status === 'voice' || scene.status === 'video'

  return (
    <article className={`scene-card ${busyThis ? 'is-busy' : ''} ${index === 0 ? 'is-hook' : ''}`}>
      {index === 0 && (
        <div className="hook-flag">
          <span className="hook-badge">첫 3초 훅</span>
          <span className="hint">인사 대신 질문·숫자·반전으로 시작하면 이탈이 줄어요.</span>
        </div>
      )}
      <header className="scene-head">
        <div className="scene-index">{String(index + 1).padStart(2, '0')}</div>
        <div className="scene-title">
          <span className="scene-sub">{scene.subtitle.split('\n')[0].slice(0, 28) || '새 장면'}</span>
          <span className={`status status-${scene.status}`}>{STATUS_LABEL[scene.status]}</span>
        </div>
        <div className="scene-tools">
          <label className="duration-field">
            <input
              className="input input-num"
              type="number"
              min={1}
              max={20}
              step={1}
              value={scene.duration}
              onChange={(e) => onPatch({ duration: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })}
            />
            <span>초</span>
          </label>
          <button className="icon-btn" onClick={() => onMove(-1)} disabled={index === 0} aria-label="위로">
            ↑
          </button>
          <button className="icon-btn" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="아래로">
            ↓
          </button>
          <button className="icon-btn danger" onClick={onDelete} aria-label="삭제">
            <IconTrash width={16} height={16} />
          </button>
        </div>
      </header>

      <div className="scene-body">
        <div className="scene-fields">
          <label className="field-group">
            <span className="label">화면 자막</span>
            <textarea
              className="textarea textarea-sm"
              rows={2}
              value={scene.subtitle}
              onChange={(e) => onPatch({ subtitle: e.target.value })}
              placeholder="화면에 크게 띄울 문구"
            />
          </label>
          <label className="field-group">
            <span className="label">읽을 말 (AI 목소리)</span>
            <textarea
              className="textarea textarea-sm"
              rows={2}
              value={scene.narration}
              onChange={(e) => onPatch({ narration: e.target.value })}
              placeholder="자막과 별개로 실제로 읽히는 문장"
            />
          </label>
          <label className="field-group">
            <span className="label">비주얼 프롬프트 (영어)</span>
            <textarea
              className="textarea textarea-sm"
              rows={2}
              value={scene.visualPrompt}
              onChange={(e) => onPatch({ visualPrompt: e.target.value })}
              placeholder="cinematic close up of ..., vertical 9:16"
            />
          </label>
        </div>

        <div className="scene-media">
          {scene.video ? (
            <video className="media-thumb" src={scene.video} muted loop playsInline autoPlay />
          ) : scene.image ? (
            <img className="media-thumb" src={scene.image} alt={`${index + 1}장면 이미지`} />
          ) : (
            <div className="media-thumb placeholder">
              <IconImage width={22} height={22} />
              <span>미디어 없음</span>
            </div>
          )}
          {scene.audioDuration ? (
            <span className="media-badge">음성 {scene.audioDuration.toFixed(1)}초</span>
          ) : null}
        </div>
      </div>

      <div className="scene-actions">
        <button className="btn btn-soft btn-sm" onClick={onMakeImage} disabled={busy}>
          <IconImage width={15} height={15} /> 이미지
        </button>
        <button className="btn btn-soft btn-sm" onClick={onMakeVoice} disabled={busy}>
          <IconMic width={15} height={15} /> 목소리
        </button>
        {styleKind === 'video' && (
          <button className="btn btn-soft btn-sm" onClick={onMakeClip} disabled={busy}>
            <IconVideo width={15} height={15} /> 클립
          </button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={() => imageInput.current?.click()}>
          <IconUpload width={15} height={15} /> 이미지 올리기
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => videoInput.current?.click()}>
          <IconUpload width={15} height={15} /> 영상 올리기
        </button>
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file, 'image')
            e.target.value = ''
          }}
        />
        <input
          ref={videoInput}
          type="file"
          accept="video/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file, 'video')
            e.target.value = ''
          }}
        />
      </div>

      {scene.error && <p className="hint error">{scene.error}</p>}
      {demo && scene.audioKind === 'browser' && (
        <p className="hint">데모 음성은 이 브라우저에서만 들리고, 내보낸 영상에는 들어가지 않아요.</p>
      )}
    </article>
  )
}
