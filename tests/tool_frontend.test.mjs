import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const TOOL_HTML_PATH = path.resolve(__dirname, '../app/src/main/assets/tool.html');

function relDate(daysOffset = 5) {
    const kst = new Date(Date.now() + 9 * 3600000 + daysOffset * 86400000);
    return [
        kst.getUTCFullYear(),
        String(kst.getUTCMonth() + 1).padStart(2, '0'),
        String(kst.getUTCDate()).padStart(2, '0')
    ].join('-');
}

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
        hasAttribute: (k) => attrs.has(String(k)),
        removeAttribute: (k) => attrs.delete(String(k)),
        appendChild: (c) => { children.push(c); c.parentNode = el; return c; },
        append: (...nodes) => {
            nodes.forEach(c => {
                if (c && typeof c === 'object') { children.push(c); c.parentNode = el; }
            });
        },
        replaceChildren: (...nodes) => {
            children.forEach(c => { if (c) c.parentNode = null; });
            children.length = 0;
            nodes.forEach(c => {
                if (c && typeof c === 'object') { children.push(c); c.parentNode = el; }
            });
        },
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
            createRadialGradient: () => ({ addColorStop: () => {} }),
            fillRect: () => {},
            strokeRect: () => {},
            beginPath: () => {},
            closePath: () => {},
            moveTo: () => {},
            lineTo: () => {},
            arc: () => {},
            rect: () => {},
            roundRect: () => {},
            drawImage: () => {},
            fill: () => {},
            stroke: () => {},
            save: () => {},
            restore: () => {},
            clip: () => {},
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
        'dash-ping-val', 'dash-clock-sync-val', 'dash-conn-badge',
        'dash-server-mode-tag', 'sched-status', 'schedBtn', 'countdown', 'toastContainer',
        'cardsList', 'cardsEmpty', 'registeredAccountsList', 'registeredAccountsEmpty',
        'logConsole', 'logArea', 'logHistoryList', 'resvStatusBox', 'resvAccountChips',
        'targetTime', 'customSchedTargetWrap', 'schedTargetAuto', 'schedTargetCustom',
        'schedRetryGroup', 'multiAgentLiveCard', 'multiAgentLiveGrid', 'agentSwarmSummary',
        'agentSwarmPhaseBadge', 'btnStopSwarm', 'smartBookingModal', 'fileImportInput',
        'work-list', 'folio-time-text', 'folio-option-summary', 'dash-conn-badge', 'dash-clock-sync-val'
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
        openExternalBrowser: (...args) => { bridgeCalls.push(['openExternalBrowser', ...args]); },
        setSystemThemeNative: (...args) => { bridgeCalls.push(['setSystemThemeNative', ...args]); },
        setBgEnabledNative: (...args) => { bridgeCalls.push(['setBgEnabledNative', ...args]); },
        requestNotificationPermissionNative: () => { bridgeCalls.push(['requestNotificationPermissionNative']); return true; },
        getAgentSwarmConfigNative: () => JSON.stringify({ agentCount: 3, staggerMs: 45, aggressiveRetry: true }),
        cancelAppUpdateDownloadNative: () => { bridgeCalls.push(['cancelAppUpdateDownloadNative']); return true; },
        installPendingUpdateNative: () => { bridgeCalls.push(['installPendingUpdateNative']); return true; },
        shareFileNative: (...args) => { bridgeCalls.push(['shareFileNative', ...args]); },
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
        { accountId: 'acc_1', name: '테코계정', userId: 'kim', userPw: 'secretPw!', phpsessid: 'sess123', uniqid: 'uniq456', court: '2코트', date: relDate(4) }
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
    const dBatch = relDate(5);
    const scheduledTasks = [
        { accountId: 'acc_ok', name: '성공계정', userId: 'u1', court: '2코트', date: dBatch, time1: '09 ~ 10' },
        { accountId: 'acc_fail', name: '실패계정', userId: 'u2', court: '3코트', date: dBatch, time1: '10 ~ 11' }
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
    const dStale = relDate(5);
    const staleTasks = [
        { name: '홍길동1팀', userId: 'hong1', court: '3코트', date: dStale, time1: '17 ~ 18', time2: '선택안함' },
        { name: '김철수2팀', userId: 'kim2', court: '4코트', date: dStale, time1: '15 ~ 16', time2: '16 ~ 17' }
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
    const tasks = [{ accountId: 'acc_1', name: '테코', userId: 'u1', court: '2코트', date: relDate(4), time1: '07 ~ 08' }];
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

    const futurePlus30sKst = new Date(Date.now() + 30000 + 9 * 3600000);
    const hh = String(futurePlus30sKst.getUTCHours()).padStart(2, '0');
    const mm = String(futurePlus30sKst.getUTCMinutes()).padStart(2, '0');
    const ss = String(futurePlus30sKst.getUTCSeconds()).padStart(2, '0');
    elementsById.get('targetTime').value = `${hh}:${mm}:${ss}`;

    const rawExpectedMs = Date.UTC(
        futurePlus30sKst.getUTCFullYear(),
        futurePlus30sKst.getUTCMonth(),
        futurePlus30sKst.getUTCDate(),
        Number(hh),
        Number(mm),
        Number(ss),
        0
    ) - 9 * 3600000;

    ctx.toggleTimerReservation();
    assert.equal(scheduledPayloads.length, 1);
    const scheduledTs = scheduledPayloads[0][0];
    assert.ok(Math.abs((rawExpectedMs - 2500) - scheduledTs) <= 1000);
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
    const dFb = relDate(5);
    const tasks = [
        {
            accountId: 'acc_fb',
            name: '폴백성공',
            userId: 'u1',
            court: '2코트',
            date: dFb,
            time1: '09 ~ 10',
            time2: '10 ~ 11',
            fallbackPolicy: 'SAME_TIME_OTHER_COURT'
        },
        {
            accountId: 'acc_unconf',
            name: '미등재감지',
            userId: 'u2',
            court: '1코트',
            date: dFb,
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
            fetchDateSlotAvailabilityNative: (reqId, _accId, dateStr) => {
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
                            matchedSummary: `${dFb} · 3코트 09~11`,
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
    const dBg = relDate(4);
    const failReport = {
        totalTargets: 2,
        successCount: 0,
        failCount: 2,
        confirmedCount: 0,
        recoveredCount: 0,
        unconfirmedCount: 1,
        items: [
            { name: '테코1', court: '2코트', date: dBg, time1: '09 ~ 10', status: 'FAILED', responseMsg: '이미 마감됨' },
            { name: '테코2', court: '1코트', date: dBg, time1: '10 ~ 11', status: 'FAILED', responseMsg: '목록 미등재' }
        ]
    };
    const b64 = Buffer.from(JSON.stringify(failReport), 'utf8').toString('base64');
    ctx.onBackgroundExecutionCompleted(b64);

    assert.equal(elementsById.get('sched-status').textContent, '실패 (0/2)');
    assert.equal(elementsById.get('sched-status').style.color, 'var(--contrast-danger)');
});

test('multi-agent swarm UI dispatches runMultiAgentBatchNative, renders XSS-safe live worker snapshots, and forwards config', async () => {
    const dSwarm = relDate(5);
    const tasks = [
        { accountId: 'acc_s1', name: '스웜1', userId: 'u1', court: '2코트', date: dSwarm, time1: '09 ~ 10', time2: '선택안함' }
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
                            date: dSwarm,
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
    const tasks = [{ accountId: 'acc_1', name: '테코', userId: 'u1', court: '2코트', date: relDate(4), time1: '07 ~ 08' }];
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

test('folio execution console supports 6-tab bottom bar + desktop rail, swarm presets, clock step, and preflight policy', () => {
    const { html, ctx, elementsById } = loadToolHtmlContext();
    const navMatch = html.match(/<nav class="bnav"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(navMatch, 'Bottom/rail navigation must exist');
    const primaryNavItems = [...navMatch[1].matchAll(/id="nav-[^"]+"/g)];
    const desktopOnlyItems = [...navMatch[1].matchAll(/data-up-tab="[^"]+"/g)];
    assert.equal(primaryNavItems.length, 6, 'Primary bottom navigation must have 6 core tabs');
    assert.equal(desktopOnlyItems.length, 2, 'Desktop rail must expose 2 utility tabs (plugins/logs)');

    ctx.setSmartPreset('open9');
    assert.equal(elementsById.get('targetTime').value, '09:00:00');
    assert.equal(elementsById.get('preset-open-9').classList.contains('selected'), true);
    assert.equal(elementsById.get('folio-time-text').textContent, '09:00:00');

    ctx.quickStepTime(15);
    assert.equal(elementsById.get('targetTime').value, '09:00:15');

    ctx.setSwarmStrategyPreset('aggressive');
    assert.equal(vm.runInContext('agentSwarmConfig.agentCount', ctx), 3);
    assert.equal(vm.runInContext('agentSwarmConfig.enableScout', ctx), true);
    assert.equal(elementsById.get('strat-aggressive').classList.contains('selected'), true);
    assert.equal(elementsById.get('swarm-cnt-3').classList.contains('selected'), true);
    assert.ok(elementsById.get('folio-option-summary').textContent.includes('스웜 ×3'));

    ctx.setSwarmStrategyPreset('safe');
    assert.equal(vm.runInContext('retryCount', ctx), 3);
    assert.equal(elementsById.get('rc-3').classList.contains('selected'), true);
    assert.equal(elementsById.get('strat-safe').classList.contains('selected'), true);
    assert.ok(elementsById.get('folio-option-summary').textContent.includes('스웜 ×1'));

    ctx.eoSet('policy', 'block');
    assert.equal(ctx.ndPolicy(), 'block');
    ctx.eoSet('policy', 'continue');
    assert.equal(ctx.ndPolicy(), 'continue');
});

test('inline reservation target preview escapes XSS and toggleSchedTaskActive filters queued targets', () => {
    const _d = new Date(Date.now() + 2 * 86400000);
    const futureOpenDate = `${_d.getFullYear()}-${String(_d.getMonth() + 1).padStart(2, '0')}-${String(_d.getDate()).padStart(2, '0')}`;
    const reg = [
        { id: 'acc_a', name: '안전계정', userId: 'u1', hasSession: true },
        { id: 'acc_b', name: 'XSS<img src=x>', userId: 'u2', hasSession: true }
    ];
    const tasks = [
        { accountId: 'acc_a', name: '안전계정', userId: 'u1', court: '2코트', date: futureOpenDate, time1: '07 ~ 08', time2: '선택안함', hasSession: true },
        { accountId: 'acc_b', name: 'XSS<img src=x>', userId: 'u2', court: '4코트', date: futureOpenDate, time1: '07 ~ 08', time2: '선택안함', hasSession: true }
    ];
    const { ctx, elementsById } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(reg),
        aurora_accounts: JSON.stringify(tasks)
    });

    const workListHtml = elementsById.get('work-list').innerHTML;
    assert.equal(workListHtml.includes('<img src=x>'), false, 'Work list must HTML-escape task names');
    assert.ok(workListHtml.includes('&lt;img src=x&gt;'));
    const inspectBad = ctx.txInspect(tasks[1]);
    assert.ok(inspectBad.reason.includes('4코트 07~09시 고정마감'));

    assert.equal(ctx.resolveSchedulerTargets().length, 2);
    ctx.toggleSchedTaskActive(1);
    const activeTargets = ctx.resolveSchedulerTargets();
    assert.equal(activeTargets.length, 1);
    assert.equal(activeTargets[0].accountId, 'acc_a');
    assert.equal(elementsById.get('sched-tasks').textContent, '1');
});

test('custom fallbacks array takes priority before automatic policy and honors even when fallbackPolicy is NONE', async () => {
    const dCfb = relDate(5);
    const tasks = [
        {
            accountId: 'acc_cfb',
            name: '지정폴백',
            userId: 'u1',
            court: '2코트',
            date: dCfb,
            time1: '09 ~ 10',
            time2: '10 ~ 11',
            fallbackPolicy: 'NONE',
            fallbacks: [
                { court: '4코트', time1: '07 ~ 08', time2: '선택안함' }, // blocked by Court 4 morning rule
                { court: '1코트', time1: '13 ~ 14', time2: '선택안함' }, // open custom 2nd choice
                { court: '3코트', time1: '15 ~ 16', time2: '선택안함' }
            ]
        }
    ];
    let ctxRef;
    const sentCourts = [];
    const { ctx, storageMap } = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify(tasks), aurora_retry_count: '1' },
        {
            sendReservationNative: (reqId, _accKey, _url, court, _name, _date, t1) => {
                sentCourts.push(`${court}|${t1}`);
                setImmediate(() => {
                    if (court === '2코트') {
                        ctxRef.onSendReservationResult(reqId, false, 200, '이미 예약된 시간입니다.', 1, 1, 30, true, false, false, false);
                    } else if (court === '1코트' && t1 === '13 ~ 14') {
                        ctxRef.onSendReservationResult(reqId, true, 200, '지정 대체 예약 완료', 1, 1, 35, false, false, false, false);
                    } else {
                        ctxRef.onSendReservationResult(reqId, false, 409, '실패', 1, 1, 30, true, false, false, false);
                    }
                });
            },
            fetchDateSlotAvailabilityNative: (reqId, _accId, dateStr) => {
                setImmediate(() => {
                    ctxRef.onDateAvailabilityResult(reqId, JSON.stringify({
                        success: true,
                        dateStr,
                        dateStatus: 'OPEN',
                        courts: { '1코트': ['13 ~ 14'], '2코트': [], '3코트': ['15 ~ 16'], '4코트': ['09 ~ 10'] }
                    }));
                });
            },
            verifyBookingOnServerNative: (reqId) => {
                setImmediate(() => {
                    ctxRef.onBookingVerifyResult(reqId, JSON.stringify({
                        status: 'CONFIRMED',
                        confirmedOnServer: true,
                        fetchLatencyMs: 40,
                        matchedSummary: `${dCfb} · 1코트 13~14`,
                        message: '실서버 확정'
                    }));
                });
            }
        }
    );
    ctxRef = ctx;

    const fbValid = ctx.fbCandidates(tasks[0]);
    assert.equal(fbValid.length, 2, 'Court 4 07~08 custom fallback must be filtered out');
    assert.equal(fbValid[0].court, '1코트');

    await ctx.executeBatch(tasks);
    assert.deepEqual(sentCourts, ['2코트|09 ~ 10', '1코트|13 ~ 14']);
    const report = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(report.confirmedCount, 1);
    assert.equal(report.items[0].court, '1코트');
    assert.equal(report.items[0].fallbackUsed, true);
});

test('extractResvSlotRanges parses DBGTA tilde & colon formats cleanly without throwing on malformed input', () => {
    const { ctx } = loadToolHtmlContext();
    const r1 = ctx.extractResvSlotRanges('2코트(09 ~ 10, 10 ~ 11)');
    assert.equal(r1.length, 2);
    assert.equal(r1[0][0], 9);
    assert.equal(r1[0][1], 10);
    assert.equal(r1[1][2], '10:00–11:00');

    const r2 = ctx.extractResvSlotRanges('창골 3코트 07:00~09:00');
    assert.equal(r2.length, 1);
    assert.equal(r2[0][0], 7);
    assert.equal(r2[0][1], 9);

    assert.equal(ctx.extractResvSlotRanges('').length, 0);
});

test('showToast never shows floating screen-blocking overlay and routes errors/inline labels cleanly', () => {
    const { ctx, elementsById } = loadToolHtmlContext();
    ctx.showToast('화면 가림 방지 확인', 'info', '서브텍스트', 'error');
    const toastBox = elementsById.get('toastBox');
    assert.equal(toastBox.hidden, true);
    assert.equal(toastBox.style.display, 'none');
    assert.equal(toastBox.classList.contains('show'), false);
    assert.equal(elementsById.get('toastMsg').textContent, '화면 가림 방지 확인');

    const dummyBtn = {
        dataset: {},
        textContent: '복사',
        querySelector: () => null
    };
    ctx.flashInlineButtonLabel(dummyBtn, '복사됨 ✓', 50);
    assert.equal(dummyBtn.textContent, '복사됨 ✓');
});

test('Smart Allocator saOpen & buildPlan work cleanly with flat getUniqueBaseAccounts objects and auto-open direct section', () => {
    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_a', name: '김민서', userId: 'minseo_1', hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_b', name: '이서연', userId: 'seoyeon_2', hasSession: true, sessionStatus: 'VALID' }
        ]),
        aurora_accounts: JSON.stringify([
            { id: 't_1', accountId: 'acc_a', name: '기존작업', userId: 'minseo_1', court: '1코트', date: relDate(6), time1: '09 ~ 10', time2: '선택안함', hasSession: true }
        ])
    });
    const $ = id => ctx.document.getElementById(id);
    const saPage = $('sa-page');
    saPage.querySelectorAll = () => [];
    const directDetails = $('sd-direct');
    directDetails.open = false;

    assert.doesNotThrow(() => ctx.saOpen());
    assert.equal(saPage.hidden, false);
    assert.equal($('sa-next').disabled, false);

    ctx.saNext(); // Step 1 -> Step 2 (session selection)
    assert.equal($('sd-auto-count').textContent, '1');
    assert.equal($('sa-next').disabled, false);

    ctx.saNext(); // Step 2 -> Step 3 (review)
    assert.ok(Number($('sa-njobs').textContent) >= 1);

    // If all remaining eligible accounts move to direct (by simulating active reservation for acc_b),
    // sd-direct must auto-open when recommended list is empty.
    ctx.onReservationFetchResult('acc_b', true, Buffer.from('<table><tr><td>2099-12-20</td><td>2코트(09 ~ 10)</td><td><a href="/m/sub01_07_02_del.php?idx=1">취소</a></td></tr></table>', 'utf8').toString('base64'));
    ctx.saJump(1);
    assert.equal($('sd-auto-count').textContent, '0');
    assert.equal(directDetails.open, true);
});

test('Image report UI and canvas generator are cleanly removed while execution report sync remains intact', () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    const kt = fs.readFileSync(path.resolve(__dirname, '../app/src/main/java/com/aurora/reservation/MainActivity.kt'), 'utf8');
    for (const removed of ['openReportModal', 'generateReportCanvas', 'downloadReportImage', 'shareReportImage', 'reportModal', 'schedReportCard', '이미지 리포트']) {
        assert.equal(html.includes(removed), false, `tool.html must not contain removed image report token: ${removed}`);
    }
    for (const removedKt of ['saveImageToGallery', 'shareImageNative', 'TecoReports']) {
        assert.equal(kt.includes(removedKt), false, `MainActivity.kt must not contain removed image report method: ${removedKt}`);
    }
    const { ctx, elementsById } = loadToolHtmlContext();
    assert.equal(ctx.openReportModal, undefined);
    assert.equal(ctx.generateReportCanvas, undefined);
    assert.equal(ctx.downloadReportImage, undefined);
    assert.equal(elementsById.has('reportModal'), false);
    assert.equal(elementsById.has('schedReportCard'), false);
});

test('cancelReservation uses confirmModal rather than native confirm() and _execOptionsBack pops subview before closing', async () => {
    let nativeConfirmCalled = false;
    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_1', name: '김민서', userId: 'minseo_1', hasSession: true, sessionStatus: 'VALID' }
        ])
    });
    ctx.confirm = () => { nativeConfirmCalled = true; return false; };
    ctx.requestAnimationFrame = (fn) => { fn(); return 1; };

    const $ = id => ctx.document.getElementById(id);
    const eoPage = $('execOptionsPage');
    const homeSec = createElementStub('div'); homeSec.dataset.slView = 'home'; homeSec.hidden = false;
    const condSec = createElementStub('div'); condSec.dataset.slView = 'conditions'; condSec.hidden = true;
    eoPage.querySelectorAll = (sel) => sel === '[data-sl-view]' ? [homeSec, condSec] : [];
    ctx.openExecMore('execOptionsPage');
    ctx.slOpen('conditions');
    assert.equal(condSec.hidden, false);
    assert.equal(homeSec.hidden, true);
    assert.equal(ctx._execOptionsBack(), true);
    assert.equal(homeSec.hidden, false);
    assert.equal(ctx._execOptionsBack(), false);

    const cancelPromise = ctx.cancelReservation('/m/sub01_07_02_del.php?idx=777', 0, '2099-12-15', '2코트');
    assert.equal(nativeConfirmCalled, false);
    assert.equal($('confirmModalTitle').textContent, '예약 취소 확인');
    ctx.resolveConfirmModal(false);
    await cancelPromise;
});

test('App update banner, modal flow, skip suppression, progress stages, and HTTPS custom URL validation work cleanly', () => {
    const bridgeCalls = [];
    const { ctx } = loadToolHtmlContext({}, {
        getAppVersionInfoNative: () => JSON.stringify({
            versionName: '1.1',
            versionCode: 2,
            sourceMode: 'GITHUB_RELEASES',
            githubRepo: 'Jump2540/teco',
            customManifestUrl: '',
            autoCheckEnabled: true,
            lastCheckEpochMs: 0,
            ignoredVersionCode: 0,
            canRequestPackageInstalls: true
        }),
        setAppUpdateConfigNative: (json) => { bridgeCalls.push(['setConfig', json]); return true; },
        checkForAppUpdateNative: (manual) => bridgeCalls.push(['check', manual]),
        startAppUpdateDownloadNative: (json) => bridgeCalls.push(['download', json]),
        skipAppUpdateVersionNative: (vc) => { bridgeCalls.push(['skip', vc]); return true; }
    });
    const $ = id => ctx.document.getElementById(id);

    // Initially hidden before update check
    ctx.syncAppUpdateUI();
    assert.equal($('about-version-val').textContent, 'v1.1 (build 2)');

    // Non-HTTPS custom URL rejected cleanly via detailNotice (no silent toast)
    $('update-source-mode').value = 'CUSTOM_MANIFEST';
    $('update-custom-url').value = 'http://plain.example.com/version.json';
    assert.equal(ctx.saveAppUpdateConfig(), false);
    assert.equal($('detailNoticeTitle').textContent, '업데이트 URL 확인');

    // Auto-check finds v1.2 -> shows banner cleanly without opening modal yet
    ctx.onAppUpdateCheckResult(JSON.stringify({
        success: true,
        hasUpdate: true,
        manual: false,
        isSkippedVersion: false,
        currentVersionName: '1.1',
        currentVersionCode: 2,
        manifest: {
            versionCode: 10,
            versionName: '1.2',
            apkUrl: 'https://github.com/Jump2540/teco/releases/download/v1.2/teco-v1.2-release.apk',
            sha256: 'a'.repeat(64),
            fileSizeBytes: 2500000,
            releaseNotes: '중앙 업데이트 v1.2 출시',
            sourceLabel: 'GitHub Releases (Jump2540/teco)'
        }
    }));
    assert.equal($('appUpdateBanner').hidden, false);
    assert.equal($('updateBannerTitle').textContent, 'TECO v1.2 업데이트 출시');

    // User approves opening modal -> starts download -> tracks progress
    ctx.openAppUpdateModal();
    assert.equal($('appUpdateModal').classList.contains('open'), true);
    assert.equal($('upd-new-ver').textContent, 'v1.2');

    ctx.confirmAppUpdateDownload();
    assert.ok(bridgeCalls.some(c => c[0] === 'download'));

    ctx.onAppUpdateProgress(JSON.stringify({
        stage: 'DOWNLOADING',
        percent: 55,
        downloadedBytes: 1375000,
        totalBytes: 2500000,
        message: '다운로드 중 (55%)'
    }));
    assert.equal($('upd-progress-pct').textContent, '55%');
    assert.equal($('upd-primary-btn').disabled, true);

    ctx.onAppUpdateProgress(JSON.stringify({
        stage: 'INSTALLER_LAUNCHED',
        percent: 100,
        downloadedBytes: 2500000,
        totalBytes: 2500000,
        sha256Verified: true,
        signatureVerified: true,
        message: '안드로이드 설치 화면 실행됨'
    }));
    assert.equal($('upd-primary-btn').disabled, false);
    assert.ok($('upd-verify-badges').innerHTML.includes('SHA-256 일치'));

    // Skip version persists ignoredVersionCode
    ctx.skipCurrentAppUpdate();
    assert.equal($('appUpdateBanner').hidden, true);
    assert.ok(bridgeCalls.some(c => c[0] === 'skip' && c[1] === 10));
});

test('Account & task auto-login preserves userId, Keystore session across modal save, and NO-col HTML rows', () => {
    const vaultStore = new Map();
    const { ctx } = loadToolHtmlContext({}, {
        getAccountCredentialStatusNative: (id) => {
            const key = String(id || '').replace(/^(account_modal|modal):/, '');
            const rec = vaultStore.get(key);
            return JSON.stringify({
                hasPassword: !!(rec && rec.pw),
                hasSession: !!(rec && rec.php),
                maskedSession: rec && rec.php ? `${rec.php.slice(0, 3)}••••` : ''
            });
        },
        saveAccountCredentialsNative: (id, pw, php, uniq, uid) => {
            const key = String(id || '').replace(/^(account_modal|modal):/, '');
            const prev = vaultStore.get(key) || { pw: '', php: '', uniq: '', uid: '' };
            vaultStore.set(key, {
                pw: pw || prev.pw,
                php: php || prev.php,
                uniq: uniq || prev.uniq,
                uid: uid || prev.uid
            });
            return true;
        },
        loginNative: (id, uid, pw) => {
            const key = String(id || '').replace(/^(account_modal|modal):/, '');
            const prev = vaultStore.get(key) || { pw: '', php: '', uniq: '', uid: '' };
            vaultStore.set(key, {
                pw: pw || prev.pw,
                php: 'sess_live_token_99',
                uniq: 'uniq_live_88',
                uid: uid || prev.uid
            });
            ctx.onAutoLoginResult(id, true, 'ses••••99', 'uni••••88', '');
        }
    });

    // Flow A: register account profile via modal auto-login without pasting PHPSESSID manually
    ctx.openAccountProfileModal(-1);
    ctx.document.getElementById('ap_name').value = '테코유저';
    ctx.document.getElementById('ap_user_id').value = 'teco_user';
    ctx.document.getElementById('ap_user_pw').value = 'pw_secret';
    ctx.autoFetchCookieForAccountModal();
    ctx.saveAccountProfile();
    const savedRegs = JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]');
    assert.equal(savedRegs.length, 1);
    assert.equal(savedRegs[0].hasSession, true);

    // Edit/save task later without retyping password/session must NOT wipe vault cookies
    const dEditSave = relDate(5);
    const dEditDot = dEditSave.replace(/-/g, '.');
    ctx.openModal(-1);
    ctx.document.getElementById('m_account_picker').value = '0';
    ctx.onAccountPickerSelect('0');
    ctx.document.getElementById('m_date').value = dEditSave;
    ctx.document.getElementById('m_court').value = '2코트';
    ctx.document.getElementById('m_time1').value = '07 ~ 08';
    ctx.document.getElementById('m_time2').value = '선택안함';
    ctx.saveAccount();
    const vid = savedRegs[0].id;
    assert.equal(vaultStore.get(vid).php, 'sess_live_token_99');
    assert.equal(vaultStore.get(vid).uid, 'teco_user');

    // NO-column reservation HTML table parses cleanly
    const parsedRows = ctx.parseReservationsFromHtml(
        `<table><tr><th>NO</th><th>날짜</th><th>코트</th></tr><tr><td>1</td><td>${dEditDot}</td><td>2코트 07 ~ 08</td><td><a href="del.php?idx=1">취소</a></td></tr></table>`,
        savedRegs[0]
    );
    assert.equal(parsedRows.length, 1);
    assert.equal(parsedRows[0].date, dEditSave);
});

test('onAppResumed, live schedule re-sync, batch refresh failure tracking, and async profile deletion work cleanly', async () => {
    const scheduledPayloads = [];
    const fetchCalls = [];
    const deletedVaultIds = [];
    const loginCalls = [];
    let clearedReport = false;
    let schedulerStatus = {
        isScheduled: false,
        targetTimestamp: 0,
        lastReportJson: ''
    };

    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_1', name: '계정1', userId: 'u1', hasPassword: true, hasSession: true, sessionStatus: 'VALID' },
                { id: 'acc_2', name: '계정2', userId: 'u2', hasPassword: true, hasSession: true, sessionStatus: 'VALID' }
            ]),
            aurora_accounts: JSON.stringify([
                { accountId: 'acc_1', name: '계정1', userId: 'u1', hasPassword: true, hasSession: true, court: '1코트', date: relDate(6), time1: '07 ~ 08', time2: '선택안함' },
                { accountId: 'acc_2', name: '계정2', userId: 'u2', hasPassword: true, hasSession: true, court: '2코트', date: relDate(6), time1: '09 ~ 10', time2: '선택안함' }
            ]),
            aurora_bg_enabled: 'true'
        },
        {
            scheduleReservationNative: (...args) => { scheduledPayloads.push(args); return true; },
            getSchedulerStatusNative: () => JSON.stringify(schedulerStatus),
            clearLastExecutionResultNative: () => { clearedReport = true; },
            fetchReservationsNative: (...args) => { fetchCalls.push(args); },
            deleteAccountCredentialsNative: (id) => { deletedVaultIds.push(id); return true; },
            loginNative: (id, uid) => {
                loginCalls.push([id, uid]);
                const ok = id === 'acc_1';
                ctx.onAutoLoginResult(id, ok, ok ? 'php••••11' : '', ok ? 'uni••••22' : '', ok ? '' : '비밀번호 불일치');
            }
        }
    );

    // 1. Arm scheduler and verify setRetryCount re-syncs AlarmManager schedule live
    const future = new Date(Date.now() + 90000);
    elementsById.get('targetTime').value = [
        String(future.getHours()).padStart(2, '0'),
        String(future.getMinutes()).padStart(2, '0'),
        String(future.getSeconds()).padStart(2, '0')
    ].join(':');
    ctx.toggleTimerReservation();
    assert.equal(scheduledPayloads.length, 1);
    ctx.setRetryCount(5);
    assert.equal(scheduledPayloads.length, 2);
    assert.equal(scheduledPayloads[1][2], 5);

    // 2. Resume syncs background report, flags auth failure as EXPIRED, refreshes COMPLETED, and disarms waiting UI
    schedulerStatus = {
        isScheduled: false,
        targetTimestamp: 0,
        lastReportJson: JSON.stringify({
            engine: 'NATIVE',
            totalCount: 2,
            successCount: 1,
            items: [
                { accountId: 'acc_1', userId: 'u1', name: '계정1', status: 'COMPLETED', responseMsg: '예약 성공' },
                { accountId: 'acc_2', userId: 'u2', name: '계정2', status: 'FAILED', responseMsg: '로그인한 회원만 예약가능합니다.' }
            ]
        })
    };
    ctx.onAppResumed();
    assert.equal(clearedReport, true);
    assert.equal(ctx.localStorage.getItem('aurora_scheduler_active'), 'false');
    assert.ok(fetchCalls.some(c => c[0] === 'acc_1'));
    const resumedStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(resumedStatus.acc_2, 'EXPIRED');
    assert.equal(resumedStatus.u2, 'EXPIRED');

    // 3. Batch session refresh tracks genuine pass/fail outcomes after all timers settle
    ctx.autoRefreshAllRegisteredAccountSessions();
    await new Promise(r => setTimeout(r, 550));
    assert.equal(loginCalls.length, 2);
    assert.equal(ctx._batchRefreshTracker, null);
    const refreshedStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(refreshedStatus.acc_1, 'VALID');
    assert.equal(refreshedStatus.acc_2, 'EXPIRED');

    // 4. Async account profile deletion confirms via modal without native confirm() and unlinks task secrets
    let nativeConfirmUsed = false;
    ctx.confirm = () => { nativeConfirmUsed = true; return true; };
    ctx.requestAnimationFrame = (fn) => { fn(); return 1; };
    const delPromise = ctx.deleteAccountProfile(0);
    assert.equal(nativeConfirmUsed, false);
    ctx.resolveConfirmModal(true);
    await delPromise;
    assert.deepEqual(deletedVaultIds, ['acc_1']);
    const remainingRegs = JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]');
    assert.equal(remainingRegs.length, 1);
    const updatedTasks = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(updatedTasks[0].hasSession, false);
    assert.equal(updatedTasks[0].hasPassword, false);
});

test('Round 3 logic: network failure preserves VALID status, Vault is not overwritten pre-login, folder & plugin dialogs avoid alert/prompt/confirm, modal close race is guarded, and missed reboot banner shows', async () => {
    const preLoginVaultWrites = [];
    const postSaveVaultWrites = [];
    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'reg_keep', name: '김테니스', userId: 'kim_u', hasPassword: true, hasSession: true, sessionStatus: 'VALID' }
            ]),
            aurora_accounts: JSON.stringify([]),
            aurora_custom_plugins: JSON.stringify([{ name: '샘플플러그인', desc: 'desc', code: 'Stella.log("hi");' }])
        },
        {
            saveAccountCredentialsNative: (id, pw, php, uniq, uid) => {
                preLoginVaultWrites.push({ id, pw, php, uniq, uid });
                postSaveVaultWrites.push({ id, pw, php, uniq, uid });
                return true;
            },
            loginNative: (id, uid, pw) => {
                ctx.onAutoLoginResult(id, false, '', '', '비밀번호 오류');
            },
            getSchedulerStatusNative: () => JSON.stringify({
                isScheduled: false,
                targetTimestamp: 0,
                lastReportJson: JSON.stringify({ missedByRebootOrUpdate: true, targetTimestamp: Date.now() - 60000 })
            }),
            clearLastExecutionResultNative: () => {}
        }
    );

    let nativeDialogCalled = false;
    ctx.alert = () => { nativeDialogCalled = true; };
    ctx.confirm = () => { nativeDialogCalled = true; return true; };
    ctx.prompt = () => { nativeDialogCalled = true; return 'x'; };

    // 1. Network timeout on fetch preserves VALID status; auth error on cancel marks EXPIRED
    ctx.onReservationFetchResult('reg_keep', true, Buffer.from(`<html><a href="logout.php">로그아웃</a><table><tr><td>${relDate(6)}</td><td>1코트 07 ~ 08</td></tr></table></html>`, 'utf8').toString('base64'));
    let liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.reg_keep, 'VALID');

    ctx.onReservationFetchResult('reg_keep', false, Buffer.from('SocketTimeoutException: read timed out', 'utf8').toString('base64'));
    liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.reg_keep, 'VALID');

    ctx.onCancelResult('reg_keep', false, '로그인한 회원만 이용 가능합니다.');
    liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.reg_keep, 'EXPIRED');

    // 2. Failed modal auto-login must NOT overwrite existing Keystore Vault password pre-login
    ctx.openAccountProfileModal(0);
    elementsById.get('ap_user_id').value = 'kim_u';
    elementsById.get('ap_user_pw').value = 'wrong_typo_pw';
    ctx.autoFetchCookieForAccountModal();
    assert.equal(preLoginVaultWrites.length, 0);

    // 3. saveAccount resolves existing matched registeredAccounts id BEFORE writing to Vault
    ctx.openModal(-1);
    elementsById.get('m_name').value = '김테니스';
    elementsById.get('m_user_id').value = 'kim_u';
    elementsById.get('m_user_pw').value = 'new_pw';
    elementsById.get('m_php').value = 'manual_php_123';
    elementsById.get('m_date').value = relDate(10);
    elementsById.get('m_court').value = '2코트';
    elementsById.get('m_time1').value = '09 ~ 10';
    ctx.saveAccount();
    assert.ok(postSaveVaultWrites.some(w => w.id === 'reg_keep' && w.pw === 'new_pw' && w.php === 'manual_php_123'));

    // 4. Rapid modal close & reopen must not let close timer hide the newly opened modal
    ctx.openModal(-1);
    ctx.closeModal();
    ctx.openModal(-1);
    await new Promise(r => setTimeout(r, 270));
    const taskModal = elementsById.get('modal');
    assert.equal(taskModal.classList.contains('open'), true);
    assert.equal(taskModal.style.display, 'flex');

    // 5. Folder add/rename & plugin delete work without native prompt/confirm/alert
    const addPromise = ctx.addNewFolderPrompt();
    elementsById.get('inputModalField').value = '주말그룹';
    ctx.submitInputModal();
    await addPromise;
    assert.ok(JSON.parse(ctx.localStorage.getItem('aurora_custom_folders') || '[]').includes('주말그룹'));

    const delPluginPromise = ctx.deleteCustomPlugin(0);
    ctx.resolveConfirmModal(true);
    await delPluginPromise;
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_custom_plugins') || '[]').length, 0);
    assert.equal(nativeDialogCalled, false);

    // 6. Missed-reboot native scheduler report displays non-blocking missedBootBanner cleanly
    ctx.onAppResumed();
    assert.equal(elementsById.get('missedBootBanner').hidden, false);
});

test('onScheduledTargetRecalibrated, showInlineExitHint, permission status sync, and CSS/copy fixes work', async () => {
    let batteryReqCount = 0;
    let exactReqCount = 0;
    const permStatus = {
        isScheduled: false,
        bgEnabled: true,
        targetTimestamp: 0,
        batteryOptimizationIgnored: true,
        canScheduleExactAlarms: false
    };

    const { ctx, elementsById, html } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_perm', name: '테스터', userId: 'tester1', hasSession: true, hasPassword: true }
            ]),
            aurora_accounts: JSON.stringify([
                { id: 'task_perm', accountId: 'acc_perm', name: '테스터', userId: 'tester1', court: '1코트', date: relDate(12), time1: '09 ~ 10', time2: '선택안함', hasSession: true, enabled: true }
            ])
        },
        {
            scheduleReservationNative: () => true,
            getSchedulerStatusNative: () => JSON.stringify(permStatus),
            requestBatteryOptimizationNative: () => { batteryReqCount += 1; },
            requestExactAlarmPermissionNative: () => { exactReqCount += 1; }
        }
    );

    // 1. Permission readiness status sync + native triggers
    const summary = ctx.syncPermissionStatusUI();
    assert.equal(summary.batteryOk, true);
    assert.equal(summary.exactOk, false);
    assert.ok(elementsById.get('perm-battery-state').textContent.includes('허용됨'));
    assert.equal(elementsById.get('perm-battery-btn').disabled, true);
    assert.ok(elementsById.get('perm-exact-state').textContent.includes('미허용'));
    assert.equal(elementsById.get('perm-exact-btn').disabled, false);

    ctx.requestBatteryPermissionUI();
    ctx.requestExactAlarmPermissionUI();
    assert.equal(batteryReqCount, 1);
    assert.equal(exactReqCount, 1);

    // 2. Recalibrated target hook ignores idle calls, updates active waiting target
    ctx.onScheduledTargetRecalibrated(Date.now() + 20_000);
    assert.equal(ctx.localStorage.getItem('aurora_scheduled_target_time'), null);

    const future = new Date(Date.now() + 90_000);
    elementsById.get('targetTime').value = [
        String(future.getHours()).padStart(2, '0'),
        String(future.getMinutes()).padStart(2, '0'),
        String(future.getSeconds()).padStart(2, '0')
    ].join(':');
    ctx.toggleTimerReservation();
    const recalibrated = Date.now() + 75_432;
    ctx.onScheduledTargetRecalibrated(recalibrated);
    assert.equal(ctx.localStorage.getItem('aurora_scheduled_target_time'), String(recalibrated));

    // 3. Inline exit hint renders non-blocking pill instead of OS toast
    ctx.showInlineExitHint('뒤로 버튼을 한 번 더 누르면 종료됩니다.');
    const pill = elementsById.get('exitHintPill');
    assert.equal(pill.hidden, false);
    assert.equal(pill.classList.contains('visible'), true);
    assert.ok(pill.textContent.includes('종료'));

    // 4. Static CSS & copy invariants inside compiled tool.html
    assert.equal(html.includes('--md-primary:#0b57d0'), false, 'Legacy Material blue light token must be cleaned');
    assert.equal(html.includes('--md-primary:#a8c7fa'), false, 'Legacy Material blue dark token must be cleaned');
    assert.ok(html.includes('#modal :is(#m_court_chips,#m_time1_chips,#m_time2_chips,#m_date_chips) .chip.selected'));
    assert.ok(html.includes('#modal :is(#m_court_chips,#m_time1_chips,#m_time2_chips,#m_date_chips) .chip:not(.selected)'));
    assert.ok(html.includes('개 코트 · ${ts.size}타임 선택'));
});

test('Safe 3-mode import prevents accidental overwrite on cancel and normalizes imported tasks cleanly', async () => {
    const { ctx, elementsById, html } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_orig', name: '기존유저', userId: 'orig_id', hasSession: true, hasPassword: true }
        ]),
        aurora_accounts: JSON.stringify([
            { id: 't_orig', accountId: 'acc_orig', name: '기존유저', userId: 'orig_id', court: '1코트', date: relDate(8), time1: '09 ~ 10', time2: '선택안함', enabled: true }
        ])
    });

    // 1. Account import cancelled -> existing account preserved untouched
    const accFile = { name: 'acc.json', text: async () => JSON.stringify([{ name: '신규유저', userId: 'new_id' }]) };
    const accPromiseCancel = ctx.handleAccountImport({ files: [accFile], value: 'x' });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(elementsById.get('confirmModalExtraBtn').hidden, false);
    ctx.resolveConfirmModal(false);
    await accPromiseCancel;
    let regs = JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]');
    assert.equal(regs.length, 1);
    assert.equal(regs[0].userId, 'orig_id');

    // 2. Account import merge -> adds new account while keeping existing
    const accPromiseMerge = ctx.handleAccountImport({ files: [accFile], value: 'x' });
    await new Promise(r => setTimeout(r, 20));
    ctx.resolveConfirmModal(true);
    await accPromiseMerge;
    regs = JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]');
    assert.equal(regs.length, 2);

    // 3. Task import cancel keeps existing task; extra replaces; merge normalizes fields
    const taskPayload = [{ name: '가져온작업', userId: 'orig_id', targetCourt: '3코트', targetTime: '14 ~ 15', date: relDate(14) }];
    const taskFile = { name: 'tasks.json', text: async () => JSON.stringify(taskPayload) };

    const taskCancel = ctx.handleTaskImport({ files: [taskFile], value: 'x' });
    await new Promise(r => setTimeout(r, 20));
    ctx.resolveConfirmModal(false);
    await taskCancel;
    let tasks = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].court, '1코트');

    const taskMerge = ctx.handleTaskImport({ files: [taskFile], value: 'x' });
    await new Promise(r => setTimeout(r, 20));
    ctx.resolveConfirmModal(true);
    await taskMerge;
    tasks = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(tasks.length, 2);
    assert.equal(tasks[1].court, '3코트');
    assert.equal(tasks[1].time1, '14 ~ 15');
    assert.equal(tasks[1].accountId, 'acc_orig');
    assert.ok(tasks[1].id);

    const taskReplace = ctx.handleTaskImport({ files: [taskFile], value: 'x' });
    await new Promise(r => setTimeout(r, 20));
    ctx.resolveConfirmModal('extra');
    await taskReplace;
    tasks = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].court, '3코트');

    // 4. Static light-mode color-scheme & high-contrast status checks
    assert.equal(html.includes('.rx-filters select,.rx-filters input{width:100%;min-width:0;min-height:42px;padding:7px;border:1px solid var(--rx-line);border-radius:8px;background:var(--md-surface);color:var(--md-on-surface);font:inherit;font-size:14px;color-scheme:dark}'), false);
    const scriptBody = (html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i) || [])[1] || '';
    assert.equal(scriptBody.includes('#d97706'), false, 'Low-contrast amber hex should use theme CSS vars');
    assert.equal(scriptBody.includes('#ef4444'), false, 'Low-contrast fixed red hex should use theme CSS vars');
});

test('Runtime flow fixes: fragment URL rejection, onclick cancel extraction, picked-account auto-login, home header icon, and report dedup', async () => {
    let loginTargetAccId = '';
    let currentLastReportJson = '';
    const sampleReport = {
        executedAt: '2026-12-04T00:00:00Z',
        formattedTime: '2026.12.04 09:00:00',
        totalTargets: 1,
        successCount: 1,
        failCount: 0,
        confirmedCount: 1,
        recoveredCount: 0,
        unconfirmedCount: 0,
        items: [
            { accountId: 'acc_reg_1', name: '홍길동', userId: 'hong', court: '2코트', date: relDate(10), time1: '09 ~ 10', status: 'COMPLETED', responseMsg: '예약 확정' }
        ]
    };

    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_active_tab: 'sched',
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_reg_1', name: '홍길동', userId: 'hong', hasPassword: true, hasSession: true, maskedSession: 'abc••89' }
            ]),
            aurora_accounts: '[]'
        },
        {
            getAccountCredentialStatusNative: (id) => JSON.stringify({ hasPassword: id === 'acc_reg_1', hasSession: true, maskedSession: 'abc••89' }),
            loginNative: (accId) => { loginTargetAccId = accId; },
            getSchedulerStatusNative: () => JSON.stringify({ isScheduled: false, isRunning: false, lastReportJson: currentLastReportJson })
        }
    );

    // 1. Fragment links are rejected, while onclick cancel URLs are safely extracted
    assert.equal(ctx.sanitizeUrlPath('#'), '');
    assert.equal(ctx.sanitizeUrlPath('#section'), '');
    assert.equal(ctx.sanitizeUrlPath('sub01_07_02_save.php?ptype=del&idx=7'), 'sub01_07_02_save.php?ptype=del&idx=7');

    // 2. Header logo shows on 'sched' home tab (not broken back arrow)
    ctx.switchTab('sched', false);
    assert.equal(elementsById.get('hdrBackBtn').style.display, 'none');

    // 3. Auto-login from Task Modal uses picked registered account Vault ID without forcing password re-entry
    ctx.openModal(-1);
    elementsById.get('m_account_picker').value = '0';
    ctx.onAccountPickerSelect('0');
    elementsById.get('m_user_pw').value = '';
    ctx.autoFetchCookieForModal();
    assert.equal(loginTargetAccId, 'modal:acc_reg_1');

    // 4. Native report dedup: onAppResumed ingests report once, subsequent onBackgroundExecutionCompleted doesn't double-record
    let rcCount = 0;
    const origRecord = ctx.window.rcRecordCompletedReport;
    ctx.window.rcRecordCompletedReport = (...args) => { rcCount += 1; return origRecord(...args); };
    currentLastReportJson = JSON.stringify(sampleReport);
    ctx.onAppResumed();
    assert.equal(rcCount, 1);
    assert.equal(elementsById.get('sched-status').textContent, '확정 (1/1)');
    const b64 = Buffer.from(JSON.stringify(sampleReport), 'utf8').toString('base64');
    ctx.onBackgroundExecutionCompleted(b64);
    assert.equal(rcCount, 1);
});

test('Full audit fixes: task duplicate, closing double-tap guard, JS loop abort, safe log reset, notification permission sync, and data reset', async () => {
    const deletedVaultIds = [];
    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_1', name: '김테코', userId: 'teco1', hasPassword: true, hasSession: true, maskedSession: 'php••11' },
                { id: 'acc_2', name: '이코트', userId: 'teco2', hasPassword: true, hasSession: true, maskedSession: 'php••22' }
            ]),
            aurora_accounts: JSON.stringify([
                {
                    id: 'task_1', accountId: 'acc_1', name: '김테코', userId: 'teco1',
                    court: '2코트', date: relDate(11), time1: '09 ~ 10', time2: '10 ~ 11',
                    fallbackPolicy: 'NONE', fallbacks: [{ court: '3코트', time1: '11 ~ 12', time2: '선택안함' }],
                    folder: '주말A', hasPassword: true, hasSession: true, enabled: true
                }
            ])
        },
        {
            getAccountCredentialStatusNative: () => JSON.stringify({ hasPassword: true, hasSession: true, maskedSession: 'php••11' }),
            getSchedulerStatusNative: () => JSON.stringify({
                isScheduled: false, isRunning: false,
                batteryOptimizationIgnored: false, canScheduleExactAlarms: true, canPostNotifications: false
            }),
            deleteAccountCredentialsNative: (id) => { deletedVaultIds.push(id); return true; },
            saveFileNative: () => true,
            sendReservationNative: (reqId, _accKey, _url, _court, _nm, _d, _t1, _t2, attempt, totalAttempts) => {
                setImmediate(() => {
                    ctx.window._stopJsBatchRequested = true;
                    ctx.window.onSendReservationResult(reqId, false, 503, '일시 오류', attempt, totalAttempts, 10, false, false, false, false);
                });
            },
            verifyBookingOnServerNative: (reqId) => {
                setImmediate(() => {
                    ctx.window.onBookingVerifyResult(reqId, JSON.stringify({ confirmedOnServer: false, status: 'UNCONFIRMED' }));
                });
            }
        }
    );

    // 1. Task duplicate clones booking conditions into wizard Step 0 without copying source account lock
    ctx.duplicateTask(0);
    assert.equal(elementsById.get('m_name').value, '김테코 (복사본)');
    assert.equal(elementsById.get('m_court').value, '2코트');
    assert.equal(elementsById.get('m_time2').value, '10 ~ 11');
    assert.equal(elementsById.get('m_folder').value, '주말A');
    assert.equal(elementsById.get('m_account_picker').value, 'new');
    // Picking another free session keeps cloned '(복사본)' name & is not falsely flagged duplicate
    ctx.onAccountPickerSelect('1');
    assert.equal(elementsById.get('m_name').value, '김테코 (복사본)');
    assert.equal(elementsById.get('m_user_id').value, 'teco2');
    assert.equal(ctx.isAccountAlreadyInTaskList({ accountId: 'acc_2', userId: 'teco2', name: '김테코 (복사본)' }), false);
    // Reject saving account profile without any ID/PW or session credentials
    const prevRegCount = JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]').length;
    ctx.openAccountProfileModal(-1);
    elementsById.get('ap_name').value = '빈계정테스트';
    elementsById.get('ap_user_id').value = '';
    elementsById.get('ap_user_pw').value = '';
    elementsById.get('ap_php').value = '';
    ctx.saveAccountProfile();
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]').length, prevRegCount);
    ctx.closeAccountProfileModal?.();

    // 2. Closing double-tap guard blocks duplicate submission while modal is closing
    ctx.closeModal();
    assert.equal(elementsById.get('modal').dataset.closing, '1');
    const lenBeforeDupTap = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]').length;
    ctx.saveAccount();
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]').length, lenBeforeDupTap);

    // 3. Cancel in clearLogsPrompt keeps log entries intact instead of wiping current session
    ctx.appendLog('KEEP_THIS_LOG', 'system');
    const clearPromise = ctx.clearLogsPrompt();
    await new Promise(r => setTimeout(r, 10));
    assert.equal(elementsById.get('confirmModalExtraBtn').hidden, false);
    ctx.resolveConfirmModal(false);
    await clearPromise;
    assert.equal(elementsById.get('logArea').children.some(el => String(el.textContent || el.innerHTML || '').includes('KEEP_THIS_LOG')), true);

    // 4. Permission UI syncs POST_NOTIFICATIONS, Exact Alarm, and Battery status across Settings & ExecOptions
    const permState = ctx.window.syncPermissionStatusUI();
    assert.equal(permState.notifOk, false);
    assert.equal(permState.exactOk, true);
    assert.equal(permState.batteryOk, false);
    assert.equal(elementsById.get('settings-perm-notif-btn').disabled, false);
    assert.equal(elementsById.get('settings-perm-exact-btn').disabled, true);
    assert.match(elementsById.get('settings-perm-notif-state').textContent, /거부/);

    // 5. JS loop abort cancels retry loops cleanly
    ctx.setRetryCount(5);
    const task0 = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]')[0];
    await ctx.executeBatch([task0], { forceJsLoop: true, skipAutoDetect: true });
    const lastRep = JSON.parse(ctx.localStorage.getItem('aurora_last_report_data') || '{}');
    assert.equal(lastRep.cancelled, true);

    // 6. Data reset clears tasks/accounts/Vault after confirmation
    const resetPromise = ctx.window.resetAllAppDataPrompt();
    await new Promise(r => setTimeout(r, 10));
    ctx.resolveConfirmModal(true);
    await resetPromise;
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]').length, 0);
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts') || '[]').length, 0);
    assert.deepEqual(deletedVaultIds.sort(), ['acc_1', 'acc_2']);
});

test('JS 1x execution verifies ambiguous HTTP 5xx/timeout BEFORE retries and halts on CONFIRMED or UNVERIFIED', async () => {
    const dAmb = relDate(12);
    const task = { accountId: 'acc_amb', name: '김테코', userId: 'u_amb', court: '2코트', date: dAmb, time1: '09 ~ 10', time2: '선택안함', fallbackPolicy: 'SAME_TIME_OTHER_COURT' };

    // Case A: 502 + CONFIRMED -> 1 POST total, recovered cleanly without blind retry
    let sendsA = 0;
    let verifiesA = 0;
    const caseA = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify([task]), aurora_retry_count: '4' },
        {
            sendReservationNative: (reqId) => {
                sendsA += 1;
                setImmediate(() => caseA.ctx.onSendReservationResult(reqId, false, 502, 'HTTP 502', sendsA, 4, 200, false, false, false, false, true));
            },
            verifyBookingOnServerNative: (reqId) => {
                verifiesA += 1;
                setImmediate(() => caseA.ctx.onBookingVerifyResult(reqId, JSON.stringify({ status: 'CONFIRMED', confirmedOnServer: true, matchedSummary: `${dAmb} 2코트 09~10` })));
            }
        }
    );
    await caseA.ctx.executeBatch([task], { forceJsLoop: true, skipAutoDetect: true });
    const repA = JSON.parse(caseA.storageMap.get('aurora_last_report_data'));
    assert.equal(sendsA, 1);
    assert.equal(verifiesA, 1);
    assert.equal(repA.successCount, 1);
    assert.equal(repA.recoveredCount, 1);
    assert.equal(repA.items[0].serverVerified, 'RECOVERED');

    // Case B: Ambiguous outcome + UNVERIFIED -> halts after 1 POST instead of blindly retrying
    let sendsB = 0;
    const caseB = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify([task]), aurora_retry_count: '4' },
        {
            sendReservationNative: (reqId) => {
                sendsB += 1;
                setImmediate(() => caseB.ctx.onSendReservationResult(reqId, false, -1, 'SocketTimeoutException', sendsB, 4, 8000, false, false, false, false, true));
            },
            verifyBookingOnServerNative: (reqId) => {
                setImmediate(() => caseB.ctx.onBookingVerifyResult(reqId, JSON.stringify({ status: 'UNVERIFIED', confirmedOnServer: false, message: '서버 연결 시간 초과' })));
            }
        }
    );
    await caseB.ctx.executeBatch([task], { forceJsLoop: true, skipAutoDetect: true });
    const repB = JSON.parse(caseB.storageMap.get('aurora_last_report_data'));
    assert.equal(sendsB, 1);
    assert.equal(repB.successCount, 0);
    assert.equal(repB.items[0].serverVerified, 'UNVERIFIED');
    assert.match(repB.items[0].responseMsg, /중복 방지/);

    // Case C: Ambiguous outcome + UNCONFIRMED -> safely retries and confirms on attempt 2
    let sendsC = 0;
    let verifiedC = 0;
    const caseC = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify([task]), aurora_retry_count: '3' },
        {
            sendReservationNative: (reqId) => {
                sendsC += 1;
                setImmediate(() => {
                    if (sendsC === 1) {
                        caseC.ctx.onSendReservationResult(reqId, false, 503, 'HTTP 503', 1, 3, 50, false, false, false, false, true);
                    } else {
                        caseC.ctx.onSendReservationResult(reqId, true, 200, '예약 신청 완료', 2, 3, 35, false, false, false, false, false);
                    }
                });
            },
            verifyBookingOnServerNative: (reqId) => {
                verifiedC += 1;
                setImmediate(() => {
                    if (verifiedC === 1) {
                        caseC.ctx.onBookingVerifyResult(reqId, JSON.stringify({ status: 'UNCONFIRMED', confirmedOnServer: false, message: '미등재' }));
                    } else {
                        caseC.ctx.onBookingVerifyResult(reqId, JSON.stringify({ status: 'CONFIRMED', confirmedOnServer: true, matchedSummary: `${dAmb} 2코트 09~10` }));
                    }
                });
            }
        }
    );
    const keepAlive = setInterval(() => {}, 25);
    try {
        await caseC.ctx.executeBatch([task], { forceJsLoop: true, skipAutoDetect: true });
    } finally {
        clearInterval(keepAlive);
    }
    const repC = JSON.parse(caseC.storageMap.get('aurora_last_report_data'));
    assert.equal(sendsC, 2);
    assert.equal(repC.successCount, 1);
    assert.equal(repC.confirmedCount, 1);
    assert.equal(repC.items[0].serverVerified, 'CONFIRMED');
});

test('Live rescheduling via quickStepTime, onTimeInputChange, and onServerPingResult updates armed schedule & skew clamp', () => {
    const scheduledPayloads = [];
    const { ctx, elementsById, storageMap } = loadToolHtmlContext(
        {
            aurora_accounts: JSON.stringify([{ accountId: 'acc1', name: '김테코', userId: 'u1', court: '1코트', date: relDate(12), time1: '09 ~ 10', hasSession: true, enabled: true }]),
            aurora_registered_accounts: JSON.stringify([{ id: 'acc1', name: '김테코', userId: 'u1', hasSession: true }]),
            aurora_bg_enabled: 'true'
        },
        {
            getServerEndpointsNative: () => JSON.stringify({
                baseUrl: 'https://dbgta.or.kr',
                saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
                autoDetect: false,
                clockSkewMs: 1200,
                clockSyncEnabled: true
            }),
            scheduleReservationNative: (...args) => { scheduledPayloads.push(args); return true; }
        }
    );

    const plus90s = new Date(Date.now() + 90_000);
    const ts1 = [plus90s.getHours(), plus90s.getMinutes(), plus90s.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
    elementsById.get('targetTime').value = ts1;
    ctx.toggleTimerReservation();
    assert.equal(scheduledPayloads.length, 1);
    const firstTs = scheduledPayloads[0][0];

    // Step +10s while armed -> re-schedules native alarm immediately
    ctx.quickStepTime(10);
    assert.equal(scheduledPayloads.length, 2);
    const steppedTs = scheduledPayloads[1][0];
    assert.ok(Math.abs((steppedTs - firstTs) - 10_000) <= 500, `Expected +10s shift, got ${steppedTs - firstTs}`);
    assert.equal(Number(storageMap.get('aurora_scheduled_target_time')), steppedTs);

    // Ping update with -800ms skew (delta from +1200ms is -2000ms skew -> +2000ms target shift) re-aligns armed schedule
    ctx.onServerPingResult(JSON.stringify({
        success: true,
        baseUrl: 'https://dbgta.or.kr',
        statusCode: 200,
        latencyMs: 30,
        serverDateEpochMs: Date.now() - 800,
        clockSkewMs: -800,
        clockUncertaintyMs: 50
    }));
    assert.equal(scheduledPayloads.length, 3);
    assert.ok(Math.abs((scheduledPayloads[2][0] - steppedTs) - 2000) <= 50, `Expected +2000ms skew re-alignment, got ${scheduledPayloads[2][0] - steppedTs}`);

    // Boundary check: positive skew making adjustedTargetMs <= Date.now() clamps near now (+50ms) rather than reverting +skew ms late
    const soonDate = new Date(Date.now() + 2000);
    const nearStr = [soonDate.getHours(), soonDate.getMinutes(), soonDate.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
    vm.runInContext('serverConfig.clockSkewMs = 5000; serverConfig.clockSyncEnabled = true;', ctx);
    const calcFn = vm.runInContext('computeRawAndAdjustedScheduleTimes', ctx);
    const boundaryCalc = calcFn(nearStr);
    assert.ok(boundaryCalc.adjustedTargetMs <= boundaryCalc.rawTargetMs, 'Adjusted boundary must not regress past rawTargetMs when positive skew applies');
    assert.ok(boundaryCalc.adjustedTargetMs > Date.now() - 50);
});

test('Cancel sync, post-exec auth recovery, native execution lock, and persistent RunCenter history across reload', async () => {
    const initialReg = [{ id: 'acc_sync', name: '김동기', userId: 'usync', hasSession: true, sessionStatus: 'EXPIRED' }];
    const dSync = relDate(13);
    const initialTasks = [{ id: 'task_sync', accountId: 'acc_sync', name: '새이름작업', userId: 'usync', court: '1코트', date: dSync, time1: '09 ~ 10', time2: '선택안함', hasSession: true, enabled: true }];
    const preBookings = [{ date: dSync, court: '1코트', time: '09 ~ 10', status: '예약중', deleteUrl: '/m/sub01_07_02_del.php?idx=91' }];

    const canceledUrls = [];
    let fetchCalls = 0;
    let firstCtx;
    const { ctx, storageMap } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(initialReg),
            aurora_accounts: JSON.stringify(initialTasks),
            aurora_live_session_status: JSON.stringify({ acc_sync: 'EXPIRED', usync: 'EXPIRED' }),
            aurora_resv_cache_ver: 'v7.3_clean',
            aurora_realtime_reservations: JSON.stringify({ acc_sync: preBookings, 김동기: preBookings }),
            teco_run_history_v1: JSON.stringify([{
                id: 'run_interrupted',
                started: Date.now() - 5000,
                ended: null,
                mode: '중단된 실행',
                items: [{ accountId: 'acc_sync', name: '김동기', status: 'running', phase: 'attempt' }]
            }])
        },
        {
            isAnyExecutionActiveNative: () => false,
            cancelReservationNative: (accId, delUrl) => {
                canceledUrls.push(delUrl);
                setImmediate(() => firstCtx.onCancelResult(accId, true, '취소 완료'));
            },
            fetchReservationsNative: () => { fetchCalls += 1; }
        }
    );
    firstCtx = ctx;

    // 1. Interrupted run loaded from localStorage is safely closed as 'stopped'
    const loadedSnap = ctx.window.tecoRunById('run_interrupted');
    assert.equal(loadedSnap.phase, 'stopped');
    assert.equal(loadedSnap.items[0].status, 'canceled');

    // 2. Post-execution COMPLETED status recovers EXPIRED session -> VALID
    ctx.syncPostExecutionAccountStates([{ accountId: 'acc_sync', userId: 'usync', status: 'COMPLETED', responseMsg: '확정' }]);
    assert.equal(JSON.parse(storageMap.get('aurora_live_session_status')).acc_sync, 'VALID');

    // 3. Optimistic cancel removes booking immediately on onCancelResult
    const cancelProm = ctx.cancelReservation('/m/sub01_07_02_del.php?idx=91', 0, dSync, '1코트');
    await new Promise(r => setTimeout(r, 15));
    ctx.resolveConfirmModal(true);
    await cancelProm;
    await new Promise(r => setTimeout(r, 15));
    assert.equal(canceledUrls.length, 1);
    const storeAfter = JSON.parse(storageMap.get('aurora_realtime_reservations'));
    assert.equal((storeAfter.acc_sync || []).length, 0);
    assert.ok(fetchCalls >= 1);

    // 4. rcRecordCompletedReport persists report + accountId across simulated restart and rcRetryRunFailed resolves task by accountId even after rename
    ctx.window.rcRecordCompletedReport({
        retryCount: 2,
        cancelled: false,
        items: [{ accountId: 'acc_sync', userId: 'usync', name: '옛이름', court: '1코트', date: dSync, time1: '09 ~ 10', status: 'FAILED', responseMsg: '시간 종료' }]
    }, '백그라운드 실행');
    const persistedHist = JSON.parse(storageMap.get('teco_run_history_v1'));
    assert.equal(persistedHist[0].items[0].accountId, 'acc_sync');

    let retriedInReloaded = false;
    const { ctx: reloaded } = loadToolHtmlContext(
        {
            aurora_registered_accounts: storageMap.get('aurora_registered_accounts'),
            aurora_accounts: storageMap.get('aurora_accounts'),
            teco_run_history_v1: storageMap.get('teco_run_history_v1')
        },
        {
            isAnyExecutionActiveNative: () => false,
            sendReservationNative: () => { retriedInReloaded = true; }
        }
    );
    const restoredRun = reloaded.window.tecoRunById(persistedHist[0].id);
    assert.ok(restoredRun, 'Run history must survive app restart via localStorage');
    const retryProm = reloaded.window.rcRetryRunFailed(persistedHist[0].id);
    await new Promise(r => setTimeout(r, 15));
    reloaded.resolveConfirmModal(true);
    await retryProm;
    assert.equal(retriedInReloaded, true, 'rcRetryRunFailed should resolve task by accountId after reload');

    // 5. Native execution lock blocks UI launch & busyConflict stops swarm launch cleanly
    const locked = loadToolHtmlContext(
        { aurora_accounts: JSON.stringify(initialTasks) },
        { isAnyExecutionActiveNative: () => true }
    );
    assert.equal(locked.ctx.window.isExecutionBusy(), true);
});

test('Android runtime policy UI, OEM guide, missed-policy banner, onAppPaused, and closing-modal Back guard', () => {
    let batteryOpened = 0;
    let saverOpened = 0;
    let clearedErr = 0;
    let mockStatus = {
        sdkInt: 35,
        androidRelease: '15',
        manufacturer: 'Samsung',
        brand: 'samsung',
        model: 'SM-S928N',
        batteryOptimizationIgnored: false,
        canScheduleExactAlarms: false,
        canPostNotifications: true,
        isPowerSaveMode: true,
        isDeviceIdleMode: false,
        isBackgroundRestricted: true,
        appStandbyBucket: 45,
        appStandbyBucketLabel: 'RESTRICTED',
        lastAlarmMode: 'INEXACT_FALLBACK',
        lastPolicyError: 'ForegroundServiceStartNotAllowedException',
        executionTier: 'BLOCKED',
        summaryMessage: 'OS 백그라운드 제한으로 자동 실행이 차단될 수 있습니다.',
        warnings: ['백그라운드 제한 상태', '배터리 절전 모드 켜짐'],
        oemGuideTitle: 'Samsung (One UI) 백그라운드 허용 방법',
        oemGuideSteps: '배터리 > 제한 없음 선택'
    };

    const { ctx } = loadToolHtmlContext(
        {},
        {
            getSchedulerStatusNative: () => JSON.stringify(mockStatus),
            getRuntimePolicyDiagnosticsNative: () => JSON.stringify(mockStatus),
            openAppBatterySettingsNative: () => { batteryOpened += 1; return true; },
            openPowerSaverSettingsNative: () => { saverOpened += 1; return true; },
            clearRuntimePolicyErrorNative: () => { clearedErr += 1; return true; }
        }
    );
    const document = ctx.document;

    const perm = ctx.window.syncPermissionStatusUI();
    assert.equal(perm.tier, 'BLOCKED');
    assert.equal(document.getElementById('settings-runtime-policy-card').dataset.tier, 'blocked');
    assert.equal(document.getElementById('eo-runtime-policy-card').dataset.tier, 'blocked');
    assert.equal(document.getElementById('settings-policy-badge').textContent, '제한됨');
    assert.ok(document.getElementById('settings-policy-meta').textContent.includes('Samsung'));
    assert.ok(!document.getElementById('settings-policy-error').hidden);
    assert.ok(!document.getElementById('settings-policy-guide').hidden);
    assert.ok(document.getElementById('settings-policy-guide-title').textContent.includes('Samsung'));

    ctx.window.openAppBatterySettingsUI();
    ctx.window.openPowerSaverSettingsUI();
    assert.equal(batteryOpened, 1);
    assert.equal(saverOpened, 1);

    mockStatus = {
        ...mockStatus,
        batteryOptimizationIgnored: true,
        canScheduleExactAlarms: true,
        isPowerSaveMode: false,
        isBackgroundRestricted: false,
        appStandbyBucket: 10,
        appStandbyBucketLabel: 'ACTIVE',
        lastAlarmMode: 'ALARM_CLOCK',
        lastPolicyError: '',
        executionTier: 'OPTIMAL',
        warnings: []
    };
    const okPerm = ctx.window.syncPermissionStatusUI();
    assert.equal(okPerm.tier, 'OPTIMAL');
    assert.equal(document.getElementById('settings-runtime-policy-card').dataset.tier, 'optimal');
    assert.equal(document.getElementById('settings-policy-badge').textContent, '정상');
    assert.equal(document.getElementById('settings-policy-error').hidden, true);

    // Policy-blocked native report triggers visible missed banner & dismissing clears policy error
    ctx.window.onAppResumed();
    ctx.window.onBackgroundExecutionCompleted(
        Buffer.from(JSON.stringify({
            totalTargets: 0,
            successCount: 0,
            failCount: 1,
            targetTimestamp: Date.now() + 60_000,
            missedByPolicyRestriction: true,
            items: [],
            error: 'FGS blocked by OS'
        }), 'utf8').toString('base64')
    );
    const banner = document.getElementById('missedBootBanner');
    assert.equal(banner.hidden, false);
    assert.ok(document.getElementById('missedBootTitle').textContent.includes('OS 실행 제한'));
    ctx.window.dismissMissedBootBanner();
    assert.equal(banner.hidden, true);
    assert.equal(clearedErr, 1);

    // onAppPaused flushes without throwing
    ctx.window.onAppPaused();

    // Initialize hidden sub-overlays so handleAppBackPress reaches detailNotice & inputModal in stub DOM
    document.getElementById('pk-overlay').hidden = true;
    document.getElementById('bd-page').hidden = true;
    document.getElementById('sa-page').hidden = true;

    // First Back closes detailNotice opened by missed-schedule notice
    assert.equal(ctx.window.handleAppBackPress(), true);

    // Closing modals (dataset.closing === '1') must not swallow Android system Back presses
    const inputModal = document.getElementById('inputModal');
    inputModal.classList.add('open');
    inputModal.dataset.closing = '1';
    assert.equal(ctx.window.handleAppBackPress(), false);
    delete inputModal.dataset.closing;
    assert.equal(ctx.window.handleAppBackPress(), true);
});

test('Corrupted localStorage & legacy migration recovery repairs invalid JSON without losing valid keys or wiping Vault', async () => {
    // 1. All core JSON storage keys corrupted/wrong type -> boots cleanly, backs up corrupt blobs, and normalizes folders
    const corruptBoot = loadToolHtmlContext({
        aurora_accounts: '{corrupt-json',
        aurora_registered_accounts: '[{"id":"bad"',
        aurora_custom_folders: '{"not":"array"}',
        aurora_live_session_status: '["not-object"]',
        aurora_realtime_reservations: '{broken',
        aurora_last_report_data: '[1,2,3]',
        aurora_collapsed_folders: '{"bad":true}',
        aurora_custom_plugins: 'broken',
        teco_run_history_v1: '{bad',
        teco_log_history_sessions: '{bad'
    });
    assert.equal(corruptBoot.ctx.localStorage.getItem('aurora_schema_ver'), 'v3');
    assert.equal(corruptBoot.ctx.localStorage.getItem('aurora_accounts__corrupt_bak'), '{corrupt-json');
    assert.equal(corruptBoot.ctx.localStorage.getItem('aurora_registered_accounts__corrupt_bak'), '[{"id":"bad"');
    const recoveredFolders = JSON.parse(corruptBoot.ctx.localStorage.getItem('aurora_custom_folders') || '[]');
    assert.ok(recoveredFolders.includes('기본 그룹'));
    assert.deepEqual(JSON.parse(corruptBoot.ctx.localStorage.getItem('aurora_accounts') || 'null'), []);

    // 2. Orphan folder repair + legacy migration guard: empty "[]" from native migration never wipes existing accounts/tasks
    const orphanBoot = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_keep', name: '김보존', userId: 'keep1', hasPassword: true, hasSession: true }
            ]),
            aurora_accounts: JSON.stringify([
                {
                    id: 'task_keep', accountId: 'acc_keep', name: '김보존', userId: 'keep1',
                    court: '2코트', date: relDate(10), time1: '09 ~ 10', time2: '선택안함',
                    folder: '사라진그룹', hasPassword: true, hasSession: true, enabled: true
                }
            ]),
            aurora_custom_folders: JSON.stringify(['기본 그룹'])
        },
        {
            migrateLegacyCredentialsNative: () => '[]',
            scrubTasksNative: () => '[]'
        }
    );
    const repairedFolders = JSON.parse(orphanBoot.ctx.localStorage.getItem('aurora_custom_folders') || '[]');
    assert.ok(repairedFolders.includes('사라진그룹'), 'Orphan task folder must be restored automatically');
    const preservedAccounts = JSON.parse(orphanBoot.ctx.localStorage.getItem('aurora_registered_accounts') || '[]');
    assert.equal(preservedAccounts.length, 1);
    assert.equal(preservedAccounts[0].id, 'acc_keep');
    const preservedTasks = JSON.parse(orphanBoot.ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(preservedTasks.length, 1);
    assert.equal(preservedTasks[0].id, 'task_keep');
});

test('Import file guards, HTML layout mismatch retention, transient login/timeout isolation, and live network banner sync work', async () => {
    const pingUrls = [];
    const { ctx, elementsById } = loadToolHtmlContext(
        {
            aurora_server_config: JSON.stringify({
                baseUrl: 'https://www.dbgta.or.kr',
                saveUrl: 'https://www.dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://www.dbgta.or.kr/m/sub01_07_01.html',
                autoDetect: true
            }),
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_net', name: '유저A', userId: 'user_a', hasPassword: true, hasSession: true }
            ]),
            aurora_accounts: JSON.stringify([
                {
                    id: 'task_net', accountId: 'acc_net', name: '유저A', userId: 'user_a',
                    court: '2코트', date: relDate(10), time1: '09 ~ 10', time2: '선택안함',
                    hasPassword: true, hasSession: true, enabled: true
                }
            ])
        },
        {
            getNetworkStateNative: () => JSON.stringify({ isOnline: true, transport: 'WIFI', summaryText: 'Wi-Fi 연결됨' }),
            pingServerNative: (url) => { pingUrls.push(url); },
            detectServerEndpointsNative: () => { throw new Error('native bridge crash'); }
        }
    );

    // 1. Account & task import reject invalid files cleanly and always close loadingOverlay
    const invalidAccountFiles = [
        { name: 'bad.json', size: 10, text: async () => '{broken' },
        { name: 'empty.json', size: 0, text: async () => '   ' },
        { name: 'bin.json', size: 10, text: async () => '\u0000\u0001\u0002' },
        { name: 'huge.json', size: 6 * 1024 * 1024, text: async () => '[]' },
        { name: 'wrong_type.json', size: 40, text: async () => JSON.stringify({ _type: 'stella_tasks', items: [{ id: 't1', court: '1코트' }] }) },
        { name: 'primitives.json', size: 20, text: async () => JSON.stringify(['not-an-object']) }
    ];
    for (const f of invalidAccountFiles) {
        await ctx.handleAccountImport({ files: [f], value: 'x' });
        assert.equal(elementsById.get('globalLoadingOverlay').classList.contains('active'), false);
    }
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_registered_accounts')).length, 1);

    const wrongTaskFile = {
        name: 'accounts_in_tasks.json',
        size: 50,
        text: async () => JSON.stringify({ _type: 'stella_accounts', items: [{ name: 'only_acc', userId: 'u9' }] })
    };
    await ctx.handleTaskImport({ files: [wrongTaskFile], value: 'x' });
    assert.equal(elementsById.get('globalLoadingOverlay').classList.contains('active'), false);
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_accounts')).length, 1);

    // 2. Transient HTTP 503/DNS auto-login errors preserve VALID session; credential mismatch marks EXPIRED
    ctx.onReservationFetchResult(
        'acc_net',
        true,
        Buffer.from(`<html><a href="logout.php">로그아웃</a><table><tr><td>${relDate(10)}</td><td>2코트 09:00~10:00</td></tr></table></html>`, 'utf8').toString('base64')
    );
    let liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.acc_net, 'VALID');

    ctx.onAutoLoginResult('acc_net', false, '', '', 'HTTP 503 서버 점검/일시 과부하');
    liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.acc_net, 'VALID', 'Transient HTTP 503 on login must keep cached VALID status');

    // Changed HTML layout without table or empty notice keeps cached booking list and VALID session
    ctx.onReservationFetchResult(
        'acc_net',
        true,
        Buffer.from('<html><body><div id="spa-v2">Layout Changed</div></body></html>', 'utf8').toString('base64')
    );
    const cachedResv = JSON.parse(ctx.localStorage.getItem('aurora_realtime_reservations') || '{}');
    assert.ok(Array.isArray(cachedResv.acc_net) && cachedResv.acc_net.length === 1, 'Cached bookings must not be wiped on unknown HTML layout');
    liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.acc_net, 'VALID');

    ctx.onAutoLoginResult('acc_net', false, '', '', '비밀번호가 일치하지 않습니다.');
    liveStatus = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status') || '{}');
    assert.equal(liveStatus.acc_net, 'EXPIRED');

    // 3. runServerAutoDetection restores button disabled=false even when native throws
    const detectBtn = ctx.document.getElementById('btnAutoDetectServer');
    detectBtn.disabled = false;
    await ctx.runServerAutoDetection();
    assert.equal(detectBtn.disabled, false);

    // 4. Live network transitions update offlineBanner, sched-env-label, and auto-ping on recovery
    ctx.window.onNetworkStateChanged(JSON.stringify({ isOnline: false, transport: 'NONE', summaryText: '오프라인 상태' }));
    assert.equal(ctx.document.getElementById('offlineBanner').hidden, false);
    assert.ok(ctx.document.getElementById('sched-env-label').textContent.includes('오프라인'));
    ctx.window.dismissOfflineBanner();
    assert.equal(ctx.document.getElementById('offlineBanner').hidden, true);

    ctx.window.onNetworkStateChanged(JSON.stringify({ isOnline: true, transport: 'CELLULAR', summaryText: '모바일 데이터 연결됨' }));
    assert.equal(ctx.document.getElementById('offlineBanner').hidden, true);
    assert.ok(ctx.document.getElementById('sched-env-label').textContent.includes('모바일 데이터'));
    assert.ok(pingUrls.length >= 1, 'Restoring connectivity must trigger server ping check');

    ctx.window.onNetworkStateChanged(JSON.stringify({ isOnline: true, transport: 'WIFI', summaryText: 'Wi-Fi 연결됨' }));
    assert.ok(ctx.document.getElementById('sched-env-label').textContent.includes('Wi-Fi'));
});

test('UI/UX polish: settings fallback, folder filter sync, refresh double-tap guard, quiet auto-404, scroll memory, and v1.2 badge', async () => {
    let loginCount = 0;
    let scrollPositions = [];
    const { ctx } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_ui', name: '김폴리시', userId: 'ui_user', hasPassword: true, hasSession: true }
            ]),
            aurora_accounts: JSON.stringify([
                { id: 't_ui', accountId: 'acc_ui', name: '김폴리시', userId: 'ui_user', court: '2코트', date: '2099-12-20', time1: '09 ~ 10', time2: '선택안함', folder: '기본 그룹', hasPassword: true, hasSession: true, enabled: true }
            ])
        },
        {
            getAppVersionInfoNative: () => JSON.stringify({ versionName: '1.2', versionCode: 3 }),
            loginNative: () => { loginCount += 1; }
        }
    );
    ctx.window.scrollY = 0;
    ctx.window.scrollTo = (_x, y) => { ctx.window.scrollY = y; scrollPositions.push(y); };

    // 1. Version badge syncs dynamically with v1.2 (build 3)
    ctx.window.syncAppUpdateUI();
    assert.equal(ctx.document.getElementById('upd-cur-ver').textContent, 'v1.2');
    assert.equal(ctx.document.getElementById('upd-cur-code').textContent, 'build 3');

    // 2. settingsView fallback prevents blank settings body on invalid section key
    ctx.settingsView('invalid_unknown_key');
    assert.equal(ctx.document.getElementById('settings-display').hidden, false);
    assert.equal(ctx.document.getElementById('settings-engine').hidden, true);
    ctx.settingsView('engine');
    assert.equal(ctx.document.getElementById('settings-engine').hidden, false);

    // 3. Folder view hides unused filter toggle; list view restores it & renders detail trigger
    ctx.workView('folders');
    assert.equal(ctx.document.getElementById('polish-filter-toggle').hidden, true);
    assert.ok(ctx.document.getElementById('taskCardList').innerHTML.includes('data-task-action="detail"'));
    ctx.workView('list');
    assert.equal(ctx.document.getElementById('polish-filter-toggle').hidden, false);

    // 4. autoRefreshAllRegisteredAccountSessions ignores double-tap while batch is active
    ctx.autoRefreshAllRegisteredAccountSessions();
    ctx.autoRefreshAllRegisteredAccountSessions();
    await new Promise(r => setTimeout(r, 80));
    assert.equal(loginCount, 1);

    // 5. Silent auto-check HTTP 404 renders friendly note instead of scary error; manual preserves message
    ctx.window.onAppUpdateCheckResult(JSON.stringify({
        success: false, manual: false, errorMessage: '업데이트 확인 응답 오류: HTTP 404 경로 없음'
    }));
    assert.ok(ctx.document.getElementById('update-status-note').textContent.includes('게시된 공식 릴리스가 아직 없습니다'));
    ctx.window.onAppUpdateCheckResult(JSON.stringify({
        success: false, manual: true, errorMessage: '업데이트 확인 응답 오류: HTTP 500 서버 오류'
    }));
    assert.ok(ctx.document.getElementById('update-status-note').textContent.includes('HTTP 500'));

    // 6. switchTab preserves per-tab scroll offsets across navigation
    ctx.switchTab('tasks');
    ctx.window.scrollY = 340;
    ctx.switchTab('settings');
    ctx.window.scrollY = 120;
    ctx.switchTab('tasks');
    assert.ok(scrollPositions.includes(340), 'Returning to Tasks tab must restore previous scrollY=340');
});

test('Performance optimization: bulk vault IPC batching, background timer throttling, O(N+M) scaling, and v1.3 fallback work', async () => {
    let singleVaultCalls = 0;
    let bulkVaultCalls = 0;
    let pingCalls = 0;
    let detectCalls = 0;

    const bulkAccs = [];
    const bulkTasks = [];
    for (let i = 0; i < 60; i++) {
        const id = `perf_acc_${i}`;
        bulkAccs.push({ id, name: `성능계정_${i}`, userId: `perf_u_${i}`, hasPassword: true, hasSession: true, maskedSession: 'ab••••', sessionStatus: 'VALID' });
        bulkTasks.push({
            id: `perf_task_${i}`, accountId: id, userId: `perf_u_${i}`, name: `성능작업_${i}`,
            folder: `그룹_${i % 6}`, court: `${(i % 4) + 1}코트`, date: '2099-12-20', time1: '10 ~ 11', time2: '선택안함',
            hasPassword: true, hasSession: true, enabled: i % 2 === 0
        });
    }

    const { ctx } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(bulkAccs),
            aurora_accounts: JSON.stringify(bulkTasks),
            aurora_server_config: JSON.stringify({
                baseUrl: 'https://dbgta.or.kr',
                saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
                scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
                autoDetect: true,
                lastDetectedEpochMs: 0
            })
        },
        {
            getAccountCredentialStatusNative: () => {
                singleVaultCalls += 1;
                return JSON.stringify({ hasPassword: true, hasSession: true, maskedSession: 'ab••••' });
            },
            getAllAccountCredentialStatusesNative: (idsJson) => {
                bulkVaultCalls += 1;
                const map = {};
                JSON.parse(idsJson || '[]').forEach(id => {
                    map[id] = { hasPassword: true, hasSession: true, maskedSession: 'ab••••' };
                });
                return JSON.stringify(map);
            },
            pingServerNative: () => { pingCalls += 1; },
            detectServerEndpointsNative: (baseUrl) => {
                detectCalls += 1;
                return JSON.stringify({ success: true, baseUrl, saveUrl: `${baseUrl}/m/sub01_07_01_save.php`, scheduleUrl: `${baseUrl}/m/sub01_07_01.html`, latencyMs: 10, responseCode: 200, detectedAt: '2026-12-05 08:20:00' });
            }
        }
    );

    // 1. Batch IPC pre-fetch avoids N individual Keystore IPC calls across renders
    assert.equal(bulkVaultCalls, 1, 'Startup must fetch vault statuses in 1 batch IPC call');
    assert.equal(singleVaultCalls, 0, 'Cached batch statuses should skip per-account synchronous IPC during render');
    ctx.renderRegisteredAccounts(true);
    assert.equal(singleVaultCalls, 0);

    // 2. Fallback version matches build.gradle.kts dynamically
    const gradleText = fs.readFileSync(path.join(REPO_ROOT, 'app', 'build.gradle.kts'), 'utf8');
    const expVerName = (gradleText.match(/\?:\s*"([0-9]+\.[0-9]+)"/) || [])[1] || '1.10';
    const expVerCode = (gradleText.match(/\?:\s*([0-9]+)/) || [])[1] || '11';
    ctx.window.syncAppUpdateUI();
    assert.equal(ctx.document.getElementById('upd-cur-ver').textContent, `v${expVerName}`);
    assert.equal(ctx.document.getElementById('upd-cur-code').textContent, `build ${expVerCode}`);

    // 3. Linear getExecutionSessionRows preserves exact 1:1 task-to-session linkage
    const rows = ctx.window.getExecutionSessionRows();
    assert.equal(rows.length, 60);
    assert.ok(rows.every(r => r.tasks.length === 1 && r.tasks[0].t.accountId === r.a.id));

    // 4. Rapid scheduler arm/cancel throttles automatic pingServerNative and preserves clean state
    ctx.document.getElementById('targetTime').value = '23:59:59';
    const schedBtn = ctx.document.getElementById('schedBtn');
    for (let k = 0; k < 5; k++) {
        ctx.toggleTimerReservation(schedBtn);
        ctx.toggleTimerReservation(schedBtn);
    }
    assert.equal(pingCalls, 1, 'Repeated rapid scheduler toggling within 30s must coalesce automatic pings');
    assert.equal(detectCalls, 1, 'Fresh detection after first arm must skip duplicate endpoint probes');

    // 5. Hidden background state coarsens countdown polling (>1000ms instead of 250ms) and stops header clock
    const scheduledDelays = [];
    const origSetTimeout = ctx.setTimeout;
    ctx.setTimeout = (fn, delay = 0, ...args) => {
        scheduledDelays.push(Number(delay));
        return origSetTimeout(fn, delay, ...args);
    };
    try {
        ctx.document.visibilityState = 'hidden';
        ctx.window.onAppPaused();
        ctx.document.getElementById('targetTime').value = '23:59:59';
        ctx.toggleTimerReservation(schedBtn); // arm while hidden & far from target
        const maxCountdownDelay = Math.max(...scheduledDelays);
        assert.ok(maxCountdownDelay >= 1000, `Expected hidden far-future scheduler tick >=1000ms, got ${maxCountdownDelay}`);
        ctx.toggleTimerReservation(schedBtn); // disarm cleanly
    } finally {
        ctx.document.visibilityState = 'visible';
        ctx.setTimeout = origSetTimeout;
    }
});

test('Unified v1.5 motion system handles directional tabs, safe modal open/close cycles, folder collapse, and reduced-motion cleanly', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    for (const token of ['teTabEnter', 'teMorphFull', 'teMorphCompact', 'teStepFwd', 'teStepBack', 'teDialogIn', 'teDialogOut', 'prefers-reduced-motion: reduce']) {
        assert.ok(html.includes(token), `Generated tool.html must include CSS animation token: ${token}`);
    }

    const themeCalls = [];
    const { ctx, elementsById } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_m1', name: '김민서', userId: 'minseo_m1', hasSession: true, sessionStatus: 'VALID' }
        ]),
        aurora_accounts: JSON.stringify([
            { id: 't_m1', accountId: 'acc_m1', name: '작업1', userId: 'minseo_m1', court: '2코트', date: relDate(6), time1: '09 ~ 10', time2: '선택안함', folder: '주말반', hasSession: true }
        ])
    }, {
        setSystemThemeNative: (isDark) => themeCalls.push(isDark)
    });

    // 1. switchTab sets directional CSS variable cleanly when setProperty exists, and never throws on plain style stubs
    const propsLog = [];
    const origTasksTab = elementsById.get('tab-tasks');
    origTasksTab.style.setProperty = (k, v) => propsLog.push(['tasks', k, v]);
    const origSchedTab = elementsById.get('tab-sched');
    origSchedTab.style.setProperty = (k, v) => propsLog.push(['sched', k, v]);
    ctx.switchTab('tasks');
    ctx.switchTab('sched');
    assert.deepEqual(propsLog, [
        ['tasks', '--motion-direction', '16px'],
        ['sched', '--motion-direction', '-16px']
    ]);

    // 2. Detail modals & subpages mark closing cleanly on close and do not leak open state across rapid reopen
    ctx.window.openWorkDetail(0);
    const workModal = elementsById.get('workDetailModal');
    assert.equal(workModal.classList.contains('open'), true);
    ctx.window.closeWorkDetail();
    assert.equal(workModal.classList.contains('open'), false);
    assert.equal(workModal.dataset.closing, '1');
    ctx.window.openWorkDetail(0);
    assert.equal(workModal.classList.contains('open'), true);
    assert.equal(workModal.dataset.closing, undefined);
    ctx.window.closeWorkDetail();

    // switchTab must not abort an active closing animation modal before its timeout finishes
    assert.equal(workModal.dataset.closing, '1');
    workModal.style.display = 'flex';
    ctx.switchTab('tasks');
    assert.equal(workModal.style.display, 'flex');

    // Wait for modal close animation timer, then unwind tabHistory cleanly via Back to root tab
    await new Promise(r => setTimeout(r, 30));
    for (let k = 0; k < 6 && ctx.window.handleAppBackPress(); k++) {}
    assert.equal(ctx.window.handleAppBackPress(), false);

    // 3. detailNotice respects closing guard in handleAppBackPress
    const pkEl = elementsById.get('pk-overlay');
    const bdEl = elementsById.get('bd-page');
    const saEl = elementsById.get('sa-page');
    pkEl.hidden = true; bdEl.hidden = true; saEl.hidden = true;
    ctx.window.openDetailNotice('알림', '내용');
    const dlg = elementsById.get('detailNotice');
    assert.equal(dlg.hasAttribute('open'), true);
    dlg.dataset.closing = '1';
    assert.equal(ctx.window.handleAppBackPress(), false);
    assert.equal(dlg.hasAttribute('open'), true);
    delete dlg.dataset.closing;
    assert.equal(ctx.window.handleAppBackPress(), true);
    assert.equal(dlg.hasAttribute('open'), false);

    // 4. toggleTheme forwards native theme sync and handles documentElement stub cleanly
    if (!ctx.document.documentElement) ctx.document.documentElement = createElementStub('html');
    const themeBefore = themeCalls.length;
    ctx.toggleTheme();
    assert.ok(themeCalls.length > themeBefore);

    // 5. toggleFolderCollapse toggles DOM card class in-place cleanly without failing
    const cardList = elementsById.get('taskCardList');
    const mockCard = createElementStub('div');
    mockCard.classList.add('folder-card');
    mockCard.dataset.folderCard = '주말반';
    cardList.children = [mockCard];
    ctx.toggleFolderCollapse('주말반');
    assert.equal(mockCard.classList.contains('collapsed'), true);
    ctx.toggleFolderCollapse('주말반');
    assert.equal(mockCard.classList.contains('collapsed'), false);

    // Wait briefly so closing timers clear cleanly before VM teardown
    await new Promise(r => setTimeout(r, 40));
});

test('Global v1.6 tactile button feedback, native haptic bridge, flash alerts, and list stagger respect motion-lite safely', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    for (const token of ['teTapPop', 'teChipPop', 'teCheckPop', 'teStatePulse', 'teShakeError', 'teStaggerRow', '#te-ripple-root', 'te-ripple-wave']) {
        assert.ok(html.includes(token), `Generated tool.html must include v1.6 feedback token: ${token}`);
    }

    const hapticCalls = [];
    const { ctx } = loadToolHtmlContext({}, {
        performHapticFeedbackNative: (kind) => { hapticCalls.push(kind); return true; }
    });
    if (!ctx.document.documentElement) ctx.document.documentElement = createElementStub('html');
    ctx.window.getComputedStyle = () => ({});

    // 1. Semantic haptic dispatches & debounces safely, skipping decorative ticks when motion-lite is active
    assert.equal(ctx.window.tecoHaptic('confirm'), true);
    assert.equal(ctx.window.tecoHaptic('tick'), false, 'Rapid duplicate haptic calls within 18ms must debounce cleanly');
    await new Promise(r => setTimeout(r, 25));
    ctx.document.documentElement.classList.add('motion-lite');
    assert.equal(ctx.window.tecoHaptic('tick'), false, 'Decorative tick haptic must respect motion-lite');
    assert.equal(ctx.window.tecoHaptic('reject'), true, 'Critical confirm/reject haptics still forward safely');
    ctx.document.documentElement.classList.remove('motion-lite');
    assert.deepEqual(hapticCalls, ['confirm', 'reject']);

    // 2. Flash error/success feedback sets transient CSS animation classes and cleans up automatically
    await new Promise(r => setTimeout(r, 25));
    const banner = createElementStub('div');
    ctx.window.tecoFlashFeedback(banner, 'error');
    assert.equal(banner.classList.contains('te-feedback-error'), true);
    assert.equal(hapticCalls[hapticCalls.length - 1], 'reject');
    await new Promise(r => setTimeout(r, 310));
    assert.equal(banner.classList.contains('te-feedback-error'), false);

    // 3. Stagger helper indexes up to 10 visible items smoothly and falls back to container fade above 24 items
    const smallList = createElementStub('div');
    const smallItems = Array.from({ length: 4 }, () => {
        const it = createElementStub('button');
        const props = Object.create(null);
        it.style.setProperty = (k, v) => { props[k] = v; };
        it._props = props;
        return it;
    });
    smallList.querySelectorAll = () => smallItems;
    ctx.window.tecoStaggerList(smallList, '.sm-row');
    assert.equal(smallItems[0].classList.contains('te-stagger-item'), true);
    assert.equal(smallItems[3]._props['--te-stagger-i'], '3');

    const hugeList = createElementStub('div');
    const hugeItems = Array.from({ length: 30 }, () => createElementStub('button'));
    hugeList.querySelectorAll = () => hugeItems;
    ctx.window.tecoStaggerList(hugeList, '.sm-row');
    assert.equal(hugeList.classList.contains('te-list-fade'), true);
    assert.equal(hugeItems[0].classList.contains('te-stagger-item'), false);

    // 4. motion-lite suppresses decorative flash & stagger cleanly
    ctx.document.documentElement.classList.add('motion-lite');
    const mutedBanner = createElementStub('div');
    ctx.window.tecoFlashFeedback(mutedBanner, 'success');
    assert.equal(mutedBanner.classList.contains('te-feedback-success'), false);
    const mutedList = createElementStub('div');
    const mutedItem = createElementStub('button');
    mutedList.querySelectorAll = () => [mutedItem];
    ctx.window.tecoStaggerList(mutedList, '.sm-row');
    assert.equal(mutedItem.classList.contains('te-stagger-item'), false);

    await new Promise(r => setTimeout(r, 390));
});

test('Smart Allocation promotes main entry points and fixes priority, cancelled history, saDays state, same-name isolation, and executeBatch linking', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    assert.ok(html.includes('id="nx-smart-entry"'), 'Home/Exec tab must expose Smart Allocation directly');
    assert.ok(html.includes('id="tasks-smart-entry"'), 'Tasks tab must expose Smart Allocation directly');

    const dispatchedArgs = [];
    let ctxRef;
    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_recent', name: '김민서 (대표)', userId: 'minseo_1', hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_old', name: '최유나', userId: 'yuna_old', hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_clone', name: '김민서 (부계)', userId: 'minseo_2', hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_cancel', name: '이서연', userId: 'seoyeon_c', hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_unused', name: '박지훈', userId: 'jihoon_u', hasSession: true, sessionStatus: 'VALID' }
        ]),
        aurora_accounts: JSON.stringify([
            { id: 't_existing', accountId: 'acc_recent', name: '김민서 (대표)', userId: 'minseo_1', court: '1코트', date: relDate(6), time1: '09 ~ 10', time2: '선택안함', hasSession: true }
        ]),
        aurora_retry_count: '1'
    }, {
        getServerEndpointsNative: () => JSON.stringify({
            baseUrl: 'https://dbgta.or.kr',
            saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
            scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
            autoDetect: true,
            lastDetectedEpochMs: Date.now(),
            clockSkewMs: 0,
            clockSyncEnabled: true
        }),
        fetchReservationsNative: () => {},
        sendReservationNative: (...args) => {
            dispatchedArgs.push(args);
            setTimeout(() => {
                ctxRef.onSendReservationResult(args[0], true, 200, '예약 완료');
            }, 10);
        }
    });
    ctxRef = ctx;
    const $ = id => ctx.document.getElementById(id);

    // 1. Distinct registered accountId with same cleanAccountName ('김민서 (부계)') must NOT falsely collide as existing task
    assert.equal(ctx.isAccountAlreadyInTaskList({ id: 'acc_clone', name: '김민서 (부계)', userId: 'minseo_2' }), false);
    assert.equal(ctx.isAccountAlreadyInTaskList({ id: 'acc_recent', name: '김민서 (대표)', userId: 'minseo_1' }), true);
    // Distinct prefix names without colliding IDs ('홍길' vs '홍길동') must not collide either
    assert.equal(ctx.isAccountAlreadyInTaskList({ id: 'acc_other', name: '김민', userId: 'min_short' }), false);

    // 2. Cancelled reservation ('취소') for future date must NOT mark account active or block allocation, and never bleeds to same-name accounts
    const b64Cancel = Buffer.from('<table><tr><td>2099-12-28</td><td>2코트(09 ~ 10)</td><td>취소</td></tr></table>', 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_cancel', true, b64Cancel);
    const b64Old = Buffer.from(`<table><tr><td>${relDate(-10)}</td><td>3코트(11 ~ 12)</td><td>이용완료</td></tr></table>`, 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_old', true, b64Old);
    const b64Recent = Buffer.from(`<table><tr><td>${relDate(-2)}</td><td>1코트(10 ~ 11)</td><td>이용완료</td></tr></table>`, 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_clone', true, b64Recent);
    const b64Unused = Buffer.from('<div>등록된 예약이 없습니다.</div>', 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_unused', true, b64Unused);

    const eligible7 = ctx.getEligibleAccounts(7);
    // Zero-booking accounts (acc_cancel & acc_unused) MUST beat acc_old (10d ago, registered earlier at idx 1), while 2d ago acc_clone & existing acc_recent stay excluded
    assert.deepEqual(eligible7.map(a => a.id), ['acc_cancel', 'acc_unused', 'acc_old']);

    // 3. Smart Wizard saOpen, saDays switching preserves & auto-includes newly qualifying accounts, and assigns strictly unused -> oldest -> recent
    $('sa-page').querySelectorAll = () => [];
    ctx.saOpen();
    ctx.saCourt(0); // 1코트 + 2코트
    ctx.saTimes('morning'); // ample slots
    ctx.saNext(); // Step 1 (Session selection)
    assert.equal($('sd-auto-count').textContent, '3'); // acc_cancel + acc_unused + acc_old
    ctx.saDays(0); // include acc_clone (2 days ago) too -> newly eligible account auto-selected!
    assert.equal($('sd-auto-count').textContent, '4');

    ctx.saNext(); // Step 2 (Review)
    const planHtml = $('sa-plan').innerHTML;
    const posUnused = planHtml.indexOf('박지훈');
    const posCancel = planHtml.indexOf('이서연');
    const posOld = planHtml.indexOf('최유나');
    const posClone = planHtml.indexOf('김민서 (부계)');
    assert.ok(posCancel >= 0 && posUnused >= 0 && posOld > Math.max(posCancel, posUnused) && posClone > posOld, `Expected unused/cancelled -> 10d old -> 2d recent order, got: ${planHtml}`);

    // 3b. Step 3 slot account reassignment picker swaps assigned accounts cleanly without duplicating across slots
    ctx.saSwapSlot(0);
    assert.equal($('pk-overlay').hidden, false);
    const pkRows = $('pk-content').children[0]?.children || [];
    assert.equal(pkRows.length, 4);
    const cloneOpt = pkRows.find(b => (b.children || []).some(ch => String(ch.textContent || '').includes('김민서 (부계)')));
    assert.ok(cloneOpt);
    cloneOpt.onclick();
    $('pk-apply').onclick();
    const swappedHtml = $('sa-plan').innerHTML;
    assert.ok(swappedHtml.indexOf('김민서 (부계)') < swappedHtml.indexOf('최유나'), 'Swapped account should move to slot 0 while preserving unique assignments');
    assert.equal(swappedHtml.split('박지훈').length - 1, 1);
    assert.equal(swappedHtml.split('김민서 (부계)').length - 1, 1);

    // 4. Create tasks via saNext -> verify resolved accountId matches exact profile IDs (never swapped or empty)
    ctx.saNext();
    const tasksAfter = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(tasksAfter.length, 5); // 1 existing + 4 generated
    const cloneTask = tasksAfter.find(t => t.userId === 'minseo_2');
    assert.ok(cloneTask);
    assert.equal(cloneTask.accountId, 'acc_clone');

    // 5. executeBatch must strictly preserve 'acc_clone' even though 'acc_recent' shares cleanAccountName and sits earlier in registeredAccounts
    await ctx.executeBatch([cloneTask]);
    assert.equal(cloneTask.accountId, 'acc_clone');
    assert.ok(dispatchedArgs.length >= 1 && dispatchedArgs[0][1] === 'acc_clone', `Expected native dispatch with acc_clone, got: ${JSON.stringify(dispatchedArgs)}`);
});

test('Sync and batch refresh suppress stagger/opacity flicker, coalesce reservation fetches, and route notifications to Run Center', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    // Keyframes must not drop visible lists/tabs down to opacity: 0
    assert.doesNotMatch(html, /@keyframes\s+teStaggerRow\s*\{\s*from\s*\{\s*opacity:\s*0\b/);
    assert.doesNotMatch(html, /@keyframes\s+teTabEnter\s*\{\s*from\s*\{\s*opacity:\s*\.05\b/);

    const fetchCalls = [];
    const { ctx, elementsById } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            { id: 'acc_s1', name: '최민서', userId: 'minseo_s1', hasPassword: true, hasSession: true, sessionStatus: 'VALID' },
            { id: 'acc_s2', name: '강지훈', userId: 'jihoon_s2', hasPassword: true, hasSession: true, sessionStatus: 'VALID' }
        ]),
        aurora_accounts: JSON.stringify([
            { id: 't_s1', accountId: 'acc_s1', name: '최민서', userId: 'minseo_s1', court: '1코트', date: relDate(6), time1: '09 ~ 10', time2: '선택안함', hasSession: true }
        ])
    }, {
        loginNative: (id) => { ctx.onAutoLoginResult(id, true, 'php••••99', 'uni••••88', ''); },
        fetchReservationsNative: (...args) => { fetchCalls.push(args[0]); }
    });

    // Spy tecoStaggerList calls during sync vs explicit user filter/sort
    let staggerCalls = 0;
    const origStagger = ctx.window.tecoStaggerList;
    ctx.window.tecoStaggerList = (...args) => {
        if (!ctx.window.isSyncMotionSuppressed?.()) staggerCalls++;
        return origStagger(...args);
    };

    // Calling renderRegisteredAccounts(true) when HTML is unchanged must NOT stagger/flicker
    ctx.renderRegisteredAccounts(true);
    assert.equal(staggerCalls, 0);

    // Explicitly clicking user filter/sort may stagger
    ctx.smSort();
    assert.equal(staggerCalls, 1);

    // Reservation sync callback updates list in place without triggering rv-in / stagger flicker
    staggerCalls = 0;
    const resvBox = elementsById.get('resvStatusBox');
    const b64 = Buffer.from(`<html><a href="logout.php">로그아웃</a><table><tr><td>${relDate(6)}</td><td>2코트 09 ~ 10</td></tr></table></html>`, 'utf8').toString('base64');
    ctx.onReservationFetchResult('acc_s1', true, b64);
    assert.equal(staggerCalls, 0);
    assert.equal(resvBox.classList.contains('rv-in'), false);
    assert.ok(resvBox.innerHTML.includes('09:00'));

    // Batch session refresh must fetch reservations once per account at completion (no duplicate per-login fetch storm)
    fetchCalls.length = 0;
    ctx.autoRefreshAllRegisteredAccountSessions();
    await new Promise(r => setTimeout(r, 550));
    assert.equal(staggerCalls, 0);
    assert.equal(fetchCalls.length, 2, `Expected 1 fetch per account at batch completion, got: ${JSON.stringify(fetchCalls)}`);

    // Background completion report routes cleanly to Run Center instead of removed Image Report modal
    const reportB64 = Buffer.from(JSON.stringify({
        engine: 'NATIVE',
        totalTargets: 1,
        successCount: 1,
        failCount: 0,
        items: [{ accountId: 'acc_s1', userId: 'minseo_s1', name: '김민서', court: '1코트', date: relDate(6), time1: '09 ~ 10', status: 'COMPLETED', responseMsg: '예약 성공' }]
    }), 'utf8').toString('base64');
    ctx.onBackgroundExecutionCompleted(reportB64);
    assert.equal(elementsById.get('runCenterPage').classList.contains('open'), true);
});

test('Smart Reservation Wizard enforces DBGTA rules, prevents invalid/duplicate registration, and prepares clean batch execution targets', async () => {
    const pastDate = relDate(-2);
    const futureValidDate = relDate(5);
    const dPlus9Date = relDate(9);
    const sentBookings = [];

    const reg = [
        { id: 'acc_u1', name: '김민수', userId: 'minsu1', hasSession: true, sessionStatus: 'VALID' },
        { id: 'acc_u2', name: '박서준', userId: 'seojun2', hasSession: true, sessionStatus: 'VALID' },
        { id: 'acc_u3', name: '이도현', userId: 'dohyun3', hasSession: true, sessionStatus: 'VALID' },
        { id: 'acc_partial_booked', name: '정수진', userId: 'sujin4', hasSession: true, sessionStatus: 'VALID' },
        { id: 'acc_expired', name: '만료계정', userId: 'expired5', hasSession: true, sessionStatus: 'EXPIRED' }
    ];
    const existingTasks = [
        {
            id: 't_existing_same',
            accountId: 'acc_u3',
            name: '기존작업이도현',
            userId: 'dohyun3',
            court: '1코트',
            date: futureValidDate,
            time1: '11 ~ 12',
            time2: '선택안함',
            folder: '기존그룹',
            hasSession: true,
            enabled: true
        }
    ];

    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify(reg),
        aurora_accounts: JSON.stringify(existingTasks)
    }, {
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
            sentBookings.push(args);
            setImmediate(() => ctx.onSendReservationResult(args[0], true, 200, '예약 신청 완료', 1, 1, 35, false, false, false, false));
        },
        verifyBookingOnServerNative: (reqId, accKey, date, court, t1) => {
            setImmediate(() => ctx.onBookingVerifyResult(reqId, JSON.stringify({
                status: 'CONFIRMED',
                confirmedOnServer: true,
                fetchLatencyMs: 32,
                matchedSummary: `${court} ${t1}`
            })));
        }
    });

    const $ = id => ctx.document.getElementById(id);
    $('sa-page').querySelectorAll = () => [];

    // Mark acc_partial_booked as holding 1h confirmed reservation on futureValidDate
    const resvB64 = Buffer.from(
        `<html><a href="logout.php">로그아웃</a><table><tr><td>${futureValidDate}</td><td>2코트(14 ~ 15)</td><td><a href="/m/sub01_07_02_del.php?idx=77">취소</a></td></tr></table></html>`,
        'utf8'
    ).toString('base64');
    ctx.onReservationFetchResult('acc_partial_booked', true, resvB64);

    // 1. Chronological & consecutive-priority check in calculateSmartAllocation:
    // Non-consecutive [07~08] + consecutive [09~10, 10~11] passed unsorted -> keeps 07~08 1h & pairs 09~10/10~11 consecutively,
    // while ignoring invalid out-of-hours slots (18~19).
    const consecAlloc = ctx.calculateSmartAllocation(
        futureValidDate,
        ['2코트'],
        ['10 ~ 11', '07 ~ 08', '09 ~ 10', '18 ~ 19'],
        reg.slice(0, 3),
        2
    );
    assert.equal(consecAlloc.skippedInvalidSlots, 1);
    assert.equal(consecAlloc.assignments.length, 2);
    assert.equal(consecAlloc.assignments[0].time1, '07 ~ 08');
    assert.equal(consecAlloc.assignments[0].time2, '선택안함');
    assert.equal(consecAlloc.assignments[1].time1, '09 ~ 10');
    assert.equal(consecAlloc.assignments[1].time2, '10 ~ 11');

    // 2. Open Smart Wizard & test Past Date guard (must disable #sa-next and block saJump/saNext)
    ctx.saOpen();
    $('sa-date').value = pastDate;
    ctx.saDateChanged();
    assert.equal($('sa-rule-warning').hidden, false);
    assert.ok($('sa-rule-warning').textContent.includes('지난 날짜 선택됨'));
    assert.equal($('sa-next').disabled, true);
    ctx.saJump(1); // must NOT advance while Step 0 has past date
    assert.equal($('sa-step0').hidden, false);
    ctx.saNext();
    assert.equal($('sa-step0').hidden, false);

    // 3. Test 4코트 + ONLY 07~09 (zero valid slots) guard
    $('sa-date').value = futureValidDate;
    ctx.saDateChanged();
    ctx.saCourt(3); // add 4코트
    ctx.saCourt(1); // remove default 2코트 -> ONLY 4코트 selected
    ctx.saTimes('none');
    ctx.saTime(0); // 07 ~ 08
    ctx.saTime(1); // 08 ~ 09
    assert.ok($('sa-rule-warning').textContent.includes('예약 가능한 슬롯이 없습니다'));
    assert.equal($('sa-slotcount').textContent, '0개 (제외 2)');
    assert.equal($('sa-next').disabled, true);
    ctx.saNext();
    assert.equal($('sa-step0').hidden, false);

    // 4. Test partial 4코트 07~09 auto-exclusion when 09~10 & 10~11 also selected + D+9 warning allowed
    $('sa-date').value = dPlus9Date;
    ctx.saDateChanged();
    assert.ok($('sa-rule-warning').textContent.includes('D+9 준비중'));
    $('sa-date').value = futureValidDate;
    ctx.saDateChanged();
    ctx.saTime(2); // 09 ~ 10
    ctx.saTime(3); // 10 ~ 11
    assert.ok($('sa-rule-warning').textContent.includes('4코트 07~09시'));
    assert.equal($('sa-slotcount').textContent, '2개 (제외 2)');
    assert.equal($('sa-next').disabled, false);

    // Add 3코트 with 09~10, 10~11 so we test multi-court + manual same-date conflict handling
    ctx.saCourt(2); // 4코트 + 3코트 -> 4코트 has [09~10, 10~11], 3코트 has [07~08, 08~09] & [09~10, 10~11] -> 3 jobs total
    ctx.saNext(); // -> Step 1
    assert.equal($('sa-step1').hidden, false);
    assert.equal($('sd-auto-count').textContent, '2'); // acc_u1, acc_u2 only (acc_u3 same-date task, acc_partial_booked active resv, acc_expired excluded)

    // 5. Manually check acc_u3 (which ALREADY has a task on futureValidDate) -> must block creation in Step 2!
    const directBtnsHtml = ($('sd-manual').innerHTML.match(/<button\b[\s\S]*?<\/button>/g) || []);
    const u3BtnHtml = directBtnsHtml.find(h => h.includes('dohyun3'));
    const bookedBtnHtml = directBtnsHtml.find(h => h.includes('sujin4'));
    assert.ok(u3BtnHtml && bookedBtnHtml);
    const u3Idx = Number(u3BtnHtml.match(/data-sa-idx="(\d+)"/)[1]);
    const bookedIdx = Number(bookedBtnHtml.match(/data-sa-idx="(\d+)"/)[1]);

    ctx.saManual(u3Idx, true);
    ctx.saNext(); // -> Step 2
    assert.equal($('sa-step2').hidden, false);
    assert.ok($('sa-plan').innerHTML.includes('동일일 중복 차단'), 'Expected same-date existing task conflict block');
    assert.equal($('sa-next').disabled, true);
    const beforeLen = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]').length;
    ctx.saNext(); // must refuse creation
    assert.equal(JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]').length, beforeLen);

    // Also test direct acc_partial_booked: already has 1h booked on futureValidDate + 2h job = 3h -> blocked!
    ctx.saBack(); // Step 1
    ctx.saManual(u3Idx, false);
    ctx.saManual(bookedIdx, true);
    ctx.saNext(); // Step 2
    assert.ok($('sa-plan').innerHTML.includes('2시간 초과'), 'Expected 2h/day real-booking limit violation when 1h existing + 2h planned');
    assert.equal($('sa-next').disabled, true);

    // Uncheck conflicting manual override so only clean auto-recommended acc_u1 & acc_u2 register
    ctx.saBack();
    ctx.saManual(bookedIdx, false);
    ctx.saNext(); // Step 2 clean
    assert.equal($('sa-next').disabled, false);
    assert.equal($('sa-njobs').textContent, '2'); // acc_u1 on 3코트 07~09, acc_u2 on 3코트 09~11
    assert.equal($('sa-leftcount').textContent, '2개'); // 4코트 07~08 and 08~09 listed in excluded

    // 6. Register via saNext() & verify persistence + Tasks UI + Sched Preview + txInspect + executeBatch!
    const customSaFolder = `[스마트배정] ${futureValidDate}`;
    $('sa-folder').value = customSaFolder;
    $('sa-gosched').checked = true;
    ctx.saNext();
    assert.equal($('sa-page').hidden, true);

    const savedTasks = JSON.parse(ctx.localStorage.getItem('aurora_accounts') || '[]');
    assert.equal(savedTasks.length, 3); // 1 existing + 2 created
    const created = savedTasks.filter(t => t.folder === customSaFolder);
    assert.equal(created.length, 2);
    assert.deepEqual(created.map(t => t.accountId), ['acc_u1', 'acc_u2']);
    assert.equal(created[0].court, '3코트');
    assert.equal(created[0].time1, '07 ~ 08');
    assert.equal(created[0].time2, '08 ~ 09');
    assert.equal(created[1].court, '3코트');
    assert.equal(created[1].time1, '09 ~ 10');
    assert.equal(created[1].time2, '10 ~ 11');

    // Every registered task passes preflight txInspect & validation cleanly
    created.forEach(t => {
        const errs = Array.from(ctx.getTaskValidationWarnings({ ...t, hasSession: true })).filter(w => w.level === 'error');
        assert.equal(errs.length, 0, `Expected zero error warnings for ${t.name}, got ${JSON.stringify(errs)}`);
        const inspected = ctx.window.txInspect(t);
        assert.equal(inspected.reason, '', `Expected valid txInspect for ${t.name}, got ${inspected.reason}`);
    });
    assert.ok($('schedTargetPreviewList').innerHTML.includes('3코트') && $('schedTargetPreviewList').innerHTML.includes('09 ~ 10'));
    assert.ok($('taskCardList').innerHTML.includes(customSaFolder));

    // Dispatch created smart tasks cleanly against mocked native bridge
    await ctx.executeBatch(created);
    assert.equal(sentBookings.length, 2);
    assert.deepEqual(sentBookings.map(a => [a[1], a[3], a[5], a[6], a[7]]), [
        ['acc_u1', '3코트', futureValidDate, '07 ~ 08', '08 ~ 09'],
        ['acc_u2', '3코트', futureValidDate, '09 ~ 10', '10 ~ 11']
    ]);
});

test('v1.10 State Machine: enforces all 12 canonical states, button capabilities, and rejects invalid transitions', () => {
    const { ctx } = loadToolHtmlContext();
    const sm = ctx.window.TecoTaskStateMachine;
    assert.ok(sm);
    assert.deepEqual(Array.from(sm.STATE_LIST), [
        'REGISTERED', 'QUEUED', 'PREPARING', 'VALIDATING', 'RUNNING', 'VERIFYING_RESULT',
        'SUCCEEDED', 'FAILED', 'UNVERIFIED', 'CANCELLED', 'BLOCKED', 'RECOVERY_NEEDED'
    ]);
    const expectedLabels = {
        REGISTERED: '등록 완료',
        QUEUED: '실행 대기',
        PREPARING: '준비 중',
        VALIDATING: '검증 중',
        RUNNING: '실행 중',
        VERIFYING_RESULT: '결과 확인 중',
        SUCCEEDED: '예약 성공',
        FAILED: '예약 실패',
        UNVERIFIED: '결과 확인 불가',
        CANCELLED: '사용자 취소',
        BLOCKED: '실행 차단',
        RECOVERY_NEEDED: '복구 필요'
    };
    for (const st of Array.from(sm.STATE_LIST)) {
        assert.equal(sm.getMeta(st).label, expectedLabels[st]);
    }

    // Forbidden direct jumps must all be rejected cleanly without mutating state
    const forbiddenPairs = [
        ['REGISTERED', 'RUNNING'],
        ['REGISTERED', 'SUCCEEDED'],
        ['QUEUED', 'RUNNING'],
        ['QUEUED', 'SUCCEEDED'],
        ['BLOCKED', 'RUNNING'],
        ['BLOCKED', 'QUEUED'],
        ['BLOCKED', 'SUCCEEDED'],
        ['UNVERIFIED', 'RUNNING'],
        ['UNVERIFIED', 'QUEUED'],
        ['RECOVERY_NEEDED', 'RUNNING'],
        ['RECOVERY_NEEDED', 'QUEUED'],
        ['SUCCEEDED', 'RUNNING'],
        ['SUCCEEDED', 'QUEUED'],
        ['SUCCEEDED', 'FAILED']
    ];
    for (const [fromSt, toSt] of forbiddenPairs) {
        assert.equal(sm.canTransition(fromSt, toSt), false, `Must reject invalid transition ${fromSt} -> ${toSt}`);
        const obj = { execState: fromSt };
        const res = sm.transition(obj, toSt);
        assert.equal(res.ok, false);
        assert.equal(obj.execState, fromSt);
    }

    // Valid end-to-end happy lifecycle & capability flags
    const task = { execState: 'REGISTERED' };
    assert.equal(sm.getMeta(task.execState).canEdit, true);
    assert.equal(sm.getMeta(task.execState).canExecute, true);
    assert.equal(sm.transition(task, 'QUEUED').ok, true);
    assert.equal(sm.getMeta(task.execState).canEdit, false);
    assert.equal(sm.getMeta(task.execState).canDelete, false);
    assert.equal(sm.transition(task, 'PREPARING').ok, true);
    assert.equal(sm.transition(task, 'VALIDATING').ok, true);
    assert.equal(sm.transition(task, 'RUNNING').ok, true);
    assert.equal(sm.transition(task, 'VERIFYING_RESULT').ok, true);
    assert.equal(sm.transition(task, 'SUCCEEDED').ok, true);
    assert.equal(sm.getMeta(task.execState).canExecute, false);
    assert.equal(sm.getMeta(task.execState).canEdit, true);

    // Recovery capability flags for UNVERIFIED & RECOVERY_NEEDED
    assert.equal(sm.getMeta('UNVERIFIED').canVerifyRecover, true);
    assert.equal(sm.getMeta('UNVERIFIED').canExecute, false);
    assert.equal(sm.getMeta('RECOVERY_NEEDED').canVerifyRecover, true);
    assert.equal(sm.getMeta('RECOVERY_NEEDED').canExecute, false);
});

test('v1.10 KST midnight boundaries & rule guard: UTC+9 date flips cleanly and invalid/duplicate tasks are blocked', async () => {
    const { ctx } = loadToolHtmlContext();
    // 2026-12-06 14:59:59 UTC == 2026-12-06 23:59:59 KST
    const beforeMidnight = Date.UTC(2026, 11, 6, 14, 59, 59);
    // 2026-12-06 15:00:00 UTC == 2026-12-07 00:00:00 KST
    const atMidnight = Date.UTC(2026, 11, 6, 15, 0, 0);

    assert.equal(ctx.getKstNowParts(beforeMidnight).ymd, '2026-12-06');
    assert.equal(ctx.getKstNowParts(atMidnight).ymd, '2026-12-07');
    assert.equal(ctx.diffKstDays('2026-12-06', beforeMidnight), 0);
    assert.equal(ctx.diffKstDays('2026-12-06', atMidnight), -1);
    assert.equal(ctx.calculateTargetDate('tomorrow', beforeMidnight).dateStr, '2026-12-07');
    assert.equal(ctx.calculateTargetDate('tomorrow', atMidnight).dateStr, '2026-12-08');
    // 23:59:59 KST schedule stays on 2026-12-06 at 23:59:58 KST, then moves to 2026-12-07 at 00:00:00 KST;
    // while past time 23:45:00 at 23:59:59 KST rolls forward to tomorrow (2026-12-07)
    const schedBefore = ctx.computeRawAndAdjustedScheduleTimes('23:59:59', beforeMidnight - 1000);
    const schedAfter = ctx.computeRawAndAdjustedScheduleTimes('23:59:59', atMidnight);
    const schedRollover = ctx.computeRawAndAdjustedScheduleTimes('23:45:00', beforeMidnight);
    assert.equal(ctx.getKstNowParts(schedBefore.rawTargetMs).ymd, '2026-12-06');
    assert.equal(ctx.getKstNowParts(schedAfter.rawTargetMs).ymd, '2026-12-07');
    assert.equal(ctx.getKstNowParts(schedRollover.rawTargetMs).ymd, '2026-12-07');
});

test('v1.10 Execution Integrity: separates POST_ONLY from CONFIRMED, blocks intra-batch duplicates/bad rules, and recovers safely', async () => {
    const validDate = relDate(5);
    const pastDate = relDate(-1);
    let postCount = 0;
    let verifyShouldConfirm = false;
    let verifyCount = 0;
    let ctxRef;

    const reg = [
        { id: 'acc_a', name: '테코A', userId: 'ua', hasSession: true },
        { id: 'acc_b', name: '테코B', userId: 'ub', hasSession: true }
    ];
    const tasks = [
        { id: 't_ok_post', accountId: 'acc_a', name: '테코A', userId: 'ua', court: '2코트', date: validDate, time1: '09 ~ 10', time2: '선택안함', hasSession: true },
        // Duplicate (same accountId + date) must be BLOCKED before any HTTP send
        { id: 't_dup', accountId: 'acc_a', name: '테코A중복', userId: 'ua', court: '3코트', date: validDate, time1: '10 ~ 11', time2: '선택안함', hasSession: true },
        // Court 4 07~08 forbidden rule & past date must both be BLOCKED
        { id: 't_c4', accountId: 'acc_b', name: '4코트차단', userId: 'ub', court: '4코트', date: validDate, time1: '07 ~ 08', time2: '선택안함', hasSession: true },
        { id: 't_past', accountId: 'acc_b', name: '과거일차단', userId: 'ub', court: '1코트', date: pastDate, time1: '09 ~ 10', time2: '선택안함', hasSession: true }
    ];

    const { ctx, storageMap } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(reg),
            aurora_accounts: JSON.stringify(tasks),
            aurora_retry_count: '1'
        },
        {
            // No verifyBookingOnServerNative on POST run? Wait: simulate POST 200 succeed + verify endpoint network fail (ERROR)!
            sendReservationNative: (reqId, accKey) => {
                postCount += 1;
                setImmediate(() => ctxRef.onSendReservationResult(reqId, true, 200, '예약 접수 응답', 1, 1, 20));
            },
            verifyBookingOnServerNative: (reqId) => {
                verifyCount += 1;
                setImmediate(() => {
                    if (verifyShouldConfirm) {
                        ctxRef.onBookingVerifyResult(reqId, JSON.stringify({
                            status: 'CONFIRMED',
                            confirmedOnServer: true,
                            matchedSummary: `${validDate} 2코트 09~10`,
                            message: '확인됨'
                        }));
                    } else {
                        ctxRef.onBookingVerifyResult(reqId, JSON.stringify({
                            status: 'ERROR',
                            confirmedOnServer: false,
                            message: '조회 응답 시간 초과'
                        }));
                    }
                });
            }
        }
    );
    ctxRef = ctx;

    const currentTasks = JSON.parse(storageMap.get('aurora_accounts'));
    await ctx.executeBatch(currentTasks);

    // Only t_ok_post sent POST; dup/c4/past were ALL blocked pre-dispatch!
    assert.equal(postCount, 1);
    assert.equal(verifyCount, 1);
    const report = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(report.items[0].serverVerified, 'POST_ONLY');
    assert.equal(report.items[0].executionState, 'UNVERIFIED');
    assert.equal(report.items[1].executionState, 'BLOCKED');
    assert.equal(report.items[2].executionState, 'BLOCKED');
    assert.equal(report.items[3].executionState, 'BLOCKED');

    const storedAfter = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(storedAfter[0].execState, 'UNVERIFIED');
    assert.equal(storedAfter[1].execState, 'BLOCKED');

    // Blind re-dispatch of UNVERIFIED task[0] MUST be blocked (0 additional POSTs)!
    await ctx.executeBatch([storedAfter[0]]);
    assert.equal(postCount, 1);

    // Safe server-verify recovery checks /m/sub01_07_02.html WITHOUT sending any POST and promotes UNVERIFIED -> SUCCEEDED!
    verifyShouldConfirm = true;
    const recRes = await ctx.recoverTaskViaServerVerify(0);
    assert.equal(postCount, 1);
    assert.equal(verifyCount, 2);
    assert.equal(recRes.outcome, 'SUCCEEDED');
    const storedRecovered = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(storedRecovered[0].execState, 'SUCCEEDED');
});

test('v1.10 Crash journal recovery, v1.9 migration, Keystore decryptError recovery, account delete cascade, and cache staleness work cleanly', async () => {
    const validDate = relDate(7);
    const recoveredVaultCalls = [];
    // Seed v1.9 schema + leftover active crash journal + Keystore decryptError on acc_corrupt + stale >45m reservation cache
    const { ctx, storageMap, elementsById } = loadToolHtmlContext(
        {
            aurora_schema_ver: 'v2',
            aurora_registered_accounts: JSON.stringify([
                { id: 'acc_crash', name: '크래시유저', userId: 'ucrash', hasSession: true },
                { id: 'acc_corrupt', name: '손상키유저', userId: 'ucorr', hasSession: true },
                { id: 'acc_del', name: '삭제예정', userId: 'udel', hasSession: true }
            ]),
            aurora_accounts: JSON.stringify([
                { id: 't_crash', accountId: 'acc_crash', name: '크래시작업', userId: 'ucrash', court: '1', date: validDate, time1: '09', time2: '선택안함', execState: 'RUNNING', hasSession: true },
                { id: 't_del', accountId: 'acc_del', name: '삭제연결작업', userId: 'udel', court: '2코트', date: validDate, time1: '10 ~ 11', time2: '선택안함', hasSession: true }
            ]),
            teco_active_exec_journal_v1: JSON.stringify({
                runId: 'crash_run_99',
                startedAt: '2026.12.06 08:59:58',
                taskKeys: [{ id: 't_crash', accountId: 'acc_crash', date: validDate }]
            }),
            aurora_realtime_reservations: JSON.stringify({ acc_crash: [] }),
            aurora_realtime_resv_fetched_at: JSON.stringify({ acc_crash: Date.now() - 45 * 60 * 1000 })
        },
        {
            getAllAccountCredentialStatusesNative: () => JSON.stringify({
                acc_crash: { hasPassword: true, hasSession: true, maskedSession: 'php••11', decryptError: false },
                acc_corrupt: { hasPassword: false, hasSession: false, maskedSession: '', decryptError: true, errorMessage: 'AEADBadTagException: key invalidated' },
                acc_del: { hasPassword: false, hasSession: true, maskedSession: 'php••22', decryptError: false }
            }),
            getAccountCredentialStatusNative: (id) => JSON.stringify(
                id === 'acc_corrupt'
                    ? { hasPassword: false, hasSession: false, decryptError: true, errorMessage: 'AEADBadTagException' }
                    : { hasPassword: true, hasSession: true, decryptError: false }
            ),
            recoverVaultAccountNative: (id) => { recoveredVaultCalls.push(id); return true; }
        }
    );

    // 1. v1.9 -> v1.10 schema migrated & court/time normalized ('1' -> '1코트', '09' -> '09 ~ 10') & crash task isolated to RECOVERY_NEEDED
    assert.equal(storageMap.get('aurora_schema_ver'), 'v3');
    assert.equal(storageMap.get('teco_active_exec_journal_v1'), undefined);
    const bootTasks = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(bootTasks[0].court, '1코트');
    assert.equal(bootTasks[0].time1, '09 ~ 10');
    assert.equal(bootTasks[0].execState, 'RECOVERY_NEEDED');
    const bootRep = JSON.parse(storageMap.get('aurora_last_report_data'));
    assert.equal(bootRep.recoveredFromCrash, true);
    assert.equal(ctx.window.txInspect(bootTasks[0]).reason.includes('복구 필요'), true);

    // 2. Keystore decryptError surfaced in Session Manager & resolved via recoverAccountVaultSecret
    ctx.renderRegisteredAccounts(true);
    assert.ok(elementsById.get('registeredAccountsList').innerHTML.includes('복구 필요'));
    assert.equal(ctx.recoverAccountVaultSecret('acc_corrupt'), true);
    assert.deepEqual(recoveredVaultCalls, ['acc_corrupt']);

    // 3. Smart Allocator warns about stale (>30m) reservation cache & filters out Keystore decryptError
    ctx.openSmartBookingModal();
    elementsById.get('sa-date').value = relDate(6);
    ctx.saNext(); // Step 0 -> Step 1
    assert.equal(elementsById.get('sa-freshness-pill').hidden, false);
    assert.ok(elementsById.get('sa-freshness-pill').textContent.includes('30분 이상'));
    ctx.saClose();

    // 4. Deleting account profile cascades BLOCKED state to linked tasks & clears its cached reservations
    const delProm = ctx.deleteAccountProfile(2); // acc_del
    await new Promise(r => setTimeout(r, 15));
    ctx.resolveConfirmModal(true);
    await delProm;
    const afterDelTasks = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(afterDelTasks[1].execState, 'BLOCKED');
    assert.equal(afterDelTasks[1].hasSession, false);
});

test('v1.11 Checkbox, radio, card-badge non-overlap CSS rules and centered Command logo SVG stay enforced', () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    // 1. Smart Allocator policy radio padding preserves clearance for ::before radio circle
    assert.ok(!html.includes('#sa-page .sa-policy button{padding:6px 8px!important}'));
    assert.match(html, /#sa-page \.sa-policy button\s*\{\s*position:\s*relative\s*!important;\s*padding:\s*10px 10px 10px 32px\s*!important;/);
    // 2. Work card checkbox + badge non-overlap guards
    assert.match(html, /\.work-card-top \.work-check\s*\{[^}]*flex:\s*0 0 24px\s*!important;/);
    assert.match(html, /\.work-card-top \.work-tag,\s*\.work-cardgrid \.work-tag\s*\{[^}]*max-width:\s*calc\(100% - 30px\)\s*!important;/);
    // 3. Target selector custom checkbox, bulk delete cascade, and #sa-gosched span wrap
    assert.match(html, /\.tx-item input\[type="checkbox"\]\s*\{[^}]*flex:\s*0 0 22px\s*!important;/);
    assert.ok(html.includes('<label class="sa-check"><input type="checkbox" id="sa-gosched"/><span>생성 후 실행 화면으로 이동</span></label>'));
    // 4. Centered Command icon data-URI in #hdrLogoImg (symmetric coordinates around 32,32)
    const m = html.match(/id="hdrLogoImg"[^>]*src="data:image\/svg\+xml;base64,([^"]+)"/);
    assert.ok(m, 'hdrLogoImg SVG base64 should exist');
    const svg = Buffer.from(m[1], 'base64').toString('utf8');
    assert.ok(svg.includes('M25.8,44.4 L25.8,19.6'));
    assert.ok(svg.includes('viewBox="0 0 64 64"'));
});

test('v1.12 Boot / Splash UI uses centered Command emblem across WebView and Android v31 resources', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');

    // 1. Legacy "T." SVG lettermark and hardcoded English Initializing text must be absent
    assert.ok(!html.includes('PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTciIGZpbGw9IiMxNzE3MTciLz48cGF0aCBkPSJNMTUgMTloMzR2OEgzNnYyM2gtOFYyN0gxNXoiIGZpbGw9IiNmZmYiLz48Y2lyY2xlIGN4PSI0NyIgY3k9IjQ2IiByPSI1IiBmaWxsPSIjZmZmZmZmIi8+PC9zdmc+'));
    assert.ok(!html.includes('>Initializing...<'));

    // 2. WebView #splash preserves required boot hooks + renders centered Command SVG + version pill
    const splashIdx = html.indexOf('id="splash"');
    const mainWrapIdx = html.indexOf('id="globalLoadingOverlay"');
    assert.ok(splashIdx !== -1 && mainWrapIdx > splashIdx, '#splash section must precede #globalLoadingOverlay');
    const splashSection = html.slice(splashIdx, mainWrapIdx);
    assert.ok(splashSection.includes('class="splash-emblem-svg"'));
    assert.ok(splashSection.includes('M25.8,44.4 L25.8,19.6'));
    assert.ok(splashSection.includes('id="splashBar"'));
    assert.ok(splashSection.includes('id="splashText"'));
    const gradleTxt = fs.readFileSync(path.join(REPO_ROOT, 'app', 'build.gradle.kts'), 'utf8');
    const curVerName = (gradleTxt.match(/\?:\s*"([0-9]+\.[0-9]+)"/) || [])[1] || '1.12';
    assert.ok(splashSection.includes(`id="splashVerPill">v${curVerName}<`));
    assert.ok(splashSection.includes('TECO'));

    // 3. Boot lifecycle updates staged status and dismisses splash cleanly under normal and motion-lite modes
    const { ctx: ctxNormal, elementsById: elsNormal } = loadToolHtmlContext();
    assert.equal(elsNormal.get('splashBar').style.width, '45%');
    assert.equal(elsNormal.get('splashText').textContent, '실행 엔진 · 세션 저장소 확인 중...');
    await new Promise(r => setTimeout(r, 150));
    assert.equal(elsNormal.get('splashBar').style.width, '100%');
    assert.equal(elsNormal.get('splashText').textContent, '테코 준비 완료');
    await new Promise(r => setTimeout(r, 560));
    const splashEl = elsNormal.get('splash');
    assert.ok(splashEl, '#splash element should have been accessed during dismissSplash');
    assert.equal(splashEl.classList.contains('hide'), true);
    assert.equal(splashEl.style.display, 'none');

    const { ctx: ctxLite } = loadToolHtmlContext();
    ctxLite.document.documentElement = ctxLite.document.body;
    ctxLite.document.documentElement.classList.add('motion-lite');
    const splashLiteEl = ctxLite.document.getElementById('splash');
    splashLiteEl.classList.remove('hide', 'is-leaving');
    splashLiteEl.style.display = 'flex';
    ctxLite.dismissSplash();
    assert.equal(splashLiteEl.classList.contains('hide'), true);
    assert.equal(splashLiteEl.style.display, 'none');

    // 4. Android API 31+ SplashScreen resources exist with centered ic_splash_command vector
    const resRoot = path.resolve(TOOL_HTML_PATH, '..', '..', 'res');
    const splashIconXml = fs.readFileSync(path.join(resRoot, 'drawable', 'ic_splash_command.xml'), 'utf8');
    assert.ok(splashIconXml.includes('M48.6,64.8 L48.6,43.2'));
    for (const dir of ['values-v31', 'values-night-v31']) {
        const themeXml = fs.readFileSync(path.join(resRoot, dir, 'themes.xml'), 'utf8');
        assert.ok(themeXml.includes('android:windowSplashScreenAnimatedIcon">@drawable/ic_splash_command'));
        assert.ok(themeXml.includes('android:windowSplashScreenBackground'));
    }
});

test('v1.13 Whole-app audit fixes, 4-dimension session integrity inspection, and per-session background gauge motion hold cleanly', async () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');

    // 1. Ambient per-session background gauge CSS rules and diagnostic badges exist in bundled tool.html
    assert.ok(html.includes('data-sess-key'));
    assert.ok(html.includes('var(--sess-prog, 0)'));
    assert.ok(html.includes('sessGaugeBreath'));
    assert.ok(html.includes('verifySessionIntegrityNative'));

    // 2. Same-name account isolation in onAutoLoginResult & saveAccountProfile (홍길동 uid1 vs uid2 never cross-contaminate)
    const accA = { id: 'acc_same_1', name: '홍길동', userId: 'hong_alpha', hasPassword: true, hasSession: false, maskedSession: '', sessionStatus: 'UNKNOWN' };
    const accB = { id: 'acc_same_2', name: '홍길동', userId: 'hong_beta', hasPassword: true, hasSession: false, maskedSession: '', sessionStatus: 'EXPIRED' };
    const taskB = { id: 'task_b', accountId: '', name: '홍길동', userId: 'hong_beta', court: '2코트', date: relDate(5), time1: '07 ~ 08', time2: '선택안함', hasSession: false };
    const verifiedCalls = [];
    const corruptAccounts = new Set();
    const { ctx, elementsById, storageMap } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([accA, accB]),
        aurora_accounts: JSON.stringify([taskB]),
    }, {
        verifySessionIntegrityNative: (reqId, payloadJson, probeServer) => {
            verifiedCalls.push({ reqId, items: JSON.parse(payloadJson), probeServer });
        },
        getAccountCredentialStatusNative: (id) => JSON.stringify({
            hasPassword: !corruptAccounts.has(id),
            hasSession: id === 'acc_same_1',
            hasUniqid: id === 'acc_same_1',
            updatedAtMs: Date.now() - 60000,
            maskedSession: id === 'acc_same_1' ? 'php••••11' : '',
            decryptError: corruptAccounts.has(id),
            errorMessage: corruptAccounts.has(id) ? 'Android Keystore 복호화 오류' : '',
        }),
    });

    ctx.onAutoLoginResult('acc_same_1', true, 'php••••11', 'uni••••11', '');
    const afterLoginRegs = JSON.parse(storageMap.get('aurora_registered_accounts'));
    const afterLoginTasks = JSON.parse(storageMap.get('aurora_accounts'));
    assert.equal(afterLoginRegs[0].hasSession, true);
    assert.equal(afterLoginRegs[1].hasSession, false, 'Same-name distinct userId account must NOT be contaminated');
    assert.equal(afterLoginRegs[1].sessionStatus, 'EXPIRED');
    assert.equal(afterLoginTasks[0].hasSession, false, 'Task linked to hong_beta must NOT receive hong_alpha session');

    // 3. Per-session background gauge motion tracker updates queued -> active -> stage advance -> done -> fading
    const motionAttr = ctx.window.tecoSessionProgress.attrs('acc_same_1');
    assert.ok(motionAttr.includes('data-sess-key="acc_same_1"'));
    ctx.window.tecoSessionProgress.queue('acc_same_1', 'refresh', 12);
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').phase, 'queued');
    ctx.window.onSessionRefreshStage('acc_same_1', 'CONNECTING', 32);
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').phase, 'active');
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').pct, 32);
    // Regression guard: lower pct cannot roll back higher active progress
    ctx.window.onSessionRefreshStage('acc_same_1', 'LATE', 15);
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').pct, 32);
    ctx.window.tecoSessionProgress.complete('acc_same_1', true);
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').phase, 'done');
    assert.equal(ctx.window.tecoSessionProgress.get('acc_same_1').pct, 100);

    // 4. Native session integrity diagnostic streaming handles VALID, EXPIRED, DECRYPT_ERROR, and NETWORK_ERROR accurately
    ctx.openSessionDiagnosticModal();
    assert.equal(verifiedCalls.length, 1);
    const { reqId } = verifiedCalls[0];
    ctx.onSessionIntegrityItem(reqId, JSON.stringify({
        accountId: 'acc_same_1',
        status: 'VALID',
        vaultIntact: true,
        decryptError: false,
        tokenFormatValid: true,
        hasSession: true,
        hasUniqid: true,
        hasPassword: true,
        autoReloginReady: true,
        serverVerified: true,
        staleByAge: false,
        updatedAtMs: Date.now(),
        latencyMs: 38,
        maskedSession: 'php••••11',
        score: 100,
        message: '실서버 세션 인증 정상 (38ms)'
    }));
    corruptAccounts.add('acc_same_2');
    ctx.onSessionIntegrityItem(reqId, JSON.stringify({
        accountId: 'acc_same_2',
        status: 'DECRYPT_ERROR',
        vaultIntact: false,
        decryptError: true,
        tokenFormatValid: false,
        hasSession: false,
        hasUniqid: false,
        hasPassword: false,
        autoReloginReady: false,
        serverVerified: false,
        staleByAge: false,
        updatedAtMs: 0,
        latencyMs: 0,
        maskedSession: '',
        score: 0,
        message: 'Android Keystore 복호화 오류 — 보안 볼트 복구 필요'
    }));
    ctx.onSessionIntegrityComplete(reqId, JSON.stringify({ requestId: reqId, total: 2 }));

    const diagBody = elementsById.get('sessionDiagnosticBody');
    assert.ok(diagBody.innerHTML.includes('실서버 정상 · 38ms'));
    assert.ok(diagBody.innerHTML.includes('볼트 복호화 오류'));
    assert.ok(diagBody.innerHTML.includes('data-diag-action="recover"'));
    const afterDiagRegs = JSON.parse(storageMap.get('aurora_registered_accounts'));
    assert.equal(afterDiagRegs[1].vaultDecryptError, true);

    // 5. NETWORK_ERROR is preserved honestly as offline check warning without overwriting to VALID
    ctx.openSessionDiagnosticModal();
    const { reqId: reqId2 } = verifiedCalls[1];
    ctx.onSessionIntegrityItem(reqId2, JSON.stringify({
        accountId: 'acc_same_1',
        status: 'NETWORK_ERROR',
        vaultIntact: true,
        decryptError: false,
        tokenFormatValid: true,
        hasSession: true,
        hasUniqid: true,
        hasPassword: true,
        autoReloginReady: true,
        serverVerified: false,
        staleByAge: false,
        updatedAtMs: Date.now(),
        latencyMs: 1200,
        maskedSession: 'php••••11',
        score: 55,
        message: '실서버 통신 확인 불가 · 기존 볼트 세션 보존'
    }));
    ctx.onSessionIntegrityItem(reqId2, JSON.stringify({
        accountId: 'acc_same_2',
        status: 'DECRYPT_ERROR',
        vaultIntact: false,
        decryptError: true,
        score: 0,
        message: 'Android Keystore 복호화 오류'
    }));
    ctx.onSessionIntegrityComplete(reqId2, JSON.stringify({ requestId: reqId2, total: 2 }));
    assert.ok(elementsById.get('sessionDiagnosticBody').innerHTML.includes('실서버 연결 확인 불가'));

    // 6. Execution session search filter matches userId cleanly even when account has display name
    elementsById.get('tx-s-query').value = 'hong_alpha';
    ctx.window.txRenderSessions();
    const txSessList = elementsById.get('tx-session-list').innerHTML;
    assert.ok(txSessList.includes('acc_same_1'));
    assert.ok(!txSessList.includes('acc_same_2'));
});

test('v1.15 UI polish: Run Center rounded tabs & stale live DOM cleanup, --rv fallbacks, and monochrome SVG sl-icon', () => {
    const css = fs.readFileSync(path.join(REPO_ROOT, 'frontend', 'styles.css'), 'utf8');
    const bodyHtml = fs.readFileSync(path.join(REPO_ROOT, 'frontend', 'body.html'), 'utf8');
    const ctrlJs = fs.readFileSync(path.join(REPO_ROOT, 'frontend', 'controllers.js'), 'utf8');

    assert.ok(css.includes('#runCenterPage .rc-tabs[hidden]'), 'Hidden rc-tabs must explicitly suppress display:grid');
    assert.ok(css.includes('border-radius: 10px !important;') && css.includes('border-radius: 14px !important;'),
        'Run Center pill tabs and containers should have rounded geometry');
    assert.ok(css.includes(':is(#tab-accounts, #tab-tasks)'), '--rv tokens should be scoped to accounts & tasks too');
    assert.ok(css.includes('.page-preview-grid,.rc-detail-grid)>div:last-child:nth-child(odd)'),
        'Odd-count .rc-detail-grid last cell must span full width');
    assert.ok(!bodyHtml.includes('⚡') && !bodyHtml.includes('⚙'), 'Color/raw emojis replaced with vector icons');
    assert.ok(bodyHtml.includes('<span class="material-symbols-outlined">bolt</span>'), 'Bolt icon uses vector glyph');
    assert.ok(ctrlJs.includes("swap_horiz: '"), 'Offline SVG icon map registers swap_horiz');

    const { ctx } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([{ id: 'acc_u1', name: '김민서', userId: 'm1', hasSession: true, hasPassword: true }]),
        aurora_accounts: JSON.stringify([{ id: 'job_u1', accountId: 'acc_u1', name: '김민서', court: '3코트', date: relDate(4), time1: '09 ~ 10', time2: '10 ~ 11' }]),
    });
    const rcPage = ctx.document.getElementById('runCenterPage');
    const rcContent = ctx.document.getElementById('rc-content');
    const rcTabs = ctx.document.getElementById('rc-tabs');
    rcPage.classList.add('open');
    ctx.openRunCenter('check');
    assert.equal(rcTabs.hidden, false);
    assert.ok(rcContent.innerHTML.includes('실행 전 검토'));

    // Opening item detail hides rc-tabs cleanly
    ctx.rcItem('check', 0);
    assert.equal(rcTabs.hidden, true);
    assert.ok(rcContent.innerHTML.includes('rc-detail-grid'));

    // Switching to live view while active execution is running must clear stale check/detail HTML
    ctx.window._activeExecutionRun = {
        id: 'live_test_1',
        mode: '즉시 실행',
        started: Date.now() - 1000,
        phase: 'attempt',
        items: [{ name: '김민서', status: 'running' }]
    };
    ctx.rcView('live');
    assert.equal(rcTabs.hidden, false);
    assert.equal(rcContent.innerHTML, '', 'Switching to active live monitor must clear stale prior view HTML');
});

test('v1.16 regression: Smart Allocation surfaces capacity, shortage (8 slots / 3 accounts), excess, 0-session, and conflict alerts', () => {
    const mkAcct = (id, name, uid, extra = {}) => ({
        id,
        name,
        userId: uid,
        hasPassword: true,
        hasSession: true,
        authStatus: 'VALID',
        reservationsLoaded: true,
        reservations: [],
        ...extra
    });

    // Scenario A: 8 time slots (2 courts x 4 hours = 4 pairs needed) with only 3 accounts registered
    const { ctx, elementsById } = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            mkAcct('acc_a', '박준호', 'parkjh'),
            mkAcct('acc_b', '최수진', 'choisj'),
            mkAcct('acc_c', '한동훈', 'handh')
        ])
    });
    const $ = id => elementsById.get(id);
    const futureDate = ctx.calculateTargetDate(2).dateStr;

    ctx.saOpen();
    $('sa-date').value = futureDate;
    ctx.saDateChanged();
    // Default court is 2코트 (index 1); add 3코트 (index 2) and select 4 morning/mid hours -> 8 slots (4 pairs)
    ctx.saCourt(2);
    ctx.saTimes('none');
    [2, 3, 4, 5].forEach(i => ctx.saTime(i)); // 09~10, 10~11, 11~12, 12~13 on 2코트 & 3코트

    // Step 0 capacity alert + saPolicy foot update
    assert.equal($('sa-slotcount').textContent, '8개');
    assert.equal($('sa-cond-capacity-alert').hidden, false);
    assert.match($('sa-cond-capacity-alert').textContent, /필요 세션 부족 예상/);
    assert.match($('sa-cond-capacity-alert').textContent, /세션 4개가 필요.*3개뿐/);
    assert.match($('sa-footnote').textContent, /필요 4세션/);

    // Toggling policy 1h vs 2h must immediately update footer required account count
    ctx.saPolicy(1);
    assert.match($('sa-footnote').textContent, /필요 8세션/);
    ctx.saPolicy(2);
    assert.match($('sa-footnote').textContent, /필요 4세션/);

    // Step 1: need 4, selected 3 -> need bar & shortage alert
    const stripTags = s => String(s || '').replace(/<[^>]+>/g, '');
    ctx.saNext();
    assert.equal($('sd-need-bar').hidden, false);
    assert.match(stripTags($('sd-need-bar').innerHTML), /필요 세션 4개 · 현재 3개 선택 \(8타임\)/);
    assert.match(stripTags($('sd-need-bar').innerHTML), /1개 부족/);
    assert.equal($('sa-step1-alert').hidden, false);
    assert.match($('sa-step1-alert').textContent, /세션 부족 \(3\/4개 선택\)/);
    assert.match($('sa-step1-alert').textContent, /6타임\(3건\)만 배정되고 2타임\(1건\)은 미배정/);

    // Deselect all 3 -> 0 selected guard & modal alert on saNext / saJump
    ctx.saPick(0, false);
    ctx.saPick(1, false);
    ctx.saPick(2, false);
    assert.equal($('sa-next').disabled, true);
    assert.match(stripTags($('sd-need-bar').innerHTML), /선택 필요 \(4개\)/);
    assert.match($('sa-step1-alert').textContent, /최소 1개 이상의 세션/);
    ctx.saNext();
    assert.equal($('detailNoticeTitle').textContent, '선택된 세션 없음');
    ctx.saJump(2);
    assert.equal($('detailNoticeTitle').textContent, '선택된 세션 없음');

    // Re-pick all 3 and advance to Step 2 Review
    ctx.saPickAll();
    ctx.saNext();
    assert.equal($('sa-njobs').textContent, '3');
    assert.equal($('sa-nslots').textContent, '6');
    assert.equal($('sa-nleft').textContent, '2');
    assert.equal($('sa-leftcount').textContent, '0개');
    assert.equal($('sa-review-alert').hidden, false);
    assert.match($('sa-review-alert').textContent, /세션 부족 부분 배정/);
    assert.match($('sa-review-alert').textContent, /미배정 자리: 3코트 · 11 ~ 12 \/ 12 ~ 13/);
    assert.equal($('sa-unassigned-wrap').hidden, false);
    assert.equal($('sa-unassigned-count').textContent, '1건 · 2타임');
    assert.match(stripTags($('sa-unassigned').innerHTML), /3코트 · 11 ~ 12 \/ 12 ~ 13/);

    // Confirm creation -> closes wizard synchronously and pops non-blocking partial notice
    ctx.saNext();
    assert.equal($('sa-page').hidden, true);
    assert.equal($('detailNoticeTitle').textContent, '부분 배정 완료 안내');
    assert.match($('detailNoticeText').textContent, /3개 작업\(6타임\)이/);
    assert.match($('detailNoticeText').textContent, /3코트 · 11 ~ 12 \/ 12 ~ 13/);

    // Scenario B: Excess accounts (5 selected when 2 needed) + days filter empty saPickAll alert
    const ctxBEnv = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            mkAcct('b1', '계정1', 'u1'),
            mkAcct('b2', '계정2', 'u2'),
            mkAcct('b3', '계정3', 'u3'),
            mkAcct('b4', '계정4', 'u4'),
            mkAcct('b5', '계정5', 'u5')
        ])
    });
    const ctxB = ctxBEnv.ctx;
    const $B = id => ctxBEnv.elementsById.get(id);
    ctxB.saOpen();
    $B('sa-date').value = ctxB.calculateTargetDate(3).dateStr;
    ctxB.saDateChanged();
    ctxB.saTimes('none');
    [2, 3, 4, 5].forEach(i => ctxB.saTime(i)); // 1 court x 4 hours = 2 pairs needed
    ctxB.saNext(); // Step 1 with 5 selected vs 2 needed
    assert.match(stripTags($B('sd-need-bar').innerHTML), /3개 초과/);
    assert.match($B('sa-step1-alert').textContent, /필요 수량 초과 \(5\/2개 선택\)/);
    ctxB.saNext(); // Step 2
    assert.match($B('sa-review-alert').textContent, /여유 세션 3개 미사용/);
    ctxB.saNext(); // Create
    assert.equal($B('sa-page').hidden, true);
    assert.equal($B('detailNoticeTitle').textContent, '스마트 배정 안내');
    assert.match($B('detailNoticeText').textContent, /여유 세션 미사용 · 3개/);

    // Scenario C: All usable sessions in 'direct' only (existing same-date task) + expired hard-blocked + busy guard
    const d4 = ctxB.calculateTargetDate(4).dateStr;
    const ctxCEnv = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            mkAcct('c1', '최근이용', 'c1u'),
            mkAcct('c2', '토큰만료', 'c2u', { sessionStatus: 'EXPIRED', hasPassword: false, hasSession: false })
        ]),
        aurora_accounts: JSON.stringify([
            { id: 'old_t', accountId: 'c1', name: '최근이용', userId: 'c1u', date: d4, court: '2코트', time1: '07 ~ 08', time2: '08 ~ 09', folder: 'existing' }
        ])
    });
    const ctxC = ctxCEnv.ctx;
    const $C = id => ctxCEnv.elementsById.get(id);
    ctxC.saOpen();
    $C('sa-date').value = d4;
    ctxC.saDateChanged();
    ctxC.saNext(); // Step 1: 0 auto, 1 direct blocked by same-date, 1 hard-expired
    assert.match($C('sa-step1-alert').textContent, /최소 1개 이상의 세션/);
    ctxC.saPickAll();
    assert.equal($C('detailNoticeTitle').textContent, '추천 가능 세션 없음');
    ctxC.saManual(0, true);
    assert.match($C('sa-step1-alert').textContent, /충돌 주의/);
    ctxC.saNext(); // Step 2 review blocks creation button due to same-date duplicate
    assert.equal($C('sa-next').disabled, true);
    assert.match($C('sa-review-alert').textContent, /생성 차단/);
    ctxC.saNext();
    assert.equal($C('detailNoticeTitle').textContent, '작업 생성 불가');

    // Scenario D: Zero usable sessions (expired only) surfaces empty/unusable alert & saNext busy guard
    const ctxDEnv = loadToolHtmlContext({
        aurora_registered_accounts: JSON.stringify([
            mkAcct('d1', '만료만', 'd1u', { sessionStatus: 'EXPIRED', hasPassword: false, hasSession: false })
        ])
    });
    const ctxD = ctxDEnv.ctx;
    const $D = id => ctxDEnv.elementsById.get(id);
    ctxD.saOpen();
    assert.match($D('sa-cond-capacity-alert').textContent, /배정 가능한 정상 세션이 0개입니다/);
    $D('sa-date').value = d4;
    ctxD.saDateChanged();
    ctxD.saNext();
    assert.match($D('sa-step1-alert').textContent, /배정 가능한 정상 세션이 없습니다/);

    ctxC.window._isExecutingBatch = true;
    ctxC.saNext();
    assert.equal($C('detailNoticeTitle').textContent, '실행 중 변경 불가');
});

test('v1.17 regression: session charging gauge deepens Dark/Light contrast and leading rail clarity', () => {
    const html = fs.readFileSync(TOOL_HTML_PATH, 'utf8');
    // Dark & Light active charging fills carry distinct high-contrast fill bodies with smooth leading feather
    assert.ok(html.includes('color-mix(in srgb, var(--md-primary) 27%, transparent) 84%'));
    assert.ok(html.includes('color-mix(in srgb, var(--md-primary) 24%, transparent) 84%'));
    assert.ok(html.includes('color-mix(in srgb, var(--md-success) 27%, transparent) 90%'));
    assert.ok(html.includes('color-mix(in srgb, var(--md-error) 28%, transparent) 90%'));
    assert.ok(html.includes('height: 2.5px;'));
    assert.ok(html.includes('color-mix(in srgb, var(--md-primary) 88%, transparent) 95%'));
});

test('v1.18 regression: GitHub auto-update UI handles About modal latest check, button busy reset, and banner modal opening', () => {
    const { ctx, elementsById } = loadToolHtmlContext({}, {
        getAppVersionInfoNative: () => JSON.stringify({
            versionName: '1.17',
            versionCode: 18,
            sourceMode: 'GITHUB_RELEASES',
            githubRepo: 'Jump2540/teco',
            autoCheckEnabled: true
        }),
        setAppUpdateConfigNative: () => true,
        checkForAppUpdateNative: () => {}
    });
    const $ = id => ctx.document.getElementById(id);

    // Clicking "업데이트 확인 ↗" inside About modal calls checkForAppUpdateManual() with no button arg:
    // Up-to-date manual check must pop openDetailNotice('최신 버전', ...) rather than flashing a hidden button.
    ctx.checkForAppUpdateManual();
    assert.equal($('update-status-note').textContent, '중앙 서버에서 최신 버전을 확인하는 중...');
    ctx.onAppUpdateCheckResult(JSON.stringify({
        success: true,
        hasUpdate: false,
        manual: true,
        currentVersionName: '1.17',
        currentVersionCode: 18
    }));
    assert.equal($('detailNoticeTitle').textContent, '최신 버전');
    assert.match($('detailNoticeText').textContent, /1\.17.*18/);

    // Clicking Settings button disables during check and re-enables cleanly on result
    const btn = $('btnCheckAppUpdate');
    btn.textContent = '지금 업데이트 확인';
    ctx.checkForAppUpdateManual(btn);
    assert.equal(btn.disabled, true);
    assert.equal(btn.textContent, '확인 중...');
    ctx.onAppUpdateCheckResult(JSON.stringify({
        success: true,
        hasUpdate: true,
        manual: true,
        currentVersionName: '1.17',
        currentVersionCode: 18,
        manifest: {
            versionCode: 19,
            versionName: '1.18',
            apkUrl: 'https://github.com/Jump2540/teco/releases/download/v1.18/teco-v1.18-release.apk',
            sha256: 'a'.repeat(64),
            fileSizeBytes: 2135000,
            releaseNotes: 'GitHub 자동 업데이트 수정',
            sourceLabel: 'GitHub Releases (Jump2540/teco)'
        }
    }));
    assert.equal(btn.disabled, false);
    assert.equal($('appUpdateBanner').hidden, false);
    assert.equal($('updateBannerTitle').textContent, 'TECO v1.18 업데이트 출시');
    assert.equal($('upd-new-ver').textContent, 'v1.18');
    assert.equal($('upd-new-code').textContent, 'build 19');
});

test('v1.19 regression: pre-schedule verification syncs ALL registered sessions, updates reservation caches, flags conflicts, and triggers gauge motion', () => {
    const targetDate = relDate(3);
    const otherDate = relDate(5);
    const reg = [
        { id: 'acc_t', name: '대상계정', userId: 'u_target', hasSession: true, hasPassword: true },
        { id: 'acc_other', name: '예비계정', userId: 'u_other', hasSession: false, hasPassword: true },
        { id: 'acc_bad', name: '만료계정', userId: 'u_bad', hasSession: true, hasPassword: false }
    ];
    const tasks = [
        { id: 't_1', accountId: 'acc_t', name: '대상계정', userId: 'u_target', court: '2코트', date: targetDate, time1: '08 ~ 09', time2: '09 ~ 10' }
    ];
    const snapshotCalls = [];

    const { ctx, elementsById, bridgeCalls, timeoutCallbacks } = loadToolHtmlContext(
        {
            aurora_registered_accounts: JSON.stringify(reg),
            aurora_accounts: JSON.stringify(tasks),
            aurora_bg_enabled: 'true'
        },
        {
            syncRegisteredAccountsSnapshotNative: (json) => { snapshotCalls.push(json); return true; },
            scheduleReservationNative: () => true,
            claimScheduledExecutionNative: () => false
        }
    );

    const kstTarget = new Date(Date.now() + 25000 + 9 * 3600000);
    const hh = String(kstTarget.getUTCHours()).padStart(2, '0');
    const mm = String(kstTarget.getUTCMinutes()).padStart(2, '0');
    const ss = String(kstTarget.getUTCSeconds()).padStart(2, '0');
    elementsById.get('targetTime').value = `${hh}:${mm}:${ss}`;

    ctx.toggleTimerReservation();
    assert.ok(snapshotCalls.length >= 1);
    const snapped = JSON.parse(snapshotCalls.at(-1));
    assert.equal(snapped.length, 3);
    assert.equal(bridgeCalls.filter(c => c[0] === 'preWarmSessionsAndNetworkNative').length, 1);
    assert.equal(timeoutCallbacks.at(-1).delay, 100);

    // Gauge motion must be active for BOTH target and unselected registered accounts
    assert.equal(ctx.tecoSessionProgress.get('acc_t').phase, 'active');
    assert.equal(ctx.tecoSessionProgress.get('acc_other').phase, 'active');

    ctx.onPreWarmSessionsResult(JSON.stringify({
        syncedAtEpochMs: Date.now(),
        totalAccounts: 3,
        targetCount: 1,
        validCount: 2,
        refreshedCount: 1,
        expiredCount: 1,
        decryptErrorCount: 0,
        networkErrorCount: 0,
        missingCount: 0,
        reservationSyncedCount: 2,
        items: [
            {
                accountId: 'acc_t',
                userId: 'u_target',
                name: '대상계정',
                isTarget: true,
                status: 'VALID',
                refreshed: false,
                hasSession: true,
                hasPassword: true,
                reservationsSynced: true,
                reservations: [{ date: targetDate, courtStr: '1코트(07 ~ 08)', status: '예약중', deleteUrl: null, hours: 1 }]
            },
            {
                accountId: 'acc_other',
                userId: 'u_other',
                name: '예비계정',
                isTarget: false,
                status: 'VALID',
                refreshed: true,
                hasSession: true,
                hasPassword: true,
                reservationsSynced: true,
                reservations: [{ date: otherDate, courtStr: '3코트(14 ~ 15)', status: '예약중', deleteUrl: null, hours: 1 }]
            },
            {
                accountId: 'acc_bad',
                userId: 'u_bad',
                name: '만료계정',
                isTarget: false,
                status: 'EXPIRED',
                refreshed: false,
                hasSession: true,
                hasPassword: false,
                reservationsSynced: false,
                reservations: []
            }
        ],
        conflictWarnings: [
            {
                accountId: 'acc_t',
                userId: 'u_target',
                name: '대상계정',
                date: targetDate,
                existingHours: 1,
                requestedHours: 2,
                message: `대상계정: ${targetDate} 이미 1시간 예약 존재`
            }
        ]
    }));

    const liveStatuses = JSON.parse(ctx.localStorage.getItem('aurora_live_session_status'));
    assert.equal(liveStatuses.acc_other, 'VALID');
    assert.equal(liveStatuses.acc_bad, 'EXPIRED');
    assert.equal(ctx.tecoSessionProgress.get('acc_other').phase, 'done');
    assert.equal(ctx.tecoSessionProgress.get('acc_bad').phase, 'error');

    const resvStore = JSON.parse(ctx.localStorage.getItem('aurora_realtime_reservations'));
    assert.equal(resvStore.acc_other.length, 1);
    assert.equal(resvStore.acc_other[0].date, otherDate);
    assert.equal(elementsById.get('detailNoticeTitle').textContent, '예약 실행 전 세션 · 중복 점검 알림');
    assert.match(elementsById.get('detailNoticeText').textContent, new RegExp(targetDate));
});

test('v1.19 regression: offline startup update check automatically retries once upon network recovery', () => {
    let checkCalls = [];
    const { ctx, timeoutCallbacks } = loadToolHtmlContext({}, {
        getAppVersionInfoNative: () => JSON.stringify({
            versionName: '1.19',
            versionCode: 20,
            sourceMode: 'GITHUB_RELEASES',
            githubRepo: 'Jump2540/teco',
            autoCheckEnabled: true
        }),
        getNetworkStateNative: () => JSON.stringify({ isOnline: false, transport: 'OFFLINE', summaryText: '오프라인' }),
        checkForAppUpdateNative: (manual) => { checkCalls.push(!!manual); }
    });

    const autoCheckTimer = timeoutCallbacks.filter(t => t.delay === 1200).at(-1);
    assert.ok(autoCheckTimer);

    // Simulate offline startup delay firing
    ctx.onNetworkStateChanged(JSON.stringify({ isOnline: false, transport: 'OFFLINE', summaryText: '오프라인' }));
    autoCheckTimer.fn();
    assert.equal(checkCalls.length, 0, 'Offline startup skips futile update fetch and arms retry on reconnect');

    // Network recovers -> triggers exactly one auto-update retry
    ctx.onNetworkStateChanged(JSON.stringify({ isOnline: true, transport: 'WIFI', summaryText: 'Wi-Fi 연결' }));
    assert.deepEqual(checkCalls, [false]);

    // Once update check succeeds, subsequent connectivity changes do not repeat
    ctx.onAppUpdateCheckResult(JSON.stringify({
        success: true,
        hasUpdate: false,
        manual: false,
        currentVersionName: '1.19',
        currentVersionCode: 20
    }));
    ctx.onNetworkStateChanged(JSON.stringify({ isOnline: false, transport: 'OFFLINE' }));
    ctx.onNetworkStateChanged(JSON.stringify({ isOnline: true, transport: 'CELLULAR' }));
    assert.equal(checkCalls.length, 1);
});
