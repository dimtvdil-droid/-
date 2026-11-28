import type { SubtitleStyle, SubtitleTemplate } from '../types'

export interface SubtitleTemplateDef {
  id: SubtitleTemplate
  name: string
  desc: string
  hint: string
  style: SubtitleStyle
}

/**
 * 원터치 자막 디자인 4종.
 * template 값에 따라 렌더러가 배경/강조 처리를 다르게 그린다.
 */
export const SUBTITLE_TEMPLATES: SubtitleTemplateDef[] = [
  {
    id: 'clean',
    name: '깔끔 기본형',
    desc: '정보·일상 모두 무난',
    hint: '반투명 박스 + 또렷한 흰 글씨',
    style: {
      template: 'clean',
      fontSize: 62,
      color: '#ffffff',
      bg: 'box',
      bgColor: '#0b0b12',
      bgOpacity: 0.55,
      position: 'bottom',
      bold: true,
      stroke: 5,
      shadow: true,
    },
  },
  {
    id: 'highlight',
    name: '노란 강조 박스',
    desc: '정보·리뷰에서 시선 집중',
    hint: '형광펜처럼 줄마다 노란 박스',
    style: {
      template: 'highlight',
      fontSize: 66,
      color: '#141414',
      bg: 'none',
      bgColor: '#ffe066',
      bgOpacity: 0.95,
      position: 'bottom',
      bold: true,
      stroke: 0,
      shadow: false,
    },
  },
  {
    id: 'news',
    name: '이슈·뉴스형',
    desc: '속보·이슈 톤에 강함',
    hint: '검정 띠 + 빨간 포인트',
    style: {
      template: 'news',
      fontSize: 58,
      color: '#ffffff',
      bg: 'bar',
      bgColor: '#0a0a0a',
      bgOpacity: 0.86,
      position: 'bottom',
      bold: true,
      stroke: 0,
      shadow: false,
    },
  },
  {
    id: 'soft',
    name: '감성·일상형',
    desc: '브이로그·썰에 어울림',
    hint: '배경 없이 부드러운 그림자',
    style: {
      template: 'soft',
      fontSize: 52,
      color: '#fdf6ec',
      bg: 'none',
      bgColor: '#000000',
      bgOpacity: 0.3,
      position: 'bottom',
      bold: false,
      stroke: 0,
      shadow: true,
    },
  },
]

export function templateStyle(id: SubtitleTemplate): SubtitleStyle {
  const found = SUBTITLE_TEMPLATES.find((t) => t.id === id)
  return { ...(found ?? SUBTITLE_TEMPLATES[0]).style }
}

export function templateName(id: SubtitleTemplate): string {
  return SUBTITLE_TEMPLATES.find((t) => t.id === id)?.name ?? '깔끔 기본형'
}
