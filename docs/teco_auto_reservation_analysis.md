> **아카이브 문서**: `v1.1` 고도화 설계 당시 자동예약 파이프라인 감사 보고서입니다.

# `TECO (테코)` 자동예약 시스템 심층 분석 보고서

- **분석 기준 소스**:
  - 재구성·보안 강화 프로젝트: [저장소 루트](../) ([MainActivity.kt](../app/src/main/java/com/aurora/reservation/MainActivity.kt), [DbgtaHttpClient.kt](../app/src/main/java/com/aurora/reservation/DbgtaHttpClient.kt), [ReservationBatchRunner.kt](../app/src/main/java/com/aurora/reservation/ReservationBatchRunner.kt), [StellaReservationService.kt](../app/src/main/java/com/aurora/reservation/StellaReservationService.kt), [StellaAlarmReceiver.kt](../app/src/main/java/com/aurora/reservation/StellaAlarmReceiver.kt), [ServerEndpointDetector.kt](../app/src/main/java/com/aurora/reservation/ServerEndpointDetector.kt), [tool.html](../app/src/main/assets/tool.html))
  - 원본 분석 APK 비교 근거: [teco-debug.apk](file:///<local-path>) 추출물 (`원본 tool.html`, `StellaReservationService DEX`, `AndroidBridge DEX`)
- **핵심 요약**: `TECO`의 자동예약은 **① 스마트 자동 배정(계정·슬롯 분배)** → **② 포그라운드 즉시/타이머 실행(`executeBatch`)** 또는 **③ 안드로이드 알람 기반 백그라운드 배치(`StellaAlarmReceiver` → `StellaReservationService` → `ReservationBatchRunner`)** → **④ `dbgta.or.kr` PHP 폼 POST 전송 및 응답 키워드 판정**의 4계층으로 구성됩니다. 분석 결과, 코드상 **원본 포그라운드 vs 백그라운드 HTTP 폼 파라미터 불일치**, **앱 포그라운드 실행 중 알람 시각 도달 시 이중 발송(Double-Execution) 경합**, **오픈 정각 직전 동기 `autoDetect` 왕복 지연(최대 8.5s)**, **성공/실패 문자열 오탐 가능성**, **다중 계정 순차 전송 지연** 등 실제 오픈 경쟁 성공률에 직접 영향을 주는 구조적 특성과 엣지 케이스가 확인되었습니다.

---

## 1. 자동예약 전체 실행 아키텍처

```mermaid
flowchart TD
    Smart["스마트 배정 (tool.html)<br/>getEligibleAccounts + calculateSmartAllocation"] -->|"작업 생성 (accountsData)"| Tasks["예약 작업 목록 (1계정 1작업)"]

    Tasks -->|"즉시 실행<br/>runExecution / runFolderExecution"| FGBatch["포그라운드 배치<br/>executeBatch(targets)"]
    Tasks -->|"스케줄러 시작<br/>toggleTimerReservation()"| Dual["이중 예약 등록"]

    Dual -->|"1. 40ms JS 폴링<br/>startSchedulerCountdownInterval"| FGBatch
    Dual -->|"2. 네이티브 알람<br/>scheduleReservationNative"| Alarm["AlarmManager.setAlarmClock<br/>(폴백 setExactAndAllowWhileIdle)"]

    FGBatch -->|"autoDetect==true 시<br/>detectServerEndpointsNative"| Detect1["sub01_07_01.html GET<br/>+ saveUrl GET 프로브"]
    FGBatch -->|"attempt=1..retryCount<br/>순차 sendReservationNative"| BridgeSend["MainActivity.sendReservationNative<br/>-> DbgtaHttpClient.sendReservation"]

    Alarm -->|"정각 브로드캐스트<br/>ACTION_EXECUTE_ALARM"| Receiver["StellaAlarmReceiver.onReceive<br/>(WakeLock 180s try/finally)"]
    Receiver -->|"startForegroundService"| BGService["StellaReservationService<br/>(WakeLock 120s try/finally)"]
    BGService -->|"executeScheduledBatchInBackground"| Runner["ReservationBatchRunner.runBatch"]
    Runner -->|"autoDetect==true 시"| Detect1
    Runner -->|"attempt=1..retryCount<br/>순차 sendReservation"| Post["POST /m/sub01_07_01_save.php<br/>(Cookie: PHPSESSID, uniq_id)"]
    BridgeSend --> Post

    Post -->|"HTTP 200~399 + 키워드 검사"| Result["COMPLETED / FAILED 판정"]
    Result -->|"백그라운드 완료"| Notify["고우선순위 알림 (OPEN_REPORT=true)<br/>+ onBackgroundExecutionCompleted"]
```

---

## 2. 단계별 세부 메커니즘 분석

### 2.1 스마트 자동 배정 (`Smart Easy Booking`)
`Plugin Hub` 내장 기능으로 [tool.html:5465–5770](../app/src/main/assets/tool.html#L5465-L5578)에서 실행됩니다.

1. **계정 선별 (`getEligibleAccounts(inactivityDays)`)**:
   - `getUniqueBaseAccounts()`로 등록 계정 목록을 수집한 뒤, 이미 `accountsData`에 들어가 있는 계정은 `isAccountAlreadyInTaskList(acc)`로 **원천 제외**합니다(`1계정 1작업` 원칙).
   - `realtimeReservationsStore` / `allReservationsCache`에 저장된 서버 조회 이력을 순회해 날짜를 `parseLocalYmd()`(로컬 자정 기준)로 파싱합니다.
   - `rTime >= today`이면서 상태가 `'예약중'`, `'예약완료'`이거나 `deleteUrl`이 살아 있고 취소/이용완료가 아닌 경우 `hasActiveBooked = true`, `daysAgo = -1`로 분류하여 배정에서 제외합니다.
   - `inactivityDays` 필터 기본값은 **7일**(`3`, `7`, `14`, `0=모든 계정` 선택 가능)이며, `daysAgo < inactivityDays`인 최근 예약 계정도 제외합니다.
2. **우선순위 정렬 (`getAccountScore`)**:
   - `1,000,000`점: 예약 이력이 전혀 없는 계정 (`Infinity` / `historyCount === 0`, 최우선)
   - `daysAgo`점: 마지막 예약 경과 일수가 오래된 순
   - `-999,999`점: 현재 진행/예정 예약 보유 (`inactivityDays === 0`일 때도 최후순위)
   - `-9,999,999`점: 이미 작업 목록에 등록된 계정
3. **슬롯 생성 및 2타임 묶음 배정 (`calculateSmartAllocation`, [tool.html:5580–5633](../app/src/main/assets/tool.html#L5580-L5633))**:
   - `ALL_TIME_SLOTS` (`07 ~ 08` ~ `21 ~ 22`, 총 15개 1시간 단위) 중 선택된 `smartCourts` × `smartTimes` 순열로 `allSlots` 배열을 만듭니다.
   - 2개씩 묶어(`i += 2`) `slotPairs` (`{ court: allSlots[i].court, time1: allSlots[i].time, time2: allSlots[i+1]?.time || '선택안함' }`)를 생성하고, 정렬된 `eligible` 계정과 `1:1` 매칭(`Math.min(slotPairs.length, accountsToUse.length)`)한 뒤 `accountsData`에 등록합니다.

### 2.2 스케줄러 등록 및 알람 트리거 (`toggleTimerReservation` & `StellaReservationService`)
1. **목표 시각 해석 ([tool.html:7793–7806](../app/src/main/assets/tool.html#L7793-L7806))**:
   - 사용자가 지정한 `targetTime`(`HH:MM:SS`, 초 단위 입력 및 `-10s/-1s/+1s/+10s/+1m` 미세조정, `00:00:00`/`현재시간`/`+1분 정각` 프리셋 지원)을 기기 로컬 `new Date()` 기준 오늘 시각으로 계산하고, 이미 지났거나 현재 이하이면 **자동으로 `+1일`(내일)**로 넘깁니다.
2. **토큰 바인딩 및 네이티브 전달 ([tool.html:7835–7860](../app/src/main/assets/tool.html#L7835-L7860))**:
   - `registeredAccounts`와 매칭해 `t.accountId = matched.id`로 정규화한 `targets` JSON(비밀번호/쿠키 평문은 네이티브 `Vault.scrubTasksJson`에서 제거)과 `retryCount`(`1, 3, 5, 10`, 네이티브에서 `1..20`으로 클램프), `isBgEnabled`, 현재 `serverConfig`를 네이티브로 전달합니다.
3. **안드로이드 알람 등록 ([StellaReservationService.kt:380–420](../app/src/main/java/com/aurora/reservation/StellaReservationService.kt#L380-L420))**:
   - `Android 12+(S)` 이상에서 `AlarmManager.canScheduleExactAlarms()`가 참이면 최우선으로 **`AlarmManager.setAlarmClock()`**을 호출해 Doze 유휴 모드 제약을 우회합니다.
   - 불가 또는 `SecurityException` 시 `setExactAndAllowWhileIdle()`, 권한 미허용 시 `setAndAllowWhileIdle()`로 폴백합니다.
   - 재부팅 시 `AndroidManifest.xml`에 등록된 `StellaAlarmReceiver`(`BOOT_COMPLETED`)가 `restoreScheduleOnBoot()`를 호출해 목표 시각이 아직 미래인 알람을 재등록합니다.
4. **WakeLock 및 서비스 생명주기 개선점**:
   - 원본 APK는 앱 실행 즉시 15분(`900,000ms`) WakeLock을 잡고 백그라운드 실행 후에도 해제하지 않았으나, 재구성 코드에서는 [StellaAlarmReceiver.kt:17–41](../app/src/main/java/com/aurora/reservation/StellaAlarmReceiver.kt#L17-L41)(`180s` 상한, `finally` 해제)와 [StellaReservationService.kt:148–224](../app/src/main/java/com/aurora/reservation/StellaReservationService.kt#L148-L224)(배치 스레드 내 `120s` 상한, `finally`에서 `releaseWakeLock()` + `isScheduled || bgEnabled` 거짓 시 `stopForeground` & `stopSelf()`)로 제한되었습니다.

### 2.3 서버 엔드포인트 자동 탐지 (`ServerEndpointDetector`)
- `autoDetect == true`(기본 활성화)이면 포그라운드 `executeBatch`([tool.html:7631–7635](../app/src/main/assets/tool.html#L7631-L7635)) 및 백그라운드 `ReservationBatchRunner.runBatch`([ReservationBatchRunner.kt:40–49](../app/src/main/java/com/aurora/reservation/ReservationBatchRunner.kt#L40-L49)) 모두 예약 루프 시작 직전에 다음 2단계 HTTP 요청을 수행합니다([ServerEndpointDetector.kt:63–119](../app/src/main/java/com/aurora/reservation/ServerEndpointDetector.kt#L63-L119)):
  1. `<baseUrl>/m/sub01_07_01.html` `GET` (`4,500ms` connect/read timeout) → `<form ... action="...">` 중 `_save.php` 또는 `.php` 추출(폴백 정규식: `sub01_[0-9A-Za-z_]+_save\.php`, 최종 폴백 `<baseUrl>/m/sub01_07_01_save.php`).
  2. 추출된 `saveUrl`에 `GET` 프로브 요청 (`4,000ms` timeout, `200..405` 응답 시 성공 처리).

### 2.4 배치 전송 루프 및 성공/실패 판정
- **반복 루프 ([ReservationBatchRunner.kt:76–117](../app/src/main/java/com/aurora/reservation/ReservationBatchRunner.kt#L76-L117), [tool.html:7660–7673](../app/src/main/assets/tool.html#L7660-L7673))**:
  - 외부 루프 `attempt = 1..retryCount`, 내부 루프 `targets` 순차 처리.
  - 이전 회차에서 이미 `COMPLETED` 상태가 된 작업은 `continue`로 건너뛰어 성공한 계정의 중복 전송을 막습니다.
  - 회차 종료 후 다음 회차 진입 전 **`500ms` 고정 대기** (`Thread.sleep(500L)` / `setTimeout(500)`).
- **서버 응답 판정 ([DbgtaHttpClient.kt:259–274, 368–380](../app/src/main/java/com/aurora/reservation/DbgtaHttpClient.kt#L259-L274))**:
  - HTTP `200..399` 범위이면서 응답 본문(`HttpCharsetDecoder`로 EUC-KR/UTF-8 자동 디코딩)에 아래 문자열이 없으면 성공(`COMPLETED`) 처리합니다:
    - 세션 실패: `"일치하지"`, `"로그인 후 이용"`
    - 권한/유효성 거부: `"올바르지 않은"`, `"권한이 없"`
    - 마감/중복: `"이미 예약"`, `"마감"` *(원본 `StellaReservationService`에는 이 2개 키워드가 없었고 재구성 시 추가됨)*
  - 타임아웃/예외 시 `statusCode = -1`, `FAILED`로 기록하며 포그라운드 JS `sendReservationRequest`에는 별도 `12,000ms` 응답 대기 가드([tool.html:7560–7565](../app/src/main/assets/tool.html#L7560-L7565))가 존재합니다.

---

## 3. 정밀 분석으로 드러난 핵심 결함·불일치 및 실전 리스크

### 3.1 [중요] HTTP `POST` 폼 파라미터 스키마 불일치 (포그라운드 원본 vs 백그라운드)
원본 `teco-debug.apk` 내부에서도 **포그라운드 실행 코드**와 **백그라운드 실행 코드**가 서로 다른 `POST` 바디를 생성하고 있었습니다.

| 필드 | 원본 포그라운드 JS (`원본 tool.html:6908-6914`) | 원본 백그라운드 DEX (`StellaReservationService.txt:2101-2249`) & [DbgtaHttpClient.kt:407-409](../app/src/main/java/com/aurora/reservation/DbgtaHttpClient.kt#L407-L409) |
| --- | --- | --- |
| `c1_t1_value` ~ `c4_t1_value` | 선택한 코트(`cn`)에만 `"07 ~ 08,08 ~ 09,"` (끝 쉼표 포함), 나머지 코트는 `""` | 코트 선택과 무관하게 항상 고정 숫자 **`"1"`, `"2"`, `"3"`, `"4"`** 전송 |
| `c{cn}_t1` | 선택한 시간마다 **키 반복** (`c2_t1=07 ~ 08&c2_t1=08 ~ 09`) | 쉼표로 합친 **단일 문자열** (`c2_t1=07+%7E+08%2C08+%7E+09`) |
| 공통 필드 | `ptype=list&code=schedule&year=YYYY&month=MM&day_c=DD&x=87&y=30` | 동일 (`ptype=list&code=schedule&year=YYYY&month=MM&day_c=DD&x=87&y=30`) |

- **위험도**: 실제 `dbgta.or.kr/m/sub01_07_01_save.php` 서버가 `$_POST["c{$n}_t1_value"]` 문자열(`explode(',', ...)`)이나 PHP 다중 키(`c2_t1` 반복/배열)를 파싱하는 구조라면, 고정 정수 `"1..4"` + 단일 쉼표 문자열 방식에서는 **1타임만 처리되거나 2타임 동시 선택·백그라운드 예약이 실패할 가능성**이 있습니다.

### 3.2 [중요] 포그라운드 대기 중 알람 정각 도달 시 이중 발송 경합 (Double-Execution Race)
- `toggleTimerReservation()`은 **Android `AlarmManager` 알람 등록**과 **WebView 내부 40ms `setInterval` 카운트다운**을 **동시에** 실행합니다([tool.html:7858–7865](../app/src/main/assets/tool.html#L7858-L7865)).
- 목표 시각(`00:00:00` 등)에 사용자가 앱 화면을 열어둔 상태면:
  1. JS 카운트다운이 `diff <= 0`을 감지해 포그라운드 `executeBatch()` 실행
  2. 같은 시각 Android `AlarmManager`가 `StellaAlarmReceiver`를 깨워 백그라운드 `ReservationBatchRunner.runBatch()` 동시 실행
- 두 경로 간 공유 실행 락이나 `targetTimestamp` 소비(claim) 원자성이 없어 **동일 작업이 2배(`2 × retryCount`회) 전송되고 리포트가 상호 덮어씌워지는 경합**이 발생합니다.

### 3.3 오픈 정각 경쟁 타이밍 페널티 (속도·지연·시차)
1. **발송 정각 직전 `autoDetect` 동기 지연**:
   - `autoDetect == true` 기본 설정에서는 정각(`00:00:00`)에 도달한 **직후** 실제 `POST`를 보내기 전에 `sub01_07_01.html` `GET` + `save.php` `GET` 프로브 2건을 먼저 동기 실행합니다. 오픈 트래픽 폭주 시 이 사전 탐지가 최대 **`8.5초`**(`4,500ms + 4,000ms`)까지 첫 번째 `POST` 출발을 지연시킬 수 있습니다(사전 탐지는 스케줄 등록 시점 또는 오픈 T-30초 이전에 끝내고, 발송 정각에는 캐시된 `saveUrl`로 즉시 발송하는 편이 유리함).
2. **기기 로컬 시계 의존 및 `clockSkewMs` 미연동**:
   - `pingServerNative`가 서버 `Date` 헤더와의 시차(`clockSkewMs`)를 계산하지만, `toggleTimerReservation()`의 알람/타이머 목표 시각은 로컬 시계 그대로 등록됩니다. 단말 시계가 서버보다 빠르면 오픈 직전 초동 요청이 거절되고, 느리면 늦게 출발합니다.
3. **다중 계정 완전 순차 실행 구조**:
   - `for (i in 0 until tasks)`가 한 계정의 `HttpURLConnection` 응답을 완전히 받은 뒤 다음 계정을 전송하므로, 계정 `5`개 × 서버 응답 지연 `1초`만 걸려도 5번째 계정은 정각 +4초 뒤에 첫 요청을 보냅니다. 선착순 환경에서는 `attempt`별로 타겟들을 스레드 풀(`ExecutorService`)로 병렬 전송하는 구조가 유리합니다.

### 3.4 응답 판정·세션 복구 및 프론트엔드 세부 엣지 케이스
1. **HTTP `200 OK` 본문 오탐 가능성 (`detectServerFailure`)**:
   - PHP/그누보드 계열 서버가 `HTTP 200` + `<script>alert('...')</script>` 형태로 실패를 반환할 때, 현재 6개 키워드(`일치하지`, `로그인 후 이용`, `올바르지 않은`, `권한이 없`, `이미 예약`, `마감`)에 걸리지 않는 거부 메시지(예: `"예약 가능 시간이 아닙니다"`, `"1일 최대 2시간"`, `"신청 기간"`, `"중복"`, `"취소 후"`)가 오면 **`COMPLETED`로 오판하고 재시도를 중단**합니다. (성공 시 서버가 돌려주는 긍정 메시지·리다이렉트 `Location` 확인 병행이 안전함)
2. **발송 도중 세션 만료 시 자동 재로그인 미구현**:
   - `Vault`에 비밀번호(`userPw`)가 저장되어 있어도 `ReservationBatchRunner`와 `executeBatch`는 기존 `PHPSESSID`/`uniq_id`로만 `POST`하며, `"세션 만료"` 감지 시 자동 `httpClient.login()` 후 재시도하는 복구 경로가 없습니다.
3. **스마트 배정 홀수 시간대 코트 경계 혼합 버그 ([tool.html:5593–5600](../app/src/main/assets/tool.html#L5593-L5600))**:
   - 여러 코트(예: `1코트`, `2코트`)를 선택한 상태에서 시간대를 **홀수 개**(예: `3개`) 고르면 `allSlots`를 2개씩 자를 때 `allSlots[2]`(`1코트 09~10`)와 `allSlots[3]`(`2코트 07~08`)이 한 작업에 묶여 `court: '1코트', time1: '09 ~ 10', time2: '07 ~ 08'`로 잘못 배정됩니다. (코트별로 `forEach` 내부에서 2개씩 `slotPairs`를 묶어야 안전함)
4. **즉시 실행 `executeBatch()`의 `accountId` 매칭 및 로그 표기 미세 불일치**:
   - 스케줄러 등록(`toggleTimerReservation`)과 달리 `executeBatch()` ([tool.html:7638–7647](../app/src/main/assets/tool.html#L7638-L7647))는 `matched.id`를 `t.accountId`에 대입하지 않고 레거시 `matched.phpsessid`(볼트 환경에서 비어 있음)만 복사해 `sendReservationRequest`로 넘깁니다.
   - `sendReservationRequest`([tool.html:7574](../app/src/main/assets/tool.html#L7574))가 4번째 인자(`name`)에 `acc.court || acc.name || '2코트'`를 전달하고 `MainActivity.sendReservationNative`([MainActivity.kt:415, 425](../app/src/main/java/com/aurora/reservation/MainActivity.kt#L415))가 이를 코트 번호 추출과 로그 출력 양쪽에 겸용하므로, 네이티브 로그에 계정명 대신 `"2코트"`가 기록됩니다.

---

## 4. 권고 개선 우선순위 (자동예약 신뢰성·성공률 기준)

1. **P0 — `dbgta.or.kr/m/sub01_07_01.html` 실제 폼 구조 기준 `POST` 바디 통일**:
   - 실제 사이트의 체크박스/hidden 필드(`c{n}_t1_value` vs `c{n}_t1`) 동작에 맞춰 `DbgtaHttpClient.buildReservationPostBody()`와 프론트엔드 스펙을 단일화해야 합니다(특히 `c1_t1_value=1..4` 하드코딩 여부 및 2타임 선택 시 서버 수락 형태 실측 검증 필요).
2. **P0 — 포그라운드·백그라운드 이중 발송 방지 락 도입**:
   - 알람 트리거 시점을 네이티브 `AtomicBoolean` 또는 `KEY_EXECUTED_TARGET_TS`로 원자적 선점(`claim`)하여 포그라운드와 백그라운드 중 **단 한쪽만 실행**되도록 차단해야 합니다.
3. **P1 — 사전 엔드포인트 탐지 분리 + 시계 오차(`clockSkewMs`) 보정 + 병렬 전송**:
   - `autoDetect`는 예약 대기 시작 시점 또는 실행 30초 전에 미리 끝내 정각 `POST` 지연을 `0ms`로 줄이고, `ping()`에서 관측된 `clockSkewMs`를 스케줄 목표 시각에 반영(옵션화)하며, 회차 내부 다중 계정 발송은 `ExecutorService` 병렬 발송으로 전환하는 것이 유리합니다.
4. **P1 — 실패 키워드 보강 / 성공 판정 정교화 및 스마트 배정 코트 경계 수정**:
   - `calculateSmartAllocation()`에서 코트별로 `slotPairs`를 생성하도록 분리하고, `executeBatch()` 내 `t.accountId = matched.id` 정규화 및 세션 만료 시 `Vault` 기반 자동 `login()` 1회 재시도를 연결하면 안정성이 크게 향상됩니다.
