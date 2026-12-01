# PERSPECTIVE — A Little World for Designers

> 같은 디자인, 다른 현실. 디자인을 들고 마을을 걸어 다니며, 서로 다르게 보는 AI 참가자들에게 보여주고, 그들의 상황을 바꿔 다시 보여주는 리서치 도구.
> 기존 UT Agent는 그대로 살아 있습니다(아래 "Classic UT Agent" 참고).

## 실행

```bash
./start.sh                       # http://localhost:5001  (.venv 자동 사용, PORT=5002 ./start.sh 로 변경)
```

- `/` — PERSPECTIVE (마을). 시작 모달 없이 마을에 서 있는 상태로 시작하고, 가만히 있으면 캐릭터가 갈 방향을 가리킵니다(키 안내 + 바닥 화살표).
- 주의: 5000번 포트에는 원본 `ut agent` 서버가 떠 있을 수 있습니다. v3는 5001입니다. `.venv/bin/python app.py`로 띄우세요(시스템 python에는 `google-genai`가 없습니다).
- `/classic` — 기존 UT Agent 화면 그대로
- AI: **Google Gemini만 사용** (`ai_provider.py`). 키는 서버 환경변수 `GEMINI_API_KEY`(로컬 `.env.local`, Vercel Environment Variables). 브라우저로는 보내지 않습니다.
- 모델: `gemini-3.5-flash` (이미지 분석 가능, 정식 버전). `GEMINI_MODEL`로 변경. 다른 모델로 자동 전환하지 않습니다.
- 재시도: 서버는 일시적 503/500에만 1회, 브라우저는 재시도 없음. 429(한도)는 재시도하지 않고 원인을 표시합니다.
- 호출 제한: 방문자당 시간당 60회, 서비스 전체 분당 30회·일 1,000회(인스턴스별, 환경변수 `AI_LIMIT_VISITOR_HOUR`, `AI_LIMIT_SERVICE_MINUTE`, `AI_LIMIT_SERVICE_DAY`).
- 사용량: 각 AI 응답 헤더 `X-AI-Calls`, `X-AI-Input-Tokens`, `X-AI-Output-Tokens`, 누적은 `/api/p/usage`.
- 샘플 디자인은 `pw/samples/scenario.json`에 녹화된 답변을 재생하므로 **API 호출 0회**입니다. 직접 올린 디자인만 Gemini를 호출합니다.
- 연구 검색의 AI 재정렬(검색 1회당 Gemini 1회 추가)은 기본 꺼짐(`PERSPECTIVE_RERANK=1`로 켬).

## 마을 구조 (공간 = 기능)

| 장소 | 키 | 역할 |
|---|---|---|
| Design Studio | 1 | 디자인 버전 트리, 이름변경/복제/삭제/프로토타입 URL, 오버레이 편집(텍스트 교체·삭제·이동·재색·크기·강조), AI 수정 제안, 새 버전으로 저장, 나란히 비교 |
| Novice Café (간판: NOVICE) | 2 | 도메인 초심자 그룹 (기본: First-time, Low trust) |
| Expert Library (간판: EXPERT) | 3 | 도메인 전문가 그룹 |
| Returning Users' Plaza (간판: INTERMEDIATE) | 4 | 기존 버전에 익숙한 사용자 — "Show as an update"로 전환 마찰 테스트 |
| Senior's Office (간판: SENIOR DESIGNER) | 5 | 멘토 Wren: 실험·인사이트·요구사항을 근거로 반박, 공개 리서치 인용(실제 KB 항목만) |
| World Station | 6 | 프로젝트 목표/맥락, 전역 조건, 현재 라이브 버전 지정 |
| Research Archive | 7 | Timeline, Perspectives(같은 디자인 × 다른 환경), Compare runs(변수 diff + 통제 여부 + AI 해석), Full UT reports(클래식 내장), Research shelf, Backup |
| 빈 부지 (lot) | 8–9 | 사용자 정의 리서치 하우스 짓기 / 그룹 복제 |

조작: WASD·방향키·클릭 이동, `E` 상호작용, `G` 한 명에게 보여주기, `H` 방 전체에게, `C` 비교(2개 선택), `U` 업데이트로 보여주기, `1–9` 이동, `M` 지도, `N` 노트북, `Esc` 닫기. 디자인을 인벤토리에서 주민에게 드래그해도 됩니다.

## 핵심 흐름

1. 스크린샷을 드롭/붙여넣기/추가 → 인벤토리. 업로드 시 화면 영역(region)을 자동 매핑.
2. 디자인을 들고(클릭, Shift로 여러 개) 장소로 이동 → 보여주기. 주민이 모여 말풍선으로 하나씩 반응(각자 독립 호출).
3. 주민 클릭 → 인터뷰 모드. 디자인의 영역을 클릭하거나 박스를 드래그해 "여기"를 가리키고 질문 (Ask the Canvas: bbox + 크롭 이미지가 함께 전달).
4. "Save insight" → 10개 필드(관찰·근거·해석·도전받은 가정·대안 설명·디자인 함의·적용 조건·제약·다음 실험·미검증 사항) 인사이트가 노트북으로 날아감.
5. 조건 보드에서 조건 하나 변경 → 방의 모습이 바뀜(시계, 블라인드, 잔글씨 포스터, 질문 메모 등) → 다시 실행 → Archive에서 비교. 기억이 생긴 참가자 vs 새 참가자도 변수로 표시.
6. 우편함으로 요구사항 도착(가상 시나리오로 표시) → 게시판에 적용. 프로젝트/그룹 범위, 필수/협상가능, 출처, 영향 요소.
7. Studio에서 수정 → 새 버전 → 다시 들고 가서 확인. Wren과 검토.

## 조건 모델

- 전역(World Station) → 그룹 → 개인. 같은 축(axis)의 하위 조건이 상위를 자동 override, 그룹별로 전역 조건을 끌 수도 있음.
- 같은 레벨에서 같은 축이 충돌하면 어떤 것을 적용할지 묻는 모달.
- 자연어 조건 입력 → AI가 condition / trait(지속적 특성) / constraint(요구사항) 중 무엇인지 분류해 제안.
- 실행마다 "effective context" 스냅샷이 실험 기록에 저장됨. Restore baseline, Duplicate with different conditions, Fresh participants(같은 프로필·기억 없음 / 새 사람).

## 리서치 근거

- 주민 프로필의 각 속성은 `research`(가져온 리서치 문단이 뒷받침) 또는 `assumption`(AI 가정) 태그.
- 리서치 문서 가져오기: Archive → Research shelf (txt/md/csv/json 등). 브라우저에서 BM25 검색 후 관련 문단만 전송.
- 기존 프로젝트의 연금 UT/유저 인사이트 md는 Settings에서 켜면 서버 측에서 검색해 사용.
- Wren의 인용은 `knowledge/ux_knowledge.json`(공개 출처 약 40개, 요약은 의역)에 있는 항목으로 필터링됨.

## Classic UT Agent (보존됨)

`classic.html`(이전 `index.html`)이 `/classic`과 Archive의 "Full UT reports" 탭(iframe)에서 그대로 동작합니다. 단일 분석, A/B, History·즐겨찾기, Markdown/PDF, 섹션 재생성 모두 유지. 기록은 같은 origin의 localStorage(`ut_analysis_history`)라 기존 기록이 그대로 보입니다. 인벤토리의 디자인을 우클릭 → "Full UT report"로 바로 넘길 수 있습니다.

## 데이터 & 보안

- 마을 상태는 브라우저 IndexedDB(`perspective`)에 저장. Archive → Backup에서 JSON 내보내기/가져오기/리셋.
- 이미지와 관련 리서치 스니펫은 응답 생성 시에만 서버로 전송. 서버는 저장하지 않음.
- Flask 정적 폴더를 `pw/`로 제한 (이전엔 저장소 루트가 노출되어 `.env*` 등이 열릴 수 있었음).
- 픽셀 아트는 전부 코드로 그린 오리지널(`pw/art.js`). 외부 스프라이트 없음.

## 검증 (Playwright, 실제 AI 호출)

샘플 4종(연금 홈 라이브/리디자인, 상품 페이지, 온보딩; `pw/samples/`)으로 확인:
- 카페 첫인상 → 인터뷰(영역 지정) → 인사이트 저장 → 조건 변경(시계 등장) → 재실행 → 비교(“통제되지 않음: 조건 + 기억” 경고 확인) → Perspectives
- 플라자에서 라이브 → 리디자인 전환(“Contribute 버튼 어디 갔지?” 등 변화 회피 반응)
- 우편함 요구사항 적용 → 게시판 → Studio 오버레이 편집 → 새 버전 저장 → Wren 검토(요구사항·버전 간 모순 지적, KB 인용)
- 도서관에서 상품 페이지(전문가가 할부 계산 오류 지적), 드래그&드롭으로 개인 세션, 박스 드래그 질문, 충돌 모달, 전역 조건 override, 1100×720 / 1440×900, 콘솔 에러 없음.

## 한계 (중요)

- 주민은 AI 합성 참가자입니다. 반응은 실제 사용자 테스트를 대체하지 않으며, 클릭률·전환율·시선추적 같은 수치를 만들지 않습니다. 모든 인사이트는 "synthetic · unvalidated"로 표시됩니다.
- 응답은 매번 조금씩 달라집니다(비결정적). 비교 결과는 경향 탐색용입니다.
- Studio 편집은 원본 스크린샷 위 오버레이(목업)입니다. 실제 레이아웃 재계산은 하지 않습니다.
- 영역 매핑 bbox는 모델 추정치라 약간 어긋날 수 있습니다(박스 드래그로 보완).
- 한 번에 주민 3명 × Opus 호출이라 반응까지 30–60초 걸릴 수 있습니다. Vercel 함수 제한 시간은 120초로 설정.
- 데이터는 브라우저별 로컬 저장이라 기기 간 동기화가 없습니다(백업 파일로 이동).
- 프로토타입 URL은 참고용 링크로만 저장되며, 주민이 인터랙티브 프로토타입을 직접 조작하지는 않습니다.

---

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

- Classic 화면을 포함한 모든 AI 호출은 Google Gemini(`GEMINI_API_KEY`)를 사용합니다. Claude 키나 로그인은 필요 없습니다.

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
- 배포 시: Vercel에 `GEMINI_API_KEY` 필요, 서버리스 요청 본문 한도(약 4.5MB)·함수 타임아웃에 유의, 리서치 `.md`가 함께 업로드됩니다.
