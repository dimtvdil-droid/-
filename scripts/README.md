# 개발용 검수 스크립트

앱 번들에는 포함되지 않는 QA 도구입니다. 필요할 때만 의존성을 설치해서 씁니다.

```bash
npm i -D tsx jsdom @napi-rs/canvas
# 한글 폰트 준비 (없으면 자막이 두부(□)로 보입니다)
mkdir -p /tmp/fonts
curl -L -o /tmp/fonts/NotoSansKR.ttf \
  "https://github.com/google/fonts/raw/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf"

npx tsx scripts/preview.ts   # 4가지 자막 템플릿·훅 배지 등 캔버스 프레임 PNG 생성
npx tsx scripts/smoke.ts     # jsdom에서 앱 마운트 + 데모 대본 생성 스모크 테스트
```

- `preview.ts` — `/tmp/frames/*.png` 에 렌더 결과를 저장합니다. (경로는 스크립트 상단에서 수정)
- `smoke.ts` — 렌더 오류·데모 대본 길이·첫 장면 훅 길이(3~5초) 등을 검사합니다.
