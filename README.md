# 🎬 AI 쇼츠 스튜디오

블로그 글 한 편, 상품 링크 하나, 혹은 주제 한 줄로 **세로형 쇼츠(9:16)** 를 만드는 웹앱입니다.
대본 → 장면별 이미지/영상 → AI 목소리 → 자막 → **MP4 내보내기**까지 폰 브라우저에서 끝납니다.
서버가 필요 없어서 GitHub Pages·Vercel 같은 무료 정적 호스팅에 그대로 올릴 수 있습니다.

- 🧠 **대본 자동 생성** — 블로그 연계 모드(본문 → 5~7장면 요약 대본) / 상품 리뷰 모드(링크 → 소개 대본) / 새 채널 모드(주제·타깃·톤)
- 🛍️ **상품 링크 리뷰** — 상품 주소를 넣으면 상품명·가격·핵심 특징을 읽어와 `훅 → 장점 2~3 → 아쉬운 점 한 줄 → 구매 유도` 구성의 5~7장면 대본을 만듭니다. 자동 수집이 막히면 상품명·가격·특징을 직접 적어 같은 결과를 얻을 수 있습니다.
- 🎯 **첫 3초 훅** — 첫 장면은 훅 배지·짧은 길이(3~4초)로 자동 구성, 원하면 영상에 배지까지
- 🎨 **자막 디자인 4종** — 깔끔 기본형 · 노란 강조 박스 · 이슈/뉴스형 · 감성/일상형 (원터치)
- 🖼️ **AI 이미지 / AI 영상 클립** — Gemini 이미지(나노 바나나 계열), Veo 계열 클립, 직접 업로드도 가능
- 🔊 **AI 목소리** — Gemini TTS 또는 OpenAI TTS, 장면별 생성 및 길이 자동 맞춤
- ✂️ **브라우저 렌더링** — Canvas + MediaRecorder로 MP4/WebM 즉시 생성, 필요하면 ffmpeg.wasm으로 MP4 변환
- 📱 **모바일 우선 UI** — 390px 폰 화면에서도 편집·미리보기·내보내기 가능
- 🧪 **데모 모드** — API 키가 없어도 샘플 대본·이미지로 전체 흐름 체험

---

## 1. 빠른 시작 (로컬)

```bash
# Node 20 이상
npm install
npm run dev      # http://localhost:5173/ai-shorts-studio/
```

빌드/검증:

```bash
npm run typecheck   # TypeScript
npm run build       # dist/ 생성 (tsc --noEmit + vite build)
npm run preview     # 빌드 결과 미리보기
```

로컬에서 루트(`/`)로 띄우고 싶다면 `VITE_BASE=/ npm run dev`.

## 2. API 키 설정

앱 우측 상단 **⚙ 설정**에서 넣습니다. 키는 **브라우저 localStorage에만** 저장되고,
요청은 Google/OpenAI 서버로만 직접 전송됩니다(중간 서버 없음).

| 제공자 | 키 발급 | 지원 기능 |
| --- | --- | --- |
| **Gemini** (권장) | <https://aistudio.google.com/apikey> 무료 티어 | 대본 · 이미지 · 음성 · 영상 클립 |
| **OpenAI** | <https://platform.openai.com/api-keys> (유료) | 대본 · 이미지 · 음성 |

- 키를 넣고 **모델 불러오기**를 누르면 그 키로 실제 사용 가능한 모델 목록이 떠서, 카테고리(대본/이미지/음성/영상)별로 눌러 지정할 수 있습니다.
  모델 이름이 바뀌거나 오류가 나면 이 버튼부터 눌러 주세요.
- 기본값(변경될 수 있음):
  - 대본 `gemini-3.5-flash-lite` · 이미지 `gemini-2.5-flash-image` · 음성 `gemini-2.5-flash-preview-tts` · 영상 `veo-3.1-fast-generate-preview`
  - OpenAI: 대본 `gpt-4.1-mini` · 이미지 `gpt-image-1` · 음성 `gpt-4o-mini-tts`
- 키가 없거나 **데모 모드**가 켜져 있으면 샘플 대본·절차적 이미지로 동작하고, 목소리는 브라우저 음성으로 미리보기만 됩니다.

> ⚠️ 브라우저에서 직접 키를 쓰는 구조라, 공용 PC에서는 사용 후 키를 지워 주세요.
> 여러 사람이 쓰는 서비스로 배포한다면 서버리스 함수로 키를 옮기는 것을 권합니다.

## 3. 사용 흐름

1. **기획** — 블로그 연계/상품 리뷰/새 채널 선택 → (블로그는 본문 붙여넣기 또는 주소로 가져오기, 상품은 링크로 가져오기 또는 상품명·가격·특징 직접 입력) → 주제·타깃·톤 → 장면 수/길이 → 스타일(슬라이드/AI 클립) → **AI 대본 만들기**
2. **대본 편집** — 장면별 자막·읽을 말·비주얼 프롬프트 수정, 초 조절, 이미지/목소리/클립 생성, 파일 업로드
   - 첫 장면은 `첫 3초 훅`으로 표시됩니다. 인사말 대신 질문·숫자·반전으로 시작하세요.
   - `이미지 전체` · `음성 전체`로 한 번에 생성, `음성 길이에 맞추기`로 장면 초를 자동 정리
3. **스타일·목소리** — 자막 디자인 4종 중 선택 후 크기·색·위치·외곽선 미세 조정, 보이스 선택, 워터마크
4. **내보내기** — 화질(1080p/720p) 선택 → MP4/WebM 생성 → 내려받기 → (필요 시) MP4 변환

미리보기는 PC에서는 오른쪽에 고정, 폰에서는 하단 **미리보기** 버튼으로 열립니다.

### 블로그 연계 팁

- 네이버 블로그는 브라우저에서 직접 본문을 읽을 수 없어(CORS), **본문 전체를 복사해 붙여넣는 방법이 가장 확실**합니다.
- 주소만 넣고 `본문 가져오기`를 누르면 리더 서비스(`r.jina.ai`)를 통해 텍스트를 가져옵니다. 실패하면 붙여넣기로 진행하세요.

### 상품 리뷰 팁

- 상품 링크를 넣고 `상품 정보 가져오기`를 누르면 리더 서비스(`r.jina.ai`)로 페이지를 읽어 **상품명·가격·핵심 특징**을 채웁니다.
- **쿠팡은 외부에서 페이지 읽기를 막고 있어(403) 자동 수집이 거의 실패**합니다. 네이버 스마트스토어·브랜드스토어는 상품명·가격까지는 대체로 읽힙니다.
- 실패해도 막히지 않습니다. 바로 아래 **상품명·가격·핵심 특징** 칸에 직접 적으면 같은 구성의 대본이 나옵니다. 특징은 한 줄에 하나씩 넣으면 장점 장면으로 하나씩 들어갑니다.
- 가져온 값은 지워지지 않으니, 틀린 부분만 고쳐 쓰면 됩니다.

## 4. GitHub Pages 배포

### 지금 쓰는 방식 — `gh-pages` 브랜치

- 라이브 주소: **https://dimtvdil-droid.github.io/-/** (저장소: `dimtvdil-droid/-`)
- `npm run build` 결과(`dist` 내용)를 **`gh-pages` 브랜치**에 푸시하면 Pages가 그대로 서빙합니다.
  (저장소 Settings → Pages: Branch `gh-pages` / `/`)
- 빌드 산출물의 자산 경로는 상대 경로(`./assets/...`)입니다. `vite.config.ts`의 기본 `base`도 `./` 로 바꿔 두어 저장소 이름과 무관하게 동작합니다.

갱신은 이렇게 합니다.

```bash
npm run build
# dist 폴더 내용을 gh-pages 브랜치로 커밋·푸시
```

### Actions로 자동 빌드·배포하려면 (수동 1회)

Pickle의 GitHub 연결에는 `workflows` 권한이 없어 `.github/workflows/deploy.yml`을 푸시할 수 없습니다.
그래서 이 저장소에는 그 파일이 들어 있지 않습니다. GitHub 웹에서 한 번만 직접 만들면 Actions 배포로 전환할 수 있습니다.

1. GitHub 웹에서 `.github/workflows/deploy.yml` 파일을 새로 만들고, 아래 내용을 붙여넣습니다.
2. 저장소 **Settings → Pages → Build and deployment → Source: GitHub Actions** 로 바꿉니다.
3. 이후 `main`에 푸시할 때마다 자동으로 빌드·배포됩니다.

`vite.config.ts`의 기본 `base`는 `./`(상대 경로)라 저장소 이름과 상관없이 어디서든 동작합니다. 저장소 이름에 맞춴 고정 경로를 쓰고 싶으면 `VITE_BASE`로 넘기면 됩니다(아래 YAML은 그렇게 합니다).

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - name: Install
        run: npm ci
      - name: Build
        run: npm run build
        env:
          VITE_BASE: /${{ github.event.repository.name }}/
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

저장소 이름을 바꿨다면 둘 중 하나를 하세요.

```yaml
# .github/workflows/deploy.yml 의 build 단계에 추가
- run: npm run build
  env:
    VITE_BASE: /내-저장소-이름/
```

### Vercel 대안

1. <https://vercel.com/new> 에서 저장소 Import
2. Framework `Vite`, Build `npm run build`, Output `dist`
3. 환경변수 `VITE_BASE=/` (도메인 루트로 서빙되므로)

## 5. 폰에서 쓰기

- 배포 주소를 폰 브라우저에서 열고 **홈 화면에 추가**하면 앱처럼 열립니다.
- 내보낸 파일: 안드로이드는 `다운로드` 폴더, 아이폰은 **파일 앱 → 다운로드**.
- 아이폰 Safari는 MediaRecorder로 **MP4(H.264)** 를 바로 만들고, 크롬 계열은 **WebM**을 만듭니다.
  WebM이면 결과 화면의 **MP4로 변환**을 누르세요(ffmpeg.wasm을 CDN에서 내려받아 변환, 인터넷 필요).

## 6. 알려진 한계

- **렌더링은 실시간**입니다. 40초 영상이면 내보내기에 40초 정도 걸리고, 그동안 탭을 백그라운드로 두면 프레임이 끊길 수 있습니다.
- **AI 영상 클립**은 모델·요금 정책에 따라 막혀 있을 수 있습니다. 실패하면 이미지+줌/패닝으로 대체되며, 직접 찍은 클립을 업로드할 수도 있습니다.
- 긴 영상·고해상도는 브라우저 메모리를 많이 씁니다. 문제가 생기면 720p로 내보내세요.
- 생성한 이미지·음성은 **세션 메모리**에 있습니다. 새로고침하면 사라지므로, 중요한 프로젝트는 **프로젝트 파일 저장(.json)** 으로 보관하세요. (대본·스타일은 자동 저장)
- 유튜브 등 외부 영상 다운로드·화자 추적 기능은 넣지 않았습니다(정적 호스팅 범위 밖).

## 7. 폴더 구조

```
ai-shorts-studio/
├─ index.html
├─ vite.config.ts            # base 경로 설정
├─ .github/workflows/deploy.yml
├─ src/
│  ├─ App.tsx                # 단계·상태 관리, 생성/내보내기 오케스트레이션
│  ├─ types.ts               # 프로젝트/장면/자막 스타일 타입
│  ├─ styles.css             # 모바일 우선 디자인 시스템
│  ├─ components/            # 기획·대본·스타일·내보내기·설정·미리보기
│  └─ lib/
│     ├─ providers.ts        # Gemini/OpenAI REST (대본·이미지·TTS·영상)
│     ├─ product.ts          # 상품 링크 → 상품명·가격·특징 추출 (r.jina.ai)
│     ├─ render.ts           # Canvas 렌더러 + MediaRecorder 내보내기
│     ├─ player.ts           # 미리보기 재생기 (오디오 스케줄링)
│     ├─ templates.ts        # 자막 디자인 4종
│     ├─ demo.ts             # 키 없이 쓰는 데모 대본·이미지
│     ├─ audio.ts            # WAV/이미지 유틸
│     ├─ ffmpeg.ts           # WebM → MP4 변환 (CDN lazy load)
│     └─ storage.ts          # localStorage 자동 저장 / 프로젝트 파일
└─ scripts/                  # (개발용) 캔버스 렌더 검수 · 스모크 테스트 — scripts/README.md 참고
```

## 8. 문제 해결

| 증상 | 확인 |
| --- | --- |
| "모델을 찾지 못했어요" | 설정 → **모델 불러오기** 로 실제 모델명 재지정 |
| 403/401 | 키 오타, API 사용 설정(Generative Language API) 확인 |
| 429 | 무료 쿼터 초과 — 잠시 후 또는 결제 설정 |
| 이미지가 안 나옴 | 프롬프트에 사람·브랜드명이 있으면 안전 필터에 걸릴 수 있음 |
| 내보내기가 안 됨 | 최신 Chrome/Safari 사용, 720p로 시도, 탭을 앞에 두고 실행 |
| MP4 변환 실패 | 인터넷 연결 확인(약 30MB 다운로드). WebM을 그대로 올려도 대부분 편집 앱에서 열림 |
| 폰에서 소리가 안 남 | 데모 모드는 목소리가 영상에 들어가지 않습니다. API 키로 목소리를 생성하세요 |
| 상품 정보를 못 가져옴 | 쿠팡 등은 자동 수집이 차단됩니다. 상품명·가격·특징을 직접 입력하세요 |

---

만든 사람: 김찬유 (@dimtvdil)
블로그: 작은방 연구소(dimtvdil) · 이슈 한 스푼(spoonissue_)
