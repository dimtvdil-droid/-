import { useEffect, useRef, useState } from 'react'
import type { Project } from '../types'
import { ShortsPlayer } from '../lib/player'
import { formatTime } from '../lib/utils'
import { IconImage, IconPause, IconPlay } from './Icons'

interface Props {
  project: Project
}

export function PreviewCard({ project }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const playerRef = useRef<ShortsPlayer | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [total, setTotal] = useState(0)
  const [safe, setSafe] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!canvasRef.current) return
    const player = new ShortsPlayer(canvasRef.current, project, {
      onTick: (t, tot, isPlaying) => {
        setTime(t)
        setTotal(tot)
        setPlaying(isPlaying)
      },
      onEnd: () => setPlaying(false),
    })
    playerRef.current = player
    player.drawAt(0)
    setTotal(player.total)
    return () => {
      player.pause()
      playerRef.current = null
    }
    // 최초 1회만 생성하고, 프로젝트 변경은 아래 effect에서 반영한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const player = playerRef.current
    if (!player) return
    player.setProject(project)
    setTotal(player.total)
    if (!player.playing) {
      setTime(Math.min(player.time, player.total))
      setPlaying(false)
    }
  }, [project])

  useEffect(() => {
    playerRef.current?.setSafeArea(safe)
  }, [safe])

  const toggle = async () => {
    const player = playerRef.current
    if (!player) return
    if (player.playing) {
      player.pause()
      return
    }
    if (player.total <= 0.1) return
    if (player.time >= player.total - 0.05) player.seek(0)
    setLoading(true)
    try {
      await player.play()
    } finally {
      setLoading(false)
    }
  }

  const sceneStarts: number[] = []
  let acc = 0
  for (const s of project.scenes) {
    sceneStarts.push(acc)
    acc += Math.max(0.5, s.duration)
  }

  const empty = project.scenes.length === 0

  return (
    <div className="preview">
      <div className="preview-frame">
        {/* 미리보기는 540x960으로 그려 모바일에서도 부드럽게 움직이고, 내보낼 때는 1080x1920으로 다시 그립니다. */}
        <canvas ref={canvasRef} width={540} height={960} className="preview-canvas" />
        {empty && (
          <div className="preview-empty">
            <IconImage width={30} height={30} />
            <p>대본을 만들면<br />여기서 바로 미리 볼 수 있어요</p>
          </div>
        )}
      </div>

      <div className="preview-controls">
        <button className="btn-play" onClick={toggle} disabled={empty || loading} aria-label={playing ? '일시정지' : '재생'}>
          {playing ? <IconPause width={22} height={22} /> : <IconPlay width={22} height={22} />}
        </button>
        <input
          className="range range-time"
          type="range"
          min={0}
          max={Math.max(0.1, total)}
          step={0.05}
          value={Math.min(time, total)}
          onChange={(e) => playerRef.current?.seek(Number(e.target.value))}
          disabled={empty}
          aria-label="재생 위치"
        />
        <span className="time-label">
          {formatTime(time)} / {formatTime(total)}
        </span>
      </div>

      <div className="preview-meta">
        <div className="scene-dots">
          {project.scenes.map((s, i) => {
            const start = sceneStarts[i]
            const active = time >= start && time < start + Math.max(0.5, s.duration)
            return (
              <button
                key={s.id}
                className={`dot ${active ? 'active' : ''} ${s.image || s.video ? 'has-media' : ''} ${i === 0 ? 'hook' : ''}`}
                title={`${i + 1}장면 · ${s.duration}초`}
                onClick={() => playerRef.current?.seek(start)}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        <label className="switch">
          <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} />
          <span>안전 영역</span>
        </label>
      </div>
    </div>
  )
}
