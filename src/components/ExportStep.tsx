import { useRef, useState } from 'react'
import type { Project, Settings } from '../types'
import { convertToMp4 } from '../lib/ffmpeg'
import { exportProject, pickRecorderMime } from '../lib/render'
import { downloadProjectFile, readProjectFile } from '../lib/storage'
import { downloadBlob, formatTime, prettyBytes, safeFilename } from '../lib/utils'
import { totalDuration } from '../lib/providers'
import { IconDownload, IconSettings, IconSparkles, IconUpload, IconVideo } from './Icons'

interface Props {
  project: Project
  settings: Settings
  demo: boolean
  busy: string | null
  onPatch: (patch: Partial<Project>) => void
  onLoadProject: (project: Project) => void
  onOpenSettings: () => void
}

interface Result {
  blob: Blob
  url: string
  ext: string
  width: number
  height: number
  duration: number
}

export function ExportStep({ project, settings, demo, busy, onPatch, onLoadProject, onOpenSettings }: Props) {
  const [width, setWidth] = useState(1080)
  const [exporting, setExporting] = useState(false)
  const [phase, setPhase] = useState('대기 중')
  const [ratio, setRatio] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [converting, setConverting] = useState(false)
  const [convertRatio, setConvertRatio] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const total = totalDuration(project)
  const noImages = project.scenes.filter((s) => !s.image && !s.video).length
  const noVoice = project.scenes.filter((s) => !s.audio && s.audioKind !== 'browser').length
  const mime = pickRecorderMime()
  const canExport = project.scenes.length > 0 && !exporting && !busy

  const start = async () => {
    setError(null)
    if (result) URL.revokeObjectURL(result.url)
    setResult(null)
    setExporting(true)
    setRatio(0)
    setPhase('준비 중…')
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const out = await exportProject(project, {
        width,
        fps: 30,
        signal: controller.signal,
        onProgress: ({ phase: p, ratio: r }) => {
          setPhase(p)
          setRatio(r)
        },
      })
      const url = URL.createObjectURL(out.blob)
      setResult({ blob: out.blob, url, ext: out.ext, width: out.width, height: out.height, duration: out.duration })
    } catch (err) {
      setError(err instanceof Error ? err.message : '내보내기에 실패했어요.')
    } finally {
      setExporting(false)
      abortRef.current = null
    }
  }

  const convert = async () => {
    if (!result) return
    setConverting(true)
    setConvertRatio(0)
    setError(null)
    try {
      const mp4 = await convertToMp4(result.blob, setConvertRatio)
      URL.revokeObjectURL(result.url)
      setResult({ ...result, blob: mp4, url: URL.createObjectURL(mp4), ext: 'mp4' })
    } catch (err) {
      setError(
        err instanceof Error
          ? `MP4 변환에 실패했어요: ${err.message} (인터넷 연결이 필요해요. WebM으로 저장해도 대부분의 편집 앱에서 열려요.)`
          : 'MP4 변환에 실패했어요.',
      )
    } finally {
      setConverting(false)
    }
  }

  const copyScript = async () => {
    const text = project.scenes
      .map((s, i) => `${i + 1}. ${s.narration}\n   [자막] ${s.subtitle.replace(/\n/g, ' / ')}`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(`${project.title}\n\n${text}`)
      setPhase('대본을 클립보드에 복사했어요')
    } catch {
      setError('클립보드에 복사하지 못했어요.')
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <span className="step-no">6</span>
          <div>
            <h2>영상 정보</h2>
            <p>파일 이름과 화질을 정하고 내보내세요. 영상 길이만큼 실제로 녹화합니다.</p>
          </div>
        </div>
        <div className="field-group">
          <span className="label">제목 (파일 이름)</span>
          <input
            className="input"
            value={project.title}
            onChange={(e) => onPatch({ title: e.target.value })}
            placeholder="예: 주방 수납 3가지"
          />
        </div>
        <div className="grid-2">
          <div className="field-group">
            <span className="label">화질</span>
            <div className="chips">
              <button className={`chip ${width === 1080 ? 'active' : ''}`} onClick={() => setWidth(1080)}>
                1080×1920
              </button>
              <button className={`chip ${width === 720 ? 'active' : ''}`} onClick={() => setWidth(720)}>
                720×1280 (가벼움)
              </button>
            </div>
          </div>
          <div className="field-group">
            <span className="label">예상 정보</span>
            <p className="hint">
              {formatTime(total)} · {project.scenes.length}장면 · 30fps
            </p>
          </div>
        </div>

        {(noImages > 0 || noVoice > 0) && (
          <div className="notice soft">
            <div>
              <strong>아직 비어 있는 부분이 있어요</strong>
              <p>
                {noImages > 0 && `이미지 없는 장면 ${noImages}개. `}
                {noVoice > 0 && `목소리 없는 장면 ${noVoice}개. `}
                그대로 내보내면 자막과 배경만 나옵니다.
              </p>
            </div>
          </div>
        )}

        {demo && (
          <div className="notice soft">
            <div>
              <strong>데모 모드예요</strong>
              <p>
                대본·이미지는 샘플이라 결과물도 데모용이에요. 실제 이미지와 AI 목소리를 넣으려면{' '}
                <button className="link" onClick={onOpenSettings}>
                  API 키를 등록
                </button>
                하세요.
              </p>
            </div>
          </div>
        )}

        <button className="btn btn-primary btn-lg" onClick={start} disabled={!canExport}>
          <IconVideo width={20} height={20} />
          {exporting ? '내보내는 중…' : `${width === 1080 ? '1080p' : '720p'} MP4로 내보내기`}
        </button>

        {exporting && (
          <div className="export-progress">
            <div className="row-between">
              <span>{phase}</span>
              <span className="hint">{Math.round(ratio * 100)}%</span>
            </div>
            <div className="progress">
              <div className="progress-fill" style={{ width: `${ratio * 100}%` }} />
            </div>
            <button className="link" onClick={() => abortRef.current?.abort()}>
              취소
            </button>
          </div>
        )}

        {error && <p className="hint error">{error}</p>}

        {!exporting && !result && (
          <p className="hint">
            이 브라우저가 만드는 기본 형식은 <strong>{mime.ext.toUpperCase()}</strong>예요.
            {mime.ext === 'webm' && ' MP4가 필요하면 내보낸 뒤 [MP4로 변환]을 누르면 됩니다.'}
          </p>
        )}
      </section>

      {result && (
        <section className="card">
          <div className="card-head">
            <span className="step-no">✓</span>
            <div>
              <h2>내보내기 완료</h2>
              <p>
                {result.width}×{result.height} · {formatTime(result.duration)} · {prettyBytes(result.blob.size)} ·{' '}
                {result.ext.toUpperCase()}
              </p>
            </div>
          </div>
          <video className="result-video" src={result.url} controls playsInline />
          <div className="row gap-8 wrap">
            <button
              className="btn btn-primary"
              onClick={() =>
                downloadBlob(result.blob, `${safeFilename(project.title, 'shorts')}.${result.ext}`)
              }
            >
              <IconDownload width={18} height={18} /> {result.ext.toUpperCase()} 내려받기
            </button>
            {result.ext !== 'mp4' && (
              <button className="btn btn-soft" onClick={convert} disabled={converting}>
                {converting ? `MP4 변환 중… ${Math.round(convertRatio * 100)}%` : 'MP4로 변환'}
              </button>
            )}
            <button className="btn btn-ghost" onClick={start} disabled={exporting}>
              다시 내보내기
            </button>
          </div>
          {converting && (
            <div className="progress">
              <div className="progress-fill" style={{ width: `${convertRatio * 100}%` }} />
            </div>
          )}
          <p className="hint">
            폰에서는 내려받은 파일이 '다운로드' 폴더(아이폰은 '파일' 앱)에 저장돼요. 유튜브 쇼츠·릴스·틱톡
            업로드에 그대로 올릴 수 있어요.
          </p>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <span className="step-no">↺</span>
          <div>
            <h2>프로젝트 저장·불러오기</h2>
            <p>대본과 스타일은 이 브라우저에 자동 저장돼요. 이미지·음성까지 통째로 보관하려면 파일로 저장하세요.</p>
          </div>
        </div>
        <div className="row gap-8 wrap">
          <button className="btn btn-soft" onClick={() => downloadProjectFile(project)}>
            <IconDownload width={18} height={18} /> 프로젝트 파일 저장
          </button>
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            <IconUpload width={18} height={18} /> 불러오기
          </button>
          <button className="btn btn-ghost" onClick={copyScript}>
            대본 복사
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const loaded = await readProjectFile(file)
                onLoadProject(loaded)
              } catch (err) {
                setError(err instanceof Error ? err.message : '불러오지 못했어요.')
              }
            }}
          />
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="step-no">
            <IconSettings width={18} height={18} />
          </span>
          <div>
            <h2>다음 단계</h2>
            <p>업로드용 체크리스트</p>
          </div>
        </div>
        <ul className="checklist">
          <li>
            <IconSparkles width={16} height={16} /> 첫 3초 훅이 말로 끝나는지 확인했나요?
          </li>
          <li>
            <IconSparkles width={16} height={16} /> 자막이 화면 아래 UI에 가리지 않나요? (안전 영역 켜서 확인)
          </li>
          <li>
            <IconSparkles width={16} height={16} /> 유튜브 쇼츠라면 제목·해시태그 3개를 함께 올리세요.
          </li>
        </ul>
        <p className="hint">
          설정: {settings.provider === 'gemini' ? 'Gemini' : 'OpenAI'}
          {demo ? ' · 데모 모드' : ' · 실제 API 사용 중'}
        </p>
      </section>
    </div>
  )
}
