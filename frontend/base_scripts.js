    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function escapeAttr(str) {
        return escapeHtml(str);
    }

    function sanitizeUrlPath(raw) {
        if (!raw) return '';
        const s = String(raw).trim();
        if (!s || s.startsWith('#') || /[\x00-\x1f\x7f]/.test(s)) return '';
        const lower = s.toLowerCase();
        if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:') || lower.startsWith('file:')) {
            return '';
        }
        return s;
    }

    const KST_OFFSET_MS = 9 * 3600 * 1000;
    const DBGTA_OPERATING_SLOTS_CANONICAL = [
        '07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11', '11 ~ 12',
        '12 ~ 13', '13 ~ 14', '14 ~ 15', '15 ~ 16', '16 ~ 17', '17 ~ 18'
    ];
    const DBGTA_VALID_COURTS_CANONICAL = ['1코트', '2코트', '3코트', '4코트'];

    function getKstNowParts(epochMs = Date.now()) {
        const d = new Date(Number(epochMs) + KST_OFFSET_MS);
        const y = d.getUTCFullYear();
        const mo = d.getUTCMonth() + 1;
        const dayNum = d.getUTCDate();
        const hh = d.getUTCHours();
        const mm = d.getUTCMinutes();
        const ss = d.getUTCSeconds();
        return {
            year: y,
            month: mo,
            day: dayNum,
            dayOfWeek: d.getUTCDay(),
            hours: hh,
            minutes: mm,
            seconds: ss,
            ymd: `${y}-${String(mo).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`,
            hms: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
        };
    }

    function formatKstTimestamp(epochMs = Date.now()) {
        const p = getKstNowParts(epochMs);
        return `${p.year}.${String(p.month).padStart(2, '0')}.${String(p.day).padStart(2, '0')} ${p.hms}`;
    }

    function parseYmdToKstEpochMs(dateStr) {
        const m = String(dateStr || '').trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        if (!m) return null;
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
        const check = new Date(Date.UTC(y, mo - 1, d));
        if (check.getUTCFullYear() !== y || (check.getUTCMonth() + 1) !== mo || check.getUTCDate() !== d) return null;
        return Date.UTC(y, mo - 1, d) - KST_OFFSET_MS;
    }

    function diffKstDays(targetYmd, refDateOrMs) {
        const targetMidMs = parseYmdToKstEpochMs(targetYmd);
        if (targetMidMs === null) return null;
        let refMidMs;
        if (refDateOrMs instanceof Date) {
            const ry = refDateOrMs.getFullYear();
            const rm = refDateOrMs.getMonth() + 1;
            const rd = refDateOrMs.getDate();
            refMidMs = Date.UTC(ry, rm - 1, rd) - KST_OFFSET_MS;
        } else {
            const refMs = typeof refDateOrMs === 'number' ? refDateOrMs : Date.now();
            const kst = getKstNowParts(refMs);
            refMidMs = parseYmdToKstEpochMs(kst.ymd);
        }
        if (refMidMs === null) return null;
        return Math.round((targetMidMs - refMidMs) / 86400000);
    }

    function normalizeTimeSlotValue(raw) {
        const s = String(raw || '').trim();
        if (!s || s === '선택안함') return s;
        const rangeMatch = s.match(/(\d{1,2})\s*(?::\d{2})?\s*[~-]\s*(\d{1,2})(?::\d{2})?/);
        if (rangeMatch) {
            return `${String(parseInt(rangeMatch[1], 10)).padStart(2, '0')} ~ ${String(parseInt(rangeMatch[2], 10)).padStart(2, '0')}`;
        }
        const singleMatch = s.match(/^(\d{1,2})(?::00|시)?$/);
        if (singleMatch) {
            const h = parseInt(singleMatch[1], 10);
            if (h >= 0 && h <= 23) {
                return `${String(h).padStart(2, '0')} ~ ${String(h + 1).padStart(2, '0')}`;
            }
        }
        return s;
    }

    function normalizeCourtValue(raw) {
        const s = String(raw || '').trim();
        const m = s.match(/^([1-4])\s*(?:코트)?$/);
        return m ? `${m[1]}코트` : s;
    }

    function normalizeDateYmdString(raw) {
        const m = String(raw || '').trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        if (!m) return String(raw || '').trim();
        return `${m[1]}-${String(parseInt(m[2], 10)).padStart(2, '0')}-${String(parseInt(m[3], 10)).padStart(2, '0')}`;
    }

    function parseLocalYmd(dateStr) {
        if (!dateStr) return null;
        const m = String(dateStr).trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        if (!m) return null;
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10) - 1;
        const d = parseInt(m[3], 10);
        const dt = new Date(y, mo, d);
        dt.setHours(0, 0, 0, 0);
        if (isNaN(dt.getTime()) || dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
        return dt;
    }

    let _uidCounter = 0;
    function nextUid(prefix = 'id') {
        _uidCounter += 1;
        return `${prefix}_${Date.now()}_${_uidCounter}`;
    }

    function sha256HexSync(asciiOrUtf8Str) {
        const bytes = new TextEncoder().encode(String(asciiOrUtf8Str || ''));
        const K = [
            0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
            0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
            0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
            0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
            0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
            0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
            0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
            0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
        ];
        let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        const bitLen = bytes.length * 8;
        const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
        const padded = new Uint8Array(paddedLen);
        padded.set(bytes);
        padded[bytes.length] = 0x80;
        const view = new DataView(padded.buffer);
        view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
        view.setUint32(paddedLen - 4, bitLen >>> 0, false);

        const W = new Int32Array(64);
        const rotr = (n, x) => (x >>> n) | (x << (32 - n));
        for (let offset = 0; offset < paddedLen; offset += 64) {
            for (let t = 0; t < 16; t++) W[t] = view.getInt32(offset + t * 4, false);
            for (let t = 16; t < 64; t++) {
                const s0 = rotr(7, W[t-15]) ^ rotr(18, W[t-15]) ^ (W[t-15] >>> 3);
                const s1 = rotr(17, W[t-2]) ^ rotr(19, W[t-2]) ^ (W[t-2] >>> 10);
                W[t] = (W[t-16] + s0 + W[t-7] + s1) | 0;
            }
            let [a,b,c,d,e,f,g,h] = H;
            for (let t = 0; t < 64; t++) {
                const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
                const ch = (e & f) ^ ((~e) & g);
                const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
                const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) | 0;
                h = g; g = f; f = e; e = (d + temp1) | 0;
                d = c; c = b; b = a; a = (temp1 + temp2) | 0;
            }
            H[0]=(H[0]+a)|0; H[1]=(H[1]+b)|0; H[2]=(H[2]+c)|0; H[3]=(H[3]+d)|0;
            H[4]=(H[4]+e)|0; H[5]=(H[5]+f)|0; H[6]=(H[6]+g)|0; H[7]=(H[7]+h)|0;
        }
        return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
    }

    function getAccountStableKey(acc) {
        if (!acc) return '';
        if (acc.id) return String(acc.id);
        if (acc.accountId) return String(acc.accountId);
        if (acc.userId) return 'uid_' + String(acc.userId).trim().toLowerCase();
        if (acc.name) return 'name_' + cleanAccountName(acc.name);
        return '';
    }

    function isSameAccountRecord(a, b) {
        if (!a || !b) return false;
        const aId = String(a.id || a.accountId || '').trim();
        const bId = String(b.id || b.accountId || '').trim();
        if (aId && bId) return aId === bId;
        const aUid = String(a.userId || '').trim().toLowerCase();
        const bUid = String(b.userId || '').trim().toLowerCase();
        if (aUid && bUid) return aUid === bUid;
        return !isGenericPlaceholderName(a.name) &&
            !isGenericPlaceholderName(b.name) &&
            String(a.name || '').trim() === String(b.name || '').trim();
    }

    function scrubSecretFieldsForStorage(obj) {
        if (!obj || typeof obj !== 'object') return obj;
        const copy = { ...obj };
        if (window.AndroidBridge && window.AndroidBridge.migrateLegacyCredentialsNative) {
            delete copy.userPw;
            delete copy.phpsessid;
            delete copy.uniqid;
            delete copy.uniq_id;
        }
        return copy;
    }

    const _nativeVaultStatusCache = Object.create(null);
    let _uiStateVersion = 1;
    function bumpUiStateVersion() {
        _uiStateVersion = (_uiStateVersion + 1) % 2147483647 || 1;
        return _uiStateVersion;
    }
    window.getUiStateVersion = () => _uiStateVersion;
    window.bumpUiStateVersion = bumpUiStateVersion;

    let _tecoSuppressSyncMotion = 0;
    function withSyncMotionSuppressed(fn) {
        _tecoSuppressSyncMotion += 1;
        try {
            return typeof fn === 'function' ? fn() : undefined;
        } finally {
            _tecoSuppressSyncMotion = Math.max(0, _tecoSuppressSyncMotion - 1);
        }
    }
    function setHtmlIfChanged(el, nextHtml) {
        if (!el) return false;
        const nextStr = String(nextHtml ?? '');
        const hasSig = !!(el.dataset && 'sig' in el.dataset);
        if (hasSig && el.dataset.sig === nextStr && (nextStr === '' || el.innerHTML)) {
            return false;
        }
        el.innerHTML = nextStr;
        if (el.dataset) el.dataset.sig = nextStr;
        return true;
    }
    window.withSyncMotionSuppressed = withSyncMotionSuppressed;
    window.setHtmlIfChanged = setHtmlIfChanged;
    window.isSyncMotionSuppressed = () => _tecoSuppressSyncMotion > 0;

    function invalidateNativeVaultStatus(accountId) {
        if (!accountId) {
            for (const k of Object.keys(_nativeVaultStatusCache)) delete _nativeVaultStatusCache[k];
            return;
        }
        delete _nativeVaultStatusCache[String(accountId)];
    }

    function applyVaultStatusObj(targetObj, st) {
        if (!targetObj || !st) return;
        targetObj.hasPassword = !!st.hasPassword;
        targetObj.hasSession = !!st.hasSession;
        if (st.hasUniqid !== undefined) targetObj.hasUniqid = !!st.hasUniqid;
        else if (targetObj.hasUniqid === undefined) targetObj.hasUniqid = !!(targetObj.uniqid && String(targetObj.uniqid).trim());
        const ts = Number(st.updatedAtMs || 0);
        if (ts > 0) targetObj.vaultUpdatedAtMs = ts;
        targetObj.maskedSession = st.maskedSession || '';
        targetObj.vaultDecryptError = !!st.decryptError;
        targetObj.vaultDecryptDetail = st.errorMessage || '';
        if (st.decryptError) {
            targetObj.sessionStatus = 'DECRYPT_ERROR';
        } else if (targetObj.sessionStatus === 'DECRYPT_ERROR') {
            targetObj.sessionStatus = targetObj.hasSession ? 'VALID' : 'UNKNOWN';
        }
    }

    /* === Per-Session Natural Background Gauge Motion Tracker (60fps rAF Easing) === */
    const _sessionMotionState = Object.create(null);
    const _sessionIntegrityStore = Object.create(null);
    let _sessionMotionRafId = 0;
    let _sessionMotionLastTs = 0;

    function normalizeMotionKey(rawKey) {
        return String(rawKey || '').trim();
    }

    function collectMatchingMotionKeys(rawKey) {
        const key = normalizeMotionKey(rawKey);
        if (!key) return [];
        const keys = new Set([key]);
        const found = findAnyAccountByIdentifier(key);
        if (found && found.acc) {
            const stable = getAccountStableKey(found.acc);
            if (stable) keys.add(stable);
            if (found.acc.id) keys.add(String(found.acc.id));
            if (found.acc.accountId) keys.add(String(found.acc.accountId));
            if (found.acc.userId) {
                const u = String(found.acc.userId).trim();
                if (u) {
                    keys.add(u);
                    keys.add('uid_' + u.toLowerCase());
                }
            }
        }
        return Array.from(keys);
    }

    function getSessionMotionEntry(accKey) {
        const keys = collectMatchingMotionKeys(accKey);
        for (const k of keys) {
            if (_sessionMotionState[k]) return _sessionMotionState[k];
        }
        return null;
    }

    function applySessionMotionToElement(el, entry) {
        if (!el) return;
        const pctVal = entry ? (entry.visualPct !== undefined ? entry.visualPct : entry.pct) : 0;
        const pct = entry ? Math.max(0, Math.min(100, Number(pctVal || 0))) : 0;
        const scaleStr = (pct / 100).toFixed(4);
        if (el.dataset) {
            if (entry && entry.phase) el.dataset.sessState = entry.phase;
            else delete el.dataset.sessState;
        }
        if (el.style?.setProperty) {
            if (entry && entry.phase) el.style.setProperty('--sess-prog', scaleStr);
            else el.style.removeProperty('--sess-prog');
        } else if (el.style) {
            el.style['--sess-prog'] = entry && entry.phase ? scaleStr : '';
        }
    }

    function syncSessionMotionDom(accKey) {
        if (typeof document?.querySelectorAll !== 'function') return;
        const keys = new Set(collectMatchingMotionKeys(accKey));
        if (!keys.size) return;
        const entry = getSessionMotionEntry(accKey);
        const nodes = document.querySelectorAll('[data-sess-key]') || [];
        nodes.forEach(el => {
            const k = el.getAttribute?.('data-sess-key') || el.dataset?.sessKey || '';
            if (k && keys.has(k)) {
                applySessionMotionToElement(el, entry);
            }
        });
    }

    function clearMotionTimers(entry) {
        if (!entry) return;
        if (entry.creepTid) { clearInterval(entry.creepTid); entry.creepTid = null; }
        if (entry.holdTid) { clearTimeout(entry.holdTid); entry.holdTid = null; }
        if (entry.fadeTid) { clearTimeout(entry.fadeTid); entry.fadeTid = null; }
    }

    function scheduleSessionEntryFade(entry) {
        if (!entry || entry.fadeScheduled) return;
        entry.fadeScheduled = true;
        const primary = entry.key;
        const keys = entry.keys || collectMatchingMotionKeys(primary);
        const holdMs = window.isTecoMotionActive?.() ? 280 : 140;
        const fadeMs = window.isTecoMotionActive?.() ? 720 : 0;
        entry.holdTid = setTimeout(() => {
            entry.holdTid = null;
            if (fadeMs > 0) {
                entry.phase = 'fading';
                syncSessionMotionDom(primary);
                entry.fadeTid = setTimeout(() => {
                    entry.fadeTid = null;
                    keys.forEach(k => { if (_sessionMotionState[k] === entry) delete _sessionMotionState[k]; });
                    syncSessionMotionDom(primary);
                }, fadeMs);
            } else {
                keys.forEach(k => { if (_sessionMotionState[k] === entry) delete _sessionMotionState[k]; });
                syncSessionMotionDom(primary);
            }
        }, holdMs);
    }

    function stepSessionMotionFrame(nowTs) {
        _sessionMotionRafId = 0;
        const dt = _sessionMotionLastTs ? Math.min(0.05, Math.max(0.004, (nowTs - _sessionMotionLastTs) / 1000)) : 0.016;
        _sessionMotionLastTs = nowTs;

        const seen = new Set();
        let needsNextFrame = false;
        const motionOn = !!window.isTecoMotionActive?.();

        for (const k of Object.keys(_sessionMotionState)) {
            const entry = _sessionMotionState[k];
            if (!entry || seen.has(entry)) continue;
            seen.add(entry);

            if (!motionOn) {
                entry.visualPct = entry.pct;
                syncSessionMotionDom(entry.key);
                if (entry.phase === 'done' || entry.phase === 'error') {
                    scheduleSessionEntryFade(entry);
                }
                continue;
            }

            if (entry.phase === 'active' && entry.autoCreep && entry.pct < 88) {
                // Smooth asymptotic advance while waiting on HTTP without sudden wall stops
                entry.pct = Math.min(88, entry.pct + (88 - entry.pct) * (1 - Math.exp(-dt * 1.45)));
            }

            const speed = (entry.phase === 'done' || entry.phase === 'error') ? 10.5
                : entry.phase === 'queued' ? 7.5 : 8.2;
            const diff = entry.pct - entry.visualPct;
            if (Math.abs(diff) > 0.12) {
                entry.visualPct += diff * (1 - Math.exp(-dt * speed));
                syncSessionMotionDom(entry.key);
                needsNextFrame = true;
            } else if (entry.visualPct !== entry.pct) {
                entry.visualPct = entry.pct;
                syncSessionMotionDom(entry.key);
            }

            if (entry.phase === 'active' && entry.autoCreep && entry.pct < 87.8) {
                needsNextFrame = true;
            }

            if ((entry.phase === 'done' || entry.phase === 'error') && entry.visualPct >= 99.4 && !entry.fadeScheduled) {
                entry.visualPct = 100;
                syncSessionMotionDom(entry.key);
                scheduleSessionEntryFade(entry);
            }
        }

        if (needsNextFrame && typeof requestAnimationFrame === 'function') {
            _sessionMotionRafId = requestAnimationFrame(stepSessionMotionFrame);
        } else {
            _sessionMotionLastTs = 0;
        }
    }

    function ensureSessionMotionLoop() {
        if (typeof requestAnimationFrame === 'function' && window.isTecoMotionActive?.()) {
            if (!_sessionMotionRafId) {
                _sessionMotionLastTs = 0;
                _sessionMotionRafId = requestAnimationFrame(stepSessionMotionFrame);
            }
        }
    }

    function setSessionMotionEntry(accKey, next) {
        const primary = normalizeMotionKey(accKey);
        if (!primary) return null;
        const prev = getSessionMotionEntry(primary);
        if (prev) clearMotionTimers(prev);
        const motionOn = !!window.isTecoMotionActive?.() && typeof requestAnimationFrame === 'function';
        const targetPct = Math.max(0, Math.min(100, Number(next.pct ?? 0)));
        const startVisual = (next.preserveVisual !== false && prev && prev.phase !== 'fading')
            ? Number(prev.visualPct ?? prev.pct ?? 0)
            : (motionOn ? 0 : targetPct);
        const keys = collectMatchingMotionKeys(primary);
        const entry = {
            key: primary,
            keys,
            phase: next.phase || 'active',
            pct: targetPct,
            visualPct: motionOn ? startVisual : targetPct,
            autoCreep: !!next.autoCreep,
            fadeScheduled: false,
            mode: next.mode || (prev?.mode || 'refresh'),
            creepTid: null,
            holdTid: null,
            fadeTid: null
        };
        keys.forEach(k => { _sessionMotionState[k] = entry; });
        syncSessionMotionDom(primary);
        ensureSessionMotionLoop();
        return entry;
    }

    function queueSessionMotion(accKey, mode = 'refresh', pct = 12) {
        return setSessionMotionEntry(accKey, { phase: 'queued', pct, mode, autoCreep: false, preserveVisual: true });
    }

    function startSessionMotion(accKey, mode = 'refresh', pct = 24, autoCreep = true) {
        const prev = getSessionMotionEntry(accKey);
        if (prev && prev.mode === 'refresh' && mode === 'sync' && (prev.phase === 'done' || prev.phase === 'fading')) {
            // Preserve seamless completion wash instead of rewinding backwards during post-auth sync
            return prev;
        }
        return setSessionMotionEntry(accKey, {
            phase: 'active',
            pct,
            mode,
            autoCreep: !!autoCreep,
            preserveVisual: true
        });
    }

    function advanceSessionMotion(accKey, pct, mode) {
        const existing = getSessionMotionEntry(accKey);
        const targetPct = Math.max(existing?.pct || 0, Math.min(94, Number(pct || 0)));
        if (!existing || existing.phase === 'done' || existing.phase === 'error' || existing.phase === 'fading') {
            return startSessionMotion(accKey, mode || 'refresh', targetPct, true);
        }
        existing.phase = 'active';
        existing.pct = targetPct;
        if (!window.isTecoMotionActive?.() || typeof requestAnimationFrame !== 'function') {
            existing.visualPct = targetPct;
            syncSessionMotionDom(accKey);
        } else {
            ensureSessionMotionLoop();
        }
        return existing;
    }

    function completeSessionMotion(accKey, ok = true) {
        const primary = normalizeMotionKey(accKey);
        if (!primary) return;
        const entry = setSessionMotionEntry(primary, {
            phase: ok ? 'done' : 'error',
            pct: 100,
            autoCreep: false,
            preserveVisual: true
        });
        if (!entry) return;
        if (!window.isTecoMotionActive?.() || typeof requestAnimationFrame !== 'function' || entry.visualPct >= 99.4) {
            entry.visualPct = 100;
            syncSessionMotionDom(primary);
            scheduleSessionEntryFade(entry);
        } else {
            ensureSessionMotionLoop();
        }
    }

    function onSessionRefreshStage(accId, stage, pct) {
        const p = Number(pct || 0);
        if (p > 0) advanceSessionMotion(accId, p, 'refresh');
    }
    window.onSessionRefreshStage = onSessionRefreshStage;
    window.tecoSessionProgress = {
        attrs: function (accKey) {
            const clean = escapeAttr(normalizeMotionKey(accKey));
            const st = getSessionMotionEntry(accKey);
            if (!st || !st.phase) return `data-sess-key="${clean}"`;
            const v = st.visualPct !== undefined ? st.visualPct : st.pct;
            const scale = (Math.max(0, Math.min(100, Number(v || 0))) / 100).toFixed(4);
            return `data-sess-key="${clean}" data-sess-state="${escapeAttr(st.phase)}" style="--sess-prog:${scale}"`;
        },
        queue: queueSessionMotion,
        start: startSessionMotion,
        advance: advanceSessionMotion,
        complete: completeSessionMotion,
        get: getSessionMotionEntry,
        sync: syncSessionMotionDom
    };

    function prefetchAllNativeVaultStatuses(accountIds) {
        if (!window.AndroidBridge?.getAllAccountCredentialStatusesNative) return;
        try {
            const uniqueIds = Array.from(new Set((accountIds || []).map(x => String(x || '').trim()).filter(Boolean)));
            if (!uniqueIds.length) return;
            const rawMap = JSON.parse(window.AndroidBridge.getAllAccountCredentialStatusesNative(JSON.stringify(uniqueIds)) || '{}');
            if (!rawMap || typeof rawMap !== 'object') return;
            for (const id of Object.keys(rawMap)) {
                _nativeVaultStatusCache[id] = rawMap[id];
            }
        } catch (_) {}
    }

    function refreshNativeVaultStatus(accountId, targetObj, forceRefresh = false) {
        if (!accountId || !targetObj) return;
        const key = String(accountId);
        if (!forceRefresh && _nativeVaultStatusCache[key]) {
            applyVaultStatusObj(targetObj, _nativeVaultStatusCache[key]);
            return;
        }
        if (window.AndroidBridge && window.AndroidBridge.getAccountCredentialStatusNative) {
            try {
                const st = JSON.parse(window.AndroidBridge.getAccountCredentialStatusNative(key));
                _nativeVaultStatusCache[key] = st;
                applyVaultStatusObj(targetObj, st);
            } catch (_) {}
        }
    }

    function recoverAccountVaultSecret(accountId) {
        const cleanId = String(accountId || '').trim();
        if (!cleanId) return false;
        let cleared = false;
        try {
            if (window.AndroidBridge && window.AndroidBridge.recoverVaultAccountNative) {
                cleared = !!window.AndroidBridge.recoverVaultAccountNative(cleanId);
            }
        } catch (_) {}
        invalidateNativeVaultStatus(cleanId);
        registeredAccounts.forEach(r => {
            if (r && (r.id === cleanId || getAccountStableKey(r) === cleanId)) {
                r.vaultDecryptError = false;
                r.vaultDecryptDetail = '';
                r.hasPassword = false;
                r.hasSession = false;
                r.maskedSession = '';
                r.sessionStatus = 'UNKNOWN';
                delete r.userPw;
                delete r.phpsessid;
                delete r.uniqid;
            }
        });
        accountsData.forEach(t => {
            if (t && (t.accountId === cleanId || getAccountStableKey(t) === cleanId)) {
                t.vaultDecryptError = false;
                t.vaultDecryptDetail = '';
                t.hasPassword = false;
                t.hasSession = false;
                t.maskedSession = '';
                if (t.execState === 'RECOVERY_NEEDED') {
                    transitionTaskExecState(t, 'REGISTERED', { reason: '보안 볼트 초기화 — 재로그인 필요' });
                }
            }
        });
        saveRegisteredAccounts();
        autoSave();
        renderRegisteredAccounts(true);
        renderCards();
        window.renderWorkBoard?.(true);
        window.syncFolioConsole?.();
        appendLog(`[AUTH] '${cleanId}' Keystore 암호화 오류를 초기화했습니다. 재인증/로그인을 진행해 주세요.`, 'system');
        showToast('보안 볼트 초기화됨', 'lock_reset', '아이디/비밀번호 또는 세션을 다시 등록하세요.', 'warn');
        return cleared || true;
    }
    window.recoverAccountVaultSecret = recoverAccountVaultSecret;

    const TASK_EXEC_STATE_META = Object.freeze({
        REGISTERED: Object.freeze({ code: 'REGISTERED', label: '등록 완료', tone: 'neutral', active: false, terminal: false, canEdit: true, canDelete: true, canExecute: true, canQueue: true, canVerifyRecover: false }),
        QUEUED: Object.freeze({ code: 'QUEUED', label: '실행 대기', tone: 'queued', active: true, terminal: false, canEdit: false, canDelete: false, canExecute: false, canQueue: false, canVerifyRecover: false }),
        PREPARING: Object.freeze({ code: 'PREPARING', label: '준비 중', tone: 'active', active: true, terminal: false, canEdit: false, canDelete: false, canExecute: false, canQueue: false, canVerifyRecover: false }),
        VALIDATING: Object.freeze({ code: 'VALIDATING', label: '검증 중', tone: 'active', active: true, terminal: false, canEdit: false, canDelete: false, canExecute: false, canQueue: false, canVerifyRecover: false }),
        RUNNING: Object.freeze({ code: 'RUNNING', label: '실행 중', tone: 'active', active: true, terminal: false, canEdit: false, canDelete: false, canExecute: false, canQueue: false, canVerifyRecover: false }),
        VERIFYING_RESULT: Object.freeze({ code: 'VERIFYING_RESULT', label: '결과 확인 중', tone: 'active', active: true, terminal: false, canEdit: false, canDelete: false, canExecute: false, canQueue: false, canVerifyRecover: false }),
        SUCCEEDED: Object.freeze({ code: 'SUCCEEDED', label: '예약 성공', tone: 'success', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: false, canQueue: false, canVerifyRecover: false }),
        FAILED: Object.freeze({ code: 'FAILED', label: '예약 실패', tone: 'danger', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: true, canQueue: true, canVerifyRecover: false }),
        UNVERIFIED: Object.freeze({ code: 'UNVERIFIED', label: '결과 확인 불가', tone: 'warn', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: false, canQueue: false, canVerifyRecover: true }),
        CANCELLED: Object.freeze({ code: 'CANCELLED', label: '사용자 취소', tone: 'neutral', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: true, canQueue: true, canVerifyRecover: false }),
        BLOCKED: Object.freeze({ code: 'BLOCKED', label: '실행 차단', tone: 'danger', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: false, canQueue: false, canVerifyRecover: false }),
        RECOVERY_NEEDED: Object.freeze({ code: 'RECOVERY_NEEDED', label: '복구 필요', tone: 'danger', active: false, terminal: true, canEdit: true, canDelete: true, canExecute: false, canQueue: false, canVerifyRecover: true })
    });
    const TASK_EXEC_STATE_LIST = Object.freeze(Object.keys(TASK_EXEC_STATE_META));
    const TASK_STATE_TRANSITIONS = Object.freeze({
        REGISTERED: Object.freeze(['REGISTERED', 'QUEUED', 'PREPARING', 'VALIDATING', 'BLOCKED', 'RECOVERY_NEEDED', 'CANCELLED']),
        QUEUED: Object.freeze(['QUEUED', 'PREPARING', 'VALIDATING', 'REGISTERED', 'CANCELLED', 'BLOCKED', 'RECOVERY_NEEDED']),
        PREPARING: Object.freeze(['PREPARING', 'VALIDATING', 'BLOCKED', 'RECOVERY_NEEDED', 'CANCELLED', 'FAILED']),
        VALIDATING: Object.freeze(['VALIDATING', 'RUNNING', 'BLOCKED', 'RECOVERY_NEEDED', 'CANCELLED', 'REGISTERED']),
        RUNNING: Object.freeze(['RUNNING', 'VERIFYING_RESULT', 'SUCCEEDED', 'FAILED', 'UNVERIFIED', 'CANCELLED', 'BLOCKED', 'RECOVERY_NEEDED']),
        VERIFYING_RESULT: Object.freeze(['VERIFYING_RESULT', 'SUCCEEDED', 'FAILED', 'UNVERIFIED', 'CANCELLED', 'RECOVERY_NEEDED', 'BLOCKED']),
        SUCCEEDED: Object.freeze(['SUCCEEDED', 'REGISTERED', 'BLOCKED', 'RECOVERY_NEEDED']),
        FAILED: Object.freeze(['FAILED', 'REGISTERED', 'QUEUED', 'PREPARING', 'VALIDATING', 'BLOCKED', 'RECOVERY_NEEDED']),
        UNVERIFIED: Object.freeze(['UNVERIFIED', 'VERIFYING_RESULT', 'SUCCEEDED', 'FAILED', 'RECOVERY_NEEDED', 'BLOCKED', 'REGISTERED']),
        CANCELLED: Object.freeze(['CANCELLED', 'REGISTERED', 'QUEUED', 'PREPARING', 'VALIDATING', 'BLOCKED', 'RECOVERY_NEEDED']),
        BLOCKED: Object.freeze(['BLOCKED', 'REGISTERED', 'VALIDATING', 'RECOVERY_NEEDED']),
        RECOVERY_NEEDED: Object.freeze(['RECOVERY_NEEDED', 'VERIFYING_RESULT', 'SUCCEEDED', 'FAILED', 'UNVERIFIED', 'REGISTERED', 'BLOCKED', 'CANCELLED'])
    });
    const ACTIVE_EXEC_JOURNAL_KEY = 'teco_active_exec_journal_v1';

    function normalizeTaskExecState(raw) {
        const up = String(raw || '').trim().toUpperCase();
        if (TASK_EXEC_STATE_META[up]) return up;
        if (up === 'DONE' || up === 'CONFIRMED' || up === 'RECOVERED') return 'SUCCEEDED';
        if (up === 'COMPLETED') return 'SUCCEEDED';
        if (up === 'POST_ONLY' || up === 'UNCONFIRMED') return 'UNVERIFIED';
        if (up === 'CANCELED') return 'CANCELLED';
        return 'REGISTERED';
    }

    function getTaskExecStateMeta(stateCode) {
        return TASK_EXEC_STATE_META[normalizeTaskExecState(stateCode)] || TASK_EXEC_STATE_META.REGISTERED;
    }

    function canTransitionTaskState(fromState, toState) {
        const fromCode = normalizeTaskExecState(fromState);
        const toCode = normalizeTaskExecState(toState);
        const allowed = TASK_STATE_TRANSITIONS[fromCode];
        return Array.isArray(allowed) && allowed.includes(toCode);
    }

    function transitionTaskExecState(task, nextState, meta = {}) {
        if (!task || typeof task !== 'object') {
            return { ok: false, reason: '유효하지 않은 작업 객체' };
        }
        const fromCode = normalizeTaskExecState(task.execState || 'REGISTERED');
        const toCode = normalizeTaskExecState(nextState);
        if (!meta.forceSystemMigration && !canTransitionTaskState(fromCode, toCode)) {
            return { ok: false, from: fromCode, to: toCode, reason: `허용되지 않은 상태 전환: ${fromCode} → ${toCode}` };
        }
        task.execState = toCode;
        task.execStateUpdatedAt = Number(meta.nowMs || Date.now());
        if (meta.reason !== undefined) task.execStateReason = String(meta.reason || '');
        else if (toCode === 'REGISTERED' || toCode === 'SUCCEEDED') task.execStateReason = '';
        if (meta.runId !== undefined) task.lastExecutionId = String(meta.runId || '');
        if (meta.serverVerified !== undefined) task.lastServerVerified = String(meta.serverVerified || '');
        return { ok: true, from: fromCode, to: toCode };
    }

    function resolveLinkedAccountForTask(task) {
        if (!task) return null;
        const accId = String(task.accountId || '').trim();
        const uidLow = String(task.userId || '').trim().toLowerCase();
        if (accId) {
            const byId = registeredAccounts.find(r => r && r.id === accId);
            if (byId) return byId;
        }
        if (uidLow) {
            const byUid = registeredAccounts.find(r => r && r.userId && r.userId.trim().toLowerCase() === uidLow);
            if (byUid) return byUid;
        }
        return null;
    }

    function validateTaskForExecution(task, batchSeenAccountDates = null, nowMs = Date.now()) {
        if (!task || typeof task !== 'object') {
            return { ok: false, state: 'BLOCKED', reason: '손상된 작업 데이터' };
        }
        const curState = normalizeTaskExecState(task.execState || 'REGISTERED');
        if (curState === 'UNVERIFIED' || curState === 'RECOVERY_NEEDED') {
            return { ok: false, state: curState, reason: curState === 'UNVERIFIED' ? '실서버 예약 확인 전 재전송 차단' : '중단 복구 확인 전 재전송 차단' };
        }
        const linkedAcc = resolveLinkedAccountForTask(task);
        if (task.vaultDecryptError || linkedAcc?.vaultDecryptError) {
            const det = task.vaultDecryptDetail || linkedAcc?.vaultDecryptDetail || 'Keystore 복호화 실패 — 재로그인/복구 필요';
            return { ok: false, state: 'RECOVERY_NEEDED', reason: det };
        }
        if (curState === 'BLOCKED' && task.execStateReason && /삭제됨/.test(task.execStateReason) && !linkedAcc && !task.hasSession && !task.phpsessid) {
            return { ok: false, state: 'BLOCKED', reason: task.execStateReason };
        }
        const normCourt = normalizeCourtValue(task.court);
        const normDate = normalizeDateYmdString(task.date);
        const normT1 = normalizeTimeSlotValue(task.time1);
        const rawT2 = String(task.time2 || '').trim();
        const hasT2 = !!rawT2 && rawT2 !== '선택안함';
        const normT2 = hasT2 ? normalizeTimeSlotValue(rawT2) : '선택안함';

        if (!DBGTA_VALID_COURTS_CANONICAL.includes(normCourt)) {
            return { ok: false, state: 'BLOCKED', reason: `유효하지 않은 코트 번호 (${task.court || '미지정'})` };
        }
        if (!normDate || !parseLocalYmd(normDate)) {
            return { ok: false, state: 'BLOCKED', reason: `올바르지 않은 예약 날짜 (${task.date || '미지정'})` };
        }
        const diffDays = diffKstDays(normDate, nowMs);
        if (diffDays === null || diffDays < 0) {
            return { ok: false, state: 'BLOCKED', reason: `지난 이용일(${normDate}) — 실행 차단` };
        }
        if (!normT1 || !DBGTA_OPERATING_SLOTS_CANONICAL.includes(normT1)) {
            return { ok: false, state: 'BLOCKED', reason: `운영시간(07~18시) 외 시간대 (${task.time1 || '미지정'})` };
        }
        if (hasT2 && !DBGTA_OPERATING_SLOTS_CANONICAL.includes(normT2)) {
            return { ok: false, state: 'BLOCKED', reason: `운영시간(07~18시) 외 추가 시간대 (${task.time2})` };
        }
        if (hasT2 && normT1 === normT2) {
            return { ok: false, state: 'BLOCKED', reason: `첫 번째 시간과 추가 시간 중복 (${normT1})` };
        }
        if (normCourt === '4코트' && (normT1 === '07 ~ 08' || normT1 === '08 ~ 09' || normT2 === '07 ~ 08' || normT2 === '08 ~ 09')) {
            return { ok: false, state: 'BLOCKED', reason: '4코트 07~09시 고정 마감 규칙 위반' };
        }
        const accKey = String(linkedAcc?.id || task.accountId || '').trim().toLowerCase()
            || (task.userId ? `uid_${String(task.userId).trim().toLowerCase()}` : '');
        const liveSt = String(
            (accKey && liveSessionStatusStore[accKey]) ||
            (task.userId && liveSessionStatusStore[task.userId]) ||
            linkedAcc?.sessionStatus || ''
        ).toUpperCase();
        const hasPw = !!(linkedAcc?.hasPassword || linkedAcc?.userPw || task.hasPassword || task.userPw);
        const hasSess = !!(linkedAcc?.hasSession || task.hasSession || (task.phpsessid && String(task.phpsessid).trim().length >= 4));
        if (liveSt === 'EXPIRED' && !hasPw) {
            return { ok: false, state: 'BLOCKED', reason: '세션 만료(자동 재로그인 비밀번호 없음)' };
        }
        if (registeredAccounts.length > 0 && !linkedAcc && !hasSess && !hasPw) {
            return { ok: false, state: 'BLOCKED', reason: '연결된 계정 프로필 삭제 또는 인증 정보 없음' };
        }
        if (batchSeenAccountDates && accKey) {
            const dupKey = `${accKey}|${normDate}`;
            if (batchSeenAccountDates.has(dupKey)) {
                return { ok: false, state: 'BLOCKED', reason: `동일 계정(${task.name || accKey}) · 동일 날짜(${normDate}) 배치 내 중복 실행 차단` };
            }
            batchSeenAccountDates.add(dupKey);
        }
        return {
            ok: true,
            state: 'VALIDATING',
            normalized: { court: normCourt, date: normDate, time1: normT1, time2: normT2 },
            accKey
        };
    }

    function resolveReportItemExecState(it, batchCancelled = false) {
        if (!it || typeof it !== 'object') return 'FAILED';
        const explicit = String(it.executionState || '').trim().toUpperCase();
        if (TASK_EXEC_STATE_META[explicit]) return explicit;
        const rawSt = String(it.status || '').trim().toUpperCase();
        const sv = String(it.serverVerified || '').trim().toUpperCase();
        if (rawSt === 'RECOVERY_NEEDED' || sv === 'RECOVERY_NEEDED') return 'RECOVERY_NEEDED';
        if (rawSt === 'BLOCKED' || sv === 'BLOCKED') return 'BLOCKED';
        if (sv === 'CONFIRMED' || sv === 'RECOVERED') return 'SUCCEEDED';
        if (sv === 'UNVERIFIED' || sv === 'POST_ONLY') return 'UNVERIFIED';
        if (sv === 'UNCONFIRMED') return 'FAILED';
        if (rawSt === 'CANCELLED' || sv === 'CANCELLED' || (batchCancelled && rawSt !== 'COMPLETED')) return 'CANCELLED';
        if (rawSt === 'COMPLETED') return 'SUCCEEDED';
        return 'FAILED';
    }

    function writeActiveExecJournal(runId, targets) {
        try {
            const payload = {
                runId: String(runId || nextUid('jrun')),
                startedAtMs: Date.now(),
                startedAt: formatKstTimestamp(Date.now()),
                taskKeys: (targets || []).map(t => ({
                    id: t.id || '',
                    accountId: t.accountId || '',
                    userId: t.userId || '',
                    name: t.name || '',
                    date: t.date || '',
                    court: t.court || '',
                    time1: t.time1 || '',
                    time2: t.time2 || '선택안함'
                }))
            };
            localStorage.setItem(ACTIVE_EXEC_JOURNAL_KEY, JSON.stringify(payload));
        } catch (_) {}
    }

    function clearActiveExecJournal(runId = null) {
        try {
            if (!runId) {
                localStorage.removeItem(ACTIVE_EXEC_JOURNAL_KEY);
                return;
            }
            const raw = localStorage.getItem(ACTIVE_EXEC_JOURNAL_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.runId === runId) {
                localStorage.removeItem(ACTIVE_EXEC_JOURNAL_KEY);
            }
        } catch (_) {
            try { localStorage.removeItem(ACTIVE_EXEC_JOURNAL_KEY); } catch (__) {}
        }
    }

    window.TecoTaskStateMachine = {
        STATES: TASK_EXEC_STATE_META,
        STATE_LIST: TASK_EXEC_STATE_LIST,
        TRANSITIONS: TASK_STATE_TRANSITIONS,
        normalizeState: normalizeTaskExecState,
        getMeta: getTaskExecStateMeta,
        canTransition: canTransitionTaskState,
        transition: transitionTaskExecState,
        validateForExecution: validateTaskForExecution,
        resolveReportItemState: resolveReportItemExecState
    };

    const _recoveredStorageKeys = [];

    function _cloneFallbackValue(fallback) {
        if (Array.isArray(fallback)) return fallback.slice();
        if (fallback && typeof fallback === 'object') return { ...fallback };
        return fallback;
    }

    function safeReadStorageJson(key, fallback, expectedType = 'any') {
        let raw = null;
        try {
            raw = localStorage.getItem(key);
        } catch (_) {
            return _cloneFallbackValue(fallback);
        }
        if (raw === null || raw === undefined || raw === '') {
            return _cloneFallbackValue(fallback);
        }
        try {
            const parsed = JSON.parse(raw);
            if (expectedType === 'object_array') {
                if (!Array.isArray(parsed)) throw new Error('Expected array');
                return parsed.filter(item => item && typeof item === 'object' && !Array.isArray(item));
            }
            if (expectedType === 'string_array') {
                if (!Array.isArray(parsed)) throw new Error('Expected string array');
                return parsed.filter(item => typeof item === 'string' && item.trim().length > 0);
            }
            if (expectedType === 'array') {
                if (!Array.isArray(parsed)) throw new Error('Expected array');
                return parsed;
            }
            if (expectedType === 'object') {
                if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Expected object');
                return parsed;
            }
            return parsed === undefined ? _cloneFallbackValue(fallback) : parsed;
        } catch (_) {
            if (!_recoveredStorageKeys.includes(key)) _recoveredStorageKeys.push(key);
            try { localStorage.setItem(`${key}__corrupt_bak`, String(raw).slice(0, 16384)); } catch (__) {}
            const safeVal = _cloneFallbackValue(fallback);
            try { localStorage.setItem(key, JSON.stringify(safeVal)); } catch (__) {}
            return safeVal;
        }
    }

    function safeSetStorageJson(key, value) {
        let serialized;
        try {
            serialized = JSON.stringify(value);
        } catch (serErr) {
            return false;
        }
        try {
            localStorage.setItem(key, serialized);
            return true;
        } catch (_) {
            // Reclaim non-critical cache storage before retrying core data writes
            try {
                if (key !== 'aurora_realtime_reservations') {
                    localStorage.removeItem('aurora_realtime_reservations');
                }
                if (key !== 'teco_log_history_sessions' && Array.isArray(logSessionsHistory) && logSessionsHistory.length > 5) {
                    logSessionsHistory = logSessionsHistory.slice(0, 5);
                    localStorage.setItem('teco_log_history_sessions', JSON.stringify(logSessionsHistory));
                }
                localStorage.setItem(key, serialized);
                return true;
            } catch (__) {
                return false;
            }
        }
    }
    window.safeReadStorageJson = safeReadStorageJson;
    window.safeSetStorageJson = safeSetStorageJson;

    function safeParseIntStorage(key, fallback, minVal, maxVal) {
        try {
            const raw = localStorage.getItem(key);
            if (raw === null || raw === undefined || raw === '') return fallback;
            const n = parseInt(raw, 10);
            if (!Number.isFinite(n)) return fallback;
            return Math.min(maxVal, Math.max(minVal, n));
        } catch (_) {
            return fallback;
        }
    }

    let accountsData = safeReadStorageJson('aurora_accounts', [], 'object_array');
    let customFolders = safeReadStorageJson('aurora_custom_folders', ['기본 그룹'], 'string_array');
    if (customFolders.length === 0) customFolders = ['기본 그룹'];
    let _resvFetchedAtStore = safeReadStorageJson('aurora_realtime_resv_fetched_at', {}, 'object');
    let isTimerWaiting = false;
    let scheduledTargetTime = null;
    let editIndex = -1;
    let moveTargetIndex = -1;
    let schedTarget = localStorage.getItem('aurora_sched_target') === 'sel' ? 'sel' : 'all';
    let retryCount = safeParseIntStorage('aurora_retry_count', 3, 1, 20);
    let currentSelectedAccountIndex = safeParseIntStorage('aurora_resv_selected_acc_idx', -2, -2, 10000); // Persisted chip selection
    let allReservationsCache = {};
    // Cache version migration: Purge corrupted legacy reservation cache from previous builds
    const RESV_CACHE_VER = 'v7.3_clean';
    if (localStorage.getItem('aurora_resv_cache_ver') !== RESV_CACHE_VER) {
        localStorage.removeItem('aurora_realtime_reservations');
        localStorage.setItem('aurora_resv_cache_ver', RESV_CACHE_VER);
    }
    let realtimeReservationsStore = safeReadStorageJson('aurora_realtime_reservations', {}, 'object');
    let liveSessionStatusStore = safeReadStorageJson('aurora_live_session_status', {}, 'object');
    let registeredAccounts = safeReadStorageJson('aurora_registered_accounts', [], 'object_array');
    let accountProfileEditIndex = -1;
    let collapsedFolders = safeReadStorageJson('aurora_collapsed_folders', [], 'string_array');
    let warned10s = false, warned5s = false;

    /* ==========================================================================
       SERVER CONFIGURATION & REAL-TIME AUTO-DETECTION ENGINE
       ========================================================================== */
    const DEFAULT_SERVER_CONFIG = {
        baseUrl: 'https://dbgta.or.kr',
        saveUrl: 'https://dbgta.or.kr/m/sub01_07_01_save.php',
        scheduleUrl: 'https://dbgta.or.kr/m/sub01_07_01.html',
        autoDetect: true,
        lastDetectedTime: '',
        lastDetectedEpochMs: 0,
        lastLatencyMs: 0,
        clockSkewMs: 0,
        clockSyncEnabled: true,
        clockUncertaintyMs: 500
    };

    let serverConfig = { ...DEFAULT_SERVER_CONFIG };

    function isServerEndpointFresh(maxAgeMs = 600000) {
        const ts = Number(serverConfig.lastDetectedEpochMs) || 0;
        if (ts <= 0) return false;
        const age = Date.now() - ts;
        return age >= 0 && age <= maxAgeMs;
    }

    function computeClockAdjustedTargetMs(serverTargetMs) {
        if (!serverConfig.clockSyncEnabled) return serverTargetMs;
        const skew = Number(serverConfig.clockSkewMs) || 0;
        const abs = Math.abs(skew);
        if (abs < 100 || abs > 60000) return serverTargetMs;
        return serverTargetMs - skew;
    }

    function setClockSyncMode(enabled) {
        serverConfig.clockSyncEnabled = !!enabled;
        localStorage.setItem('aurora_clock_sync_enabled', serverConfig.clockSyncEnabled ? 'true' : 'false');
        if (window.AndroidBridge && window.AndroidBridge.setClockSyncEnabledNative) {
            window.AndroidBridge.setClockSyncEnabledNative(serverConfig.clockSyncEnabled);
        }
        saveServerConfigState();
        updateServerConfigUI();
    }

    function loadServerConfig() {
        try {
            if (window.AndroidBridge && window.AndroidBridge.getServerEndpointsNative) {
                const nativeStr = window.AndroidBridge.getServerEndpointsNative();
                if (nativeStr && nativeStr.length > 2) {
                    const parsed = JSON.parse(nativeStr);
                    if (parsed.saveUrl) serverConfig.saveUrl = parsed.saveUrl;
                    if (parsed.scheduleUrl) serverConfig.scheduleUrl = parsed.scheduleUrl;
                    if (parsed.baseUrl) serverConfig.baseUrl = parsed.baseUrl;
                    if (parsed.autoDetect !== undefined) serverConfig.autoDetect = !!parsed.autoDetect;
                    if (parsed.lastDetectedTime) serverConfig.lastDetectedTime = parsed.lastDetectedTime;
                    if (parsed.lastDetectedEpochMs !== undefined) serverConfig.lastDetectedEpochMs = Number(parsed.lastDetectedEpochMs) || 0;
                    if (parsed.clockSkewMs !== undefined) serverConfig.clockSkewMs = Number(parsed.clockSkewMs) || 0;
                    if (parsed.clockSyncEnabled !== undefined) serverConfig.clockSyncEnabled = !!parsed.clockSyncEnabled;
                }
            } else {
                const localSaved = localStorage.getItem('aurora_server_config');
                if (localSaved) {
                    serverConfig = { ...DEFAULT_SERVER_CONFIG, ...JSON.parse(localSaved) };
                }
            }
        } catch (e) {
            console.error('Error loading server config:', e);
        }
        updateServerConfigUI();
    }

    function saveServerConfigState() {
        try {
            safeSetStorageJson('aurora_server_config', serverConfig);
            bumpUiStateVersion();
            if (window.AndroidBridge && window.AndroidBridge.setServerEndpointsNative) {
                window.AndroidBridge.setServerEndpointsNative(
                    serverConfig.saveUrl,
                    serverConfig.scheduleUrl,
                    serverConfig.baseUrl,
                    serverConfig.autoDetect
                );
            }
        } catch (e) {
            console.error('Error saving server config:', e);
        }
        updateServerConfigUI();
    }

    function updateServerConfigUI() {
        const dashHost = document.getElementById('dash-server-host');
        if (dashHost) {
            try {
                const u = new URL(serverConfig.baseUrl);
                dashHost.textContent = u.hostname || 'dbgta.or.kr';
            } catch(e) {
                dashHost.textContent = serverConfig.baseUrl.replace(/^https?:\/\//, '').split('/')[0] || 'dbgta.or.kr';
            }
        }

        const dashEndpoint = document.getElementById('dash-server-endpoint');
        if (dashEndpoint) {
            try {
                const u = new URL(serverConfig.saveUrl);
                dashEndpoint.textContent = u.pathname || '/m/sub01_07_01_save.php';
            } catch(e) {
                dashEndpoint.textContent = serverConfig.saveUrl.replace(/^https?:\/\/[^\/]+/, '') || '/m/sub01_07_01_save.php';
            }
        }

        const modeTag = document.getElementById('dash-server-mode-tag');
        if (modeTag) {
            if (serverConfig.autoDetect) {
                modeTag.textContent = '● 자동 감지 ON';
                modeTag.style.background = 'rgba(11,87,208,0.14)';
                modeTag.style.color = 'var(--md-primary)';
            } else {
                modeTag.textContent = '○ 수동 고정 모드';
                modeTag.style.background = 'rgba(100,116,139,0.14)';
                modeTag.style.color = 'var(--md-on-surface-variant)';
            }
        }

        const schedTarget = document.getElementById('sched-server-target');
        if (schedTarget) {
            schedTarget.textContent = serverConfig.saveUrl;
        }

        const baseInput = document.getElementById('serverBaseUrlInput');
        const saveInput = document.getElementById('serverSaveUrlInput');
        const schedInput = document.getElementById('serverScheduleUrlInput');
        if (baseInput) baseInput.value = serverConfig.baseUrl;
        if (saveInput) saveInput.value = serverConfig.saveUrl;
        if (schedInput) schedInput.value = serverConfig.scheduleUrl;

        const toggleBtn = document.getElementById('btnToggleAutoDetect');
        if (toggleBtn) {
            if (serverConfig.autoDetect) {
                toggleBtn.textContent = '● ON';
                toggleBtn.style.color = '#059669';
                toggleBtn.style.background = 'rgba(16,185,129,0.12)';
            } else {
                toggleBtn.textContent = '○ OFF';
                toggleBtn.style.color = 'var(--md-on-surface-variant)';
                toggleBtn.style.background = 'var(--md-surface-container-high)';
            }
        }

        const timeEl = document.getElementById('serverDetectTime');
        if (timeEl) timeEl.textContent = serverConfig.lastDetectedTime || '기록 없음';

        const latEl = document.getElementById('serverDetectLatency');
        if (latEl) {
            if (serverConfig.lastLatencyMs > 0) {
                latEl.textContent = `${serverConfig.lastLatencyMs}ms`;
                latEl.style.color = serverConfig.lastLatencyMs < 100 ? 'var(--contrast-success)' : 'var(--md-on-surface)';
            } else {
                latEl.textContent = '- ms';
            }
        }

        const csOn = document.getElementById('clock-sync-on');
        const csOff = document.getElementById('clock-sync-off');
        if (csOn) csOn.classList.toggle('selected', !!serverConfig.clockSyncEnabled);
        if (csOff) csOff.classList.toggle('selected', !serverConfig.clockSyncEnabled);

        const csStatus = document.getElementById('sched-clock-sync-status') || document.getElementById('dash-clock-sync-val');
        if (csStatus) {
            if (!serverConfig.clockSyncEnabled) {
                csStatus.textContent = '기기 로컬 시계 직접 사용 (보정 끔)';
            } else {
                const skew = Number(serverConfig.clockSkewMs) || 0;
                const unc = Number(serverConfig.clockUncertaintyMs) || 500;
                const sign = skew >= 0 ? '+' : '';
                if (serverConfig.lastLatencyMs > 0 || skew !== 0) {
                    csStatus.textContent = `서버 Date 경계 기준 ${sign}${skew}ms (±${unc}ms)`;
                } else {
                    csStatus.textContent = 'Date 경계 정밀 시계 보정 대기';
                }
            }
        }
        window.syncSettings?.();
        window.syncFolioConsole?.();
    }

    window.isTecoMotionActive = function() {
        if (document.documentElement?.classList?.contains('motion-lite')) return false;
        try {
            if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
        } catch (_) {}
        return typeof window.getComputedStyle === 'function';
    };
    window._tecoAnimDelay = function(ms = 210) {
        return window.isTecoMotionActive() ? ms : 0;
    };
    window._lastHapticAt = 0;
    window.tecoHaptic = function(kind = 'tap') {
        const norm = String(kind || 'tap').toLowerCase();
        if (norm === 'tick' && !window.isTecoMotionActive?.()) return false;
        const now = Date.now();
        if (now - (window._lastHapticAt || 0) < 18) return false;
        window._lastHapticAt = now;
        try {
            if (window.AndroidBridge && window.AndroidBridge.performHapticFeedbackNative) {
                return !!window.AndroidBridge.performHapticFeedbackNative(norm);
            }
        } catch (_) {}
        return false;
    };
    window.tecoFlashFeedback = function(el, kind = 'error') {
        if (!el || !el.classList) return;
        const norm = kind === 'success' ? 'success' : 'error';
        window.tecoHaptic?.(norm === 'success' ? 'confirm' : 'reject');
        if (!window.isTecoMotionActive?.()) return;
        const cls = norm === 'success' ? 'te-feedback-success' : 'te-feedback-error';
        clearTimeout(el._teFeedbackTid);
        el.classList.remove('te-feedback-success', 'te-feedback-error');
        void el.offsetWidth;
        el.classList.add(cls);
        el._teFeedbackTid = setTimeout(() => {
            el.classList?.remove(cls);
        }, norm === 'success' ? 420 : 280);
    };
    window._safeModalOpen = function(modal) {
        if (!modal) return;
        clearTimeout(modal._closeTid);
        delete modal.dataset.closing;
        if (modal.style && modal.style.zIndex) modal.style.zIndex = '';
        const sheet = modal.querySelector?.('.modal-sheet');
        if (sheet) sheet.classList.remove('te-morph-full');
        modal.style.display = 'flex';
        void modal.offsetHeight;
        modal.classList.add('open');
    };
    window._safeModalClose = function(modal, delayMs = 220, afterClose) {
        if (!modal) return;
        const active = document.activeElement;
        if (active && typeof active.blur === 'function' && typeof modal.contains === 'function' && modal.contains(active)) {
            try { active.blur(); } catch (_) {}
        }
        clearTimeout(modal._closeTid);
        modal.dataset.closing = '1';
        modal.classList.remove('open');
        const effectiveDelay = window.isTecoMotionActive() ? delayMs : Math.min(delayMs, 16);
        modal._closeTid = setTimeout(() => {
            delete modal.dataset.closing;
            if (!modal.classList.contains('open')) {
                modal.style.display = 'none';
                if (modal.style && modal.style.zIndex) modal.style.zIndex = '';
            }
            if (typeof afterClose === 'function') afterClose();
        }, effectiveDelay);
    };
    let _inputModalResolve = null;
    window.showInputModal = function(title, desc, initialValue = '', placeholder = '이름 입력', okLabel = '저장') {
        return new Promise(resolve => {
            if (_inputModalResolve) {
                const prev = _inputModalResolve;
                _inputModalResolve = null;
                prev(null);
            }
            _inputModalResolve = resolve;
            const tEl = document.getElementById('inputModalTitle');
            const dEl = document.getElementById('inputModalDesc');
            const fEl = document.getElementById('inputModalField');
            const okEl = document.getElementById('inputModalOkBtn');
            const m = document.getElementById('inputModal');
            if (tEl) tEl.textContent = title || '입력';
            if (dEl) dEl.textContent = desc || '';
            if (fEl) {
                fEl.value = initialValue || '';
                fEl.placeholder = placeholder || '이름 입력';
            }
            if (okEl) okEl.textContent = okLabel || '확인';
            window._safeModalOpen(m);
            setTimeout(() => {
                if (fEl) {
                    fEl.focus();
                    try { fEl.setSelectionRange(fEl.value.length, fEl.value.length); } catch (_) {}
                }
            }, 40);
        });
    };
    window.resolveInputModal = function(val) {
        const m = document.getElementById('inputModal');
        window._safeModalClose(m, 220);
        if (_inputModalResolve) {
            const r = _inputModalResolve;
            _inputModalResolve = null;
            r(val);
        }
    };
    window.submitInputModal = function() {
        const val = document.getElementById('inputModalField')?.value ?? '';
        window.resolveInputModal(val);
    };

    function openServerConfigModal() {
        const modal = document.getElementById('serverConfigModal');
        if (!modal) return;
        updateServerConfigUI();
        window._safeModalOpen(modal);
    }

    function closeServerConfigModal() {
        const modal = document.getElementById('serverConfigModal');
        if (!modal) return;
        window._safeModalClose(modal, 240);
        window._restoreExecOptionsChild?.('serverConfigModal');
    }

    function handleServerConfigOverlay(e) {
        if (e.target.id === 'serverConfigModal') closeServerConfigModal();
    }

    function toggleServerAutoDetect() {
        serverConfig.autoDetect = !serverConfig.autoDetect;
        saveServerConfigState();
        showToast('자동 감지 설정', 'tune', serverConfig.autoDetect ? '예약 전 실시간 주소 자동 탐지가 활성화되었습니다.' : '수동 고정 모드로 전환되었습니다.', 'info');
        appendLog(`[SERVER] 실시간 서버 주소 자동 감지: ${serverConfig.autoDetect ? '활성화 (ON)' : '비활성화 (OFF)'}`, 'info');
    }

    function saveManualServerConfig() {
        const baseInput = document.getElementById('serverBaseUrlInput');
        const saveInput = document.getElementById('serverSaveUrlInput');
        const schedInput = document.getElementById('serverScheduleUrlInput');

        const baseUrl = (baseInput ? baseInput.value : '').trim();
        const saveUrl = (saveInput ? saveInput.value : '').trim();
        const schedUrl = (schedInput ? schedInput.value : '').trim();

        if (!baseUrl || !saveUrl || !schedUrl) {
            const msgEl = document.getElementById('serverDetectMessage');
            if (msgEl) msgEl.textContent = '도메인, 예약 전송 주소, 예약 페이지 주소를 모두 입력하세요.';
            window.openDetailNotice?.('입력 오류', '도메인과 예약 전송 주소를 모두 입력해주세요.');
            return;
        }

        serverConfig.baseUrl = baseUrl;
        serverConfig.saveUrl = saveUrl;
        serverConfig.scheduleUrl = schedUrl;

        saveServerConfigState();
        showToast('서버 설정 저장 완료', 'check_circle', '변경된 서버 주소가 앱과 백그라운드에 적용되었습니다.', 'success');
        appendLog(`[SERVER] 서버 주소 수동 저장 완료: ${saveUrl}`, 'success');
        closeServerConfigModal();
    }

    function resetServerConfigToDefault() {
        serverConfig = { ...DEFAULT_SERVER_CONFIG };
        saveServerConfigState();
        showToast('기본값 복원', 'restart_alt', '서버 주소 설정이 기본값으로 복원되었습니다.', 'info');
        appendLog('[SERVER] 서버 주소 설정 기본값(dbgta.or.kr) 복원 완료', 'info');
    }

    let _detectInFlightPromise = null;
    let _lastAutoDetectFailAt = 0;
    let _lastAutoPingAt = 0;

    function runServerAutoDetection(showToastMsg = true) {
        if (_detectInFlightPromise) return _detectInFlightPromise;
        if (!showToastMsg && _lastAutoDetectFailAt > 0 && (Date.now() - _lastAutoDetectFailAt) < 15000) {
            return Promise.resolve();
        }
        const run = (async () => {
        const btn = document.getElementById('btnAutoDetectServer');
        const badge = document.getElementById('serverDetectStatusBadge');
        const msgEl = document.getElementById('serverDetectMessage');
        const latencyEl = document.getElementById('serverDetectLatency');
        const timeEl = document.getElementById('serverDetectTime');

        if (btn) btn.disabled = true;
        if (badge) {
            badge.textContent = '탐지 중...';
            badge.style.background = 'rgba(11,87,208,0.14)';
            badge.style.color = 'var(--md-primary)';
        }
        if (msgEl) msgEl.textContent = '협회 캘린더 페이지를 분석하여 활성 폼 액션을 실시간 스캔 중입니다...';

        appendLog('[SERVER] 실시간 예약 서버 엔드포인트 자동 탐지 시작...', 'system');

        let result = null;
        try {
            if (window.AndroidBridge && window.AndroidBridge.detectServerEndpointsNative) {
                try {
                    const resJson = window.AndroidBridge.detectServerEndpointsNative(serverConfig.baseUrl);
                    result = JSON.parse(resJson);
                } catch (e) {
                    result = { success: false, message: e.message };
                }
            } else {
                await new Promise(r => setTimeout(r, showToastMsg ? 350 : 120));
                result = {
                    success: true,
                    baseUrl: serverConfig.baseUrl,
                    saveUrl: `${serverConfig.baseUrl}/m/sub01_07_01_save.php`,
                    scheduleUrl: `${serverConfig.baseUrl}/m/sub01_07_01.html`,
                    latencyMs: 38,
                    responseCode: 200,
                    detectedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
                    message: '실시간 예약 서버 주소 감지 성공 (38ms)'
                };
            }
        } finally {
            if (btn) btn.disabled = false;
        }

        if (result && result.success) {
            serverConfig.baseUrl = result.baseUrl || serverConfig.baseUrl;
            serverConfig.saveUrl = result.saveUrl || serverConfig.saveUrl;
            serverConfig.scheduleUrl = result.scheduleUrl || serverConfig.scheduleUrl;
            serverConfig.lastLatencyMs = result.latencyMs || 0;
            serverConfig.lastDetectedTime = result.detectedAt || new Date().toLocaleTimeString();
            serverConfig.lastDetectedEpochMs = Date.now();

            saveServerConfigState();

            if (badge) {
                badge.textContent = `정상 감지 (HTTP ${result.responseCode || 200})`;
                badge.style.background = 'rgba(16,185,129,0.14)';
                badge.style.color = '#059669';
            }
            if (msgEl) msgEl.textContent = `최신 활성 주소 확인됨: ${serverConfig.saveUrl}`;
            if (latencyEl) latencyEl.textContent = `${serverConfig.lastLatencyMs}ms`;
            if (timeEl) timeEl.textContent = serverConfig.lastDetectedTime;

            if (showToastMsg) {
                showToast('주소 탐지 완료', 'check_circle', `서버 엔드포인트가 확인되었습니다 (${serverConfig.lastLatencyMs}ms)`, 'success');
            }
            appendLog(`[SERVER] 자동 탐지 완료: ${serverConfig.saveUrl} (${serverConfig.lastLatencyMs}ms)`, 'success');
        } else {
            _lastAutoDetectFailAt = Date.now();
            if (badge) {
                badge.textContent = '탐지 실패';
                badge.style.background = 'rgba(239,68,68,0.14)';
                badge.style.color = '#dc2626';
            }
            if (msgEl) msgEl.textContent = result?.message || '서버 연결에 실패하였습니다. 네트워크 또는 도메인을 확인해주세요.';

            if (showToastMsg) {
                showToast('탐지 실패', 'error', result?.message || '서버 주소 감지에 실패했습니다.', 'error');
            }
            appendLog(`[SERVER] 자동 탐지 실패: ${result?.message || '네트워크 오류'}`, 'error');
        }
        })();
        _detectInFlightPromise = run;
        Promise.resolve(run).finally(() => {
            if (_detectInFlightPromise === run) _detectInFlightPromise = null;
        });
        return run;
    }

    function getReservationSaveUrl() {
        return (serverConfig && serverConfig.saveUrl) ? serverConfig.saveUrl : DEFAULT_SERVER_CONFIG.saveUrl;
    }

    function getReservationScheduleUrl() {
        return (serverConfig && serverConfig.scheduleUrl) ? serverConfig.scheduleUrl : DEFAULT_SERVER_CONFIG.scheduleUrl;
    }

    function getReservationBaseUrl() {
        return (serverConfig && serverConfig.baseUrl) ? serverConfig.baseUrl : DEFAULT_SERVER_CONFIG.baseUrl;
    }

    // Auto-migration: Import distinct physical accounts from existing tasks if registeredAccounts is empty
    if (registeredAccounts.length === 0 && accountsData.length > 0) {
        const accMap = {};
        accountsData.forEach(a => {
            const key = a.userId || a.name;
            if (!accMap[key]) {
                accMap[key] = {
                    id: a.accountId || nextUid('acc'),
                    name: a.name || '기본 계정',
                    userId: a.userId || '',
                    userPw: a.userPw || '',
                    phpsessid: a.phpsessid || '',
                    uniqid: a.uniqid || '',
                    sessionStatus: 'UNKNOWN'
                };
            }
        });
        registeredAccounts = Object.values(accMap);
    }

    function reconcileTaskStatesOnStartup(isNativeRunning = false) {
        let dirty = false;
        let recoveredReport = null;
        try {
            const rawJ = localStorage.getItem(ACTIVE_EXEC_JOURNAL_KEY);
            if (rawJ) {
                let journal = null;
                try { journal = JSON.parse(rawJ); } catch (_) {}
                if (!isNativeRunning && !window._isExecutingBatch) {
                    localStorage.removeItem(ACTIVE_EXEC_JOURNAL_KEY);
                    const jKeys = Array.isArray(journal?.taskKeys) ? journal.taskKeys : [];
                    const affectedItems = [];
                    accountsData.forEach(t => {
                        const matchJournal = jKeys.some(jk =>
                            (jk.id && t.id && jk.id === t.id) ||
                            (jk.accountId && t.accountId === jk.accountId && (!jk.date || jk.date === t.date))
                        );
                        const cur = normalizeTaskExecState(t.execState);
                        const wasMidRun = ['PREPARING', 'VALIDATING', 'RUNNING', 'VERIFYING_RESULT'].includes(cur);
                        if (matchJournal || wasMidRun) {
                            transitionTaskExecState(t, 'RECOVERY_NEEDED', {
                                reason: '실행 도중 앱 비정상 종료 감지 — 실서버 예약 확인 필요',
                                forceSystemMigration: true
                            });
                            dirty = true;
                            affectedItems.push({
                                id: t.id || '',
                                accountId: t.accountId || '',
                                userId: t.userId || '',
                                name: t.name || '작업',
                                date: t.date || '',
                                court: t.court || '',
                                time1: t.time1 || '',
                                time2: t.time2 || '선택안함',
                                status: 'RECOVERY_NEEDED',
                                serverVerified: 'RECOVERY_NEEDED',
                                executionState: 'RECOVERY_NEEDED',
                                responseMsg: '실행 도중 앱 종료 감지 — 실서버 예약 확인 후 복구 필요'
                            });
                        }
                    });
                    if (affectedItems.length > 0) {
                        recoveredReport = {
                            runId: journal?.runId || nextUid('rec'),
                            needsRecovery: true,
                            recoveredFromCrash: true,
                            executedAt: new Date().toISOString(),
                            formattedTime: formatKstTimestamp(Date.now()),
                            totalTargets: affectedItems.length,
                            successCount: 0,
                            failCount: affectedItems.length,
                            confirmedCount: 0,
                            recoveredCount: 0,
                            unconfirmedCount: 0,
                            items: affectedItems,
                            error: '이전 예약 실행 도중 앱이 종료되었습니다. 중복 예약을 막기 위해 자동 재전송하지 않았습니다.'
                        };
                        lastExecutionReportData = recoveredReport;
                        safeSetStorageJson('aurora_last_report_data', recoveredReport);
                        appendLog(`[RECOVERY] 이전 실행(${journal?.startedAt || '직전'}) 중단 감지 → ${affectedItems.length}건 '복구 필요' 상태로 격리되었습니다.`, 'error');
                    }
                }
            }
        } catch (_) {}

        if (!isNativeRunning && !window._isExecutingBatch) {
            accountsData.forEach(t => {
                const cur = normalizeTaskExecState(t.execState);
                if (['PREPARING', 'VALIDATING', 'RUNNING', 'VERIFYING_RESULT'].includes(cur)) {
                    transitionTaskExecState(t, 'RECOVERY_NEEDED', {
                        reason: '이전 실행 미종료 상태 — 실서버 확인 필요',
                        forceSystemMigration: true
                    });
                    dirty = true;
                } else if (cur === 'QUEUED' && !isTimerWaiting) {
                    transitionTaskExecState(t, 'REGISTERED', { reason: '대기 타이머 해제됨' });
                    dirty = true;
                }
            });
        }
        if (dirty) {
            safeSetStorageJson('aurora_accounts', accountsData);
        }
        return recoveredReport;
    }
    window.reconcileTaskStatesOnStartup = reconcileTaskStatesOnStartup;

    function normalizeAndRepairLoadedState() {
        const folderSet = new Set(customFolders.filter(f => typeof f === 'string' && f.trim()).map(f => f.trim()));
        folderSet.add('기본 그룹');
        if (!Array.isArray(registeredAccounts)) registeredAccounts = [];
        registeredAccounts = registeredAccounts
            .filter(r => r && typeof r === 'object' && !Array.isArray(r))
            .map((r, idx) => ({
                ...r,
                id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : (r.userId ? `uid_${String(r.userId).trim()}` : nextUid(`acc${idx}`)),
                name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : '기본 계정',
                userId: typeof r.userId === 'string' ? r.userId.trim().slice(0, 80) : '',
                sessionStatus: typeof r.sessionStatus === 'string' ? r.sessionStatus : 'UNKNOWN'
            }));
        if (!Array.isArray(accountsData)) accountsData = [];
        accountsData = accountsData
            .filter(t => t && typeof t === 'object' && !Array.isArray(t))
            .map((t, idx) => {
                const folderName = (typeof t.folder === 'string' && t.folder.trim()) ? t.folder.trim() : '기본 그룹';
                folderSet.add(folderName);
                const cleanCourt = normalizeCourtValue(typeof t.court === 'string' ? t.court : '2코트') || '2코트';
                const cleanDate = typeof t.date === 'string' ? (parseLocalYmd(t.date) ? normalizeDateYmdString(t.date) : t.date.trim()) : '';
                const cleanT1 = typeof t.time1 === 'string' ? (normalizeTimeSlotValue(t.time1) || '07 ~ 08') : '07 ~ 08';
                const rawT2 = typeof t.time2 === 'string' ? t.time2.trim() : '선택안함';
                const cleanT2 = (!rawT2 || rawT2 === '선택안함') ? '선택안함' : normalizeTimeSlotValue(rawT2);
                const cleanState = normalizeTaskExecState(t.execState || (t.lastStatus === 'RECOVERY_NEEDED' ? 'RECOVERY_NEEDED' : 'REGISTERED'));
                return {
                    ...t,
                    id: t.id || nextUid(`task_${idx}`),
                    name: typeof t.name === 'string' && t.name.trim() ? t.name.trim().slice(0, 80) : '예약 작업',
                    court: cleanCourt,
                    date: cleanDate,
                    time1: cleanT1,
                    time2: cleanT2,
                    folder: folderName,
                    enabled: t.enabled !== false,
                    fallbacks: Array.isArray(t.fallbacks) ? t.fallbacks.filter(f => f && typeof f === 'object') : [],
                    execState: cleanState,
                    execStateReason: typeof t.execStateReason === 'string' ? t.execStateReason : ''
                };
            });
        customFolders = Array.from(folderSet);
        reconcileTaskStatesOnStartup(false);
        localStorage.setItem('aurora_schema_ver', 'v3');
    }

    function syncAllCredentialsToNativeVault() {
        normalizeAndRepairLoadedState();
        const regById = new Map();
        const regByUid = new Map();
        const regByCleanName = new Map();
        registeredAccounts.forEach((acc, idx) => {
            if (!acc.id) acc.id = acc.userId ? `uid_${acc.userId.trim()}` : nextUid(`acc${idx}`);
            if (acc.id && !regById.has(acc.id)) regById.set(acc.id, acc);
            const uidLow = (acc.userId || '').trim().toLowerCase();
            if (uidLow && !regByUid.has(uidLow)) regByUid.set(uidLow, acc);
            if (!isGenericPlaceholderName(acc.name)) {
                const cn = cleanAccountName(acc.name);
                if (cn && !regByCleanName.has(cn)) regByCleanName.set(cn, acc);
            }
        });
        accountsData.forEach((t, idx) => {
            const uidLow = (t.userId || '').trim().toLowerCase();
            const cn = !isGenericPlaceholderName(t.name) ? cleanAccountName(t.name) : '';
            const m = (t.accountId && regById.get(t.accountId))
                || (uidLow && regByUid.get(uidLow))
                || (cn && regByCleanName.get(cn))
                || null;
            if (m && m.id) {
                t.accountId = m.id;
                if (!t.userId && m.userId) t.userId = m.userId;
            } else if (!t.accountId) {
                t.accountId = t.userId ? `uid_${t.userId.trim()}` : nextUid(`taskacc${idx}`);
            }
        });
        if (window.AndroidBridge && window.AndroidBridge.migrateLegacyCredentialsNative) {
            try {
                const origRegCount = registeredAccounts.length;
                const origTaskCount = accountsData.length;
                const migReg = JSON.parse(
                    window.AndroidBridge.migrateLegacyCredentialsNative(JSON.stringify(registeredAccounts)) || '[]'
                );
                const migTasks = JSON.parse(
                    window.AndroidBridge.migrateLegacyCredentialsNative(JSON.stringify(accountsData)) || '[]'
                );
                if (Array.isArray(migReg) && (origRegCount === 0 || migReg.length > 0)) {
                    registeredAccounts = migReg;
                }
                if (Array.isArray(migTasks) && (origTaskCount === 0 || migTasks.length > 0)) {
                    accountsData = migTasks.map(t => ({ ...t, accountId: t.accountId || t.id }));
                }
                safeSetStorageJson('aurora_registered_accounts', registeredAccounts);
                safeSetStorageJson('aurora_accounts', accountsData);
            } catch (e) {
                console.error('Vault migration failed:', e);
            }
        }
        invalidateNativeVaultStatus();
        prefetchAllNativeVaultStatuses(registeredAccounts.map(a => a && a.id));
        syncRegisteredAccountsSnapshotToNative();
    }

    function getRegisteredAccountsSnapshotJson() {
        const list = (Array.isArray(registeredAccounts) ? registeredAccounts : []).map(a => ({
            id: a?.id || '',
            accountId: a?.id || '',
            name: a?.name || '',
            userId: a?.userId || '',
            hasPassword: !!(a?.hasPassword || a?.userPw),
            hasSession: !!(a?.hasSession || a?.phpsessid),
            vaultDecryptError: !!a?.vaultDecryptError
        }));
        return JSON.stringify(list);
    }

    function syncRegisteredAccountsSnapshotToNative() {
        if (window.AndroidBridge && window.AndroidBridge.syncRegisteredAccountsSnapshotNative) {
            try {
                window.AndroidBridge.syncRegisteredAccountsSnapshotNative(getRegisteredAccountsSnapshotJson());
            } catch (_) {}
        }
    }

    function saveRegisteredAccounts() {
        const cleaned = registeredAccounts.map(scrubSecretFieldsForStorage);
        safeSetStorageJson('aurora_registered_accounts', cleaned);
        syncRegisteredAccountsSnapshotToNative();
        bumpUiStateVersion();
    }

    function findRegisteredAccount(idOrIdx) {
        if (typeof idOrIdx === 'number' && registeredAccounts[idOrIdx]) {
            return { acc: registeredAccounts[idOrIdx], idx: idOrIdx };
        }
        const s = String(idOrIdx);
        const byKey = registeredAccounts.findIndex(r => r.id === s || getAccountStableKey(r) === s);
        if (byKey >= 0) return { acc: registeredAccounts[byKey], idx: byKey };
        if (/^\d+$/.test(s)) {
            const n = parseInt(s, 10);
            if (registeredAccounts[n]) return { acc: registeredAccounts[n], idx: n };
        }
        return null;
    }

    function findAnyAccountByIdentifier(identifier) {
        const s = String(identifier || '');
        const reg = findRegisteredAccount(s);
        if (reg) return { ...reg, source: 'registered' };
        const tIdx = accountsData.findIndex((t, i) => t.accountId === s || t.id === s || getAccountStableKey(t) === s || String(i) === s);
        if (tIdx >= 0) return { acc: accountsData[tIdx], idx: tIdx, source: 'tasks' };
        return null;
    }

    function isGenericPlaceholderName(str) {
        if (!str) return true;
        const s = str.trim().toLowerCase();
        return s === '새 예약 작업' || s === '새 예약' || s === '새 작업' || s === '새 계정' || s === '기본 계정' || s === '스마트 배정 작업' || s === '스마트배정작업' || s === '스마트 배정' || s === '자동배정';
    }

    function cleanAccountName(str) {
        return (str || '').replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/[\s_\-]/g, '').toLowerCase();
    }

    function isAccountNameUniqueInList(name) {
        const clean = String(name || '').trim().toLowerCase();
        if (!clean || isGenericPlaceholderName(clean)) return false;
        const source = (registeredAccounts && registeredAccounts.length > 0) ? registeredAccounts : accountsData;
        let matches = 0;
        for (let i = 0; i < source.length; i++) {
            if (String(source[i]?.name || '').trim().toLowerCase() === clean) {
                matches++;
                if (matches > 1) return false;
            }
        }
        return true;
    }

    function isReservationCancelled(r) {
        if (!r) return true;
        const st = String(r.status || '').trim();
        return !r.deleteUrl && st.includes('취소');
    }

    function getUniqueBaseAccounts() {
        const source = (registeredAccounts && registeredAccounts.length > 0) ? registeredAccounts : accountsData;
        const usingRegistered = !!(registeredAccounts && registeredAccounts.length > 0);
        const map = new Map();
        source.forEach((a, idx) => {
            if (!a || typeof a !== 'object') return;
            const resolvedAccId = usingRegistered ? String(a.id || a.accountId || '').trim() : String(a.accountId || '').trim();
            const uid = String(a.userId || '').trim().toLowerCase();
            const php = String(a.phpsessid || '').trim();
            const uniq = String(a.uniqid || '').trim();
            const key = resolvedAccId
                ? `id_${resolvedAccId}`
                : (uid ? `uid_${uid}` : (php ? `php_${php}_${uniq}` : `row_${idx}_${String(a.name || '').trim().toLowerCase()}`));
            if (!map.has(key)) {
                const copy = { ...a };
                if (resolvedAccId && !copy.accountId) copy.accountId = resolvedAccId;
                refreshNativeVaultStatus(resolvedAccId || getAccountStableKey(copy), copy);
                map.set(key, copy);
            }
        });
        return Array.from(map.values());
    }

    function isAccountAlreadyInTaskList(acc, excludeFolder = null, excludeTaskIdx = -1) {
        if (!accountsData || accountsData.length === 0 || !acc) return false;
        const accUserId = (acc.userId || '').trim().toLowerCase();
        const accName = (acc.name || '').trim().toLowerCase();
        const accCleanName = cleanAccountName(acc.name);
        const accPhp = (acc.phpsessid || '').trim();
        const accUniq = (acc.uniqid || '').trim();
        const accAccountId = (acc.accountId || acc.id || '').trim();
        const isAccGeneric = isGenericPlaceholderName(acc.name);

        return accountsData.some((t, tIdx) => {
            if (!t) return false;
            if (excludeTaskIdx >= 0 && tIdx === excludeTaskIdx) return false;
            if (excludeFolder && t.folder && t.folder === excludeFolder) return false;

            const tUserId = (t.userId || '').trim().toLowerCase();
            const tName = (t.name || '').trim().toLowerCase();
            const tCleanName = cleanAccountName(t.name);
            const tPhp = (t.phpsessid || '').trim();
            const tUniq = (t.uniqid || '').trim();
            const tAccountId = (t.accountId || '').trim();
            const isTGeneric = isGenericPlaceholderName(t.name);

            // 1. 고유 계정 ID (accountId / vault id) 일치 여부
            if (accAccountId && tAccountId && accAccountId === tAccountId) return true;
            if (!tAccountId && accAccountId && t.id && accAccountId === String(t.id).trim()) return true;

            // 2. 아이디(userId) 일치 여부
            if (accUserId && tUserId && accUserId === tUserId) return true;

            // 3. 세션 쿠키 쌍 또는 PHPSESSID 토큰 일치 여부
            if (accPhp && accUniq && tPhp && tUniq && accPhp === tPhp && accUniq === tUniq) return true;
            if (accPhp && tPhp && accPhp.length >= 10 && accPhp === tPhp) return true;

            // 서로 다른 등록 accountId / userId / 세션 토큰이 확인된 경우 이름 유사도 오탐 차단
            const distinctAccountIds = Boolean(accAccountId && tAccountId && accAccountId !== tAccountId);
            const distinctUserIds = Boolean(accUserId && tUserId && accUserId !== tUserId);
            const distinctCookies = Boolean(!accUserId && !tUserId && accPhp && tPhp && accPhp.length >= 10 && tPhp.length >= 10 && accPhp !== tPhp);
            if (distinctAccountIds || distinctUserIds || distinctCookies) return false;

            // 4. 레거시(계정 ID 미연결) 항목에 한해 아이디/정확한 이름 비교 허용
            if (accUserId && accUserId.length >= 4 && !tUserId && (tName === accUserId || tCleanName === accUserId)) return true;
            if (tUserId && tUserId.length >= 4 && !accUserId && (accName === tUserId || accCleanName === tUserId)) return true;

            if (!isAccGeneric && !isTGeneric) {
                if (accName && tName && accName === tName) return true;
                if (accCleanName && tCleanName && accCleanName.length >= 2 && accCleanName === tCleanName) return true;
            }

            return false;
        });
    }

    /* === Wave & Gradient Ripple Effect === */
    function triggerWaveAnimation(btn) {
        if (!btn || document.documentElement?.classList?.contains('motion-lite')) return;
        const prevRaf = Number(btn.dataset.waveRaf || 0);
        if (prevRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(prevRaf);
        const prevTid = Number(btn.dataset.waveTid || 0);
        if (prevTid) clearTimeout(prevTid);
        btn.classList.remove('wave-active', 'gradient-flash');
        const applyClasses = () => {
            delete btn.dataset.waveRaf;
            btn.classList.add('wave-active', 'gradient-flash');
            btn.dataset.waveTid = String(setTimeout(() => {
                btn.classList.remove('wave-active', 'gradient-flash');
                delete btn.dataset.waveTid;
            }, 900));
        };
        if (typeof requestAnimationFrame === 'function') {
            btn.dataset.waveRaf = String(requestAnimationFrame(applyClasses));
        } else {
            applyClasses();
        }
    }

    /* === Non-Blocking Status Sink & Inline Controls Feedback (Zero Viewport Overlap) === */
    let toastTimer = null;
    window.closeDetailNotice = function() {
        const dlg = document.getElementById('detailNotice');
        if (!dlg) return;
        clearTimeout(dlg._closeTid);
        const finish = () => {
            delete dlg.dataset.closing;
            try {
                if (dlg.close && dlg.open) dlg.close();
                else dlg.removeAttribute?.('open');
            } catch (_) {
                dlg.removeAttribute?.('open');
            }
            dlg.open = false;
        };
        if (!window.isTecoMotionActive?.()) {
            finish();
            return;
        }
        dlg.dataset.closing = '1';
        dlg._closeTid = setTimeout(finish, 165);
    };
    window.openDetailNotice = function(title, text) {
        const dlg = document.getElementById('detailNotice');
        const tEl = document.getElementById('detailNoticeTitle');
        const pEl = document.getElementById('detailNoticeText');
        if (!dlg) return;
        clearTimeout(dlg._closeTid);
        delete dlg.dataset.closing;
        if (tEl) tEl.textContent = title || '확인 필요';
        if (pEl) {
            pEl.textContent = text || '';
            pEl.hidden = !text;
        }
        if (!dlg.dataset.boundBackdrop && typeof dlg.addEventListener === 'function') {
            dlg.dataset.boundBackdrop = '1';
            dlg.addEventListener('click', (ev) => {
                if (ev.target === dlg) {
                    window.closeDetailNotice();
                }
            });
            dlg.addEventListener('cancel', (ev) => {
                if (window.isTecoMotionActive?.()) {
                    ev.preventDefault();
                    window.closeDetailNotice();
                }
            });
        }
        try {
            if (dlg.showModal && !dlg.open) dlg.showModal();
            else dlg.setAttribute('open', '');
        } catch (_) {
            dlg.setAttribute('open', '');
        }
    };
    window.flashInlineButtonLabel = function(btn, msg, durationMs = 1500) {
        const el = typeof btn === 'string' ? document.querySelector(btn) : btn;
        if (!el) return;
        const span = el.querySelector('span:not(.material-symbols-outlined):last-child') || el;
        if (!el.dataset.origBtnLabel) el.dataset.origBtnLabel = span.textContent;
        span.textContent = msg;
        clearTimeout(Number(el.dataset.flashTid || 0));
        el.dataset.flashTid = String(setTimeout(() => {
            span.textContent = el.dataset.origBtnLabel || span.textContent;
            delete el.dataset.flashTid;
        }, durationMs));
    };
    // type: 'default' | 'success' | 'error' | 'warn'
    function showToast(msg, icon = 'check_circle', sub = '', type = 'default') {
        const box = document.getElementById('toastBox');
        const msgEl = document.getElementById('toastMsg');
        const subEl = document.getElementById('toastSub');
        const iconEl = document.getElementById('toastIcon');
        if (msgEl) msgEl.textContent = msg || '';
        if (iconEl) iconEl.textContent = icon || 'check_circle';
        if (subEl) {
            subEl.textContent = sub || '';
            subEl.style.display = sub ? 'block' : 'none';
        }
        if (box) {
            box.classList.remove('show', 'toast-success', 'toast-error', 'toast-warn');
            box.hidden = true;
            box.style.display = 'none';
        }
        clearTimeout(toastTimer);
        if (type === 'error' || type === 'warn') {
            window.tecoHaptic?.('reject');
            const errBanner = document.querySelector('#tw-error:not([hidden]), #sa-rule-warning:not([hidden]), #m_rule_warning:not([hidden])');
            if (errBanner) window.tecoFlashFeedback?.(errBanner, 'error');
        } else if (type === 'success') {
            window.tecoHaptic?.('confirm');
        }
        if ((type === 'error' || type === 'warn') && msg && typeof appendLog === 'function') {
            const tag = type === 'error' ? '[오류]' : '[주의]';
            const entry = `${tag} ${msg}${sub ? ' — ' + sub : ''}`;
            const nowMs = Date.now();
            if (window.__lastToastLog !== entry || nowMs - (window.__lastToastAt || 0) > 1200) {
                window.__lastToastLog = entry;
                window.__lastToastAt = nowMs;
                appendLog(entry, type === 'error' ? 'error' : 'system');
            }
        }
    }

    /* === Native Notification & Vibration Trigger === */
    function sendSystemNotification(title, message) {
        if (window.AndroidBridge && window.AndroidBridge.showSystemNotification) {
            window.AndroidBridge.showSystemNotification(title, message);
        }
        if (window.AndroidBridge && window.AndroidBridge.vibrate) {
            window.AndroidBridge.vibrate(200);
        }
    }

    /* === Bulletproof Splash Screen Auto-Dismiss === */
    function dismissSplash() {
        const splash = document.getElementById('splash');
        if (!splash || splash.classList.contains('hide') || splash.classList.contains('is-leaving')) return;
        if (!window.isTecoMotionActive?.()) {
            splash.classList.add('hide');
            splash.style.opacity = '0';
            splash.style.pointerEvents = 'none';
            splash.style.display = 'none';
            return;
        }
        splash.classList.add('is-leaving');
        setTimeout(() => {
            splash.classList.remove('is-leaving');
            splash.classList.add('hide');
            splash.style.display = 'none';
        }, 250);
    }

    function initSplash() {
        const bar = document.getElementById('splashBar');
        const txt = document.getElementById('splashText');
        if (bar) {
            bar.style.animation = 'none';
            bar.style.width = '45%';
        }
        if (txt) txt.textContent = '실행 엔진 · 세션 저장소 확인 중...';
        setTimeout(() => {
            if (bar) bar.style.width = '100%';
            if (txt) txt.textContent = '테코 준비 완료';
        }, 120);
        setTimeout(() => {
            dismissSplash();
            try { restoreTargetTimeState(); } catch(e) {}
        }, 360);
    }

    initSplash();
    setTimeout(dismissSplash, 720);

    /* === About Modal === */
    function openAboutModal() {
        window._safeModalOpen(document.getElementById('aboutModal'));
    }
    function closeAboutModal() {
        window._safeModalClose(document.getElementById('aboutModal'), 220);
    }
    function handleAboutOverlay(e) { if (e.target === e.currentTarget) closeAboutModal(); }


    function toggleTheme() {
        const root = document.documentElement;
        if (root?.classList && window.isTecoMotionActive?.()) {
            clearTimeout(root._themeSwitchTid);
            root.classList.add('theme-switching');
            root._themeSwitchTid = setTimeout(() => {
                root.classList.remove('theme-switching');
            }, 310);
        }
        root?.classList?.toggle?.('dark');
        const d = !!root?.classList?.contains?.('dark');
        localStorage.setItem('aurora_theme', d ? 'dark' : 'light');
        const ti = document.getElementById('themeIcon');
        if (ti) ti.textContent = d ? 'light_mode' : 'dark_mode';
        try { window.AndroidBridge?.setSystemThemeNative?.(d); } catch (_) {}
        window.syncSettings?.();
    }
    (function() {
        const s = localStorage.getItem('aurora_theme');
        if (s === 'light') {
            document.documentElement?.classList?.remove?.('dark');
            const ti = document.getElementById('themeIcon');
            if (ti) ti.textContent = 'dark_mode';
        }
        try { window.AndroidBridge?.setSystemThemeNative?.(!!document.documentElement?.classList?.contains?.('dark')); } catch (_) {}
    })();

    /* === Dynamic Alert Clock & Approaching Time Detection (1Hz Visibility-Aware) === */
    let _lastClockTimeStr = '';
    let _lastClockClassName = 'hdr-clock';
    let _clockTickTid = null;
    function syncHeaderClockUI() {
        const nowMs = Date.now();
        const kstNow = getKstNowParts(nowMs);
        const clockEl = document.getElementById('clock');
        const execClockEl = document.getElementById('exec-clock');
        if (!clockEl && !execClockEl) return;
        const timeStr = kstNow.hms;
        if (timeStr !== _lastClockTimeStr) {
            _lastClockTimeStr = timeStr;
            if (clockEl) clockEl.textContent = timeStr;
            if (execClockEl) execClockEl.textContent = timeStr;
        }

        const sec = kstNow.seconds;
        const min = kstNow.minutes;

        let minDiff = (59 - min) * 60 + (60 - sec);
        if (min === 59) minDiff = 60 - sec;
        else if (min === 0 && sec === 0) minDiff = 0;

        if (isTimerWaiting && scheduledTargetTime) {
            const diffSec = Math.floor((scheduledTargetTime - nowMs) / 1000);
            if (diffSec >= 0 && diffSec <= 60) minDiff = diffSec;
        }

        let nextCls = 'hdr-clock';
        if (minDiff === 0) nextCls += ' alert-fire';
        else if (minDiff <= 5) nextCls += ' alert-danger';
        else if (minDiff <= 10) nextCls += ' alert-urgent';
        else if (minDiff <= 30) nextCls += ' alert-warn';

        if (nextCls !== _lastClockClassName) {
            _lastClockClassName = nextCls;
            if (clockEl) clockEl.className = nextCls;
            if (execClockEl) execClockEl.className = 'exec-clock' + nextCls.replace('hdr-clock', '');
        }
        const hubDot = document.getElementById('hub-dot');
        const execDot = document.getElementById('exec-dot');
        if (hubDot && execDot) {
            const nextAct = hubDot.dataset.active || 'false';
            if (execDot.dataset.active !== nextAct) execDot.dataset.active = nextAct;
        }
    }
    function stopHeaderClockTimer() {
        if (_clockTickTid) {
            clearTimeout(_clockTickTid);
            _clockTickTid = null;
        }
    }
    function scheduleHeaderClockTimer(immediate = false) {
        stopHeaderClockTimer();
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (immediate) syncHeaderClockUI();
        const delayMs = Math.max(200, 1015 - (Date.now() % 1000));
        _clockTickTid = setTimeout(() => scheduleHeaderClockTimer(true), delayMs);
    }
    window.syncHeaderClockUI = syncHeaderClockUI;
    window.pauseBackgroundUiTimers = stopHeaderClockTimer;
    window.resumeForegroundUiTimers = () => scheduleHeaderClockTimer(true);
    scheduleHeaderClockTimer(true);

    /* === 3 Smart Presets & Target Time Persistence === */
    function updatePresetChipSelection(mode) {
        const pMid = document.getElementById('preset-midnight');
        const pOpen9 = document.getElementById('preset-open-9');
        const pNow = document.getElementById('preset-now');
        const pNext = document.getElementById('preset-next-min');
        if (pMid) pMid.classList.toggle('selected', mode === 'midnight');
        if (pOpen9) pOpen9.classList.toggle('selected', mode === 'open9');
        if (pNow) pNow.classList.toggle('selected', mode === 'now');
        if (pNext) pNext.classList.toggle('selected', mode === 'next_min_00');
    }

    function computeRawAndAdjustedScheduleTimes(tsStr, nowMs = Date.now()) {
        const parts = String(tsStr || '00:00:00').split(':').map(Number);
        const tH = Math.max(0, Math.min(23, Number.isFinite(parts[0]) ? parts[0] : 0));
        const tM = Math.max(0, Math.min(59, Number.isFinite(parts[1]) ? parts[1] : 0));
        const tS = Math.max(0, Math.min(59, Number.isFinite(parts[2]) ? parts[2] : 0));
        const kst = getKstNowParts(nowMs);
        let rawTargetMs = Date.UTC(kst.year, kst.month - 1, kst.day, tH, tM, tS, 0) - KST_OFFSET_MS;
        if (rawTargetMs <= nowMs) {
            rawTargetMs += 86400000;
        }
        let adjustedTargetMs = computeClockAdjustedTargetMs(rawTargetMs);
        if (adjustedTargetMs <= nowMs) {
            adjustedTargetMs = Math.max(nowMs + 50, adjustedTargetMs);
        }
        const canonicalTs = `${String(tH).padStart(2, '0')}:${String(tM).padStart(2, '0')}:${String(tS).padStart(2, '0')}`;
        return { rawTargetMs, adjustedTargetMs, ts: canonicalTs };
    }

    function rescheduleArmedTimer(sourceLabel) {
        if (!isTimerWaiting) return false;
        const ts = document.getElementById('targetTime')?.value || localStorage.getItem('aurora_target_time_val') || '00:00:00';
        const calc = computeRawAndAdjustedScheduleTimes(ts);
        const prevTarget = Number(scheduledTargetTime) || 0;
        scheduledTargetTime = calc.adjustedTargetMs;
        _preWarmTriggeredForTarget = 0;
        localStorage.setItem('aurora_raw_target_time', String(calc.rawTargetMs));
        localStorage.setItem('aurora_scheduled_target_time', String(scheduledTargetTime));
        localStorage.setItem('aurora_target_time_val', calc.ts);
        syncActiveBackgroundSchedule();
        startSchedulerCountdownInterval(calc.ts);
        window.syncFolioConsole?.();
        window.lfUpdate?.();
        if (Math.abs(scheduledTargetTime - prevTarget) >= 50) {
            const skewApplied = scheduledTargetTime - calc.rawTargetMs;
            const skewNote = skewApplied !== 0 ? `, 시차 ${skewApplied >= 0 ? '+' : ''}${skewApplied}ms` : '';
            appendLog(`[SYNC] 대기 시각 변경 반영 (${calc.ts}${skewNote}${sourceLabel ? ' · ' + sourceLabel : ''})`, 'system');
        }
        return true;
    }

    function setSmartPreset(mode) {
        const ti = document.getElementById('targetTime');
        const now = new Date();
        let targetStr = '00:00:00';

        if (mode === 'midnight') {
            targetStr = '00:00:00';
        } else if (mode === 'open9') {
            targetStr = '09:00:00';
        } else if (mode === 'now') {
            targetStr = now.toTimeString().split(' ')[0];
        } else if (mode === 'next_min_00') {
            const nextMinDate = new Date(now.getTime() + 60000);
            const h = String(nextMinDate.getHours()).padStart(2, '0');
            const m = String(nextMinDate.getMinutes()).padStart(2, '0');
            targetStr = `${h}:${m}:00`;
        }

        if (ti) ti.value = targetStr;
        localStorage.setItem('aurora_target_time_val', targetStr);
        localStorage.setItem('aurora_preset_type', mode);
        updatePresetChipSelection(mode);
        window.syncFolioConsole?.();
        window.syncExecOptionsUI?.();
        rescheduleArmedTimer('프리셋 변경');
    }

    function openTimeInput() {
        const ti = document.getElementById('targetTime');
        if (!ti) return;
        if (ti.showPicker) {
            try { ti.showPicker(); } catch(e) { ti.focus(); }
        } else {
            ti.focus();
        }
    }

    function onTimeInputChange() {
        const ti = document.getElementById('targetTime');
        if (ti && ti.value) {
            localStorage.setItem('aurora_target_time_val', ti.value);
            localStorage.setItem('aurora_preset_type', 'custom');
            updatePresetChipSelection('custom');
            const et = document.getElementById('eo-time');
            if (et && et.value !== ti.value) et.value = ti.value;
            const pv = document.getElementById('execTimePageValue');
            if (pv) pv.textContent = ti.value;
            window.syncFolioConsole?.();
            bumpUiStateVersion();
            window.syncExecOptionsUI?.();
            window.syncUnifiedPickers?.();
            rescheduleArmedTimer('시각 직접 변경');
        }
    }

    function quickStepTime(deltaSeconds) {
        const ti = document.getElementById('targetTime');
        const cur = (ti ? ti.value : '') || '00:00:00';
        const parts = cur.split(':').map(Number);
        let h = parts[0] || 0, m = parts[1] || 0, s = parts[2] || 0;
        let total = h * 3600 + m * 60 + s + deltaSeconds;
        if (total < 0) total += 86400;
        total = total % 86400;
        const newH = String(Math.floor(total / 3600)).padStart(2, '0');
        const newM = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
        const newS = String(total % 60).padStart(2, '0');
        const newTimeStr = `${newH}:${newM}:${newS}`;
        if (ti) ti.value = newTimeStr;
        localStorage.setItem('aurora_target_time_val', newTimeStr);
        localStorage.setItem('aurora_preset_type', 'custom');
        updatePresetChipSelection('custom');
        const pv = document.getElementById('execTimePageValue');
        if (pv) {
            pv.textContent = newTimeStr;
            window.tecoAnimateEnter?.(pv, 'te-state-pulse', 240);
        }
        window.tecoAnimateEnter?.(document.getElementById('folio-time-text'), 'te-state-pulse', 240);
        window.tecoHaptic?.('tick');
        window.syncFolioConsole?.();
        window.syncExecOptionsUI?.();
        window.syncUnifiedPickers?.();
        rescheduleArmedTimer(`${deltaSeconds >= 0 ? '+' : ''}${deltaSeconds}초 조정`);
    }

    let isBgEnabled = localStorage.getItem('aurora_bg_enabled') !== 'false';

    function syncActiveBackgroundSchedule() {
        if (!isTimerWaiting || !scheduledTargetTime || scheduledTargetTime <= Date.now()) return;
        if (!(window.AndroidBridge && window.AndroidBridge.scheduleReservationNative)) return;
        if (!isBgEnabled) {
            window.AndroidBridge.cancelScheduledReservationNative?.();
            return;
        }
        try {
            const targets = typeof resolveSchedulerTargets === 'function' ? resolveSchedulerTargets() : accountsData;
            syncRegisteredAccountsSnapshotToNative();
            window.AndroidBridge.setAgentSwarmConfigNative?.(JSON.stringify(agentSwarmConfig));
            window.AndroidBridge.scheduleReservationNative(
                scheduledTargetTime,
                JSON.stringify(targets),
                retryCount,
                isBgEnabled,
                JSON.stringify(agentSwarmConfig)
            );
        } catch (_) {}
    }

    function setBgDaemonMode(enabled) {
        isBgEnabled = !!enabled;
        localStorage.setItem('aurora_bg_enabled', isBgEnabled ? 'true' : 'false');
        const bgOn = document.getElementById('bg-mode-on');
        const bgOff = document.getElementById('bg-mode-off');
        if (bgOn) bgOn.classList.toggle('selected', isBgEnabled);
        if (bgOff) bgOff.classList.toggle('selected', !isBgEnabled);

        if (window.AndroidBridge && window.AndroidBridge.setBgEnabledNative) {
            window.AndroidBridge.setBgEnabledNative(isBgEnabled);
        }
        if (typeof renderSwarmStrategyUI === 'function') renderSwarmStrategyUI();

        if (!isBgEnabled) {
            if (window.AndroidBridge && window.AndroidBridge.cancelScheduledReservationNative) {
                window.AndroidBridge.cancelScheduledReservationNative();
            }
        } else {
            syncActiveBackgroundSchedule();
        }
    }

    function setSchedTarget(targetMode) {
        schedTarget = targetMode === 'sel' ? 'sel' : 'all';
        localStorage.setItem('aurora_sched_target', schedTarget);
        bumpUiStateVersion();
        const optAll = document.getElementById('opt-target-all');
        const optSel = document.getElementById('opt-target-sel');
        if (optAll) optAll.classList.toggle('selected', schedTarget === 'all');
        if (optSel) optSel.classList.toggle('selected', schedTarget === 'sel');
        if (typeof renderSchedTargetPreview === 'function') renderSchedTargetPreview();
        syncActiveBackgroundSchedule();
    }

    function setRetryCount(count) {
        retryCount = Math.max(1, Math.min(20, parseInt(count, 10) || 3));
        localStorage.setItem('aurora_retry_count', String(retryCount));
        bumpUiStateVersion();
        [1, 3, 5, 10].forEach(n => {
            const el = document.getElementById(`rc-${n}`);
            if (el) el.classList.toggle('selected', retryCount === n);
        });
        if (typeof renderSwarmStrategyUI === 'function') renderSwarmStrategyUI();
        syncActiveBackgroundSchedule();
    }

    function restoreTargetTimeState() {
        const savedTs = localStorage.getItem('aurora_target_time_val');
        const savedPreset = localStorage.getItem('aurora_preset_type');
        const ti = document.getElementById('targetTime');

        if (savedTs && savedTs.length >= 5) {
            if (ti) ti.value = savedTs;
            updatePresetChipSelection(savedPreset || 'custom');
        } else {
            setSmartPreset('next_min_00');
        }

        restoreSchedOptionsState();
    }

    function restoreSchedOptionsState() {
        const savedBg = localStorage.getItem('aurora_bg_enabled') !== 'false';
        setBgDaemonMode(savedBg);

        const savedSchedTarget = localStorage.getItem('aurora_sched_target') || 'all';
        setSchedTarget(savedSchedTarget);

        const savedRetryCount = parseInt(localStorage.getItem('aurora_retry_count') || '3');
        setRetryCount(savedRetryCount);
    }

    /* === Modal Custom Chips Handlers === */
    function selectModalCourt(court) {
        document.getElementById('m_court').value = court;
        document.querySelectorAll('#m_court_chips .chip').forEach(c => {
            c.classList.toggle('selected', c.textContent.trim() === court);
        });
        refreshModalDisabledTimeChips();
        updateModalRuleWarning();
    }
    const DBGTA_OPERATING_SLOTS = [
        '07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11', '11 ~ 12',
        '12 ~ 13', '13 ~ 14', '14 ~ 15', '15 ~ 16', '16 ~ 17', '17 ~ 18'
    ];
    function getTaskValidationWarnings(task, refDate = null) {
        const warnings = [];
        if (!task) return warnings;
        if (task.vaultDecryptError) {
            warnings.push({ level: 'error', text: 'Keystore 복호화 오류 (복구 필요)' });
        }
        const php = (task.phpsessid ? String(task.phpsessid) : '').trim();
        if (!task.hasSession && !php) {
            warnings.push({ level: 'error', text: '세션(PHPSESSID) 미입력' });
        }
        const slots = (typeof ALL_TIME_SLOTS !== 'undefined' && Array.isArray(ALL_TIME_SLOTS)) ? ALL_TIME_SLOTS : DBGTA_OPERATING_SLOTS;
        const t1 = normalizeTimeSlotValue(task.time1 || '');
        const rawT2 = (task.time2 || '').trim();
        const t2 = rawT2 && rawT2 !== '선택안함' ? normalizeTimeSlotValue(rawT2) : rawT2;
        if ((t1 && !slots.includes(t1)) || (t2 && t2 !== '선택안함' && !slots.includes(t2))) {
            warnings.push({ level: 'error', text: '18~22시는 현장 미운영 시간대' });
        }
        if (t1 && t2 && t2 !== '선택안함' && t1 === t2) {
            warnings.push({ level: 'error', text: '동일 시간대 중복 지정됨' });
        }
        if (String(task.court || '').trim() === '4코트' && (t1 === '07 ~ 08' || t1 === '08 ~ 09' || t2 === '07 ~ 08' || t2 === '08 ~ 09')) {
            warnings.push({ level: 'error', text: '4코트 07~09시 고정마감(예약불가)' });
        }
        if (task.date) {
            const diffDays = diffKstDays(task.date, refDate === null || refDate === undefined ? Date.now() : refDate);
            if (diffDays !== null) {
                if (diffDays > 7) {
                    warnings.push({ level: 'warn', text: `D+${diffDays} 준비중 기간 (D+7부터 오픈)` });
                } else if (diffDays < 0) {
                    warnings.push({ level: 'error', text: '지난 날짜 선택됨' });
                }
            }
        }
        return warnings;
    }
    function refreshModalDisabledTimeChips() {
        const court = (document.getElementById('m_court')?.value || '').trim();
        const t1 = (document.getElementById('m_time1')?.value || '').trim();
        const isCourt4 = court === '4코트';
        document.querySelectorAll('#m_time1_chips .chip, #m_time2_chips .chip').forEach(c => {
            const val = (c.dataset.modalTime1 || c.dataset.modalTime2 || c.textContent).trim();
            const isFixedClosed = isCourt4 && (val === '07 ~ 08' || val === '08 ~ 09');
            const isSameAsT1 = !!c.dataset.modalTime2 && val !== '선택안함' && val === t1;
            const dis = isFixedClosed || isSameAsT1;
            if ('disabled' in c) c.disabled = dis;
            c.setAttribute('aria-disabled', String(dis));
            c.title = isFixedClosed ? '도봉구립 4코트 07~09시는 사이트에서 고정 마감(disabled)되어 있습니다' : (isSameAsT1 ? '첫 번째 시간대와 중복 선택할 수 없습니다' : '');
        });
    }
    function updateModalRuleWarning() {
        const box = document.getElementById('m_rule_warning');
        if (!box) return;
        const warnings = getTaskValidationWarnings({
            court: document.getElementById('m_court')?.value || '2코트',
            date: document.getElementById('m_date')?.value || '',
            time1: document.getElementById('m_time1')?.value || '',
            time2: document.getElementById('m_time2')?.value || '',
            hasSession: true
        });
        if (!warnings.length) {
            box.hidden = true;
            box.className = 'tw-rule-box';
            box.innerHTML = '';
            return;
        }
        const hasError = warnings.some(w => w.level === 'error');
        box.hidden = false;
        box.className = 'tw-rule-box ' + (hasError ? 'err' : 'warn');
        box.innerHTML = warnings.map(w => `• ${escapeHtml(w.text)}`).join('<br>');
    }
    function renderModalTimeChips() {
        const c1 = document.getElementById('m_time1_chips');
        const c2 = document.getElementById('m_time2_chips');
        if (!c1 && !c2) return;
        const slots = (typeof ALL_TIME_SLOTS !== 'undefined' && Array.isArray(ALL_TIME_SLOTS))
            ? ALL_TIME_SLOTS
            : DBGTA_OPERATING_SLOTS;
        if (c1 && !c1.dataset.allSlotsBuilt) {
            c1.dataset.allSlotsBuilt = '1';
            c1.innerHTML = slots.map(t => `<button type="button" class="chip" data-modal-time1="${escapeAttr(t)}">${escapeHtml(t)}</button>`).join('');
            c1.addEventListener('click', (e) => {
                const chip = e.target.closest('[data-modal-time1]');
                if (chip && !chip.disabled) { selectModalTime1(chip.dataset.modalTime1); window.twSync?.(); }
            });
        }
        if (c2 && !c2.dataset.allSlotsBuilt) {
            c2.dataset.allSlotsBuilt = '1';
            const opts = ['선택안함', ...slots];
            c2.innerHTML = opts.map(t => `<button type="button" class="chip" data-modal-time2="${escapeAttr(t)}">${escapeHtml(t)}</button>`).join('');
            c2.addEventListener('click', (e) => {
                const chip = e.target.closest('[data-modal-time2]');
                if (chip && !chip.disabled) { selectModalTime2(chip.dataset.modalTime2); window.twSync?.(); }
            });
        }
        refreshModalDisabledTimeChips();
    }
    function selectModalTime1(time) {
        renderModalTimeChips();
        document.getElementById('m_time1').value = time;
        document.querySelectorAll('#m_time1_chips .chip').forEach(c => {
            c.classList.toggle('selected', c.textContent.trim() === time);
        });
        refreshModalDisabledTimeChips();
        updateModalRuleWarning();
    }
    function selectModalTime2(time) {
        renderModalTimeChips();
        document.getElementById('m_time2').value = time;
        document.querySelectorAll('#m_time2_chips .chip').forEach(c => {
            c.classList.toggle('selected', c.textContent.trim() === time);
        });
        refreshModalDisabledTimeChips();
        updateModalRuleWarning();
    }
    /* === Smart Date Calculator & Presets (기본: 다음주 일요일, Asia/Seoul KST 고정) === */
    function calculateTargetDate(preset, nowMs = Date.now()) {
        const kst = getKstNowParts(nowMs);
        const day = kst.dayOfWeek; // 0: 일, 1: 월, 2: 화, 3: 수, 4: 목, 5: 금, 6: 토
        let addDays = 0;

        if (preset === 'next_week_sun' || preset === 'next_sun') {
            let diffToThisSun = (7 - day) % 7;
            if (diffToThisSun === 0) diffToThisSun = 7;
            addDays = diffToThisSun + 7;
        } else if (preset === 'next_week_sat' || preset === 'next_sat') {
            let diffToThisSat = (6 - day + 7) % 7;
            if (diffToThisSat === 0) diffToThisSat = 7;
            addDays = diffToThisSat + 7;
        } else if (preset === 'this_sun') {
            let diffToThisSun = (7 - day) % 7;
            if (diffToThisSun === 0) diffToThisSun = 7;
            addDays = diffToThisSun;
        } else if (preset === 'tomorrow') {
            addDays = 1;
        } else if (typeof preset === 'number') {
            addDays = preset;
        }

        const td = new Date(Date.UTC(kst.year, kst.month - 1, kst.day + addDays));
        const y = td.getUTCFullYear();
        const m = String(td.getUTCMonth() + 1).padStart(2, '0');
        const d = String(td.getUTCDate()).padStart(2, '0');
        return {
            dateStr: `${y}-${m}-${d}`,
            year: y,
            month: m,
            day: d,
            dayName: ['일', '월', '화', '수', '목', '금', '토'][td.getUTCDay()]
        };
    }

    function setModalDatePreset(preset) {
        const info = calculateTargetDate(preset);
        const dateInput = document.getElementById('m_date');
        if (dateInput) dateInput.value = info.dateStr;

        const folderInput = document.getElementById('m_folder');
        if (folderInput) folderInput.value = `${info.dateStr} (${info.dayName})`;

        document.querySelectorAll('#m_date_chips .chip').forEach(c => {
            const txt = c.textContent.trim();
            const isMatch = (preset === 'next_week_sun' && txt.includes('다음주 일요일')) ||
                            (preset === 'next_week_sat' && txt.includes('다음주 토요일')) ||
                            (preset === 'this_sun' && txt.includes('이번주 일요일')) ||
                            (preset === 'tomorrow' && txt.includes('내일'));
            c.classList.toggle('selected', isMatch);
        });
        updateModalRuleWarning();
    }

    function onModalDateChange() {
        const val = document.getElementById('m_date').value;
        if (!val) return;
        const d = parseLocalYmd(val);
        if (!d) return;
        const days = ['일', '월', '화', '수', '목', '금', '토'];
        const dayName = days[d.getDay()];
        const folderInput = document.getElementById('m_folder');
        if (folderInput) {
            folderInput.value = `${val} (${dayName})`;
        }
        updateModalRuleWarning();
    }

    function setDatePreset(offsetDays) {
        setModalDatePreset(offsetDays);
    }

    /* =====================================================================
       LAST EXECUTION REPORT STATE (RUN CENTER / RESUME SYNC)
       ===================================================================== */
    let lastExecutionReportData = safeReadStorageJson('aurora_last_report_data', null, 'any');

    /* ====================================
       UNIFIED BACK BUTTON & NAVIGATION LOGIC
       ==================================== */
    let tabHistory = [localStorage.getItem('aurora_active_tab') || 'sched'];

    function updateHeaderBackButton() {
        const backBtn = document.getElementById('hdrBackBtn');
        const logoImg = document.getElementById('hdrLogoImg');
        if (!backBtn) return;
        const currentTab = tabHistory.length > 0 ? tabHistory[tabHistory.length - 1] : (localStorage.getItem('aurora_active_tab') || 'sched');
        if (currentTab !== 'sched' || tabHistory.length > 1) {
            backBtn.style.display = 'inline-flex';
            if (logoImg) logoImg.style.display = 'none';
        } else {
            backBtn.style.display = 'none';
            if (logoImg) logoImg.style.display = 'inline-block';
        }
    }


    let _pendingAccountModalVaultId = '';
    let _pendingTaskModalVaultId = '';
    window._pendingAccountModalSessionVid = '';
    window._pendingTaskModalSessionVid = '';
    function openAccountProfileModal(idx) {
        accountProfileEditIndex = idx;
        window._pendingAccountModalSessionVid = '';
        const m = document.getElementById('accountProfileModal');
        document.getElementById('accModalTitle').textContent = idx >= 0 ? '계정 프로필 수정' : '새 계정 프로필 등록';

        const pwInput = document.getElementById('ap_user_pw');
        const phpInput = document.getElementById('ap_php');
        const uniqInput = document.getElementById('ap_uniq');

        if (idx >= 0 && registeredAccounts[idx]) {
            const acc = registeredAccounts[idx];
            if (!acc.id) acc.id = nextUid('acc');
            _pendingAccountModalVaultId = acc.id;
            refreshNativeVaultStatus(acc.id, acc);

            document.getElementById('ap_name').value = acc.name || '';
            document.getElementById('ap_user_id').value = acc.userId || '';
            if (pwInput) {
                pwInput.value = '';
                pwInput.placeholder = acc.hasPassword ? '보관됨 (변경 시 입력)' : '비밀번호';
            }
            if (phpInput) {
                phpInput.value = acc.phpsessid || '';
                phpInput.placeholder = acc.hasSession ? `Keystore 저장됨 (${acc.maskedSession || '유효'})` : '로그인 세션 쿠키 값';
            }
            if (uniqInput) {
                uniqInput.value = acc.uniqid || '';
                uniqInput.placeholder = acc.hasSession ? 'Keystore 암호화 보관됨' : '사용자 고유 ID 값';
            }
        } else {
            _pendingAccountModalVaultId = nextUid('acc');
            ['ap_name','ap_user_id','ap_user_pw','ap_php','ap_uniq'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
            if (pwInput) pwInput.placeholder = '비밀번호';
            if (phpInput) phpInput.placeholder = '로그인 세션 쿠키 값';
            if (uniqInput) uniqInput.placeholder = '사용자 고유 ID 값';
        }

        window._safeModalOpen(m);
    }

    function closeAccountProfileModal() {
        window._safeModalClose(document.getElementById('accountProfileModal'), 240);
    }
    function handleAccountProfileOverlay(e) { if (e.target === e.currentTarget) closeAccountProfileModal(); }

    function autoFetchCookieForAccountModal() {
        const idVal = document.getElementById('ap_user_id').value.trim();
        const pwVal = document.getElementById('ap_user_pw').value.trim();
        const existingAcc = accountProfileEditIndex >= 0 ? registeredAccounts[accountProfileEditIndex] : null;
        const hasVaultPw = !!(existingAcc && existingAcc.hasPassword);

        if (!idVal || (!pwVal && !hasVaultPw)) {
            window.openDetailNotice?.('입력 확인', '자동 로그인을 진행할 아이디(ID)와 비밀번호(PW)를 입력해주세요.');
            return;
        }
        const vaultId = (existingAcc && existingAcc.id) || _pendingAccountModalVaultId || nextUid('acc');
        _pendingAccountModalVaultId = vaultId;

        showToast('자동 로그인 진행 중', 'key_visualizer', `'${idVal}' 계정 로그인 시도 중...`, 'info');
        appendLog(`[AUTH] '${idVal}' 계정 자동 로그인 시도 중...`, 'system');

        if (window.AndroidBridge && window.AndroidBridge.loginNative) {
            window.AndroidBridge.loginNative(`account_modal:${vaultId}`, idVal, pwVal);
        } else {
            setTimeout(() => {
                const mockPhp = 'phpsessid_preview_token';
                const mockUniq = 'uniq_preview';
                onAutoLoginResult('account_modal', true, mockPhp, mockUniq, '');
            }, 600);
        }
    }

    function saveAccountProfile() {
        const profModal = document.getElementById('accountProfileModal');
        if (profModal?.dataset.closing === '1') return;
        const nameVal = document.getElementById('ap_name').value.trim() || '새 계정';
        const userIdVal = document.getElementById('ap_user_id').value.trim();
        const userPwVal = document.getElementById('ap_user_pw').value.trim();
        const phpVal = document.getElementById('ap_php').value.trim();
        const uniqVal = document.getElementById('ap_uniq').value.trim();

        const oldProfile = accountProfileEditIndex >= 0 ? registeredAccounts[accountProfileEditIndex] : null;
        const vaultId = (oldProfile && oldProfile.id) || _pendingAccountModalVaultId || nextUid('acc');

        const hasPasswordAuth = !!(userIdVal && (userPwVal || oldProfile?.hasPassword));
        const hasSessionAuth = !!(phpVal || oldProfile?.hasSession);
        if (!hasPasswordAuth && !hasSessionAuth) {
            window.openDetailNotice?.('계정 정보 필요', 'DBGTA 아이디·비밀번호 또는 PHPSESSID 세션을 입력해 주세요.');
            showToast('계정 정보 필요', 'warning', '아이디·비밀번호 또는 세션 쿠키를 입력해야 등록할 수 있습니다.', 'warning');
            return;
        }

        if (window.AndroidBridge && window.AndroidBridge.saveAccountCredentialsNative) {
            window.AndroidBridge.saveAccountCredentialsNative(vaultId, userPwVal, phpVal, uniqVal, userIdVal || '');
        }

        const profileObj = {
            id: vaultId,
            name: nameVal,
            userId: userIdVal,
            hasPassword: !!userPwVal || !!(oldProfile && oldProfile.hasPassword),
            hasSession: !!phpVal || !!(oldProfile && oldProfile.hasSession),
            maskedSession: (oldProfile && oldProfile.maskedSession) || '',
            sessionStatus: 'VALID'
        };
        if (!(window.AndroidBridge && window.AndroidBridge.saveAccountCredentialsNative)) {
            profileObj.userPw = userPwVal || (oldProfile ? oldProfile.userPw || '' : '');
            profileObj.phpsessid = phpVal || (oldProfile ? oldProfile.phpsessid || '' : '');
            profileObj.uniqid = uniqVal || (oldProfile ? oldProfile.uniqid || '' : '');
        } else {
            refreshNativeVaultStatus(vaultId, profileObj, true);
        }

        if (!profileObj.hasSession && window._pendingAccountModalSessionVid === vaultId) {
            profileObj.hasSession = true;
        }
        if (!profileObj.hasSession && !profileObj.phpsessid) {
            window.openDetailNotice?.('세션 필요', 'PHPSESSID를 입력하시거나 자동 로그인 버튼을 눌러 세션 쿠키를 발급받아 주세요.');
            return;
        }

        document.getElementById('ap_user_pw').value = '';

        if (accountProfileEditIndex >= 0 && oldProfile) {
            registeredAccounts[accountProfileEditIndex] = profileObj;

            accountsData.forEach(t => {
                if (isSameAccountRecord(t, oldProfile)) {
                    t.accountId = profileObj.id;
                    t.name = profileObj.name;
                    t.userId = profileObj.userId;
                    t.hasPassword = profileObj.hasPassword;
                    t.hasSession = profileObj.hasSession;
                    t.maskedSession = profileObj.maskedSession;
                }
            });
            autoSave();
            appendLog(`[AUTH] '${nameVal}' 계정 프로필 및 암호화 볼트가 갱신되었습니다.`, 'success');
        } else {
            registeredAccounts.push(profileObj);
            appendLog(`[AUTH] '${nameVal}' 새 계정 프로필이 안전하게 등록되었습니다.`, 'success');
        }

        saveRegisteredAccounts();
        closeAccountProfileModal();
        renderRegisteredAccounts(true);
        renderCards();
        populateModalAccountPicker();
        window.refreshHub?.();
        window.renderWorkBoard?.(true);
        window.txRenderSessions?.();
        window.syncFolioConsole?.();
    }

    async function deleteAccountProfile(idx) {
        const acc = registeredAccounts[idx];
        if (!acc) return;
        const linked = accountsData.filter(t =>
            (acc.id && t.accountId === acc.id) ||
            (acc.userId && t.userId && t.userId.toLowerCase() === acc.userId.toLowerCase()) ||
            (!t.accountId && t.name === acc.name)
        );
        const linkedNote = linked.length ? `\n연결된 예약 작업 ${linked.length}건의 저장 인증 정보도 함께 해제됩니다.` : '';
        const ok = await showConfirmModal(
            '계정 프로필 삭제',
            `계정명: ${acc.name}\n아이디: ${acc.userId || '미등록'}${linkedNote}\n\n정말로 삭제할까요?`,
            '삭제',
            true,
            'delete'
        );
        if (!ok) return;

        if (acc.id && window.AndroidBridge && window.AndroidBridge.deleteAccountCredentialsNative) {
            window.AndroidBridge.deleteAccountCredentialsNative(acc.id);
            invalidateNativeVaultStatus(acc.id);
        }
        linked.forEach(t => {
            t.hasPassword = false;
            t.hasSession = false;
            t.maskedSession = '';
            t.vaultDecryptError = false;
            t.vaultDecryptDetail = '';
            delete t.userPw;
            delete t.phpsessid;
            delete t.uniqid;
            transitionTaskExecState(t, 'BLOCKED', {
                reason: '연결된 계정 프로필 삭제됨 — 세션 재연결 필요',
                forceSystemMigration: true
            });
        });
        const delKey = getAccountStableKey(acc);
        [acc.id, delKey, acc.userId, acc.userId ? 'uid_' + String(acc.userId).trim().toLowerCase() : '', acc.name].filter(Boolean).forEach(k => {
            delete realtimeReservationsStore[k];
            delete _resvFetchedAtStore[k];
            delete liveSessionStatusStore[k];
        });
        safeSetStorageJson('aurora_realtime_reservations', realtimeReservationsStore);
        safeSetStorageJson('aurora_realtime_resv_fetched_at', _resvFetchedAtStore);
        safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
        registeredAccounts.splice(idx, 1);
        saveRegisteredAccounts();
        autoSave();
        renderRegisteredAccounts(true);
        renderCards();
        populateModalAccountPicker();
        window.refreshHub?.();
        window.renderWorkBoard?.(true);
        window.txRenderSessions?.();
        window.saRefreshIfOpen?.();
        window.syncFolioConsole?.();
        appendLog(`[AUTH] '${acc.name}' 계정 프로필이 삭제되어 연결 작업 ${linked.length}건이 차단 상태로 전환되었습니다.`, 'system');
        showToast('계정 프로필 삭제 완료', 'delete');
    }

    function inspectAccountReservationsByAcc(accIdx) {
        const acc = registeredAccounts[accIdx];
        if (!acc) return;
        switchTab('resv');
        selectResvAccount(accIdx);
        showToast('계정 예약 조회', 'event_available', `'${acc.name}' 예약 내역을 불러옵니다.`, 'info');
    }

    function dispatchSingleAccountLogin(acc, loginTargetId) {
        if (!acc || !acc.userId || !(acc.hasPassword || acc.userPw)) {
            window.openDetailNotice?.('로그인 정보 부족', '로그인 아이디와 비밀번호가 등록되어 있지 않습니다.');
            return false;
        }
        startSessionMotion(loginTargetId, 'refresh', 24, true);
        showToast('세션 자동 갱신 시도', 'key', `'${acc.name}' (${acc.userId}) 로그인 시도 중...`, 'info');
        appendLog(`[AUTH] '${acc.name}' (${acc.userId}) 로그인 및 세션 갱신 시도...`, 'system');

        if (window.AndroidBridge && window.AndroidBridge.loginNative) {
            window.AndroidBridge.loginNative(loginTargetId, acc.userId, acc.userPw || '');
        } else {
            setTimeout(() => { advanceSessionMotion(loginTargetId, 60, 'refresh'); }, 150);
            setTimeout(() => { advanceSessionMotion(loginTargetId, 86, 'refresh'); }, 320);
            setTimeout(() => {
                onAutoLoginResult(loginTargetId, true, 'php••••01', 'uni••••99', '');
                window.refreshDiagnosticResultsIfOpen?.();
            }, 520);
        }
        return true;
    }

    function triggerAccountSessionRefresh(accIdx) {
        const acc = registeredAccounts[accIdx];
        if (!acc || !acc.userId || !(acc.hasPassword || acc.userPw)) {
            window.openDetailNotice?.('로그인 정보 부족', '로그인 아이디와 비밀번호가 등록되어 있지 않습니다.');
            return;
        }
        const loginTargetId = acc.id || getAccountStableKey(acc);
        dispatchSingleAccountLogin(acc, loginTargetId);
    }

    window._batchRefreshTracker = null;
    function finalizeBatchSessionRefresh() {
        const st = window._batchRefreshTracker;
        if (!st) return;
        clearTimeout(st.timer);
        if (st.itemTimers) {
            Object.values(st.itemTimers).forEach(tid => clearTimeout(tid));
        }
        if (st.pending.size > 0) {
            st.pending.forEach(pendingId => {
                st.fail++;
                completeSessionMotion(pendingId, false);
            });
            st.pending.clear();
        }
        window._batchRefreshTracker = null;
        withSyncMotionSuppressed(() => {
            renderRegisteredAccounts(false);
            window.txRenderSessions?.();
            window.syncFolioConsole?.();
            window.refreshDiagnosticResultsIfOpen?.();
        });
        appendLog(`[AUTH] 일괄 세션 갱신 완료 — 성공 ${st.ok}건 / 실패 ${st.fail}건`, st.ok > 0 ? 'success' : 'error');
        showToast('일괄 세션 갱신 완료', st.ok > 0 ? 'verified_user' : 'error', `성공 ${st.ok}건 · 실패 ${st.fail}건`, st.ok > 0 ? (st.fail === 0 ? 'success' : 'warn') : 'error');
        if (st.ok > 0 && typeof fetchAllAccountsReservations === 'function') {
            fetchAllAccountsReservations();
        }
    }

    function autoRefreshAllRegisteredAccountSessions() {
        if (window._batchRefreshTracker) {
            showToast('세션 갱신 진행 중', 'sync', '일괄 세션 갱신이 이미 진행 중입니다.', 'info');
            return;
        }
        if (registeredAccounts.length === 0) {
            window.openDetailNotice?.('등록 계정 없음', '먼저 계정 관리에서 계정을 등록해주세요.');
            return;
        }

        const eligible = registeredAccounts.filter(a => !a.vaultDecryptError && a.userId && (a.hasPassword || a.userPw));
        const skipped = registeredAccounts.filter(a => a.vaultDecryptError || !a.userId || !(a.hasPassword || a.userPw));
        if (eligible.length === 0) {
            window.openDetailNotice?.('비밀번호 미등록 또는 볼트 복구 필요', '아이디·비밀번호가 등록된 정상 계정이 없습니다. 계정 수정 또는 볼트 복구를 먼저 진행해주세요.');
            return;
        }

        if (skipped.length > 0) {
            skipped.forEach(a => completeSessionMotion(a.id || getAccountStableKey(a), false));
            appendLog(`[AUTH] ID/PW 미등록 또는 볼트 오류 계정 ${skipped.length}개는 일괄 갱신에서 제외되었습니다.`, 'system');
        }

        const ids = eligible.map(a => a.id || getAccountStableKey(a));
        if (window._batchRefreshTracker?.timer) clearTimeout(window._batchRefreshTracker.timer);
        const itemTimers = Object.create(null);
        window._batchRefreshTracker = {
            pending: new Set(ids),
            ok: 0,
            fail: 0,
            itemTimers,
            timer: setTimeout(finalizeBatchSessionRefresh, Math.max(9500, ids.length * 4200))
        };

        ids.forEach(id => queueSessionMotion(id, 'refresh', 12));

        showToast('전체 계정 세션 갱신 시작', 'key_visualizer', `총 ${eligible.length}개 계정 세션 쿠키 순차 갱신 중...`, 'info');
        appendLog(`[AUTH] 총 ${eligible.length}개 계정 세션 쿠키 일괄 갱신을 시작합니다.`, 'system');

        eligible.forEach((acc, seq) => {
            const loginTargetId = ids[seq];
            setTimeout(() => {
                const tr = window._batchRefreshTracker;
                if (!tr || !tr.pending.has(loginTargetId)) return;
                startSessionMotion(loginTargetId, 'refresh', 24, true);
                tr.itemTimers[loginTargetId] = setTimeout(() => {
                    const cur = window._batchRefreshTracker;
                    if (cur && cur.pending.has(loginTargetId)) {
                        onAutoLoginResult(loginTargetId, false, '', '', '세션 갱신 응답 시간 초과 (9s)');
                    }
                }, 9000);
                if (window.AndroidBridge && window.AndroidBridge.loginNative) {
                    window.AndroidBridge.loginNative(loginTargetId, acc.userId, acc.userPw || '');
                } else {
                    setTimeout(() => advanceSessionMotion(loginTargetId, 60, 'refresh'), 160);
                    setTimeout(() => advanceSessionMotion(loginTargetId, 86, 'refresh'), 340);
                    setTimeout(() => {
                        onAutoLoginResult(loginTargetId, true, 'php••••01', 'uni••••99', '');
                    }, 540);
                }
            }, seq * 220);
        });
    }

    /* ====================================
       GLOBAL SLEEK LOADING OVERLAY & CONFIRM MODAL
       ==================================== */
    let _confirmResolve = null;

    function showLoadingOverlay(title = '처리 중...', sub = '잠시만 기다려 주세요', icon = 'key_visualizer') {
        const overlay = document.getElementById('globalLoadingOverlay');
        const titleEl = document.getElementById('loadingOverlayTitle');
        const subEl = document.getElementById('loadingOverlaySub');
        const iconEl = document.getElementById('loadingOverlayIcon');
        const barEl = document.getElementById('loadingOverlayBar');
        if (titleEl) titleEl.textContent = title;
        if (subEl) subEl.textContent = sub;
        if (iconEl) iconEl.textContent = icon;
        if (barEl) barEl.style.width = '0%';
        overlay.classList.add('active');
    }

    function updateLoadingOverlay(sub, progressPct) {
        const subEl = document.getElementById('loadingOverlaySub');
        const barEl = document.getElementById('loadingOverlayBar');
        if (subEl) subEl.textContent = sub;
        if (barEl && progressPct !== undefined) barEl.style.width = Math.min(100, Math.max(0, progressPct)) + '%';
    }

    function hideLoadingOverlay() {
        const overlay = document.getElementById('globalLoadingOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    function showConfirmModal(title, desc, okLabel = '확인', isDanger = false, icon = '❓', extraLabel = '') {
        return new Promise(resolve => {
            if (_confirmResolve) {
                const prev = _confirmResolve;
                _confirmResolve = null;
                prev(false);
            }
            _confirmResolve = resolve;
            const titleEl = document.getElementById('confirmModalTitle');
            const descEl = document.getElementById('confirmModalDesc');
            const iconEl = document.getElementById('confirmModalIcon');
            const okBtn = document.getElementById('confirmModalOkBtn');
            const extraBtn = document.getElementById('confirmModalExtraBtn');
            const btnsEl = document.getElementById('confirmModalBtns');
            const modal = document.getElementById('confirmModal');

            if (titleEl) titleEl.textContent = title;
            if (descEl) descEl.textContent = desc;
            if (iconEl) {
                const iconMap = { '❓': 'help_outline', '📥': 'download', '📋': 'playlist_add' };
                const cleanIcon = iconMap[icon] || (typeof icon === 'string' && /^[a-z0-9_]+$/.test(icon) ? icon : 'info');
                iconEl.innerHTML = `<span class="material-symbols-outlined" style="font-size:20px;">${escapeHtml(cleanIcon)}</span>`;
                iconEl.classList.toggle('is-danger', !!isDanger);
                iconEl.style.background = '';
                iconEl.style.color = '';
            }
            if (okBtn) {
                okBtn.textContent = okLabel;
                okBtn.className = isDanger ? 'confirm-btn-danger' : 'confirm-btn-ok';
            }
            if (extraBtn) {
                const hasExtra = Boolean(extraLabel);
                extraBtn.hidden = !hasExtra;
                if (hasExtra) extraBtn.textContent = extraLabel;
            }
            if (btnsEl) {
                btnsEl.classList.toggle('has-extra', Boolean(extraLabel));
            }
            if (modal) {
                window._safeModalOpen(modal);
            }
        });
    }

    function resolveConfirmModal(result) {
        const modal = document.getElementById('confirmModal');
        if (modal) {
            window._safeModalClose(modal, 220);
        }
        if (_confirmResolve) {
            _confirmResolve(result);
            _confirmResolve = null;
        }
    }

    /* ====================================
       ACCOUNTS: EXPORT / IMPORT (전체 및 개별)
       ==================================== */
    function exportAccounts(singleIdx = null) {
        let dataToExport = [];
        let filenameSuffix = '';

        if (singleIdx !== null && registeredAccounts[singleIdx]) {
            dataToExport = [registeredAccounts[singleIdx]];
            filenameSuffix = `_${registeredAccounts[singleIdx].name || 'account'}`;
        } else {
            dataToExport = registeredAccounts;
        }

        if (!dataToExport || !dataToExport.length) {
            showToast('내보낼 계정 없음', 'error', '등록된 계정이 없습니다.', 'error');
            return;
        }

        const safeExportAccounts = dataToExport.map(a => ({
            id: a.id || getAccountStableKey(a),
            name: a.name || '',
            userId: a.userId || '',
            sessionStatus: a.sessionStatus || 'UNKNOWN'
        }));

        const exportObj = {
            _stellaVersion: 'v7.0',
            _type: 'stella_accounts',
            _secretsOmitted: true,
            _exportedAt: new Date().toISOString(),
            _count: safeExportAccounts.length,
            accounts: safeExportAccounts
        };

        const jsonStr = JSON.stringify(exportObj, null, 2);
        const fileName = `stella_accounts${filenameSuffix}_${new Date().toISOString().slice(0,10)}.json`;

        if (window.AndroidBridge && window.AndroidBridge.saveFileNative) {
            const ok = !!window.AndroidBridge.saveFileNative(fileName, jsonStr, "application/json");
            if (ok) showToast('계정 내보내기 완료', 'upload', `${fileName} 다운로드 폴더 저장 완료`, 'success');
            else showToast('파일 저장 실패', 'error', '기기에 계정 백업 파일을 저장하지 못했습니다.', 'error');
        } else {
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            a.click();
            URL.revokeObjectURL(url);
            showToast('계정 내보내기 완료', 'upload', `${fileName} 저장 완료`, 'success');
        }

        appendLog(`[IO] ${dataToExport.length}개 계정 프로필 JSON 내보내기 완료 (${fileName})`, 'success');
    }

    async function handleAccountImport(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        input.value = '';

        try {
            if (typeof file.size === 'number' && file.size > 5 * 1024 * 1024) {
                showToast('파일 크기 초과', 'error', '5MB를 초과하는 파일은 가져올 수 없습니다.', 'error');
                return;
            }
            showLoadingOverlay('계정 파일 분석 중...', file.name, 'file_open');
            updateLoadingOverlay('JSON 구문 분석 중...', 40);

            const text = await file.text();
            if (!text || !text.trim() || text.includes('\u0000')) {
                showToast('파일 형식 오류', 'error', '비어 있거나 손상된 바이너리 파일입니다.', 'error');
                return;
            }
            let parsed = null;
            try {
                parsed = JSON.parse(text);
            } catch(jsonErr) {
                showToast('파일 파싱 실패', 'error', '유효한 JSON 파일이 아닙니다.', 'error');
                return;
            }

            if (parsed && (parsed._type === 'stella_tasks' || (Array.isArray(parsed.tasks) && !Array.isArray(parsed.accounts)))) {
                showToast('파일 유형 불일치', 'error', '예약 작업 백업 파일입니다. 작업 탭에서 가져와 주세요.', 'error');
                return;
            }

            let rawAccounts = [];
            if (parsed && parsed._type === 'stella_accounts' && Array.isArray(parsed.accounts)) {
                rawAccounts = parsed.accounts;
            } else if (Array.isArray(parsed)) {
                rawAccounts = parsed;
            } else if (parsed && Array.isArray(parsed.accounts)) {
                rawAccounts = parsed.accounts;
            } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && (parsed.name || parsed.userId || parsed.phpsessid) && !parsed.targetCourt && !parsed.court) {
                rawAccounts = [parsed];
            } else {
                showToast('가져오기 실패', 'error', '계정 데이터 형식을 인식할 수 없습니다.', 'error');
                return;
            }

            const accounts = rawAccounts.filter(acc =>
                acc && typeof acc === 'object' && !Array.isArray(acc) && (acc.name || acc.userId || acc.phpsessid)
            );

            hideLoadingOverlay();

            if (!accounts.length) {
                showToast('가져오기 실패', 'error', '유효한 계정 데이터가 없습니다.', 'error');
                return;
            }

            const choice = registeredAccounts.length === 0
                ? true
                : await showConfirmModal(
                    '계정 데이터 가져오기',
                    `파일에서 ${accounts.length}개의 계정을 발견했습니다.\n\n기존 등록 계정(${registeredAccounts.length}개)에 병합 추가하시겠습니까?`,
                    '병합 추가 (추천)',
                    false,
                    '📥',
                    '기존 비우고 교체'
                );

            if (choice === false || choice === null) {
                appendLog('[IO] 계정 파일 가져오기가 취소되었습니다.', 'system');
                return;
            }

            if (choice === 'extra') {
                registeredAccounts.length = 0;
                accounts.forEach(acc => {
                    registeredAccounts.push({
                        id: acc.id || nextUid('acc'),
                        name: acc.name || '불러온 계정',
                        userId: acc.userId || '',
                        userPw: acc.userPw || '',
                        phpsessid: acc.phpsessid || '',
                        uniqid: acc.uniqid || ''
                    });
                });
                syncAllCredentialsToNativeVault();
                saveRegisteredAccounts();
                renderRegisteredAccounts();
                populateResvAccountChips(true);
                showToast('계정 대체 완료', 'swap_horiz', `${accounts.length}개 계정으로 교체되었습니다.`, 'success');
                appendLog(`[IO] 계정 데이터 완전 대체 및 보안 볼트 이관 완료 (${accounts.length}개)`, 'success');
            } else {
                const existingKeys = new Set(registeredAccounts.map(a => a.userId || a.name || a.id));
                let added = 0;
                accounts.forEach(acc => {
                    const key = acc.userId || acc.name || acc.id;
                    if (!existingKeys.has(key)) {
                        registeredAccounts.push({
                            id: acc.id || nextUid('acc'),
                            name: acc.name || '불러온 계정',
                            userId: acc.userId || '',
                            userPw: acc.userPw || '',
                            phpsessid: acc.phpsessid || '',
                            uniqid: acc.uniqid || ''
                        });
                        existingKeys.add(key);
                        added++;
                    }
                });
                syncAllCredentialsToNativeVault();
                saveRegisteredAccounts();
                renderRegisteredAccounts();
                populateResvAccountChips(true);
                showToast('계정 병합 완료', 'merge', `${added}개 새 계정 추가 (총 ${registeredAccounts.length}개)`, 'success');
                appendLog(`[IO] 계정 ${added}개 병합 및 보안 볼트 이관 완료 (총 ${registeredAccounts.length}개)`, 'success');
            }
        } catch(e) {
            showToast('가져오기 실패', 'error', e.message || '파일 처리 오류', 'error');
            appendLog(`[IO] 계정 파일 불러오기 오류: ${e.message}`, 'error');
        } finally {
            hideLoadingOverlay();
        }
    }

    /* ====================================
       TASKS: EXPORT / IMPORT (전체 및 개별)
       ==================================== */
    function exportTasks(singleIdx = null) {
        let dataToExport = [];
        let filenameSuffix = '';

        if (singleIdx !== null && accountsData[singleIdx]) {
            dataToExport = [accountsData[singleIdx]];
            filenameSuffix = `_${accountsData[singleIdx].name || 'task'}`;
        } else {
            dataToExport = accountsData;
        }

        if (!dataToExport || !dataToExport.length) {
            showToast('내보낼 작업 없음', 'error', '등록된 예약 작업이 없습니다.', 'error');
            return;
        }

        const safeTasksExport = dataToExport.map(t => {
            const copy = { ...t };
            delete copy.userPw;
            delete copy.phpsessid;
            delete copy.uniqid;
            delete copy.uniq_id;
            return copy;
        });

        const exportObj = {
            _stellaVersion: 'v7.0',
            _type: 'stella_tasks',
            _secretsOmitted: true,
            _exportedAt: new Date().toISOString(),
            _count: safeTasksExport.length,
            customFolders: customFolders,
            tasks: safeTasksExport
        };

        const jsonStr = JSON.stringify(exportObj, null, 2);
        const fileName = `stella_tasks${filenameSuffix}_${new Date().toISOString().slice(0,10)}.json`;

        if (window.AndroidBridge && window.AndroidBridge.saveFileNative) {
            const ok = !!window.AndroidBridge.saveFileNative(fileName, jsonStr, "application/json");
            if (ok) showToast('작업 내보내기 완료', 'upload', `${fileName} 다운로드 폴더 저장 완료`, 'success');
            else showToast('파일 저장 실패', 'error', '기기에 작업 백업 파일을 저장하지 못했습니다.', 'error');
        } else {
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            a.click();
            URL.revokeObjectURL(url);
            showToast('작업 내보내기 완료', 'upload', `${fileName} 저장 완료`, 'success');
        }

        appendLog(`[IO] ${dataToExport.length}개 예약 작업 JSON 내보내기 완료 (${fileName})`, 'success');
    }

    async function handleTaskImport(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        input.value = '';

        try {
            if (typeof file.size === 'number' && file.size > 5 * 1024 * 1024) {
                showToast('파일 크기 초과', 'error', '5MB를 초과하는 파일은 가져올 수 없습니다.', 'error');
                return;
            }
            showLoadingOverlay('작업 파일 분석 중...', file.name, 'file_open');
            updateLoadingOverlay('JSON 구문 분석 중...', 40);

            const text = await file.text();
            if (!text || !text.trim() || text.includes('\u0000')) {
                showToast('파일 형식 오류', 'error', '비어 있거나 손상된 바이너리 파일입니다.', 'error');
                return;
            }
            let parsed = null;
            try {
                parsed = JSON.parse(text);
            } catch(jsonErr) {
                showToast('파일 파싱 실패', 'error', '유효한 JSON 파일이 아닙니다.', 'error');
                return;
            }

            if (parsed && (parsed._type === 'stella_accounts' || (Array.isArray(parsed.accounts) && !Array.isArray(parsed.tasks)))) {
                showToast('파일 유형 불일치', 'error', '계정 백업 파일입니다. 세션 탭에서 가져와 주세요.', 'error');
                return;
            }

            let rawTasks = [];
            let importedFolders = [];

            if (parsed && parsed._type === 'stella_tasks' && Array.isArray(parsed.tasks)) {
                rawTasks = parsed.tasks;
                if (Array.isArray(parsed.customFolders)) importedFolders = parsed.customFolders;
            } else if (Array.isArray(parsed)) {
                rawTasks = parsed;
            } else if (parsed && Array.isArray(parsed.tasks)) {
                rawTasks = parsed.tasks;
            } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.name && (parsed.targetCourt || parsed.court || parsed.targetTime || parsed.time1)) {
                rawTasks = [parsed];
            } else {
                showToast('가져오기 실패', 'error', '작업 데이터 형식을 인식할 수 없습니다.', 'error');
                return;
            }

            const tasks = rawTasks.filter(t =>
                t && typeof t === 'object' && !Array.isArray(t) &&
                (t.name || t.userId || t.accountId || t.court || t.targetCourt || t.date || t.time1 || t.targetTime)
            );

            hideLoadingOverlay();

            if (!tasks.length) {
                showToast('가져오기 실패', 'error', '유효한 작업 데이터가 없습니다.', 'error');
                return;
            }

            const normalizeImportedTask = (rawTask) => {
                const raw = (rawTask && typeof rawTask === 'object') ? { ...rawTask } : {};
                const matchedAcc = findAnyAccountByIdentifier(raw.accountId || raw.userId || raw.name)?.acc;
                raw.id = raw.id || nextUid('task');
                raw.accountId = raw.accountId || matchedAcc?.id || '';
                raw.name = raw.name || matchedAcc?.name || '불러온 작업';
                raw.userId = raw.userId || matchedAcc?.userId || '';
                raw.court = raw.court || raw.targetCourt || '1코트';
                raw.time1 = raw.time1 || raw.targetTime || '07 ~ 08';
                raw.time2 = raw.time2 || '선택안함';
                raw.folder = raw.folder || '기본 그룹';
                raw.enabled = raw.enabled !== false;
                if (!Array.isArray(raw.fallbacks)) raw.fallbacks = [];
                return raw;
            };
            const normalizedTasks = tasks.map(normalizeImportedTask);

            const choice = accountsData.length === 0
                ? true
                : await showConfirmModal(
                    '작업 데이터 가져오기',
                    `파일에서 ${normalizedTasks.length}개의 예약 작업을 발견했습니다.\n\n기존 작업(${accountsData.length}개)에 병합 추가하시겠습니까?`,
                    '병합 추가 (추천)',
                    false,
                    '📋',
                    '기존 비우고 교체'
                );

            if (choice === false || choice === null) {
                appendLog('[IO] 작업 파일 가져오기가 취소되었습니다.', 'system');
                return;
            }

            if (choice === 'extra') {
                accountsData.length = 0;
                normalizedTasks.forEach(t => accountsData.push(t));
                const cleanedFolders = importedFolders.filter(f => typeof f === 'string' && f.trim()).map(f => f.trim());
                const nextFolderSet = new Set(cleanedFolders);
                nextFolderSet.add('기본 그룹');
                accountsData.forEach(t => { if (t.folder) nextFolderSet.add(t.folder); });
                customFolders = Array.from(nextFolderSet);
                syncAllCredentialsToNativeVault();
                autoSave();
                renderCards();
                renderDashboard();
                showToast('작업 대체 완료', 'swap_horiz', `${normalizedTasks.length}개 작업으로 교체되었습니다.`, 'success');
                appendLog(`[IO] 예약 작업 완전 대체 완료 (${normalizedTasks.length}개)`, 'success');
            } else {
                normalizedTasks.forEach(t => accountsData.push(t));
                const nextFolderSet = new Set(customFolders);
                nextFolderSet.add('기본 그룹');
                importedFolders.filter(f => typeof f === 'string' && f.trim()).forEach(f => nextFolderSet.add(f.trim()));
                normalizedTasks.forEach(t => { if (t.folder) nextFolderSet.add(t.folder); });
                customFolders = Array.from(nextFolderSet);
                syncAllCredentialsToNativeVault();
                autoSave();
                renderCards();
                renderDashboard();
                showToast('작업 병합 완료', 'task_alt', `${normalizedTasks.length}개 작업 추가 (총 ${accountsData.length}개)`, 'success');
                appendLog(`[IO] 예약 작업 ${normalizedTasks.length}개 병합 추가 완료`, 'success');
            }
        } catch(e) {
            showToast('가져오기 실패', 'error', e.message || '파일 처리 오류', 'error');
            appendLog(`[IO] 작업 파일 불러오기 오류: ${e.message}`, 'error');
        } finally {
            hideLoadingOverlay();
        }
    }

    function triggerImport() {
        const input = document.getElementById('taskImportInput');
        if (input) input.click();
    }

    /* === Auto Save === */
    function autoSave() {
        const cleaned = accountsData.map(scrubSecretFieldsForStorage);
        safeSetStorageJson('aurora_accounts', cleaned);
        safeSetStorageJson('aurora_custom_folders', customFolders);
        bumpUiStateVersion();
    }

    /* === Render Dashboard === */
    function renderDashboard() {
        const totalTasksEl = document.getElementById('dash-total-tasks');
        if (totalTasksEl) totalTasksEl.textContent = accountsData.length;
        
        const allFolders = getAllFolders();
        const totalFoldersEl = document.getElementById('dash-total-folders');
        if (totalFoldersEl) totalFoldersEl.textContent = allFolders.length;

        const baseAccounts = getUniqueBaseAccounts();
        const totalAccsEl = document.getElementById('dash-total-accs');
        if (totalAccsEl) totalAccsEl.textContent = baseAccounts.length;

        let activeBooked = 0;
        let available = 0;
        baseAccounts.forEach(a => {
            if (hasActiveReservation(a)) activeBooked++;
            else if (getAccountReservationStatus(a) === 'available') available++;
        });
        const recent = baseAccounts.length - activeBooked - available;

        const bookedEl = document.getElementById('dash-booked-accs');
        if (bookedEl) bookedEl.textContent = activeBooked;

        const availEl = document.getElementById('dash-avail-accs');
        if (availEl) availEl.textContent = available;

        const recentEl = document.getElementById('dash-recent-accs');
        if (recentEl) recentEl.textContent = recent;

        const courtCounts = { '1코트': 0, '2코트': 0, '3코트': 0, '4코트': 0 };
        const folderCounts = new Map();
        let activeCount = 0;
        let warnCount = 0;
        const refNow = new Date();
        accountsData.forEach(a => {
            if (a.enabled !== false) activeCount++;
            if (getTaskValidationWarnings(a, refNow).some(w => w.level === 'error')) warnCount++;
            if (courtCounts[a.court] !== undefined) courtCounts[a.court]++;
            const fname = a.folder || '기본 그룹';
            folderCounts.set(fname, (folderCounts.get(fname) || 0) + 1);
        });

        const readyEl = document.getElementById('dash-ready-summary');
        if (readyEl) {
            if (isTimerWaiting && scheduledTargetTime) {
                const dt = new Date(scheduledTargetTime);
                const tStr = `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}:${String(dt.getSeconds()).padStart(2,'0')}`;
                readyEl.textContent = `예약 타이머 가동 중 · 목표 ${tStr} (${activeCount}개 작업 대기)`;
            } else if (accountsData.length === 0) {
                readyEl.textContent = '등록된 예약 작업이 없습니다. 작업 추가 또는 스마트 배정으로 시작하세요.';
            } else if (warnCount > 0) {
                readyEl.textContent = `대기 ${activeCount}개 작업 준비됨 (세션·시간 점검 필요 ${warnCount}건)`;
            } else {
                readyEl.textContent = `대기 ${activeCount}개 작업 준비 완료 · 에이전트 ${agentSwarmConfig.agentCount}기 대기`;
            }
        }

        const courtBarsContainer = document.getElementById('dash-court-bars');
        if (courtBarsContainer) {
            const maxCourt = Math.max(...Object.values(courtCounts), 1);
            const courtHtml = ['1코트', '2코트', '3코트', '4코트'].map(court => {
                const count = courtCounts[court];
                const pct = Math.round((count / maxCourt) * 100);
                return `
                <div class="dist-row">
                    <span style="width:45px;font-weight:500;">${court}</span>
                    <div class="dist-track"><div class="dist-bar" style="width:${pct}%;"></div></div>
                    <span style="width:30px;text-align:right;font-family:'Roboto Mono';font-weight:600;">${count}건</span>
                </div>`;
            }).join('');
            if (courtBarsContainer.dataset?.sig !== courtHtml) {
                courtBarsContainer.innerHTML = courtHtml;
                if (courtBarsContainer.dataset) courtBarsContainer.dataset.sig = courtHtml;
            }
        }

        const folderSumContainer = document.getElementById('dash-folder-summary');
        if (folderSumContainer) {
            const folderHtml = !allFolders.length
                ? '<div style="grid-column:1/-1;font-size:11.5px;color:var(--md-on-surface-variant);text-align:center;padding:8px;">생성된 폴더가 없습니다.</div>'
                : allFolders.map(f => {
                    const count = folderCounts.get(f) || 0;
                    return `
                    <div class="folder-mini-item" onclick="switchTab('tasks')">
                        <div style="display:flex;align-items:center;gap:5px;min-width:0;flex:1;">
                            <span class="material-symbols-outlined" style="font-size:15px;color:var(--md-primary);flex-shrink:0;">folder</span>
                            <span style="font-size:11.5px;font-weight:600;color:var(--md-on-surface);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(f)}</span>
                        </div>
                        <span style="font-size:10.5px;font-family:'Roboto Mono',monospace;font-weight:700;color:var(--md-primary);flex-shrink:0;">${count}</span>
                    </div>`;
                }).join('');
            if (folderSumContainer.dataset?.sig !== folderHtml) {
                folderSumContainer.innerHTML = folderHtml;
                if (folderSumContainer.dataset) folderSumContainer.dataset.sig = folderHtml;
            }
        }
    }

    window.onServerPingResult = function(jsonStr) {
        try {
            const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
            const pingEl = document.getElementById('dash-ping-val');
            const clockEl = document.getElementById('dash-clock-sync-val');
            const badgeEl = document.getElementById('dash-conn-badge');
            const latency = Number(res.latencyMs) || 0;
            const host = (res.baseUrl || serverConfig.baseUrl || '').replace(/^https?:\/\//, '').split('/')[0];

            serverConfig.lastLatencyMs = latency;
            if (res.success && Number(res.serverDateEpochMs) > 0) {
                serverConfig.clockSkewMs = Number(res.clockSkewMs) || 0;
                serverConfig.clockUncertaintyMs = Number(res.clockUncertaintyMs) || 500;
                saveServerConfigState();
                if (isTimerWaiting && scheduledTargetTime && serverConfig.clockSyncEnabled) {
                    const rawTargetTs = Number(localStorage.getItem('aurora_raw_target_time') || 0);
                    if (rawTargetTs > 0) {
                        const nextTarget = Math.max(Date.now() + 50, computeClockAdjustedTargetMs(rawTargetTs));
                        if (Math.abs(nextTarget - scheduledTargetTime) >= 100) {
                            scheduledTargetTime = nextTarget;
                            localStorage.setItem('aurora_scheduled_target_time', String(nextTarget));
                            syncActiveBackgroundSchedule();
                            appendLog(`[SYNC] 서버 시차 재반영 (${serverConfig.clockSkewMs >= 0 ? '+' : ''}${serverConfig.clockSkewMs}ms)`, 'system');
                        }
                    }
                }
            }
            if (pingEl) {
                pingEl.textContent = '';
                const valSpan = document.createElement('span');
                valSpan.textContent = res.success
                    ? `${latency}ms (HTTP ${res.statusCode})`
                    : `연결 실패 (${res.message || '오류'})`;
                valSpan.style.color = res.success ? (latency < 200 ? 'var(--contrast-success)' : 'var(--md-on-surface)') : 'var(--contrast-danger)';
                pingEl.appendChild(valSpan);
            }
            if (clockEl) {
                if (res.serverDateEpochMs > 0) {
                    const skew = Number(res.clockSkewMs) || 0;
                    const unc = Number(res.clockUncertaintyMs) || 500;
                    const sign = skew >= 0 ? '+' : '';
                    clockEl.textContent = `서버 Date 경계 기준 ${sign}${skew}ms (±${unc}ms)`;
                } else {
                    clockEl.textContent = '로컬 KST (Date 헤더 없음)';
                }
            }
            if (badgeEl) {
                badgeEl.textContent = res.success ? `● HTTP ${res.statusCode} 실측 완료` : '● 연결 오류';
                badgeEl.style.color = res.success ? 'var(--contrast-success)' : 'var(--contrast-danger)';
            }
            if (res.success) {
                showToast('서버 응답 실측 완료', 'speed', `${host}: ${latency}ms (HTTP ${res.statusCode})`, 'success');
                appendLog(`[PING] ${host} 실측 응답: ${latency}ms (HTTP ${res.statusCode})`, 'success');
            } else {
                showToast('서버 연결 실패', 'error', res.message || '네트워크를 확인하세요', 'error');
                appendLog(`[PING] ${host} 연결 실패: ${res.message}`, 'error');
            }
        } catch (e) {
            appendLog(`[PING] 응답 파싱 오류: ${e.message}`, 'error');
        }
    };

    function testDbgtaPing() {
        const pingEl = document.getElementById('dash-ping-val');
        if (pingEl) pingEl.textContent = '응답 측정 중...';

        if (window.AndroidBridge && window.AndroidBridge.pingServerNative) {
            window.AndroidBridge.pingServerNative(serverConfig.baseUrl);
        } else {
            onServerPingResult({
                success: false,
                baseUrl: serverConfig.baseUrl,
                statusCode: -1,
                latencyMs: 0,
                serverDateEpochMs: 0,
                clockSkewMs: 0,
                message: '네이티브 브리지 환경(Android)에서 실제 HTTP 측정이 수행됩니다.'
            });
        }
    }

    function getAllFolders() {
        const usedFolders = accountsData.map(a => a.folder || '기본 그룹');
        const set = new Set([...customFolders, ...usedFolders]);
        return Array.from(set);
    }


    function renderCards() {
        const c = document.getElementById('taskCardList');
        if (!c) return;
        const schedTasksEl = document.getElementById('sched-tasks');
        if (schedTasksEl) schedTasksEl.textContent = accountsData.length;

        const allFolders = getAllFolders();
        const dl = document.getElementById('folderOptions');
        if (dl) {
            const dlHtml = allFolders.map(f => `<option value="${escapeAttr(f)}">`).join('');
            if (dl.dataset?.sig !== dlHtml) {
                dl.innerHTML = dlHtml;
                if (dl.dataset) dl.dataset.sig = dlHtml;
            }
        }

        if (!accountsData.length && !allFolders.length) {
            const emptyHtml = '<div class="empty"><span class="material-symbols-outlined">playlist_add</span><p>등록된 예약 작업이 없습니다.<br>우측 하단의 <strong>+</strong> 버튼으로 작업을 추가하세요.</p></div>';
            if (c.dataset?.sig !== emptyHtml) {
                c.innerHTML = emptyHtml;
                if (c.dataset) c.dataset.sig = emptyHtml;
            }
            return;
        }

        const folderTaskMap = new Map();
        const refNow = new Date();
        accountsData.forEach((a, idx) => {
            const fname = a.folder || '기본 그룹';
            let list = folderTaskMap.get(fname);
            if (!list) { list = []; folderTaskMap.set(fname, list); }
            list.push({ a, originalIndex: idx });
        });

        const collapsedSet = new Set(collapsedFolders);
        const folderParts = allFolders.map(folderName => {
            const folderTasks = folderTaskMap.get(folderName) || [];
            const taskItemsHtml = folderTasks.length
                ? folderTasks.map(({ a, originalIndex: i }) => {
                    const sidStr = (a.phpsessid ? String(a.phpsessid) : '').trim();
                    const sp = a.maskedSession
                        ? `${a.maskedSession}`
                        : (a.hasSession ? '보안 세션 보관됨' : (sidStr.length > 8 ? sidStr.substring(0, 6) + '••' : (sidStr || '세션 없음')));
                    const isEnabled = a.enabled !== false;
                    const timeSlots = [a.time1, (a.time2 && a.time2 !== '선택안함') ? a.time2 : ''].filter(Boolean);
                    const timeSummaryHtml = timeSlots.map(s => `<span class="task-slot-token">${escapeHtml(s)}</span>`).join(', ');
                    const taskWarns = getTaskValidationWarnings(a, refNow);
                    const execStateCode = normalizeTaskExecState(a.execState || 'REGISTERED');
                    const execMeta = getTaskExecStateMeta(execStateCode);
                    const stateReasonTitle = a.execStateReason ? ` title="${escapeAttr(a.execStateReason)}"` : '';
                    const statePillHtml = `<span class="badge task-state-pill tone-${escapeAttr(execMeta.tone)}" data-exec-state="${escapeAttr(execStateCode)}"${stateReasonTitle}>${escapeHtml(execMeta.label)}</span>`;
                    const recoverBtnHtml = execMeta.canVerifyRecover
                        ? `<button class="task-btn task-recover-btn" data-task-action="verify_recover" data-task-idx="${i}" title="실서버 예약 확인 후 복구"><span class="material-symbols-outlined" style="font-size:17px;color:var(--contrast-danger);">fact_check</span></button>`
                        : '';
                    const warnBadgesHtml = taskWarns.map(w =>
                        `<span class="badge task-warn-pill ${w.level === 'error' ? 'badge-danger' : ''}">${escapeHtml(w.text)}</span>`
                    ).join('');
                    const fbLabel = a.fallbackPolicy === 'NONE' ? '고정' : (a.fallbackPolicy === 'NEAR_TIME_ANY_COURT' ? '인접시간 대체' : '타코트 대체');

                    return `
                <div class="task-card" data-exec-state="${escapeAttr(execStateCode)}">
                    <div class="task-hdr">
                        <div class="task-info">
                            <input type="checkbox" class="task-cb" data-folder="${escapeAttr(folderName)}" data-index="${i}" ${isEnabled ? 'checked' : ''}>
                            <button type="button" class="task-info-btn" data-task-action="detail" data-task-idx="${i}" style="min-width:0;flex:1;background:transparent;border:0;padding:0;text-align:left;color:inherit;font:inherit;cursor:pointer;">
                                <div class="task-name">${escapeHtml(a.name)}</div>
                                <div class="task-session">${escapeHtml(a.court)} · ${escapeHtml(a.date)} · ${timeSummaryHtml}</div>
                            </button>
                        </div>
                        <div class="task-actions">
                            ${recoverBtnHtml}
                            <button class="task-btn" data-task-action="inspect" data-task-idx="${i}" title="예약 조회"><span class="material-symbols-outlined" style="font-size:17px;color:var(--md-primary);">event_available</span></button>
                            <button class="task-btn" data-task-action="duplicate" data-task-idx="${i}" title="작업 복제" aria-label="작업 복제"><span class="material-symbols-outlined" style="font-size:17px;">content_copy</span></button>
                            <button class="task-btn" data-task-action="move" data-task-idx="${i}" title="폴더 이동"><span class="material-symbols-outlined" style="font-size:17px;">drive_file_move</span></button>
                            <button class="task-btn" data-task-action="edit" data-task-idx="${i}" title="수정"><span class="material-symbols-outlined" style="font-size:17px;">edit</span></button>
                            <button class="task-btn" data-task-action="delete" data-task-idx="${i}" title="삭제"><span class="material-symbols-outlined" style="font-size:17px;">delete</span></button>
                        </div>
                    </div>
                    <div class="task-badges">
                        ${statePillHtml}
                        <span class="badge">${escapeHtml(fbLabel)}</span>
                        <span class="badge badge-time">${escapeHtml(sp)}${a.lastRun ? ' · ' + escapeHtml(a.lastRun) : ''}</span>
                        ${warnBadgesHtml}
                    </div>
                </div>`;
                }).join('')
                : '<div style="font-size:12px;color:var(--md-on-surface-variant);text-align:center;padding:16px;">폴더가 비어 있습니다.</div>';

            const isCollapsed = collapsedSet.has(folderName);
            return `
            <div class="folder-card ${isCollapsed ? 'collapsed' : ''}" data-folder-card="${escapeAttr(folderName)}">
                <div class="folder-header" data-folder-action="collapse" data-folder="${escapeAttr(folderName)}">
                    <div class="folder-title-box">
                        <span class="material-symbols-outlined folder-chevron">expand_more</span>
                        <span class="material-symbols-outlined" style="font-size:20px;color:var(--md-primary);">folder</span>
                        <span class="folder-title">${escapeHtml(folderName)}</span>
                        <span class="folder-count">${folderTasks.length}</span>
                    </div>
                    <div class="folder-actions">
                        <button class="task-btn" data-folder-action="rename" data-folder="${escapeAttr(folderName)}" title="폴더 이름 변경"><span class="material-symbols-outlined" style="font-size:18px;">edit_note</span></button>
                        <button class="task-btn" data-folder-action="delete" data-folder="${escapeAttr(folderName)}" title="폴더 삭제"><span class="material-symbols-outlined" style="font-size:18px;">folder_delete</span></button>
                        <button class="btn btn-tonal btn-sm" data-folder-action="select" data-folder="${escapeAttr(folderName)}">선택</button>
                        <button class="btn btn-filled btn-sm" data-folder-action="run" data-folder="${escapeAttr(folderName)}"><span class="material-symbols-outlined" style="font-size:14px;">play_arrow</span>실행</button>
                    </div>
                </div>
                <div class="folder-body"><div class="folder-body-inner">${taskItemsHtml}</div></div>
            </div>`;
        });

        const finalHtml = folderParts.join('');
        if (c.dataset?.sig !== finalHtml) {
            c.innerHTML = finalHtml;
            if (c.dataset) c.dataset.sig = finalHtml;
        }

        if (!c.dataset.delegatedBound) {
            c.dataset.delegatedBound = '1';
            c.addEventListener('change', (e) => {
                const cb = e.target.closest('.task-cb');
                if (cb) {
                    const idx = parseInt(cb.dataset.index, 10);
                    if (accountsData[idx]) {
                        accountsData[idx].enabled = !!cb.checked;
                        autoSave();
                        if (typeof renderSchedTargetPreview === 'function') renderSchedTargetPreview();
                        window.renderWorkBoard?.(false);
                        window.syncFolioConsole?.();
            bumpUiStateVersion();
                    }
                }
            });
            c.addEventListener('click', (e) => {
                const taskBtn = e.target.closest('[data-task-action]');
                if (taskBtn) {
                    const idx = parseInt(taskBtn.dataset.taskIdx, 10);
                    const act = taskBtn.dataset.taskAction;
                    if (act === 'detail') window.openWorkDetail?.(idx);
                    else if (act === 'verify_recover') recoverTaskViaServerVerify(idx);
                    else if (act === 'inspect') inspectAccountReservation(idx);
                    else if (act === 'duplicate') duplicateTask(idx);
                    else if (act === 'move') openMoveModal(idx);
                    else if (act === 'edit') openModal(idx);
                    else if (act === 'delete') deleteCard(idx);
                    return;
                }
                const folderBtn = e.target.closest('[data-folder-action]');
                if (folderBtn) {
                    const fn = folderBtn.dataset.folder || '기본 그룹';
                    const act = folderBtn.dataset.folderAction;
                    if (act === 'collapse') {
                        if (!e.target.closest('.folder-actions')) toggleFolderCollapse(fn, e);
                    } else {
                        e.stopPropagation();
                        if (act === 'rename') renameFolderPrompt(fn);
                        else if (act === 'delete') deleteFolderPrompt(fn);
                        else if (act === 'select') toggleFolderSelect(fn);
                        else if (act === 'run') handleRunFolderExecution(folderBtn, fn);
                    }
                }
            });
        }

        // Update Toggle All Folders Icon
        const icon = document.getElementById('toggleAllFoldersIcon');
        if (icon && allFolders.length) {
            const isAllCollapsed = allFolders.every(f => collapsedFolders.includes(f));
            icon.textContent = isAllCollapsed ? 'unfold_more' : 'unfold_less';
        }

        autoSave();
        renderDashboard();
        if (typeof renderSchedTargetPreview === 'function') renderSchedTargetPreview();
    }

    function toggleFolderCollapse(folderName, e) {
        if (e && e.target && e.target.closest('.folder-actions')) return;

        const idx = collapsedFolders.indexOf(folderName);
        const nowCollapsed = idx < 0;
        if (idx >= 0) {
            collapsedFolders.splice(idx, 1);
        } else {
            collapsedFolders.push(folderName);
        }
        localStorage.setItem('aurora_collapsed_folders', JSON.stringify(collapsedFolders));
        const listEl = document.getElementById('taskCardList');
        const card = listEl && Array.from(listEl.children || []).find(el => el.dataset?.folderCard === folderName);
        if (card) {
            window.tecoHaptic?.('tick');
            card.classList.toggle('collapsed', nowCollapsed);
            if (listEl.dataset) delete listEl.dataset.sig;
            const icon = document.getElementById('toggleAllFoldersIcon');
            const allFolders = getAllFolders();
            if (icon && allFolders.length) {
                icon.textContent = allFolders.every(f => collapsedFolders.includes(f)) ? 'unfold_more' : 'unfold_less';
            }
            return;
        }
        renderCards();
    }

    function toggleAllFoldersCollapse() {
        const allFolders = getAllFolders();
        if (!allFolders.length) return;

        const isAllCollapsed = allFolders.every(f => collapsedFolders.includes(f));
        if (isAllCollapsed) {
            collapsedFolders = [];
            showToast('모든 폴더 펼치기', 'unfold_more');
        } else {
            collapsedFolders = [...allFolders];
            showToast('모든 폴더 접기', 'unfold_less');
        }
        localStorage.setItem('aurora_collapsed_folders', JSON.stringify(collapsedFolders));
        const listEl = document.getElementById('taskCardList');
        const cards = listEl ? Array.from(listEl.children || []).filter(el => el.classList?.contains('folder-card')) : [];
        if (cards.length) {
            const collapsedSet = new Set(collapsedFolders);
            cards.forEach(card => card.classList.toggle('collapsed', collapsedSet.has(card.dataset?.folderCard || '')));
            if (listEl.dataset) delete listEl.dataset.sig;
            const icon = document.getElementById('toggleAllFoldersIcon');
            if (icon) icon.textContent = !isAllCollapsed ? 'unfold_more' : 'unfold_less';
            return;
        }
        renderCards();
    }

    function toggleFolderSelect(folderName) {
        const cbs = Array.from(document.querySelectorAll('.task-cb')).filter(cb => cb.dataset.folder === folderName);
        const allChecked = cbs.every(cb => cb.checked);
        cbs.forEach(cb => {
            cb.checked = !allChecked;
            const idx = parseInt(cb.dataset.index, 10);
            if (accountsData[idx]) accountsData[idx].enabled = !allChecked;
        });
        autoSave();
        if (typeof renderSchedTargetPreview === 'function') renderSchedTargetPreview();
        window.renderWorkBoard?.(false);
        window.syncFolioConsole?.();
    }

    /* === Folder Management Actions === */
    async function addNewFolderPrompt() {
        const name = await window.showInputModal?.('새 폴더 만들기', '작업을 묶어서 관리할 새 폴더 이름을 입력하세요.', '', '예: 주말 오전반', '추가');
        if (!name || !String(name).trim()) return;
        const trimmed = String(name).trim();
        if (!customFolders.includes(trimmed)) {
            customFolders.push(trimmed);
            autoSave();
            renderCards();
            window.renderWorkBoard?.(true);
            window.syncFolioConsole?.();
            bumpUiStateVersion();
            appendLog(`[SYS] 새 폴더 '${trimmed}' 생성 완료.`, 'system');
        } else {
            window.openDetailNotice?.('중복 폴더', `'${trimmed}' 이름의 폴더가 이미 존재합니다.`);
        }
    }

    async function renameFolderPrompt(oldName) {
        const newName = await window.showInputModal?.('폴더 이름 변경', `'${oldName}' 폴더의 새 이름을 입력하세요.`, oldName, '새 폴더 이름', '변경');
        if (!newName || !String(newName).trim() || String(newName).trim() === oldName) return;
        const trimmed = String(newName).trim();

        const idx = customFolders.indexOf(oldName);
        if (idx >= 0) customFolders[idx] = trimmed;
        else customFolders.push(trimmed);

        accountsData.forEach(a => {
            if ((a.folder || '기본 그룹') === oldName) a.folder = trimmed;
        });

        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);
        window.syncFolioConsole?.();
        appendLog(`[SYS] 폴더명이 '${oldName}'에서 '${trimmed}'(으)로 변경되었습니다.`, 'system');
    }

    async function deleteFolderPrompt(folderName) {
        const count = accountsData.filter(a => (a.folder || '기본 그룹') === folderName).length;
        const ok = await showConfirmModal(
            '폴더 삭제 확인',
            `'${folderName}' 폴더와 포함된 작업 ${count}건을 모두 삭제할까요?`,
            '모두 삭제',
            true,
            'delete'
        );
        if (!ok) return;

        customFolders = customFolders.filter(f => f !== folderName);
        accountsData = accountsData.filter(a => (a.folder || '기본 그룹') !== folderName);
        collapsedFolders = collapsedFolders.filter(f => f !== folderName);
        localStorage.setItem('aurora_collapsed_folders', JSON.stringify(collapsedFolders));

        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);
        window.renderDashboard?.();
        window.refreshHub?.();
        window.syncFolioConsole?.();
        appendLog(`[SYS] '${folderName}' 폴더 및 포함된 ${count}개 작업이 완전히 삭제되었습니다.`, 'system');
        showToast('폴더 및 작업 삭제 완료', 'delete');
    }

    /* === Move Task to Folder === */
    function openMoveModal(idx) {
        moveTargetIndex = idx;
        const m = document.getElementById('moveModal');
        document.getElementById('move_target_folder').value = accountsData[idx].folder || '기본 그룹';
        window._safeModalOpen(m);
    }
    function closeMoveModal() {
        window._safeModalClose(document.getElementById('moveModal'), 240);
    }
    function handleMoveOverlay(e) { if (e.target === e.currentTarget) closeMoveModal(); }

    function confirmMoveFolder() {
        const moveModal = document.getElementById('moveModal');
        if (moveModal?.dataset.closing === '1') return;
        if (moveTargetIndex < 0 || !accountsData[moveTargetIndex]) return;
        const targetFolder = document.getElementById('move_target_folder').value.trim() || '기본 그룹';

        accountsData[moveTargetIndex].folder = targetFolder;
        if (!customFolders.includes(targetFolder)) customFolders.push(targetFolder);

        closeMoveModal();
        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);
        window.refreshHub?.();
        window.syncFolioConsole?.();
        appendLog(`[SYS] '${accountsData[moveTargetIndex].name}' 작업이 '${targetFolder}'(으)로 이동되었습니다.`, 'system');
        showToast('폴더 이동 완료', 'drive_file_move', targetFolder, 'success');
    }

    /* === Modal (Add / Edit) === */
    function populateModalAccountPicker(currentEditIdx = -1) {
        const picker = document.getElementById('m_account_picker');
        if (!picker) return;

        const available = [];
        const inUse = [];

        registeredAccounts.forEach((acc, i) => {
            const alreadyInTasks = isAccountAlreadyInTaskList(acc, null, currentEditIdx);
            const label = acc.userId ? `${acc.name} (${acc.userId})` : acc.name;
            if (alreadyInTasks) {
                inUse.push({ idx: i, label });
            } else {
                available.push({ idx: i, label });
            }
        });

        let html = '<option value="new">+ 새 계정 직접 입력하기</option>';
        if (available.length > 0) {
            html += `<optgroup label="✅ 작업 등록 가능한 계정 (${available.length}개)">`;
            available.forEach(a => {
                html += `<option value="${a.idx}">${escapeHtml(a.label)}</option>`;
            });
            html += `</optgroup>`;
        } else {
            html += `<optgroup label="⚠️ 등록 가능한 잔여 계정 없음">`;
            html += `<option value="none" disabled>(모든 계정이 이미 작업에 등록되어 있습니다)</option>`;
            html += `</optgroup>`;
        }
        if (inUse.length > 0) {
            html += `<optgroup label="⛔ 이미 작업 등록된 계정 (${inUse.length}개 - 중복 선택 불가)">`;
            inUse.forEach(a => {
                html += `<option value="${a.idx}" disabled style="color:var(--md-outline);background:var(--md-surface-container-high);">[작업 등록됨] ${escapeHtml(a.label)}</option>`;
            });
            html += `</optgroup>`;
        }
        picker.innerHTML = html;
        picker.value = 'new';
    }

    function onAccountPickerSelect(val) {
        if (val === 'new' || val === 'none') return;
        const idx = parseInt(val);
        const a = registeredAccounts[idx];
        if (!a) return;

        if (isAccountAlreadyInTaskList(a, null, editIndex)) {
            showToast('작업 등록 불가', 'error', `'${a.name}' 계정은 이미 작업 목록에 등록되어 있습니다. (1계정 1작업)`, 'error');
            window.openDetailNotice?.('작업 등록 불가', `'${a.name}' 계정은 이미 다른 예약 작업에 등록되어 있습니다. (1계정 1작업 원칙)`);
            document.getElementById('m_account_picker').value = 'new';
            ['m_name','m_user_id','m_user_pw','m_php','m_uniq'].forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.value = '';
                    if (id === 'm_name') el.dataset.autofilledName = '';
                }
            });
            return;
        }

        _pendingTaskModalVaultId = a.id || '';
        refreshNativeVaultStatus(_pendingTaskModalVaultId, a);
        const nameEl = document.getElementById('m_name');
        if (nameEl) {
            const curName = nameEl.value.trim();
            const prevAuto = (nameEl.dataset.autofilledName || '').trim();
            // Keep pre-populated/cloned or manually entered task names intact; auto-fill only when blank or previously auto-filled
            if (!curName || (prevAuto && curName === prevAuto)) {
                nameEl.value = a.name || '';
                nameEl.dataset.autofilledName = a.name || '';
            }
        }
        document.getElementById('m_user_id').value = a.userId || '';
        document.getElementById('m_user_pw').value = '';
        document.getElementById('m_user_pw').placeholder = a.hasPassword ? '보관됨 (변경 시 입력)' : '비밀번호';
        document.getElementById('m_php').value = a.phpsessid || '';
        document.getElementById('m_php').placeholder = a.hasSession ? `Keystore 저장됨 (${a.maskedSession || '유효'})` : '로그인 세션 쿠키 값';
        document.getElementById('m_uniq').value = a.uniqid || '';
        document.getElementById('m_uniq').placeholder = a.hasSession ? 'Keystore 암호화 보관됨' : '사용자 고유 ID 값';
        showToast('계정 프로필 자동 바인딩', 'account_circle', `'${a.name}' 계정 정보가 적용되었습니다.`, 'info');
    }

    function openModal(idx) {
        editIndex = idx;
        window._pendingTaskModalSessionVid = '';
        const m = document.getElementById('modal');
        document.getElementById('modalTitle').textContent = idx >= 0 ? '작업 수정' : '새 예약 작업';
        populateModalAccountPicker(idx);

        if (idx >= 0) {
            const a = accountsData[idx];
            _pendingTaskModalVaultId = a.accountId || a.id || '';
            refreshNativeVaultStatus(_pendingTaskModalVaultId, a);
            document.getElementById('m_folder').value = a.folder || '기본 그룹';
            const editNameEl = document.getElementById('m_name');
            editNameEl.value = a.name;
            editNameEl.dataset.autofilledName = '';
            document.getElementById('m_date').value = a.date;
            document.getElementById('m_user_id').value = a.userId || '';
            document.getElementById('m_user_pw').value = '';
            document.getElementById('m_user_pw').placeholder = a.hasPassword ? '보관됨 (변경 시 입력)' : '비밀번호';
            document.getElementById('m_php').value = a.phpsessid || '';
            document.getElementById('m_php').placeholder = a.hasSession ? `Keystore 저장됨 (${a.maskedSession || '유효'})` : '로그인 세션 쿠키 값';
            document.getElementById('m_uniq').value = a.uniqid || '';
            document.getElementById('m_uniq').placeholder = a.hasSession ? 'Keystore 암호화 보관됨' : '사용자 고유 ID 값';
            selectModalCourt(a.court || '2코트');
            selectModalTime1(a.time1 || '07 ~ 08');
            selectModalTime2(a.time2 || '선택안함');
            const fbSel = document.getElementById('m_fallback_policy');
            if (fbSel) fbSel.value = a.fallbackPolicy || 'SAME_TIME_OTHER_COURT';
            const availBox = document.getElementById('m_live_availability_box') || document.getElementById('m_avail_preview');
            if (availBox) availBox.textContent = '선택한 날짜의 현재 예약 가능 시간대를 서버에서 조회할 수 있습니다.';

            const picker = document.getElementById('m_account_picker');
            if (picker) {
                const matchIdx = registeredAccounts.findIndex(r => 
                    (a.accountId && r.id === a.accountId) ||
                    (a.userId && r.userId && a.userId.toLowerCase() === r.userId.toLowerCase()) ||
                    (a.phpsessid && a.uniqid && r.phpsessid === a.phpsessid && r.uniqid === a.uniqid) ||
                    (!isGenericPlaceholderName(a.name) && !isGenericPlaceholderName(r.name) && cleanAccountName(a.name) === cleanAccountName(r.name))
                );
                if (matchIdx >= 0) picker.value = String(matchIdx);
                else picker.value = 'new';
            }
        } else {
            _pendingTaskModalVaultId = nextUid('acc');
            ['m_name','m_user_id','m_user_pw','m_php','m_uniq'].forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.value = '';
                    if (id === 'm_name') el.dataset.autofilledName = '';
                }
            });
            setModalDatePreset('next_week_sun');
            selectModalCourt('2코트');
            selectModalTime1('07 ~ 08');
            selectModalTime2('선택안함');
            const fbSel = document.getElementById('m_fallback_policy');
            if (fbSel) fbSel.value = 'SAME_TIME_OTHER_COURT';
            const availBox = document.getElementById('m_live_availability_box') || document.getElementById('m_avail_preview');
            if (availBox) availBox.textContent = '선택한 날짜의 현재 예약 가능 시간대를 서버에서 조회할 수 있습니다.';
            const picker = document.getElementById('m_account_picker');
            if (picker) picker.value = 'new';
        }

        updateModalRuleWarning();
        window._safeModalOpen(m);
        window.twInitOnOpen?.(idx, idx >= 0 ? accountsData[idx] : null);
        window.syncUnifiedPickers?.();
    }
    function closeModal() {
        window._safeModalClose(document.getElementById('modal'), 240);
    }
    function handleOverlay(e) { if (e.target === e.currentTarget) closeModal(); }

    function autoFetchCookieForModal() {
        const idVal = document.getElementById('m_user_id').value.trim();
        const pwVal = document.getElementById('m_user_pw').value.trim();
        const existingTask = editIndex >= 0 ? accountsData[editIndex] : null;
        const pickerVal = document.getElementById('m_account_picker')?.value || 'new';
        const pickedAcc = (pickerVal !== 'new' && pickerVal !== 'none') ? registeredAccounts[parseInt(pickerVal, 10)] : null;
        const matchedReg = pickedAcc || (idVal ? registeredAccounts.find(r => r.userId && r.userId.toLowerCase() === idVal.toLowerCase()) : null);
        const vaultId = (matchedReg && matchedReg.id) || (existingTask && (existingTask.accountId || existingTask.id)) || _pendingTaskModalVaultId || nextUid('acc');
        _pendingTaskModalVaultId = vaultId;
        let nativeHasPw = false;
        if (window.AndroidBridge && window.AndroidBridge.getAccountCredentialStatusNative) {
            try {
                const st = JSON.parse(window.AndroidBridge.getAccountCredentialStatusNative(vaultId) || '{}');
                nativeHasPw = !!st.hasPassword;
            } catch (_) {}
        }
        const hasVaultPw = !!(nativeHasPw || (existingTask && existingTask.hasPassword) || (matchedReg && matchedReg.hasPassword));

        if (!idVal || (!pwVal && !hasVaultPw)) {
            window.openDetailNotice?.('입력 확인', '자동 로그인을 진행할 아이디(ID)와 비밀번호(PW)를 입력해주세요.');
            return;
        }

        const targetLoginUrl = `${getReservationBaseUrl()}/m/login.php`;
        showToast('자동 로그인 진행 중', 'key_visualizer', `'${idVal}' 계정 로그인 시도 중...`, 'info');
        appendLog(`[AUTH] '${idVal}' 계정 자동 로그인 시도 중... (${targetLoginUrl})`, 'system');

        if (window.AndroidBridge && window.AndroidBridge.loginNative) {
            window.AndroidBridge.loginNative(`modal:${vaultId}`, idVal, pwVal);
        } else {
            setTimeout(() => {
                onAutoLoginResult('modal', true, 'php••••01', 'uni••••99', '');
            }, 600);
        }
    }

    function onAutoLoginResult(accId, success, maskedPhp, maskedUniq, errMsg) {
        const rawId = String(accId || '');
        const tr = window._batchRefreshTracker;
        const wasBatchTracked = !!(tr && tr.pending.has(rawId));
        if (wasBatchTracked) {
            if (tr.itemTimers?.[rawId]) {
                clearTimeout(tr.itemTimers[rawId]);
                delete tr.itemTimers[rawId];
            }
            tr.pending.delete(rawId);
            if (success) tr.ok++; else tr.fail++;
            if (tr.pending.size === 0) setTimeout(finalizeBatchSessionRefresh, 120);
        }

        if (!success) {
            completeSessionMotion(rawId, false);
            const errStr = String(errMsg || '');
            const isAuthRejection = /일치하지|비밀번호|아이디|회원|인증|만료|로그인 실패|401|403/.test(errStr) &&
                !/DNS|TLS|시간 초과|오프라인|네트워크|500|502|503|504/.test(errStr);
            const failFound = findAnyAccountByIdentifier(rawId);
            if (failFound && failFound.acc) {
                const sKey = getAccountStableKey(failFound.acc);
                if (isAuthRejection) {
                    failFound.acc.sessionStatus = 'EXPIRED';
                    if (sKey) liveSessionStatusStore[sKey] = 'EXPIRED';
                    if (failFound.acc.userId) liveSessionStatusStore[failFound.acc.userId] = 'EXPIRED';
                    safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
                }
                if (_sessionIntegrityStore[sKey]) {
                    _sessionIntegrityStore[sKey] = {
                        ..._sessionIntegrityStore[sKey],
                        status: isAuthRejection ? 'EXPIRED' : 'NETWORK_ERROR',
                        serverVerified: isAuthRejection,
                        message: errStr || '자동 재발급 실패'
                    };
                }
                withSyncMotionSuppressed(() => {
                    renderRegisteredAccounts(false);
                    window.txRenderSessions?.();
                    window.refreshDiagnosticResultsIfOpen?.();
                });
            }
            showToast(isAuthRejection ? '자동 로그인 실패' : '로그인 통신 오류', 'error', errStr || '네트워크 또는 서버 상태를 확인해 주세요.', 'error');
            appendLog(`[${isAuthRejection ? 'AUTH' : 'NET'}] 자동 로그인 실패: ${errStr}`, 'error');
            return;
        }
        if (rawId === 'modal' || rawId.startsWith('modal:')) {
            const vid = rawId.includes(':') ? rawId.split(':')[1] : _pendingTaskModalVaultId;
            if (vid) {
                _pendingTaskModalVaultId = vid;
                window._pendingTaskModalSessionVid = vid;
            } else {
                window._pendingTaskModalSessionVid = _pendingTaskModalVaultId || '__modal__';
            }
            const phpEl = document.getElementById('m_php');
            const uniqEl = document.getElementById('m_uniq');
            if (phpEl) {
                if (!window.AndroidBridge) phpEl.value = maskedPhp;
                else { phpEl.value = ''; phpEl.placeholder = `Keystore 보관됨 (${maskedPhp || '유효'})`; }
            }
            if (uniqEl) {
                if (!window.AndroidBridge) uniqEl.value = maskedUniq;
                else { uniqEl.value = ''; uniqEl.placeholder = 'Keystore 암호화 보관됨'; }
            }
            if (vid) {
                const reg = registeredAccounts.find(r => r.id === vid);
                if (reg) {
                    reg.hasSession = true;
                    if (maskedPhp) reg.maskedSession = maskedPhp;
                    reg.sessionStatus = 'VALID';
                    saveRegisteredAccounts();
                }
            }
            showToast('세션 쿠키 발급 성공!', 'verified_user', `보안 볼트에 세션 쿠키 저장 완료`, 'success');
            appendLog(`[AUTH] 로그인 성공 및 세션 암호화 저장 완료 (${maskedPhp || 'Keystore'})`, 'success');
            window.twSync?.();
            return;
        }

        if (rawId === 'account_modal' || rawId.startsWith('account_modal:')) {
            const vid = rawId.includes(':') ? rawId.split(':')[1] : _pendingAccountModalVaultId;
            if (vid) {
                _pendingAccountModalVaultId = vid;
                window._pendingAccountModalSessionVid = vid;
            } else {
                window._pendingAccountModalSessionVid = _pendingAccountModalVaultId || '__acc__';
            }
            const phpEl = document.getElementById('ap_php');
            const uniqEl = document.getElementById('ap_uniq');
            if (phpEl) {
                if (!window.AndroidBridge) phpEl.value = maskedPhp;
                else { phpEl.value = ''; phpEl.placeholder = `Keystore 보관됨 (${maskedPhp || '유효'})`; }
            }
            if (uniqEl) {
                if (!window.AndroidBridge) uniqEl.value = maskedUniq;
                else { uniqEl.value = ''; uniqEl.placeholder = 'Keystore 암호화 보관됨'; }
            }
            showToast('세션 쿠키 발급 성공!', 'verified_user', `보안 볼트에 세션 쿠키 저장 완료`, 'success');
            appendLog(`[AUTH] 계정 프로필 로그인 성공 및 보안 볼트 저장 완료 (${maskedPhp || 'Keystore'})`, 'success');
            return;
        }

        const found = findAnyAccountByIdentifier(rawId);
        if (found && found.acc) {
            const targetAcc = found.acc;
            const sKey = getAccountStableKey(targetAcc);
            const nowTs = Date.now();
            targetAcc.hasSession = true;
            if (maskedUniq && maskedUniq.trim()) targetAcc.hasUniqid = true;
            targetAcc.vaultUpdatedAtMs = nowTs;
            if (maskedPhp) targetAcc.maskedSession = maskedPhp;
            targetAcc.sessionStatus = 'VALID';
            if (sKey) liveSessionStatusStore[sKey] = 'VALID';
            if (targetAcc.userId) liveSessionStatusStore[targetAcc.userId] = 'VALID';
            safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
            if (sKey) {
                _sessionIntegrityStore[sKey] = {
                    accountId: sKey,
                    status: 'VALID',
                    vaultIntact: true,
                    decryptError: false,
                    tokenFormatValid: true,
                    hasSession: true,
                    hasUniqid: !!targetAcc.hasUniqid || !!(maskedUniq && maskedUniq.trim()),
                    hasPassword: !!(targetAcc.hasPassword || targetAcc.userPw),
                    autoReloginReady: !!(targetAcc.userId && (targetAcc.hasPassword || targetAcc.userPw)),
                    serverVerified: true,
                    staleByAge: false,
                    updatedAtMs: nowTs,
                    latencyMs: 0,
                    maskedSession: maskedPhp || targetAcc.maskedSession || '',
                    score: 100,
                    message: '세션 쿠키 발급 및 실서버 로그인 확인 완료'
                };
            }

            // Propagate session flags strictly to matching accounts and tasks (never across distinct userIds/accountIds)
            registeredAccounts.forEach(r => {
                if (isSameAccountRecord(r, targetAcc)) {
                    r.hasSession = true;
                    if (maskedPhp) r.maskedSession = maskedPhp;
                    if (targetAcc.hasUniqid) r.hasUniqid = true;
                    r.vaultUpdatedAtMs = nowTs;
                    r.sessionStatus = 'VALID';
                    if (r.id && targetAcc.id && r.id !== targetAcc.id && window.AndroidBridge && window.AndroidBridge.getAccountCredentialStatusNative) {
                        refreshNativeVaultStatus(r.id, r, true);
                    }
                }
            });
            accountsData.forEach(t => {
                if (isSameAccountRecord(t, targetAcc)) {
                    t.hasSession = true;
                    if (maskedPhp) t.maskedSession = maskedPhp;
                }
            });

            saveRegisteredAccounts();
            autoSave();
            completeSessionMotion(sKey || rawId, true);
            withSyncMotionSuppressed(() => {
                renderRegisteredAccounts(false);
                renderCards();
                window.renderWorkBoard?.(false);
                window.refreshHub?.(false);
                window.txRenderSessions?.();
                window.renderAllReservationsView?.();
                window.syncFolioConsole?.();
                bumpUiStateVersion();
                window.refreshDiagnosticResultsIfOpen?.();
            });
            showToast('세션 갱신 성공!', 'verified_user', `'${targetAcc.name}' 계정 쿠키 자동 갱신 완료`, 'success');
            appendLog(`[AUTH] '${targetAcc.name}' 계정 및 연동 작업 세션이 갱신되었습니다.`, 'success');

            if (!wasBatchTracked) {
                setTimeout(() => {
                    if (window.AndroidBridge && window.AndroidBridge.fetchReservationsNative) {
                        window.AndroidBridge.fetchReservationsNative(sKey, '', '');
                    }
                }, 400);
            }
        }
    }

    function saveAccount() {
        if (document.getElementById('modal')?.dataset.closing === '1') return;
        const folderVal = document.getElementById('m_folder').value.trim() || '기본 그룹';
        const pickerVal = document.getElementById('m_account_picker') ? document.getElementById('m_account_picker').value : 'new';
        let linkedAccountId = '';
        if (pickerVal !== 'new' && pickerVal !== 'none') {
            const pickedAcc = registeredAccounts[parseInt(pickerVal, 10)];
            if (pickedAcc && pickedAcc.id) linkedAccountId = pickedAcc.id;
        }

        const nameVal = document.getElementById('m_name').value.trim() || '새 예약 작업';
        const userIdVal = document.getElementById('m_user_id').value.trim();
        const oldTask = editIndex >= 0 ? accountsData[editIndex] : null;
        let accountId = linkedAccountId || (oldTask && oldTask.accountId) || _pendingTaskModalVaultId || '';
        const matchedRegIdx = (nameVal || userIdVal)
            ? registeredAccounts.findIndex(r =>
                (accountId && r.id === accountId) ||
                (userIdVal && r.userId === userIdVal) ||
                (!isGenericPlaceholderName(r.name) && !isGenericPlaceholderName(nameVal) && r.name === nameVal)
            )
            : -1;
        if (matchedRegIdx >= 0 && registeredAccounts[matchedRegIdx].id) {
            accountId = registeredAccounts[matchedRegIdx].id;
        }
        if (!accountId) accountId = nextUid('acc');

        const userPwVal = document.getElementById('m_user_pw').value.trim();
        const phpVal = document.getElementById('m_php').value.trim();
        const uniqVal = document.getElementById('m_uniq').value.trim();
        const hasPendingSession = !!(window._pendingTaskModalSessionVid && (window._pendingTaskModalSessionVid === accountId || window._pendingTaskModalSessionVid === _pendingTaskModalVaultId));

        const acc = {
            id: (oldTask && oldTask.id) || nextUid('task'),
            folder: folderVal,
            name: nameVal,
            court: normalizeCourtValue(document.getElementById('m_court').value),
            date: normalizeDateYmdString(document.getElementById('m_date').value),
            time1: normalizeTimeSlotValue(document.getElementById('m_time1').value),
            time2: normalizeTimeSlotValue(document.getElementById('m_time2').value),
            fallbackPolicy: (document.getElementById('m_fallback_policy')?.value || 'SAME_TIME_OTHER_COURT'),
            fallbacks: typeof window.fbDraft === 'function' ? window.fbDraft() : (oldTask?.fallbacks || []),
            userId: userIdVal,
            accountId: accountId,
            hasPassword: !!userPwVal || !!(oldTask && oldTask.hasPassword) || (matchedRegIdx >= 0 && !!registeredAccounts[matchedRegIdx].hasPassword),
            hasSession: !!phpVal || hasPendingSession || !!(oldTask && oldTask.hasSession) || (matchedRegIdx >= 0 && !!registeredAccounts[matchedRegIdx].hasSession),
            maskedSession: (oldTask && oldTask.maskedSession) || (matchedRegIdx >= 0 ? registeredAccounts[matchedRegIdx].maskedSession || '' : ''),
            enabled: oldTask ? oldTask.enabled !== false : true,
            lastRun: oldTask ? (oldTask.lastRun || null) : null,
            execState: 'REGISTERED',
            execStateReason: ''
        };
        const _saveCheck = validateTaskForExecution(acc);
        if (!_saveCheck.ok) {
            transitionTaskExecState(acc, _saveCheck.state || 'BLOCKED', { reason: _saveCheck.reason, forceSystemMigration: true });
        } else {
            transitionTaskExecState(acc, 'REGISTERED', { reason: '', forceSystemMigration: true });
        }
        if (!(window.AndroidBridge && window.AndroidBridge.saveAccountCredentialsNative)) {
            acc.userPw = userPwVal || (oldTask ? oldTask.userPw || '' : '');
            acc.phpsessid = phpVal || (oldTask ? oldTask.phpsessid || '' : '');
            acc.uniqid = uniqVal || (oldTask ? oldTask.uniqid || '' : '');
        } else {
            refreshNativeVaultStatus(accountId, acc);
        }

        if (!acc.hasSession && !phpVal && !(acc.userId && acc.hasPassword)) {
            window.openDetailNotice?.('인증 정보 필요', '아이디/비밀번호 또는 PHPSESSID를 입력하시거나, 자동 로그인 버튼을 눌러 발급해 주세요.');
            return;
        }

        if (isAccountAlreadyInTaskList(acc, null, editIndex)) {
            showToast('작업 등록 불가', 'error', `'${acc.name}' 계정은 이미 다른 예약 작업에 등록되어 있습니다. (1계정 1작업 원칙)`, 'error');
            window.openDetailNotice?.('작업 등록 불가', `'${acc.name}' 계정은 이미 예약 작업 목록에 등록되어 있습니다. (1계정 1작업 원칙)`);
            return;
        }

        if (window.AndroidBridge && window.AndroidBridge.saveAccountCredentialsNative) {
            window.AndroidBridge.saveAccountCredentialsNative(accountId, userPwVal, phpVal, uniqVal, userIdVal || '');
            refreshNativeVaultStatus(accountId, acc, true);
        }

        if (!customFolders.includes(folderVal)) customFolders.push(folderVal);

        if (acc.name || acc.userId) {
            if (matchedRegIdx >= 0) {
                if (acc.userId) registeredAccounts[matchedRegIdx].userId = acc.userId;
                registeredAccounts[matchedRegIdx].hasPassword = registeredAccounts[matchedRegIdx].hasPassword || acc.hasPassword;
                registeredAccounts[matchedRegIdx].hasSession = registeredAccounts[matchedRegIdx].hasSession || acc.hasSession;
                if (acc.maskedSession) registeredAccounts[matchedRegIdx].maskedSession = acc.maskedSession;
                if (phpVal || hasPendingSession) registeredAccounts[matchedRegIdx].sessionStatus = 'VALID';
                acc.accountId = registeredAccounts[matchedRegIdx].id;
            } else {
                const newProf = {
                    id: accountId,
                    name: acc.name,
                    userId: acc.userId || '',
                    hasPassword: acc.hasPassword,
                    hasSession: acc.hasSession,
                    maskedSession: acc.maskedSession,
                    sessionStatus: 'VALID'
                };
                if (!window.AndroidBridge) {
                    newProf.userPw = acc.userPw || '';
                    newProf.phpsessid = acc.phpsessid || '';
                    newProf.uniqid = acc.uniqid || '';
                }
                registeredAccounts.push(newProf);
            }
            saveRegisteredAccounts();
            renderRegisteredAccounts();
            populateModalAccountPicker(editIndex);
        }

        document.getElementById('m_user_pw').value = '';

        if (editIndex >= 0) {
            accountsData[editIndex] = acc;
            appendLog(`[SYS] '${acc.name}' 작업이 수정되었습니다.`, 'system');
        } else {
            accountsData.push(acc);
            appendLog(`[SYS] '${acc.name}' 작업이 등록되었습니다.`, 'system');
        }
        autoSave();
        closeModal();
        renderCards();
        window.renderWorkBoard?.(true);
        window.renderDashboard?.();
        window.refreshHub?.();
        window.saRefreshIfOpen?.();
        window.syncFolioConsole?.();
    }

    function deleteCard(i) {
        if (!accountsData[i]) return;
        const t = accountsData[i];
        const meta = getTaskExecStateMeta(t.execState || 'REGISTERED');
        if (!meta.canDelete) {
            showToast('삭제 불가', 'hourglass_top', `'${meta.label}' 상태 작업은 대기/실행 중지 후 삭제할 수 있습니다.`, 'warn');
            return;
        }
        const n = t.name;
        accountsData.splice(i, 1);
        autoSave();
        renderCards();
        populateModalAccountPicker();
        window.renderWorkBoard?.(true);
        window.renderDashboard?.();
        window.refreshHub?.();
        window.saRefreshIfOpen?.();
        window.syncFolioConsole?.();
        appendLog(`[SYS] '${n}' 작업이 삭제되었습니다.`, 'system');
    }

    function duplicateTask(idx) {
        const src = accountsData[idx];
        if (!src) return;
        openModal(-1);
        const cloneName = `${src.name || '새 예약 작업'} (복사본)`;
        const cloneNameEl = document.getElementById('m_name');
        cloneNameEl.value = cloneName;
        cloneNameEl.dataset.autofilledName = '';
        if (src.date) document.getElementById('m_date').value = src.date;
        if (src.folder) document.getElementById('m_folder').value = src.folder;
        selectModalCourt(src.court || '2코트');
        selectModalTime1(src.time1 || '07 ~ 08');
        selectModalTime2(src.time2 || '선택안함');
        const fbSel = document.getElementById('m_fallback_policy');
        if (fbSel) fbSel.value = src.fallbackPolicy || 'SAME_TIME_OTHER_COURT';
        const clonedFallbacks = Array.isArray(src.fallbacks) ? src.fallbacks.map(x => ({ ...x })) : [];
        window.twRestoreFallbacks?.(clonedFallbacks);
        const twExtra = document.getElementById('tw-extra');
        if (twExtra) twExtra.open = (src.time2 || '선택안함') !== '선택안함';
        const fbPanel = document.getElementById('fb-panel');
        if (fbPanel) fbPanel.open = clonedFallbacks.length > 0;
        const picker = document.getElementById('m_account_picker');
        if (picker) picker.value = 'new';
        updateModalRuleWarning();
        window.syncUnifiedPickers?.();
        window.twSync?.();
        showToast('작업 조건 복제됨', 'content_copy', '1단계에서 연결할 세션을 선택해 주세요.', 'info');
    }
    window.duplicateTask = duplicateTask;

    /* ============================================================ */
    /* === PLUGIN SYSTEM & SMART EASY BOOKING EXTENSION ENGINE === */
    /* ============================================================ */
    let customPlugins = safeReadStorageJson('aurora_custom_plugins', [], 'object_array');

    const ALL_TIME_SLOTS = [
        '07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11', '11 ~ 12',
        '12 ~ 13', '13 ~ 14', '14 ~ 15', '15 ~ 16', '16 ~ 17',
        '17 ~ 18'
    ];

    let smartCourts = ['2코트'];
    let smartTimes = ['07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11'];
    let smartInactivityDays = 7;

    const builtInPlugins = [
        {
            id: 'smart_easy_booking',
            name: '스마트 자동 배정',
            author: 'TECO Official',
            version: 'v1.19',
            icon: 'auto_awesome',
            desc: '다음 일요일/토요일 등 특정 일자에 원하는 코트와 시간대를 지정하면, 최근 7일 동안 예약 이력이 없는 계정을 우선 선별하여 계정당 최대 2타임씩 균등 배정합니다.',
            category: '스케줄링 & 자동 분배',
            tags: ['공식 플러그인', '인기', '자동 배정'],
            actionText: '스마트 배정 실행',
            actionIcon: 'play_arrow',
            action: 'openSmartBookingModal()'
        },
        {
            id: 'session_integrity_checker',
            name: '세션 무결성 진단기',
            author: 'TECO Official',
            version: 'v1.19',
            icon: 'lock_reset',
            desc: '등록된 모든 계정의 로그인 세션(PHPSESSID) 및 uniq_id의 유효성을 백그라운드에서 검증하고 만료된 계정을 식별합니다.',
            category: '계정 보안 & 진단',
            tags: ['공식 플러그인', '진단 도구'],
            actionText: '세션 무결성 진단',
            actionIcon: 'health_and_safety',
            action: 'openSessionDiagnosticModal()'
        },
        {
            id: 'court_success_reporter',
            name: '예약 통계 및 회전율 분석기',
            author: 'TECO Official',
            version: 'v1.19',
            icon: 'analytics',
            desc: '코트별/시간대별 예약 작업 분포와 계정별 마지막 실행 시점을 한눈에 파악할 수 있는 상세 통계 리포트를 출력합니다.',
            category: '통계 & 리포트',
            tags: ['통계 도구'],
            actionText: '통계 분석 창 열기',
            actionIcon: 'query_stats',
            action: 'openStatsAnalyticsModal()'
        }
    ];


    function syncRealtimeReservationsForPlugin(silent = false) {
        const resvAccs = getResvAccounts();
        if (!resvAccs.length) return;
        if (!silent) {
            showToast('실시간 예약 내역 조회 중...', 'sync');
            appendLog(`[PLUGIN] 🔄 전체 ${resvAccs.length}개 계정의 실제 서버 예약 내역 동기화 시작...`, 'system');
        }
        resvAccs.forEach((acc, i) => {
            if (window.AndroidBridge && window.AndroidBridge.fetchReservationsNative) {
                window.AndroidBridge.fetchReservationsNative(getAccountStableKey(acc) || String(i), acc.phpsessid || '', acc.uniqid || '');
            }
        });
        setTimeout(() => {
            window.saRefreshIfOpen?.();
        }, 1200);
    }

    function renderSmartTimeChips() {
        const container = document.getElementById('sb_time_chips');
        if (!container) return;
        container.innerHTML = ALL_TIME_SLOTS.map(t => {
            const isSel = smartTimes.includes(t);
            return `<span class="chip ${isSel ? 'selected' : ''}" onclick="toggleSmartTime('${t}')">${t}</span>`;
        }).join('');
    }

    function toggleSmartTime(time) {
        if (smartTimes.includes(time)) {
            if (smartTimes.length > 1) smartTimes = smartTimes.filter(t => t !== time);
        } else {
            smartTimes.push(time);
        }
        smartTimes.sort((a, b) => ALL_TIME_SLOTS.indexOf(a) - ALL_TIME_SLOTS.indexOf(b));
        renderSmartTimeChips();
        window.saRefreshIfOpen?.();
    }

    function selectSmartTimeRange(range) {
        if (range === 'morning') {
            smartTimes = ['07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11', '11 ~ 12'];
        } else if (range === 'afternoon') {
            smartTimes = ['12 ~ 13', '13 ~ 14', '14 ~ 15', '15 ~ 16', '16 ~ 17', '17 ~ 18'];
        } else if (range === 'evening' || range === 'night') {
            smartTimes = ['15 ~ 16', '16 ~ 17', '17 ~ 18'];
            if (range === 'night') {
                showToast('운영시간 안내', 'info', '도봉구립테니스장은 07~18시까지 운영됩니다.', 'warn');
            }
        } else if (range === 'all') {
            smartTimes = [...ALL_TIME_SLOTS];
        }
        renderSmartTimeChips();
        window.saRefreshIfOpen?.();
    }

    function toggleSmartCourt(court) {
        if (smartCourts.includes(court)) {
            if (smartCourts.length > 1) smartCourts = smartCourts.filter(c => c !== court);
        } else {
            smartCourts.push(court);
        }
        updateSmartCourtChips();
        window.saRefreshIfOpen?.();
    }

    function updateSmartCourtChips() {
        document.querySelectorAll('#sb_court_chips .chip').forEach(c => {
            c.classList.toggle('selected', smartCourts.includes(c.textContent.trim()));
        });
    }

    // 실시간 실제 서버 예약 내역 가져오기
    function getAccountRealtimeReservationHistory(acc) {
        if (!acc) return [];
        const key = getAccountStableKey(acc);
        const uidKey = acc.userId ? 'uid_' + String(acc.userId).trim().toLowerCase() : '';
        let list = Array.isArray(realtimeReservationsStore[key]) ? realtimeReservationsStore[key]
            : (uidKey && Array.isArray(realtimeReservationsStore[uidKey]) ? realtimeReservationsStore[uidKey]
            : (acc.userId && Array.isArray(realtimeReservationsStore[acc.userId]) ? realtimeReservationsStore[acc.userId] : null));
        if (!list && isAccountNameUniqueInList(acc.name) && Array.isArray(realtimeReservationsStore[acc.name])) {
            list = realtimeReservationsStore[acc.name];
        }
        if (!list) {
            const resvAccs = getResvAccounts();
            const accId = (acc.accountId || acc.id || '').trim();
            const accUid = (acc.userId || '').trim().toLowerCase();
            let idx = resvAccs.findIndex(a =>
                (accId && (a.id === accId || a.accountId === accId)) ||
                (accUid && a.userId && a.userId.trim().toLowerCase() === accUid)
            );
            if (idx < 0 && isAccountNameUniqueInList(acc.name)) {
                idx = resvAccs.findIndex(a => a.name === acc.name);
            }
            if (idx >= 0 && allReservationsCache[idx] && Array.isArray(allReservationsCache[idx])) {
                list = allReservationsCache[idx];
            }
        }
        return Array.isArray(list) ? list : [];
    }

    function countAccountBookedHoursOnDate(acc, ymd) {
        if (!acc || !ymd) return 0;
        const targetYmd = normalizeDateYmdString(ymd);
        if (!targetYmd) return 0;
        const hist = getAccountRealtimeReservationHistory(acc);
        if (!Array.isArray(hist) || !hist.length) return 0;
        let hours = 0;
        hist.forEach(r => {
            if (!r || isReservationCancelled(r) || !r.date) return;
            const rYmd = normalizeDateYmdString(String(r.date).replace(/\./g, '-').trim());
            if (rYmd !== targetYmd) return;
            if (Number(r.hours) > 0) {
                hours += Number(r.hours);
                return;
            }
            const src = `${r.courtStr || ''} ${r.time || ''} ${r.time1 || ''} ${r.time2 || ''}`;
            const matches = src.match(/(\d{1,2})(?::\d{2})?\s*[~-]\s*(\d{1,2})(?::\d{2})?/g);
            if (matches && matches.length) {
                matches.forEach(tok => {
                    const m = tok.match(/(\d{1,2})(?::\d{2})?\s*[~-]\s*(\d{1,2})(?::\d{2})?/);
                    if (m) {
                        const s = Number(m[1]), e = Number(m[2]);
                        hours += e > s ? (e - s) : 1;
                    }
                });
            } else {
                hours += 1;
            }
        });
        return hours;
    }
    window.countAccountBookedHoursOnDate = countAccountBookedHoursOnDate;

    function findSameDateReservationConflict(task, linkedAcc = null) {
        if (!task || !task.date) return '';
        const acc = linkedAcc || resolveLinkedAccountForTask(task) || findAnyAccountByIdentifier(task.accountId || task.userId || task.name)?.acc;
        if (!acc) return '';
        const normDate = normalizeDateYmdString(task.date);
        if (!normDate) return '';
        const existingHours = countAccountBookedHoursOnDate(acc, normDate);
        if (existingHours <= 0) return '';
        const t2 = String(task.time2 || '').trim();
        const reqHours = (t2 && t2 !== '선택안함') ? 2 : 1;
        if (existingHours >= 2 || existingHours + reqHours > 2) {
            return `실서버 ${normDate} 이미 ${existingHours}시간 예약됨 (일일 2시간 상한 초과)`;
        }
        return '';
    }
    window.findSameDateReservationConflict = findSameDateReservationConflict;

    // 실시간 실제 예약 내역 기준으로 계정 선별 및 정렬 (예약 없는 계정 최우선 배정)
    function getEligibleAccounts(inactivityDays) {
        const baseAccounts = getUniqueBaseAccounts();
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        const evaluatedAccounts = baseAccounts.map((acc, origIdx) => {
            const key = getAccountStableKey(acc);
            const auth = String(liveSessionStatusStore[key] || (acc.userId && liveSessionStatusStore[acc.userId]) || acc.sessionStatus || (hasAccountSession(acc) ? 'VALID' : 'UNKNOWN')).toUpperCase();
            const isExpired = auth === 'EXPIRED';
            const isAlreadyInTasks = isAccountAlreadyInTaskList(acc);
            const history = getAccountRealtimeReservationHistory(acc);
            const hasQueriedHistory = Array.isArray(realtimeReservationsStore[key]) || (acc.userId && Array.isArray(realtimeReservationsStore[acc.userId]));

            let latestRealDate = null;
            let latestRealTimestamp = 0;
            let hasActiveBooked = false;

            if (history && history.length > 0) {
                history.forEach(r => {
                    if (!r || isReservationCancelled(r)) return;
                    let rTime = 0;
                    if (r.date) {
                        const cleanDateStr = r.date.replace(/\./g, '-').trim();
                        const localDt = parseLocalYmd(cleanDateStr);
                        rTime = localDt ? localDt.getTime() : NaN;
                        if (!isNaN(rTime) && rTime > latestRealTimestamp) {
                            latestRealTimestamp = rTime;
                            latestRealDate = cleanDateStr;
                        }
                    }
                    const isUpcomingOrToday = rTime >= now.getTime();
                    if (isUpcomingOrToday && (r.status === '예약중' || r.status === '예약완료' || r.status === '예약확정' || !!r.deleteUrl) && r.status !== '이용완료') {
                        hasActiveBooked = true;
                    }
                });
            }

            let daysAgo = Infinity;
            let isRecentlyReserved = false;
            let realStatusDesc = '✨ 예약 이력 없음 (최우선 배정)';
            let statusBadgeClass = 'badge-available';

            if (isAlreadyInTasks) {
                realStatusDesc = '📋 이미 예약 작업 리스트에 등록됨 (배정 제외)';
                statusBadgeClass = 'badge-danger';
                isRecentlyReserved = true;
            } else if (isExpired) {
                realStatusDesc = '⛔ 세션 만료 (재인증 필요)';
                statusBadgeClass = 'badge-danger';
                isRecentlyReserved = true;
            } else if (hasActiveBooked) {
                realStatusDesc = '● 현재 예약 진행중 (규정상 추가불가)';
                statusBadgeClass = 'badge-danger';
                isRecentlyReserved = true;
                daysAgo = -1;
            } else if (latestRealTimestamp > 0) {
                const diffMs = now.getTime() - latestRealTimestamp;
                daysAgo = Math.floor(diffMs / 86400000);

                if (daysAgo < 0) {
                    realStatusDesc = `● 다가오는 예약 있음 (${latestRealDate})`;
                    statusBadgeClass = 'badge-danger';
                    isRecentlyReserved = true;
                } else if (daysAgo === 0) {
                    realStatusDesc = `⚠️ 오늘 예약 완료 (${latestRealDate})`;
                    statusBadgeClass = 'badge-recent';
                    isRecentlyReserved = true;
                } else if (daysAgo < 7) {
                    realStatusDesc = `⚠️ 최근 예약: ${daysAgo}일 전 (${latestRealDate})`;
                    statusBadgeClass = 'badge-recent';
                    if (inactivityDays > 0 && daysAgo < inactivityDays) {
                        isRecentlyReserved = true;
                    }
                } else {
                    realStatusDesc = `🔵 7일 경과 (${daysAgo}일 전 예약)`;
                    statusBadgeClass = 'badge-available';
                }
            }

            return {
                account: acc,
                origIdx,
                auth,
                hasQueriedHistory,
                isAlreadyInTasks,
                isExpired,
                historyCount: history.length,
                latestRealDate,
                daysAgo,
                hasActiveBooked,
                realStatusDesc,
                statusBadgeClass,
                isRecentlyReserved
            };
        });

        let eligibleList = evaluatedAccounts.filter(item => !item.isAlreadyInTasks && !item.isExpired);

        if (inactivityDays > 0) {
            eligibleList = eligibleList.filter(item => !item.isRecentlyReserved && !item.hasActiveBooked);
        }

        function getAccountScore(item) {
            if (item.isAlreadyInTasks || item.isExpired) return -9999999;
            if (item.hasActiveBooked || item.daysAgo < 0) return -999999;
            let score = (item.daysAgo === Infinity || item.historyCount === 0) ? 1000000 : item.daysAgo * 10;
            if (item.auth === 'VALID') score += 5;
            if (item.hasQueriedHistory) score += 2;
            return score;
        }

        eligibleList.sort((a, b) => (getAccountScore(b) - getAccountScore(a)) || (a.origIdx - b.origIdx));

        return eligibleList.map(item => ({
            ...item.account,
            _isAlreadyInTasks: item.isAlreadyInTasks,
            _realHistoryCount: item.historyCount,
            _latestRealDate: item.latestRealDate,
            _daysAgo: item.daysAgo,
            _hasActiveBooked: item.hasActiveBooked,
            _realStatusDesc: item.realStatusDesc,
            _statusBadgeClass: item.statusBadgeClass
        }));
    }

    function calculateSmartAllocation(dateOverride = null, courtsOverride = null, timesOverride = null, eligibleOverride = null, maxSlotsPerTask = 2) {
        const rawEligible = Array.isArray(eligibleOverride) ? eligibleOverride : getEligibleAccounts(smartInactivityDays);
        const seenAccKeys = new Set();
        const eligible = [];
        for (let i = 0; i < rawEligible.length; i++) {
            const acc = rawEligible[i];
            if (!acc) continue;
            const k = getAccountStableKey(acc) || `idx_${i}`;
            if (seenAccKeys.has(k)) continue;
            seenAccKeys.add(k);
            eligible.push(acc);
        }
        const rawUseCourts = Array.isArray(courtsOverride) && courtsOverride.length ? courtsOverride : smartCourts;
        const validCourtSet = new Set(['1코트', '2코트', '3코트', '4코트']);
        const useCourts = [];
        const seenCourtSet = new Set();
        rawUseCourts.forEach(c => {
            if (validCourtSet.has(c) && !seenCourtSet.has(c)) {
                seenCourtSet.add(c);
                useCourts.push(c);
            }
        });
        const rawUseTimes = Array.isArray(timesOverride) && timesOverride.length ? timesOverride : smartTimes;
        const skippedInvalidSlots = rawUseTimes.filter(t => !ALL_TIME_SLOTS.includes(t)).length;
        const useTimeSet = new Set(rawUseTimes.filter(t => ALL_TIME_SLOTS.includes(t)));
        // Deduplicate and keep strictly chronological slot order matching live DBGTA 07~18 operating hours
        const useTimes = ALL_TIME_SLOTS.filter(t => useTimeSet.has(t));
        const dateInput = document.getElementById('sa-date') || document.getElementById('sb_date');
        const dateVal = dateOverride || (dateInput && dateInput.value ? dateInput.value : calculateTargetDate('next_week_sun').dateStr);
        const stepSize = maxSlotsPerTask === 1 ? 1 : 2;

        const allSlots = [];
        const slotPairs = [];
        let skippedCourt4Disabled = 0;
        // Pair times within each court independently, prioritizing truly consecutive 2-hour spans,
        // and skip 4코트 07~09 (disabled on live site).
        useCourts.forEach(court => {
            const courtTimes = useTimes.filter(time => {
                if (court === '4코트' && (time === '07 ~ 08' || time === '08 ~ 09')) {
                    skippedCourt4Disabled++;
                    return false;
                }
                return true;
            });
            courtTimes.forEach(time => allSlots.push({ court, time }));
            let i = 0;
            while (i < courtTimes.length) {
                const t1 = courtTimes[i];
                const t2 = courtTimes[i + 1];
                const isConsecutivePair = stepSize === 2 && t2 && (ALL_TIME_SLOTS.indexOf(t2) === ALL_TIME_SLOTS.indexOf(t1) + 1);
                if (isConsecutivePair) {
                    slotPairs.push({ court, time1: t1, time2: t2 });
                    i += 2;
                } else {
                    slotPairs.push({ court, time1: t1, time2: '선택안함' });
                    i += 1;
                }
            }
        });

        const assignments = [];
        // 이미 예약 작업 리스트에 등록된 계정은 절대 추가 배정하지 않음 (오직 선별된 eligible 계정만 사용)
        const accountsToUse = eligible;

        // 🚨 1계정당 1일 최대 2타임(1개 작업) 엄격 제한 (계정 중복 배정 원천 차단)
        const maxAssignable = Math.min(slotPairs.length, accountsToUse.length);
        for (let i = 0; i < maxAssignable; i++) {
            const acc = accountsToUse[i];
            const pair = slotPairs[i];
            assignments.push({
                account: acc,
                court: pair.court,
                time1: pair.time1,
                time2: pair.time2,
                date: dateVal
            });
        }

        const baseAccounts = getUniqueBaseAccounts();
        const alreadyInTasksCount = baseAccounts.filter(a => isAccountAlreadyInTaskList(a)).length;

        const assignedSlots = assignments.reduce((n, j) => n + (j.time2 && j.time2 !== '선택안함' ? 2 : 1), 0);
        const unassignedSlotPairs = slotPairs.slice(assignments.length);
        const splitSingleCount = stepSize === 2
            ? slotPairs.filter(p => !p.time2 || p.time2 === '선택안함').length
            : 0;

        return {
            eligibleCount: eligible.length,
            totalBaseAccounts: baseAccounts.length,
            alreadyInTasksCount: alreadyInTasksCount,
            totalSlots: allSlots.length,
            totalPairs: slotPairs.length,
            assignedPairs: assignments.length,
            unassignedPairs: slotPairs.length - assignments.length,
            assignedSlots: assignedSlots,
            unassignedSlots: Math.max(0, allSlots.length - assignedSlots),
            skippedCourt4Disabled: skippedCourt4Disabled,
            skippedInvalidSlots: skippedInvalidSlots,
            splitSingleCount: splitSingleCount,
            slotPairs: slotPairs.slice(),
            unassignedSlotPairs: unassignedSlotPairs,
            assignments: assignments
        };
    }

    let _diagActiveRun = null;

    function openSessionDiagnosticModal() {
        const m = document.getElementById('sessionDiagnosticModal');
        renderSessionDiagnosticContent();
        window._safeModalOpen(m);
    }

    function closeSessionDiagnosticModal() {
        if (window._diagStepTid) { clearInterval(window._diagStepTid); window._diagStepTid = null; }
        if (_diagActiveRun?.watchdogTid) { clearTimeout(_diagActiveRun.watchdogTid); }
        _diagActiveRun = null;
        window._safeModalClose(document.getElementById('sessionDiagnosticModal'), 240);
    }

    function handleSessionModalOverlay(e) {
        if (e.target === e.currentTarget) closeSessionDiagnosticModal();
    }

    window.refreshDiagnosticResultsIfOpen = function() {
        const m = document.getElementById('sessionDiagnosticModal');
        const body = document.getElementById('sessionDiagnosticBody');
        if (!m || !body || !m.classList.contains('open')) return;
        if (_diagActiveRun && !_diagActiveRun.done) return;
        const base = (registeredAccounts && registeredAccounts.length > 0)
            ? registeredAccounts
            : getUniqueBaseAccounts();
        if (base.length > 0) renderDiagnosticResults(body, base, _diagActiveRun?.meta || { serverProbed: false });
    };

    function isCookieTokenFormatValid(token, minLen = 6) {
        const s = String(token || '').trim();
        if (s.length < minLen || s.length > 512) return false;
        return /^[A-Za-z0-9._~:/+%=-]+$/.test(s);
    }

    function evaluateLocalSessionIntegrity(a) {
        const accKey = getAccountStableKey(a);
        refreshNativeVaultStatus(accKey, a, !!window.AndroidBridge?.getAccountCredentialStatusNative);
        const php = (a.phpsessid || '').trim();
        const uniq = (a.uniqid || '').trim();
        const hasAuth = !!(a.userId && (a.hasPassword || a.userPw));
        const hasSess = !!a.hasSession || php.length > 0;
        const hasUniq = a.hasUniqid !== undefined ? !!a.hasUniqid : uniq.length > 0;
        const tokenFormatValid = php ? isCookieTokenFormatValid(php, 6) && (!uniq || isCookieTokenFormatValid(uniq, 1)) : !!a.hasSession;
        const decryptError = !!(a.vaultDecryptError || a.sessionStatus === 'DECRYPT_ERROR');
        const liveState = liveSessionStatusStore[accKey] || (a.userId ? liveSessionStatusStore[a.userId] : null);
        const updatedAtMs = Number(a.vaultUpdatedAtMs || 0);
        const staleByAge = updatedAtMs > 0 && (Date.now() - updatedAtMs) >= 12 * 3600_000;

        let status = 'MISSING';
        let message = '세션 쿠키가 등록되어 있지 않습니다.';
        let score = hasAuth ? 30 : 0;

        if (decryptError) {
            status = 'DECRYPT_ERROR';
            message = a.vaultDecryptDetail || 'Keystore 암호화 복호화 오류 — 볼트 초기화 필요';
            score = 0;
        } else if (!hasSess) {
            status = 'MISSING';
            message = hasAuth ? '세션 쿠키 없음 (자동 로그인 재발급 가능)' : '세션 쿠키 및 로그인 정보 미등록';
        } else if (!tokenFormatValid) {
            status = 'MALFORMED';
            message = 'PHPSESSID 또는 uniq_id 형식 오류 (공백/특수문자 포함 또는 길이 부족)';
            score = 20;
        } else if (liveState === 'EXPIRED' || String(a.sessionStatus || '').toUpperCase() === 'EXPIRED') {
            status = 'EXPIRED';
            message = '만료된 세션 이력 감지 — 자동 재발급 필요';
            score = hasAuth ? 25 : 10;
        } else {
            status = 'VALID';
            const serverVerified = liveState === 'VALID';
            score = (serverVerified ? 55 : 40) + (hasUniq ? 20 : 5) + (hasAuth ? 20 : 5) + (staleByAge ? 0 : 5);
            if (staleByAge) message = '저장 유효 (12시간 이상 경과 · 실서버 검증 권장)';
            else if (serverVerified) message = hasUniq ? '로컬 및 최근 통신 상태 정상' : '세션 유효 (uniq_id 미확인)';
            else message = hasUniq ? '로컬 볼트 무결성 정상' : '로컬 토큰 저장됨 (uniq_id 미확인)';
        }

        const cachedServer = _sessionIntegrityStore[accKey];
        if (cachedServer && (cachedServer.fromNativeProbe || cachedServer.serverVerified) && !decryptError && ((status !== 'MISSING' && status !== 'MALFORMED') || cachedServer.serverVerified)) {
            return { ...cachedServer, hasPassword: hasAuth, autoReloginReady: hasAuth, hasUniqid: hasUniq || cachedServer.hasUniqid };
        }
        const localReport = {
            accountId: accKey,
            status,
            vaultIntact: !decryptError,
            decryptError,
            tokenFormatValid,
            hasSession: hasSess,
            hasUniqid: hasUniq,
            hasPassword: hasAuth,
            autoReloginReady: hasAuth,
            serverVerified: liveState === 'VALID' && !decryptError,
            staleByAge,
            cookieRotated: false,
            updatedAtMs,
            latencyMs: 0,
            maskedSession: a.maskedSession || '',
            score: Math.max(0, Math.min(100, score)),
            message
        };
        _sessionIntegrityStore[accKey] = localReport;
        return localReport;
    }

    function applyIntegrityItemToAccountState(report) {
        if (!report || !report.accountId) return;
        const found = findAnyAccountByIdentifier(report.accountId);
        if (!found || !found.acc) return;
        const acc = found.acc;
        const accKey = getAccountStableKey(acc);
        _sessionIntegrityStore[accKey] = { ...report, fromNativeProbe: true };

        if (report.decryptError || report.status === 'DECRYPT_ERROR') {
            acc.vaultDecryptError = true;
            acc.vaultDecryptDetail = report.message || 'Keystore 복호화 오류';
            acc.sessionStatus = 'DECRYPT_ERROR';
            acc.hasSession = false;
        } else if (report.status === 'EXPIRED') {
            acc.sessionStatus = 'EXPIRED';
            if (report.hasSession) acc.hasSession = true;
            if (report.maskedSession) acc.maskedSession = report.maskedSession;
            if (accKey) liveSessionStatusStore[accKey] = 'EXPIRED';
            if (acc.userId) liveSessionStatusStore[acc.userId] = 'EXPIRED';
        } else if (report.status === 'VALID') {
            acc.vaultDecryptError = false;
            acc.vaultDecryptDetail = '';
            acc.hasSession = true;
            if (report.hasUniqid) acc.hasUniqid = true;
            if (report.maskedSession) acc.maskedSession = report.maskedSession;
            if (report.updatedAtMs > 0) acc.vaultUpdatedAtMs = report.updatedAtMs;
            if (report.serverVerified) {
                acc.sessionStatus = 'VALID';
                if (accKey) liveSessionStatusStore[accKey] = 'VALID';
                if (acc.userId) liveSessionStatusStore[acc.userId] = 'VALID';
            }
        }
        safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
    }

    function renderSessionDiagnosticContent() {
        const body = document.getElementById('sessionDiagnosticBody');
        if (!body) return;
        if (window._diagStepTid) { clearInterval(window._diagStepTid); window._diagStepTid = null; }
        if (_diagActiveRun?.watchdogTid) { clearTimeout(_diagActiveRun.watchdogTid); }

        let base = (registeredAccounts && registeredAccounts.length > 0)
            ? registeredAccounts
            : getUniqueBaseAccounts();

        if (base.length === 0) {
            body.innerHTML = `
            <div class="empty">
                <span class="material-symbols-outlined">person_off</span>
                <p>등록된 계정이 없습니다.<br>계정 관리 탭에서 먼저 계정을 등록해주세요.</p>
                <button type="button" class="btn btn-tonal" onclick="closeSessionDiagnosticModal();switchTab('accounts')" style="margin-top:12px;">
                    <span class="material-symbols-outlined">manage_accounts</span><span>계정 등록하러 가기</span>
                </button>
            </div>`;
            return;
        }

        const hasNativeProbe = !!(window.AndroidBridge && window.AndroidBridge.verifySessionIntegrityNative);
        body.innerHTML = `
        <div id="diagScanPhase" class="diag-scan-wrap">
            <div class="diag-scan-ring-wrap">
                <div class="diag-scan-ring-bg"></div>
                <div id="diagScanRing" class="diag-scan-ring-spin"></div>
                <span class="material-symbols-outlined diag-scan-icon">shield</span>
            </div>
            <div class="diag-scan-title">세션 무결성 정밀 검증 중...</div>
            <div id="diagScanStatus" class="diag-scan-status">Keystore 볼트 · 쿠키 형식 · ${hasNativeProbe ? '실서버 세션 대조' : '로컬 인증 구조'} 점검</div>
            <div class="diag-scan-track"><div id="diagScanBar" class="diag-scan-fill"></div></div>
            <div id="diagScanPct" class="diag-scan-pct">0 / ${base.length} (0%)</div>
        </div>`;

        const reqId = `diag_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const keys = base.map(a => getAccountStableKey(a));
        keys.forEach(k => startSessionMotion(k, 'diag', 22, true));

        _diagActiveRun = {
            reqId,
            base,
            total: base.length,
            completed: 0,
            done: false,
            meta: { serverProbed: hasNativeProbe, networkIssues: 0, decryptErrors: 0 },
            watchdogTid: null
        };

        if (hasNativeProbe) {
            const payload = base.map(a => ({
                accountId: getAccountStableKey(a),
                fallbackPhp: a.phpsessid || '',
                fallbackUniq: a.uniqid || ''
            }));
            _diagActiveRun.watchdogTid = setTimeout(() => {
                if (!_diagActiveRun || _diagActiveRun.reqId !== reqId || _diagActiveRun.done) return;
                base.forEach(a => {
                    const k = getAccountStableKey(a);
                    if (!_sessionIntegrityStore[k]?.serverVerified) {
                        evaluateLocalSessionIntegrity(a);
                        completeSessionMotion(k, true);
                    }
                });
                _diagActiveRun.done = true;
                _diagActiveRun.meta.timedOut = true;
                const b2 = document.getElementById('sessionDiagnosticBody');
                if (b2) renderDiagnosticResults(b2, base, _diagActiveRun.meta);
            }, 12000);
            try {
                window.AndroidBridge.verifySessionIntegrityNative(reqId, JSON.stringify(payload), true);
            } catch (_) {
                hasNativeProbe && (_diagActiveRun.meta.serverProbed = false);
            }
            if (_diagActiveRun.meta.serverProbed) return;
        }

        // Local structural integrity scan fallback (preview mode / non-AndroidBridge)
        let idx = 0;
        const bar = document.getElementById('diagScanBar');
        const pctEl = document.getElementById('diagScanPct');
        const statusEl = document.getElementById('diagScanStatus');
        const finishLocal = () => {
            if (!_diagActiveRun || _diagActiveRun.reqId !== reqId || _diagActiveRun.done) return;
            _diagActiveRun.done = true;
            withSyncMotionSuppressed(() => renderRegisteredAccounts(false));
            const b2 = document.getElementById('sessionDiagnosticBody');
            if (b2) renderDiagnosticResults(b2, base, _diagActiveRun.meta);
        };
        window._diagStepTid = setInterval(() => {
            if (idx < base.length) {
                const a = base[idx];
                const rep = evaluateLocalSessionIntegrity(a);
                const k = getAccountStableKey(a);
                completeSessionMotion(k, rep.status === 'VALID');
                if (rep.decryptError) _diagActiveRun.meta.decryptErrors++;
                idx++;
                const pct = Math.round((idx / base.length) * 100);
                if (bar) bar.style.width = pct + '%';
                if (pctEl) pctEl.textContent = `${idx} / ${base.length} (${pct}%)`;
                if (statusEl) statusEl.textContent = `${a.name || '계정'} 검증 완료 (${rep.score}점)`;
            }
            if (idx >= base.length) {
                clearInterval(window._diagStepTid);
                window._diagStepTid = null;
                setTimeout(finishLocal, 180);
            }
        }, 110);
    }

    function onSessionIntegrityItem(reqId, itemJson) {
        if (!_diagActiveRun || _diagActiveRun.reqId !== reqId || _diagActiveRun.done) return;
        let report = null;
        try { report = JSON.parse(itemJson); } catch (_) { return; }
        applyIntegrityItemToAccountState(report);
        completeSessionMotion(report.accountId, report.status === 'VALID' || report.status === 'NETWORK_ERROR');
        _diagActiveRun.completed++;
        if (report.status === 'NETWORK_ERROR') _diagActiveRun.meta.networkIssues++;
        if (report.decryptError) _diagActiveRun.meta.decryptErrors++;
        const pct = Math.min(100, Math.round((_diagActiveRun.completed / Math.max(1, _diagActiveRun.total)) * 100));
        const bar = document.getElementById('diagScanBar');
        const pctEl = document.getElementById('diagScanPct');
        const statusEl = document.getElementById('diagScanStatus');
        if (bar) bar.style.width = pct + '%';
        if (pctEl) pctEl.textContent = `${_diagActiveRun.completed} / ${_diagActiveRun.total} (${pct}%)`;
        if (statusEl) statusEl.textContent = report.message || '검증 중...';
    }
    window.onSessionIntegrityItem = onSessionIntegrityItem;

    function onSessionIntegrityComplete(reqId, summaryJson) {
        if (!_diagActiveRun || _diagActiveRun.reqId !== reqId || _diagActiveRun.done) return;
        if (_diagActiveRun.watchdogTid) clearTimeout(_diagActiveRun.watchdogTid);
        _diagActiveRun.done = true;
        let summary = null;
        try { summary = JSON.parse(summaryJson); } catch (_) {}
        if (summary && Array.isArray(summary.items)) {
            summary.items.forEach(applyIntegrityItemToAccountState);
            _diagActiveRun.meta.summary = summary;
        }
        saveRegisteredAccounts();
        withSyncMotionSuppressed(() => {
            renderRegisteredAccounts(false);
            window.txRenderSessions?.();
            window.refreshHub?.(false);
            window.syncFolioConsole?.();
        });
        const body = document.getElementById('sessionDiagnosticBody');
        if (body) renderDiagnosticResults(body, _diagActiveRun.base, _diagActiveRun.meta);
    }
    window.onSessionIntegrityComplete = onSessionIntegrityComplete;

    function formatSessionAgeShort(updatedAtMs) {
        const ts = Number(updatedAtMs || 0);
        if (!ts || ts <= 0) return '시각 미상';
        const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
        if (diffMin < 1) return '방금 저장';
        if (diffMin < 60) return `${diffMin}분 전`;
        const h = Math.floor(diffMin / 60);
        if (h < 24) return `${h}시간 전`;
        return `${Math.floor(h / 24)}일 전`;
    }

    function renderDiagnosticResults(body, base, meta = {}) {
        let validCount = 0;
        let warningCount = 0;
        let decryptCount = 0;
        let networkCount = 0;
        let scoreSum = 0;

        const itemsHtml = base.map((a) => {
            const accKey = getAccountStableKey(a);
            const rep = evaluateLocalSessionIntegrity(a);
            const hasAuth = !!(a.userId && (a.hasPassword || a.userPw));
            scoreSum += Number(rep.score || 0);

            const st = String(rep.status || 'MISSING');
            const isLiveValid = st === 'VALID';
            const isNetErr = st === 'NETWORK_ERROR';
            const isDecrypt = st === 'DECRYPT_ERROR';
            if (isLiveValid) validCount++;
            else if (isNetErr) { networkCount++; warningCount++; }
            else if (isDecrypt) { decryptCount++; warningCount++; }
            else warningCount++;

            const pillLabel = st === 'VALID'
                ? (rep.serverVerified ? `실서버 정상${rep.latencyMs ? ` · ${rep.latencyMs}ms` : ''}` : '로컬 무결성 양호')
                : st === 'EXPIRED' ? '세션 만료'
                : st === 'DECRYPT_ERROR' ? '볼트 복호화 오류'
                : st === 'MALFORMED' ? '토큰 형식 손상'
                : isNetErr ? '실서버 연결 확인 불가'
                : '쿠키 미등록';

            const pillCls = isLiveValid ? 'is-valid' : isNetErr ? '' : 'is-invalid';
            const php = (a.phpsessid || '').trim();
            const phpPreview = isDecrypt
                ? '복호화 불가'
                : (rep.maskedSession || a.maskedSession)
                    ? `${rep.maskedSession || a.maskedSession} (Vault)`
                    : (php ? `${php.substring(0, 6)}••••${php.slice(-2)}` : (rep.hasSession ? 'Keystore 보관됨' : '미입력'));
            const uniqPreview = isDecrypt
                ? '손상됨'
                : rep.hasUniqid ? '페어링 정상 (Vault)' : (rep.hasSession ? '미확인 · 일부 제한' : '미입력');

            const actionHtml = isDecrypt
                ? `<button type="button" class="btn btn-tonal btn-sm" data-diag-action="recover" data-acc-key="${escapeAttr(accKey)}">
                       <span class="material-symbols-outlined" style="font-size:14px;">lock_reset</span><span>볼트 초기화</span>
                   </button>`
                : hasAuth
                    ? `<button type="button" class="btn btn-tonal btn-sm" data-diag-action="login" data-acc-key="${escapeAttr(accKey)}">
                           <span class="material-symbols-outlined" style="font-size:14px;">key</span><span>${isLiveValid ? '세션 갱신' : '자동 재발급'}</span>
                       </button>`
                    : `<button type="button" class="btn btn-tonal btn-sm" data-diag-action="edit" data-acc-key="${escapeAttr(accKey)}">
                           <span class="material-symbols-outlined" style="font-size:14px;">edit</span><span>계정 보완</span>
                       </button>`;

            const checksLine = [
                { lbl: '볼트', ok: rep.vaultIntact },
                { lbl: '형식', ok: rep.tokenFormatValid },
                { lbl: 'uniq_id', ok: rep.hasUniqid },
                { lbl: rep.serverVerified ? '실서버' : '재로그인', ok: rep.serverVerified ? isLiveValid : rep.autoReloginReady }
            ].map(c => `<span class="diag-chk ${c.ok ? 'is-ok' : 'is-bad'}">${c.ok ? '✓' : '!'} ${c.lbl}</span>`).join('');

            return `
            <div class="diag-item ${isLiveValid || isNetErr ? '' : 'is-invalid'}" ${window.tecoSessionProgress?.attrs(accKey) || `data-sess-key="${escapeAttr(accKey)}"`}>
                <div class="diag-item-top">
                    <div class="diag-item-title">
                        <span class="material-symbols-outlined">${isLiveValid ? 'verified_user' : isNetErr ? 'wifi_off' : 'error'}</span>
                        <strong>${escapeHtml(a.name || '계정')}</strong>
                        ${a.folder ? `<span class="diag-group-pill">${escapeHtml(a.folder)}</span>` : ''}
                    </div>
                    <span class="diag-state-pill ${pillCls}">${escapeHtml(pillLabel)}</span>
                </div>
                <div class="diag-checks-strip">${checksLine}<span class="diag-age-pill">${escapeHtml(formatSessionAgeShort(rep.updatedAtMs))}</span></div>
                <div class="diag-kv-grid">
                    <div><span>PHPSESSID</span><code>${escapeHtml(phpPreview)}</code></div>
                    <div><span>uniq_id</span><code>${escapeHtml(uniqPreview)}</code></div>
                </div>
                <div class="diag-msg-line">${escapeHtml(rep.message || '')}</div>
                <div class="diag-item-foot">
                    <div class="diag-auth-meta">
                        <span class="material-symbols-outlined" style="font-size:15px;">${hasAuth ? 'account_circle' : 'no_accounts'}</span>
                        <span>${hasAuth ? `ID <strong>${escapeHtml(a.userId)}</strong> · 자동로그인 대비` : 'ID/PW 미등록'}</span>
                    </div>
                    ${actionHtml}
                </div>
            </div>`;
        }).join('');

        const healthScore = base.length > 0 ? Math.round(scoreSum / base.length) : 0;
        const heroBadge = warningCount === 0
            ? (meta.serverProbed ? '실서버 전수 검증 통과' : '로컬 무결성 양호')
            : decryptCount > 0 ? `볼트 오류 ${decryptCount}건`
            : networkCount === warningCount ? `통신 확인 불가 ${networkCount}건`
            : `점검 필요 ${warningCount}건`;

        const diagHtml = `
        <div class="diag-hero">
            <div class="diag-hero-main">
                <div>
                    <span class="diag-hero-kicker">SESSION INTEGRITY · ${meta.serverProbed ? 'VAULT + LIVE PROBE' : 'VAULT + TOKEN'}</span>
                    <div class="diag-hero-score">${healthScore}점</div>
                </div>
                <span class="diag-state-pill ${warningCount === 0 ? 'is-valid' : (networkCount === warningCount ? '' : 'is-invalid')}">${escapeHtml(heroBadge)}</span>
            </div>
            <div class="diag-hero-sub"><span>정상 인증</span><b>${validCount}개</b></div>
            <div class="diag-hero-sub"><span>점검/오류</span><b class="${warningCount > 0 ? 'is-warn' : ''}">${warningCount}개</b></div>
        </div>
        <div class="diag-list">${itemsHtml}</div>
        <div class="diag-actions-bar">
            <button type="button" class="btn btn-tonal" onclick="autoRefreshAllAccountSessions()">
                <span class="material-symbols-outlined">key_visualizer</span><span>전체 세션 일괄 갱신</span>
            </button>
            <button type="button" class="btn btn-tonal" onclick="renderSessionDiagnosticContent()">
                <span class="material-symbols-outlined">sync</span><span>정밀 재검사</span>
            </button>
            <button type="button" class="btn btn-filled" onclick="closeSessionDiagnosticModal()">닫기</button>
        </div>`;
        setHtmlIfChanged(body, diagHtml);
        base.forEach(a => syncSessionMotionDom(getAccountStableKey(a)));

        if (!body.dataset.delegatedBound) {
            body.dataset.delegatedBound = '1';
            body.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-diag-action]');
                if (!btn) return;
                const key = btn.dataset.accKey;
                if (btn.dataset.diagAction === 'login') {
                    triggerSingleAccountAutoLogin(key);
                } else if (btn.dataset.diagAction === 'recover') {
                    recoverAccountVaultSecret(key);
                    window.refreshDiagnosticResultsIfOpen?.();
                } else if (btn.dataset.diagAction === 'edit') {
                    closeSessionDiagnosticModal();
                    const reg = findRegisteredAccount(key);
                    if (reg) { openAccountProfileModal(reg.idx); return; }
                    const tIdx = accountsData.findIndex(t => getAccountStableKey(t) === key);
                    if (tIdx >= 0) openModal(tIdx);
                }
            });
        }
    }

    function triggerSingleAccountAutoLogin(accKeyOrIdx) {
        const found = findAnyAccountByIdentifier(accKeyOrIdx);
        if (!found || !found.acc) return;
        const acc = found.acc;
        const accId = acc.id || getAccountStableKey(acc);
        dispatchSingleAccountLogin(acc, accId);
    }

    function autoRefreshAllAccountSessions() {
        autoRefreshAllRegisteredAccountSessions();
    }

    /* === COURT STATS & ROTATION ANALYTICS MODAL (전문 분석기) === */
    function openStatsAnalyticsModal() {
        const m = document.getElementById('statsAnalyticsModal');
        renderStatsAnalyticsContent();
        window._safeModalOpen(m);
    }

    function closeStatsAnalyticsModal() {
        window._safeModalClose(document.getElementById('statsAnalyticsModal'), 240);
    }

    function handleStatsModalOverlay(e) {
        if (e.target === e.currentTarget) closeStatsAnalyticsModal();
    }

    function renderStatsAnalyticsContent() {
        const body = document.getElementById('statsAnalyticsBody');
        if (!body) return;

        const totalTasks = accountsData.length;
        const baseAccounts = getUniqueBaseAccounts();
        const counts = { '1코트': 0, '2코트': 0, '3코트': 0, '4코트': 0 };

        accountsData.forEach(a => {
            if (counts[a.court] !== undefined) counts[a.court]++;
        });

        const activeBookedAccounts = baseAccounts.filter(a => hasActiveReservation(a)).length;
        const availableAccounts = baseAccounts.filter(a => getAccountReservationStatus(a) === 'available').length;
        const recentAccounts = Math.max(0, baseAccounts.length - activeBookedAccounts - availableAccounts);

        const courtBars = Object.keys(counts).map(court => {
            const count = counts[court];
            const pct = totalTasks > 0 ? Math.round((count / totalTasks) * 100) : 0;
            return `
            <div class="stats-bar-row">
                <div class="stats-bar-head"><span>${escapeHtml(court)}</span><span>${count}건 (${pct}%)</span></div>
                <div class="stats-bar-track"><div class="stats-bar-fill" style="width:${pct}%;"></div></div>
            </div>`;
        }).join('');

        body.innerHTML = `
        <div class="stats-hero-grid">
            <div class="stats-stat-cell"><span>총 등록 작업</span><b>${totalTasks}<small>건</small></b></div>
            <div class="stats-stat-cell"><span>운용 고유 계정</span><b>${baseAccounts.length}<small>명</small></b></div>
        </div>
        <div class="stats-panel">
            <div class="stats-panel-head">
                <span class="material-symbols-outlined" style="font-size:17px;">sports_tennis</span>
                <span>코트별 작업 점유율 분석</span>
            </div>
            ${courtBars}
        </div>
        <div class="stats-panel">
            <div class="stats-panel-head">
                <span class="material-symbols-outlined" style="font-size:17px;">published_with_changes</span>
                <span>실시간 계정 회전율 · 배정 추천</span>
            </div>
            <div class="stats-rot-grid">
                <div><small>예약중</small><b>${activeBookedAccounts}</b></div>
                <div><small>7일 무예약(추천)</small><b>${availableAccounts}</b></div>
                <div><small>최근 예약</small><b>${recentAccounts}</b></div>
            </div>
        </div>
        <div style="display:grid;">
            <button type="button" class="btn btn-filled" onclick="closeStatsAnalyticsModal()">확인</button>
        </div>`;
    }

    function runSessionIntegrityChecker() {
        openSessionDiagnosticModal();
    }

    function runCourtSuccessReporter() {
        openStatsAnalyticsModal();
    }

    /* === SANDBOXED EXTENSIBLE CUSTOM SCRIPT ENGINE === */
    function getSanitizedAccountsForPlugin() {
        return accountsData.map(a => ({
            name: a.name || '',
            folder: a.folder || '기본 그룹',
            court: a.court || '',
            date: a.date || '',
            time1: a.time1 || '',
            time2: a.time2 || '',
            accountId: a.accountId || ''
        }));
    }

    window.Stella = {
        getAccounts: () => getSanitizedAccountsForPlugin(),
        addAccount: (acc) => {
            if (!acc || typeof acc !== 'object') return false;
            const safeTask = {
                folder: String(acc.folder || '기본 그룹').slice(0, 40),
                name: String(acc.name || '플러그인 작업').slice(0, 40),
                court: String(acc.court || '2코트'),
                date: String(acc.date || ''),
                time1: String(acc.time1 || ''),
                time2: String(acc.time2 || '선택안함'),
                accountId: String(acc.accountId || ''),
                userId: String(acc.userId || '')
            };
            accountsData.push(safeTask);
            autoSave();
            renderCards();
            return true;
        },
        getFolders: () => [...customFolders],
        addFolder: (f) => {
            const name = String(f || '').trim().slice(0, 40);
            if (name && !customFolders.includes(name)) { customFolders.push(name); autoSave(); renderCards(); }
        },
        log: (msg, type = 'system') => appendLog(`[PLUGIN-SANDBOX] ${String(msg)}`, type),
        showToast: (msg, icon, sub, type) => showToast(String(msg || ''), String(icon || 'info'), String(sub || ''), String(type || 'default')),
        notify: (title, msg) => sendSystemNotification(String(title || ''), String(msg || '')),
        switchTab: (tabId) => {
            if (['dash','accounts','sched','tasks','plugins','resv','logs'].includes(tabId)) switchTab(tabId);
        }
    };

    function executePluginInSandbox(code, pluginLabel = '테스트 플러그인') {
        return new Promise((resolve, reject) => {
            const iframe = document.createElement('iframe');
            iframe.setAttribute('sandbox', 'allow-scripts');
            iframe.style.display = 'none';

            const nonce = nextUid('sandbox');
            let settled = false;
            const timer = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    cleanup();
                    const err = new Error('플러그인 실행 시간이 초과되었습니다 (5초 제한).');
                    appendLog(`[ERR] 플러그인 '${pluginLabel}': ${err.message}`, 'error');
                    reject(err);
                }
            }, 5000);

            function cleanup() {
                clearTimeout(timer);
                window.removeEventListener('message', onMsg);
                if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }

            async function onMsg(ev) {
                if (!ev.source || ev.source !== iframe.contentWindow) return;
                const d = ev.data;
                if (!d || d.nonce !== nonce) return;

                if (d.type === 'done') {
                    if (!settled) { settled = true; cleanup(); resolve(d.result); }
                    return;
                }
                if (d.type === 'error') {
                    if (!settled) {
                        settled = true;
                        cleanup();
                        const err = new Error(d.message || '스크립트 실행 오류');
                        appendLog(`[ERR] 플러그인 '${pluginLabel}' 에러: ${err.message}`, 'error');
                        reject(err);
                    }
                    return;
                }
                if (d.type === 'rpc') {
                    let result = null;
                    let error = null;
                    try {
                        const fn = window.Stella[d.method];
                        if (typeof fn !== 'function') throw new Error(`허용되지 않는 API 호출: ${d.method}`);
                        result = fn(...(Array.isArray(d.args) ? d.args : []));
                    } catch (e) {
                        error = e.message || 'RPC error';
                    }
                    try {
                        iframe.contentWindow.postMessage({ nonce, type: 'rpc_reply', callId: d.callId, result, error }, '*');
                    } catch (_) {}
                }
            }

            window.addEventListener('message', onMsg);

            const safeUserCode = String(code || '').replace(/<\s*\/\s*script/gi, '<\\/script');
            const nonceJson = JSON.stringify(nonce);
            const initialAccountsJson = JSON.stringify(getSanitizedAccountsForPlugin());
            const initialFoldersJson = JSON.stringify([...customFolders]);

            iframe.srcdoc = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\';"></head><body><' + 'script>' + `
            (function(){
                const NONCE = ${nonceJson};
                const cachedAccounts = ${initialAccountsJson};
                const cachedFolders = ${initialFoldersJson};
                let callSeq = 0;
                const pending = {};
                window.addEventListener('message', function(ev) {
                    const m = ev.data;
                    if (!m || m.nonce !== NONCE || m.type !== 'rpc_reply') return;
                    const p = pending[m.callId];
                    if (!p) return;
                    delete pending[m.callId];
                    if (m.error) p.reject(new Error(m.error)); else p.resolve(m.result);
                });
                function rpc(method, args) {
                    return new Promise((resolve, reject) => {
                        const callId = ++callSeq;
                        pending[callId] = { resolve, reject };
                        parent.postMessage({ nonce: NONCE, type: 'rpc', callId, method, args }, '*');
                    });
                }
                window.__tecoStella = Object.freeze({
                    getAccounts: () => cachedAccounts.map(x => ({ ...x })),
                    getFolders: () => [...cachedFolders],
                    addAccount: (acc) => { rpc('addAccount', [acc]); },
                    addFolder: (f) => { rpc('addFolder', [f]); },
                    log: (msg, type) => { rpc('log', [msg, type]); },
                    showToast: (msg, icon, sub, type) => { rpc('showToast', [msg, icon, sub, type]); },
                    notify: (title, msg) => { rpc('notify', [title, msg]); },
                    switchTab: (tabId) => { rpc('switchTab', [tabId]); }
                });
                window.__tecoDone = function(res) {
                    setTimeout(() => parent.postMessage({ nonce: NONCE, type: 'done', result: res === undefined ? null : res }, '*'), 30);
                };
                window.__tecoFail = function(err) {
                    const msg = err && err.message ? err.message : String(err || '스크립트 오류');
                    parent.postMessage({ nonce: NONCE, type: 'error', message: msg }, '*');
                };
                window.addEventListener('error', function(ev) {
                    window.__tecoFail(ev.error || ev.message);
                });
            })();
            ` + '<' + '/script>' + '<' + 'script>Promise.resolve().then(async function(Stella){\n' + safeUserCode + '\n}.bind(null, window.__tecoStella)).then(window.__tecoDone, window.__tecoFail);<' + '/script></body></html>';
            document.body.appendChild(iframe);
        });
    }

    function openCustomPluginModal() {
        const m = document.getElementById('customPluginModal');
        document.getElementById('cp_name').value = '';
        document.getElementById('cp_desc').value = '';
        document.getElementById('cp_code').value = `// 예제: 격리 샌드박스에서 실행되는 안전한 플러그인\nconst accounts = Stella.getAccounts();\nStella.log("총 작업 수: " + accounts.length);\nStella.showToast("플러그인 실행 성공", "check", "", "success");`;
        window._safeModalOpen(m);
    }

    function closeCustomPluginModal() {
        window._safeModalClose(document.getElementById('customPluginModal'), 240);
    }

    function handleCustomPluginOverlay(e) { if (e.target === e.currentTarget) closeCustomPluginModal(); }

    function testRunCustomPlugin() {
        const code = document.getElementById('cp_code').value;
        executePluginInSandbox(code, '테스트').catch(e => {
            window.openDetailNotice?.('스크립트 오류', e && e.message ? e.message : String(e));
        });
    }

    function saveCustomPlugin() {
        if (document.getElementById('customPluginModal')?.dataset.closing === '1') return;
        const name = document.getElementById('cp_name').value.trim() || '새 커스텀 플러그인';
        const desc = document.getElementById('cp_desc').value.trim();
        const code = document.getElementById('cp_code').value;

        customPlugins.push({ name, desc, code });
        localStorage.setItem('aurora_custom_plugins', JSON.stringify(customPlugins));
        closeCustomPluginModal();
        renderPluginHub();
        showToast('플러그인 저장 완료', 'check', name, 'success');
    }

    function runCustomPlugin(idx) {
        const cp = customPlugins[idx];
        if (!cp) return;
        executePluginInSandbox(cp.code, cp.name).catch(e => {
            window.openDetailNotice?.('플러그인 실행 오류', e && e.message ? e.message : String(e));
        });
    }

    async function deleteCustomPlugin(idx) {
        const cp = customPlugins[idx];
        const ok = await showConfirmModal(
            '플러그인 삭제',
            `'${cp?.name || '커스텀 플러그인'}' 스크립트를 삭제할까요?`,
            '삭제',
            true,
            'delete'
        );
        if (!ok) return;
        customPlugins.splice(idx, 1);
        localStorage.setItem('aurora_custom_plugins', JSON.stringify(customPlugins));
        renderPluginHub();
    }

    /* === TAB 5: RESERVATION INSPECTION & CANCEL === */
    function hasActiveReservation(acc, idx) {
        if (!acc) return false;
        let list = getAccountRealtimeReservationHistory(acc);
        if (!list.length && idx !== undefined && allReservationsCache[idx] && Array.isArray(allReservationsCache[idx])) {
            list = allReservationsCache[idx];
        }
        if (!list || !list.length) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return list.some(r => {
            if (!r) return false;
            const st = String(r.status || '').trim();
            if (st.includes('취소') || st === '이용완료' || st === '지난예약') return false;
            if (r.date) {
                const d = parseLocalYmd(r.date);
                if (d && d.getTime() < today.getTime()) {
                    return false;
                }
            }
            return st === '예약중' || st === '예약완료' || st === '예약확정' || !!r.deleteUrl;
        });
    }

    function getAccountReservationStatus(acc, idx) {
        if (hasActiveReservation(acc, idx)) return 'booked';

        const history = getAccountRealtimeReservationHistory(acc);
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        let latestTimestamp = 0;
        if (history && history.length > 0) {
            history.forEach(r => {
                if (!r || isReservationCancelled(r)) return;
                if (r.date) {
                    const d = parseLocalYmd(r.date);
                    const t = d ? d.getTime() : NaN;
                    if (!isNaN(t) && t <= now.getTime() && t > latestTimestamp) {
                        latestTimestamp = t;
                    }
                }
            });
        }

        if (latestTimestamp === 0) return 'available';
        const daysAgo = Math.floor((now.getTime() - latestTimestamp) / 86400000);
        if (daysAgo >= 7) return 'available';

        return 'recent';
    }

    /* === Unified Account List for Reservation View (Account-First) === */
    function getResvAccounts() {
        if (registeredAccounts && registeredAccounts.length > 0) {
            return registeredAccounts.map((a, i) => ({ ...a, _resvIdx: i, _source: 'registered' }));
        }
        return accountsData.map((a, i) => ({ ...a, _resvIdx: i, _source: 'task' }));
    }


    function selectAllResvAccounts() {
        currentSelectedAccountIndex = -2;
        localStorage.setItem('aurora_resv_selected_acc_idx', '-2');
        window.rvScope?.(-2);
        refreshCurrentReservation();
    }

    function selectResvAccount(idx) {
        currentSelectedAccountIndex = idx;
        localStorage.setItem('aurora_resv_selected_acc_idx', String(idx));
        window.rvScope?.(idx);
        refreshCurrentReservation();
    }

    function inspectAccountReservation(idx) {
        currentSelectedAccountIndex = idx;
        localStorage.setItem('aurora_resv_selected_acc_idx', String(idx));
        switchTab('resv');
        fetchAccountReservations(idx);
    }

    function refreshCurrentReservation() {
        const resvAccs = getResvAccounts();
        if (currentSelectedAccountIndex === -2) {
            fetchAllAccountsReservations();
        } else if (currentSelectedAccountIndex >= 0 && currentSelectedAccountIndex < resvAccs.length) {
            fetchAccountReservations(currentSelectedAccountIndex);
        } else if (resvAccs.length > 0) {
            currentSelectedAccountIndex = -2;
            fetchAllAccountsReservations();
        } else {
            showToast('조회할 계정이 없습니다', 'info', '세션 탭에서 먼저 계정을 등록해주세요.', 'info');
        }
    }

    const _pendingFetchTimers = {};
    function clearFetchTimer(accKey) {
        if (accKey && _pendingFetchTimers[accKey]) {
            clearTimeout(_pendingFetchTimers[accKey]);
            delete _pendingFetchTimers[accKey];
        }
    }
    function armFetchTimer(accKey) {
        if (!accKey || !window.AndroidBridge?.fetchReservationsNative) return;
        clearFetchTimer(accKey);
        _pendingFetchTimers[accKey] = setTimeout(() => {
            delete _pendingFetchTimers[accKey];
            const errB64 = typeof btoa === 'function'
                ? btoa(unescape(encodeURIComponent('예약 조회 응답 시간 초과 (12s)')))
                : '';
            onReservationFetchResult(accKey, false, errB64);
        }, 12000);
    }

    function fetchAllAccountsReservations() {
        const resvAccs = getResvAccounts();
        if (!resvAccs.length) {
            window.renderAllReservationsView?.();
            return;
        }
        allReservationsCache = {};
        if (window.AndroidBridge && window.AndroidBridge.fetchReservationsNative) {
            resvAccs.forEach((acc, i) => {
                const key = getAccountStableKey(acc) || String(i);
                startSessionMotion(key, 'sync', 26, true);
                armFetchTimer(key);
                window.AndroidBridge.fetchReservationsNative(key, acc.phpsessid || '', acc.uniqid || '');
            });
            showToast('실서버 예약 조회 시작', 'sync', `총 ${resvAccs.length}개 계정 실시간 동기화 중...`, 'info');
        } else {
            resvAccs.forEach((acc, i) => {
                const key = getAccountStableKey(acc) || String(i);
                queueSessionMotion(key, 'sync', 14);
                setTimeout(() => {
                    startSessionMotion(key, 'sync', 34, true);
                    setTimeout(() => completeSessionMotion(key, !acc.vaultDecryptError && acc.sessionStatus !== 'EXPIRED'), 260);
                }, i * 140);
            });
            window.renderAllReservationsView?.();
            showToast('미리보기 모드', 'info', '안드로이드 앱에서 실서버 조회가 실행됩니다.', 'info');
        }
    }

    function fetchAccountReservations(idx) {
        const resvAccs = getResvAccounts();
        const acc = resvAccs[idx];
        if (!acc) return;
        const key = getAccountStableKey(acc) || String(idx);
        if (window.AndroidBridge && window.AndroidBridge.fetchReservationsNative) {
            startSessionMotion(key, 'sync', 24, true);
            armFetchTimer(key);
            window.AndroidBridge.fetchReservationsNative(key, acc.phpsessid || '', acc.uniqid || '');
            showToast('예약 내역 조회 중', 'sync', `'${acc.name}' 서버 확인 중...`, 'info');
        } else {
            startSessionMotion(key, 'sync', 30, true);
            setTimeout(() => completeSessionMotion(key, !acc.vaultDecryptError && acc.sessionStatus !== 'EXPIRED'), 320);
            window.renderAllReservationsView?.();
            showToast('미리보기 모드', 'info', `'${acc.name}' 안드로이드 앱 환경에서 실서버 조회됨`, 'info');
        }
    }


    function parseReservationsFromHtml(htmlStr, acc) {
        if (!htmlStr) return [];

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // 1. sub01_07_01.html: Calendar schedule format with user reservations
        if (htmlStr.includes('schedule_body') || htmlStr.includes('schedule_year')) {
            const reservations = [];
            const ymMatch = htmlStr.match(/class=["']schedule_year["']>(\d{4})<\/span>\s*<span\s*class=["']schedule_month["']>\.?(\d{1,2})<\/span>/i);
            const now = new Date();
            const year = ymMatch ? ymMatch[1] : String(now.getFullYear());
            const month = ymMatch ? ymMatch[2].padStart(2, '0') : String(now.getMonth() + 1).padStart(2, '0');

            const targetUser = acc && (acc.userId || acc.id || '').trim().toLowerCase();

            const tableMatches = htmlStr.match(/<table[^>]*class=["']schedule_body["'][^>]*>[\s\S]*?<\/table>/gi) || [];
            tableMatches.forEach(block => {
                const dayMatch = block.match(/<font[^>]*size=["']3["']>(\d+)<\/font>/i) || block.match(/class=["']date_num["'][^>]*>[\s\S]*?(\d+)/i);
                if (!dayMatch) return;
                const day = dayMatch[1].padStart(2, '0');
                const dateStr = `${year}-${month}-${day}`;
                const resDate = parseLocalYmd(dateStr);
                const isPast = !!resDate && resDate.getTime() < today.getTime();

                const resvRegex = /<a[^>]+href=['"]([^'"]+)['"][^>]*>([^<]+)님\s*예약<\/a>/gi;
                let m;
                while ((m = resvRegex.exec(block)) !== null) {
                    const bookedUser = m[2].trim().toLowerCase();
                    const viewUrl = m[1].trim();

                    // Strict exact match on userId to prevent arbitrary bookings
                    if (targetUser && bookedUser === targetUser) {
                        reservations.push({
                            date: dateStr,
                            courtStr: '창골 테니스장 예약',
                            status: isPast ? '이용완료' : '예약완료',
                            detailUrl: viewUrl,
                            deleteUrl: null
                        });
                    }
                }
            });

            return reservations;
        }

        // 2. Table-based reservation list format (sub01_07_02.html or personal reservations table)
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlStr, 'text/html');

        const bodyText = doc.body ? doc.body.innerText || '' : htmlStr;
        if (bodyText.includes('예약 내역이 없습니다') || bodyText.includes('등록된 예약이 없습니다') || bodyText.includes('등록된 예약 내역이 없습니다') || bodyText.includes('조회된 내역이 없습니다')) {
            return [];
        }

        const tables = Array.from(doc.querySelectorAll('table'));
        if (tables.length === 0) {
            return [];
        }

        let targetTable = tables[0];
        let maxScore = -1;

        tables.forEach(tbl => {
            let score = 0;
            const txt = tbl.innerText || '';
            if (txt.includes('날짜') || txt.includes('일자')) score += 10;
            if (txt.includes('코트')) score += 10;
            if (txt.includes('시간') || txt.includes('구분')) score += 5;
            if (txt.includes('취소') || txt.includes('상태')) score += 10;
            const rowCount = tbl.querySelectorAll('tr').length;
            score += rowCount;

            if (score > maxScore) {
                maxScore = score;
                targetTable = tbl;
            }
        });

        const rows = Array.from(targetTable.querySelectorAll('tr'));
        const reservations = [];

        rows.forEach(r => {
            const cols = Array.from(r.querySelectorAll('td, th'));
            if (!cols || cols.length < 2) return;

            const cellTexts = cols.map(c => (c.innerText || c.textContent || '').trim());
            const dateCellIdx = cellTexts.findIndex(t => /\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(t));
            if (dateCellIdx < 0) return;

            const rawDateMatch = cellTexts[dateCellIdx].match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
            const date = rawDateMatch ? `${rawDateMatch[1]}-${rawDateMatch[2].padStart(2,'0')}-${rawDateMatch[3].padStart(2,'0')}` : '';

            const cleanDateStr = date.replace(/\./g, '-').trim();
            const resDate = parseLocalYmd(cleanDateStr);
            const isPast = !!resDate && resDate.getTime() < today.getTime();

            let courtStr = '';
            let deleteUrl = null;
            let status = isPast ? '이용완료' : '예약완료';

            const extractCancelHref = (cell) => {
                if (!cell) return '';
                const a = cell.querySelector('a');
                if (!a) return '';
                const rawHref = a.getAttribute('href') || '';
                const safeHref = sanitizeUrlPath(rawHref);
                if (safeHref) return safeHref;
                const onclickStr = a.getAttribute('onclick') || '';
                const m = onclickStr.match(/['"]([^'"]*(?:del|delete|ptype\s*=\s*del)[^'"]*)['"]/i);
                return m ? sanitizeUrlPath(m[1]) : '';
            };

            if (cols.length >= 6) {
                const c1 = cols[1].innerText.trim();
                const c2 = cols[2].innerText.trim();
                const c3 = cols[3].innerText.trim();
                const c4 = cols[4].innerText.trim();
                const actionTd = cols[5];

                const courts = [];
                if (c1) courts.push(`1코트(${c1})`);
                if (c2) courts.push(`2코트(${c2})`);
                if (c3) courts.push(`3코트(${c3})`);
                if (c4) courts.push(`4코트(${c4})`);

                courtStr = courts.length ? courts.join(', ') : (cols[1] ? cols[1].innerText.trim() : '정보 없음');

                const cancelHref = extractCancelHref(actionTd);
                const actionTxt = actionTd ? actionTd.innerText.trim() : '';

                if (cancelHref && !isPast) {
                    status = '예약중';
                    deleteUrl = cancelHref;
                } else if (actionTxt.includes('취소')) {
                    status = '취소';
                } else if (actionTd) {
                    status = isPast ? '이용완료' : (actionTxt || '예약완료');
                }
            } else {
                const textParts = cols.map(c => c.innerText.trim()).filter(Boolean);
                courtStr = textParts.slice(1, -1).join(' / ') || textParts[1] || '코트 정보';
                
                const lastCol = cols[cols.length - 1];
                const cancelHref = extractCancelHref(lastCol);
                const lastTxt = lastCol ? lastCol.innerText.trim() : '';

                if (cancelHref && !isPast) {
                    status = '예약중';
                    deleteUrl = cancelHref;
                } else if (lastTxt.includes('취소')) {
                    status = '취소';
                } else if (lastCol) {
                    status = isPast ? '이용완료' : (lastTxt || '예약완료');
                }
            }

            if (date && date.length >= 8) {
                reservations.push({ date, courtStr, status, deleteUrl });
            }
        });

        return reservations;
    }

    function openReservationDetail(url) {
        const clean = sanitizeUrlPath(url);
        if (!clean) return;
        const base = getReservationBaseUrl().replace(/\/+$/, '');
        const fullUrl = clean.startsWith('http') ? clean : (base + (clean.startsWith('/') ? '' : '/m/') + clean);
        if (window.AndroidBridge && window.AndroidBridge.openExternalBrowser) {
            window.AndroidBridge.openExternalBrowser(fullUrl);
        } else {
            window.open(fullUrl, '_blank');
        }
    }

    function decodeUtf8Base64(b64Str) {
        if (!b64Str) return '';
        try {
            const binStr = atob(b64Str);
            const bytes = new Uint8Array(binStr.length);
            for (let i = 0; i < binStr.length; i++) {
                bytes[i] = binStr.charCodeAt(i);
            }
            return new TextDecoder('utf-8').decode(bytes);
        } catch(e) {
            try {
                return decodeURIComponent(escape(atob(b64Str)));
            } catch(e2) {
                try {
                    return atob(b64Str);
                } catch(e3) {
                    return String(b64Str);
                }
            }
        }
    }

    function applyAccountSessionState(acc, nextStatus, hasSessionFlag = null) {
        if (!acc || !nextStatus) return;
        const st = String(nextStatus).toUpperCase();
        acc.sessionStatus = st;
        if (hasSessionFlag !== null) acc.hasSession = !!hasSessionFlag;
        if (st === 'DECRYPT_ERROR') acc.vaultDecryptError = true;
        else if (st === 'VALID') acc.vaultDecryptError = false;
        const accKey = getAccountStableKey(acc);
        if (accKey) liveSessionStatusStore[accKey] = st;
        if (acc.id) liveSessionStatusStore[acc.id] = st;
        if (acc.userId) liveSessionStatusStore[acc.userId] = st;
    }

    function applyAccountReservationsCache(acc, reservations, fetchedAtMs = Date.now(), idxHint = -1) {
        if (!acc || !Array.isArray(reservations)) return;
        const resvAccs = getResvAccounts();
        const accKey = getAccountStableKey(acc);
        const idx = idxHint >= 0 ? idxHint : resvAccs.findIndex(a =>
            a === acc ||
            (accKey && getAccountStableKey(a) === accKey) ||
            (acc.id && a.id === acc.id) ||
            (acc.userId && a.userId && a.userId.trim().toLowerCase() === acc.userId.trim().toLowerCase())
        );
        if (accKey) realtimeReservationsStore[accKey] = reservations;
        if (acc.id) realtimeReservationsStore[acc.id] = reservations;
        if (acc.userId) {
            realtimeReservationsStore['uid_' + String(acc.userId).trim().toLowerCase()] = reservations;
            realtimeReservationsStore[acc.userId] = reservations;
        }
        if (isAccountNameUniqueInList(acc.name)) {
            realtimeReservationsStore[acc.name] = reservations;
        }
        if (idx >= 0) {
            realtimeReservationsStore[idx] = reservations;
            allReservationsCache[idx] = reservations;
        }
        if (accKey) _resvFetchedAtStore[accKey] = fetchedAtMs;
        if (acc.id) _resvFetchedAtStore[acc.id] = fetchedAtMs;
        if (acc.userId) _resvFetchedAtStore['uid_' + String(acc.userId).trim().toLowerCase()] = fetchedAtMs;
    }

    function onReservationFetchResult(accountId, success, data) {
        clearFetchTimer(String(accountId || ''));
        const resvAccs = getResvAccounts();
        let idx = resvAccs.findIndex(a => a.id === accountId || getAccountStableKey(a) === accountId);
        if (idx < 0 && /^\d+$/.test(String(accountId))) {
            idx = parseInt(accountId, 10);
        }
        const acc = (idx >= 0 ? resvAccs[idx] : null) || (findAnyAccountByIdentifier(accountId) || {}).acc;
        if (!acc) return;
        clearFetchTimer(getAccountStableKey(acc));

        let reservations = null;
        let isSessionExpired = false;
        let schemaMismatch = false;

        if (success && data) {
            const htmlStr = decodeUtf8Base64(data);
            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlStr, 'text/html');
            const tableList = Array.from(doc.querySelectorAll('table'));
            const hasTable = tableList.length > 0;
            const hasLogout = htmlStr.includes('logout.php') || htmlStr.includes('로그아웃');
            const hasLoginLink = htmlStr.includes('login.php') || htmlStr.includes('로그인');
            const hasEmptyNotice = htmlStr.includes('예약 내역이 없습니다') ||
                                   htmlStr.includes('예약내역이 없습니다') ||
                                   htmlStr.includes('등록된 예약이 없습니다') ||
                                   htmlStr.includes('등록된 예약 내역이 없습니다') ||
                                   htmlStr.includes('조회된 내역이 없습니다');
            const isScheduleCalendar = htmlStr.includes('schedule_body') || htmlStr.includes('schedule_year');
            const hasExplicitAlert = htmlStr.includes('로그인 후 이용') ||
                                     htmlStr.includes('로그인 후 사용') ||
                                     htmlStr.includes('로그인이 필요') ||
                                     htmlStr.includes('올바르지 않은') ||
                                     ((htmlStr.includes('alert(') || htmlStr.includes('history.back')) && !hasTable && !hasEmptyNotice && !isScheduleCalendar);

            if (hasExplicitAlert) {
                isSessionExpired = true;
            } else if (isScheduleCalendar) {
                reservations = parseReservationsFromHtml(htmlStr, acc) || [];
                isSessionExpired = !!(acc.userId && hasLoginLink && !hasLogout);
            } else if (hasTable || hasEmptyNotice || hasLogout) {
                const parsed = parseReservationsFromHtml(htmlStr, acc) || [];
                const hasExpectedTableWords = /날짜|일자|코트|예약내역|예약 내역|등록된 예약|조회된 내역|취소/.test(htmlStr);
                if (!hasEmptyNotice && parsed.length === 0 && !hasExpectedTableWords) {
                    schemaMismatch = true;
                } else {
                    reservations = parsed;
                }
            } else if (/로그인|passwd|회원만|login\.php/i.test(htmlStr)) {
                isSessionExpired = true;
            } else {
                schemaMismatch = true;
            }
        } else {
            const errTxt = data ? decodeUtf8Base64(data) : '';
            if (/HTML 구조 변경/.test(errTxt)) {
                schemaMismatch = true;
            } else if (/로그인|세션|회원|인증|쿠키 없음|PHPSESSID|401|403/.test(errTxt)) {
                isSessionExpired = true;
            }
        }

        const accKey = getAccountStableKey(acc);

        if (success && reservations !== null && !isSessionExpired && !schemaMismatch) {
            applyAccountSessionState(acc, 'VALID', true);
            safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
            completeSessionMotion(accKey, true);

            applyAccountReservationsCache(acc, reservations, Date.now(), idx);
            safeSetStorageJson('aurora_realtime_reservations', realtimeReservationsStore);
            safeSetStorageJson('aurora_realtime_resv_fetched_at', _resvFetchedAtStore);
        } else if (schemaMismatch) {
            completeSessionMotion(accKey, false);
            if (idx >= 0) allReservationsCache[idx] = { error: true, expired: false, schemaMismatch: true };
            appendLog(`[HTML] '${acc.name}' 서버 응답 HTML 구조가 변경되었거나 비정상 응답입니다 (기존 캐시·세션 유지).`, 'error');
            showToast('서버 응답 구조 변경 감지', 'warning', '기존 캐시 데이터를 유지했습니다. 서버 페이지 점검을 확인해 주세요.', 'warn');
        } else if (isSessionExpired) {
            acc.sessionStatus = 'EXPIRED';
            liveSessionStatusStore[accKey] = 'EXPIRED';
            if (acc.userId) liveSessionStatusStore[acc.userId] = 'EXPIRED';
            safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
            completeSessionMotion(accKey, false);

            if (idx >= 0) allReservationsCache[idx] = { error: true, expired: true };
            appendLog(`[AUTH] '${acc.name}' 계정 세션 확인 실패 (쿠키 만료 검출)`, 'error');
        } else {
            completeSessionMotion(accKey, false);
            if (idx >= 0) allReservationsCache[idx] = { error: true, expired: false };
            appendLog(`[NET] '${acc.name}' 예약 조회 통신 오류 (기존 인증 상태 유지)`, 'system');
        }

        withSyncMotionSuppressed(() => {
            window.rxMarkUpdated?.(false);
            renderRegisteredAccounts(false);
            window.renderDashboard?.();
            window.refreshHub?.(false);
            window.saRefreshIfOpen?.();
            window.refreshDiagnosticResultsIfOpen?.();
        });
    }

    const _pendingCancelMeta = {};

    async function cancelReservation(deleteUrl, accountIndex, dateStr, courtStr) {
        const resvAccs = getResvAccounts();
        const acc = resvAccs[accountIndex] || registeredAccounts[accountIndex] || accountsData[accountIndex];
        if (!acc) return;
        const cleanDel = sanitizeUrlPath(deleteUrl);
        if (!cleanDel) {
            window.openDetailNotice?.('취소 불가', '유효하지 않은 예약 취소 경로입니다.');
            return;
        }
        const ok = await showConfirmModal(
            '예약 취소 확인',
            `계정: ${acc.name}\n날짜: ${dateStr}\n코트: ${courtStr}\n\n정말로 이 예약을 취소하시겠습니까?`,
            '예약 취소',
            true,
            'cancel'
        );
        if (!ok) return;

        appendLog(`[SYS] ${acc.name} 예약 취소 요청 전송 중... (${dateStr})`, 'system');

        const accKey = getAccountStableKey(acc) || String(accountIndex);
        _pendingCancelMeta[accKey] = { deleteUrl: cleanDel, dateStr, courtStr };
        if (window.AndroidBridge && window.AndroidBridge.cancelReservationNative) {
            window.AndroidBridge.cancelReservationNative(accKey, cleanDel, acc.phpsessid || '', acc.uniqid || '');
        } else {
            onCancelResult(accKey, true, '시뮬레이션 취소 완료');
        }
    }

    function applyOptimisticCancelSync(acc, resvIdx, cancelMeta) {
        if (!acc || !cancelMeta || !cancelMeta.deleteUrl) return false;
        const accKey = getAccountStableKey(acc);
        const matchesCanceled = (item) => {
            if (!item || typeof item !== 'object') return false;
            return sanitizeUrlPath(item.deleteUrl || '') === cancelMeta.deleteUrl;
        };
        let touched = false;
        const storeKeys = [accKey, acc.name, resvIdx >= 0 ? String(resvIdx) : ''].filter(Boolean);
        storeKeys.forEach(k => {
            const list = realtimeReservationsStore[k];
            if (Array.isArray(list) && list.some(matchesCanceled)) {
                realtimeReservationsStore[k] = list.filter(r => !matchesCanceled(r));
                touched = true;
            }
        });
        if (resvIdx >= 0 && Array.isArray(allReservationsCache[resvIdx]) && allReservationsCache[resvIdx].some(matchesCanceled)) {
            allReservationsCache[resvIdx] = allReservationsCache[resvIdx].filter(r => !matchesCanceled(r));
            touched = true;
        }
        if (touched) {
            try { localStorage.setItem('aurora_realtime_reservations', JSON.stringify(realtimeReservationsStore)); } catch (_) {}
            withSyncMotionSuppressed(() => {
                window.renderAllReservationsView?.();
                window.renderDashboard?.();
                window.refreshHub?.(false);
                window.saRefreshIfOpen?.();
            });
        }
        return touched;
    }

    function onCancelResult(accountId, success, message) {
        const found = findAnyAccountByIdentifier(accountId);
        const resvAccs = getResvAccounts();
        const resvIdx = found && found.acc
            ? resvAccs.findIndex(a => getAccountStableKey(a) === getAccountStableKey(found.acc))
            : -1;
        const acc = (found && found.acc) || null;
        const accKey = acc ? getAccountStableKey(acc) : String(accountId || '');
        const cancelMeta = _pendingCancelMeta[accKey] || _pendingCancelMeta[accountId] || null;
        delete _pendingCancelMeta[accKey];
        delete _pendingCancelMeta[accountId];

        if (success) {
            applyOptimisticCancelSync(acc, resvIdx, cancelMeta);
            showToast('예약 취소 완료', 'check_circle', '', 'success');
            appendLog(`[SUCCESS] ${acc ? acc.name : ''} 예약 취소 완료`, 'success');
            withSyncMotionSuppressed(() => {
                window.rxMarkUpdated?.(false);
            });
            if (resvIdx >= 0) fetchAccountReservations(resvIdx);
            else if (currentSelectedAccountIndex === -2) fetchAllAccountsReservations();
        } else {
            const msgStr = String(message || '');
            if (acc && /로그인|세션 만료|회원만|인증/.test(msgStr)) {
                const sKey = getAccountStableKey(acc);
                acc.sessionStatus = 'EXPIRED';
                if (sKey) liveSessionStatusStore[sKey] = 'EXPIRED';
                if (acc.userId) liveSessionStatusStore[acc.userId] = 'EXPIRED';
                localStorage.setItem('aurora_live_session_status', JSON.stringify(liveSessionStatusStore));
                withSyncMotionSuppressed(() => {
                    renderRegisteredAccounts(false);
                    window.txRenderSessions?.();
                    window.refreshHub?.(false);
                    window.rxRender?.(false);
                });
            }
            window.openDetailNotice?.('예약 취소 실패', msgStr || '서버에서 취소 요청을 처리하지 못했습니다.');
            appendLog(`[ERROR] ${acc ? acc.name : ''} 예약 취소 실패: ${msgStr}`, 'error');
        }
    }

    /* === PERSISTENT LOG HISTORY ENGINE === */
    const MAX_LOG_SESSIONS = 20;
    const MAX_ENTRIES_PER_SESSION = 250;
    let logSessionsHistory = [];
    let currentLogSessionId = null;
    let currentViewingSessionId = 'live';
    let _logSaveTimeout = null;

    function initLogHistory() {
        try {
            const raw = localStorage.getItem('teco_log_history_sessions');
            if (raw) {
                logSessionsHistory = JSON.parse(raw);
                if (!Array.isArray(logSessionsHistory)) logSessionsHistory = [];
            }
        } catch(e) {
            logSessionsHistory = [];
        }

        const now = new Date();
        const timeStr = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')} ${now.toTimeString().split(' ')[0]}`;
        currentLogSessionId = 'sess_' + Date.now();
        const entries = _recoveredStorageKeys.length > 0
            ? [
                { time: now.toTimeString().split(' ')[0], text: `[SYS] 테코 (TECO) Automation Engine 준비 완료.`, type: 'system', cls: 'log-system' },
                { time: now.toTimeString().split(' ')[0], text: `[RECOVERY] 손상된 로컬 데이터 자동 복구: ${_recoveredStorageKeys.join(', ')}`, type: 'error', cls: 'log-error' }
            ]
            : [
                { time: now.toTimeString().split(' ')[0], text: '[SYS] 테코 (TECO) Automation Engine 준비 완료.', type: 'system', cls: 'log-system' }
            ];
        const initialSession = {
            id: currentLogSessionId,
            title: `앱 실행 (${now.toTimeString().split(' ')[0]})`,
            startedAt: now.toISOString(),
            formattedTime: timeStr,
            entries
        };
        logSessionsHistory.unshift(initialSession);
        if (logSessionsHistory.length > MAX_LOG_SESSIONS) {
            logSessionsHistory = logSessionsHistory.slice(0, MAX_LOG_SESSIONS);
        }
        debouncedSaveLogHistory();
        updateLogSessionDropdown();
    }

    function saveLogHistory() {
        safeSetStorageJson('teco_log_history_sessions', logSessionsHistory);
    }

    function debouncedSaveLogHistory() {
        if (_logSaveTimeout) clearTimeout(_logSaveTimeout);
        _logSaveTimeout = setTimeout(() => {
            _logSaveTimeout = null;
            saveLogHistory();
        }, 1200);
    }
    function flushPendingLogSave() {
        if (_logSaveTimeout) {
            clearTimeout(_logSaveTimeout);
            _logSaveTimeout = null;
            saveLogHistory();
        }
    }
    if (typeof window !== 'undefined' && !window._tecoLogFlushBound) {
        window._tecoLogFlushBound = true;
        const persistBeforeHide = () => {
            flushPendingLogSave();
            try { if (typeof saveRegisteredAccounts === 'function') saveRegisteredAccounts(); } catch (_) {}
            try { if (typeof autoSave === 'function') autoSave(); } catch (_) {}
        };
        window.addEventListener('pagehide', persistBeforeHide);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                persistBeforeHide();
                stopHeaderClockTimer();
            } else {
                scheduleHeaderClockTimer(true);
                if (isTimerWaiting && scheduledTargetTime) {
                    startSchedulerCountdownInterval(localStorage.getItem('aurora_target_time_val') || '00:00:00');
                }
            }
        });
    }

    function startNewManualLogSession(title = '새 실행 세션') {
        const now = new Date();
        const timeStr = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')} ${now.toTimeString().split(' ')[0]}`;
        currentLogSessionId = 'sess_' + Date.now();
        const newSession = {
            id: currentLogSessionId,
            title: `${title} (${now.toTimeString().split(' ')[0]})`,
            startedAt: now.toISOString(),
            formattedTime: timeStr,
            entries: [
                { time: now.toTimeString().split(' ')[0], text: `[SYS] 새 세션 시작: ${title} (${timeStr})`, type: 'system', cls: 'log-system' }
            ]
        };
        logSessionsHistory.unshift(newSession);
        if (logSessionsHistory.length > MAX_LOG_SESSIONS) {
            logSessionsHistory = logSessionsHistory.slice(0, MAX_LOG_SESSIONS);
        }
        saveLogHistory();
        currentViewingSessionId = 'live';
        updateLogSessionDropdown();
        renderCurrentSessionLogs();
    }

    function updateLogSessionDropdown() {
        const sel = document.getElementById('logSessionSelect');
        if (!sel) return;
        let html = `<option value="live">[LIVE] 실시간 현재 세션</option>`;
        logSessionsHistory.forEach(s => {
            const isCur = s.id === currentLogSessionId;
            const prefix = isCur ? '[현재] ' : '[보관] ';
            const count = s.entries ? s.entries.length : 0;
            const timeTag = (s.formattedTime || '').slice(5);
            html += `<option value="${escapeAttr(s.id)}">${prefix}${escapeHtml(timeTag)} · ${escapeHtml(s.title)} (${count}줄)</option>`;
        });
        sel.innerHTML = html;
        sel.value = currentViewingSessionId;
        window.syncUnifiedPickers?.();
    }

    function onSelectLogSession(val) {
        currentViewingSessionId = val;
        const banner = document.getElementById('pastLogNoticeBanner');
        const bannerText = document.getElementById('pastLogNoticeText');

        if (val === 'live' || val === currentLogSessionId) {
            if (banner) banner.style.display = 'none';
        } else {
            const sess = logSessionsHistory.find(s => s.id === val);
            if (banner && sess) {
                banner.style.display = 'flex';
                bannerText.textContent = `📅 [${sess.formattedTime}] ${sess.title} (${sess.entries.length}줄)`;
            }
        }
        renderCurrentSessionLogs();
    }

    function returnToLiveLogSession() {
        currentViewingSessionId = 'live';
        const sel = document.getElementById('logSessionSelect');
        if (sel) sel.value = 'live';
        const banner = document.getElementById('pastLogNoticeBanner');
        if (banner) banner.style.display = 'none';
        renderCurrentSessionLogs();
    }

    function renderCurrentSessionLogs() {
        const la = document.getElementById('logArea');
        if (!la) return;

        let sess = null;
        if (currentViewingSessionId === 'live' || currentViewingSessionId === currentLogSessionId) {
            sess = logSessionsHistory.find(s => s.id === currentLogSessionId);
        } else {
            sess = logSessionsHistory.find(s => s.id === currentViewingSessionId);
        }

        if (!sess || !sess.entries || sess.entries.length === 0) {
            la.innerHTML = `<div class="log-system">[SYS] 기록된 로그가 없습니다.</div>`;
            return;
        }

        let html = '';
        sess.entries.forEach(e => {
            html += `<div class="${e.cls || 'log-system'}"><span style="opacity:.5">${e.time}</span> ${escapeHtml(e.text)}</div>`;
        });
        la.innerHTML = html;
        la.scrollTop = la.scrollHeight;
    }

    function appendLog(text, type) {
        const cls = type === 'success' ? 'log-success' : type === 'error' ? 'log-error' : 'log-system';
        const now = new Date();
        const t = now.toTimeString().split(' ')[0];

        // Ensure active current session
        let curSess = logSessionsHistory.find(s => s.id === currentLogSessionId);
        if (!curSess) {
            initLogHistory();
            curSess = logSessionsHistory.find(s => s.id === currentLogSessionId);
        }

        if (curSess) {
            if (!curSess.entries) curSess.entries = [];
            curSess.entries.push({ time: t, text: String(text), type: type || 'system', cls: cls });
            if (curSess.entries.length > MAX_ENTRIES_PER_SESSION) {
                curSess.entries.shift();
            }

            // Auto-enrich title
            if (text.includes('예약 요청을 시작') || text.includes('지정 예약 대기') || text.includes('배치 실행')) {
                curSess.title = `예약 발송 (${t})`;
                updateLogSessionDropdown();
            } else if (text.includes('세션 일괄 갱신') || text.includes('자동 로그인')) {
                curSess.title = `세션 갱신 (${t})`;
                updateLogSessionDropdown();
            }
            debouncedSaveLogHistory();
        }

        window.axSyncStats?.();
        bumpUiStateVersion();
        // If viewing live, append a single row node cleanly instead of O(N) innerHTML re-parse
        if (currentViewingSessionId === 'live' || currentViewingSessionId === currentLogSessionId) {
            const la = document.getElementById('logArea');
            if (la) {
                const isLogsTab = document.getElementById('tab-logs')?.classList.contains('active');
                const row = document.createElement(isLogsTab ? 'button' : 'div');
                if (isLogsTab) {
                    row.type = 'button';
                    row.className = `ax-log-row ${cls}`;
                    const mark = cls === 'log-error' ? '!' : cls === 'log-success' ? '✓' : '·';
                    const lbl = cls === 'log-error' ? '오류' : cls === 'log-success' ? '성공' : '시스템';
                    row.innerHTML = `<time>${escapeHtml(t)}</time><span class="ax-eventmark">${mark}</span><span class="ax-eventcopy"><b>${lbl}</b><span>${escapeHtml(String(text))}</span></span><span class="ax-eventchev">›</span>`;
                } else {
                    row.className = cls;
                    row.innerHTML = `<span style="opacity:.5">${t}</span> ${escapeHtml(String(text))}`;
                }
                la.appendChild(row);
                while (la.childElementCount > MAX_ENTRIES_PER_SESSION && la.firstElementChild) {
                    la.firstElementChild.remove();
                }
                la.scrollTop = la.scrollHeight;
            }
        }
    }

    function getCurrentViewingLogText() {
        let sess = null;
        if (currentViewingSessionId === 'live' || currentViewingSessionId === currentLogSessionId) {
            sess = logSessionsHistory.find(s => s.id === currentLogSessionId);
        } else {
            sess = logSessionsHistory.find(s => s.id === currentViewingSessionId);
        }
        if (!sess || !sess.entries || sess.entries.length === 0) return '기록된 로그가 없습니다.';
        return `[테코 실행 로그 세션: ${sess.title} (${sess.formattedTime})]\n` +
            sess.entries.map(e => `[${e.time}] ${e.text}`).join('\n');
    }

    function copyCurrentLogs() {
        const text = getCurrentViewingLogText();
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                showToast('로그 복사 완료', 'content_copy', '클립보드에 로그 텍스트가 복사되었습니다.', 'success');
            }).catch(() => {
                fallbackCopy(text);
            });
        } else {
            fallbackCopy(text);
        }
    }

    function exportCurrentLogs() {
        const text = getCurrentViewingLogText();
        const now = new Date();
        const dateTag = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
        const filename = `teco_log_${dateTag}.txt`;

        if (window.AndroidBridge && window.AndroidBridge.saveFileNative) {
            window.AndroidBridge.saveFileNative(filename, text, 'text/plain');
            showToast('로그 파일 저장 완료', 'download', `다운로드 폴더에 ${filename} 저장됨`, 'success');
            return;
        }

        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        showToast('로그 다운로드 완료', 'download', `${filename} 파일로 저장되었습니다.`, 'success');
    }

    function shareCurrentLogs() {
        const text = getCurrentViewingLogText();
        const now = new Date();
        const filename = `teco_log_${now.getTime()}.txt`;
        if (window.AndroidBridge && window.AndroidBridge.shareFileNative) {
            window.AndroidBridge.shareFileNative(filename, text);
            return;
        }
        if (navigator.share) {
            navigator.share({ title: '테코 실행 로그', text: text }).catch(() => {});
        } else {
            copyCurrentLogs();
        }
    }

    async function deleteCurrentLogSession() {
        if (currentViewingSessionId === 'live' || currentViewingSessionId === currentLogSessionId) {
            const confirmed = await showConfirmModal(
                '현재 세션 로그 지우기',
                '현재 실행 중인 세션의 로그를 모두 비우시겠습니까?',
                '지우기', true, 'delete'
            );
            if (!confirmed) return;
            const curSess = logSessionsHistory.find(s => s.id === currentLogSessionId);
            if (curSess) curSess.entries = [];
            saveLogHistory();
            renderCurrentSessionLogs();
            updateLogSessionDropdown();
            showToast('세션 로그 초기화', 'delete_sweep', '', 'info');
        } else {
            const sess = logSessionsHistory.find(s => s.id === currentViewingSessionId);
            const confirmed = await showConfirmModal(
                '이전 세션 로그 삭제',
                `'${sess ? sess.title : '선택된'}' 세션 기록을 영구 삭제하시겠습니까?`,
                '삭제하기', true, 'delete'
            );
            if (!confirmed) return;
            logSessionsHistory = logSessionsHistory.filter(s => s.id !== currentViewingSessionId);
            saveLogHistory();
            returnToLiveLogSession();
            updateLogSessionDropdown();
            showToast('세션 삭제 완료', 'delete', '해당 세션 기록이 삭제되었습니다.', 'info');
        }
    }

    function _applyDefaultPreferences() {
        if (document.documentElement?.classList && !document.documentElement.classList.contains('dark')) toggleTheme();
        localStorage.setItem('aurora_motion_emphasis', 'on');
        document.documentElement?.classList?.remove('motion-lite');
        setSchedTarget('all');
        setRetryCount(3);
        setBgDaemonMode(true);
        setSwarmStrategyPreset('safe');
        setClockSyncMode(true);
        resetServerConfigToDefault();
        setSmartPreset('next_min_00');
        localStorage.setItem('teco_exec_policy', 'continue');
    }

    async function resetAppPreferencesPrompt() {
        if (window.isExecutionBusy?.()) {
            showToast('초기화 불가', 'error', '예약 대기 또는 실행을 중지한 뒤 시도해 주세요.', 'warn');
            return;
        }
        const ok = await showConfirmModal(
            '실행 · UI 설정 복원',
            '테마(다크 모드), 모션 효과, 스웜 전략, 시계 보정, 서버 주소를 기본값으로 되돌립니다.\n등록된 계정과 예약 작업은 그대로 유지됩니다.',
            '기본값 복원', false, 'restart_alt'
        );
        if (!ok) return;
        _applyDefaultPreferences();
        window.syncSettings?.();
        window.syncFolioConsole?.();
        window.syncExecOptionsUI?.();
        showToast('설정 복원 완료', 'restart_alt', '실행·UI 설정이 기본값으로 복원되었습니다.', 'success');
        appendLog('[SYS] 실행 및 UI 설정이 기본값으로 복원되었습니다.', 'system');
    }
    window.resetAppPreferencesPrompt = resetAppPreferencesPrompt;

    async function resetAllAppDataPrompt() {
        if (window.isExecutionBusy?.()) {
            if (isTimerWaiting) toggleTimerReservation(document.getElementById('schedBtn'));
            else {
                showToast('초기화 불가', 'error', '진행 중인 예약 실행이 끝난 뒤 시도해 주세요.', 'warn');
                return;
            }
        }
        const ok = await showConfirmModal(
            '전체 앱 데이터 초기화',
            `등록 계정(${registeredAccounts.length}개), 예약 작업(${accountsData.length}개), 폴더, 실행 로그 및 Keystore 인증 저장소를 모두 삭제합니다.\n이 작업은 되돌릴 수 없습니다.`,
            '모두 삭제 후 초기화', true, 'delete_forever'
        );
        if (!ok) return;
        if (window.AndroidBridge?.deleteAccountCredentialsNative) {
            registeredAccounts.forEach(a => {
                if (a?.id) {
                    try { window.AndroidBridge.deleteAccountCredentialsNative(a.id); } catch (_) {}
                }
            });
        }
        registeredAccounts = [];
        accountsData = [];
        customFolders = ['기본 그룹'];
        customPlugins = [];
        collapsedFolders = [];
        liveSessionStatusStore = {};
        realtimeReservationsStore = {};
        allReservationsCache = {};
        logSessionsHistory = [];
        lastExecutionReportData = null;
        window.rcClearHistory?.();
        if (typeof localStorage.clear === 'function') {
            localStorage.clear();
        } else {
            [
                'aurora_accounts', 'aurora_registered_accounts', 'aurora_custom_folders',
                'aurora_custom_plugins', 'aurora_collapsed_folders', 'aurora_live_session_status',
                'aurora_realtime_reservations', 'aurora_realtime_resv_fetched_at', 'aurora_log_sessions', 'aurora_last_report_data',
                'teco_active_exec_journal_v1', 'aurora_schema_ver',
                'aurora_server_config', 'aurora_agent_swarm_config', 'aurora_theme',
                'aurora_motion_emphasis', 'teco_exec_policy', 'teco_work_view',
                'aurora_scheduler_active', 'aurora_scheduled_target_time', 'aurora_raw_target_time',
                'aurora_target_time_val', 'aurora_sched_target', 'aurora_retry_count',
                'aurora_active_tab'
            ].forEach(k => localStorage.removeItem(k));
        }
        _resvFetchedAtStore = {};
        _applyDefaultPreferences();
        saveRegisteredAccounts();
        autoSave();
        initLogHistory();
        renderCards();
        renderRegisteredAccounts(true);
        window.renderWorkBoard?.(true);
        window.renderAllReservationsView?.();
        window.renderPluginHub?.();
        window.renderDashboard?.();
        window.refreshHub?.();
        window.syncSettings?.();
        window.syncFolioConsole?.();
        window.syncExecOptionsUI?.();
        showToast('전체 데이터 초기화 완료', 'delete_sweep', '초기 상태로 복원되었습니다.', 'info');
    }
    window.resetAllAppDataPrompt = resetAllAppDataPrompt;

    async function clearLogsPrompt() {
        const choice = await showConfirmModal(
            '로그 초기화 옵션',
            `전체 과거 히스토리(${logSessionsHistory.length}개 세션)를 초기화할까요?\n현재 보고 있는 세션만 비우거나 취소할 수 있습니다.`,
            '전체 히스토리 삭제', true, 'delete_sweep', '현재 세션만 비우기'
        );
        if (choice === true) {
            logSessionsHistory = [];
            saveLogHistory();
            initLogHistory();
            renderCurrentSessionLogs();
            showToast('전체 로그 초기화 완료', 'delete_sweep', '모든 과거 로그가 삭제되었습니다.', 'info');
        } else if (choice === 'extra') {
            const curSess = logSessionsHistory.find(s => s.id === currentLogSessionId);
            if (curSess) curSess.entries = [];
            saveLogHistory();
            renderCurrentSessionLogs();
            updateLogSessionDropdown();
            showToast('현재 세션 로그 비움', 'delete', '', 'info');
        }
    }

    function clearLogs() {
        const curSess = logSessionsHistory.find(s => s.id === currentLogSessionId);
        if (curSess) curSess.entries = [];
        saveLogHistory();
        renderCurrentSessionLogs();
    }


    /* === Reservation Request, Live Availability & Ground-Truth Verification === */
    const _pendingSendRequests = {};
    const _pendingVerifyRequests = {};
    const _pendingAvailRequests = {};

    window.onSendReservationResult = function(
        requestId, isSuccess, statusCode, message, attempt, totalAttempts,
        latencyMs, isSlotUnavailable, isEarlyWindow, isSessionExpired, isPermanentReject, isAmbiguousOutcome
    ) {
        const resolver = _pendingSendRequests[requestId];
        if (resolver) {
            delete _pendingSendRequests[requestId];
            const numericCode = Number(statusCode) || -1;
            resolver({
                isSuccess: !!isSuccess,
                statusCode: numericCode,
                message: String(message || ''),
                latencyMs: Number(latencyMs) || 0,
                isSlotUnavailable: !!isSlotUnavailable,
                isEarlyWindow: !!isEarlyWindow,
                isSessionExpired: !!isSessionExpired,
                isPermanentReject: !!isPermanentReject,
                isAmbiguousOutcome: !!(isAmbiguousOutcome || (!isSuccess && numericCode >= 500 && numericCode <= 599))
            });
        }
    };

    window.onBookingVerifyResult = function(requestId, jsonStr) {
        const resolver = _pendingVerifyRequests[requestId];
        if (resolver) {
            delete _pendingVerifyRequests[requestId];
            try { resolver(typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr); }
            catch (e) { resolver({ status: 'UNVERIFIED', confirmedOnServer: false, message: e.message }); }
        }
    };

    window.onDateAvailabilityResult = function(requestId, jsonStr) {
        const resolver = _pendingAvailRequests[requestId];
        if (resolver) {
            delete _pendingAvailRequests[requestId];
            try { resolver(typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr); }
            catch (e) { resolver({ success: false, dateStatus: 'ERROR', courts: {}, message: e.message }); }
        }
    };

    window.onPreWarmClockResult = function(jsonStr) {
        try {
            const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
            if (!res || !res.success || !(Number(res.serverDateEpochMs) > 0)) return;
            serverConfig.clockSkewMs = Number(res.clockSkewMs) || 0;
            serverConfig.clockUncertaintyMs = Number(res.clockUncertaintyMs) || 500;
            serverConfig.lastLatencyMs = Number(res.latencyMs) || serverConfig.lastLatencyMs;
            updateServerConfigUI();

            if (isTimerWaiting && scheduledTargetTime) {
                // Only dynamically re-align if plenty of buffer (> 5s) and shift >= 100ms
                const rawTargetTs = Number(localStorage.getItem('aurora_raw_target_time') || 0);
                if (rawTargetTs > 0 && serverConfig.clockSyncEnabled) {
                    const nextTarget = computeClockAdjustedTargetMs(rawTargetTs);
                    if (nextTarget > Date.now() + 5000 && Math.abs(nextTarget - scheduledTargetTime) >= 100) {
                        scheduledTargetTime = nextTarget;
                        localStorage.setItem('aurora_scheduled_target_time', String(nextTarget));
                        appendLog(`[SYNC] T-35s 정밀 시계 재보정 완료 (${serverConfig.clockSkewMs >= 0 ? '+' : ''}${serverConfig.clockSkewMs}ms · 오차 ±${serverConfig.clockUncertaintyMs}ms)`, 'system');
                    }
                }
            }
        } catch (_) {}
    };

    let _lastPreWarmSyncedAt = 0;
    window.onPreWarmSessionsResult = function(jsonStr, opts = {}) {
        try {
            const res = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
            if (!res || typeof res !== 'object' || !Array.isArray(res.items)) return;
            const syncedAtMs = Number(res.syncedAtEpochMs) || Date.now();
            if (!opts.force && res.syncedAtEpochMs && syncedAtMs === _lastPreWarmSyncedAt) return;
            _lastPreWarmSyncedAt = syncedAtMs;

            let touchedReg = false;
            let touchedTasks = false;
            let anyResvUpdated = false;
            const targetErrors = [];

            res.items.forEach(item => {
                if (!item || typeof item !== 'object') return;
                const uidLow = String(item.userId || '').trim().toLowerCase();
                const accMatch = findAnyAccountByIdentifier(item.accountId) ||
                    (uidLow ? findAnyAccountByIdentifier(item.userId) : null) ||
                    (uidLow ? findAnyAccountByIdentifier(`uid_${uidLow}`) : null) ||
                    (item.name && isAccountNameUniqueInList(item.name) ? findAnyAccountByIdentifier(item.name) : null);
                const acc = accMatch ? accMatch.acc : null;
                const accKey = acc ? getAccountStableKey(acc) : String(item.accountId || (uidLow ? `uid_${uidLow}` : '')).trim();
                const st = String(item.status || 'UNKNOWN').toUpperCase();

                if (acc) {
                    if (st === 'VALID') {
                        applyAccountSessionState(acc, 'VALID', true);
                        touchedReg = true;
                        if (accKey) completeSessionMotion(accKey, true);
                        if (item.reservationsSynced && Array.isArray(item.reservations)) {
                            applyAccountReservationsCache(acc, item.reservations, syncedAtMs);
                            anyResvUpdated = true;
                        }
                    } else if (st === 'DECRYPT_ERROR') {
                        applyAccountSessionState(acc, 'DECRYPT_ERROR', false);
                        touchedReg = true;
                        if (accKey) completeSessionMotion(accKey, false);
                    } else if (st === 'EXPIRED' || st === 'MISSING') {
                        applyAccountSessionState(acc, st, st === 'MISSING' ? false : !!item.hasSession);
                        touchedReg = true;
                        if (accKey) completeSessionMotion(accKey, false);
                    } else if (accKey) {
                        completeSessionMotion(accKey, false);
                    }
                } else if (accKey) {
                    if (st === 'VALID' || st === 'EXPIRED' || st === 'DECRYPT_ERROR' || st === 'MISSING') {
                        liveSessionStatusStore[accKey] = st;
                        if (item.userId) liveSessionStatusStore[item.userId] = st;
                    }
                    completeSessionMotion(accKey, st === 'VALID');
                }

                accountsData.forEach(t => {
                    if (!t) return;
                    const tUid = String(t.userId || '').trim().toLowerCase();
                    const matches = (item.accountId && (t.accountId === item.accountId || t.id === item.accountId)) ||
                        (uidLow && tUid === uidLow);
                    if (!matches) return;
                    if (st === 'VALID') {
                        if (!t.hasSession || t.vaultDecryptError) {
                            t.hasSession = true;
                            t.vaultDecryptError = false;
                            touchedTasks = true;
                        }
                    } else if (st === 'DECRYPT_ERROR') {
                        t.vaultDecryptError = true;
                        touchedTasks = true;
                    } else if (st === 'MISSING' && t.hasSession) {
                        t.hasSession = false;
                        touchedTasks = true;
                    }
                });

                if (item.isTarget && (st === 'EXPIRED' || st === 'DECRYPT_ERROR' || st === 'MISSING')) {
                    const label = item.name || acc?.name || item.accountId || '대상 계정';
                    const reason = st === 'DECRYPT_ERROR' ? 'Keystore 복호화 오류' : (st === 'MISSING' ? '세션 미등록' : '세션 만료(재로그인 실패)');
                    targetErrors.push(`${label}: ${reason}`);
                }
            });

            safeSetStorageJson('aurora_live_session_status', liveSessionStatusStore);
            if (anyResvUpdated) {
                safeSetStorageJson('aurora_realtime_reservations', realtimeReservationsStore);
                safeSetStorageJson('aurora_realtime_resv_fetched_at', _resvFetchedAtStore);
            }
            if (touchedReg) {
                const cleaned = registeredAccounts.map(scrubSecretFieldsForStorage);
                safeSetStorageJson('aurora_registered_accounts', cleaned);
            }
            if (touchedTasks) autoSave();

            const conflictMsgs = [];
            const seenConflicts = new Set();
            if (Array.isArray(res.conflictWarnings)) {
                res.conflictWarnings.forEach(cw => {
                    if (!cw || !cw.message) return;
                    const k = `${cw.accountId || ''}|${cw.date || ''}`;
                    seenConflicts.add(k);
                    conflictMsgs.push(cw.message);
                });
            }
            const activeTargets = typeof resolveSchedulerTargets === 'function' ? resolveSchedulerTargets() : [];
            activeTargets.forEach(t => {
                const msg = findSameDateReservationConflict(t);
                if (!msg) return;
                const k = `${t.accountId || t.userId || ''}|${normalizeDateYmdString(t.date || '')}`;
                if (!seenConflicts.has(k)) {
                    seenConflicts.add(k);
                    conflictMsgs.push(`${t.name || t.accountId || '작업'}: ${msg}`);
                }
            });

            withSyncMotionSuppressed(() => {
                renderRegisteredAccounts(false);
                renderCards();
                window.txRenderSessions?.();
                window.renderWorkBoard?.(false);
                if (anyResvUpdated) {
                    window.renderAllReservationsView?.();
                    window.rxMarkUpdated?.(false);
                }
                window.renderDashboard?.();
                window.refreshHub?.(true);
                window.saRefreshIfOpen?.();
                window.syncFolioConsole?.();
                window.rcRender?.();
                window.refreshDiagnosticResultsIfOpen?.();
            });

            const total = Number(res.totalAccounts) || res.items.length;
            const validCnt = Number(res.validCount) || 0;
            const refrCnt = Number(res.refreshedCount) || 0;
            const syncCnt = Number(res.reservationSyncedCount) || 0;
            const issueCount = targetErrors.length + conflictMsgs.length;
            appendLog(
                `[PREWARM] 전체 세션 ${total}개 검증 완료 — 유효 ${validCnt}(갱신 ${refrCnt}) · 예약동기화 ${syncCnt}` +
                (issueCount > 0 ? ` · 점검필요 ${issueCount}건` : ''),
                issueCount > 0 ? 'error' : 'success'
            );

            if (issueCount > 0) {
                const detailLines = [...targetErrors, ...conflictMsgs];
                detailLines.forEach(line => appendLog(`[PREWARM][WARN] ${line}`, 'error'));
                const remainMs = scheduledTargetTime ? (scheduledTargetTime - Date.now()) : Infinity;
                showToast('사전 세션·중복 점검 필요', 'warning', detailLines[0], 'warn');
                if (!opts.silent && remainMs > 6000) {
                    window.openDetailNotice?.('예약 실행 전 세션 · 중복 점검 알림', detailLines.join('\n'));
                }
            } else if (!opts.silent && total > 0) {
                showToast(
                    '전체 세션 사전 검증·동기화 완료',
                    'verified_user',
                    `총 ${total}개 중 ${validCnt}개 정상 · 예약내역 ${syncCnt}개 최신화`,
                    'success'
                );
            }
        } catch (_) {}
    };

    async function verifyBookingOnServerAsync(acc, dateStr, court, time1, time2) {
        if (!(window.AndroidBridge && window.AndroidBridge.verifyBookingOnServerNative)) {
            return { status: 'UNVERIFIED', confirmedOnServer: false, matchedSummary: '', message: '브릿지 미지원' };
        }
        const reqId = nextUid('verify');
        const accountKey = acc.accountId || getAccountStableKey(acc);
        return new Promise(resolve => {
            const timeout = setTimeout(() => {
                if (_pendingVerifyRequests[reqId]) {
                    delete _pendingVerifyRequests[reqId];
                    resolve({ status: 'UNVERIFIED', confirmedOnServer: false, matchedSummary: '', message: '실조회 시간 초과' });
                }
            }, 6000);
            _pendingVerifyRequests[reqId] = (result) => {
                clearTimeout(timeout);
                resolve(result || { status: 'UNVERIFIED', confirmedOnServer: false });
            };
            window.AndroidBridge.verifyBookingOnServerNative(reqId, accountKey, dateStr || '', court || '2코트', time1 || '', time2 || '');
        });
    }

    async function fetchDateSlotAvailabilityAsync(dateStr, accountId = '') {
        if (!(window.AndroidBridge && window.AndroidBridge.fetchDateSlotAvailabilityNative) || !dateStr) {
            return { success: false, dateStatus: 'UNSUPPORTED', courts: {}, message: '네이티브 브릿지 필요' };
        }
        const reqId = nextUid('avail');
        const resolvedAccId = accountId || (typeof _pendingTaskModalVaultId !== 'undefined' ? _pendingTaskModalVaultId : '') || '';
        return new Promise(resolve => {
            const timeout = setTimeout(() => {
                if (_pendingAvailRequests[reqId]) {
                    delete _pendingAvailRequests[reqId];
                    resolve({ success: false, dateStatus: 'TIMEOUT', courts: {}, message: '잔여 슬롯 조회 시간 초과' });
                }
            }, 6000);
            _pendingAvailRequests[reqId] = (result) => {
                clearTimeout(timeout);
                resolve(result || { success: false, dateStatus: 'ERROR', courts: {} });
            };
            window.AndroidBridge.fetchDateSlotAvailabilityNative(reqId, resolvedAccId || '', dateStr);
        });
    }

    function buildFrontendFallbackCandidates(reqCourt, reqT1, reqT2, availability, fallbackPolicy, triedKeys = new Set(), customFallbacks = []) {
        const hasAvailOpen = !!(availability && availability.success && availability.dateStatus === 'OPEN' && availability.courts);
        const courtsMap = (availability && availability.courts) ? availability.courts : {};
        const order = [reqCourt, ...['2코트', '1코트', '3코트', '4코트'].filter(c => c !== reqCourt)];
        const t1 = (reqT1 || '').trim();
        const hasT2 = !!(reqT2 && reqT2.trim() && reqT2 !== '선택안함');
        const t2 = hasT2 ? reqT2.trim() : '선택안함';
        const cands = [];
        const seen = new Set();
        const push = (court, time1, time2, reason) => {
            const k = `${court}|${time1}|${time2}`;
            if (!triedKeys.has(k) && !seen.has(k)) {
                seen.add(k);
                cands.push({ court, time1, time2, reason });
            }
        };

        // 0. Task-specific ordered custom fallbacks (2nd~4th choices) always take priority
        if (Array.isArray(customFallbacks) && customFallbacks.length > 0) {
            customFallbacks.slice(0, 3).forEach((fb, idx) => {
                if (!fb || !fb.court || !fb.time1) return;
                const fc = String(fb.court).trim();
                const ft1 = String(fb.time1).trim();
                const ft2 = (fb.time2 && String(fb.time2).trim() !== '선택안함') ? String(fb.time2).trim() : '선택안함';
                if (fc === '4코트' && (ft1 === '07 ~ 08' || ft1 === '08 ~ 09' || ft2 === '07 ~ 08' || ft2 === '08 ~ 09')) return;
                if (hasAvailOpen && Array.isArray(courtsMap[fc])) {
                    const open = courtsMap[fc];
                    if (!open.includes(ft1)) return;
                    if (ft2 !== '선택안함' && !open.includes(ft2)) return;
                }
                push(fc, ft1, ft2, `지정 ${idx + 2}순위(${fc} ${ft1}${ft2 !== '선택안함' ? ',' + ft2 : ''})`);
            });
        }
        if (!fallbackPolicy || fallbackPolicy === 'NONE') return cands;

        // 1. Same time(s) on other available courts
        for (const c of order) {
            if (c === reqCourt) continue;
            const open = courtsMap[c];
            if (!Array.isArray(open)) continue;
            if (hasT2) {
                if (open.includes(t1) && open.includes(t2)) push(c, t1, t2, `동일시간 타코트 대체(${reqCourt}->${c})`);
            } else if (open.includes(t1)) {
                push(c, t1, '선택안함', `동일시간 타코트 대체(${reqCourt}->${c})`);
            }
        }
        // 2. Partial 1-hour rescue
        if (hasT2) {
            for (const c of order) {
                const open = courtsMap[c];
                if (!Array.isArray(open)) continue;
                const tag = c === reqCourt ? `1타임 부분구제(${c})` : `타코트 1타임 구제(${c})`;
                if (open.includes(t1)) push(c, t1, '선택안함', `${tag} ${t1}`);
                if (open.includes(t2)) push(c, t2, '선택안함', `${tag} ${t2}`);
            }
        }
        // 3. Adjacent time slots
        if (fallbackPolicy === 'NEAR_TIME_ANY_COURT') {
            const baseIdx = ALL_TIME_SLOTS.indexOf(t1);
            const targetIdx = baseIdx >= 0 ? baseIdx : 0;
            const idxs = ALL_TIME_SLOTS.map((_, i) => i).sort((a, b) => Math.abs(a - targetIdx) - Math.abs(b - targetIdx));
            for (const idx of idxs) {
                const sA = ALL_TIME_SLOTS[idx];
                const sB = ALL_TIME_SLOTS[idx + 1];
                for (const c of order) {
                    const open = courtsMap[c];
                    if (!Array.isArray(open)) continue;
                    if (hasT2 && sB && open.includes(sA) && open.includes(sB)) push(c, sA, sB, `인접시간 대체(${c} ${sA},${sB})`);
                    if (open.includes(sA)) push(c, sA, '선택안함', `인접시간 1타임 대체(${c} ${sA})`);
                }
            }
        }
        return cands;
    }

    async function checkModalDateAvailability() {
        const dateVal = document.getElementById('m_date')?.value;
        const box = document.getElementById('m_live_availability_box') || document.getElementById('m_avail_preview');
        if (!dateVal || !box) return;
        box.style.display = 'block';
        box.textContent = '실시간 서버 잔여 코트/시간 조회 중...';
        const avail = await fetchDateSlotAvailabilityAsync(dateVal);
        if (!avail.success) {
            box.textContent = `조회 불가: ${avail.message || '서버 응답 오류'}`;
            return;
        }
        if (avail.dateStatus !== 'OPEN') {
            box.innerHTML = `<strong>${escapeHtml(avail.message || avail.dateStatus)}</strong>`;
            return;
        }
        const rows = ['1코트', '2코트', '3코트', '4코트'].map(c => {
            const list = (avail.courts && avail.courts[c]) || [];
            const txt = list.length ? list.join(', ') : '마감';
            return `<div><strong>${escapeHtml(c)}:</strong> ${escapeHtml(txt)}</div>`;
        }).join('');
        box.innerHTML = `<div style="font-weight:700;margin-bottom:4px;">${escapeHtml(avail.message || '실시간 오픈 상태')}</div>${rows}`;
    }

    function formatYmdForServer(rawDate) {
        const dt = parseLocalYmd(rawDate);
        const validDt = dt || new Date(rawDate);
        const y = isNaN(validDt.getTime()) ? '' : String(validDt.getFullYear());
        const m = isNaN(validDt.getTime()) ? '' : String(validDt.getMonth() + 1).padStart(2, '0');
        const d = isNaN(validDt.getTime()) ? '' : String(validDt.getDate()).padStart(2, '0');
        return (y && m && d) ? `${y}-${m}-${d}` : String(rawDate || '');
    }

    async function sendReservationRequest(acc, attempt, totalAttempts, overrideSlot = null) {
        const url = getReservationSaveUrl();
        const dateFormatted = formatYmdForServer(acc.date);
        const useCourt = (overrideSlot && overrideSlot.court) || acc.court || '2코트';
        const useTime1 = (overrideSlot && overrideSlot.time1) || acc.time1 || '';
        const useTime2 = (overrideSlot && overrideSlot.time2) || acc.time2 || '';

        const now = new Date();
        acc.lastRun = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${now.toTimeString().split(' ')[0]}`;
        autoSave();

        if (window.AndroidBridge && window.AndroidBridge.sendReservationNative) {
            const reqId = nextUid('send');
            const accountKey = acc.accountId || getAccountStableKey(acc);
            return new Promise(resolve => {
                const timeout = setTimeout(() => {
                    if (_pendingSendRequests[reqId]) {
                        delete _pendingSendRequests[reqId];
                        resolve({ isSuccess: false, statusCode: -1, message: '응답 시간 초과 (12s)', latencyMs: 12000, isAmbiguousOutcome: true });
                    }
                }, 12000);
                _pendingSendRequests[reqId] = (result) => {
                    clearTimeout(timeout);
                    resolve(result);
                };
                window.AndroidBridge.sendReservationNative(
                    reqId,
                    accountKey,
                    url,
                    useCourt,
                    acc.name || acc.userId || useCourt,
                    dateFormatted,
                    useTime1,
                    useTime2,
                    attempt,
                    totalAttempts
                );
            });
        }
        appendLog(`[PREVIEW] (${attempt}/${totalAttempts}) ${acc.name} — 웹 미리보기 환경`, 'system');
        return { isSuccess: false, statusCode: -1, message: '웹 미리보기 (실제 전송 안 함)', latencyMs: 0 };
    }

    /* === Execution Routines with Wave & Start/End Notification === */
    async function handleRunExecution(btn, selOnly) {
        triggerWaveAnimation(btn);
        if (window.isExecutionBusy?.()) {
            showToast('실행 중', 'hourglass_top', '현재 예약 대기 또는 전송이 진행 중입니다.', 'warn');
            return;
        }
        if (window.ndPolicy?.() === 'block' && window.eoPreflight && window.eoPreflight(selOnly ? 'sel' : 'all').bad > 0) {
            showToast('사전 점검 차단', 'error', '문제 작업이 있어 실행을 차단했습니다.', 'error');
            window.openRunCenter?.('issues');
            return;
        }
        const targets = getSelectedTaskTargets(selOnly);
        if (!targets.length) {
            window.openDetailNotice?.('실행 대상 없음', selOnly ? '먼저 실행할 작업을 선택하세요.' : '등록된 예약 작업이 없습니다.');
            return;
        }
        const ok = await showConfirmModal(
            selOnly ? '선택 작업 즉시 실행' : '전체 작업 즉시 실행',
            `대상 ${targets.length}건 · 스웜 ×${agentSwarmConfig.agentCount} · 최대 ${retryCount}회\n지금 실서버로 예약 요청을 전송할까요?`,
            '즉시 전송', false, 'send'
        );
        if (!ok) return;
        runExecution(selOnly, { modeLabel: selOnly ? '선택 즉시 실행' : '전체 즉시 실행' });
    }

    function handleRunFolderExecution(btn, folderName) {
        triggerWaveAnimation(btn);
        if (window.isExecutionBusy?.()) {
            showToast('실행 중', 'hourglass_top', '현재 예약 대기 또는 전송이 진행 중입니다.', 'warn');
            return;
        }
        runFolderExecution(folderName);
    }

    function getSelectedTaskTargets(selOnly) {
        if (!selOnly) return accountsData;
        const allCbs = Array.from(document.querySelectorAll('.task-cb'));
        if (allCbs.length > 0) {
            const idxs = allCbs.filter(c => c.checked).map(c => parseInt(c.dataset.index, 10));
            return accountsData.filter((_, i) => idxs.includes(i));
        }
        return accountsData.filter(t => t.enabled !== false);
    }

    async function runExecution(selOnly, opts = {}) {
        if (window.isExecutionBusy?.() && !opts.allowDuringWaitFire) {
            showToast('실행 중', 'hourglass_top', '이미 예약 배치 실행이 진행 중입니다.', 'warn');
            return;
        }
        const targets = getSelectedTaskTargets(selOnly);
        if (selOnly && !targets.length) { showToast('선택된 항목이 없습니다.', 'error'); return; }
        if (!targets.length) { showToast('실행할 작업이 없습니다.', 'error'); return; }
        await executeBatch(targets, opts);
    }

    async function runFolderExecution(folderName) {
        if (window.isExecutionBusy?.()) {
            showToast('실행 중', 'hourglass_top', '이미 예약 배치 실행이 진행 중입니다.', 'warn');
            return;
        }
        const cbs = Array.from(document.querySelectorAll('.task-cb'))
            .filter(cb => cb.dataset.folder === folderName && cb.checked);
        let idxs = cbs.map(cb => parseInt(cb.dataset.index));
        let targets = accountsData.filter((_, i) => idxs.includes(i));
        
        if (!targets.length) {
            targets = accountsData.filter(a => (a.folder || '기본 그룹') === folderName);
        }
        
        if (!targets.length) { 
            showToast(`'${folderName}' 폴더에 작업이 없습니다.`, 'warning'); 
            return; 
        }
        await executeBatch(targets);
    }

    function findCanonicalTaskEntry(taskRef) {
        if (!taskRef) return null;
        const byRef = accountsData.find(t => t === taskRef);
        if (byRef) return byRef;
        if (taskRef.id) {
            const byId = accountsData.find(t => t && t.id === taskRef.id);
            if (byId) return byId;
            return null;
        }
        return accountsData.find(t =>
            t && taskRef.accountId && t.accountId === taskRef.accountId && taskRef.date && t.date === taskRef.date
        ) || null;
    }

    function applyStateToTaskAndCanonical(taskRef, nextState, meta = {}) {
        transitionTaskExecState(taskRef, nextState, meta);
        const canon = findCanonicalTaskEntry(taskRef);
        if (canon && canon !== taskRef) {
            transitionTaskExecState(canon, nextState, meta);
        }
        return canon;
    }

    function getAccountReservationFetchedAt(acc) {
        if (!acc || typeof acc !== 'object') return 0;
        const k = getAccountStableKey(acc);
        const uidKey = acc.userId ? 'uid_' + String(acc.userId).trim().toLowerCase() : '';
        return Number(
            (k && _resvFetchedAtStore[k]) ||
            (acc.id && _resvFetchedAtStore[acc.id]) ||
            (uidKey && _resvFetchedAtStore[uidKey]) ||
            0
        ) || 0;
    }
    window.getAccountReservationFetchedAt = getAccountReservationFetchedAt;

    async function recoverTaskViaServerVerify(idxOrId) {
        const idx = typeof idxOrId === 'number'
            ? idxOrId
            : accountsData.findIndex(t => t && (t.id === idxOrId || t.accountId === idxOrId));
        const task = accountsData[idx];
        if (!task) return null;
        const curMeta = getTaskExecStateMeta(task.execState || 'REGISTERED');
        if (!curMeta.canVerifyRecover) {
            showToast('확인 불필요', 'info', `'${curMeta.label}' 상태 작업은 복구 대상이 아닙니다.`, 'info');
            return null;
        }
        if (window._isExecutingBatch || window.isExecutionBusy?.()) {
            showToast('실행 중', 'hourglass_top', '다른 실행이 끝난 뒤 실서버 확인을 진행해 주세요.', 'warn');
            return null;
        }
        if (!(window.AndroidBridge && window.AndroidBridge.verifyBookingOnServerNative)) {
            showToast('네이티브 필요', 'info', '실서버 내역 조회는 Android 앱 환경에서 지원됩니다.', 'warn');
            return null;
        }
        transitionTaskExecState(task, 'VERIFYING_RESULT', { reason: '실서버(/m/sub01_07_02.html) 예약 여부 대조 중' });
        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);

        const ymd = formatYmdForServer(task.date);
        const vr = await verifyBookingOnServerAsync(task, ymd, task.court, task.time1, task.time2);
        let outcome = 'UNVERIFIED';
        if (vr && vr.confirmedOnServer) {
            outcome = 'SUCCEEDED';
            transitionTaskExecState(task, 'SUCCEEDED', {
                reason: '',
                serverVerified: 'RECOVERED'
            });
            task.lastRun = formatKstTimestamp(Date.now());
            appendLog(`[RECOVERY] '${task.name}': 실서버 예약 확인 완료 (${vr.matchedSummary || ymd}) → 예약 성공 확정`, 'success');
            showToast('예약 확정 복구 완료', 'verified', vr.matchedSummary || '실서버에 예약이 등록되어 있습니다.', 'success');
        } else if (vr && vr.status === 'UNCONFIRMED') {
            outcome = 'FAILED';
            transitionTaskExecState(task, 'FAILED', {
                reason: `실서버 미등재 확인 (${vr.message || '재시도 가능'})`,
                serverVerified: 'UNCONFIRMED'
            });
            appendLog(`[RECOVERY] '${task.name}': 실서버 목록 미등재 확인 → 안전하게 재실행 가능`, 'system');
            showToast('실서버 미등재 확인', 'info', '예약 내역이 없어 재시도할 수 있습니다.', 'info');
        } else {
            transitionTaskExecState(task, 'UNVERIFIED', {
                reason: `서버 확인 실패 (${vr?.message || '세션/네트워크 오류'})`,
                serverVerified: 'UNVERIFIED'
            });
            appendLog(`[RECOVERY] '${task.name}': 실서버 확인 실패 (${vr?.message || '통신 오류'}) — 결과 확인 불가 유지`, 'error');
            showToast('서버 확인 실패', 'wifi_off', vr?.message || '네트워크 또는 세션 상태를 확인하세요.', 'warn');
        }
        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);
        window.renderDashboard?.();
        window.refreshHub?.();
        window.syncFolioConsole?.();
        return { outcome, verify: vr, task };
    }
    window.recoverTaskViaServerVerify = recoverTaskViaServerVerify;

    async function executeBatch(targets, opts = {}) {
        if (window._isExecutingBatch) {
            showToast('실행 중', 'hourglass_top', '현재 예약 배치가 이미 실행 중입니다.', 'warn');
            return;
        }
        window._isExecutingBatch = true;
        window._stopJsBatchRequested = false;
        const se = document.getElementById('sched-status');
        se.textContent = '전송 중…'; se.style.color = 'var(--md-primary)';
        const execRunId = nextUid('exec');
        let journalWritten = false;
        try {
        // Skip blocking GET detection at scheduled open time or when recently verified (<10m)
        if (!opts.skipAutoDetect && serverConfig.autoDetect && !isServerEndpointFresh()) {
            try {
                await runServerAutoDetection(false);
            } catch (e) {}
        }

        // Normalize stable accountId against registeredAccounts so CredentialVault lookup succeeds cleanly without cross-account collisions
        targets.forEach(t => {
            const tAccId = String(t.accountId || '').trim();
            const tUid = String(t.userId || '').trim().toLowerCase();
            const tClean = !isGenericPlaceholderName(t.name) ? cleanAccountName(t.name) : '';
            let matched = tAccId ? registeredAccounts.find(r => r && r.id === tAccId) : null;
            if (!matched && tUid) {
                matched = registeredAccounts.find(r =>
                    r && r.userId && r.userId.trim().toLowerCase() === tUid && (!tAccId || !r.id || r.id === tAccId)
                );
            }
            if (!matched && tClean && !tAccId && !tUid) {
                const nameMatches = registeredAccounts.filter(r =>
                    r && r.name && !isGenericPlaceholderName(r.name) && cleanAccountName(r.name) === tClean
                );
                if (nameMatches.length === 1) matched = nameMatches[0];
            }
            if (matched) {
                if (matched.id) t.accountId = matched.id;
                if (!t.userId && matched.userId) t.userId = matched.userId;
            }
        });

        startNewManualLogSession(`예약 발송 (${targets.length}개 작업 · 에이전트 ${agentSwarmConfig.agentCount}기)`);
        const rcRunObj = window.rcStartRun ? window.rcStartRun(targets, opts.modeLabel || '병렬 실행', false) : null;
        const isAborted = () => !!(rcRunObj?.stopRequested || window._stopJsBatchRequested);

        // Pre-execution domain rule, Keystore health, state-machine, and intra-batch duplicate re-validation
        const seenBatchAccountDates = new Set();
        const precheckedEntries = targets.map((t, idx) => {
            const curState = normalizeTaskExecState(t.execState || 'REGISTERED');
            if (curState === 'UNVERIFIED' || curState === 'RECOVERY_NEEDED') {
                return {
                    idx,
                    task: t,
                    allowed: false,
                    blockState: curState,
                    reason: curState === 'UNVERIFIED' ? '실서버 예약 확인 전 자동 재전송 차단' : '중단 복구 확인 전 자동 재전송 차단'
                };
            }
            applyStateToTaskAndCanonical(t, 'PREPARING', { runId: execRunId, forceSystemMigration: curState === 'FAILED' || curState === 'CANCELLED' || curState === 'BLOCKED' || curState === 'REGISTERED' || curState === 'QUEUED' });
            const vr = validateTaskForExecution(t, seenBatchAccountDates, Date.now());
            if (!vr.ok) {
                const bState = vr.state || 'BLOCKED';
                applyStateToTaskAndCanonical(t, bState, { reason: vr.reason, runId: execRunId });
                return { idx, task: t, allowed: false, blockState: bState, reason: vr.reason };
            }
            if (vr.normalized) {
                t.court = vr.normalized.court;
                t.date = vr.normalized.date;
                t.time1 = vr.normalized.time1;
                t.time2 = vr.normalized.time2;
                const canon = findCanonicalTaskEntry(t);
                if (canon && canon !== t) {
                    canon.court = t.court;
                    canon.date = t.date;
                    canon.time1 = t.time1;
                    canon.time2 = t.time2;
                }
            }
            applyStateToTaskAndCanonical(t, 'VALIDATING', { runId: execRunId });
            return { idx, task: t, allowed: true };
        });

        const blockedEntries = precheckedEntries.filter(e => !e.allowed);
        const allowedEntries = precheckedEntries.filter(e => e.allowed);
        blockedEntries.forEach(b => {
            appendLog(`[GUARD] '${b.task.name || '작업'}' 실행 차단 (${b.reason})`, 'error');
            if (rcRunObj) {
                window.rcUpdateRunItem?.(rcRunObj, b.idx, {
                    status: 'failed',
                    phase: 'failed',
                    reason: b.reason,
                    eventText: `사전 검증 차단: ${b.reason}`
                });
            }
        });

        if (allowedEntries.length === 0) {
            const blockedItems = blockedEntries.map(b => ({
                id: b.task.id || '',
                accountId: b.task.accountId || '',
                name: b.task.name || '작업',
                userId: b.task.userId || '',
                court: b.task.court || '',
                date: b.task.date || '',
                time1: b.task.time1 || '',
                time2: b.task.time2 || '선택안함',
                status: b.blockState || 'BLOCKED',
                serverVerified: b.blockState || 'BLOCKED',
                executionState: b.blockState || 'BLOCKED',
                responseMsg: b.reason
            }));
            lastExecutionReportData = {
                executedAt: new Date().toISOString(),
                formattedTime: formatKstTimestamp(Date.now()),
                totalTargets: targets.length,
                successCount: 0,
                failCount: targets.length,
                confirmedCount: 0,
                recoveredCount: 0,
                unconfirmedCount: 0,
                cancelled: false,
                type: 'precheck_blocked',
                items: blockedItems
            };
            safeSetStorageJson('aurora_last_report_data', lastExecutionReportData);
            autoSave();
            se.textContent = '실행 차단';
            se.style.color = 'var(--contrast-danger)';
            showToast('실행 차단됨', 'block', blockedEntries[0]?.reason || '실행 규칙 검증을 통과한 작업이 없습니다.', 'error');
            if (rcRunObj) window.rcFinishRun?.(rcRunObj);
            renderCards();
            window.renderWorkBoard?.(true);
            return;
        }

        showToast(`예약 시작`, 'rocket_launch', `${allowedEntries.length}개 작업 · 에이전트 ${agentSwarmConfig.agentCount}기 (${retryCount}회)`, 'default');
        appendLog(`[총 ${allowedEntries.length}개 작업] 에이전트 ${agentSwarmConfig.agentCount}기 (시차 ${agentSwarmConfig.staggerMs}ms · 정찰 ${agentSwarmConfig.enableScout ? 'ON' : 'OFF'}) × ${retryCount}회 병렬 실행 시작`, 'system');

        allowedEntries.forEach(e => applyStateToTaskAndCanonical(e.task, 'RUNNING', { runId: execRunId }));
        writeActiveExecJournal(execRunId, allowedEntries.map(e => e.task));
        journalWritten = true;
        autoSave();

        const dispatchTargets = allowedEntries.map(e => e.task);

        if (!opts.forceJsLoop &&
            window.AndroidBridge &&
            window.AndroidBridge.runMultiAgentBatchNative &&
            (agentSwarmConfig.agentCount > 1 || agentSwarmConfig.enableScout)
        ) {
            let report = null;
            try {
                report = await executeBatchViaMultiAgentNative(dispatchTargets, retryCount);
            } catch (_) {
                report = null;
            }
            if (report && report.busyConflict) {
                allowedEntries.forEach(e => applyStateToTaskAndCanonical(e.task, 'CANCELLED', { reason: report.error || '실행 잠금 충돌' }));
                autoSave();
                se.textContent = '실행 경합 방지';
                se.style.color = 'var(--md-on-surface-variant)';
                showToast('실행 차단', 'hourglass_top', report.error || '다른 예약 실행이 진행 중입니다.', 'warn');
                appendLog(`[LOCK] ${report.error || '진행 중인 실행과 충돌하여 배치를 중단했습니다.'}`, 'system');
                if (rcRunObj) {
                    rcRunObj.stopRequested = true;
                    rcRunObj.items.forEach((_, idx) => {
                        window.rcUpdateRunItem?.(rcRunObj, idx, {
                            status: 'canceled',
                            phase: 'stopped',
                            reason: report.error || '실행 잠금 충돌',
                            eventText: '실행 경합으로 생략'
                        });
                    });
                    window.rcFinishRun?.(rcRunObj);
                }
                return;
            }
            if (report && Array.isArray(report.items)) {
                const blockedItemsByOrigIdx = new Map(blockedEntries.map(b => [b.idx, {
                    id: b.task.id || '',
                    accountId: b.task.accountId || '',
                    name: b.task.name || '작업',
                    userId: b.task.userId || '',
                    court: b.task.court || '',
                    date: b.task.date || '',
                    time1: b.task.time1 || '',
                    time2: b.task.time2 || '선택안함',
                    status: b.blockState || 'BLOCKED',
                    serverVerified: b.blockState || 'BLOCKED',
                    executionState: b.blockState || 'BLOCKED',
                    responseMsg: b.reason
                }]));
                const dispatchedItemsByOrigIdx = new Map();
                allowedEntries.forEach((e, di) => {
                    if (report.items[di]) dispatchedItemsByOrigIdx.set(e.idx, report.items[di]);
                });
                const mergedItems = targets.map((t, idx) =>
                    blockedItemsByOrigIdx.get(idx) || dispatchedItemsByOrigIdx.get(idx) || {
                        id: t.id || '',
                        accountId: t.accountId || '',
                        name: t.name || '작업',
                        status: 'FAILED',
                        serverVerified: 'FAILED',
                        executionState: 'FAILED',
                        responseMsg: '실행 결과 없음'
                    }
                );
                const mergedReport = {
                    ...report,
                    totalTargets: targets.length,
                    failCount: (Number(report.failCount) || 0) + blockedEntries.length,
                    items: mergedItems
                };
                lastExecutionReportData = mergedReport;
                localStorage.setItem('aurora_last_report_data', JSON.stringify(mergedReport));
                if (window.AndroidBridge.clearLastExecutionResultNative) {
                    window.AndroidBridge.clearLastExecutionResultNative();
                }

                const succCnt = Number(mergedReport.successCount) || 0;
                const failCnt = Number(mergedReport.failCount) || 0;
                const confCnt = (Number(mergedReport.confirmedCount) || 0) + (Number(mergedReport.recoveredCount) || 0);
                const unconfCnt = Number(mergedReport.unconfirmedCount) || 0;
                const verNote = confCnt > 0 ? ` (실서버 확정 ${confCnt}건)` : (unconfCnt > 0 ? ` (미등재 ${unconfCnt}건)` : '');

                mergedReport.items.forEach((it, idx) => {
                    const targetTask = targets[idx];
                    const itemState = resolveReportItemExecState(it, !!mergedReport.cancelled);
                    it.executionState = itemState;
                    if (targetTask) {
                        if (it.lastRun) targetTask.lastRun = it.lastRun;
                        applyStateToTaskAndCanonical(targetTask, itemState, {
                            reason: itemState === 'SUCCEEDED' ? '' : (it.responseMsg || it.status),
                            serverVerified: it.serverVerified || '',
                            runId: execRunId
                        });
                    }
                    const winNote = it.winningAgent ? ` [${it.winningAgent}]` : '';
                    appendLog(` · ${it.name || it.userId || '계정'} (${it.court} ${it.time1})${winNote} → ${it.responseMsg}`, itemState === 'SUCCEEDED' ? 'success' : 'error');
                });
                appendLog(mergedReport.cancelled ? `■ 멀티 에이전트 배치 중지 — 성공 ${succCnt}건 · 미완료 ${failCnt}건` : `✓ 멀티 에이전트 배치 종료 — 성공 ${succCnt}건${verNote} / 실패 ${failCnt}건`, succCnt > 0 ? 'success' : 'error');

                if (mergedReport.cancelled && succCnt === 0) {
                    se.textContent = '실행 중지';
                    se.style.color = 'var(--md-on-surface-variant)';
                } else if (failCnt === 0 && succCnt > 0) {
                    se.textContent = confCnt > 0 ? `확정 (${confCnt}/${targets.length})` : '전송 완료';
                    se.style.color = 'var(--contrast-success)';
                } else if (succCnt > 0) {
                    se.textContent = `부분 성공 (${succCnt}/${targets.length})`;
                    se.style.color = 'var(--md-on-surface)';
                } else {
                    se.textContent = `실패 (0/${targets.length})`;
                    se.style.color = 'var(--contrast-danger)';
                }
                showToast(
                    mergedReport.cancelled ? '실행 중지됨' : (succCnt > 0 ? '멀티 에이전트 완료' : '예약 실패'),
                    mergedReport.cancelled ? 'stop' : (succCnt > 0 ? 'hub' : 'error'),
                    `성공 ${succCnt}건${verNote} · ${mergedReport.cancelled ? '중지/미완료' : '실패'} ${failCnt}건`,
                    mergedReport.cancelled ? 'warn' : (succCnt > 0 ? (failCnt === 0 ? 'success' : 'warn') : 'error')
                );
                sendSystemNotification(
                    mergedReport.cancelled ? 'TECO 예약 실행 중지' : (succCnt > 0 ? 'TECO 멀티 에이전트 예약 완료' : 'TECO 예약 실패 알림'),
                    `총 ${targets.length}건 중 성공 ${succCnt}건${verNote}, 실패 ${failCnt}건.`
                );
                if (rcRunObj) {
                    rcRunObj.stopRequested = !!mergedReport.cancelled;
                    rcRunObj.items.forEach((it, idx) => {
                        const ri = mergedReport.items[idx];
                        if (ri) {
                            const stCode = resolveReportItemExecState(ri, !!mergedReport.cancelled);
                            const done = stCode === 'SUCCEEDED';
                            const canceled = !done && stCode === 'CANCELLED';
                            window.rcUpdateRunItem?.(rcRunObj, idx, {
                                status: done ? 'done' : (canceled ? 'canceled' : 'failed'),
                                phase: done ? 'complete' : (canceled ? 'stopped' : 'failed'),
                                execState: stCode,
                                court: ri.court || it.court,
                                reason: done ? '' : (ri.responseMsg || (canceled ? '실행 중지됨' : '실패')),
                                attempt: ri.attemptsUsed || 1,
                                totalAttempts: ri.attemptsUsed || 1,
                                eventText: ri.responseMsg
                            });
                        }
                    });
                    window.rcFinishRun?.(rcRunObj);
                } else {
                    window.rcRecordCompletedReport?.(mergedReport, opts.modeLabel || '스웜 병렬 실행');
                }
                autoSave();
                syncPostExecutionAccountStates(mergedReport.items);
                renderCards();
                window.renderWorkBoard?.(true);
                window.syncFolioConsole?.();
                bumpUiStateVersion();
                return;
            }
        }

        const blockedEntryResultByIdx = new Map(blockedEntries.map(b => [b.idx, {
            idx: b.idx,
            task: b.task,
            customFallbacks: Array.isArray(b.task.fallbacks) ? b.task.fallbacks : [],
            requestedCourt: b.task.court || '2코트',
            requestedTime1: b.task.time1 || '',
            requestedTime2: b.task.time2 || '선택안함',
            activeCourt: b.task.court || '2코트',
            activeTime1: b.task.time1 || '',
            activeTime2: b.task.time2 || '선택안함',
            fallbackPolicy: b.task.fallbackPolicy || 'SAME_TIME_OTHER_COURT',
            fallbackUsed: false,
            fallbackNote: '',
            triedSlots: new Set(),
            attemptsUsed: 0,
            status: b.blockState || 'BLOCKED',
            serverVerified: b.blockState || 'BLOCKED',
            executionState: b.blockState || 'BLOCKED',
            ambiguousPreVerified: '',
            uncertainHalted: false,
            matchedBooking: '',
            permanentStop: true,
            responseCode: -1,
            latencyMs: 0,
            lastRes: null,
            responseMsg: b.reason
        }]));

        const targetResults = allowedEntries.map(({ idx, task: t }) => ({
            idx,
            task: t,
            customFallbacks: Array.isArray(t.fallbacks) ? t.fallbacks : [],
            requestedCourt: t.court || '2코트',
            requestedTime1: t.time1 || '',
            requestedTime2: t.time2 || '선택안함',
            activeCourt: t.court || '2코트',
            activeTime1: t.time1 || '',
            activeTime2: t.time2 || '선택안함',
            fallbackPolicy: t.fallbackPolicy || 'SAME_TIME_OTHER_COURT',
            fallbackUsed: false,
            fallbackNote: '',
            triedSlots: new Set(),
            attemptsUsed: 0,
            status: 'FAILED',
            serverVerified: 'FAILED',
            executionState: 'FAILED',
            ambiguousPreVerified: '',
            uncertainHalted: false,
            matchedBooking: '',
            permanentStop: false,
            responseCode: -1,
            latencyMs: 0,
            lastRes: null,
            responseMsg: '대기 중'
        }));

        async function resolveAmbiguousJsEntry(entry, attemptNum, isFallbackSend = false, fallbackNoteText = '') {
            if (window.AndroidBridge && window.AndroidBridge.verifyBookingOnServerNative) {
                const ymd = formatYmdForServer(entry.task.date);
                if (rcRunObj) window.rcUpdateRunItem?.(rcRunObj, entry.idx, { phase: 'commit', eventText: '응답 유실/오류 — 실서버 확인 중' });
                const vr = await verifyBookingOnServerAsync(
                    entry.task, ymd, entry.activeCourt, entry.activeTime1, entry.activeTime2
                );
                if (vr && vr.confirmedOnServer) {
                    entry.status = 'COMPLETED';
                    entry.serverVerified = 'RECOVERED';
                    entry.ambiguousPreVerified = 'RECOVERED';
                    entry.matchedBooking = vr.matchedSummary || '';
                    if (isFallbackSend) {
                        entry.fallbackUsed = true;
                        entry.fallbackNote = fallbackNoteText;
                    }
                    entry.responseMsg = `✓ 응답 유실 후 실조회 확정 (${entry.matchedBooking || '확인됨'})`;
                    return 'CONFIRMED';
                }
                if (vr && vr.status === 'UNCONFIRMED') {
                    entry.ambiguousPreVerified = 'UNCONFIRMED';
                    entry.responseMsg = `${entry.lastRes?.message || '오류'} · 실서버 미등록 확인(재시도 가능)`;
                    return 'UNCONFIRMED';
                }
                entry.permanentStop = true;
                entry.uncertainHalted = true;
                entry.serverVerified = 'UNVERIFIED';
                entry.ambiguousPreVerified = 'UNVERIFIED';
                entry.responseMsg = `응답 유실 후 서버 확인 불가 (${vr?.message || '세션/통신 오류'}) — 중복 방지를 위해 재시도 중단`;
                appendLog(`[GUARD] ${entry.task.name}: ${entry.responseMsg}`, 'error');
                return 'UNVERIFIED';
            }
            entry.permanentStop = true;
            entry.uncertainHalted = true;
            entry.serverVerified = 'UNVERIFIED';
            entry.ambiguousPreVerified = 'UNVERIFIED';
            entry.responseMsg = '응답 시간 초과/서버 오류 — 실서버 확인 불가로 중복 방지 중단';
            appendLog(`[GUARD] ${entry.task.name}: ${entry.responseMsg}`, 'error');
            return 'UNVERIFIED';
        }

        let redetectedOn404 = false;
        for (let a = 1; a <= retryCount; a++) {
            if (isAborted()) break;
            const pending = targetResults.filter(entry => entry.status !== 'COMPLETED' && !entry.permanentStop);
            if (!pending.length) break;

            let saw404 = false;
            const roundAvailCache = {};

            await Promise.all(pending.map(async entry => {
                if (isAborted()) return;
                entry.triedSlots.add(`${entry.activeCourt}|${entry.activeTime1}|${entry.activeTime2}`);
                entry.ambiguousPreVerified = '';
                entry.attemptsUsed += 1;
                const res = await sendReservationRequest(entry.task, a, retryCount, {
                    court: entry.activeCourt,
                    time1: entry.activeTime1,
                    time2: entry.activeTime2
                });
                entry.lastRes = res;
                entry.responseCode = (res && Number(res.statusCode)) || -1;
                entry.latencyMs = (res && Number(res.latencyMs)) || 0;

                if (res && res.isSuccess) {
                    entry.status = 'COMPLETED';
                    entry.serverVerified = 'POST_ONLY';
                    entry.responseMsg = res.message || `전송 응답 (${res.statusCode || 200})`;
                    return;
                }

                entry.status = 'FAILED';
                entry.responseMsg = (res && res.message) ? res.message : '요청 실패';
                if (res && Number(res.statusCode) === 404) saw404 = true;
                if (res && res.isPermanentReject) {
                    entry.permanentStop = true;
                    return;
                }
                if (res && (res.isAmbiguousOutcome || (entry.responseCode >= 500 && entry.responseCode <= 599))) {
                    await resolveAmbiguousJsEntry(entry, a, false, '');
                    return;
                }

                if (rcRunObj) window.rcUpdateRunItem?.(rcRunObj, entry.idx, { phase: a < retryCount ? 'retry' : 'attempt', attempt: entry.attemptsUsed, totalAttempts: retryCount, eventText: `${a}차: ${entry.responseMsg}` });

                // Live slot-check + custom/policy fallback on taken/closed slot
                if (res && res.isSlotUnavailable && (entry.customFallbacks.length > 0 || entry.fallbackPolicy !== 'NONE') && entry.task.date) {
                    let avail = null;
                    if (entry.fallbackPolicy !== 'NONE' || (window.AndroidBridge && window.AndroidBridge.fetchDateSlotAvailabilityNative)) {
                        const ymd = formatYmdForServer(entry.task.date);
                        const accKey = entry.task.accountId || getAccountStableKey(entry.task) || '';
                        if (!roundAvailCache[ymd]) {
                            roundAvailCache[ymd] = fetchDateSlotAvailabilityAsync(ymd, accKey);
                        }
                        avail = await roundAvailCache[ymd];
                    }
                    if ((avail && avail.success && avail.dateStatus === 'OPEN') || entry.customFallbacks.length > 0) {
                        const cands = buildFrontendFallbackCandidates(
                            entry.requestedCourt, entry.requestedTime1, entry.requestedTime2,
                            avail, entry.fallbackPolicy, entry.triedSlots, entry.customFallbacks
                        );
                        if (cands.length > 0) {
                            const next = cands[0];
                            entry.activeCourt = next.court;
                            entry.activeTime1 = next.time1;
                            entry.activeTime2 = next.time2;
                            entry.triedSlots.add(`${next.court}|${next.time1}|${next.time2}`);
                            entry.ambiguousPreVerified = '';
                            entry.attemptsUsed += 1;
                            appendLog(`[FALLBACK] ${entry.task.name}: ${next.reason}`, 'system');
                            const fbRes = await sendReservationRequest(entry.task, a, retryCount, next);
                            entry.lastRes = fbRes;
                            entry.responseCode = (fbRes && Number(fbRes.statusCode)) || -1;
                            entry.latencyMs = (fbRes && Number(fbRes.latencyMs)) || 0;
                            if (fbRes && fbRes.isSuccess) {
                                entry.status = 'COMPLETED';
                                entry.serverVerified = 'POST_ONLY';
                                entry.fallbackUsed = true;
                                entry.fallbackNote = next.reason;
                                entry.responseMsg = fbRes.message || `대체 확보 (${next.court})`;
                            } else {
                                entry.responseMsg = (fbRes && fbRes.message) ? fbRes.message : entry.responseMsg;
                                if (fbRes && fbRes.isPermanentReject) {
                                    entry.permanentStop = true;
                                } else if (fbRes && (fbRes.isAmbiguousOutcome || (entry.responseCode >= 500 && entry.responseCode <= 599))) {
                                    await resolveAmbiguousJsEntry(entry, a, true, next.reason);
                                } else if (fbRes && fbRes.isSlotUnavailable && cands.length > 1) {
                                    entry.activeCourt = cands[1].court;
                                    entry.activeTime1 = cands[1].time1;
                                    entry.activeTime2 = cands[1].time2;
                                }
                            }
                        }
                    }
                }
            }));

            if (isAborted()) break;
            if (saw404 && serverConfig.autoDetect && !redetectedOn404 && a < retryCount) {
                redetectedOn404 = true;
                try { await runServerAutoDetection(false); } catch (_) {}
            }

            const remaining = targetResults.filter(entry => entry.status !== 'COMPLETED' && !entry.permanentStop);
            if (!remaining.length || isAborted()) break;
            if (a < retryCount) {
                const fastBurst = remaining.some(e => e.lastRes && !e.lastRes.isAmbiguousOutcome && (e.lastRes.isEarlyWindow || e.lastRes.statusCode === -1));
                const waitMs = fastBurst ? 80 : 350;
                const deadline = Date.now() + waitMs;
                while (!isAborted() && Date.now() < deadline) {
                    await new Promise(r => setTimeout(r, Math.min(50, Math.max(10, deadline - Date.now()))));
                }
            }
        }

        const wasAborted = isAborted();
        if (wasAborted) {
            targetResults.forEach(entry => {
                if (entry.status !== 'COMPLETED') {
                    entry.status = 'CANCELLED';
                    if (entry.ambiguousPreVerified !== 'UNVERIFIED') {
                        entry.serverVerified = 'CANCELLED';
                        entry.responseMsg = '사용자가 실행을 중지했습니다';
                    }
                }
            });
            appendLog('[SYS] 사용자가 예약 실행을 중지했습니다.', 'system');
        }

        // Post-submission ground-truth verification against /m/sub01_07_02.html
        let confirmedCount = 0;
        let recoveredCount = targetResults.filter(e => e.ambiguousPreVerified === 'RECOVERED').length;
        let unconfirmedCount = 0;
        targetResults.forEach(entry => {
            if (entry.status === 'COMPLETED' && !entry.ambiguousPreVerified) {
                applyStateToTaskAndCanonical(entry.task, 'VERIFYING_RESULT', { runId: execRunId });
                if (rcRunObj) {
                    window.rcUpdateRunItem?.(rcRunObj, entry.idx, { phase: 'commit', eventText: '실서버 예약 확인 대조 중' });
                }
            }
        });
        if (window.AndroidBridge && window.AndroidBridge.verifyBookingOnServerNative) {
            const toVerify = targetResults.filter(e => {
                if (e.ambiguousPreVerified) return false;
                if (e.status === 'COMPLETED') return true;
                return !!(e.lastRes && (e.lastRes.isAmbiguousOutcome || e.lastRes.statusCode === -1 || e.lastRes.statusCode >= 500));
            });
            await Promise.all(toVerify.map(async entry => {
                const ymd = formatYmdForServer(entry.task.date);
                const vr = await verifyBookingOnServerAsync(
                    entry.task, ymd, entry.activeCourt, entry.activeTime1, entry.activeTime2
                );
                if (vr && vr.confirmedOnServer) {
                    entry.matchedBooking = vr.matchedSummary || '';
                    if (entry.status === 'COMPLETED') {
                        entry.serverVerified = 'CONFIRMED';
                        confirmedCount++;
                        entry.responseMsg = `✓ ${entry.responseMsg} · 실서버 확정`;
                    } else {
                        entry.status = 'COMPLETED';
                        entry.serverVerified = 'RECOVERED';
                        recoveredCount++;
                        entry.responseMsg = `✓ 실조회 확정 (${entry.matchedBooking || '확인됨'})`;
                    }
                } else if (vr && vr.status === 'UNCONFIRMED' && entry.status === 'COMPLETED') {
                    entry.status = 'FAILED';
                    entry.serverVerified = 'UNCONFIRMED';
                    unconfirmedCount++;
                    entry.responseMsg = `⚠ 200 응답이나 실서버 목록 미등재 (${vr.message || '미확인'})`;
                }
            }));
        }

        const combinedEntries = targets.map((_, idx) =>
            blockedEntryResultByIdx.get(idx) || targetResults.find(e => e.idx === idx)
        ).filter(Boolean);

        combinedEntries.forEach(entry => {
            const stCode = resolveReportItemExecState({
                status: entry.status,
                serverVerified: entry.serverVerified,
                executionState: entry.executionState && blockedEntryResultByIdx.has(entry.idx) ? entry.executionState : ''
            }, wasAborted);
            entry.executionState = stCode;
            if (!blockedEntryResultByIdx.has(entry.idx)) {
                applyStateToTaskAndCanonical(entry.task, stCode, {
                    reason: stCode === 'SUCCEEDED' ? '' : entry.responseMsg,
                    serverVerified: entry.serverVerified,
                    runId: execRunId
                });
            }
        });

        const kstNowStr = formatKstTimestamp(Date.now());
        const successCount = combinedEntries.filter(r => r.status === 'COMPLETED').length;
        const failCount = combinedEntries.length - successCount;

        lastExecutionReportData = {
            executedAt: new Date().toISOString(),
            formattedTime: kstNowStr,
            totalTargets: targets.length,
            successCount: successCount,
            failCount: failCount,
            confirmedCount: confirmedCount,
            recoveredCount: recoveredCount,
            unconfirmedCount: unconfirmedCount,
            retryCount: retryCount,
            clockSkewMs: serverConfig.clockSkewMs || 0,
            clockUncertaintyMs: serverConfig.clockUncertaintyMs || 500,
            cancelled: wasAborted,
            type: 'batch_execution',
            items: combinedEntries.map(entry => ({
                id: entry.task.id || '',
                accountId: entry.task.accountId || getAccountStableKey(entry.task) || '',
                name: entry.task.name || '미지정 계정',
                userId: entry.task.userId || '-',
                court: entry.activeCourt,
                requestedCourt: entry.requestedCourt,
                date: entry.task.date || '-',
                time1: entry.activeTime1,
                time2: entry.activeTime2,
                requestedTime1: entry.requestedTime1,
                requestedTime2: entry.requestedTime2,
                fallbackUsed: entry.fallbackUsed,
                fallbackNote: entry.fallbackNote,
                folder: entry.task.folder || '기본 그룹',
                status: entry.status,
                serverVerified: entry.serverVerified,
                executionState: entry.executionState,
                matchedBooking: entry.matchedBooking,
                responseCode: entry.responseCode,
                latencyMs: entry.latencyMs,
                attemptsUsed: entry.attemptsUsed,
                responseMsg: entry.responseMsg,
                lastRun: entry.task.lastRun || getKstNowParts(Date.now()).hms
            }))
        };
        localStorage.setItem('aurora_last_report_data', JSON.stringify(lastExecutionReportData));
        if (window.AndroidBridge && window.AndroidBridge.clearLastExecutionResultNative) {
            window.AndroidBridge.clearLastExecutionResultNative();
        }

        const verifiedTotal = confirmedCount + recoveredCount;
        const verNote = verifiedTotal > 0 ? ` (실서버 확정 ${verifiedTotal}건)` : (unconfirmedCount > 0 ? ` (미등재 ${unconfirmedCount}건)` : '');
        appendLog(wasAborted ? `■ 예약 배치 중지 — 성공 ${successCount}건${verNote} / 미완료 ${failCount}건` : `✓ 예약 배치 종료 — 성공 ${successCount}건${verNote} / 실패 ${failCount}건`, successCount > 0 ? 'success' : 'error');
        if (wasAborted && successCount === 0) {
            se.textContent = '실행 중지';
            se.style.color = 'var(--md-on-surface-variant)';
        } else if (failCount === 0 && successCount > 0) {
            se.textContent = verifiedTotal > 0 ? `확정 (${verifiedTotal}/${targets.length})` : '전송 완료';
            se.style.color = 'var(--contrast-success)';
        } else if (successCount > 0) {
            se.textContent = `부분 성공 (${successCount}/${targets.length})`;
            se.style.color = 'var(--md-on-surface)';
        } else {
            se.textContent = `실패 (0/${targets.length})`;
            se.style.color = 'var(--contrast-danger)';
        }
        showToast(
            wasAborted ? '실행 중지됨' : (successCount > 0 ? '예약 처리 완료' : '예약 실패'),
            wasAborted ? 'stop' : (successCount > 0 ? 'verified_user' : 'error'),
            `성공 ${successCount}건${verNote} · ${wasAborted ? '중지/미완료' : '실패'} ${failCount}건`,
            wasAborted ? 'warn' : (successCount > 0 ? (failCount === 0 ? 'success' : 'warn') : 'error')
        );
        sendSystemNotification(
            wasAborted ? 'TECO 예약 실행 중지' : (successCount > 0 ? 'TECO 예약 처리 완료' : 'TECO 예약 실패 알림'),
            `총 ${targets.length}건 중 성공 ${successCount}건${verNote}, 실패 ${failCount}건 (${retryCount}회 시도).`
        );
        if (rcRunObj) {
            rcRunObj.stopRequested = !!wasAborted;
            combinedEntries.forEach(entry => {
                const stCode = entry.executionState || 'FAILED';
                const isDone = stCode === 'SUCCEEDED' || (entry.status === 'COMPLETED' && stCode !== 'UNVERIFIED');
                const isCanceled = !isDone && stCode === 'CANCELLED';
                window.rcUpdateRunItem?.(rcRunObj, entry.idx, {
                    status: isDone ? 'done' : (isCanceled ? 'canceled' : 'failed'),
                    phase: isDone ? 'complete' : (isCanceled ? 'stopped' : 'failed'),
                    execState: stCode,
                    court: entry.activeCourt,
                    reason: isDone ? '' : entry.responseMsg,
                    attempt: entry.attemptsUsed,
                    totalAttempts: entry.attemptsUsed,
                    eventText: entry.responseMsg
                });
            });
            window.rcFinishRun?.(rcRunObj);
        }
        autoSave();
        syncPostExecutionAccountStates(lastExecutionReportData.items);
        renderCards();
        window.renderWorkBoard?.(true);
        window.syncFolioConsole?.();
        } finally {
            if (journalWritten) clearActiveExecJournal(execRunId);
            window._isExecutingBatch = false;
            window._stopJsBatchRequested = false;
            window.syncFolioConsole?.();
            bumpUiStateVersion();
        }
    }

    function syncPostExecutionAccountStates(items) {
        if (!Array.isArray(items) || !items.length) return;
        const completedKeys = new Set();
        let authDirty = false;
        let taskStateDirty = false;

        items.forEach(it => {
            const msg = String(it.responseMsg || '');
            const found = findAnyAccountByIdentifier(it.accountId || it.userId || it.name);
            const acc = found?.acc;
            const sKey = acc ? getAccountStableKey(acc) : (it.accountId || '');

            const resolvedState = resolveReportItemExecState(it);
            const matchedTask = (it.id ? accountsData.find(t => t && t.id === it.id) : null) ||
                accountsData.find(t =>
                    t && ((it.accountId && t.accountId === it.accountId && (!it.date || t.date === it.date)) ||
                    (!it.accountId && it.name && t.name === it.name && (!it.date || t.date === it.date)))
                );
            if (matchedTask) {
                const res = transitionTaskExecState(matchedTask, resolvedState, {
                    reason: resolvedState === 'SUCCEEDED' ? '' : (msg || it.status || ''),
                    serverVerified: it.serverVerified || '',
                    forceSystemMigration: true
                });
                if (res.ok) taskStateDirty = true;
                if (it.lastRun) matchedTask.lastRun = it.lastRun;
            }

            if (it.status === 'COMPLETED' || resolvedState === 'SUCCEEDED') {
                if (sKey) completedKeys.add(sKey);
                const prevLive = sKey ? liveSessionStatusStore[sKey] : '';
                const prevUidLive = it.userId ? liveSessionStatusStore[it.userId] : '';
                if ((acc && acc.sessionStatus === 'EXPIRED') || prevLive === 'EXPIRED' || prevUidLive === 'EXPIRED') {
                    authDirty = true;
                }
                if (acc) {
                    acc.sessionStatus = 'VALID';
                    acc.hasSession = true;
                }
                if (sKey) liveSessionStatusStore[sKey] = 'VALID';
                if (it.userId) liveSessionStatusStore[it.userId] = 'VALID';
            } else if (/로그인|세션 만료|회원만/.test(msg)) {
                authDirty = true;
                if (acc) acc.sessionStatus = 'EXPIRED';
                if (sKey) liveSessionStatusStore[sKey] = 'EXPIRED';
                if (it.userId) liveSessionStatusStore[it.userId] = 'EXPIRED';
            }
        });
        if (taskStateDirty) {
            safeSetStorageJson('aurora_accounts', accountsData);
            withSyncMotionSuppressed(() => {
                renderCards();
                window.renderWorkBoard?.(true);
            });
        }

        if (authDirty) {
            localStorage.setItem('aurora_live_session_status', JSON.stringify(liveSessionStatusStore));
            saveRegisteredAccounts();
            withSyncMotionSuppressed(() => {
                renderRegisteredAccounts(false);
                window.txRenderSessions?.();
                window.refreshHub?.(false);
            });
        }
        if (completedKeys.size > 0 && window.AndroidBridge && window.AndroidBridge.fetchReservationsNative) {
            completedKeys.forEach(k => {
                try { window.AndroidBridge.fetchReservationsNative(k, '', ''); } catch (_) {}
            });
        }
    }

    window.dismissOfflineBanner = function() {
        const b = document.getElementById('offlineBanner');
        if (b) b.hidden = true;
    };

    window._liveNetworkState = null;
    window.onNetworkStateChanged = function(rawJson) {
        try {
            const next = typeof rawJson === 'string' ? JSON.parse(rawJson || '{}') : rawJson;
            if (!next || typeof next !== 'object') return;
            const prev = window._liveNetworkState;
            window._liveNetworkState = next;

            const offlineBanner = document.getElementById('offlineBanner');
            const offlineTitle = document.getElementById('offlineBannerTitle');
            const offlineDesc = document.getElementById('offlineBannerDesc');
            if (next.isOnline === false) {
                if (offlineTitle) offlineTitle.textContent = '인터넷 연결 끊김';
                if (offlineDesc) offlineDesc.textContent = '현재 오프라인 상태입니다. 네트워크가 복구되면 자동으로 상태를 다시 확인합니다.';
                if (offlineBanner) offlineBanner.hidden = false;
                if (!prev || prev.isOnline !== false) {
                    appendLog('[NET] 인터넷 연결이 끊어졌습니다 (오프라인 상태).', 'error');
                    showToast('네트워크 연결 끊김', 'wifi_off', '오프라인 상태입니다. 연결 복구 후 재시도하세요.', 'warn');
                }
            } else {
                if (offlineBanner) offlineBanner.hidden = true;
                if (prev && prev.isOnline === false) {
                    appendLog(`[NET] 네트워크 연결 복구됨 (${next.summaryText || next.transport || 'ONLINE'})`, 'success');
                    showToast('네트워크 복구됨', 'wifi', next.summaryText || '인터넷 연결이 복구되었습니다.', 'success');
                    if (!window._isExecutingBatch && !isExecutionBusy?.() && window.AndroidBridge?.pingServerNative && serverConfig?.baseUrl) {
                        try { window.AndroidBridge.pingServerNative(serverConfig.baseUrl); } catch (_) {}
                    }
                } else if (prev && prev.transport && next.transport && prev.transport !== next.transport) {
                    appendLog(`[NET] 네트워크 전환 감지 (${prev.transport} → ${next.transport})`, 'system');
                }
                window.onNetworkRecoveredForUpdates?.();
            }
            window.syncFolioConsole?.();
            bumpUiStateVersion();
        } catch (_) {}
    };

    if (typeof window !== 'undefined' && !window._tecoNetListenerBound) {
        window._tecoNetListenerBound = true;
        window.addEventListener('offline', () => {
            window.onNetworkStateChanged?.({ isOnline: false, transport: 'OFFLINE', summaryText: '오프라인' });
        });
        window.addEventListener('online', () => {
            if (window.AndroidBridge?.getNetworkStateNative) {
                try { window.onNetworkStateChanged?.(window.AndroidBridge.getNetworkStateNative()); return; } catch (_) {}
            }
            window.onNetworkStateChanged?.({ isOnline: true, transport: 'ONLINE', summaryText: '온라인 복구됨' });
        });
    }

    window.dismissMissedBootBanner = function() {
        const b = document.getElementById('missedBootBanner');
        if (b) b.hidden = true;
        try { window.AndroidBridge?.clearRuntimePolicyErrorNative?.(); } catch (_) {}
    };

    window.onAppPaused = function() {
        try {
            stopHeaderClockTimer();
            flushPendingLogSave?.();
            if (typeof saveRegisteredAccounts === 'function') saveRegisteredAccounts();
            if (typeof autoSave === 'function') autoSave();
        } catch (_) {}
    };

    let _lastHandledNativeReportSig = '';
    function buildNativeReportSignature(report) {
        if (!report || typeof report !== 'object') return '';
        const head = [
            report.executedAt || '',
            report.formattedTime || '',
            Number(report.totalTargets) || 0,
            Number(report.successCount) || 0,
            Number(report.failCount) || 0,
            Boolean(report.missedByRebootOrUpdate),
            Boolean(report.missedByPolicyRestriction)
        ].join('|');
        return head === '||0|0|0|false|false' ? '' : head;
    }

    function applySchedStatusFromReport(report) {
        const totalCnt = Number(report?.totalTargets) || (Array.isArray(report?.items) ? report.items.length : 0);
        const succCnt = Number(report?.successCount) || 0;
        const failCnt = Number(report?.failCount) || Math.max(0, totalCnt - succCnt);
        const confCnt = (Number(report?.confirmedCount) || 0) + (Number(report?.recoveredCount) || 0);
        const unconfCnt = Number(report?.unconfirmedCount) || 0;
        const se = document.getElementById('sched-status');
        if (se) {
            if (failCnt === 0 && succCnt > 0) {
                se.textContent = confCnt > 0 ? `확정 (${confCnt}/${totalCnt})` : `완료 (${succCnt}/${totalCnt})`;
                se.style.color = 'var(--contrast-success)';
            } else if (succCnt > 0) {
                se.textContent = `부분 성공 (${succCnt}/${totalCnt})`;
                se.style.color = 'var(--md-on-surface)';
            } else {
                se.textContent = `실패 (0/${totalCnt})`;
                se.style.color = 'var(--contrast-danger)';
            }
        }
        return { totalCnt, succCnt, failCnt, confCnt, unconfCnt };
    }

    function renderMissedScheduleNotice(report) {
        const targetMs = Number(report.targetTimestamp || 0);
        let timeInfo = '';
        if (targetMs > 0) {
            const d = new Date(targetMs);
            timeInfo = `${d.toLocaleTimeString('ko-KR', { hour12: false })} `;
        }
        const isPolicyBlock = !!report.missedByPolicyRestriction;
        const reasonDetail = String(report.error || report.policyReason || '').trim();
        const titleEl = document.getElementById('missedBootTitle');
        const banner = document.getElementById('missedBootBanner');
        const desc = document.getElementById('missedBootDesc');
        const titleText = isPolicyBlock ? 'OS 실행 제한으로 예약 미실행' : '예약 시각 경과 안내';
        const descText = isPolicyBlock
            ? `${timeInfo}Android 백그라운드/절전 정책 제한으로 알람 실행이 차단되었습니다.${reasonDetail ? ` (${reasonDetail})` : ''} 설정 > 앱 배터리 및 절전 예외를 확인해 주세요.`
            : `${timeInfo}예약 목표 시각이 기기 재부팅 또는 앱 업데이트 도중 경과되어 자동 대기가 해제되었습니다. 필요 시 재설정해 주세요.`;
        if (titleEl) titleEl.textContent = titleText;
        if (desc) desc.textContent = descText;
        if (banner) banner.hidden = false;
        appendLog(`[WARN] ${timeInfo}${isPolicyBlock ? `Android 정책 제한으로 예약 실행 차단: ${reasonDetail || '백그라운드/FGS 제한'}` : '목표 예약 시각이 기기 재부팅/업데이트 중 경과되어 미실행 상태로 해제되었습니다.'}`, 'error');
        window.openDetailNotice?.(titleText, descText);
        window.syncPermissionStatusUI?.();
        window.syncFolioConsole?.();
    }

    function handleNativeSchedulerReport(report, rawJson, modeLabel) {
        if (!report || typeof report !== 'object') return false;
        const sig = buildNativeReportSignature(report);
        if (sig && _lastHandledNativeReportSig === sig) return !!(report.missedByRebootOrUpdate || report.missedByPolicyRestriction);
        if (sig) _lastHandledNativeReportSig = sig;
        if (report.missedByRebootOrUpdate || report.missedByPolicyRestriction) {
            renderMissedScheduleNotice(report);
            return true;
        }
        lastExecutionReportData = report;
        if (rawJson) localStorage.setItem('aurora_last_report_data', rawJson);
        applySchedStatusFromReport(report);
        window.rcRecordCompletedReport?.(report, modeLabel || (report.recoveredFromCrash ? '중단 복구 감지' : '백그라운드 예약 실행'));
        syncPostExecutionAccountStates(report.items);
        if (report.recoveredFromCrash || report.needsRecovery) {
            const titleTxt = '이전 실행 중단 — 복구 확인 필요';
            const descTxt = report.error || '예약 실행 도중 앱 또는 프로세스가 종료되었습니다. 중복 예약을 막기 위해 자동 재전송하지 않았으니 실서버 내역을 확인하세요.';
            appendLog(`[RECOVERY] ${descTxt}`, 'error');
            showToast('실행 중단 감지', 'warning', descTxt, 'warn');
            window.openDetailNotice?.(titleTxt, descTxt);
        }
        window.syncFolioConsole?.();
        return false;
    }

    window.onAppResumed = function() {
        try {
            let nativeStatus = null;
            if (window.AndroidBridge && window.AndroidBridge.getSchedulerStatusNative) {
                nativeStatus = JSON.parse(window.AndroidBridge.getSchedulerStatusNative() || '{}');
            }
            if (!nativeStatus) return;

            if (nativeStatus.lastReportJson && nativeStatus.lastReportJson.length > 10) {
                const report = JSON.parse(nativeStatus.lastReportJson);
                window.AndroidBridge.clearLastExecutionResultNative?.();
                handleNativeSchedulerReport(report, nativeStatus.lastReportJson, '백그라운드 예약 실행');
            }
            if (nativeStatus.lastPreWarmSyncJson && nativeStatus.lastPreWarmSyncJson.length > 10) {
                window.AndroidBridge.clearLastPreWarmSyncNative?.();
                window.onPreWarmSessionsResult?.(nativeStatus.lastPreWarmSyncJson, { fromBackground: true, silent: true });
            }

            if (nativeStatus.isRunning) {
                isTimerWaiting = false;
                scheduledTargetTime = null;
                if (schedulerTimerInterval) { clearTimeout(schedulerTimerInterval); schedulerTimerInterval = null; }
                localStorage.setItem('aurora_scheduler_active', 'false');
                localStorage.removeItem('aurora_scheduled_target_time');
                const btn = document.getElementById('schedBtn');
                if (btn) {
                    btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                    btn.className = 'nx-start';
                }
                const se = document.getElementById('sched-status');
                if (se) { se.textContent = '백그라운드 전송 중…'; se.style.color = 'var(--md-primary)'; }
                window.syncFolioConsole?.();
            bumpUiStateVersion();
                window.lfUpdate?.();
            } else if (isTimerWaiting && !nativeStatus.isScheduled && isBgEnabled) {
                isTimerWaiting = false;
                scheduledTargetTime = null;
                if (schedulerTimerInterval) { clearTimeout(schedulerTimerInterval); schedulerTimerInterval = null; }
                localStorage.setItem('aurora_scheduler_active', 'false');
                localStorage.removeItem('aurora_scheduled_target_time');
                const btn = document.getElementById('schedBtn');
                if (btn) {
                    btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                    btn.className = 'nx-start';
                }
                const cd = document.getElementById('countdown');
                if (cd) cd.textContent = '00:00:00.0';
                window.syncFolioConsole?.();
            bumpUiStateVersion();
                window.lfUpdate?.();
            } else if (isTimerWaiting && nativeStatus.isScheduled && nativeStatus.targetTimestamp > Date.now()) {
                scheduledTargetTime = Number(nativeStatus.targetTimestamp);
                localStorage.setItem('aurora_scheduled_target_time', String(scheduledTargetTime));
            }
            scheduleHeaderClockTimer(true);
            if (isTimerWaiting && scheduledTargetTime) {
                startSchedulerCountdownInterval(localStorage.getItem('aurora_target_time_val') || '00:00:00');
            }
            window.syncPermissionStatusUI?.();
        } catch (_) {}
    };

    window.onScheduledTargetRecalibrated = function(newTargetTs) {
        const ts = Number(newTargetTs);
        if (!Number.isFinite(ts) || ts <= 0) return;
        if (!isTimerWaiting) return;
        scheduledTargetTime = ts;
        _preWarmTriggeredForTarget = ts;
        localStorage.setItem('aurora_scheduled_target_time', String(ts));
        window.syncFolioConsole?.();
        window.lfUpdate?.();
    };

    let _exitHintTimer = null;
    window.showInlineExitHint = function(msg) {
        const el = document.getElementById('exitHintPill');
        if (!el) return;
        el.textContent = msg || '한 번 더 누르면 앱이 종료됩니다.';
        el.hidden = false;
        void el.offsetHeight;
        el.classList.add('visible');
        clearTimeout(_exitHintTimer);
        _exitHintTimer = setTimeout(() => {
            el.classList.remove('visible');
            _exitHintTimer = setTimeout(() => {
                if (!el.classList.contains('visible')) el.hidden = true;
            }, 220);
        }, 1800);
    };

    /* === Timer Scheduler & 24/7 Background Engine === */
    let schedulerTimerInterval = null;
    let _preWarmTriggeredForTarget = 0;

    function resolveSchedulerTargets() {
        let targets = getSelectedTaskTargets(schedTarget === 'sel');
        if (schedTarget === 'sel' && !targets.length) targets = accountsData;
        return targets.map(t => {
            const matched = registeredAccounts.find(r =>
                (t.accountId && r.id && t.accountId === r.id) ||
                (t.userId && r.userId && t.userId.toLowerCase() === r.userId.toLowerCase()) ||
                (t.name && r.name && !isGenericPlaceholderName(t.name) && cleanAccountName(t.name) === cleanAccountName(r.name))
            );
            if (matched) {
                return { ...t, accountId: matched.id, userId: t.userId || matched.userId || '' };
            }
            return { ...t, accountId: t.accountId || getAccountStableKey(t) };
        });
    }

    function startSchedulerCountdownInterval(ts) {
        if (schedulerTimerInterval) { clearTimeout(schedulerTimerInterval); schedulerTimerInterval = null; }

        const tick = () => {
            if (!isTimerWaiting || !scheduledTargetTime) {
                schedulerTimerInterval = null;
                return;
            }

            const cur = Date.now();
            const diff = scheduledTargetTime - cur;

            // T-38s~T-5s: pre-warm endpoint detection, TLS socket, clock skew, and full session/reservation sync
            if (diff > 5000 && diff <= 38000 && _preWarmTriggeredForTarget !== scheduledTargetTime) {
                _preWarmTriggeredForTarget = scheduledTargetTime;
                const schedTargets = resolveSchedulerTargets();
                syncRegisteredAccountsSnapshotToNative();
                if (typeof startSessionMotion === 'function') {
                    const seenMotionKeys = new Set();
                    registeredAccounts.forEach(acc => {
                        const k = getAccountStableKey(acc) || acc?.id;
                        if (k && !seenMotionKeys.has(k)) {
                            seenMotionKeys.add(k);
                            startSessionMotion(k, 'refresh', 26, true);
                        }
                    });
                    schedTargets.forEach(t => {
                        const k = getAccountStableKey(t) || t?.accountId;
                        if (k && !seenMotionKeys.has(k)) {
                            seenMotionKeys.add(k);
                            startSessionMotion(k, 'refresh', 26, true);
                        }
                    });
                }
                appendLog(`[PREWARM] T-35s 사전 준비 개시 — 전체 세션(${registeredAccounts.length || schedTargets.length}개) 검증 및 예약 내역 동기화 중...`, 'system');
                if (serverConfig.autoDetect && !isServerEndpointFresh()) {
                    try { runServerAutoDetection(false); } catch (_) {}
                }
                if (window.AndroidBridge && window.AndroidBridge.preWarmSessionsAndNetworkNative) {
                    try {
                        window.AndroidBridge.preWarmSessionsAndNetworkNative(JSON.stringify(schedTargets));
                    } catch (_) {}
                }
            }

            // Atomic claim prevents double execution between foreground JS timer and Android AlarmManager
            if (diff <= 0) {
                const firedTargetTs = scheduledTargetTime;
                isTimerWaiting = false;
                scheduledTargetTime = null;
                schedulerTimerInterval = null;

                localStorage.setItem('aurora_scheduler_active', 'false');
                localStorage.removeItem('aurora_scheduled_target_time');

                const btn = document.getElementById('schedBtn');
                if (btn) {
                    btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                    btn.className = 'nx-start';
                }
                window.syncFolioConsole?.();
            bumpUiStateVersion();
                const cd = document.getElementById('countdown');
                if (cd) cd.textContent = '00:00:00.0';

                if (isBgEnabled && window.AndroidBridge && window.AndroidBridge.claimScheduledExecutionNative) {
                    const claimed = window.AndroidBridge.claimScheduledExecutionNative(firedTargetTs);
                    if (!claimed) {
                        const seBg = document.getElementById('sched-status');
                        if (seBg) { seBg.textContent = '백그라운드 전송 중…'; seBg.style.color = 'var(--md-primary)'; }
                        window.syncFolioConsole?.();
            bumpUiStateVersion();
                        window.lfUpdate?.();
                        appendLog('[SYS] 백그라운드 알람 엔진이 이미 본 예약 회차를 선점 실행 중이므로 중복 전송을 생략합니다.', 'system');
                        return;
                    }
                }

                appendLog(`[AUTO] 목표 시각 ${ts || ''} 도달! 예약 발송을 실행합니다.`, 'system');
                runExecution(schedTarget === 'sel', { skipAutoDetect: true, allowDuringWaitFire: true });
                return;
            }

            const h = Math.floor(diff / 3600000);
            const m = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            const ms = Math.floor((diff % 1000) / 100);

            const cd = document.getElementById('countdown');
            if (cd) {
                const nextText = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${ms}`;
                if (cd.textContent !== nextText) cd.textContent = nextText;
            }

            // Adaptive polling: pause down to coarse ticks when hidden far from target;
            // 250ms while visible waiting -> 100ms under 60s -> 25ms precision in final 5s
            const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
            const nextDelay = isHidden && diff > 45000
                ? Math.min(15000, Math.max(1000, diff - 40000))
                : (diff <= 5000 ? 25 : (diff <= 60000 ? 100 : 250));
            schedulerTimerInterval = setTimeout(tick, nextDelay);
        };

        tick();
    }

    function toggleTimerReservation(btn) {
        if (!btn) btn = document.getElementById('schedBtn');
        triggerWaveAnimation(btn);

        if (isTimerWaiting) {
            isTimerWaiting = false;
            scheduledTargetTime = null;
            _preWarmTriggeredForTarget = 0;
            if (schedulerTimerInterval) { clearTimeout(schedulerTimerInterval); schedulerTimerInterval = null; }

            localStorage.setItem('aurora_scheduler_active', 'false');
            localStorage.removeItem('aurora_scheduled_target_time');
            bumpUiStateVersion();

            btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
            btn.className = 'nx-start';
            document.getElementById('countdown').textContent = '00:00:00.0';

            if (window.AndroidBridge && window.AndroidBridge.cancelScheduledReservationNative) {
                window.AndroidBridge.cancelScheduledReservationNative();
            }
            accountsData.forEach(t => {
                if (normalizeTaskExecState(t.execState) === 'QUEUED') {
                    transitionTaskExecState(t, 'REGISTERED', { reason: '대기 타이머 취소됨' });
                }
            });
            autoSave();
            renderCards();
            window.renderWorkBoard?.(true);

            appendLog('[SYS] 예약 스케줄러 대기가 취소되었습니다.', 'system');
            showToast('스케줄러 중지됨', 'stop', '예약 대기가 취소되었습니다', 'warn');
            window.syncFolioConsole?.();
            bumpUiStateVersion();
            window.lfUpdate?.();
            return;
        }
        if (window.ndPolicy?.() === 'block' && window.eoPreflight && window.eoPreflight(schedTarget).bad > 0) {
            showToast('사전 점검 차단', 'error', '문제 작업을 점검한 뒤 시작하세요.', 'error');
            window.openRunCenter?.('issues');
            return;
        }

        const rawInputTs = document.getElementById('targetTime').value || '00:00:00';
        const calcSchedule = computeRawAndAdjustedScheduleTimes(rawInputTs);
        const ts = calcSchedule.ts;
        const rawTargetMs = calcSchedule.rawTargetMs;

        scheduledTargetTime = calcSchedule.adjustedTargetMs;
        isTimerWaiting = true; 
        _preWarmTriggeredForTarget = 0;

        localStorage.setItem('aurora_scheduler_active', 'true');
        localStorage.setItem('aurora_raw_target_time', String(rawTargetMs));
        localStorage.setItem('aurora_scheduled_target_time', String(scheduledTargetTime));
        localStorage.setItem('aurora_target_time_val', ts);
        localStorage.setItem('aurora_sched_target', schedTarget);
        bumpUiStateVersion();
        localStorage.setItem('aurora_retry_count', String(retryCount));
        bumpUiStateVersion();

        btn.innerHTML = '<span class="material-symbols-outlined">stop</span><span>예약 대기 중지</span>';
        btn.className = 'nx-start executing';
        window.syncFolioConsole?.();
        window.lfUpdate?.();

        const remainMs = Math.max(0, scheduledTargetTime - Date.now());
        const remainH = Math.floor(remainMs / 3600000);
        const remainM = Math.floor((remainMs % 3600000) / 60000);
        const remainS = Math.floor((remainMs % 60000) / 1000);

        const targets = resolveSchedulerTargets();
        const queueSeen = new Set();
        const queueInvalid = targets.some(t => !validateTaskForExecution(t, queueSeen, Date.now()).ok);
        if (window.ndPolicy?.() === 'block' && queueInvalid) {
            isTimerWaiting = false;
            scheduledTargetTime = null;
            localStorage.setItem('aurora_scheduler_active', 'false');
            localStorage.removeItem('aurora_scheduled_target_time');
            if (btn) {
                btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                btn.className = 'nx-start';
            }
            showToast('사전 점검 차단', 'error', '규칙 위반 또는 중복 작업이 있어 예약 대기를 시작할 수 없습니다.', 'error');
            window.openRunCenter?.('issues');
            return;
        }
        targets.forEach(t => {
            const st = normalizeTaskExecState(t.execState);
            if (canTransitionTaskState(st, 'QUEUED')) {
                transitionTaskExecState(t, 'QUEUED', { reason: `예약 대기 (${ts})` });
            }
        });
        autoSave();
        renderCards();
        window.renderWorkBoard?.(true);

        // Pre-warm endpoint detection & server clock skew at registration time instead of T=0,
        // throttling automatic pings when toggling scheduler repeatedly within 30s.
        if (serverConfig.autoDetect && !isServerEndpointFresh()) {
            try { runServerAutoDetection(false); } catch (_) {}
        }
        const nowPingMs = Date.now();
        if (window.AndroidBridge && window.AndroidBridge.pingServerNative && (nowPingMs - _lastAutoPingAt) >= 30000) {
            _lastAutoPingAt = nowPingMs;
            try { window.AndroidBridge.pingServerNative(serverConfig.baseUrl); } catch (_) {}
        }

        if (window.AndroidBridge && window.AndroidBridge.setServerEndpointsNative) {
            window.AndroidBridge.setServerEndpointsNative(
                serverConfig.saveUrl,
                serverConfig.scheduleUrl,
                serverConfig.baseUrl,
                serverConfig.autoDetect
            );
        }

        if (isBgEnabled && window.AndroidBridge && window.AndroidBridge.scheduleReservationNative) {
            syncRegisteredAccountsSnapshotToNative();
            if (window.AndroidBridge.setAgentSwarmConfigNative) {
                try { window.AndroidBridge.setAgentSwarmConfigNative(JSON.stringify(agentSwarmConfig)); } catch (_) {}
            }
            window.AndroidBridge.scheduleReservationNative(scheduledTargetTime, JSON.stringify(targets), retryCount, isBgEnabled, JSON.stringify(agentSwarmConfig));
        } else if (!isBgEnabled && window.AndroidBridge && window.AndroidBridge.cancelScheduledReservationNative) {
            window.AndroidBridge.cancelScheduledReservationNative();
        }

        let policyNotice = '';
        if (isBgEnabled && window.AndroidBridge) {
            try {
                const rawPolicy = window.AndroidBridge.getRuntimePolicyDiagnosticsNative
                    ? window.AndroidBridge.getRuntimePolicyDiagnosticsNative()
                    : (window.AndroidBridge.getSchedulerStatusNative ? window.AndroidBridge.getSchedulerStatusNative() : '');
                if (rawPolicy) {
                    const p = JSON.parse(rawPolicy);
                    const tier = String(p.executionTier || '').toUpperCase();
                    if (tier === 'BLOCKED' || p.isBackgroundRestricted) {
                        policyNotice = p.summaryMessage || 'Android 백그라운드 제한 상태입니다. 설정 > 앱 배터리에서 제한 해제가 필요합니다.';
                        appendLog(`[WARN] ${policyNotice}`, 'error');
                    } else if (tier === 'DEGRADED' || p.isPowerSaveMode || p.canScheduleExactAlarms === false) {
                        policyNotice = p.summaryMessage || (Array.isArray(p.warnings) && p.warnings[0]) || 'OS 절전/권한 제약으로 실행 시점이 지연될 수 있습니다.';
                        appendLog(`[WARN] ${policyNotice}`, 'error');
                    }
                }
            } catch (_) {}
            try { window.syncPermissionStatusUI?.(); } catch (_) {}
        }

        const appliedSkew = scheduledTargetTime - rawTargetMs;
        const skewText = appliedSkew !== 0 ? ` · 시차 보정 ${appliedSkew}ms` : '';
        appendLog(`[SYS] ${ts} 지정 예약 대기 시작 (약 ${remainH}시간 ${remainM}분 ${remainS}초 후 발송, 대상: ${schedTarget === 'all' ? '전체 계정' : '선택 계정'}, 시도: ${retryCount}회${skewText})`, 'system');
        if (policyNotice) {
            showToast('예약 대기 시작 (OS 제약 주의)', 'warning', policyNotice, 'warn');
        } else {
            showToast('타이머 대기 시작', 'timer', `${ts} 예약 대기 가동 (${isBgEnabled ? '백그라운드+포그라운드 연동' : '앱내 전용'})`, 'default');
        }

        startSchedulerCountdownInterval(ts);
    }

    // Global Background Execution Completion Callback from Kotlin (supports cold & warm start intent)
    window.onBackgroundExecutionCompleted = function(b64Report) {
        try {
            const jsonStr = decodeUtf8Base64(b64Report);
            const report = JSON.parse(jsonStr);
            const reportSig = buildNativeReportSignature(report);
            const alreadyHandled = !!(reportSig && _lastHandledNativeReportSig === reportSig);
            if (reportSig) _lastHandledNativeReportSig = reportSig;
            lastExecutionReportData = report;
            localStorage.setItem('aurora_last_report_data', jsonStr);
            if (window.AndroidBridge && window.AndroidBridge.clearLastExecutionResultNative) {
                window.AndroidBridge.clearLastExecutionResultNative();
            }

            isTimerWaiting = false;
            scheduledTargetTime = null;
            _preWarmTriggeredForTarget = 0;
            if (schedulerTimerInterval) { clearTimeout(schedulerTimerInterval); schedulerTimerInterval = null; }
            localStorage.setItem('aurora_scheduler_active', 'false');
            localStorage.removeItem('aurora_scheduled_target_time');
            bumpUiStateVersion();

            const schedBtn = document.getElementById('schedBtn');
            if (schedBtn) {
                schedBtn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                schedBtn.className = 'nx-start';
            }
            const cd = document.getElementById('countdown');
            if (cd) cd.textContent = '00:00:00.0';

            if (report.missedByRebootOrUpdate || report.missedByPolicyRestriction) {
                if (!alreadyHandled) renderMissedScheduleNotice(report);
                return;
            }

            if (!alreadyHandled) {
                window.rcRecordCompletedReport?.(report, report.recoveredFromCrash ? '중단 복구 감지' : '백그라운드 예약 실행');
                syncPostExecutionAccountStates(report.items);
                if (report.recoveredFromCrash || report.needsRecovery) {
                    const msgTxt = report.error || '이전 실행 도중 종료가 감지되어 실서버 확인이 필요합니다.';
                    appendLog(`[RECOVERY] ${msgTxt}`, 'error');
                    window.openDetailNotice?.('이전 실행 중단 — 복구 확인 필요', msgTxt);
                }
            }

            const { totalCnt, succCnt, failCnt, confCnt, unconfCnt } = applySchedStatusFromReport(report);
            withSyncMotionSuppressed(() => {
                window.syncFolioConsole?.();
                bumpUiStateVersion();
                window.lfUpdate?.();
                window.syncPermissionStatusUI?.();
            });

            const verStr = confCnt > 0 ? ` (실서버 확정 ${confCnt}건)` : (unconfCnt > 0 ? ` (미등재 ${unconfCnt}건)` : '');
            if (!alreadyHandled) {
                appendLog(
                    `[백그라운드 결과] 총 ${totalCnt}건 중 성공 ${succCnt}건${verStr} / 실패 ${failCnt}건`,
                    succCnt > 0 ? 'success' : 'error'
                );
                if (Array.isArray(report.items)) {
                    report.items.forEach(it => {
                        appendLog(
                            ` · ${it.name || it.userId || '계정'} (${it.court || '-'} ${it.date || ''} ${it.time1 || ''}) → ${it.responseMsg || it.status}`,
                            it.status === 'COMPLETED' ? 'success' : 'error'
                        );
                    });
                }
            }
            showToast(
                succCnt > 0 ? '백그라운드 예약 완료' : '백그라운드 예약 실패',
                succCnt > 0 ? 'verified_user' : 'error',
                `성공 ${succCnt}건${verStr} · 실패 ${failCnt}건`,
                succCnt > 0 ? (failCnt === 0 ? 'success' : 'warn') : 'error'
            );

            if (typeof window.openLatestResult === 'function') {
                window.openLatestResult();
            } else if (typeof window.openRunCenter === 'function') {
                window.openRunCenter('history');
            }
        } catch (e) {
            console.error('onBackgroundExecutionCompleted error:', e);
        }
    };

    // Restore scheduler state on app launch / re-open
    function restoreSchedulerState() {
        restoreTargetTimeState();

        let nativeStatus = null;
        if (window.AndroidBridge && window.AndroidBridge.getSchedulerStatusNative) {
            try {
                nativeStatus = JSON.parse(window.AndroidBridge.getSchedulerStatusNative());
            } catch(e) {}
        }

        // 1. Check if background batch executed or missed during reboot/update while app was closed
        if (nativeStatus && nativeStatus.lastReportJson && nativeStatus.lastReportJson.length > 10) {
            try {
                const report = JSON.parse(nativeStatus.lastReportJson);
                if (window.AndroidBridge && window.AndroidBridge.clearLastExecutionResultNative) {
                    window.AndroidBridge.clearLastExecutionResultNative();
                }
                handleNativeSchedulerReport(report, nativeStatus.lastReportJson, '백그라운드 예약 실행');
            } catch(e) {}
        }

        // 2. Check if scheduler is currently waiting
        let targetMs = 0;
        if (nativeStatus && nativeStatus.isScheduled && nativeStatus.targetTimestamp > 0) {
            targetMs = nativeStatus.targetTimestamp;
        } else if (localStorage.getItem('aurora_scheduler_active') === 'true') {
            targetMs = parseInt(localStorage.getItem('aurora_scheduled_target_time') || '0');
        }

        const nowMs = Date.now();
        if (targetMs > nowMs) {
            // Target is in the future: resume active scheduler
            isTimerWaiting = true;
            scheduledTargetTime = targetMs;

            const savedTs = localStorage.getItem('aurora_target_time_val');
            if (savedTs) {
                const timeInput = document.getElementById('targetTime');
                if (timeInput) timeInput.value = savedTs;
            }

            if (typeof setSchedExecMode === 'function') setSchedExecMode('scheduled');
            const btn = document.getElementById('schedBtn');
            if (btn) {
                btn.innerHTML = '<span class="material-symbols-outlined">stop</span><span>예약 대기 중지</span>';
                btn.className = 'nx-start executing';
            }

            const se = document.getElementById('sched-status');
            if (se) { se.textContent = '지정 시각 대기중'; se.style.color = 'var(--md-primary)'; }

            const kstTarget = getKstNowParts(targetMs);
            const timeStr = kstTarget.hms;

            appendLog(`[SYS] 백그라운드 예약 스케줄러가 정상 복원되어 실행 중입니다. (목표: ${timeStr} KST)`, 'system');
            showToast('스케줄러 가동 중', 'timer', `${timeStr} 예약 대기 상태가 복원되었습니다`, 'default');

            startSchedulerCountdownInterval(timeStr);
        } else if (targetMs > 0 && targetMs <= nowMs) {
            // Target time already passed while app was closed
            isTimerWaiting = false;
            scheduledTargetTime = null;
            localStorage.setItem('aurora_scheduler_active', 'false');
            localStorage.removeItem('aurora_scheduled_target_time');
            bumpUiStateVersion();

            const btn = document.getElementById('schedBtn');
            if (btn) {
                btn.innerHTML = '<span class="material-symbols-outlined">play_arrow</span><span>예약 스케줄러 시작</span>';
                btn.className = 'nx-start';
            }

            const se = document.getElementById('sched-status');
            if (se) { se.textContent = lastExecutionReportData ? '실행 완료' : '시각 경과'; se.style.color = lastExecutionReportData ? 'var(--md-success)' : 'var(--md-on-surface-variant)'; }
        }
        reconcileTaskStatesOnStartup(!!(nativeStatus && nativeStatus.isRunning));
    }

    /* === Multi-Agent Swarm Orchestration State & Live UI === */
    let agentSwarmConfig = { agentCount: 2, staggerMs: 40, enableScout: true };
    const _pendingSwarmBatches = {};
    let _activeSwarmBatchId = '';

    let schedExecMode = localStorage.getItem('aurora_sched_exec_mode') || 'scheduled';
    let schedAdvancedOpen = false;

    function setSchedExecMode(mode) {
        schedExecMode = mode === 'instant' ? 'instant' : 'scheduled';
        localStorage.setItem('aurora_sched_exec_mode', schedExecMode);
        const btnSched = document.getElementById('exec-mode-sched');
        const btnNow = document.getElementById('exec-mode-now');
        const paneSched = document.getElementById('schedModePaneScheduled');
        const paneNow = document.getElementById('schedModePaneInstant');
        const wrapBtn = document.getElementById('schedBtnWrap');
        const instantWrap = document.getElementById('schedInstantActionWrap');
        const execBadge = document.getElementById('schedExecBadge');
        if (btnSched) btnSched.classList.toggle('active', schedExecMode === 'scheduled');
        if (btnNow) btnNow.classList.toggle('active', schedExecMode === 'instant');
        if (paneSched) paneSched.style.display = schedExecMode === 'scheduled' ? 'block' : 'none';
        if (paneNow) paneNow.style.display = schedExecMode === 'instant' ? 'block' : 'none';
        if (wrapBtn) wrapBtn.style.display = schedExecMode === 'scheduled' ? 'block' : 'none';
        if (instantWrap) instantWrap.style.display = schedExecMode === 'instant' ? 'grid' : 'none';
        if (execBadge) execBadge.textContent = schedExecMode === 'scheduled' ? '타이머 모드' : '즉시 실행 모드';
    }

    function toggleSchedAdvancedPanel(forceOpen) {
        schedAdvancedOpen = forceOpen !== undefined ? !!forceOpen : !schedAdvancedOpen;
        const panel = document.getElementById('schedAdvancedPanel');
        const btn = document.getElementById('btnToggleAdvancedSched');
        if (panel) panel.style.display = schedAdvancedOpen ? 'block' : 'none';
        if (btn) btn.textContent = schedAdvancedOpen ? '세부 설정 ▴' : '세부 설정 ▾';
    }

    function renderSwarmStrategyUI() {
        const cnt = Number(agentSwarmConfig.agentCount) || 2;
        const stag = Number(agentSwarmConfig.staggerMs ?? 40);
        const scout = !!agentSwarmConfig.enableScout;
        const rc = Number(retryCount) || 3;

        let activePreset = 'custom';
        if (cnt === 1 && !scout && rc <= 3) activePreset = 'safe';
        else if (cnt === 2 && stag === 40 && scout && rc === 3) activePreset = 'balanced';
        else if (cnt >= 3 && scout) activePreset = 'aggressive';

        const pSafe = document.getElementById('strat-safe');
        const pBal = document.getElementById('strat-balanced');
        const pAgg = document.getElementById('strat-aggressive');
        if (pSafe) { pSafe.classList.toggle('selected', activePreset === 'safe'); pSafe.setAttribute('aria-pressed', String(activePreset === 'safe')); }
        if (pBal) { pBal.classList.toggle('selected', activePreset === 'balanced'); pBal.setAttribute('aria-pressed', String(activePreset === 'balanced')); }
        if (pAgg) { pAgg.classList.toggle('selected', activePreset === 'aggressive'); pAgg.setAttribute('aria-pressed', String(activePreset === 'aggressive')); }

        const summaryEl = document.getElementById('schedStrategySummaryText');
        const metaEl = document.getElementById('schedInstantBtnMeta');
        const summaryLine = `에이전트 ${cnt}기 · ${stag}ms 시차 · 정찰 ${scout ? 'ON' : 'OFF'} · ${rc}회 · 백그라운드 ${isBgEnabled ? 'ON' : 'OFF'}`;
        if (summaryEl) summaryEl.textContent = summaryLine;
        if (metaEl) metaEl.textContent = `에이전트 ${cnt}기 · 정찰 ${scout ? 'ON' : 'OFF'} · 최대 ${rc}회 시도`;
    }

    function setSwarmStrategyPreset(preset) {
        if (preset === 'safe') {
            agentSwarmConfig = { agentCount: 1, staggerMs: 0, enableScout: false };
            setRetryCount(3);
        } else if (preset === 'aggressive' || preset === 'max') {
            agentSwarmConfig = { agentCount: preset === 'max' ? 4 : 3, staggerMs: 40, enableScout: true };
            setRetryCount(preset === 'max' ? 5 : 3);
        } else {
            agentSwarmConfig = { agentCount: 2, staggerMs: 40, enableScout: true };
            setRetryCount(3);
        }
        saveAgentSwarmConfig();
        appendLog(`[SWARM] 전략 프리셋 적용: ${preset} (${agentSwarmConfig.agentCount}기, 시차 ${agentSwarmConfig.staggerMs}ms, 정찰 ${agentSwarmConfig.enableScout ? 'ON' : 'OFF'}, ${retryCount}회)`, 'system');
    }

    function toggleSchedTaskActive(idx) {
        const task = accountsData[idx];
        if (!task) return;
        const wasEnabled = task.enabled !== false;
        task.enabled = !wasEnabled;
        autoSave();
        const cb = document.querySelector(`.task-cb[data-index="${idx}"]`);
        if (cb) cb.checked = task.enabled;
        if (!task.enabled && schedTarget === 'all') {
            setSchedTarget('sel');
        } else {
            renderSchedTargetPreview();
        }
        renderDashboard();
    }

    function renderSchedTargetPreview() {
        const listEl = document.getElementById('schedTargetPreviewList');
        const noteEl = document.getElementById('schedTargetCountNote');
        const tasksCountEl = document.getElementById('sched-tasks');
        const activeTargets = getSelectedTaskTargets(schedTarget === 'sel');

        if (tasksCountEl) tasksCountEl.textContent = String(activeTargets.length);

        if (!listEl) return;
        if (!accountsData.length) {
            if (noteEl) noteEl.textContent = '등록된 예약 작업이 없습니다';
            listEl.innerHTML = `<div style="text-align:center;padding:16px 8px;border:1px dashed var(--md-outline-variant);border-radius:10px;">
                <div style="font-size:12px;color:var(--md-on-surface-variant);margin-bottom:10px;">먼저 예약할 작업이나 자동 배정을 추가하세요.</div>
                <div style="display:flex;gap:6px;justify-content:center;">
                    <button type="button" class="btn btn-filled btn-sm" onclick="openModal(-1)">+ 작업 추가</button>
                    <button type="button" class="btn btn-tonal btn-sm" onclick="openSmartBookingModal()">스마트 배정</button>
                </div>
            </div>`;
            return;
        }

        const selCount = accountsData.filter(t => t.enabled !== false).length;
        if (noteEl) {
            noteEl.textContent = schedTarget === 'all'
                ? `전체 ${accountsData.length}건이 실행됩니다`
                : `${accountsData.length}건 중 ${selCount}건 선택됨 (터치해 토글)`;
        }

        if (!listEl.dataset.delegatedBound) {
            listEl.dataset.delegatedBound = '1';
            listEl.addEventListener('click', (e) => {
                const editBtn = e.target.closest('[data-sched-edit-idx]');
                if (editBtn) {
                    e.stopPropagation();
                    openModal(parseInt(editBtn.dataset.schedEditIdx, 10));
                    return;
                }
                const row = e.target.closest('[data-sched-toggle-idx]');
                if (row) {
                    toggleSchedTaskActive(parseInt(row.dataset.schedToggleIdx, 10));
                }
            });
        }

        listEl.innerHTML = accountsData.map((t, i) => {
            const isIncluded = schedTarget === 'all' || t.enabled !== false;
            const warns = getTaskValidationWarnings(t);
            const hasErr = warns.some(w => w.level === 'error');
            const hasWarn = warns.length > 0;
            const dotColor = hasErr ? 'var(--contrast-danger)' : (hasWarn ? 'var(--md-outline)' : 'var(--contrast-success)');
            const statusText = hasWarn ? warns[0].text : '준비';
            const slotStr = `${t.time1}${t.time2 && t.time2 !== '선택안함' ? ', ' + t.time2 : ''}`;
            return `<div class="sched-target-row ${isIncluded ? 'is-active' : 'is-disabled'}" data-sched-toggle-idx="${i}">
                <input type="checkbox" style="width:16px;height:16px;accent-color:var(--md-primary);pointer-events:none;flex-shrink:0;" ${isIncluded ? 'checked' : ''} tabindex="-1">
                <span class="sched-row-dot" style="background:${dotColor};"></span>
                <div style="min-width:0;flex:1;">
                    <div style="font-size:12px;font-weight:600;color:var(--md-on-surface);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.name)}</div>
                    <div style="font-size:10.5px;color:var(--md-on-surface-variant);font-family:'Roboto Mono',monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.court)} · ${escapeHtml(t.date)} · ${escapeHtml(slotStr)}</div>
                </div>
                <span style="font-size:10px;font-weight:600;color:${hasErr ? 'var(--contrast-danger)' : (hasWarn ? 'var(--md-on-surface)' : 'var(--contrast-success)')};flex-shrink:0;">${escapeHtml(statusText)}</span>
                <button type="button" class="task-btn" data-sched-edit-idx="${i}" title="수정" style="padding:3px;"><span class="material-symbols-outlined" style="font-size:15px;">edit</span></button>
            </div>`;
        }).join('');
    }
    function renderAgentSwarmConfigUI() {
        [1, 2, 3, 4].forEach(n => {
            ['ag-cnt-', 'swarm-cnt-'].forEach(p => {
                const el = document.getElementById(p + n);
                if (el) {
                    const on = Number(agentSwarmConfig.agentCount) === n;
                    el.classList.toggle('selected', on);
                    el.setAttribute('aria-pressed', String(on));
                }
            });
        });
        [0, 25, 40, 60, 80, 120].forEach(ms => {
            ['ag-stag-', 'swarm-stag-'].forEach(p => {
                const el = document.getElementById(p + ms);
                if (el) {
                    const on = Number(agentSwarmConfig.staggerMs) === ms;
                    el.classList.toggle('selected', on);
                    el.setAttribute('aria-pressed', String(on));
                }
            });
        });
        ['ag-scout-', 'swarm-scout-'].forEach(p => {
            const scOn = document.getElementById(p + 'on');
            const scOff = document.getElementById(p + 'off');
            if (scOn) { scOn.classList.toggle('selected', !!agentSwarmConfig.enableScout); scOn.setAttribute('aria-pressed', String(!!agentSwarmConfig.enableScout)); }
            if (scOff) { scOff.classList.toggle('selected', !agentSwarmConfig.enableScout); scOff.setAttribute('aria-pressed', String(!agentSwarmConfig.enableScout)); }
        });
        if (typeof renderSwarmStrategyUI === 'function') renderSwarmStrategyUI();
        window.syncSettings?.();
        window.syncFolioConsole?.();
    }

    function saveAgentSwarmConfig() {
        try {
            localStorage.setItem('aurora_agent_swarm_config', JSON.stringify(agentSwarmConfig));
            bumpUiStateVersion();
        } catch (_) {}
        if (window.AndroidBridge && window.AndroidBridge.setAgentSwarmConfigNative) {
            try { window.AndroidBridge.setAgentSwarmConfigNative(JSON.stringify(agentSwarmConfig)); } catch (_) {}
        }
        renderAgentSwarmConfigUI();
        syncActiveBackgroundSchedule?.();
    }

    function loadAgentSwarmConfig() {
        try {
            let loaded = null;
            if (window.AndroidBridge && window.AndroidBridge.getAgentSwarmConfigNative) {
                const nativeRaw = window.AndroidBridge.getAgentSwarmConfigNative();
                if (nativeRaw && !localStorage.getItem('aurora_agent_swarm_config')) {
                    loaded = JSON.parse(nativeRaw);
                }
            }
            const localRaw = localStorage.getItem('aurora_agent_swarm_config');
            if (localRaw) loaded = JSON.parse(localRaw);
            if (loaded && typeof loaded === 'object') {
                agentSwarmConfig = {
                    agentCount: Math.max(1, Math.min(4, Number(loaded.agentCount) || 2)),
                    staggerMs: Math.max(0, Math.min(250, Number(loaded.staggerMs ?? 40))),
                    enableScout: loaded.enableScout !== undefined ? !!loaded.enableScout : true
                };
            }
        } catch (_) {}
        saveAgentSwarmConfig();
    }

    function setAgentCount(cnt) {
        agentSwarmConfig.agentCount = Math.max(1, Math.min(4, Number(cnt) || 1));
        saveAgentSwarmConfig();
        appendLog(`[SWARM] 병렬 에이전트 수 설정: ${agentSwarmConfig.agentCount}기`, 'system');
    }

    function setAgentStaggerMs(ms) {
        agentSwarmConfig.staggerMs = Math.max(0, Math.min(250, Number(ms) || 0));
        saveAgentSwarmConfig();
        appendLog(`[SWARM] 분산 발사 시차 설정: ${agentSwarmConfig.staggerMs}ms`, 'system');
    }

    function setAgentScoutEnabled(enabled) {
        agentSwarmConfig.enableScout = !!enabled;
        saveAgentSwarmConfig();
        appendLog(`[SWARM] 정찰 에이전트: ${agentSwarmConfig.enableScout ? 'ON' : 'OFF'}`, 'system');
    }

    window.onAgentSwarmProgress = function(batchId, snapshotJson) {
        try {
            const snap = typeof snapshotJson === 'string' ? JSON.parse(snapshotJson) : snapshotJson;
            const card = document.getElementById('multiAgentLiveCard');
            const grid = document.getElementById('multiAgentLiveGrid');
            const summary = document.getElementById('agentSwarmSummary');
            const phaseBadge = document.getElementById('agentSwarmPhaseBadge');
            const stopBtn = document.getElementById('btnStopSwarm');
            if (!card || !grid) return;

            card.style.display = 'block';
            const isFinished = snap.phase === 'DONE' || snap.phase === 'CANCELLED';
            if (stopBtn) stopBtn.style.display = isFinished ? 'none' : 'inline-flex';

            const phaseMap = {
                PREPARING: '준비중',
                EXECUTING: '병렬 가동중',
                VERIFYING: '실서버 검증중',
                DONE: '완료',
                CANCELLED: '중단됨'
            };
            if (phaseBadge) phaseBadge.textContent = phaseMap[snap.phase] || snap.phase;
            if (summary) {
                summary.textContent = `에이전트 ${(snap.workers || []).length}기 · 완료 ${snap.completedTasks || 0}/${snap.totalTasks || 0}작업 (활성 ${snap.activeWorkers || 0})`;
            }

            const statusStyleMap = {
                RUNNING: 'background:var(--md-surface-container-high);color:var(--md-on-surface);font-weight:700;',
                WON: 'background:rgba(22,101,68,0.16);color:var(--contrast-success);font-weight:700;',
                FALLBACK: 'background:var(--md-surface-container-high);color:var(--md-on-surface);border:1px dashed var(--md-outline);',
                CANCELLED: 'background:var(--md-surface-container-high);color:var(--md-on-surface-variant);',
                FAILED: 'background:rgba(166,29,43,0.14);color:var(--contrast-danger);',
                REJECTED: 'background:rgba(166,29,43,0.18);color:var(--contrast-danger);',
                DONE: 'background:rgba(22,101,68,0.14);color:var(--contrast-success);',
                WAITING: 'background:var(--md-surface-container-high);color:var(--md-on-surface-variant);'
            };
            grid.innerHTML = (snap.workers || []).map(w => {
                const latTxt = w.latencyMs > 0 ? ` · ${w.latencyMs}ms` : '';
                return `<div class="swarm-row">
                    <div class="swarm-row-meta">
                        <div style="font-weight:700;color:var(--md-on-surface);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                            ${escapeHtml(w.role)} · ${escapeHtml(w.accountName)} <span style="opacity:.75;font-weight:500;">(${escapeHtml(w.court)} ${escapeHtml(w.timeSlot)})</span>
                        </div>
                        <div class="swarm-row-msg">${escapeHtml(w.message)}${escapeHtml(latTxt)}</div>
                    </div>
                    <span class="swarm-badge" data-status="${escapeAttr(w.status || 'WAITING')}">${escapeHtml(w.status)}</span>
                </div>`;
            }).join('');
        } catch (_) {}
    };

    window.onMultiAgentBatchCompleted = function(batchId, reportJson) {
        let parsed = null;
        try { parsed = typeof reportJson === 'string' ? JSON.parse(reportJson) : reportJson; } catch (_) {}
        const badge = document.getElementById('agentSwarmPhaseBadge');
        const stopBtn = document.getElementById('btnStopSwarm');
        const summary = document.getElementById('agentSwarmSummary');
        if (badge) badge.textContent = parsed?.cancelled ? '중단됨' : '완료';
        if (stopBtn) stopBtn.style.display = 'none';
        if (summary && parsed) summary.textContent = `완료 ${parsed.successCount || 0}/${parsed.totalTargets || 0}작업 · 실패 ${parsed.failCount || 0}건`;
        const resolver = _pendingSwarmBatches[batchId];
        if (resolver) {
            delete _pendingSwarmBatches[batchId];
            if (_activeSwarmBatchId === batchId) _activeSwarmBatchId = '';
            resolver(parsed);
        }
    };

    function executeBatchViaMultiAgentNative(targets, attempts) {
        const batchId = nextUid('swarm');
        _activeSwarmBatchId = batchId;
        const timeoutMs = Math.max(90000, Number(attempts || 1) * Math.max(1, targets.length) * 4000);
        return new Promise(resolve => {
            const timeout = setTimeout(() => {
                if (_pendingSwarmBatches[batchId]) {
                    delete _pendingSwarmBatches[batchId];
                    if (_activeSwarmBatchId === batchId) _activeSwarmBatchId = '';
                    try { window.AndroidBridge?.cancelMultiAgentBatchNative?.(batchId); } catch (_) {}
                    resolve({
                        totalTargets: targets.length,
                        successCount: 0,
                        failCount: targets.length,
                        confirmedCount: 0,
                        recoveredCount: 0,
                        unconfirmedCount: 0,
                        cancelled: true,
                        items: targets.map(t => ({
                            accountId: t.accountId || '',
                            name: t.name || '작업',
                            userId: t.userId || '',
                            court: t.court || '',
                            date: t.date || '',
                            time1: t.time1 || '',
                            time2: t.time2 || '선택안함',
                            status: 'FAILED',
                            responseMsg: '네이티브 배치 응답 시간 초과'
                        }))
                    });
                }
            }, timeoutMs);
            _pendingSwarmBatches[batchId] = (report) => {
                clearTimeout(timeout);
                resolve(report);
            };
            window.AndroidBridge.runMultiAgentBatchNative(
                batchId,
                JSON.stringify(targets),
                attempts,
                JSON.stringify(agentSwarmConfig)
            );
        });
    }

    if (typeof document !== 'undefined' && !window._tecoFocusScrollBound) {
        window._tecoFocusScrollBound = true;
        document.addEventListener('focusin', (ev) => {
            const t = ev.target;
            if (!t || !t.matches || !t.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select')) return;
            const modalHost = t.closest('.modal-bg.open, .pk-overlay:not([hidden]), #sa-page:not([hidden]), #bd-page:not([hidden])');
            if (!modalHost) return;
            setTimeout(() => {
                try {
                    const isMotionOff = document.documentElement?.classList?.contains('motion-lite');
                    t.scrollIntoView({ block: 'center', behavior: isMotionOff ? 'auto' : 'smooth' });
                } catch (_) {}
            }, 190);
        }, { passive: true });
    }

    function cancelActiveMultiAgentBatch() {
        if (window.AndroidBridge && window.AndroidBridge.cancelMultiAgentBatchNative) {
            const stopped = window.AndroidBridge.cancelMultiAgentBatchNative(_activeSwarmBatchId || '');
            if (stopped) {
                appendLog('[SWARM] 사용자가 멀티 에이전트 병렬 실행 중지를 요청했습니다.', 'system');
                showToast('에이전트 중지 요청', 'stop', '진행 중인 모든 워커가 중단됩니다.', 'warn');
            }
        }
    }
