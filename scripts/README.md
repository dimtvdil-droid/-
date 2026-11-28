# 개발용 검수 스크립트

앱 번들에는 포함되지 않는 QA 도구입니다. 필요할 때만 의존성을 설치해서 씁니다.

```bash
npm i -D tsx jsdom @napi-rs/canvas

# 한글 폰트 (없으면 자막이 두부(□)로 보입니다)
mkdir -p scripts/fonts
curl -L -o scripts/fonts/NotoSansKR.ttf \
  "https://github.com/google/fonts/raw/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf"

npx tsx scripts/preview.ts    # 자막 템플릿 4종·훅 배지 등 캔버스 프레임 PNG → out/preview/
npx tsx scripts/smoke.ts      # jsdom에서 앱 마운트 + 데모 대본 생성 스모크 테스트
npx tsx scripts/product-qa.ts # 상품 리뷰 모드: 링크 수집 텍스트 파싱·데모 대본 검사 (jsdom 불필요)
```

- `preview.ts` — `OUT_DIR`(기본 `out/preview`), `FONT_PATH`(기본 `scripts/fonts/NotoSansKR.ttf`) 환경변수로 경로를 바꿀 수 있습니다.
- `smoke.ts` — 렌더 오류, 데모 대본 장면 수, 첫 장면 훅 길이(3~5초), 템플릿 정의, 상품 리뷰 모드 카드·데모 대본 등을 검사합니다.
- `product-qa.ts` — 쿠팡·네이버 형태의 리더 텍스트에서 상품명·가격·특징을 뽑는지, 봇 차단 응답을 오류로 처리하는지, 상품 데모 대본 구조(훅·아쉬운 점·CTA)를 검사합니다.
- `scripts/fonts/`, `out/` 은 커밋하지 않습니다.
