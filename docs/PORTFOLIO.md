# TECO (테코) v1.4 — 포트폴리오 & 실사용 쇼케이스

대구 북구 테니스협회(`dbgta.or.kr`) 모바일 예약·조회·취소 자동화를 위한 **Android 네이티브 + WebView 하이브리드 애플리케이션** 포트폴리오입니다.  
모든 화면은 **Android 15 (API 35, `1080×2400`)** 환경의 최신 **v1.4 (build 5)** 실제 앱을 구동해 직접 캡처했습니다.

- **인터랙티브 웹 포트폴리오**: [`docs/portfolio/index.html`](./portfolio/index.html)
- **GitHub Releases**: https://github.com/Jump2540/teco/releases (`v1.1` → `v1.2` → `v1.3` → `v1.4`)

---

## 1. 검증된 핵심 지표

| 항목 | 결과 |
|---|---:|
| 프론트엔드 단위·통합 (`tests/tool_frontend.test.mjs`) | **43 / 43 통과** |
| Kotlin 단위 & `LocalTestHttpServer` EUC-KR HTTP 통합 | **67 / 67 통과** (Lint 오류 0건) |
| Headless Browser 실클릭 E2E (`real_flow_e2e.mjs`) | **16 / 16 통과** (런타임 예외 0건) |
| 다크/라이트/360px 전 화면 디자인·레이아웃 감사 | **51 / 51 통과** (`FLAGGED=0`) |
| R8 릴리스 APK (`app-release.apk`) 네트워크·업그레이드(`v1.3→v1.4`) | **통과** (콜드 스타트 1.88s) |

---

## 2. 실제 앱 사용 화면

### 실행 & 운영 워크스페이스 (Dark Theme)
| 실행 센터 (정밀 대기) | 운영 현황 대시보드 | 세션 Keystore Vault |
|---|---|---|
| ![실행 센터](./portfolio/assets/01_exec_standby_dark.png) | ![운영 현황](./portfolio/assets/02_dash_hub_dark.png) | ![세션 관리](./portfolio/assets/03_sessions_vault_dark.png) |

### 작업 설계 & 실서버 예약 관리 (Light Paper Theme)
| 예약 작업 큐 · 날짜별 목록 | 4단계 작업 등록 마법사 | 실서버 예약 내역 · 드라이런 |
|---|---|---|
| ![예약 작업](./portfolio/assets/04_tasks_folders_light.png) | ![작업 마법사](./portfolio/assets/05_task_wizard_slots_light.png) | ![예약 내역](./portfolio/assets/07_reservations_list_light.png) |

### 스마트 배정 · 스웜 실행 결과 · 엔진 정책 · 아키텍처
| 스마트 자동 배정 | 스웜 실행 결과 리포트 | 병렬 스웜 · 재시도 정책 | 앱 정보 · 중앙 업데이트 |
|---|---|---|---|
| ![스마트 배정](./portfolio/assets/06_smart_allocator_dark.png) | ![실행 결과](./portfolio/assets/08_run_center_report_dark.png) | ![엔진 정책](./portfolio/assets/09_exec_options_policy_dark.png) | ![아키텍처](./portfolio/assets/10_about_architecture_light.png) |

---

## 3. 시스템 아키텍처

```mermaid
flowchart LR
    UI["Paper WebView SPA\n(6 Tabs · Live Bridge)"] -->|"JavascriptInterface (52 calls)"| Bridge["MainActivity.AndroidBridge"]
    Bridge -->|"AES-256-GCM"| Vault["CredentialVault\n(Android Keystore)"]
    Bridge -->|"setAlarmClock / FGS"| Service["StellaReservationService\n& AlarmReceiver"]
    Service -->|"Atomic Lock & Skew"| Swarm["ParallelAgentCoordinator\n(Scout · Strikers · Verifier)"]
    Swarm -->|"EUC-KR Multipart & Verify"| Server["dbgta.or.kr"]
    Bridge -->|"SHA-256 + Cert Check"| Updater["AppUpdateManager\n(GitHub Releases)"]
```

- **중복 예약 차단 (`Idempotency & Verifier`)**: HTTP 5xx·타임아웃 등 성패가 모호한 응답 수신 시 맹목 재시도 대신 `/m/sub01_07_02.html` 실서버 등재 목록을 먼저 대조 검증해 이중 예약을 원천 차단합니다.
- **Keystore 하드웨어 격리 (`CredentialVault.kt`)**: 비밀번호·`PHPSESSID`·`uniq_id`는 Android Keystore AES-256-GCM 암호화 저장소에만 유지되며 내보내기 JSON 및 WebView 평문 저장을 배제합니다.
- **중앙 업데이트 검증 (`AppUpdateManager.kt`)**: GitHub Releases `version.json` 기반 SHA-256 다이제스트·패키지 ID·서명 인증서 일치 여부를 모두 통과한 APK만 시스템 설치 화면으로 전달합니다.
