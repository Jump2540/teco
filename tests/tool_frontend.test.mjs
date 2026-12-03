import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TOOL_HTML_PATH = path.resolve(__dirname, '../app/src/main/assets/tool.html');

function createElementStub(tagName = 'div', id = '') {
    const classSet = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const el = {
        tagName: String(tagName).toUpperCase(),
        id,
        dataset: {},
        style: {},
        value: '',
        checked: false,
        disabled: false,
        innerHTML: '',
        textContent: '',
        innerText: '',
        src: '',
        srcdoc: '',
        download: '',
        href: '',
        children,
        get firstElementChild() { return children[0] || null; },
        get childElementCount() { return children.length; },
        remove: () => {
            if (el.parentNode) el.parentNode.removeChild(el);
        },
        classList: {
            add: (...c) => c.forEach(x => classSet.add(x)),
            remove: (...c) => c.forEach(x => classSet.delete(x)),
            contains: (c) => classSet.has(c),
            toggle: (c, force) => {
                const on = force !== undefined ? !!force : !classSet.has(c);
                if (on) classSet.add(c); else classSet.delete(c);
                return on;
            },
        },
        setAttribute: (k, v) => { attrs.set(String(k), String(v)); },
        getAttribute: (k) => attrs.get(String(k)) ?? null,
        appendChild: (c) => { children.push(c); c.parentNode = el; return c; },
        removeChild: (c) => {
            const idx = children.indexOf(c);
            if (idx >= 0) children.splice(idx, 1);
            c.parentNode = null;
            return c;
        },
        addEventListener: (type, fn) => {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        removeEventListener: () => {},
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
        focus: () => {},
        select: () => {},
        click: () => {},
        getContext: () => ({
            createLinearGradient: () => ({ addColorStop: () => {} }),
            fillRect: () => {},
            strokeRect: () => {},
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => {},
            roundRect: () => {},
            fill: () => {},
            stroke: () => {},
            fillText: () => {},
            measureText: () => ({ width: 50 }),
        }),
        toDataURL: () => 'data:image/png;base64,AA==',
        toBlob: (cb) => cb(new Blob([])),
    };
    return el;
}

function loadToolHtmlContext(initialStorage = {}, bridgeOverrides = {}) {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.equal(scriptMatches.length, 1, 'Expected exactly 1 <script> block in tool.html');
    const scriptCode = scriptMatches[0][1];

    const storageMap = new Map(Object.entries(initialStorage));
    const elementsById = new Map();
    const bridgeCalls = [];
    const intervalCallbacks = [];
    const timeoutCallbacks = [];

    const getOrCreateEl = (id) => {
        if (!elementsById.has(id)) {
            elementsById.set(id, createElementStub('div', id));
        }
        return elementsById.get(id);
    };

    // Pre-populate essential DOM nodes touched during startup & UI updates
    [
        'schedReportCard', 'dash-ping-val', 'dash-clock-sync-val', 'dash-conn-badge',
        'dash-server-mode-tag', 'sched-status', 'schedBtn', 'countdown', 'toastContainer',
        'cardsList', 'cardsEmpty', 'registeredAccountsList', 'registeredAccountsEmpty',
        'logConsole', 'logArea', 'logHistoryList', 'resvStatusBox', 'resvAccountChips',
        'targetTime', 'customSchedTargetWrap', 'schedTargetAuto', 'schedTargetCustom',
        'schedRetryGroup', 'multiAgentLiveCard', 'multiAgentLiveGrid', 'agentSwarmSummary',
        'agentSwarmPhaseBadge', 'btnStopSwarm', 'reportModal', 'smartBookingModal', 'fileImportInput'
    ].forEach(getOrCreateEl);

    const mockBridge = {
        getServerEndpointsNative: () => JSON.stringify({
            baseUrl: 'https://dbgta.or.kr',
            saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
            scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
            autoDetect: true
        }),
        getSchedulerStatusNative: () => JSON.stringify({
            isScheduled: false,
            bgEnabled: false,
            targetTimestamp: 0,
            tasksJson: '[]',
            retryCount: 3,
            lastReportJson: '',
            lastExecutionTime: ''
        }),
        migrateLegacyCredentialsNative: (rawJson) => {
            bridgeCalls.push(['migrateLegacyCredentialsNative', rawJson]);
            const arr = JSON.parse(rawJson || '[]');
            return JSON.stringify(arr.map(item => {
                const copy = { ...item };
                const hasPw = !!copy.userPw || !!copy.hasPassword;
                const hasSess = !!copy.phpsessid || !!copy.hasSession;
                delete copy.userPw;
                delete copy.phpsessid;
                delete copy.uniqid;
                delete copy.uniq_id;
                copy.hasPassword = hasPw;
                copy.hasSession = hasSess;
                return copy;
            }));
        },
        saveAccountCredentialsNative: (...args) => {
            bridgeCalls.push(['saveAccountCredentialsNative', ...args]);
            return true;
        },
        deleteAccountCredentialsNative: (id) => {
            bridgeCalls.push(['deleteAccountCredentialsNative', id]);
            return true;
        },
        clearLastExecutionResultNative: () => {
            bridgeCalls.push(['clearLastExecutionResultNative']);
        },
        saveFileNative: (fileName, content, mimeType) => {
            bridgeCalls.push(['saveFileNative', fileName, content, mimeType]);
            return true;
        },
        sendReservationNative: (...args) => {
            bridgeCalls.push(['sendReservationNative', ...args]);
        },
        fetchReservationsNative: (...args) => {
            bridgeCalls.push(['fetchReservationsNative', ...args]);
        },
        cancelReservationNative: (...args) => {
            bridgeCalls.push(['cancelReservationNative', ...args]);
        },
        loginNative: (...args) => {
            bridgeCalls.push(['loginNative', ...args]);
        },
        startBackgroundService: () => {
            bridgeCalls.push(['startBackgroundService']);
        },
        detectServerEndpointsNative: (baseUrl) => {
            bridgeCalls.push(['detectServerEndpointsNative', baseUrl]);
            return JSON.stringify({
                success: true,
                baseUrl: baseUrl || 'https://dbgta.or.kr',
                saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
                latencyMs: 25,
                responseCode: 200,
                detectedAt: '2026-11-27 21:55:00',
                message: 'OK'
            });
        },
        setServerEndpointsNative: (...args) => {
            bridgeCalls.push(['setServerEndpointsNative', ...args]);
            return true;
        },
        setClockSyncEnabledNative: (enabled) => {
            bridgeCalls.push(['setClockSyncEnabledNative', enabled]);
            return true;
        },
        pingServerNative: (baseUrl) => {
            bridgeCalls.push(['pingServerNative', baseUrl]);
        },
        preWarmSessionsAndNetworkNative: (tasksJson) => {
            bridgeCalls.push(['preWarmSessionsAndNetworkNative', tasksJson]);
        },
        scheduleReservationNative: (...args) => {
            bridgeCalls.push(['scheduleReservationNative', ...args]);
            return true;
        },
        cancelScheduledReservationNative: () => {
            bridgeCalls.push(['cancelScheduledReservationNative']);
            return true;
        },
        claimScheduledExecutionNative: (ts) => {
            bridgeCalls.push(['claimScheduledExecutionNative', ts]);
            return true;
        },
        showSystemNotification: (...args) => {
            bridgeCalls.push(['showSystemNotification', ...args]);
        },
        vibrate: () => {},
        ...bridgeOverrides,
    };

    class MockDOMParser {
        parseFromString(str) {
            // Minimal table & text parser for parseReservationsFromHtml
            const textOnly = String(str)
                .replace(/<script[\s\S]*?<\/script>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            const tableMatches = [...String(str).matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];
            const tables = tableMatches.map(tm => {
                const trMatches = [...tm[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
                const rows = trMatches.map(tr => {
                    const cellMatches = [...tr[1].matchAll(/<(t[dh])\b[^>]*>([\s\S]*?)<\/\1>/gi)];
                    const cells = cellMatches.map(cm => {
                        const cellHtml = cm[2];
                        const cellText = cellHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                        const aMatches = [...cellHtml.matchAll(/<a\b[^>]+href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/gi)];
                        const links = aMatches.map(am => {
                            const href = am[1];
                            const fullTag = am[0];
                            const onclickMatch = fullTag.match(/onclick=['"]([^'"]+)['"]/i);
                            return {
                                href,
                                innerText: am[2].replace(/<[^>]+>/g, ' ').trim(),
                                getAttribute: (k) => k === 'href' ? href : (k === 'onclick' && onclickMatch ? onclickMatch[1] : null),
                            };
                        });
                        const inputMatches = [...cellHtml.matchAll(/<(?:input|button)[^>]*>/gi)];
                        const btnEls = inputMatches.map(m => {
                            const oc = m[0].match(/onclick=['"]([^'"]+)['"]/i);
                            const dv = m[0].match(/value=['"]([^'"]+)['"]/i);
                            return {
                                innerText: dv ? dv[1] : '',
                                getAttribute: (k) => k === 'onclick' && oc ? oc[1] : (k === 'value' && dv ? dv[1] : null),
                            };
                        });
                        return {
                            innerText: cellText,
                            textContent: cellText,
                            innerHTML: cellHtml,
                            querySelector: (sel) => {
                                if (sel === 'a') return links[0] || null;
                                return null;
                            },
                            querySelectorAll: (sel) => {
                                if (sel === 'a') return links;
                                if (sel.includes('onclick')) return [...links, ...btnEls].filter(x => x.getAttribute('onclick'));
                                return [];
                            },
                        };
                    });
                    return {
                        cells,
                        querySelectorAll: (sel) => sel === 'td, th' ? cells : [],
                    };
                });
                return {
                    innerText: tm[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
                    rows,
                    querySelectorAll: (sel) => sel === 'tr' ? rows : [],
                };
            });
            return {
                body: { innerText: textOnly },
                querySelectorAll: (sel) => sel === 'table' ? tables : [],
            };
        }
    }

    const sandbox = {
        console,
        Math,
        Date,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        RegExp,
        Error,
        Map,
        Set,
        Promise,
        Int32Array,
        Uint8Array,
        DataView,
        TextEncoder,
        TextDecoder,
        parseInt,
        parseFloat,
        isNaN,
        encodeURIComponent,
        decodeURIComponent,
        btoa: (s) => Buffer.from(String(s), 'binary').toString('base64'),
        atob: (b) => Buffer.from(String(b), 'base64').toString('binary'),
        setTimeout: (fn, delay = 0, ...args) => {
            timeoutCallbacks.push({ fn, delay });
            const handle = setTimeout(fn, delay, ...args);
            if (handle && typeof handle.unref === 'function') handle.unref();
            return handle;
        },
        clearTimeout: (handle) => clearTimeout(handle),
        setInterval: (fn) => { intervalCallbacks.push(fn); return intervalCallbacks.length; },
        clearInterval: () => {},
        confirm: () => true,
        alert: () => {},
        navigator: { clipboard: { writeText: async () => {} } },
        localStorage: {
            getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
            setItem: (k, v) => { storageMap.set(k, String(v)); },
            removeItem: (k) => { storageMap.delete(k); },
        },
        DOMParser: MockDOMParser,
        MutationObserver: class { observe() {} disconnect() {} },
        Blob: class { constructor(parts) { this.parts = parts; } },
        URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
        location: { href: 'https://appassets.androidplatform.net/assets/tool.html', reload: () => {} },
        history: { pushState: () => {} },
        AndroidBridge: mockBridge,
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    sandbox.document = {
        body: getOrCreateEl('__body__'),
        fonts: { check: () => true },
        getElementById: (id) => getOrCreateEl(id),
        querySelector: (sel) => {
            if (sel && sel.startsWith('#')) return getOrCreateEl(sel.slice(1));
            return null;
        },
        querySelectorAll: () => [],
        createElement: (tag) => createElementStub(tag),
        visibilityState: 'visible',
        addEventListener: () => {},
    };

    vm.createContext(sandbox);
    vm.runInContext(scriptCode, sandbox, { filename: 'tool.html' });

    return {
        html,
        ctx: sandbox,
        storageMap,
        elementsById,
        bridgeCalls,
        intervalCallbacks,
        timeoutCallbacks,
    };
}

test('HTML/security hygiene checks hold on generated tool.html', () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    assert.equal(html.includes('new Function('), false, 'Unsafe new Function must be removed');
    assert.equal(html.includes('dbgta.co.kr'), false, 'Typo domain dbgta.co.kr must be absent');
    assert.equal(html.includes('원자시계'), false, 'Fake atomic clock string must be removed');
    assert.equal(html.includes('OkHttp'), false, 'Fake OkHttp label must be removed');
    assert.equal(html.includes('Playwright'), false, 'Fake Playwright label must be removed');
    assert.equal((html.match(/function\s+exportTasks\s*\(/g) || []).length, 1);
    assert.equal((html.match(/function\s+triggerImport\s*\(/g) || []).length, 1);
    assert.equal((html.match(/function\s+setSchedTarget\s*\(/g) || []).length, 1);
    assert.equal((html.match(/function\s+setRetryCount\s*\(/g) || []).length, 1);
    assert.ok(html.includes('sandbox'));
    assert.ok(html.includes('Content-Security-Policy'));
});

test('escapeHtml, escapeAttr, sanitizeUrlPath block XSS and dangerous URI schemes', () => {
    const { ctx } = loadToolHtmlContext();
    const xss = `<img src=x onerror="alert('xss')">&'test'`;
    const escaped = ctx.escapeHtml(xss);
    assert.equal(escaped.includes('<'), false);
    assert.equal(escaped.includes('>'), false);
    assert.equal(escaped.includes('"'), false);
    assert.equal(escaped.includes("'"), false);
    assert.ok(escaped.includes('&lt;img'));
    assert.ok(escaped.includes('&#039;'));

    assert.equal(ctx.sanitizeUrlPath('javascript:alert(1)'), '');
    assert.equal(ctx.sanitizeUrlPath('DATA:text/html,<script>'), '');
    assert.equal(ctx.sanitizeUrlPath('file:///etc/passwd'), '');
    assert.equal(ctx.sanitizeUrlPath("ok\nline"), '');
    assert.equal(ctx.sanitizeUrlPath('/m/sub01_07_02.html?id=1'), '/m/sub01_07_02.html?id=1');
});

test('parseLocalYmd parses local dates consistently without UTC off-by-one drift', () => {
    const { ctx } = loadToolHtmlContext();
    const dt1 = ctx.parseLocalYmd('2026-11-27');
    const dt2 = ctx.parseLocalYmd('2026.03.05');
    assert.ok(dt1);
    assert.equal(dt1.getFullYear(), 2026);
    assert.equal(dt1.getMonth(), 10);
    assert.equal(dt1.getDate(), 27);
    assert.equal(dt1.getHours(), 0);
    assert.equal(dt2.getFullYear(), 2026);
    assert.equal(dt2.getMonth(), 2);
    assert.equal(dt2.getDate(), 5);
    assert.equal(ctx.parseLocalYmd('invalid'), null);
});

test('sha256HexSync matches standard NIST / Node SHA-256 digests', () => {
    const { ctx } = loadToolHtmlContext();
    for (const input of ['', 'abc', '테코 dbgta password!@#']) {
        const expected = crypto.createHash('sha256').update(input, 'utf8').digest('hex');
        assert.equal(ctx.sha256HexSync(input), expected);
    }
});

test('startup migrates legacy plaintext secrets to native vault and scrubs exports', () => {
    const legacyAccounts = [
        { id: 'acc_1', name: '테코계정', userId: 'kim', userPw: 'secretPw!', phpsessid: 'sess123', uniqid: 'uniq456' }
    ];
    const legacyTasks = [
        { accountId: 'acc_1', name: '테코계정', userId: 'kim', userPw: 'secretPw!', phpsessid: 'sess123', uniqid: 'uniq456', court: '2코트', date: '2026-12-01' }
    ];
    const { ctx, storageMap, bridgeCalls } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(legacyAccounts),
        aurora_accounts: JSON.stringify(legacyTasks),
    });

    const storedAccs = JSON.parse(storageMap.get('aurora_registered_accounts'));
    const storedTasks = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(storedAccs[0].userPw, undefined);
    assert.equal(storedAccs[0].phpsessid, undefined);
    assert.equal(storedAccs[0].uniqid, undefined);
    assert.equal(storedAccs[0].hasPassword, true);
    assert.equal(storedAccs[0].hasSession, true);

    assert.equal(storedTasks[0].userPw, undefined);
    assert.equal(storedTasks[0].phpsessid, undefined);
    assert.equal(storedTasks[0].uniqid, undefined);

    ctx.exportAccounts();
    ctx.exportTasks();
    const accExportCall = bridgeCalls.find(c => c[0] === 'saveFileNative' && c[1].startsWith('stella_accounts'));
    const taskExportCall = bridgeCalls.find(c => c[0] === 'saveFileNative' && c[1].startsWith('stella_tasks'));
    assert.ok(accExportCall, 'Expected saveFileNative for exportAccounts');
    assert.ok(taskExportCall, 'Expected saveFileNative for exportTasks');
    assert.equal(accExportCall[2].includes('secretPw!'), false);
    assert.equal(accExportCall[2].includes('sess123'), false);
    assert.equal(taskExportCall[2].includes('secretPw!'), false);
    assert.equal(taskExportCall[2].includes('sess123'), false);
});

test('parseReservationsFromHtml handles active reservations containing "등록된 예약" heading without false empty', () => {
    const { ctx } = loadToolHtmlContext();
    const htmlWithTable = `
      <html><body>
        <h3>등록된 예약 내역</h3>
        <table>
          <tr><th>예약일</th><th>코트</th><th>상태</th><th>관리</th></tr>
          <tr>
            <td>2099-12-15</td>
            <td>창골 2코트 08:00~10:00</td>
            <td>예약완료</td>
            <td><a href="/m/sub01_07_02_del.php?idx=77">취소</a></td>
          </tr>
        </table>
      </body></html>`;
    const list = ctx.parseReservationsFromHtml(htmlWithTable, { userId: 'kim', name: '테코' });
    assert.equal(list.length, 1);
    assert.equal(list[0].date, '2099-12-15');
    assert.equal(list[0].status, '예약중');
    assert.equal(list[0].deleteUrl, '/m/sub01_07_02_del.php?idx=77');

    const calendarHtml = `
      <span class="schedule_year">2099</span><span class="schedule_month">.12</span>
      <table class="schedule_body">
        <tr><td class="date_num">15</td></tr>
        <tr><td><a href="sub01_07_01_view.html?idx=9">kim님 예약</a></td></tr>
      </table>`;
    const calList = ctx.parseReservationsFromHtml(calendarHtml, { userId: 'kim', name: '테코' });
    assert.equal(calList.length, 1);
    assert.equal(calList[0].date, '2099-12-15');

    const emptyHtml = `<html><body><p>등록된 예약이 없습니다.</p><table><tr><td>없음</td></tr></table></body></html>`;
    assert.deepEqual([...ctx.parseReservationsFromHtml(emptyHtml, { userId: 'kim' })], []);
});

test('onAutoLoginResult, onReservationFetchResult, and onCancelResult resolve by stable account key and render XSS-safe HTML', () => {
    const evilName = `<img src=x onerror="alert(1)">`;
    const initialAccounts = [
        { id: 'acc_xss', name: evilName, userId: 'kim', hasPassword: true, hasSession: false }
    ];
    const { ctx, elementsById, storageMap, bridgeCalls } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(initialAccounts)
    });

    ctx.onAutoLoginResult('acc_xss', true, 'sess****12', 'uniq****34', '로그인 성공');
    const updatedAccs = JSON.parse(storageMap.get('aurora_registered_accounts'));
    assert.equal(updatedAccs[0].hasSession, true);
    assert.equal(updatedAccs[0].sessionStatus, 'VALID');
    assert.equal(updatedAccs[0].phpsessid, undefined);
    const regHtml = elementsById.get('registeredAccountsList').innerHTML;
    assert.equal(regHtml.includes('<img'), false, 'Account name must be HTML-escaped');
    assert.ok(regHtml.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'));

    const resvHtml = `
      <html><body>
        <table>
          <tr><th>예약일</th><th>코트</th><th>상태</th></tr>
          <tr><td>2099-12-20</td><td>2코트</td><td><a href="/m/sub01_07_02_del.php?idx=88">취소</a></td></tr>
        </table>
      </body></html>`;
    const b64 = Buffer.from(resvHtml, 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_xss', true, b64);
    assert.equal(elementsById.get('resvStatusBox').innerHTML.includes('<img'), false);
    assert.ok(elementsById.get('resvStatusBox').innerHTML.includes('&lt;img'));

    const fetchCallsBeforeCancel = bridgeCalls.filter(c => c[0] === 'fetchReservationsNative').length;
    ctx.onCancelResult('acc_xss', false, '취소 권한 없음');
    assert.equal(bridgeCalls.filter(c => c[0] === 'fetchReservationsNative').length, fetchCallsBeforeCancel);
    ctx.onCancelResult('acc_xss', true, '완료');
    assert.equal(bridgeCalls.filter(c => c[0] === 'fetchReservationsNative').length, fetchCallsBeforeCancel + 1);
    assert.equal(bridgeCalls.filter(c => c[0] === 'fetchReservationsNative').at(-1)[1], 'acc_xss');
});

test('onServerPingResult renders real HTTP status and clock skew without HTML injection', () => {
    const { ctx, elementsById } = loadToolHtmlContext();
    ctx.onServerPingResult(JSON.stringify({
        success: true,
        statusCode: 200,
        latencyMs: 47,
        baseUrl: 'https://dbgta.or.kr',
        serverDateEpochMs: 1764200000000,
        clockSkewMs: -125,
        clockUncertaintyMs: 42
    }));
    const pingEl = elementsById.get('dash-ping-val');
    assert.equal(pingEl.children.length, 1);
    assert.equal(pingEl.children[0].textContent, '47ms (HTTP 200)');
    assert.equal(elementsById.get('dash-clock-sync-val').textContent, '서버 Date 경계 기준 -125ms (±42ms)');
    assert.equal(elementsById.get('dash-conn-badge').textContent, '● HTTP 200 실측 완료');
});

test('executeBatch tracks real async onSendReservationResult failure vs success and syncs clearLastExecutionResultNative', async () => {
    const scheduledTasks = [
        { accountId: 'acc_ok', name: '성공계정', userId: 'u1', court: '2코트', date: '2026-12-10', time1: '06:00' },
        { accountId: 'acc_fail', name: '실패계정', userId: 'u2', court: '3코트', date: '2026-12-10', time1: '07:00' }
    ];
    let ctxRef;
    const { ctx, storageMap, bridgeCalls } = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify(scheduledTasks), aurora_retry_count: '1' },
        {
            sendReservationNative: (reqId, accountKey) => {
                setImmediate(() => {
                    if (accountKey === 'acc_ok') {
                        ctxRef.onSendReservationResult(reqId, true, 200, '예약 신청 완료');
                    } else {
                        ctxRef.onSendReservationResult(reqId, false, 409, '이미 마감된 시간입니다');
                    }
                });
            }
        }
    );
    ctxRef = ctx;

    await ctx.executeBatch(scheduledTasks);
    const savedReport = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(savedReport.successCount, 1);
    assert.equal(savedReport.failCount, 1);
    assert.equal(savedReport.items[0].status, 'COMPLETED');
    assert.equal(savedReport.items[1].status, 'FAILED');
    assert.equal(savedReport.items[1].responseMsg, '이미 마감된 시간입니다');
    assert.ok(bridgeCalls.some(c => c[0] === 'clearLastExecutionResultNative'));
});

test('calculateSmartAllocation pairs times per court independently without cross-court blending', () => {
    const reg = [
        { id: 'r1', name: 'A', userId: 'u1', hasSession: true },
        { id: 'r2', name: 'B', userId: 'u2', hasSession: true },
        { id: 'r3', name: 'C', userId: 'u3', hasSession: true },
        { id: 'r4', name: 'D', userId: 'u4', hasSession: true }
    ];
    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(reg)
    });
    ctx.toggleSmartCourt('1코트'); // smartCourts becomes ['2코트', '1코트']
    ctx.toggleSmartTime('10 ~ 11'); // odd count: ['07 ~ 08', '08 ~ 09', '09 ~ 10'] (3 slots)
    const alloc = ctx.calculateSmartAllocation();
    assert.equal(alloc.assignments.length, 4);
    assert.equal(alloc.assignments[0].court, '2코트');
    assert.equal(alloc.assignments[0].time1, '07 ~ 08');
    assert.equal(alloc.assignments[0].time2, '08 ~ 09');
    assert.equal(alloc.assignments[1].court, '2코트');
    assert.equal(alloc.assignments[1].time1, '09 ~ 10');
    assert.equal(alloc.assignments[1].time2, '선택안함');
    assert.equal(alloc.assignments[2].court, '1코트');
    assert.equal(alloc.assignments[2].time1, '07 ~ 08');
    assert.equal(alloc.assignments[2].time2, '08 ~ 09');
    assert.equal(alloc.assignments[3].court, '1코트');
    assert.equal(alloc.assignments[3].time1, '09 ~ 10');
    assert.equal(alloc.assignments[3].time2, '선택안함');
});

test('executeBatch normalizes matched accountId, passes separate court/displayName, skips fresh detect, and runs concurrently', async () => {
    const reg = [
        { id: 'vault_id_1', name: '홍길동1팀', userId: 'hong1', hasSession: true },
        { id: 'vault_id_2', name: '김철수2팀', userId: 'kim2', hasSession: true }
    ];
    // Stale tasks lack accountId (legacy format)
    const staleTasks = [
        { name: '홍길동1팀', userId: 'hong1', court: '3코트', date: '2026-12-10', time1: '17 ~ 18', time2: '선택안함' },
        { name: '김철수2팀', userId: 'kim2', court: '4코트', date: '2026-12-10', time1: '18 ~ 19', time2: '19 ~ 20' }
    ];
    let ctxRef;
    let inFlight = 0;
    let maxInFlight = 0;
    const sentArgs = [];

    const { ctx, bridgeCalls } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(reg),
            aurora_accounts: JSON.stringify(staleTasks),
            aurora_retry_count: '1'
        },
        {
            getServerEndpointsNative: () => JSON.stringify({
                baseUrl: 'https://dbgta.or.kr',
                saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
                autoDetect: true,
                lastDetectedEpochMs: Date.now(),
                clockSkewMs: 0,
                clockSyncEnabled: true
            }),
            sendReservationNative: (...args) => {
                sentArgs.push(args);
                inFlight += 1;
                if (inFlight > maxInFlight) maxInFlight = inFlight;
                setTimeout(() => {
                    inFlight -= 1;
                    ctxRef.onSendReservationResult(args[0], true, 200, '예약 완료');
                }, 25);
            }
        }
    );
    ctxRef = ctx;

    await ctx.executeBatch(staleTasks);
    assert.equal(bridgeCalls.filter(c => c[0] === 'detectServerEndpointsNative').length, 0);
    assert.equal(sentArgs.length, 2);
    assert.equal(sentArgs[0][1], 'vault_id_1');
    assert.equal(sentArgs[0][3], '3코트');
    assert.equal(sentArgs[0][4], '홍길동1팀');
    assert.equal(sentArgs[1][1], 'vault_id_2');
    assert.equal(sentArgs[1][3], '4코트');
    assert.equal(sentArgs[1][4], '김철수2팀');
    assert.ok(maxInFlight >= 2, `Expected concurrent dispatch inside round, saw maxInFlight=${maxInFlight}`);
});

test('scheduler applies server clock skew, pre-warms at T-35s, and aborts foreground fire when claimScheduledExecutionNative returns false', () => {
    const reg = [{ id: 'acc_1', name: '테코', userId: 'u1', hasSession: true }];
    const tasks = [{ accountId: 'acc_1', name: '테코', userId: 'u1', court: '2코트', date: '2026-12-04', time1: '07 ~ 08' }];
    const scheduledPayloads = [];
    const sendCalls = [];

    const { ctx, elementsById, bridgeCalls, timeoutCallbacks } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(reg),
            aurora_accounts: JSON.stringify(tasks),
            aurora_bg_enabled: 'true'
        },
        {
            getServerEndpointsNative: () => JSON.stringify({
                baseUrl: 'https://dbgta.or.kr',
                saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
                autoDetect: true,
                lastDetectedEpochMs: Date.now(),
                clockSkewMs: 2500,
                clockSyncEnabled: true
            }),
            scheduleReservationNative: (...args) => { scheduledPayloads.push(args); return true; },
            claimScheduledExecutionNative: () => false,
            sendReservationNative: (...args) => { sendCalls.push(args); }
        }
    );

    const futurePlus30s = new Date(Date.now() + 30000);
    const hh = String(futurePlus30s.getHours()).padStart(2, '0');
    const mm = String(futurePlus30s.getMinutes()).padStart(2, '0');
    const ss = String(futurePlus30s.getSeconds()).padStart(2, '0');
    elementsById.get('targetTime').value = `${hh}:${mm}:${ss}`;

    const rawExpected = new Date();
    rawExpected.setHours(Number(hh), Number(mm), Number(ss), 0);
    if (rawExpected.getTime() <= Date.now()) rawExpected.setDate(rawExpected.getDate() + 1);

    ctx.toggleTimerReservation();
    assert.equal(scheduledPayloads.length, 1);
    const scheduledTs = scheduledPayloads[0][0];
    assert.ok(Math.abs((rawExpected.getTime() - 2500) - scheduledTs) <= 1000);
    assert.equal(bridgeCalls.filter(c => c[0] === 'preWarmSessionsAndNetworkNative').length, 1);
    assert.equal(timeoutCallbacks.at(-1).delay, 100);

    // Simulate countdown reaching diff <= 0 when background engine already claimed the slot
    ctx.setClockSyncMode(true);
    vm.runInContext('scheduledTargetTime = Date.now() - 10;', ctx);
    timeoutCallbacks.at(-1).fn();
    assert.equal(sendCalls.length, 0, 'Foreground must not double-fire when native claim returns false');
});

test('renderModalTimeChips exposes live dbgta operating hours 07~18 and excludes non-operating 18~22 slots', () => {
    const { ctx, elementsById } = loadToolHtmlContext();
    ctx.renderModalTimeChips();
    const html1 = elementsById.get('m_time1_chips').innerHTML;
    const html2 = elementsById.get('m_time2_chips').innerHTML;
    assert.ok(html1.includes('07 ~ 08'));
    assert.ok(html1.includes('17 ~ 18'));
    assert.equal(html1.includes('18 ~ 19'), false);
    assert.equal(html1.includes('21 ~ 22'), false);
    assert.ok(html2.includes('선택안함'));
    assert.ok(html2.includes('17 ~ 18'));
    assert.equal(html2.includes('20 ~ 21'), false);
});

test('getTaskValidationWarnings and Smart Allocation enforce live dbgta court/time/date guardrails', () => {
    const reg = [
        { id: 'r1', name: 'A', userId: 'u1', hasSession: true },
        { id: 'r2', name: 'B', userId: 'u2', hasSession: true }
    ];
    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(reg)
    });

    const refToday = new Date(2026, 10, 27); // 2026-11-27
    const okWarns = ctx.getTaskValidationWarnings({
        court: '2코트', date: '2026-12-04', time1: '09 ~ 10', time2: '10 ~ 11', hasSession: true
    }, refToday);
    assert.equal(okWarns.length, 0);

    const badWarns = ctx.getTaskValidationWarnings({
        court: '4코트', date: '2026-12-06', time1: '07 ~ 08', time2: '18 ~ 19', hasSession: false
    }, refToday);
    const msgs = badWarns.map(w => w.text);
    assert.ok(msgs.some(m => m.includes('세션(PHPSESSID)')));
    assert.ok(msgs.some(m => m.includes('18~22시')));
    assert.ok(msgs.some(m => m.includes('4코트 07~09시')));
    assert.ok(msgs.some(m => m.includes('D+9 준비중')));

    vm.runInContext("smartCourts = ['4코트']; smartTimes = ['07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11'];", ctx);
    const alloc = ctx.calculateSmartAllocation();
    assert.equal(alloc.skippedCourt4Disabled, 2);
    assert.equal(alloc.assignments.length, 1);
    assert.equal(alloc.assignments[0].court, '4코트');
    assert.equal(alloc.assignments[0].time1, '09 ~ 10');
    assert.equal(alloc.assignments[0].time2, '10 ~ 11');
});

test('appendLog appends O(1) child rows and caps retained entries per session', () => {
    const { ctx } = loadToolHtmlContext();
    const la = ctx.document.getElementById('logArea');
    for (let i = 0; i < 270; i++) {
        ctx.appendLog(`로그 항목 #${i}`, 'system');
    }
    assert.equal(la.childElementCount, 250, `Expected 250 capped log nodes, got ${la.childElementCount}`);
});

test('executeBatch performs live court failover and enforces ground-truth verifyBookingOnServerNative', async () => {
    const tasks = [
        {
            accountId: 'acc_fb',
            name: '폴백성공',
            userId: 'u1',
            court: '2코트',
            date: '2026-12-04',
            time1: '09 ~ 10',
            time2: '10 ~ 11',
            fallbackPolicy: 'SAME_TIME_OTHER_COURT'
        },
        {
            accountId: 'acc_unconf',
            name: '미등재감지',
            userId: 'u2',
            court: '1코트',
            date: '2026-12-04',
            time1: '13 ~ 14',
            time2: '선택안함',
            fallbackPolicy: 'NONE'
        }
    ];
    let ctxRef;
    const { ctx, storageMap } = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify(tasks), aurora_retry_count: '1' },
        {
            sendReservationNative: (reqId, accKey, _url, court) => {
                setImmediate(() => {
                    if (accKey === 'acc_fb' && court === '2코트') {
                        ctxRef.onSendReservationResult(reqId, false, 200, '이미 예약된 시간입니다.', 1, 1, 45, true, false, false, false);
                    } else if (accKey === 'acc_fb' && court === '3코트') {
                        ctxRef.onSendReservationResult(reqId, true, 200, '예약 신청 완료', 1, 1, 52, false, false, false, false);
                    } else {
                        ctxRef.onSendReservationResult(reqId, true, 200, '서버 200 응답', 1, 1, 40, false, false, false, false);
                    }
                });
            },
            fetchDateSlotAvailabilityNative: (reqId, dateStr) => {
                setImmediate(() => {
                    ctxRef.onDateAvailabilityResult(reqId, JSON.stringify({
                        success: true,
                        dateStr,
                        dateStatus: 'OPEN',
                        courts: { '1코트': [], '2코트': [], '3코트': ['09 ~ 10', '10 ~ 11'], '4코트': [] }
                    }));
                });
            },
            verifyBookingOnServerNative: (reqId, accKey) => {
                setImmediate(() => {
                    if (accKey === 'acc_fb') {
                        ctxRef.onBookingVerifyResult(reqId, JSON.stringify({
                            status: 'CONFIRMED',
                            confirmedOnServer: true,
                            fetchLatencyMs: 68,
                            matchedSummary: '2026-12-04 · 3코트 09~11',
                            message: '실서버 확정'
                        }));
                    } else {
                        ctxRef.onBookingVerifyResult(reqId, JSON.stringify({
                            status: 'UNCONFIRMED',
                            confirmedOnServer: false,
                            fetchLatencyMs: 65,
                            matchedSummary: '',
                            message: '예약확인 목록에서 미확인'
                        }));
                    }
                });
            }
        }
    );
    ctxRef = ctx;

    await ctx.executeBatch(tasks);
    const report = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(report.confirmedCount, 1);
    assert.equal(report.unconfirmedCount, 1);
    assert.equal(report.successCount, 1);
    assert.equal(report.failCount, 1);
    assert.equal(report.items[0].status, 'COMPLETED');
    assert.equal(report.items[0].court, '3코트');
    assert.equal(report.items[0].fallbackUsed, true);
    assert.equal(report.items[0].serverVerified, 'CONFIRMED');
    assert.equal(report.items[1].status, 'FAILED');
    assert.equal(report.items[1].serverVerified, 'UNCONFIRMED');
});

test('onBackgroundExecutionCompleted reflects actual failure counts honestly instead of hardcoded success', () => {
    const { ctx, elementsById } = loadToolHtmlContext();
    const failReport = {
        totalTargets: 2,
        successCount: 0,
        failCount: 2,
        confirmedCount: 0,
        recoveredCount: 0,
        unconfirmedCount: 1,
        items: [
            { name: '테코1', court: '2코트', date: '2026-12-04', time1: '09 ~ 10', status: 'FAILED', responseMsg: '이미 마감됨' },
            { name: '테코2', court: '1코트', date: '2026-12-04', time1: '10 ~ 11', status: 'FAILED', responseMsg: '목록 미등재' }
        ]
    };
    const b64 = Buffer.from(JSON.stringify(failReport), 'utf8').toString('base64');
    ctx.onBackgroundExecutionCompleted(b64);

    assert.equal(elementsById.get('sched-status').textContent, '실패 (0/2)');
    assert.equal(elementsById.get('sched-status').style.color, '#ef4444');
});

test('multi-agent swarm UI dispatches runMultiAgentBatchNative, renders XSS-safe live worker snapshots, and forwards config', async () => {
    const tasks = [
        { accountId: 'acc_s1', name: '스웜1', userId: 'u1', court: '2코트', date: '2026-12-04', time1: '09 ~ 10', time2: '선택안함' }
    ];
    let ctxRef;
    const swarmCalls = [];
    const cancelCalls = [];
    const { ctx, elementsById, storageMap, bridgeCalls } = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify(tasks), aurora_retry_count: '2' },
        {
            setAgentSwarmConfigNative: (cfg) => { bridgeCalls.push(['setAgentSwarmConfigNative', cfg]); return true; },
            runMultiAgentBatchNative: (batchId, tasksJson, attempts, cfgJson) => {
                swarmCalls.push({ batchId, tasksJson, attempts, cfgJson: JSON.parse(cfgJson) });
                setImmediate(() => {
                    ctxRef.onAgentSwarmProgress(batchId, JSON.stringify({
                        phase: 'EXECUTING',
                        activeWorkers: 1,
                        completedTasks: 1,
                        totalTasks: 1,
                        agentCount: 3,
                        workers: [
                            { agentId: 'scout_0', role: '정찰 에이전트', accountName: '전체', court: '1~4코트', timeSlot: '07~18', status: 'DONE', message: '오픈 5개 포착', latencyMs: 42 },
                            { agentId: 'striker_t0_w1', role: '돌격 #2', accountName: '<img src=x>', court: '2코트', timeSlot: '09 ~ 10', status: 'WON', message: '예약 신청 완료', latencyMs: 55 }
                        ]
                    }));
                    ctxRef.onMultiAgentBatchCompleted(batchId, JSON.stringify({
                        totalTargets: 1,
                        successCount: 1,
                        failCount: 0,
                        confirmedCount: 1,
                        recoveredCount: 0,
                        unconfirmedCount: 0,
                        retryCount: 2,
                        items: [{
                            name: '스웜1',
                            userId: 'u1',
                            court: '2코트',
                            date: '2026-12-04',
                            time1: '09 ~ 10',
                            time2: '선택안함',
                            status: 'COMPLETED',
                            serverVerified: 'CONFIRMED',
                            winningAgent: '돌격 #2 (+25ms)',
                            latencyMs: 55,
                            attemptsUsed: 2,
                            responseMsg: '✓ 예약 신청 완료 · 실서버 확정'
                        }]
                    }));
                });
            },
            cancelMultiAgentBatchNative: (batchId) => { cancelCalls.push(batchId); return true; }
        }
    );
    ctxRef = ctx;

    ctx.setAgentCount(3);
    ctx.setAgentStaggerMs(25);
    ctx.setAgentScoutEnabled(true);
    await ctx.executeBatch(tasks);

    assert.equal(swarmCalls.length, 1);
    assert.equal(swarmCalls[0].cfgJson.agentCount, 3);
    assert.equal(swarmCalls[0].cfgJson.staggerMs, 25);
    assert.equal(swarmCalls[0].cfgJson.enableScout, true);

    const gridHtml = elementsById.get('multiAgentLiveGrid').innerHTML;
    assert.ok(gridHtml.includes('정찰 에이전트'));
    assert.ok(gridHtml.includes('돌격 #2'));
    assert.equal(gridHtml.includes('<img src=x>'), false, 'Worker snapshot must escape accountName against XSS');
    assert.ok(gridHtml.includes('&lt;img src=x&gt;'));

    const savedReport = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(savedReport.confirmedCount, 1);
    assert.equal(savedReport.items[0].winningAgent, '돌격 #2 (+25ms)');

    ctx.cancelActiveMultiAgentBatch();
    assert.equal(cancelCalls.length, 1);
});

test('toggleTimerReservation forwards multi-agent swarm config to native scheduler', () => {
    const reg = [{ id: 'acc_1', name: '테코', userId: 'u1', hasSession: true }];
    const tasks = [{ accountId: 'acc_1', name: '테코', userId: 'u1', court: '2코트', date: '2026-12-04', time1: '07 ~ 08' }];
    const schedCalls = [];

    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(reg),
            aurora_accounts: JSON.stringify(tasks),
            aurora_bg_enabled: 'true'
        },
        {
            scheduleReservationNative: (...args) => { schedCalls.push(args); return true; },
            claimScheduledExecutionNative: () => false
        }
    );

    ctx.setAgentCount(4);
    ctx.setAgentStaggerMs(60);
    ctx.setAgentScoutEnabled(false);

    const future = new Date(Date.now() + 60000);
    elementsById.get('targetTime').value = [
        String(future.getHours()).padStart(2, '0'),
        String(future.getMinutes()).padStart(2, '0'),
        String(future.getSeconds()).padStart(2, '0')
    ].join(':');

    ctx.toggleTimerReservation();
    assert.equal(schedCalls.length, 1);
    assert.equal(schedCalls[0].length, 5);
    const forwardedCfg = JSON.parse(schedCalls[0][4]);
    assert.equal(forwardedCfg.agentCount, 4);
    assert.equal(forwardedCfg.staggerMs, 60);
    assert.equal(forwardedCfg.enableScout, false);
});

test('minimalist reservation control supports strategy presets, open9 preset, exec mode switch, and 5-tab nav', () => {
    const { html, ctx, elementsById } = loadToolHtmlContext();
    const navMatch = html.match(/<nav class="bnav">([\s\S]*?)<\/nav>/);
    assert.ok(navMatch, 'Bottom navigation must exist');
    const navItems = [...navMatch[1].matchAll(/class="nav-item/g)];
    assert.equal(navItems.length, 5, 'Bottom nav must streamline to 5 minimalist tabs');

    ctx.setSmartPreset('open9');
    assert.equal(elementsById.get('targetTime').value, '09:00:00');
    assert.equal(elementsById.get('preset-open-9').classList.contains('selected'), true);

    ctx.setSchedExecMode('instant');
    assert.equal(elementsById.get('schedModePaneInstant').style.display, 'block');
    assert.equal(elementsById.get('schedModePaneScheduled').style.display, 'none');
    assert.equal(elementsById.get('schedBtnWrap').style.display, 'none');
    assert.equal(elementsById.get('schedInstantActionWrap').style.display, 'grid');
    assert.equal(elementsById.get('schedExecBadge').textContent, '즉시 실행 모드');

    ctx.setSchedExecMode('scheduled');
    assert.equal(elementsById.get('schedModePaneScheduled').style.display, 'block');
    assert.equal(elementsById.get('schedBtnWrap').style.display, 'block');
    assert.equal(elementsById.get('schedInstantActionWrap').style.display, 'none');
    assert.equal(elementsById.get('schedExecBadge').textContent, '타이머 모드');

    // Bottom-up flow invariant: strategy selector precedes both action docks inside tab-sched
    const schedIdxStart = html.indexOf('id="tab-sched"');
    const stratPos = html.indexOf('발사 전략', schedIdxStart);
    const schedDockPos = html.indexOf('id="schedBtnWrap"', schedIdxStart);
    const instDockPos = html.indexOf('id="schedInstantActionWrap"', schedIdxStart);
    assert.ok(stratPos > schedIdxStart && schedDockPos > stratPos && instDockPos > stratPos,
        'Strategy selector must precede bottom action docks in Reservation Control');

    ctx.setSwarmStrategyPreset('max');
    assert.equal(vm.runInContext('retryCount', ctx), 5);
    assert.equal(elementsById.get('rc-5').classList.contains('selected'), true);
    assert.equal(elementsById.get('strat-max').classList.contains('selected'), true);
    assert.ok(elementsById.get('schedStrategySummaryText').textContent.includes('에이전트 4기'));

    ctx.setSwarmStrategyPreset('safe');
    assert.equal(vm.runInContext('retryCount', ctx), 3);
    assert.equal(elementsById.get('rc-3').classList.contains('selected'), true);
    assert.equal(elementsById.get('strat-safe').classList.contains('selected'), true);
    assert.ok(elementsById.get('schedStrategySummaryText').textContent.includes('에이전트 1기'));

    ctx.toggleSchedAdvancedPanel(true);
    assert.equal(elementsById.get('schedAdvancedPanel').style.display, 'block');
    ctx.toggleSchedAdvancedPanel(false);
    assert.equal(elementsById.get('schedAdvancedPanel').style.display, 'none');
});

test('inline reservation target preview escapes XSS and toggleSchedTaskActive filters queued targets', () => {
    const reg = [
        { id: 'acc_a', name: '안전계정', userId: 'u1', hasSession: true },
        { id: 'acc_b', name: 'XSS<img src=x>', userId: 'u2', hasSession: true }
    ];
    const tasks = [
        { accountId: 'acc_a', name: '안전계정', userId: 'u1', court: '2코트', date: '2026-12-04', time1: '07 ~ 08', time2: '선택안함', hasSession: true },
        { accountId: 'acc_b', name: 'XSS<img src=x>', userId: 'u2', court: '4코트', date: '2026-12-04', time1: '07 ~ 08', time2: '선택안함', hasSession: true }
    ];
    const { ctx, elementsById } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(reg),
        aurora_accounts: JSON.stringify(tasks)
    });

    const previewHtml = elementsById.get('schedTargetPreviewList').innerHTML;
    assert.equal(previewHtml.includes('<img src=x>'), false, 'Target preview must HTML-escape task names');
    assert.ok(previewHtml.includes('&lt;img src=x&gt;'));
    assert.ok(previewHtml.includes('4코트 07~09시 고정마감'));

    assert.equal(ctx.resolveSchedulerTargets().length, 2);
    ctx.toggleSchedTaskActive(1);
    const activeTargets = ctx.resolveSchedulerTargets();
    assert.equal(activeTargets.length, 1);
    assert.equal(activeTargets[0].accountId, 'acc_a');
    assert.equal(elementsById.get('sched-tasks').textContent, '1');
});
