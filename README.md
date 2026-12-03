# TECO (테코) v1.1

대구 북구 테니스협회(`dbgta.or.kr`) 모바일 예약·조회·취소 자동화를 위한 **Android 네이티브 + WebView 하이브리드 애플리케이션**입니다.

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

4. **미니멀리즘 UI 및 3단계 예약 제어 (`app/src/main/assets/tool.html`)**
   - 5탭 하단 내비게이션(**홈 · 예약 · 작업 · 계정 · 조회**)과 헤더 빠른 로그 접근.
   - **예약 제어**: `1. 예약 대상 확인 및 인라인 토글` → `2. 지정 시각 대기 / 지금 바로 실행 전환` → `발사 전략(안정 단일 / 고속 권장 / 최대 화력) 및 접이식 세부 설정` → `하단 실행 독`.
   - 오프라인 환경에서도 깨지지 않도록 모든 아이콘에 인라인 SVG 폴백을 제공합니다.

---

## 디렉토리 구조

```text
.
├── app/
│   ├── src/main/
│   │   ├── assets/                 # WebView SPA (tool.html) 및 앱 아이콘
│   │   ├── java/com/aurora/reservation/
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
│   ├── src/test/java/              # Kotlin JUnit 단위 테스트 (7개 스위트, 29건)
│   ├── build.gradle.kts
│   └── proguard-rules.pro
├── tests/
│   └── tool_frontend.test.mjs      # Node.js 프론트엔드/UI 회귀 테스트 (21건)
├── docs/
│   ├── teco_apk_deep_analysis.md           # 초기 v1.0 APK 심층 역공학 분석
│   └── teco_auto_reservation_analysis.md   # 자동예약 구조 및 개선점 분석
├── .github/workflows/ci.yml        # GitHub Actions CI (Node + Android Gradle)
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
# 프론트엔드 단위 테스트 (21건)
node --test tests/tool_frontend.test.mjs

# Kotlin 단위 테스트 (29건) + Lint + Debug / Release APK 빌드
./gradlew testDebugUnitTest lintDebug assembleDebug assembleRelease --no-daemon --console=plain
```

> **참고**: `app/build.gradle.kts`의 `release` 빌드는 로컬 편의를 위해 `signingConfigs.getByName("debug")`를 사용하도록 설정되어 있습니다. 외부 배포 시 전용 릴리스 키스토어 설정으로 교체하세요.
