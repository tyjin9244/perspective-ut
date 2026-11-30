# UT Agent — UT 결과 예측 도구

화면(스크린샷)을 넣으면 Claude 비전이 **사용성 테스트(UT) 결과를 예측**하고, 그대로 진행할 수 있는 **UT 설계안**까지 만들어 주는 내부용 도구입니다. UI는 영어로 표기됩니다.

## 기능

- **단일 화면 분석** — 가입 확률 점수, 마찰 포인트(심각도 정렬), 강점, 핵심 인사이트, 예상 사용자 반응
- **A/B 비교** — 두 화면을 비교해 승자·신뢰도·항목별 비교·각 안 상세
- **전/후 개선안(Before → After)** — 현재 화면의 약점과 제안 개선안, 예상 효과
- **유저빌리티 테스트 플랜** — 타겟 참가자·가설·태스크·중립 질문·진행(인트로/디브리프) 스크립트 (접어두기 가능)
- **이어 작업하기(Edit & re-analyze)** — 결과에서 입력 화면으로 돌아가 이미지·목적을 고쳐 재분석
- **섹션만 재생성** — 개선안/UT 플랜을 부분만 다시 생성
- **결과 내보내기** — Markdown 복사 / PDF 다운로드(인쇄)
- **기록(History)** — 과거 분석 저장·즐겨찾기·이미지 확대(라이트박스)
- **다크 모드** — 헤더 토글, 시스템 설정 따라가기
- **입력 편의** — 드래그앤드롭·클립보드 붙여넣기 업로드, 이미지 넣으면 화면 목적/제목 자동 생성

## 인증 (중요)

- **로컬(macOS)**: 별도 API 키 없이 **Claude Code 로그인(Max 구독)** 을 사용합니다. 터미널에서 `claude` 를 한 번 실행해 로그인하면 macOS 키체인의 OAuth 토큰으로 호출합니다. (크레딧 과금 아님)
- **서버 / Windows 등 키체인이 없는 환경**: `ANTHROPIC_API_KEY` 환경변수를 설정합니다. (API 크레딧 과금)

## 설치 & 실행

```bash
cd /Users/yunjin/workspace/UT-mastery
pip install -r requirements.txt
```

```bash
# 백그라운드 (프로덕션 서버 gunicorn 우선, 없으면 Flask 개발서버)
./server_bg.sh        # 중지: ./stop_server.sh

# 또는 포그라운드
./start.sh
```

브라우저에서 `http://localhost:5000` 접속.

## 사용 방법

1. **Single / A/B** 탭 선택
2. **이미지 업로드**(클릭·드래그·붙여넣기) 또는 **URL 입력**(에디터 URL)
3. (선택) 화면 목적 입력 — 이미지를 넣으면 자동으로 채워짐
4. **Analyze / Compare** 클릭
5. 결과 확인 → 필요하면 *Edit & re-analyze*, 섹션 *Regenerate*, *Copy as Markdown* / *Download PDF*

## 파일 구조

| 파일 | 역할 |
|------|------|
| `app.py` | Flask 백엔드 — API 엔드포인트 + 인증(키체인 OAuth / API 키) |
| `prompts.py` | Claude 시스템·유저 프롬프트, 작성 가이드, UT 설계 가이드, 리서치 주입 |
| `deus_client.py` | URL → 이미지 내보내기/설명 (내부 Deus CLI 래퍼) |
| `index.html` | 단일 파일 프론트엔드 (Vanilla HTML/CSS/JS) |
| `server_bg.sh` / `start.sh` / `stop_server.sh` | 실행/중지 스크립트 |
| `pension-*.md` | 분석에 주입되는 연금 UT·유저 리서치 (내부 자료) |
| `requirements.txt` | Python 의존성 (flask, anthropic, gunicorn 등) |

## API 엔드포인트

| 메서드 · 경로 | 설명 |
|---|---|
| `POST /api/analyze-single` | 단일 화면 분석 (form: `image` 또는 `deus_url`, `screen_context`) |
| `POST /api/analyze-ab` | A/B 비교 (form: `image_a/b` 또는 `deus_url_a/b`, `label_a/b`, `screen_context`) |
| `POST /api/regenerate-section` | 섹션 재생성 (form: `section`=`redesign`\|`ut_plan`, `type`, 이미지) |
| `POST /api/suggest-goal` | 이미지로 화면 목적 한 줄 제안 |
| `POST /api/suggest-title` | 이미지로 짧은 제목 제안 (A/B용) |
| `POST /api/translate` | 저장된 한국어 분석 결과를 영어로 변환 |
| `GET /api/health` | 헬스 체크 |

분석 응답에는 `screen_summary`, `conversion_score`, `friction_points[]`, `delight_zones[]`,
`key_insights[]`, `predicted_user_reactions`, `redesign`, `ut_plan`, `_meta(model·생성시각)` 가 포함됩니다.

## 알아둘 점

- 결과는 **AI 예측**이며 실제 사용자 데이터가 아닙니다. 함께 나오는 UT 플랜으로 검증하세요.
- 기록은 브라우저 `localStorage`에 저장됩니다(용량이 차면 오래된 항목부터 자동 정리).
- 배포 시: 키체인 구독을 못 쓰므로 `ANTHROPIC_API_KEY` 필요, 서버리스 요청 본문 한도(약 4.5MB)·함수 타임아웃에 유의, 리서치 `.md`가 함께 업로드됩니다.
