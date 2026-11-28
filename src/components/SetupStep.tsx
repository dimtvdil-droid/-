import { useState } from 'react'
import type { Project, Settings } from '../types'
import { TONES } from '../types'
import { importFromUrl } from '../lib/providers'
import { fetchProductInfo, isProductReady } from '../lib/product'
import { IconBlog, IconBolt, IconLayers, IconSparkles, IconTag, IconVideo, IconX } from './Icons'

export interface PresetKey {
  smallroom: { topic: string; target: string; tone: Project['tone'] }
}

interface Props {
  project: Project
  settings: Settings
  demo: boolean
  busy: string | null
  sceneCount: number
  targetSeconds: number
  onSceneCount: (n: number) => void
  onTargetSeconds: (n: number) => void
  onPatch: (patch: Partial<Project>) => void
  onGenerate: () => void
  onPreset: (key: 'smallroom' | 'aitools' | 'issue' | 'product') => void
  onOpenSettings: () => void
}

export function SetupStep({
  project,
  demo,
  busy,
  sceneCount,
  targetSeconds,
  onSceneCount,
  onTargetSeconds,
  onPatch,
  onGenerate,
  onPreset,
  onOpenSettings,
}: Props) {
  const [url, setUrl] = useState(project.blogSource)
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [productImporting, setProductImporting] = useState(false)
  const [productError, setProductError] = useState<string | null>(null)
  const [productNote, setProductNote] = useState<string | null>(null)

  const isProductMode = project.mode === 'product'
  const featureCount = project.product.features
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean).length

  const patchProduct = (patch: Partial<Project['product']>) => {
    onPatch({ product: { ...project.product, ...patch } })
  }

  const pullProduct = async () => {
    const link = project.product.url.trim()
    if (!link) return
    setProductImporting(true)
    setProductError(null)
    setProductNote(null)
    try {
      const { info, note } = await fetchProductInfo(link)
      patchProduct({
        url: link,
        name: info.name || project.product.name,
        price: info.price || project.product.price,
        features: info.features || project.product.features,
      })
      setProductNote(note ?? null)
    } catch (err) {
      setProductError(err instanceof Error ? err.message : '상품 정보를 가져오지 못했어요.')
    } finally {
      setProductImporting(false)
    }
  }

  const pullBlog = async () => {
    if (!url.trim()) return
    setImporting(true)
    setImportError(null)
    try {
      const text = await importFromUrl(url)
      onPatch({ blogText: text, blogSource: url })
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '본문을 가져오지 못했어요.')
    } finally {
      setImporting(false)
    }
  }

  const canGenerate = isProductMode
    ? isProductReady(project.product)
    : Boolean(project.topic.trim() || project.blogText.trim())

  return (
    <div className="stack">
      {demo && (
        <div className="notice">
          <IconBolt width={18} height={18} />
          <div>
            <strong>데모 모드로 체험 중</strong>
            <p>
              API 키 없이 대본·이미지·미리보기를 그대로 써 볼 수 있어요. 실제 AI 이미지와 음성으로 만들려면{' '}
              <button className="link" onClick={onOpenSettings}>설정에서 키를 등록</button>하세요.
            </p>
          </div>
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <span className="step-no">1</span>
          <div>
            <h2>무엇으로 만들까요?</h2>
            <p>블로그 글을 쇼츠로 바꾸거나, 상품 링크로 리뷰를 만들거나, 새 채널용 대본을 새로 씁니다.</p>
          </div>
        </div>

        <div className="mode-grid mode-grid-3">
          <button
            className={`mode-card ${project.mode === 'blog' ? 'active' : ''}`}
            onClick={() => onPatch({ mode: 'blog' })}
          >
            <IconBlog width={22} height={22} />
            <strong>블로그 연계</strong>
            <span>네이버 블로그 글 → 30~50초 쇼츠 대본</span>
          </button>
          <button
            className={`mode-card ${project.mode === 'product' ? 'active' : ''}`}
            onClick={() =>
              onPatch({ mode: 'product', tone: project.tone === '리뷰' ? project.tone : '리뷰' })
            }
          >
            <IconTag width={22} height={22} />
            <strong>상품 리뷰(링크)</strong>
            <span>상품 링크 → 훅·장점·아쉬운 점·구매 유도</span>
          </button>
          <button
            className={`mode-card ${project.mode === 'channel' ? 'active' : ''}`}
            onClick={() => onPatch({ mode: 'channel' })}
          >
            <IconSparkles width={22} height={22} />
            <strong>새 쇼츠 채널</strong>
            <span>주제 한 줄 → 바이럴 훅 중심 대본</span>
          </button>
        </div>

        {isProductMode ? (
          <div className="product-box">
            <div className="field-group">
              <label className="label">상품 링크</label>
              <div className="input-row">
                <input
                  className="input"
                  placeholder="https://www.coupang.com/... 또는 스마트스토어·네이버쇼핑 주소"
                  value={project.product.url}
                  onChange={(e) => patchProduct({ url: e.target.value })}
                  inputMode="url"
                />
                <button
                  className="btn btn-soft"
                  onClick={pullProduct}
                  disabled={productImporting || !project.product.url.trim()}
                >
                  {productImporting ? '가져오는 중…' : '상품 정보 가져오기'}
                </button>
              </div>
              {productError && <p className="hint error">{productError}</p>}
              {!productError && productNote && <p className="hint">{productNote}</p>}
              <p className="hint tiny">
                쿠팡·네이버 같은 페이지는 봇 차단으로 자동 수집이 자주 막혀요. 실패해도 아래에 직접 적으면
                그대로 대본이 나옵니다.
              </p>
            </div>

            <div className="grid-2">
              <div className="field-group">
                <label className="label">상품명</label>
                <input
                  className="input"
                  placeholder="예: 무선 핸디 청소기"
                  value={project.product.name}
                  onChange={(e) => patchProduct({ name: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="label">가격 (선택)</label>
                <input
                  className="input"
                  placeholder="예: 29,900원"
                  value={project.product.price}
                  onChange={(e) => patchProduct({ price: e.target.value })}
                />
              </div>
            </div>

            <div className="field-group">
              <label className="label">핵심 특징 (선택)</label>
              <textarea
                className="textarea"
                rows={3}
                placeholder={'한 줄에 하나씩 적어 주세요. 장점 장면으로 그대로 들어갑니다.\n예: 무선이라 이동이 편해요'}
                value={project.product.features}
                onChange={(e) => patchProduct({ features: e.target.value })}
              />
              <div className="row-between hint">
                <span>{featureCount}개 특징</span>
                <button className="link" onClick={() => patchProduct({ features: '' })}>
                  비우기
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {project.mode === 'blog' ? (
          <div className="field-group">
            <label className="label">블로그 글 본문</label>
            <div className="input-row">
              <input
                className="input"
                placeholder="https://blog.naver.com/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                inputMode="url"
              />
              <button className="btn btn-soft" onClick={pullBlog} disabled={importing || !url.trim()}>
                {importing ? '가져오는 중…' : '본문 가져오기'}
              </button>
            </div>
            {importError && <p className="hint error">{importError}</p>}
            <textarea
              className="textarea"
              rows={7}
              placeholder="블로그 글 전체를 복사해 붙여넣으세요. (주소로 자동 수집이 안 되면 이 방법이 가장 확실해요)"
              value={project.blogText}
              onChange={(e) => onPatch({ blogText: e.target.value })}
            />
            <div className="row-between hint">
              <span>{project.blogText.trim().length.toLocaleString()}자</span>
              <button className="link" onClick={() => onPatch({ blogText: '', blogSource: '' })}>
                비우기
              </button>
            </div>
          </div>
        ) : null}

        <div className={isProductMode ? '' : 'grid-2'}>
          {!isProductMode && (
            <div className="field-group">
              <label className="label">{project.mode === 'blog' ? '영상 주제 (선택)' : '주제'}</label>
              <input
                className="input"
                placeholder="예: 주방 수납, AI 툴 3개, 11월 이슈"
                value={project.topic}
                onChange={(e) => onPatch({ topic: e.target.value })}
              />
            </div>
          )}
          <div className="field-group">
            <label className="label">타깃 시청자</label>
            <input
              className="input"
              placeholder="예: 20~30대 직장인"
              value={project.target}
              onChange={(e) => onPatch({ target: e.target.value })}
            />
          </div>
        </div>

        <div className="field-group">
          <label className="label">톤</label>
          <div className="chips">
            {TONES.map((tone) => (
              <button
                key={tone}
                className={`chip ${project.tone === tone ? 'active' : ''}`}
                onClick={() => onPatch({ tone })}
              >
                {tone}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-2">
          <div className="field-group">
            <label className="label">장면 수</label>
            <div className="chips">
              {[5, 6, 7].map((n) => (
                <button
                  key={n}
                  className={`chip ${sceneCount === n ? 'active' : ''}`}
                  onClick={() => onSceneCount(n)}
                >
                  {n}장면
                </button>
              ))}
            </div>
          </div>
          <div className="field-group">
            <label className="label">길이</label>
            <div className="chips">
              {[30, 40, 50].map((n) => (
                <button
                  key={n}
                  className={`chip ${targetSeconds === n ? 'active' : ''}`}
                  onClick={() => onTargetSeconds(n)}
                >
                  약 {n}초
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <span className="step-no">2</span>
          <div>
            <h2>영상 스타일</h2>
            <p>이미지 슬라이드로 갈지, 움직이는 AI 클립으로 갈지 고르세요.</p>
          </div>
        </div>
        <div className="mode-grid">
          <button
            className={`mode-card ${project.style === 'slides' ? 'active' : ''}`}
            onClick={() => onPatch({ style: 'slides' })}
          >
            <IconLayers width={22} height={22} />
            <strong>슬라이드 쇼츠</strong>
            <span>AI 이미지 + 자막 + AI 목소리</span>
          </button>
          <button
            className={`mode-card ${project.style === 'video' ? 'active' : ''}`}
            onClick={() => onPatch({ style: 'video' })}
          >
            <IconVideo width={22} height={22} />
            <strong>AI 영상 클립</strong>
            <span>움직이는 클립 + 자막 + 오디오</span>
          </button>
        </div>
        {project.style === 'video' && (
          <p className="hint">
            클립 생성은 Gemini Veo 계열 모델이 필요해요(유료·장면당 수십 초). 키가 없거나 실패하면
            이미지에 줌·패닝을 넣은 클립처럼 보여주고, 직접 찍은 영상 파일을 장면마다 올릴 수도 있어요.
          </p>
        )}
      </section>

      <button className="btn btn-primary btn-lg" onClick={onGenerate} disabled={!!busy || !canGenerate}>
        <IconSparkles width={20} height={20} />
        {busy ?? (project.scenes.length ? '대본 다시 생성' : 'AI 대본 만들기')}
      </button>
      {!canGenerate && (
        <p className="hint center">
          {isProductMode
            ? '상품명을 넣거나 상품 정보를 가져와 주세요.'
            : '주제나 블로그 본문을 먼저 넣어 주세요.'}
        </p>
      )}

      <div className="preset-row">
        <span className="hint">예시로 채우기</span>
        <button className="chip" onClick={() => onPreset('smallroom')}>
          주방 수납
        </button>
        <button className="chip" onClick={() => onPreset('aitools')}>
          AI 툴 3개
        </button>
        <button className="chip" onClick={() => onPreset('issue')}>
          이슈 톤
        </button>
        <button className="chip" onClick={() => onPreset('product')}>
          상품 리뷰
        </button>
      </div>

      {project.scenes.length > 0 && (
        <p className="hint">
          <IconX width={14} height={14} /> 대본을 다시 만들면 기존 장면은 새 대본으로 바뀌고, 같은 순서의
          이미지·음성은 최대한 다시 붙여요.
        </p>
      )}
    </div>
  )
}
