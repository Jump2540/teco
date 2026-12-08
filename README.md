# TECO (테코) v1.19

대구 북구 테니스협회(`dbgta.or.kr`) 모바일 예약·조회·취소 자동화를 위한 **Android 네이티브 + WebView 하이브리드 애플리케이션**입니다.

### 버전 히스토리
- **v1.19 (build 20)**: 예약 실행 전 전체 세션 자동 검증·예약 내역 동기화·사전 경고(T-38s~T-5s 포그라운드 및 T-35s 백그라운드 서비스에서 미선택·예비 계정까지 모든 등록 세션을 병렬 실서버 검증·만료 자동 재로그인·예약 내역 최신화·일일 2시간 중복 예약 감지 및 세션 카드 실시간 게이지 모션 연동, 실행 센터 사전 검토에도 실서버 중복 경고 통합), 앱 업데이트 설치 시 `Activity` 컨텍스트에서 `FLAG_ACTIVITY_NEW_TASK` 제거로 이전 `InstallFailed` 작업 재사용 방지, 오프라인 앱 시작 시 네트워크 복구 즉시 자동 업데이트 1회 자동 재확인
- **v1.18 (build 19)**: GitHub Releases 기반 자동 업데이트 결함 전수 수정 — 릴리스 `version.json` UTF-8 BOM(`\uFEFF`)·JSON `null` 필드 파싱 오류 수정 및 깨진 sidecar 매니페스트 시 릴리스 APK 에셋 자동 폴백, GitHub API(`api.github.com`) 요청 제한(`403`/`429`)·통신 장애 시 `github.com/<repo>/releases/latest/download/version.json` 및 `/releases/expanded_assets` 무제한 직접 폴백, 앱 시작 자동 확인과 수동 확인 경합 시 결과 유실 방지(`pendingManualUpdateCheck`), 정보 모달(`업데이트 확인 ↗`) 최신 버전 팝업 및 버튼 진행 상태 표시·BOM 없는 `version.json` 배포 파이프라인 복원
- **v1.17 (build 18)**: 세션 배경 차징(갱신·무결성 진단·동기화) 게이지 색상 농도 및 시인성 강화 — Dark/Light 모드 모두에서 미충전 영역과 명확히 구분되도록 본체 채움(`15~27%`)·매끄러운 선두 페더링(`84%→99.5%`)·하단 `2.5px` 진행 레일(`::after`) 및 대기(`queued`)/성공(`done`)/오류(`error`) 라이트·다크 전용 농도 최적화 적용
- **v1.16 (build 17)**: 스마트 자동 배정 정원·예외 검증 및 알림 체계 고도화 — 단계별 필요/선택 계정 수 정원 비교 바(`#sd-need-bar`), 부분 배정(`8타임 4계정 필요 vs 3계정 선택` 등)·0계정·초과 계정·수동 선택 충돌·비연속 1시간 배정·최근 이용 필터 공백·실행 직전 재검증 탈락 경고 배너 및 미배정 코트/시간 상세 안내(`#sa-unassigned-wrap`), 무효 토스트(`tecoToast`) 호출을 네이티브 모달 알림(`openDetailNotice`)으로 전면 교체 및 회귀 테스트/CDP/Android 15 검증 완료
- **v1.15 (build 16)**: 앱 전반 UI 완성도 및 시각 일관성 개선 — 실행 센터 상단 탭(`.rc-tabs`)·리스트(`.rc-list`)·지표 카드 라운드 통일 및 상세 그리드(`.rc-detail-grid`) 홀수 행 빈 칸 제거, `rcView('live')` 잔여 DOM 미정리 결함 수정, `.lf-stop` 명시적 컬러 스타일링, `#tab-tasks`/`#tab-accounts` 헤더 버튼 `--rv-*` 스코프 복원, 세부 설정 `.sl-icon` 모노크롬 SVG 벡터(`tune`/`bolt`/`swap_horiz`/`settings`) 통일 및 실행 로그·스마트 배정 단계 바 라운드 보완
- **v1.14 (build 15)**: 세션 배경 게이지 모션 유체화 — 60fps `requestAnimationFrame` 연속 감쇠 이징 루프(딱딱한 단계 점프·완료 시 역행 제거), 선두 경계 광범위 페더링 그라데이션(\`145%\` 좌측 오프셋으로 스크롤 너비 증가 없는 자연스러운 물결 차오름) 및 720ms 부드러운 완료 페이드 적용
- **v1.13 (build 14)**: 전체 안정성·데이터 정합성 점검 개선(동명이인 세션 교차 오염 차단, 실행 세션 `userId` 검색 우선순위 버그 수정, 활성 예약 카운트 `예약확정` 포함), 실서버+Keystore+토큰 형식+`uniq_id`+TTL 기반 4차원 세션 무결성 진단(`verifySessionIntegrityNative`·`NETWORK_ERROR` 분리), 일괄 갱신·동기화·진단 시 세션별 배경 게이지 모션 적용
- **v1.12 (build 13)**: 부팅 UI(스플래시) 전면 개편 — Android 12–15 `values-v31` / `values-night-v31` 시스템 스플래시 `⌘` 벡터 메달리온(`ic_splash_command`), WebView 초기 배경색 동기화로 다크 모드 전환 플래시 제거, WebView 부팅 오버레이 `#splash` 모노크롬 `⌘` 엠블럼·진행 바·단계별 한국어 초기화 상태·버전 배지 적용
- **v1.11 (build 12)**: UI 체크박스/라디오·텍스트 겹침 전수 해결(스마트 자동 배정 `배정 방식` 라디오 패딩 복원, 작업 카드형 좁은 화면·글꼴 확대 배지 충돌 차단, 전역 체크박스 `flex: none` 및 커스텀 체크박스 스타일 정교화) 및 정중앙 정렬 `⌘` 앱 아이콘/알림·헤더 아이콘 적용
- **v1.10 (build 11)**: 운영 안정성 강화 — 통합 12단계 작업 상태 머신 및 상태 전환 가드, 스마트 자동 배정·실행 엔진 실행 직전 DBGTA 규칙·중복 재검증, 불확실 응답 시 실서버 대조 우선(`결과 확인 불가` 분리) 및 중복 디스패치 차단, 실행 저널(`ExecutionJournal`) 기반 강제 종료 복구, Keystore 복호화 오류 격리·복구, 한국 표준시(`Asia/Seoul`) 날짜·자정 경계 통일, 신규 퍼즐 앱 아이콘 적용 및 Android 15 `v1.9 → v1.10` 업그레이드 E2E 검증 완료
- **v1.9 (build 10)**: 스마트 자동 배정 규칙 검증 강화(과거 날짜·4코트 07~09시 전량 제외 조합·동일 날짜 중복/1일 2시간 초과 등록 차단, `연속 2시간 우선` 실제 인접 시간대 우선 페어링) 및 실제 예약 등록·실행 E2E 검증 완료
- **v1.8 (build 9)**: 일괄 세션 갱신·실서버 예약 조회·동기화 중 발생하던 화면 깜빡임(비동기 재스태거·중복 조회·강제 opacity 초기화) 전면 제거, 이미지 리포트 기능 제거 및 실행 센터 결과 화면 연동
- **v1.7 (build 8)**: 스마트 자동 배정(`#sa-page`) 메인 화면(`실행`·`작업` 탭) 전면 배치, 미예약 우선순위 정렬·취소 이력 오판 차단·일수 전환 선택 보존·동명이인/다계정(`accountId`) 분리·실행 매칭 버그 전수 수정 및 검토 단계 계정 변경 지원
- **v1.6 (build 7)**: 전역 버튼 피드백(Ink 리플 레이어·최소 프레스 유지·릴리즈 스프링)·시맨틱 네이티브 햅틱 브리지(`performHapticFeedbackNative`)·리스트 순차 스태거 및 상태 펄스/에러 셰이크 모션 강화
- **v1.5 (build 6)**: 전 화면·모달·피커·단계 마법사·폴더·`<details>` 아코디언·다크/라이트 테마 전환(`ValueAnimator` 시스템 바 연동) 부드러운 모션 및 방향성 애니메이션 통합
- **v1.4 (build 5)**: 테스트 코드 신뢰성 강화(상대 날짜·브리지 모의 객체·E2E 예외/파일 선택 단언), R8 릴리스 APK·인플레이스 업그레이드(`v1.3 → v1.4`) 검증 완료
- **포트폴리오 & 실사용 스크린샷**: [`docs/PORTFOLIO.md`](docs/PORTFOLIO.md) · 인터랙티브 웹 쇼케이스 [`docs/portfolio/index.html`](docs/portfolio/index.html)
- **v1.3 (build 4)**: Keystore IPC 일괄 배치 프리패치, 백그라운드 타이머 쓰로틀링, $O(N+M)$ 스케줄링/렌더링 최적화
- **v1.2 (build 3)**: UI/UX 고도화, Android 15 Edge-to-Edge·IME 인셋 대응 및 다크/라이트 페이퍼 테마 정밀 검수
- **v1.1 (build 2)**: Keystore AES-256-GCM 암호화 볼트, 스웜 엔진, 실서버 검증 및 중앙 업데이트 기반 구축

---

## 주요 기능 및 아키텍처

1. **보안 저장소 및 WebView 경화**
   - `CredentialVault.kt`: 비밀번호, `PHPSESSID`, `uniq_id` 등 자격 증명을 Android Keystore (`AES-256-GCM`)에 암호화 저장하고 WebView `localStorage`/`SharedPreferences` 평문 노출을 차단합니다.
   - `MainActivity.kt`: `WebViewAssetLoader`(`https://appassets.androidplatform.net`)와 엄격한 CSP(`connect-src 'none'`)를 적용하고, `JsBridgeSerializer.kt` 및 프론트엔드 `escapeHtml`/`sanitizeUrlPath`로 DOM XSS·브리지 인젝션을 방지합니다.
   - `FileSafety.kt`: 파일 저장/공유 시 경로 순회(`../`)를 차단하고 `FileProvider` 공유 경로를 최소화합니다.

2. **실서버 기반 예약 엔진 및 정확 타이머 스케줄러**
   - `DbgtaHttpClient.kt` · `ServerEndpointDetector.kt`: 실서버 `multipart/form-data` 제출 스키마, 운영시간(`07~18`), `4코트 07~09시` 고정마감 및 `D+7` 오픈 규칙, `EUC-KR`/`UTF-8` 자동 디코딩(`HttpCharsetDecoder.kt`)을 지원합니다.
   - **정밀 타이밍 및 실서버 검증**: 오픈 `T-35s` 세션·소켓 예열, HTTP `Date` 헤더 기반 서버 시계 편차 보정(`clockSkewMs`), 포그라운드/백그라운드 이중 발송 방지 원자 락, 발송 직후 `/m/sub01_07_02.html` 실서버 등재 검증 및 실시간 빈 코트 폴백을 제공합니다.
   - `StellaReservationService.kt` · `StellaAlarmReceiver.kt`: `AlarmManager.setAlarmClock` 기반 Doze 우회 정시 알람 및 `BOOT_COMPLETED` 스케줄 복구를 지원합니다.

3. **멀티 에이전트 병렬 스웜 실행 (`ParallelAgentCoordinator.kt`)**
   - **Scout (정찰)**: 예약 날짜별 잔여 코트/시간을 병렬 선제 조회해 폴백 대기 지연을 최소화합니다.
   - **Striker (병렬 돌격)**: 설정(`1~4기`, 분산 시차 `0~250ms`)에 따라 독립 소켓으로 동시 요청하고, 선발 에이전트 낙찰 시 `AtomicBoolean` 게이트로 후속 워커를 즉시 중단합니다.
   - **Verifier (실물 검증)**: 응답 후 실서버 예약 목록을 대조 검증해 `CONFIRMED` / `RECOVERED` / `UNCONFIRMED` 상태를 확정합니다.

4. **미니멀리즘 UI 및 실행·작업·세션 워크스페이스 (`app/src/main/assets/tool.html`)**
   - 6탭 내비게이션(**실행 · 현황 · 세션 · 작업 · 예약 · 설정**)과 Paper Execution Console, 4단계 작업 등록 위저드, 스마트 배정, 드라이런 시뮬레이터, 실행 결과 PNG 리포트를 제공합니다.
   - 오프라인 환경에서도 깨지지 않도록 모든 아이콘에 인라인 SVG 폴백을 제공하며, 플로팅 토스트 대신 인라인 라벨·상세 다이얼로그로 상태를 안내합니다.

5. **중앙 자동 업데이트 및 GitHub Releases 자동 배포 (`AppUpdateManager.kt`, `.github/workflows/release.yml`)**
   - **GitHub Releases (`Jump2540/teco`)** 및 **커스텀 HTTPS `version.json` 매니페스트 URL**을 중앙 소스로 지원합니다.
   - 앱 실행 시 백그라운드에서 최신 버전을 확인해 새 버전이 감지되면 상단 배너로 먼저 안내하고, 사용자가 **확인 · 설치**를 누르면 APK를 다운로드한 뒤 **SHA-256 체크섬 · 패키지 ID · 서명 키 일치** 검증 후 안드로이드 시스템 설치 창을 실행합니다.
   - `.github/workflows/release.yml`: 버전 태그(`v1.4` 등) 푸시 또는 `workflow_dispatch` 실행 시 자동으로 테스트·APK 빌드·`version.json` 생성·GitHub Release 배포를 수행합니다.

---

## 디렉토리 구조

```text
.
├── app/
│   ├── src/main/
│   │   ├── assets/                 # WebView SPA (tool.html) 및 앱 아이콘
│   │   ├── java/com/aurora/reservation/
│   │   │   ├── AppUpdateManager.kt # 중앙 업데이트 확인·SHA-256/서명 검증·설치 런처
│   │   │   ├── CredentialVault.kt
│   │   │   ├── DbgtaHttpClient.kt
│   │   │   ├── FileSafety.kt
│   │   │   ├── HttpCharsetDecoder.kt
│   │   │   ├── JsBridgeSerializer.kt
│   │   │   ├── MainActivity.kt
│   │   │   ├── ParallelAgentCoordinator.kt
│   │   │   ├── ReservationBatchRunner.kt
│   │   │   ├── ServerEndpointConfig.kt
│   │   │   ├── ServerEndpointDetector.kt
│   │   │   ├── StellaAlarmReceiver.kt
│   │   │   └── StellaReservationService.kt
│   │   └── res/
│   ├── src/test/java/              # Kotlin JUnit 단위 테스트
│   ├── build.gradle.kts
│   └── proguard-rules.pro
├── tests/
│   └── tool_frontend.test.mjs      # Node.js 프론트엔드/UI 회귀 테스트
├── docs/
│   ├── teco_apk_deep_analysis.md           # 초기 v1.0 APK 심층 역공학 분석
│   └── teco_auto_reservation_analysis.md   # 자동예약 구조 및 개선점 분석
├── .github/workflows/
│   ├── ci.yml                      # GitHub Actions CI (Node + Android Gradle)
│   └── release.yml                 # 태그/수동 실행 기반 중앙 APK + version.json 릴리스
├── build.gradle.kts
├── settings.gradle.kts
├── gradle.properties
├── gradlew / gradlew.bat
└── gradle/wrapper/
```

---

## 빌드 및 테스트

### 요구 사항
- JDK 17
- Android SDK (`compileSdk 35`, `minSdk 24`)
- Node.js 20+ (프론트엔드 단위 테스트 실행 시)

### 로컬 환경 설정
로컬 Android SDK 경로를 `local.properties`에 지정합니다(Git 추적 제외):
```properties
sdk.dir=/path/to/Android/Sdk
```

### 테스트 · Lint · APK 빌드
```bash
# 프론트엔드 단위 테스트
node --test tests/tool_frontend.test.mjs

# Kotlin 단위 테스트 + Lint + Debug / Release APK 빌드
./gradlew testDebugUnitTest lintDebug assembleDebug assembleRelease --no-daemon --console=plain
```

> **중앙 자동 업데이트 배포 시 서명 키 주의**: 안드로이드는 **동일한 서명 키**로 빌드된 APK끼리만 기존 앱 위에 덮어쓰기 업데이트를 허용합니다. 로컬 배포와 GitHub Actions(`release.yml`) 간 동일한 서명 키를 유지하려면 GitHub Repository Secrets에 `TECO_KEYSTORE_BASE64`, `TECO_KEYSTORE_PASS`, `TECO_KEY_ALIAS`, `TECO_KEY_PASS`를 등록한 뒤 `git tag v1.4 && git push origin v1.4` 또는 Actions → **Release APK & Central Update Manifest**를 실행하세요.
