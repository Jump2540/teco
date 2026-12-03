> **아카이브 문서**: 초기 `v1.0` APK 역공학·보안 감사 보고서입니다. 식별된 취약점 및 버그는 현재 `v1.1` 소스에 반영 완료되었습니다.

# `teco-debug.apk` (테코) 심층 분석 보고서

- **분석 대상**: [teco-debug.apk](file:///<local-path>)
- **분석 방식**: 정적 바이너리/리소스/매니페스트 추출(`aapt2`, `apksigner`, Zip 언팩), DEX 바이트코드 역어셈블(`dexdump -d` / `-a`), 프론트엔드 SPA(`tool.html`) 및 네이티브 DEX(`classes3_dexdump.txt`) 교차 검증
- **한 줄 요약**: 대구 북구 테니스협회(`dbgta.or.kr`)의 코트 예약·조회·취소 자동화와 다계정 세션 관리를 위해 제작된 **Kotlin 네이티브 셸 + 단일 파일 HTML/CSS/JS WebView 하이브리드 앱(디버그 빌드)**입니다. 겉으로는 "OkHttp 4.12 / Playwright / AES-256 격리 샌드박스 / 원자시계 정밀 동기화" 등을 표방하나, 실제 구현은 표준 `HttpURLConnection`, 평문 `localStorage`·`SharedPreferences`, 인프로세스 `new Function()` 실행기, 랜덤 숫자 기반 모의 핑(`Math.random()`)으로 동작하며 다수의 기능 버그와 보안 취약점을 포함하고 있습니다.

---

## 1. APK 메타데이터, 서명 및 패키징 구조

### 1.1 기본 빌드 및 서명 정보
| 항목 | 관측 값 | 비고 |
| --- | --- | --- |
| **패키지명 / 앱 이름** | `com.aurora.reservation` / `테코` | 내부 코드명 혼재(`Aurora`, `Stella`, `TECO`) |
| **버전 / 파일 크기** | `versionName="1.0"` (`versionCode=1`) / `6,305,412 bytes` | Zip 엔트리 총 `897`개 |
| **SDK / 빌드 도구** | `minSdkVersion=24`, `targetSdkVersion=35`, `compileSdkVersion=35` | Android Gradle Plugin `8.3.2` (`app-metadata.properties`) |
| **서명 방식 / 인증서** | APK Signature Scheme **v2 전용** (`v1=false`, `v2=true`, `v3=false`) | `CN=Android Debug, O=Android, C=US` (RSA 2048) |
| **인증서 SHA-256** | `66810493fe2995b7306f11290316f7cdbfa4f9b39496ac7e8aef816906ecdcf4` | 공식 릴리스용이 아닌 **디버그 키스토어 서명** |
| **프로가드/난독화** | 미적용 (심볼·지역변수명·소스 라인 번호 보존) | `DebugProbesKt.bin` (`1,738 bytes`) 포함 |

### 1.2 DEX 및 에셋 구성
- **`classes.dex` (`9,949,424 bytes`, `6,414` 클래스)**: Kotlin stdlib/coroutines(`1.6.4`), AndroidX Core(`1.12.0`), AppCompat(`1.6.1`), Activity(`1.8.0`), Material(`1.11.0`), ConstraintLayout 등 UI/지원 라이브러리만 포함합니다. **`okhttp3`, `retrofit2`, `gson`, `ktor`, `jsoup`, `playwright` 패키지는 존재하지 않습니다.**
- **`classes2.dex` (`514,460 bytes`, `245` 클래스)**: 추가 지원/코루틴 및 AndroidX 클래스.
- **`classes3.dex` (`97,892 bytes`, `44` 클래스)**: 앱 고유 로직(`com.aurora.reservation.*`) 전부.
  - `MainActivity.txt` (UI 호스트·WebView·백키·인텐트 리포트)
  - `MainActivity__AndroidBridge.txt` (JS 브리지 26개 `@JavascriptInterface` 메서드 + 람다)
  - `ServerEndpointDetector.txt` (코트 예약 HTML `<form action>` 자동 탐지)
  - `StellaReservationService.txt` (포그라운드 서비스·정확 알람 스케줄링·백그라운드 일괄 전송·알림 발송)
  - `StellaAlarmReceiver.txt` (`ACTION_EXECUTE_ALARM` 및 `BOOT_COMPLETED` 수신기)
- **`assets/`**:
  - `tool.html` (`390,809 bytes`, `7,335`줄): CSS + HTML + Vanilla JS 단일 파일 SPA.
  - `icon.png` (`181,178 bytes`, `512x512`): WebView 내부 로고/리포트 그래픽용 자산.

---

## 2. 시스템 아키텍처 및 네이티브 ↔ WebView 브리지

### 2.1 전체 컴포넌트 구조
네이티브 레이아웃(`activity_main.xml` 계열 바이너리 XML)은 루트 `ConstraintLayout`(`#bg_dark`) 전체를 채우는 단일 `WebView`로만 구성되어 있으며, 모든 UI 렌더링·상태 관리·HTML 파싱·Canvas 이미지 생성은 `file:///android_asset/tool.html`에서 수행합니다. CORS 우회가 필요한 HTTP 통신, 파일/갤러리 저장, 정확한 알람 예약, 백그라운드 전송은 `window.AndroidBridge`로 위임됩니다.

```mermaid
flowchart LR
    UI["WebView SPA (assets/tool.html)"] -->|"window.AndroidBridge.*"| Bridge["MainActivity$AndroidBridge (26 @JavascriptInterface)"]
    Bridge -->|"evaluateJavascript(...)"| UI
    Bridge -->|"HttpURLConnection (Thread)"| WebTarget["dbgta.or.kr / Custom serverConfig"]
    Bridge -->|"MediaStore / FileProvider / Intent"| OS["Android OS (Downloads, Pictures, Share, Chrome)"]
    Bridge -->|"AlarmManager.setAlarmClock / Prefs"| Service["StellaReservationService (FG Service id=8888)"]
    Alarm["StellaAlarmReceiver (ALARM / BOOT_COMPLETED)"] -->|"ACTION_EXECUTE_SCHEDULED_BATCH"| Service
    Service -->|"Thread + HttpURLConnection POST"| WebTarget
    Service -->|"OPEN_REPORT + REPORT_JSON (Base64)"| UI
```

### 2.2 상태 저장소 스키마
1. **WebView `localStorage` (`21`개 키)**:
   - 계정·세션: `aurora_accounts`, `aurora_registered_accounts`, `aurora_live_session_status`
   - 작업·폴더·예약기: `aurora_custom_folders`, `aurora_collapsed_folders`, `aurora_sched_target`, `aurora_retry_count`, `aurora_target_time_val`, `aurora_scheduler_active`, `aurora_scheduled_target_time`, `aurora_bg_enabled`, `aurora_preset_type`
   - 조회·리포트·로그·설정: `aurora_realtime_reservations`, `aurora_resv_cache_ver`, `aurora_resv_selected_acc_idx`, `aurora_last_report_data`, `teco_log_history_sessions`, `aurora_server_config`, `aurora_custom_plugins`, `aurora_active_tab`, `aurora_theme`
   - **특이점**: `aurora_accounts` JSON 내부에 사용자의 `userId`, **로그인 비밀번호(`userPw`)**, `phpsessid`, `uniqid`가 **평문**으로 저장됩니다.
2. **네이티브 `SharedPreferences` (`stella_scheduler_prefs`, `12`개 키)**:
   - `key_is_scheduled`, `key_bg_enabled`, `key_target_timestamp`, `key_tasks_json`, `key_retry_count`, `key_base_url`, `key_target_url`, `key_schedule_url`, `key_auto_detect_server`, `key_last_detected_time`, `key_last_report_json`, `key_last_execution_time`
   - **특이점**: 예약 스케줄링 시 `key_tasks_json`에도 각 타겟의 `userId`, `phpsessid`, `uniqid` 등 세션 자격증명이 평문 JSON으로 복제 저장됩니다.

### 2.3 `MainActivity$AndroidBridge` 전체 IPC 계약 (`26`개 `@JavascriptInterface`)
`dexdump -a -d` 검증 결과, `AndroidBridge`의 공개 메서드 `26`개 전부에 `VISIBILITY_RUNTIME Landroid/webkit/JavascriptInterface;` 어노테이션이 부여되어 있습니다.

| 분류 | 메서드 시그니처 | 동작 및 콜백 / 반환값 | `tool.html` 호출 여부 |
| --- | --- | --- | --- |
| **네트워크(로그인)** | `loginNative(accountId, idVal, pwVal)` | `dbgta.or.kr/m/login.php` → `login_check.php` → `index.html` (`EUC-KR`) / 콜백: `onAutoLoginResult(...)` | 호출 (`6`곳) |
| **네트워크(예약조회)** | `fetchReservationsNative(accountId, phpsessid, uniqid)` | `dbgta.or.kr/m/sub01_07_02.html` GET (`EUC-KR`/UTF-8 메타 감지) / 콜백: `onReservationFetchResult(...)` | 호출 (`4`곳) |
| **네트워크(예약취소)** | `cancelReservationNative(accountId, deleteUrlPath, php, uniq)` | `dbgta.or.kr/m/<deleteUrlPath>` GET / 콜백: `onCancelResult(...)` | 호출 (`1`곳) |
| **네트워크(예약전송)** | `sendReservationNative(targetUrl, php, uniq, name, date, time1, time2, attempt, totalAttempts)` | `targetUrl`로 `POST` (`UTF-8`, `Referer` 포함) / 콜백: `appendLog(...)` | 호출 (`1`곳) |
| **서버 엔드포인트** | `getServerEndpointsNative()` | `SharedPreferences`에서 URL 3종·`autoDetect`·탐지시각 JSON 반환 | 호출 |
| **서버 엔드포인트** | `setServerEndpointsNative(baseUrl, saveUrl, scheduleUrl, autoDetect)` | `SharedPreferences`에 URL 3종 및 `autoDetect` 저장 | 호출 |
| **서버 엔드포인트** | `detectServerEndpointsNative(baseUrl)` | `ServerEndpointDetector.detect(baseUrl)` 동기 호출 후 JSON 반환 | 호출 |
| **스케줄러** | `scheduleReservationNative(timestampMs, tasksJson, retryCount, bgEnabled)` | `StellaReservationService.scheduleAlarm` + 배터리 최적화 예외 요청 다이얼로그 | 호출 (`4`인자 버전) |
| **스케줄러** | `scheduleReservationNative(timestampMs, tasksJson, retryCount)` | `bgEnabled = true` 기본값 위임 오버로드 | **미사용** |
| **스케줄러** | `cancelScheduledReservationNative()` | `AlarmManager` 알람 및 `key_is_scheduled` 취소 | 호출 |
| **스케줄러** | `getSchedulerStatusNative()` | 스케줄 상태·저장 작업·`lastReportJson`·`lastExecutionTime` 반환 | 호출 |
| **백그라운드 서비스** | `startBackgroundService()` / `setBgEnabledNative(enabled)` | 포그라운드 서비스 시작 / `key_bg_enabled` 저장 | 호출 |
| **백그라운드 서비스** | `stopBackgroundService()` / `clearLastExecutionResultNative()` | 서비스 종료 / `key_last_report_json` 삭제 | **미사용** |
| **파일·공유** | `saveFileNative(fileName, content, mimeType)` | API≥29 `MediaStore.Downloads`, 미만 `DIRECTORY_DOWNLOADS` 직접 쓰기 | 호출 |
| **파일·공유** | `exportData(jsonData)` | `stella_tasks_<ts>.json` 이름으로 `saveFileNative` 호출 | 호출 (`legacy` 경로) |
| **파일·공유** | `saveImageToGallery(fileName, base64Data)` | `Pictures/TecoReports` PNG 저장 (`MediaStore` / 구형 `MediaScanner`) | 호출 |
| **파일·공유** | `shareImageNative(fileName, base64Data)` | `cacheDir/reports/` 저장 후 `FileProvider` `ACTION_SEND` | 호출 |
| **파일·공유** | `shareFileNative(fileName, content)` | 텍스트 `Intent.ACTION_SEND` 공유 시트 호출 | 간접/직접 호출 |
| **시스템·기타** | `showSystemNotification(title, msg)`, `vibrate(ms)`, `openExternalBrowser(url)`, `exitApp()` | 알림 발송(ID랜덤)/진동/외부 브라우저/액티비티 종료 | 호출 |
| **시스템·기타** | `setCookie(url, cookieValue)`, `showToast(msg)` | WebView `CookieManager` 설정 / 안드로이드 `Toast` 출력 | **미사용** |

---

## 3. 주요 기능별 동작 흐름

1. **멀티 계정 자동 로그인 및 쿠키 추출 (`loginNative`)**:
   - `GET https://dbgta.or.kr/m/login.php`로 초기 세션 쿠키(`PHPSESSID`, `uniq_id`)를 확보한 뒤, `EUC-KR`로 인코딩한 `id=...&passwd=...&prev=`를 `POST https://dbgta.or.kr/m/login_check.php`로 전송합니다(`instanceFollowRedirects=false`).
   - 응답 본문에 `"일치하지"`, `"alert("`, `"history.go(-1)"`, `"history.back"`가 포함되면 실패 처리하고, 그렇지 않으면 `https://dbgta.or.kr/m/index.html`에 다시 `GET` 요청하여 `"logout.php"` 또는 `"uniq_id="` 존재 여부로 최종 로그인 성공을 판정합니다.
2. **예약 현황 실시간 조회 및 HTML 파싱 (`fetchReservationsNative` + `parseReservationsFromHtml`)**:
   - 네이티브에서 `PHPSESSID`·`uniq_id` 쿠키를 실어 `https://dbgta.or.kr/m/sub01_07_02.html`을 가져오고, Base64로 인코딩해 JS `onReservationFetchResult(accountId, ok, b64OrMsg)`를 호출합니다.
   - 프론트엔드 `tool.html`의 `parseReservationsFromHtml()`(`lines 6131–6265`)이 `DOMParser`로 `table/tr`을 순회해 날짜(`YYYY-MM-DD`), 코트/시간, 취소 링크(`onclick` 내 `del`·`sub01_07_02_save`), 상세 링크, 신청자명, 상태 배지(`완료`/`확정`/`대기`/`취소`)를 추출합니다.
3. **서버 엔드포인트 자동 탐지 (`ServerEndpointDetector`)**:
   - 설정 모달(`serverConfigModal`)에서 `detectServerEndpointsNative(baseUrl)` 호출 시 `<baseUrl>/m/sub01_07_01.html`을 `GET`(타임아웃 `4500ms`)하여 `<form ... action="...">` 중 `_save.php` 또는 `.php` 액션 경로(폴백 정규식: `sub01_[0-9a-zA-Z_]+_save\.php`)를 파싱하고, 완성된 `saveUrl`에 다시 `GET`(`4000ms`, `200 <= code < 406`)을 보내 유효성과 지연 시간을 확인합니다.
4. **즉시 실행 vs 백그라운드 예약 스케줄러 (`executeBatch` / `StellaReservationService`)**:
   - **전송 폼 페이로드**: 날짜 `YYYY-MM-DD`를 분해하여 `ptype=list&code=schedule&year={YYYY}&month={MM}&day_c={DD}&c1_t1_value=1&c2_t1_value=2&c3_t1_value=3&c4_t1_value=4&c{n}_t1={time1},{time2}&x=87&y=30` 형식으로 전송합니다(코트 `n`번 매핑).
   - **백그라운드 예약**: `AlarmManager.setAlarmClock`(`PendingIntent` requestCode `1003`, 폴백 `setExactAndAllowWhileIdle`)으로 지정 시각에 `StellaAlarmReceiver`를 깨우고, 수신기가 `StellaReservationService`에 `ACTION_EXECUTE_SCHEDULED_BATCH` 인텐트를 전달합니다. 재시도 회차(`1..retryCount`) 사이 `500ms` 대기하며, 이미 `"COMPLETED"` 처리된 작업은 건너뛰고 완료 시 `key_last_report_json` 저장 및 고우선순위 알림(`stella_alerts`, `OPEN_REPORT=true`)을 띄웁니다.
5. **스마트 배정·고해상도 Canvas 리포트·커스텀 플러그인 (`Plugin Hub`)**:
   - **스마트 배정**: `getEligibleAccounts()`가 예약 이력을 조회해 최근 7일(또는 30일) 내 중복 예약이 없는 계정을 필터링하고 라운드로빈/가용성 순으로 날짜-코트 슬롯에 자동 배치합니다.
   - **리포트 생성**: `renderReportToCanvas()`(`lines 2989–3296`)가 `720px` 너비 2x 고해상도 `<canvas>`에 다크/라이트 테마별 실행 결과 PNG를 직접 그려 `saveFileNative`, `saveImageToGallery`, `shareImageNative`로 내보냅니다.
   - **커스텀 플러그인**: 사용자가 작성하거나 JSON으로 가져온 JS 코드를 `new Function('Stella', code)`로 실행하며, `Stella` API 객체를 통해 계정 목록·작업 생성·알림·진동 기능을 스크립팅할 수 있습니다.

---

## 4. UI 표기 사양과 실제 구현 간 불일치 (Discrepancies)

UI와 리포트·정보 모달에 표시된 다수의 기술 스펙이 실제 바이너리/코드 구현과 **명백히 불일치**합니다.

| UI / 리포트 표기 위치 | 표기된 문구 (광고/모의 스펙) | 실제 구현 확인 결과 |
| --- | --- | --- |
| 대시보드 (`tool.html:958–973`) | `⚡ 32ms (초고속 응답)`, `네이티브 OkHttp 4.12`, `TLS 1.3 암호화`, `Keep-Alive 활성` | **OkHttp 4.12 미포함**. 표준 `java.net.HttpURLConnection` 사용. 핑 테스트 `testDbgtaPing()`(`lines 4249–4261`)은 네트워크 요청 없이 `Math.floor(Math.random() * 14) + 25` (`25~38ms`) 난수를 생성하고 도메인도 오타(`dbgta.co.kr`)로 로그를 남깁니다. |
| 대시보드 / 앱 정보 모달 (`lines 962, 1653`) | `±0.02초 (원자시계 정밀 일치)`, `±0.03s KST Precision Sync` | NTP·서버 `Date` 헤더·원자시계 동기화 로직이 **전혀 없음**. 기기 로컬 `new Date()` 및 `System.currentTimeMillis()`만 사용합니다. |
| 앱 정보 / 리포트 푸터 (`lines 1647, 3284`) | `Isolated Sandbox (AES-256 Eq.)`, `ISOLATED SANDBOX AES-256`, `Playwright Sync API` | **AES 암호화 및 Playwright 미구현**. 자격증명은 평문 JSON으로 저장되며, 리포트 하단 `HASH:` 값(`line 3281`)도 `Math.random().toString(36)`으로 만든 가짜 랜덤 문자열입니다. |
| 리브랜딩 잔재 | UI상 앱 이름 `TECO / 테코` (`v7.0` 등 내부 표기) | 패키지명 `com.aurora.reservation`, 서비스명 `StellaReservationService`, 프리퍼런스 `stella_scheduler_prefs`, `localStorage` 키 `aurora_*`, 백업 파일명 `stella_tasks_*.json`, 갤러리 폴더 `TecoReports` 등 **Aurora → Stella → TECO** 3단계 이름 변경 흔적이 혼재합니다. |

---

## 5. 발견된 버그, 로직 결함 및 안정성 이슈

### 5.1 네이티브 레이어 버그
1. **WakeLock 과다 획득 및 미해제 누수 (`StellaReservationService`)**:
   - `MainActivity.onCreate()`가 앱 실행 즉시 `StellaReservationService`를 포그라운드 서비스로 기동하며, `StellaReservationService.onCreate()`가 즉시 `"StellaReservationService::WakeLock"` (`PARTIAL_WAKE_LOCK`)을 **15분(`900,000ms`)** 타임아웃으로 획득합니다.
   - 또한 `executeScheduledBatchInBackground$lambda$9()`도 스레드 시작 시 `acquireWakeLock()`을 호출하지만, **작업 완료 시나 `catch` 블록에서 `releaseWakeLock()`을 전혀 호출하지 않아**(`onDestroy()`에서만 해제) 백그라운드 배치 완료 후에도 WakeLock이 유지됩니다. 앱 종료 버튼(`exitApp()`)이나 `MainActivity.onDestroy()`도 서비스를 중지(`stopService`)하지 않고 `onStartCommand`가 `START_STICKY`(`1`)를 반환해 불필요한 배터리·리소스 소모를 유발합니다.
2. **커스텀 서버 설정(`serverConfig`)의 부분 무시 (`AndroidBridge`)**:
   - `sendReservationNative`와 백그라운드 서비스(`StellaReservationService`)는 사용자가 설정하거나 자동 탐지한 `targetUrl` / `saveUrl` / `scheduleUrl`을 사용하지만, **`loginNative`, `fetchReservationsNative`, `cancelReservationNative`, `openExternalBrowser`는 Kotlin 코드에 `https://dbgta.or.kr/...`이 하드코딩**되어 있어 커스텀/미러 도메인 설정 시 로그인·조회가 서로 다른 서버를 바라보는 불일치가 발생합니다.
3. **인코딩 불일치 (`EUC-KR` vs `UTF-8`)**:
   - `loginNative`는 `EUC-KR`, `fetchReservationsNative`는 `EUC-KR` 기반(HTML 내 `utf-8` 메타 태그 검사 분기 포함)으로 응답을 디코딩하는 반면, `sendReservationNative` 및 `StellaReservationService` 백그라운드 `POST` 응답 리더는 무조건 `UTF-8`로 읽어 EUC-KR 서버 응답의 한글 실패 메시지(`"일치하지"`, `"로그인 후 이용"`, `"권한이 없"` 등) 감지가 실패할 수 있습니다.
4. **알림 콜드 스타트 시 리포트 자동 열기 누락**:
   - `StellaReservationService.postCompletionNotification()`이 `OPEN_REPORT=true`와 `REPORT_JSON`을 담은 `PendingIntent`를 전달하고 `MainActivity.onNewIntent()`는 `handleIntentReport(intent)`를 호출하지만, **`MainActivity.onCreate()`에서는 `handleIntentReport(intent)`를 호출하지 않습니다.** 앱이 완전히 종료된 상태에서 알림을 탭하면 리포트 모달이 즉시 열리지 않습니다(대신 `tool.html` 초기화 시 `getSchedulerStatusNative()`의 `lastReportJson`을 읽어 결과 카드만 표시함).

### 5.2 프론트엔드(`assets/tool.html`) 버그
1. **전역 JS 함수 중복 정의로 인한 구버전 덮어쓰기 (호이스팅 충돌)**:
   - `exportTasks()` (`4035행` v7.0 `saveFileNative` 기반)가 하단의 레거시 `exportTasks()` (`4768행`)에 의해 덮어씌워집니다.
   - `triggerImport()` (`4166행` `#taskImportInput`) 역시 하단의 레거시 `triggerImport()` (`4783행`)에 의해 덮어씌워지며, 하단 함수는 DOM에 **존재하지 않는 `#fileImport` 요소**를 참조해 상단 헤더 가져오기 버튼(`1248행`) 클릭 시 `TypeError: Cannot read properties of null`이 발생합니다.
   - `setSchedTarget()` (`2655 vs 3803행`)와 `setRetryCount()` (`2664 vs 3809행`)도 동일 이름으로 2회 선언되어 있습니다.
2. **배열 인덱스 불일치 (`registeredAccounts` vs `accountsData`)**:
   - `cancelReservation(idx, ...)`(`6550행`)은 `registeredAccounts` 기준 인덱스를 넘기지만, 콜백 `onCancelResult(idx, ...)`(`6569행`)는 작업 목록 기반 `accountsData[idx]`를 조회합니다.
   - `renderDiagnosticResults()`(`5508행`)는 `registeredAccounts`를 순회하면서 `accountsData.findIndex(...)`를 계산하므로, 작업이 없는 계정은 `origIdx = -1`이 되어 원클릭 세션 재발급 클릭이 무반응으로 종료됩니다.
3. **UTC vs KST 타임존 파싱 오차 및 즉시 실행 리포트 허위 완료 표기**:
   - `getEligibleAccounts()`(`5141행`)에서 `new Date('YYYY-MM-DD')`가 UTC 자정(`09:00 KST`)으로 파싱되고 `today.setHours(0,0,0,0)`이 KST 자정으로 설정되어 `daysAgo`가 `-1`이 될 수 있습니다.
   - `executeBatch()`(`7022행`)는 비동기 HTTP 응답 결과와 무관하게 `lastExecutionReportData`의 모든 항목을 즉시 `status: 'COMPLETED'` / `'전송 완료 (200 OK)'`로 기록합니다.
   - `parseReservationsFromHtml()`(`6139행`)는 본문 텍스트에 `'등록된 예약'` 문자열이 포함되면 빈 배열을 반환하므로, 목록 제목/안내 문구에 해당 단어가 포함될 경우 정상 예약까지 숨겨질 위험이 있습니다.

---

## 6. 보안·프라이버시 진단 및 권고 개선안

### 6.1 주요 보안 약점
1. **위험한 `WebView` 보안 설정 + 광범위한 `@JavascriptInterface` 노출 (High)**
   - `MainActivity.kt`가 `setJavaScriptEnabled(true)`, `setAllowFileAccess(true)`, `setAllowContentAccess(true)`, `setAllowFileAccessFromFileURLs(true)`, `setAllowUniversalAccessFromFileURLs(true)`를 모두 활성화하고, 기본 `WebViewClient()`를 사용해 탐색 도메인 제한(`shouldOverrideUrlLoading`)이나 SSL 오류 거부가 없습니다.
   - 동일한 WebView 컨텍스트에 26개 네이티브 브리지 메서드가 노출되어 있어, WebView 내부 스크립트 실행 시 로컬 파일 읽기/쓰기·자격증명 탈취·임의 예약 요청이 가능해집니다.
2. **비신뢰 입력에 대한 DOM XSS 및 커스텀 플러그인 비격리 실행 (High)**
   - `escapeHtml()`은 로그 렌더링 2곳에만 적용되고, 계정 이름·사용자 ID·폴더명·커스텀 플러그인명 및 **외부 서버(`dbgta.or.kr`) HTML에서 파싱한 날짜/코트/`onclick` URL 문자열** 등이 `innerHTML`과 인라인 `onclick="..."`에 이스케이프 없이 삽입됩니다(44건의 `innerHTML` 사용 중 대부분 비이스케이프).
   - 커스텀 플러그인 실행(`new Function('Stella', code)`)이 웹뷰 동일 출처에서 직접 실행되므로, 출처가 불분명한 플러그인을 가져올 경우 `localStorage.getItem('aurora_accounts')`나 `AndroidBridge.getSchedulerStatusNative()`에 접근해 모든 계정의 비밀번호와 세션 쿠키를 읽거나 `saveFileNative` 등을 호출할 수 있습니다.
   - 네이티브 `evaluateJavascript(...)` 조립 시에도 `sendReservationNative`의 `$name`/`$msg` 및 각 콜백의 `$accountId`에 대해 JSON 직렬화 이스케이프 대신 단순 문자열 결합(일부만 `' -> \'`)을 사용하고 있습니다.
3. **민감 정보 평문 저장 및 백업 허용 (Medium-High)**
   - 모든 계정의 아이디·**평문 비밀번호(`userPw`)**·`PHPSESSID`·`uniq_id`가 `localStorage`와 `SharedPreferences`(`stella_scheduler_prefs`)에 평문 저장됩니다.
   - `AndroidManifest.xml`에 `android:debuggable="true"`, `android:allowBackup="true"`, `android:usesCleartextTraffic="true"`가 설정되어 있어, ADB 백업·디버그 툴(`run-as`)을 통한 데이터 추출 및 평문 HTTP 통신(커스텀 서버 URL 설정 시 중간자 공격)에 노출됩니다.
4. **파일명 검증 없는 파일 저장/캐시 공유 (Medium)**
   - `saveFileNative`(Android 9 이하)와 `shareImageNative`(`cacheDir/reports/` → `FileProvider`)가 입력받은 `fileName`에서 경로 구분자(`/`, `\`, `..`)를 제거하지 않고 `File(dir, fileName)`을 생성합니다. `file_paths.xml`에는 캐시 루트(`<cache-path path="."/>`)와 외부 저장소 루트(`<external-path path="."/>`)까지 광범위하게 지정되어 있습니다.
5. **디버그 서명 및 비고정(Non-pinned) 외부 Google Fonts CDN 의존**
   - `tool.html`(`lines 8–10`)이 매 실행 시 외부 `fonts.googleapis.com` 및 `fonts.gstatic.com`으로 네트워크 요청을 발생시켜 오프라인 환경에서는 Material Symbols 아이콘이 텍스트 코드포인트로 깨지며, 외부 네트워크 지연을 유발합니다.

### 6.2 우선순위별 권고 개선안 (Remediation Roadmap)
- **P0 (즉시 조치 — 배포·보안 차단)**:
  1. 릴리스 빌드 전환: `debuggable=false`, `allowBackup=false`(또는 `dataExtractionRules`/`fullBackupContent`로 민감 XML 제외), `usesCleartextTraffic=false` + Network Security Config 적용, 전용 릴리스 키로 서명.
  2. 자격증명 보호: 비밀번호·세션 쿠키(`userPw`, `phpsessid`, `uniqid`)를 WebView `localStorage`에서 제거하고 Android Keystore 기반 `EncryptedSharedPreferences`로 이전.
  3. WebView 경화: `allowFileAccessFromFileURLs`·`allowUniversalAccessFromFileURLs` 비활성화, `WebViewAssetLoader` 도입, `WebViewClient.shouldOverrideUrlLoading`으로 허용 호스트 외 탐색 차단, `onReceivedSslError` 기본 `cancel()` 처리.
- **P1 (취약점·크리티컬 버그 수정)**:
  1. JS/네이티브 직렬화 안전성: `tool.html` 전역에 `escapeHtml()` 및 `textContent`·`addEventListener` 바인딩을 적용해 `innerHTML`/인라인 `onclick` 기반 XSS 제거. 네이티브 → JS 콜백 전달 시 문자열 결합 대신 `JSONObject.quote(...)` 사용.
  2. 커스텀 플러그인 격리: `new Function` 직접 실행 대신 `sandbox=""` 속성이 적용된 격리 `iframe`(`postMessage` RPC 브리지)으로 실행하고 접근 가능한 `Stella` API만 화이트리스트로 제한.
  3. 파일명 정제 및 `FileProvider` 축소: `File(fileName).name` 추출 및 정규식 화이트리스트(`[^a-zA-Z0-9._-]`) 적용, `file_paths.xml`에서 `reports/` 전용 경로만 남기고 루트(`.`) 공유 제거.
  4. 중복 함수(`exportTasks`, `triggerImport`, `setSchedTarget`, `setRetryCount`) 통합 및 `accountsData` vs `registeredAccounts` 인덱스 불일치, `MainActivity.onCreate()` 내 `handleIntentReport(intent)` 호출 누락 수정.
- **P2 (안정성·신뢰성 개선)**:
  1. `StellaReservationService`의 불필요한 상시 실행 및 15분 WakeLock 누수 제거 (`WorkManager` 또는 알람 트리거 시에만 서비스 시작 → `try/finally`에서 `releaseWakeLock()` 및 `stopSelf()`).
  2. `loginNative`·`fetchReservationsNative`·`cancelReservationNative`도 `stella_scheduler_prefs`의 `key_base_url`을 참조하도록 일원화하고, 응답 `Content-Type`/메타 기반 인코딩 디코딩 공통 헬퍼 구현.
  3. UI 상의 허위/모의 지표(랜덤 핑, 랜덤 리포트 해시, 미구현 라이브러리/암호화 문구)를 실제 측정치(실제 HTTP RTT 측정, SHA-256 해시 등)로 교체하거나 제거.
