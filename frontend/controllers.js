    /* ==========================================================================
       UNIFIED UI & INTERACTION CONTROLLERS (Monochrome + Paper Console TECO)
       ========================================================================== */

    /* === 1. Offline SVG Mask Icon System === */
    function initOfflineMaterialIcons() {
        const shapes = {
            dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
            folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
            folder_open: '<path d="M3 18V6a1 1 0 0 1 1-1h6l2 2h7a1 1 0 0 1 1 1v2M3 18l3-8h15l-3 9H4Z"/>',
            calendar_today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
            event_available: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-9 5 2 2 4-4"/>',
            event_note: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 14h10M7 17h7"/>',
            schedule: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
            alarm: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M4 3 2 6m18-3 2 3M7 20l-2 2m12-2 2 2"/>',
            group: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
            account_circle: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M5.5 18a7 7 0 0 1 13 0"/>',
            person_add: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m4-13v6m-3-3h6"/>',
            dns: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6m-6 9h6"/>',
            settings: '<path d="m10 3-1 3-3 1-3-1-1 3 2 2v2l-2 2 1 3 3-1 3 1 1 3h4l1-3 3-1 3 1 1-3-2-2v-2l2-2-1-3-3 1-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
            extension: '<path d="M4 4h6a3 3 0 1 1 4 0h6v6a3 3 0 1 0 0 4v6h-6a3 3 0 1 0-4 0H4v-6a3 3 0 1 0 0-4Z"/>',
            terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/>',
            more_horiz: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
            add: '<path d="M12 5v14M5 12h14"/>',
            close: '<path d="m6 6 12 12M6 18 18 6"/>',
            arrow_back: '<path d="M19 12H5m7-7-7 7 7 7"/>',
            light_mode: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
            dark_mode: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
            bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7Z"/>',
            auto_awesome: '<path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Zm7 0v4m-2-2h4"/>',
            photo_library: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m3 17 5-4 4 3 4-5 5 6"/>',
            shield: '<path d="m12 3 8 3v6c0 5-5 8-8 9-3-1-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
            analytics: '<path d="M4 4v16h16M8 15v-4m5 4V7m5 8v-6"/>',
            speed: '<path d="M4 18a9 9 0 1 1 16 0H4Zm8-4 4-5"/>',
            sports_tennis: '<ellipse cx="14" cy="9" rx="6" ry="7" transform="rotate(40 14 9)"/><path d="m10 14-6 7m7-16 8 7M9 9l7 6m1-12-8 10"/>',
            edit: '<path d="m4 16 11-11 4 4L8 20H4Zm9-9 4 4"/>',
            delete: '<path d="M4 6h16m-10-3h4l1 3M6 6l1 14h10l1-14m-8 4v6m4-6v6"/>',
            download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
            upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 17v4h16v-4"/>',
            sync: '<path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6m-5 4a8 8 0 0 0 14 5l3-3m0 6v-6h-6"/>',
            expand_more: '<path d="m6 9 6 6 6-6"/>',
            unfold_less: '<path d="m7 5 5 5 5-5M7 19l5-5 5 5"/>',
            unfold_more: '<path d="m7 10 5-5 5 5m-10 4 5 5 5-5"/>',
            history: '<path d="M4 11a8 8 0 1 1 2 6M4 4v7h7m1-4v5l3 2"/>',
            check_circle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
            info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
            error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
            play_arrow: '<path d="m8 5 12 7-12 7Z"/>',
            stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
            send: '<path d="m3 3 18 9-18 9 3-9Zm3 9h15"/>',
            key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 9 9m-4-4 3-3m-6 0 3-3"/>',
            tune: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="white"/><circle cx="15" cy="12" r="2" fill="white"/><circle cx="10" cy="18" r="2" fill="white"/>',
            power: '<path d="M12 3v9M6 6a9 9 0 1 0 12 0"/>',
            bedtime: '<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z"/>',
            checklist: '<path d="m3 6 2 2 3-4m2 3h11M3 13l2 2 3-4m2 3h11m-18 5h18"/>',
            done_all: '<path d="m3 12 4 4L17 6m-6 10 10-10"/>',
            content_copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 5V3H4v14h2"/>',
            share: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="m7 11 10-5M7 13l10 5"/>',
            code: '<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
            save: '<path d="M4 3h13l3 3v15H4Z M8 3v6h8V3M8 21v-7h8v7"/>',
            open_in_new: '<path d="M13 3h8v8m0-8-10 10m7 0v8H3V6h8"/>',
            fiber_manual_record: '<circle cx="12" cy="12" r="6" fill="white"/>',
            phone_android: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>',
            inbox: '<path d="m4 4-2 11v5h20v-5L20 4ZM2 15h6l2 2h4l2-2h6"/>',
            apps: '<path d="M5 5h2v2H5zM11 5h2v2h-2zM17 5h2v2h-2zM5 11h2v2H5zM11 11h2v2h-2zM17 11h2v2h-2zM5 17h2v2H5zM11 17h2v2h-2zM17 17h2v2h-2z"/>',
            radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 7-7"/>',
            rocket_launch: '<path d="M9 15c-1-6 3-11 11-12 0 8-5 12-11 12Zm0 0-4 5m5-12-5 1-2 5 6 1m7 0-1 4-5 2-1-6"/>',
            hub: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="20" r="2"/><path d="m6.7 7.3 3.6 3.2M17.3 7.3l-3.6 3.2M12 14.5V18"/>',
            help_outline: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.8 2.1c-.8.5-1.3 1-1.3 1.9"/><path d="M12 16.5h.01"/>',
            lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
            chevron_left: '<path d="m15 6-6 6 6 6"/>',
        chevron_right: '<path d="m9 6 6 6-6 6"/>',
            swap_horiz: '<path d="m16 7 4 4-4 4M20 11H8M8 17l-4-4 4-4M4 13h12"/>'
        };
        const aliases = {
            calendar_month: 'calendar_today', groups: 'group', manage_accounts: 'account_circle',
            how_to_reg: 'group', no_accounts: 'account_circle', person_off: 'account_circle',
            health_and_safety: 'shield', security: 'shield', verified_user: 'shield', verified: 'check_circle',
            key_visualizer: 'key', more_time: 'alarm', timer: 'alarm', history_toggle_off: 'history',
            folder_zip: 'folder', folder_delete: 'folder', create_new_folder: 'folder',
            drive_file_move: 'folder_open', edit_note: 'edit', delete_outline: 'delete', delete_sweep: 'delete',
            sync_alt: 'sync', restart_alt: 'sync', published_with_changes: 'sync',
            playlist_add: 'checklist', power_off: 'power', cancel: 'close',
            schema: 'apps', travel_explore: 'radar', handshake: 'group',
            warning: 'error', check: 'check_circle', warning_amber: 'error',
            hourglass_empty: 'schedule', hourglass_top: 'schedule', refresh: 'sync', badge: 'account_circle'
        };
        const iconMaskCache = new Map();
        function setIcon(el) {
            if (!el || !el.textContent) return;
            const name = el.textContent.trim();
            if (!name || el.dataset.workspaceIcon === name) return;
            let maskVal = iconMaskCache.get(name);
            if (!maskVal) {
                const path = shapes[name] || shapes[aliases[name]] || shapes.info;
                const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';
                maskVal = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
                iconMaskCache.set(name, maskVal);
            }
            el.dataset.workspaceIcon = name;
            el.style.setProperty('--icon-mask', maskVal);
            el.setAttribute('aria-hidden', 'true');
        }
        function scan(root) {
            if (!root || root.nodeType !== 1) return;
            if (root.matches('.material-symbols-outlined')) setIcon(root);
            if (root.querySelectorAll) root.querySelectorAll('.material-symbols-outlined').forEach(setIcon);
        }
        if (document.body) scan(document.body); else scan(document);
        if (typeof MutationObserver !== 'undefined' && document.body) {
            new MutationObserver((records) => {
                for (let i = 0; i < records.length; i++) {
                    const rec = records[i];
                    if (rec.type === 'characterData') {
                        const parentEl = rec.target && rec.target.parentElement;
                        if (parentEl && parentEl.classList && parentEl.classList.contains('material-symbols-outlined')) {
                            setIcon(parentEl);
                        }
                        continue;
                    }
                    const added = rec.addedNodes;
                    for (let j = 0; j < added.length; j++) {
                        if (added[j].nodeType === 1) scan(added[j]);
                    }
                }
            }).observe(document.body, { childList: true, subtree: true, characterData: true });
        }
    }

    /* === 2. Shared Account / Booking Time Parsing Helpers === */
    function hasAccountSession(acc) {
        return !!(acc && (acc.hasSession || (acc.phpsessid && String(acc.phpsessid).trim().length >= 6)));
    }

    function extractResvSlotRanges(courtStr) {
        const raw = String(courtStr || '');
        const ranges = [];
        const stripped = raw.replace(/(\d{1,2}):(\d{2})\s*[–—~-]\s*(\d{1,2}):(\d{2})/g, (_, h1, m1, h2, m2) => {
            const s = Number(h1) + Number(m1) / 60;
            const e = Number(h2) + Number(m2) / 60;
            if (e > s) ranges.push([s, e, `${String(h1).padStart(2,'0')}:${m1}–${String(h2).padStart(2,'0')}:${m2}`]);
            return ' ';
        });
        const tildeRe = /\b(\d{1,2})\s*~\s*(\d{1,2})\b/g;
        let m;
        while ((m = tildeRe.exec(stripped)) !== null) {
            const s = Number(m[1]), e = Number(m[2]);
            if (e > s && s < 24 && e <= 24) {
                ranges.push([s, e, `${String(s).padStart(2,'0')}:00–${String(e).padStart(2,'0')}:00`]);
            }
        }
        return ranges;
    }

    /* === 3. Motion, Settings & Nav Rail Sync === */
    window.tecoAnimateEnter = function (el, cls = 'te-panel-enter', duration = 260) {
        if (!el || !window.isTecoMotionActive?.() || window.isSyncMotionSuppressed?.()) return;
        const classes = ['te-panel-enter', 'te-step-fwd', 'te-step-back', 'te-drawer-enter', 'te-list-fade', 'sl-enter', 'sl-enter-back', 'te-state-pulse', 'te-tap-pop', 'te-chip-pop'];
        clearTimeout(el._teEnterTid);
        el.classList?.remove(...classes);
        void el.offsetWidth;
        el.classList?.add(cls);
        el._teEnterTid = setTimeout(() => {
            el.classList?.remove(cls);
        }, duration);
    };

    window.tecoStaggerList = function (container, selector = ':scope > *') {
        if (!container || typeof container.querySelectorAll !== 'function' || !window.isTecoMotionActive?.() || window.isSyncMotionSuppressed?.()) return;
        if (window._activeExecutionRun) return;
        const items = Array.from(container.querySelectorAll(selector));
        if (!items.length) return;
        clearTimeout(container._teStaggerTid);
        if (items.length > 24) {
            window.tecoAnimateEnter?.(container, 'te-list-fade', 200);
            return;
        }
        const limit = Math.min(items.length, 10);
        for (let i = 0; i < limit; i++) {
            const item = items[i];
            if (!item || !item.classList) continue;
            item.classList.remove('te-stagger-item');
            item.style?.setProperty?.('--te-stagger-i', String(i));
        }
        void container.offsetWidth;
        for (let i = 0; i < limit; i++) {
            items[i]?.classList?.add('te-stagger-item');
        }
        container._teStaggerTid = setTimeout(() => {
            for (let i = 0; i < limit; i++) {
                items[i]?.classList?.remove('te-stagger-item');
            }
        }, 360);
    };

    function initGlobalButtonFeedback() {
        if (typeof document === 'undefined' || document.documentElement?.dataset?.tecoFeedbackBound) return;
        if (document.documentElement?.dataset) document.documentElement.dataset.tecoFeedbackBound = '1';

        const INTERACTIVE_SEL = [
            'button', '[role="button"]', '[role="switch"]', 'summary',
            '.btn', '.chip', '.nav-item', '.fab', '.task-btn', '.icon-btn', '.acc-btn-icon',
            '.pk-trigger', '.pk-row', '.pk-day', '.pk-preset', '.setting-link',
            '.sm-row', '.mg-work-row', '.rv-row', '.rx-row', '.hub-session-row',
            '.bd-row', '.sd-session', '.rs-job', '.rc-item', '.rc-row',
            '.folder-header', '.nx-history', '.nx-config', '.upgrade-condition', '.tw-step-dot'
        ].join(',');

        const isElDisabled = (el) => {
            if (!el) return true;
            if (el.disabled) return true;
            if (el.getAttribute?.('aria-disabled') === 'true') return true;
            return !!el.closest?.('[disabled]');
        };

        const inferFeedbackKind = (el) => {
            if (!el) return 'tap';
            const cls = el.classList;
            const id = String(el.id || '');
            const act = String(el.dataset?.folderAction || el.dataset?.taskAction || '');
            if (cls?.contains('btn-danger') || cls?.contains('confirm-btn-danger') || cls?.contains('acc-btn-delete') || act === 'delete' || id === 'bd-primary') {
                return 'reject';
            }
            if (id === 'schedBtn' || id === 'btnRunAll' || id === 'btnRunSel' || id === 'pk-apply' || id === 'tw-next' || id === 'sa-next' || id === 'sa-apply' ||
                cls?.contains('fab') || cls?.contains('btn-filled') || cls?.contains('mg-primary') || cls?.contains('sl-done') || el.closest?.('.nx-console')) {
                return 'confirm';
            }
            if (el.tagName === 'SUMMARY' || cls?.contains('nav-item') || cls?.contains('chip') || cls?.contains('setting-toggle') ||
                cls?.contains('pk-row') || cls?.contains('pk-day') || cls?.contains('pk-step') || cls?.contains('step-chip') ||
                cls?.contains('tw-step-dot') || cls?.contains('folder-header') || el.getAttribute?.('role') === 'switch' ||
                el.closest?.('.nx-seg,.tx-seg,.mg-metrics,.ax-hub-metrics,.rx-metrics,.eo-policy,.sa-policy,.rs-scenarios,.work-view-grid')) {
                return 'tick';
            }
            return 'tap';
        };

        const isInvertedFill = (el) => {
            if (!el || !el.classList) return false;
            const c = el.classList;
            return c.contains('btn-filled') || c.contains('btn-danger') || c.contains('confirm-btn-danger') ||
                c.contains('mg-primary') || c.contains('pk-apply') || c.contains('fab') || c.contains('sl-done') ||
                el.getAttribute?.('aria-pressed') === 'true' || c.contains('selected');
        };

        let rippleRoot = null;
        const getRippleRoot = () => {
            if (rippleRoot && rippleRoot.isConnected) return rippleRoot;
            if (!document.body) return null;
            rippleRoot = document.getElementById('te-ripple-root');
            if (!rippleRoot) {
                rippleRoot = document.createElement('div');
                rippleRoot.id = 'te-ripple-root';
                rippleRoot.setAttribute('aria-hidden', 'true');
                document.body.appendChild(rippleRoot);
            }
            return rippleRoot;
        };

        const activeRipples = new Set();
        const cancelAllRipples = () => {
            activeRipples.forEach(node => {
                try { node.style.transition = 'opacity 70ms ease-out'; node.style.opacity = '0'; } catch (_) {}
                setTimeout(() => { try { node.remove(); } catch (_) {} }, 80);
            });
            activeRipples.clear();
        };

        const spawnRipple = (el, clientX, clientY) => {
            if (!window.isTecoMotionActive?.() || typeof el.getBoundingClientRect !== 'function') return null;
            const host = getRippleRoot();
            if (!host) return null;
            const rect = el.getBoundingClientRect();
            if (!rect || rect.width < 6 || rect.height < 6) return null;
            const clip = document.createElement('div');
            clip.className = 'te-ripple-clip';
            if (isInvertedFill(el)) clip.dataset.rippleTone = 'inv';
            let br = '10px';
            try {
                if (typeof getComputedStyle === 'function') br = getComputedStyle(el).borderRadius || br;
            } catch (_) {}
            clip.style.left = rect.left + 'px';
            clip.style.top = rect.top + 'px';
            clip.style.width = rect.width + 'px';
            clip.style.height = rect.height + 'px';
            clip.style.borderRadius = br;

            const wave = document.createElement('span');
            wave.className = 'te-ripple-wave';
            const size = Math.max(rect.width, rect.height) * 2.15;
            const rx = (typeof clientX === 'number' && clientX > 0) ? (clientX - rect.left) : rect.width * 0.5;
            const ry = (typeof clientY === 'number' && clientY > 0) ? (clientY - rect.top) : rect.height * 0.5;
            wave.style.left = rx + 'px';
            wave.style.top = ry + 'px';
            wave.style.width = size + 'px';
            wave.style.height = size + 'px';
            clip.appendChild(wave);
            host.appendChild(clip);
            activeRipples.add(clip);

            let cleaned = false;
            const cleanup = () => {
                if (cleaned) return;
                cleaned = true;
                activeRipples.delete(clip);
                try { clip.remove(); } catch (_) {}
            };
            if (typeof wave.animate === 'function') {
                const anim = wave.animate(
                    [
                        { transform: 'translate(-50%, -50%) scale(0.16)', opacity: 0.44 },
                        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }
                    ],
                    { duration: 310, easing: 'cubic-bezier(0.2, 0.7, 0.25, 1)', fill: 'forwards' }
                );
                anim.onfinish = cleanup;
                anim.oncancel = cleanup;
            }
            setTimeout(cleanup, 360);
            return clip;
        };

        let pressed = null;
        const releasePress = (withPop = false) => {
            if (!pressed) return;
            const cur = pressed;
            pressed = null;
            const target = cur.el;
            const finish = () => {
                if (!target) return;
                try { delete target.dataset.tePress; } catch (_) {}
                if (withPop && window.isTecoMotionActive?.() && target.classList) {
                    clearTimeout(target._tePopTid);
                    target.classList.remove('te-tap-pop');
                    void target.offsetWidth;
                    target.classList.add('te-tap-pop');
                    target._tePopTid = setTimeout(() => target.classList?.remove('te-tap-pop'), 230);
                }
            };
            const elapsed = Date.now() - cur.downAt;
            if (withPop && elapsed < 90 && window.isTecoMotionActive?.()) {
                setTimeout(finish, 90 - elapsed);
            } else {
                finish();
            }
        };

        document.addEventListener('pointerdown', (e) => {
            const target = e.target?.closest?.(INTERACTIVE_SEL);
            if (!target || isElDisabled(target)) return;
            if (pressed && pressed.el !== target) releasePress(false);
            if (target.dataset) target.dataset.tePress = '1';
            if (window.isTecoMotionActive?.() && typeof target.getBoundingClientRect === 'function' && target.style?.setProperty) {
                const r = target.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                    target.style.setProperty('--tap-x', Math.round(((e.clientX - r.left) / r.width) * 100) + '%');
                    target.style.setProperty('--tap-y', Math.round(((e.clientY - r.top) / r.height) * 100) + '%');
                }
            }
            const rippleClip = spawnRipple(target, e.clientX, e.clientY);
            pressed = { el: target, x: e.clientX || 0, y: e.clientY || 0, downAt: Date.now(), rippleClip };
            window.tecoHaptic?.(inferFeedbackKind(target));
        }, true);

        document.addEventListener('pointermove', (e) => {
            if (!pressed) return;
            const dx = Math.abs((e.clientX || 0) - pressed.x);
            const dy = Math.abs((e.clientY || 0) - pressed.y);
            if (dx > 10 || dy > 10) {
                if (pressed.rippleClip) {
                    try { pressed.rippleClip.style.opacity = '0'; } catch (_) {}
                }
                releasePress(false);
            }
        }, { capture: true, passive: true });

        document.addEventListener('pointerup', () => {
            releasePress(true);
        }, true);

        document.addEventListener('pointercancel', () => {
            cancelAllRipples();
            releasePress(false);
        }, true);

        document.addEventListener('scroll', () => {
            if (activeRipples.size) cancelAllRipples();
            if (pressed) releasePress(false);
        }, { capture: true, passive: true });

        document.addEventListener('click', (e) => {
            const target = e.target?.closest?.(INTERACTIVE_SEL);
            if (!target || isElDisabled(target)) return;
            if (e.detail === 0) {
                window.tecoHaptic?.(inferFeedbackKind(target));
                spawnRipple(target);
            }
            const isToggleable = target.matches?.('.chip,.pk-row,.pk-day,[aria-pressed],[aria-checked],[role="switch"],.work-view-grid button,.eo-policy button,.sa-policy button,.rs-scenarios button,.mg-metrics button,.ax-hub-metrics button,.rx-metrics button');
            if (isToggleable && window.isTecoMotionActive?.()) {
                setTimeout(() => {
                    if (!target.isConnected) return;
                    clearTimeout(target._teChipTid);
                    target.classList?.remove('te-chip-pop');
                    void target.offsetWidth;
                    target.classList?.add('te-chip-pop');
                    target._teChipTid = setTimeout(() => target.classList?.remove('te-chip-pop'), 240);
                }, 0);
            }
        }, true);

        document.addEventListener('change', (e) => {
            const cb = e.target;
            if (!cb || cb.type !== 'checkbox') return;
            window.tecoHaptic?.('tick');
            if (window.isTecoMotionActive?.() && cb.classList) {
                clearTimeout(cb._teCheckTid);
                cb.classList.remove('te-check-pop');
                void cb.offsetWidth;
                cb.classList.add('te-check-pop');
                cb._teCheckTid = setTimeout(() => cb.classList?.remove('te-check-pop'), 230);
            }
        }, true);
    }

    function initSmoothDetails() {
        if (typeof document === 'undefined' || document.documentElement?.dataset?.tecoDetailsBound) return;
        if (document.documentElement?.dataset) document.documentElement.dataset.tecoDetailsBound = '1';
        document.addEventListener('click', (e) => {
            const summary = e.target?.closest?.('details > summary');
            if (!summary || !window.isTecoMotionActive?.()) return;
            if (e.target.closest('button, a, input, select')) return;
            const details = summary.parentElement;
            if (!details || typeof details.animate !== 'function') return;
            e.preventDefault();
            if (details._teAnim) {
                try { details._teAnim.cancel(); } catch (_) {}
                details._teAnim = null;
            }
            const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
            if (details.open) {
                const startH = details.offsetHeight;
                details.open = false;
                const endH = details.offsetHeight;
                if (startH <= endH) return;
                details.open = true;
                details.style.overflow = 'hidden';
                details.style.height = startH + 'px';
                const anim = details.animate(
                    { height: [startH + 'px', endH + 'px'] },
                    { duration: 210, easing: ease }
                );
                details._teAnim = anim;
                anim.onfinish = () => {
                    details._teAnim = null;
                    details.open = false;
                    details.style.height = '';
                    details.style.overflow = '';
                };
                anim.oncancel = () => {
                    details._teAnim = null;
                    details.style.height = '';
                    details.style.overflow = '';
                };
            } else {
                const startH = details.offsetHeight;
                details.style.overflow = 'hidden';
                details.open = true;
                const endH = details.offsetHeight;
                if (endH <= startH) {
                    details.style.overflow = '';
                    return;
                }
                const anim = details.animate(
                    { height: [startH + 'px', endH + 'px'] },
                    { duration: 240, easing: ease }
                );
                details._teAnim = anim;
                anim.onfinish = () => {
                    details._teAnim = null;
                    details.style.height = '';
                    details.style.overflow = '';
                };
                anim.oncancel = () => {
                    details._teAnim = null;
                    details.style.height = '';
                    details.style.overflow = '';
                };
            }
        }, true);
    }

    function initNavMotionIndicator() {
        const nav = document.querySelector('.bnav');
        if (!nav) return;
        let rail = nav.querySelector('.nav-motion-indicator');
        if (!rail) {
            rail = document.createElement('div');
            rail.className = 'nav-motion-indicator';
            rail.setAttribute('aria-hidden', 'true');
            nav.appendChild(rail);
        }
        const tabs = ['sched', 'dash', 'accounts', 'tasks', 'resv', 'settings', 'plugins', 'logs'];
        let prevIdx = -1;
        window.syncNavMotionIndicator = function () {
            const activeTab = document.querySelector('.tab.active');
            if (!activeTab) return;
            const tabKey = activeTab.id.slice(4);
            const idx = tabs.indexOf(tabKey);
            const prev = prevIdx;
            const idxChanged = idx !== prevIdx;
            if (idxChanged) {
                activeTab.style.setProperty('--motion-direction', (prevIdx >= 0 && idx < prevIdx) ? '-16px' : '16px');
                prevIdx = idx;
            }
            document.querySelectorAll('.bnav [data-up-tab]').forEach(b => {
                const on = b.dataset.upTab === tabKey;
                b.classList.toggle('active', on);
                b.setAttribute('aria-current', on ? 'page' : 'false');
            });
            document.querySelectorAll('.bnav .nav-item:not([data-up-tab])').forEach(b => {
                b.setAttribute('aria-current', b.classList.contains('active') ? 'page' : 'false');
            });
            const btn = nav.querySelector('.nav-item.active');
            if (btn && btn.offsetWidth > 0) {
                const shouldSnap = prev < 0 || !idxChanged;
                if (shouldSnap) {
                    rail.style.setProperty('transition', 'none', 'important');
                }
                rail.style.opacity = '1';
                rail.style.width = btn.offsetWidth + 'px';
                rail.style.transform = 'translateX(' + btn.offsetLeft + 'px)';
                if (shouldSnap) {
                    void rail.offsetWidth;
                    rail.style.removeProperty('transition');
                }
            } else {
                rail.style.setProperty('transition', 'none', 'important');
                rail.style.opacity = '0';
                void rail.offsetWidth;
                rail.style.removeProperty('transition');
            }
        };
        window.addEventListener('resize', window.syncNavMotionIndicator);
        if (typeof ResizeObserver === 'function') {
            try {
                new ResizeObserver(() => window.syncNavMotionIndicator()).observe(nav);
            } catch (_) {}
        }
        window.syncNavMotionIndicator();
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => window.syncNavMotionIndicator());
        }
    }

    let _settingsCur = 'display';
    function settingsView(v) {
        const order = ['display', 'engine', 'data'];
        if (!order.includes(v)) v = 'display';
        const prevI = order.indexOf(_settingsCur);
        const nextI = order.indexOf(v);
        _settingsCur = v;
        order.forEach(k => {
            const el = document.getElementById('settings-' + k);
            if (el) el.hidden = k !== v;
            const btn = document.querySelector(`[data-settings="${k}"]`);
            if (btn) btn.classList.toggle('selected', k === v);
        });
        if (prevI !== nextI) {
            window.tecoAnimateEnter?.(document.getElementById('settings-' + v), nextI < prevI ? 'te-step-back' : 'te-step-fwd', 250);
        }
        syncSettings();
    }

    function syncSettings() {
        const set = (id, val) => { const el = document.getElementById(id); if (el) el.setAttribute('aria-checked', String(!!val)); };
        set('theme-toggle', document.documentElement?.classList?.contains('dark'));
        set('motion-toggle', localStorage.getItem('aurora_motion_emphasis') !== 'off');
        set('bg-toggle', isBgEnabled);
        set('clock-sync-toggle', serverConfig.clockSyncEnabled !== false);
        const selRetry = document.getElementById('setting-retry');
        if (selRetry) selRetry.value = String(retryCount);
        const sumEl = document.getElementById('settings-swarm-summary');
        if (sumEl) sumEl.textContent = `에이전트 ×${agentSwarmConfig.agentCount} · 시차 ${agentSwarmConfig.staggerMs}ms · 정찰 ${agentSwarmConfig.enableScout ? 'ON' : 'OFF'}`;
        const skewDesc = document.getElementById('settings-skew-desc');
        if (skewDesc) {
            if (!serverConfig.clockSyncEnabled) skewDesc.textContent = '서버 시계 보정 비활성 (기기 시계 기준)';
            else if (serverConfig.lastLatencyMs > 0) skewDesc.textContent = `서버 오차 ${serverConfig.clockSkewMs >= 0 ? '+' : ''}${serverConfig.clockSkewMs}ms (±${serverConfig.clockUncertaintyMs}ms) 적용 중`;
            else skewDesc.textContent = '핑/예열 시 서버 HTTP Date 오차 자동 반영';
        }
        window.syncAppUpdateUI?.();
        window.syncPermissionStatusUI?.();
    }

    function toggleMotionMode() {
        const off = localStorage.getItem('aurora_motion_emphasis') !== 'off';
        localStorage.setItem('aurora_motion_emphasis', off ? 'off' : 'on');
        document.documentElement?.classList?.toggle('motion-lite', off);
        syncSettings();
    }

    /* === 4. Execution Busy State & Unified Hub Collector === */
    function isExecutionBusy() {
        let nativeBusy = false;
        try {
            nativeBusy = !!(window.AndroidBridge && window.AndroidBridge.isAnyExecutionActiveNative && window.AndroidBridge.isAnyExecutionActiveNative());
        } catch (_) {}
        return !!(nativeBusy || isTimerWaiting || window._activeExecutionRun || window._isExecutingBatch || (document.getElementById('sched-status')?.textContent || '').includes('전송 중'));
    }

    function getExecutionSessionRows() {
        const all = getUniqueBaseAccounts();
        const active = !!isTimerWaiting && !!scheduledTargetTime;
        // Build O(N) task indices matching exact priority rules:
        // 1) (a.id && t.accountId), 2) (a.userId && t.userId), 3) (a.name && t.name)
        const byAccId = new Map();
        const noAccIdByUid = new Map();
        const bareByName = new Map();
        const hasAnyBlankAccountId = all.some(a => !a.id);
        const taskEntries = accountsData.map((t, j) => ({ t, j }));
        for (let idx = 0; idx < taskEntries.length; idx++) {
            const x = taskEntries[idx];
            const t = x.t;
            if (t.accountId) {
                let b = byAccId.get(t.accountId);
                if (!b) { b = []; byAccId.set(t.accountId, b); }
                b.push(x);
            } else if (t.userId) {
                let b = noAccIdByUid.get(t.userId);
                if (!b) { b = []; noAccIdByUid.set(t.userId, b); }
                b.push(x);
            } else if (t.name) {
                let b = bareByName.get(t.name);
                if (!b) { b = []; bareByName.set(t.name, b); }
                b.push(x);
            }
        }
        return all.map((a, i) => {
            const accKey = getAccountStableKey(a);
            let tasks;
            if (!hasAnyBlankAccountId && a.id) {
                const b1 = byAccId.get(a.id);
                const b2 = a.userId ? noAccIdByUid.get(a.userId) : null;
                const b3 = (!a.userId && a.name) ? bareByName.get(a.name) : null;
                if (!b2 && !b3) {
                    tasks = b1 ? b1.slice() : [];
                } else {
                    tasks = [];
                    if (b1) tasks.push(...b1);
                    if (b2) tasks.push(...b2);
                    if (b3) tasks.push(...b3);
                    if (b1 && (b2 || b3)) tasks.sort((p, q) => p.j - q.j);
                }
            } else {
                tasks = taskEntries.filter(x => {
                    if (a.id && x.t.accountId) return a.id === x.t.accountId;
                    if (a.userId && x.t.userId) return a.userId === x.t.userId;
                    return !!a.name && a.name === x.t.name;
                });
            }
            const targets = tasks.filter(x => schedTarget === 'all' || x.t.enabled !== false);
            const auth = String(liveSessionStatusStore[accKey] || (a.userId && liveSessionStatusStore[a.userId]) || a.sessionStatus || (hasAccountSession(a) ? 'VALID' : 'UNKNOWN')).toUpperCase();
            const uidKey = a.userId ? 'uid_' + String(a.userId).trim().toLowerCase() : '';
            const hasHistKey = Array.isArray(realtimeReservationsStore[accKey]) ? realtimeReservationsStore[accKey]
                : (uidKey && Array.isArray(realtimeReservationsStore[uidKey]) ? realtimeReservationsStore[uidKey]
                : (a.userId && Array.isArray(realtimeReservationsStore[a.userId]) ? realtimeReservationsStore[a.userId]
                : (isAccountNameUniqueInList(a.name) && Array.isArray(realtimeReservationsStore[a.name]) ? realtimeReservationsStore[a.name] : null)));
            const history = Array.isArray(hasHistKey) ? hasHistKey : null;
            const booked = history !== null && hasActiveReservation(a);
            const resv = history === null ? '미조회' : booked ? '예약중' : getAccountReservationStatus(a) === 'recent' ? '최근 이력' : '확보 없음';
            const validAuth = auth === 'VALID' || (auth === 'UNKNOWN' && hasAccountSession(a));
            const prepared = validAuth && targets.length > 0 && targets.every(x =>
                (hasAccountSession(a) || hasAccountSession(x.t)) && x.t.date && x.t.court && x.t.time1 && x.t.time1 !== '선택안함'
            );
            const hasWarn = targets.length > 0 && (
                auth === 'EXPIRED' ||
                (!hasAccountSession(a) && !a.userId) ||
                !prepared ||
                targets.some(x => typeof window.txInspect === 'function' && window.txInspect(x.t).reason)
            );
            const waiting = active && targets.length > 0 && !hasWarn;
            const macro = hasWarn ? '점검 필요' : waiting ? '대기 대상' : !tasks.length ? '작업 없음' : !targets.length ? '선택 제외' : prepared ? '준비 가능' : '점검 필요';
            return { a, i, accKey, tasks, targets, auth, history, resv, prepared, waiting, check: hasWarn, macro };
        });
    }
    window.getExecutionSessionRows = getExecutionSessionRows;

    /* === 5. Hub Dashboard Controller === */
    (function () {
        const $ = id => document.getElementById(id);
        const put = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = String(v); };
        let filter = 'all', view = 'sessions', signature = '', rows = [], detailIndex = -1, targetStamp = 0, initialSpan = 0;

        window.hubFilter = function (f) {
            filter = f;
            if ($('hub-filter')) $('hub-filter').value = f;
            document.querySelectorAll('#ax-hub-counts button').forEach((b, i) => {
                b.setAttribute('aria-pressed', String(['all', 'ready', 'waiting', 'check'][i] === f));
            });
            hubView('sessions');
            signature = '';
            refreshHub(true);
        };

        window.hubView = function (v) {
            const order = ['sessions', 'overview', 'tools'];
            const prevI = order.indexOf(view);
            const nextI = order.indexOf(v);
            view = v;
            order.forEach(k => {
                const p = $('hub-' + k); if (p) p.hidden = k !== v;
                const t = $('hub-' + k + '-tab'); if (t) t.classList.toggle('selected', k === v);
            });
            if ($('ax-hub-counts')) $('ax-hub-counts').hidden = v !== 'sessions';
            if (v === 'overview') renderDashboard();
            if (prevI !== nextI) {
                window.tecoAnimateEnter?.($('hub-' + v), nextI < prevI ? 'te-step-back' : 'te-step-fwd', 250);
            }
        };

        window.hubPage = function () {};

        window.refreshHub = function (animate = false) {
            rows = getExecutionSessionRows();
            const active = !!isTimerWaiting && !!scheduledTargetTime;
            const processing = !!window._activeExecutionRun || ($('sched-status')?.textContent || '').includes('전송 중');
            const targetList = resolveSchedulerTargets();
            const n = targetList.length;

            put('hub-state', active ? '예약 스케줄러 대기 중' : processing ? '예약 요청 처리 중' : '스케줄러 대기 전');
            if ($('hub-dot')) $('hub-dot').dataset.active = String(active || processing);
            put('hub-time-label', active ? '실행까지 남은 시간' : '목표 실행 시각');
            put('hub-time', active ? ($('countdown')?.textContent || '--:--:--') : ($('targetTime')?.value || '--:--:--'));
            put('hub-desc', (active ? new Date(scheduledTargetTime).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' · ' : '') + `대상 ${n}건 · 스웜 ×${agentSwarmConfig.agentCount} · ${retryCount}회`);

            if (active && $('hub-arc')) {
                if (targetStamp !== scheduledTargetTime) { targetStamp = scheduledTargetTime; initialSpan = Math.max(1, scheduledTargetTime - Date.now()); }
                const fraction = Math.max(0, Math.min(1, 1 - (scheduledTargetTime - Date.now()) / initialSpan));
                $('hub-arc').style.strokeDashoffset = String(151 * (1 - fraction));
            } else if ($('hub-arc')) {
                targetStamp = 0;
                $('hub-arc').style.strokeDashoffset = '151';
            }

            put('hub-total', rows.length);
            put('hub-ready', rows.filter(r => r.prepared && !r.waiting && !r.check).length);
            put('hub-waiting', rows.filter(r => r.waiting).length);
            put('hub-check', rows.filter(r => r.check).length);

            const filtered = rows.filter(r =>
                filter === 'all' ||
                (filter === 'ready' && r.prepared && !r.waiting && !r.check) ||
                (filter === 'waiting' && r.waiting) ||
                (filter === 'check' && r.check)
            );
            put('hub-list-count', filtered.length + '개');

            const markup = filtered.map(r => {
                const authLabel = r.auth === 'VALID' ? '인증 정상' : r.auth === 'EXPIRED' ? '세션 만료' : hasAccountSession(r.a) ? '세션 보관됨' : '인증 미확인';
                const histLabel = r.history === null ? '미조회' : `${r.history.length}건 기록`;
                return `<button type="button" class="hub-session-row" ${window.tecoSessionProgress?.attrs(r.accKey) || `data-sess-key="${escapeAttr(r.accKey)}"`} onclick="openHubDetail(${r.i})">` +
                    `<span><strong>${escapeHtml(r.a.name || '이름 없는 세션')}</strong><small>${escapeHtml(authLabel)} · ${r.tasks.length}건</small></span>` +
                    `<span><strong class="hub-status">${escapeHtml(r.resv)}</strong><small>${escapeHtml(histLabel)}</small></span>` +
                    `<span><strong class="hub-status ${r.check ? 'warn' : r.waiting ? 'wait' : ''}">${escapeHtml(r.macro)}</strong><small>${r.targets.length}건 대상 ›</small></span>` +
                    `</button>`;
            }).join('');

            const html = markup || `<div class="hub-empty">${rows.length ? '해당 상태의 세션이 없습니다.' : '등록된 세션이 없습니다.<button type="button" class="btn btn-tonal" onclick="switchTab(\'accounts\')">세션 등록</button>'}</div>`;
            if ($('hub-session-list') && signature !== html) {
                $('hub-session-list').innerHTML = html;
                signature = html;
                rows.forEach(r => window.tecoSessionProgress?.sync(r.accKey));
                if (animate && !window.isSyncMotionSuppressed?.()) {
                    window.tecoStaggerList?.($('hub-session-list'), '.hub-session-row');
                }
            }
            if (view === 'overview') {
                put('hub-unknown-resv', rows.filter(r => r.history === null).length);
            }
        };

        window.closeHubDetail = function () {
            const m = $('hubDetailModal');
            if (!m) return;
            detailIndex = -1;
            window._safeModalClose(m, 200);
        };

        window.openHubDetail = function (i) {
            rows = getExecutionSessionRows();
            const r = rows[i];
            if (!r) return;
            detailIndex = i;
            put('hub-detail-title', r.a.name || '세션 상세');
            const authTxt = r.auth === 'VALID' ? '정상 (200 OK)' : r.auth === 'EXPIRED' ? '만료됨' : hasAccountSession(r.a) ? 'Keystore 보관됨' : '미확인';
            const grid = [['인증 상태', authTxt], ['예약 조회', r.resv], ['연결 작업', r.tasks.length + '건'], ['실행 상태', r.macro]];
            const h = '<div class="hub-detail-grid">' + grid.map(x => `<div><small>${escapeHtml(x[0])}</small><strong>${escapeHtml(x[1])}</strong></div>`).join('') + '</div>' +
                `<h4 class="hub-detail-heading">연결된 예약 작업 · ${r.tasks.length}건</h4><div class="hub-detail-scroll">` +
                (r.tasks.length ? r.tasks.map(x => `<div class="hub-detail-item"><strong>${escapeHtml(x.t.court || '코트 미지정')} · ${escapeHtml(x.t.date || '날짜 미설정')}</strong><br><small>${escapeHtml([x.t.time1, x.t.time2].filter(Boolean).join(' / '))} · ${escapeHtml(x.t.folder || '기본 그룹')} · ${r.targets.includes(x) ? '실행 대상' : '제외'} · ${escapeHtml(x.t.lastRun || '실행 기록 없음')}</small></div>`).join('') : '<div class="hub-detail-item">연결 작업 없음</div>') +
                `</div><h4 class="hub-detail-heading">실서버 예약 내역</h4><div class="hub-detail-scroll">` +
                (r.history === null ? '<div class="hub-detail-item">조회 기록 없음</div>' : r.history.length ? r.history.map(x => `<div class="hub-detail-item">${escapeHtml(x.date || '날짜 미확인')} · ${escapeHtml(x.courtStr || x.court || '')}<br><small>${escapeHtml(x.status || '상태 미확인')}</small></div>`).join('') : '<div class="hub-detail-item">확정된 예약 없음</div>') +
                `</div><div class="hub-detail-actions"><button type="button" class="btn btn-filled" onclick="hubInspectReservation()">실서버 예약 조회</button><button type="button" class="btn btn-tonal" onclick="closeHubDetail();switchTab('accounts')">세션 관리</button></div>`;
            if ($('hub-detail-body')) $('hub-detail-body').innerHTML = h;
            window._safeModalOpen($('hubDetailModal'));
        };

        window.hubInspectReservation = function () {
            const r = rows[detailIndex];
            if (!r) return;
            const idx = getResvAccounts().findIndex(a => getAccountStableKey(a) === r.accKey || (r.a.userId && a.userId === r.a.userId));
            closeHubDetail();
            if (idx >= 0) inspectAccountReservation(idx);
            else switchTab('resv');
        };
    })();

    /* === 6. Session Manager (SM) UI Controller === */
    (function () {
        const $ = id => document.getElementById(id);
        let priority = true, detail = null, lastSig = '';

        function smAuthState(a) {
            if (a && (a.vaultDecryptError || a.sessionStatus === 'DECRYPT_ERROR')) return 'DECRYPT_ERROR';
            const accKey = getAccountStableKey(a);
            const s = String(liveSessionStatusStore[accKey] || (a.userId && liveSessionStatusStore[a.userId]) || a.sessionStatus || (hasAccountSession(a) ? 'VALID' : 'UNKNOWN')).toUpperCase();
            if (s === 'EXPIRED') return 'EXPIRED';
            if (s === 'VALID' && hasAccountSession(a)) return 'VALID';
            return hasAccountSession(a) ? 'VALID' : 'UNKNOWN';
        }
        function smLabel(s) { return s === 'VALID' ? '정상' : s === 'EXPIRED' ? '만료' : s === 'DECRYPT_ERROR' ? '복구 필요' : '미확인'; }
        function smTasks(a) {
            return accountsData.filter(t =>
                (a.id && t.accountId === a.id) || (a.userId && t.userId === a.userId) || (!t.accountId && t.name === a.name)
            );
        }
        function smBookedCount(a) {
            const list = getAccountRealtimeReservationHistory(a);
            const accKey = getAccountStableKey(a);
            const raw = realtimeReservationsStore[accKey] || (a.userId && realtimeReservationsStore[a.userId]) || (isAccountNameUniqueInList(a.name) ? realtimeReservationsStore[a.name] : null);
            if (!Array.isArray(raw)) return null;
            return list.filter(r => !isReservationCancelled(r) && (r.status === '예약중' || r.status === '예약완료' || r.status === '예약확정' || !!r.deleteUrl)).length;
        }

        window.renderRegisteredAccounts = function (force = false) {
            const box = $('registeredAccountsList');
            if (!box) return;
            // Index tasks by account once in O(N) instead of O(M * N) per account
            const taskCountByAccId = new Map();
            const taskCountByUid = new Map();
            const taskCountNoIdByName = new Map();
            for (let ti = 0; ti < accountsData.length; ti++) {
                const t = accountsData[ti];
                if (t.accountId) taskCountByAccId.set(t.accountId, (taskCountByAccId.get(t.accountId) || 0) + 1);
                if (t.userId) taskCountByUid.set(t.userId, (taskCountByUid.get(t.userId) || 0) + 1);
                if (!t.accountId && t.name) taskCountNoIdByName.set(t.name, (taskCountNoIdByName.get(t.name) || 0) + 1);
            }
            const statCounts = { VALID: 0, EXPIRED: 0, UNKNOWN: 0, DECRYPT_ERROR: 0 };
            const all = registeredAccounts.map((a, i) => {
                if (!a.id) a.id = nextUid(`acc${i}`);
                refreshNativeVaultStatus(a.id, a);
                const s = smAuthState(a);
                statCounts[s] = (statCounts[s] || 0) + 1;
                const linkedCount = (a.id && taskCountByAccId.get(a.id)) || (a.userId && taskCountByUid.get(a.userId)) || (a.name && taskCountNoIdByName.get(a.name)) || 0;
                return { a, i, s, t: linkedCount, r: smBookedCount(a) };
            });

            const filterVal = $('sm-filter')?.value || 'all';
            const q = ($('sm-search')?.value || '').trim().toLowerCase();

            const putNum = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = String(v); };
            putNum('acc-stat-total', all.length);
            putNum('acc-stat-valid', statCounts.VALID);
            putNum('sm-expired', statCounts.EXPIRED + statCounts.DECRYPT_ERROR);
            putNum('sm-unknown', statCounts.UNKNOWN);
            putNum('acc-stat-expired', statCounts.EXPIRED + statCounts.UNKNOWN + statCounts.DECRYPT_ERROR);

            document.querySelectorAll('#tab-accounts .mg-metrics button').forEach((b, i) => {
                const pressed = String(['all', 'VALID', 'EXPIRED', 'UNKNOWN'][i] === filterVal);
                if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
            });

            const rows = all.filter(x =>
                (filterVal === 'all' || x.s === filterVal || (filterVal === 'EXPIRED' && x.s === 'DECRYPT_ERROR')) &&
                (!q || String((x.a.name || '') + ' ' + (x.a.userId || '')).toLowerCase().includes(q))
            );
            const order = { DECRYPT_ERROR: 0, EXPIRED: 1, UNKNOWN: 2, VALID: 3 };
            rows.sort((a, b) => priority ? (order[a.s] - order[b.s] || a.i - b.i) : String(a.a.name || '').localeCompare(String(b.a.name || ''), 'ko'));

            putNum('sm-count', rows.length + '개');
            if ($('sm-sort')) {
                const sortLbl = priority ? '점검 우선 ↕' : '이름순 ↕';
                if ($('sm-sort').textContent !== sortLbl) $('sm-sort').textContent = sortLbl;
            }

            const html = rows.map(x => {
                const rowKey = getAccountStableKey(x.a);
                return `<button type="button" class="sm-row sm-columns" data-sess-key="${escapeAttr(rowKey)}" onclick="smOpen(${x.i})">` +
                `<span class="sm-index">${String(x.i + 1).padStart(2, '0')}</span>` +
                `<span><b>${escapeHtml(x.a.name || '이름 없음')}</b><small>${escapeHtml(x.a.userId || 'ID 미등록')}</small></span>` +
                `<span class="sm-counts"><b>${x.t}건</b><small>${x.r === null ? '미조회' : x.r + '건 예약'}</small></span>` +
                `<span class="sm-state ${x.s.toLowerCase()}">${smLabel(x.s)}</span>` +
                `<span>›</span></button>`;
            }).join('') || '<div class="rv-empty"><b>표시할 세션 없음</b>상단 + 등록 버튼으로 계정을 추가하거나 필터를 조정하세요.</div>';

            if (html !== lastSig || !box.innerHTML) {
                box.innerHTML = html;
                lastSig = html;
                rows.forEach(x => window.tecoSessionProgress?.sync(getAccountStableKey(x.a)));
                if (force === 'animate' && !window.isSyncMotionSuppressed?.()) {
                    window.tecoStaggerList?.(box, '.sm-row');
                }
            } else if (force === 'animate' && !window.isSyncMotionSuppressed?.()) {
                window.tecoStaggerList?.(box, '.sm-row');
            }
        };

        window.smFilter = function (v) { if ($('sm-filter')) $('sm-filter').value = v; renderRegisteredAccounts('animate'); };
        window.smQuery = function () { renderRegisteredAccounts(false); };
        window.smSort = function () { priority = !priority; renderRegisteredAccounts('animate'); };
        window.smPage = function () {};

        window.smOpen = function (i) {
            const a = registeredAccounts[i];
            if (!a) return;
            refreshNativeVaultStatus(a.id || getAccountStableKey(a), a);
            detail = { i, id: a.id, userId: a.userId };
            const s = smAuthState(a), ts = smTasks(a), n = smBookedCount(a);
            if ($('sm-detail-name')) $('sm-detail-name').textContent = a.name || '이름 없음';
            if ($('sm-detail-id')) $('sm-detail-id').textContent = a.userId || 'ID 미등록';
            if ($('sm-detail-state')) {
                $('sm-detail-state').textContent = smLabel(s);
                $('sm-detail-state').className = 'rv-state ' + (s === 'VALID' ? 'active' : '');
            }
            const phpDesc = s === 'DECRYPT_ERROR' ? (a.vaultDecryptDetail || 'Keystore 복호화 오류') : (a.maskedSession ? `${a.maskedSession} (Keystore)` : hasAccountSession(a) ? 'Keystore 암호화 보관' : '미등록');
            const hasUniq = a.hasUniqid !== undefined ? !!a.hasUniqid : !!(a.uniqid && String(a.uniqid).trim());
            const uniqDesc = s === 'DECRYPT_ERROR' ? '복호화 오류' : (hasUniq ? 'Keystore 페어링됨' : (hasAccountSession(a) ? '미확인 / 일부 미저장' : '미등록'));
            const pwDesc = a.userId && (a.hasPassword || a.userPw) ? '볼트 저장됨 (자동 갱신)' : '미등록';
            if ($('sm-detail-recover')) $('sm-detail-recover').hidden = s !== 'DECRYPT_ERROR';
            if ($('sm-detail-grid')) {
                $('sm-detail-grid').innerHTML = [
                    ['인증 상태', smLabel(s)], ['연결 작업', ts.length + '건'],
                    ['예약 현황', n === null ? '미조회' : n + '건'], ['세션 토큰', phpDesc],
                    ['고유 식별자', uniqDesc], ['자동 로그인', pwDesc]
                ].map(x => `<div><span>${escapeHtml(x[0])}</span><b>${escapeHtml(x[1])}</b></div>`).join('');
            }
            if ($('sm-detail-tasks')) {
                $('sm-detail-tasks').innerHTML = ts.map(t =>
                    `<button type="button" class="mg-linked flow-linked-btn" onclick="smClose();openWorkDetail(${accountsData.indexOf(t)})">` +
                    `<span>${escapeHtml(t.name || '작업')}</span><small>${escapeHtml((t.date || '') + ' · ' + (t.court || ''))} ›</small></button>`
                ).join('') || '<div class="rv-empty">연결 작업 없음</div>';
            }
            window._safeModalOpen($('smDetailModal'));
        };

        window.smClose = function () {
            const m = $('smDetailModal');
            if (!m) return;
            detail = null;
            window._safeModalClose(m, 200);
        };

        function currentIdx() {
            if (!detail) return -1;
            return registeredAccounts.findIndex(a => detail.id ? a.id === detail.id : a.userId === detail.userId);
        }

        window.smTasks = function () {
            const i = currentIdx();
            if (i < 0) return;
            const a = registeredAccounts[i];
            smClose();
            switchTab('tasks');
            workView('list');
            if ($('work-search')) $('work-search').value = a.userId || a.name || '';
            if ($('work-court-filter')) $('work-court-filter').value = 'all';
            if ($('work-state-filter')) $('work-state-filter').value = 'all';
            workFilter();
        };

        window.smAction = function (action) {
            const i = currentIdx();
            if (i < 0) return;
            smClose();
            if (action === 'resv') inspectAccountReservation(i);
            else if (action === 'recover') window.recoverAccountVaultSecret?.(registeredAccounts[i]?.id || getAccountStableKey(registeredAccounts[i]));
            else if (action === 'edit') openAccountProfileModal(i);
            else if (action === 'refresh') triggerAccountSessionRefresh(i);
            else if (action === 'export') exportAccounts(i);
            else if (action === 'delete') deleteAccountProfile(i);
        };
    })();

    /* === 7. Work Queue & 7-View Controller === */
    (function () {
        const $ = id => document.getElementById(id);
        const _numCollator = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator(undefined, { numeric: true }) : null;
        let reverseWork = false;
        let view = localStorage.getItem('teco_work_view') || 'list';
        if (!['list', 'cards', 'timeline', 'courts', 'folders', 'calendar', 'matrix'].includes(view)) view = 'list';
        let week = '', day = '', matrixDay = '', matrixSlot = '', matrixCourt = '', detail = -1, sig = '';
        const put = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = String(v); };

        function collect() {
            const sessionRows = getExecutionSessionRows();
            const taskSessionMap = new Map();
            for (let si = 0; si < sessionRows.length; si++) {
                const row = sessionRows[si];
                for (let ti = 0; ti < row.tasks.length; ti++) {
                    const taskObj = row.tasks[ti].t;
                    if (!taskSessionMap.has(taskObj)) taskSessionMap.set(taskObj, row);
                }
            }
            const timerActive = !!isTimerWaiting;
            const inspectFn = typeof window.txInspect === 'function' ? window.txInspect : null;
            return accountsData.map((t, i) => {
                const selected = t.enabled !== false;
                const target = schedTarget === 'all' || selected;
                const session = taskSessionMap.get(t);
                let state;
                if (!target) state = ['제외', ''];
                else {
                    const w = inspectFn ? inspectFn(t).reason : '';
                    if (!session || session.check || w) state = ['점검 필요', ''];
                    else if (timerActive) state = ['대기 범위', 'waiting'];
                    else state = ['준비 가능', 'target'];
                }
                return { t, i, selected, target, session, state };
            });
        }

        function rowState(r) {
            const execSt = window.TecoTaskStateMachine ? window.TecoTaskStateMachine.normalizeState(r.t.execState) : 'REGISTERED';
            if (execSt && execSt !== 'REGISTERED') {
                const meta = window.TecoTaskStateMachine.getMeta(execSt);
                const kind = (execSt === 'QUEUED' || execSt === 'PREPARING' || execSt === 'VALIDATING' || execSt === 'RUNNING' || execSt === 'VERIFYING_RESULT')
                    ? 'waiting'
                    : (execSt === 'SUCCEEDED' ? 'target' : (execSt === 'UNVERIFIED' ? 'warn' : (execSt === 'CANCELLED' ? '' : 'danger')));
                return [meta.label, kind];
            }
            if (r.state) return r.state;
            if (!r.target) return ['제외', ''];
            const w = window.txInspect ? window.txInspect(r.t).reason : '';
            if (!r.session || r.session.check || w) return ['점검 필요', ''];
            if (isTimerWaiting) return ['대기 범위', 'waiting'];
            return ['준비 가능', 'target'];
        }

        function slotStr(t) { return (t.time1 || '미설정') + (t.time2 && t.time2 !== '선택안함' ? ' / ' + t.time2 : ''); }
        function validDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(new Date(v + 'T12:00:00').getTime()); }
        function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
        function monday(v) { const d = new Date((validDate(v) ? v : iso(new Date())) + 'T12:00:00'); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); }
        function shift(v, n) { const d = new Date(v + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }
        function slotsArr(t) { return [...new Set([t.time1, t.time2].filter(x => x && x !== '선택안함' && x !== '미설정'))]; }
        function allDates(rows) { return [...new Set(rows.map(r => r.t.date).filter(validDate))].sort(); }

        function baseFiltered(rows) {
            const q = ($('work-search')?.value || '').trim().toLowerCase();
            const c = $('work-court-filter')?.value || 'all';
            const st = $('work-state-filter')?.value || 'all';
            return rows.filter(r =>
                (st === 'all' || rowState(r)[0] === st) &&
                (c === 'all' || (r.t.court || '미지정') === c) &&
                [r.t.name, r.t.userId, r.t.date, r.t.court, r.t.folder, r.t.time1, r.t.time2].join(' ').toLowerCase().includes(q)
            ).sort((a, b) => (reverseWork ? -1 : 1) * (
                String(a.t.date || '').localeCompare(String(b.t.date || '')) ||
                (_numCollator ? _numCollator.compare(String(a.t.time1 || ''), String(b.t.time1 || '')) : String(a.t.time1 || '').localeCompare(String(b.t.time1 || ''))) ||
                String(a.t.court || '').localeCompare(String(b.t.court || ''))
            ));
        }

        function filtered(rows) {
            const base = baseFiltered(rows);
            const ds = allDates(base);
            if (!week) week = monday(ds[0] || iso(new Date()));
            if (view === 'matrix' && !ds.includes(matrixDay)) { matrixDay = ds[0] || ''; matrixSlot = ''; matrixCourt = ''; }
            return base.filter(r =>
                view === 'calendar' ? (!day || r.t.date === day) :
                view === 'matrix' ? ((!matrixDay || r.t.date === matrixDay) && (!matrixSlot || slotsArr(r.t).includes(matrixSlot)) && (!matrixCourt || (r.t.court || '미지정') === matrixCourt)) :
                true
            );
        }

        function clockRange(v) { return String(v || '').replace(/^(\d{1,2})\s*~\s*(\d{1,2})$/, (_, a, b) => a.padStart(2, '0') + ':00 – ' + b.padStart(2, '0') + ':00'); }
        function dateHead(d, g) {
            const dt = validDate(d) ? new Date(d + 'T12:00:00') : null;
            const lbl = dt ? `${dt.getMonth() + 1}월 ${dt.getDate()}일 ${['일', '월', '화', '수', '목', '금', '토'][dt.getDay()]}요일` : d;
            return `<div class="wl-day-head"><div><b>${escapeHtml(lbl)}</b><small>${escapeHtml(d)}</small></div><span>${g.length}건 · 대상 ${g.filter(r => r.target).length}</span></div>`;
        }
        function renderCheckbox(r) {
            return `<label class="work-check"><input type="checkbox" aria-label="${escapeAttr((r.t.name || '작업') + ' 선택')}" ${r.selected ? 'checked ' : ''}${isExecutionBusy() ? 'disabled ' : ''}onchange="workSelect(${r.i},this.checked)"></label>`;
        }
        function renderRow(r) {
            const t = r.t, extra = t.time2 && t.time2 !== '선택안함', st = rowState(r);
            return `<article class="wl-row${r.selected ? ' is-selected' : ''}" data-wl-status="${escapeAttr(st[0])}">${renderCheckbox(r)}` +
                `<button type="button" class="wl-open" onclick="openWorkDetail(${r.i})">` +
                `<div class="wl-row-top"><strong>${escapeHtml(t.name || '이름 없는 작업')}</strong><span class="wl-court">${escapeHtml(t.court || '미지정')}</span></div>` +
                `<div class="wl-time">${escapeHtml(clockRange(t.time1) || '시간 미설정')}${extra ? `<span class="wl-extra">${escapeHtml(clockRange(t.time2))}</span>` : ''}</div>` +
                `<div class="wl-row-bottom"><span class="wl-meta">${escapeHtml(r.session?.a.name || t.name || '세션 미연결')} · ${escapeHtml(t.folder || '기본 그룹')}</span><span class="work-tag" data-kind="${st[1]}">${st[0]}</span><span class="wl-chevron" aria-hidden="true">›</span></div>` +
                `</button></article>`;
        }
        function renderCardItem(r) {
            const st = rowState(r);
            return `<article class="work-card"><div class="work-card-top">${renderCheckbox(r)}<span class="work-tag" data-kind="${st[1]}">${st[0]}</span></div>` +
                `<button type="button" class="work-open" onclick="openWorkDetail(${r.i})"><b>${escapeHtml(r.t.court || '미지정')}</b><b class="work-time">${escapeHtml(slotStr(r.t))}</b>` +
                `<div class="work-date">${escapeHtml(r.t.date || '날짜 미설정')}</div><small>${escapeHtml((r.t.name || '이름 없음') + ' · ' + (r.t.folder || '기본 그룹'))}</small><small>${escapeHtml(r.session?.a.name || '세션 미연결')}</small></button></article>`;
        }
        function renderGrouped(items, cardMode) {
            const groups = new Map();
            items.forEach(r => { const d = r.t.date || '날짜 미설정'; if (!groups.has(d)) groups.set(d, []); groups.get(d).push(r); });
            return [...groups].map(([d, g]) => `<section class="wl-day">${dateHead(d, g)}<div class="wl-day-list">${g.map(r => cardMode ? renderCardItem(r) : renderRow(r)).join('')}</div></section>`).join('');
        }

        function calendarHTML(rows) {
            const all = allDates(rows), days = Array.from({ length: 7 }, (_, i) => shift(week, i)), todayStr = iso(new Date());
            const counts = days.map(d => rows.filter(r => r.t.date === d));
            return `<div class="visual-heading"><div><b>주간 달력</b><small>${escapeHtml(week.slice(5).replace('-', '/') + ' – ' + days[6].slice(5).replace('-', '/'))}</small></div><div class="visual-nav"><button type="button" aria-label="이전 주" onclick="workWeek(-1)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m15 6-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button type="button" aria-label="다음 주" onclick="workWeek(1)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div></div>` +
                `<div class="calendar-grid">${days.map((d, i) => `<button type="button" class="calendar-cell" data-date="${d}" aria-pressed="${day === d}" onclick="workDay(this.dataset.date)"><small>${['월','화','수','목','금','토','일'][i]}</small><b>${Number(d.slice(-2))}</b><span class="calendar-count">${counts[i].length}건</span><i class="calendar-marker ${d === todayStr ? 'today' : ''}" style="opacity:${counts[i].length ? 1 : .12}"></i></button>`).join('')}</div>` +
                `<div class="visual-caption"><span>${escapeHtml(day ? day + ' 선택 · ' + rows.filter(r => r.t.date === day).length + '건' : '전체 날짜 · ' + rows.length + '건')}</span><button type="button" onclick="workDay('')">전체 날짜</button></div>` +
                (all.length ? `<div class="visual-caption"><span>등록 날짜로 이동</span><select aria-label="등록 날짜로 이동" onchange="workJumpDate(this.value)"><option value="">날짜 선택</option>${all.map(d => `<option value="${d}" ${day === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>` : '');
        }

        function matrixHTML(rows, courts) {
            const ds = allDates(rows), base = rows.filter(r => !matrixDay || r.t.date === matrixDay);
            const times = [...new Set(base.flatMap(r => slotsArr(r.t)))].sort((a, b) => _numCollator ? _numCollator.compare(a, b) : a.localeCompare(b));
            const cols = courts.filter(c => base.some(r => (r.t.court || '미지정') === c));
            return `<div class="visual-heading"><div><b>코트 × 시간</b><small>등록 작업 분포</small></div><select aria-label="매트릭스 날짜" onchange="workMatrixDate(this.value)">${ds.length ? ds.map(d => `<option value="${d}" ${d === matrixDay ? 'selected' : ''}>${d.slice(5)}</option>`).join('') : '<option value="">날짜 없음</option>'}</select></div>` +
                (cols.length && times.length ? `<div class="matrix-grid" style="--matrix-cols:${cols.length}"><span class="matrix-label">시간</span>${cols.map(c => `<span class="matrix-label">${escapeHtml(c)}</span>`).join('')}${times.map(slot => `<span class="matrix-time">${escapeHtml(slot)}</span>` + cols.map(c => { const g = base.filter(r => (r.t.court || '미지정') === c && slotsArr(r.t).includes(slot)); return `<button type="button" class="matrix-cell" data-slot="${escapeAttr(slot)}" data-court="${escapeAttr(c)}" data-count="${g.length}" aria-pressed="${matrixSlot === slot && matrixCourt === c}" ${!g.length ? 'disabled' : ''} onclick="workMatrixCell(this.dataset.slot,this.dataset.court)"><b>${g.length}</b><small>${g.filter(r => r.target).length} 대상</small></button>`; }).join('')).join('')}</div>` : '<div class="work-empty">날짜/시간 정보가 있는 작업이 없습니다.</div>') +
                `<div class="visual-caption"><span>${matrixSlot ? escapeHtml(matrixCourt + ' · ' + matrixSlot) : '전체 시간'}</span><button type="button" onclick="workMatrixCell('','')">선택 초기화</button></div>`;
        }

        function renderStateStrip(rows) {
            const el = $('work-state-strip');
            if (!el) return;
            const labels = ['준비 가능', '대기 범위', '점검 필요', '제외'];
            const counts = [0, 0, 0, 0];
            for (let i = 0; i < rows.length; i++) {
                const s = rowState(rows[i])[0];
                if (s === '준비 가능') counts[0]++;
                else if (s === '대기 범위') counts[1]++;
                else if (s === '점검 필요') counts[2]++;
                else counts[3]++;
            }
            const total = rows.length || 1;
            const html = `<div class="work-distribution" role="img">${counts.map((n, i) => `<span data-tone="${i}" style="width:${(n / total * 100)}%"></span>`).join('')}</div>` +
                `<div class="work-distribution-label">${labels.map((l, i) => `<span><i data-tone="${i}"></i>${l} <b>${counts[i]}</b></span>`).join('')}</div>`;
            if (el.dataset.signature !== html) { el.innerHTML = html; el.dataset.signature = html; }
        }

        function renderWorkBoard(force = false) {
            const rows = collect();
            const selCtrl = $('work-court-filter');
            const courts = Array.from(new Set(['1코트', '2코트', '3코트', '4코트', ...rows.map(r => r.t.court || '미지정')])).sort();
            let pickerNeedsSync = false;
            if (selCtrl) {
                const before = selCtrl.value;
                const optHtml = '<option value="all">모든 코트</option>' + courts.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('');
                if (selCtrl.dataset.options !== optHtml) {
                    selCtrl.innerHTML = optHtml;
                    selCtrl.dataset.options = optHtml;
                    selCtrl.value = courts.includes(before) ? before : 'all';
                    pickerNeedsSync = true;
                }
            }
            const list = filtered(rows);
            renderStateStrip(rows);
            put('mg-work-count', list.length + '건');
            if ($('mg-work-head')) $('mg-work-head').hidden = true;
            if ($('wl-view') && $('wl-view').value !== view) { $('wl-view').value = view; pickerNeedsSync = true; }
            if (pickerNeedsSync) window.syncUnifiedPickers?.();
            put('mg-work-sort', reverseWork ? '날짜 역순 ↕' : '날짜순 ↕');
            let selTotal = 0;
            let tgtTotal = 0;
            for (let i = 0; i < rows.length; i++) {
                if (rows[i].selected) selTotal++;
                if (rows[i].target) tgtTotal++;
            }
            put('work-total', rows.length);
            put('work-selected', selTotal);
            put('work-target', tgtTotal);

            const fCount = Number(($('work-court-filter')?.value || 'all') !== 'all') + Number(($('work-state-filter')?.value || 'all') !== 'all');
            put('polish-filter-count', fCount ? fCount + '개 적용' : '전체');
            if ($('polish-filter-reset')) $('polish-filter-reset').hidden = !(fCount || ($('work-search')?.value || ''));
            put('polish-selection-label', selTotal + '개 선택');

            put('work-note', isExecutionBusy() ? '실행 대기·처리 중에는 선택 변경이 잠깁니다.' : (schedTarget === 'sel' && !selTotal ? '선택된 작업이 없습니다.' : `실행 범위: ${schedTarget === 'all' ? '전체 작업' : '선택 작업'} · 스웜 ×${agentSwarmConfig.agentCount}`));
            document.querySelectorAll('[data-work-view]').forEach(b => {
                const vStr = String(b.dataset.workView === view);
                if (b.getAttribute('aria-pressed') !== vStr) b.setAttribute('aria-pressed', vStr);
            });

            const cardContainer = $('taskCardList');
            const visualBox = $('work-visual');
            if (cardContainer) cardContainer.hidden = view !== 'folders';
            if (visualBox) visualBox.hidden = view === 'folders';
            if ($('work-filters')) $('work-filters').hidden = view === 'folders';
            if ($('polish-filter-toggle')) $('polish-filter-toggle').hidden = view === 'folders';
            if ($('polish-filter-reset') && view === 'folders') $('polish-filter-reset').hidden = true;
            const execBusy = isExecutionBusy();
            if ($('work-actions')) {
                $('work-actions').hidden = view === 'folders';
                $('work-actions').querySelectorAll('button').forEach(b => { b.disabled = execBusy; });
            }
            if ($('work-court-box')) $('work-court-box').hidden = !['courts', 'calendar', 'matrix'].includes(view);
            if (view === 'folders') return;

            const courtSvg = '<svg viewBox="0 0 40 60" aria-hidden="true"><rect x="3" y="2" width="34" height="56" rx="1"/><path d="M8 2v56M32 2v56M3 30h34M8 17h24M8 43h24M20 17v26"/></svg>';
            let courtHTML = view === 'courts' ? `<div class="work-courts">${courts.map(c => {
                const g = rows.filter(r => (r.t.court || '미지정') === c);
                return `<button type="button" class="work-court" data-court="${escapeAttr(c)}" aria-pressed="${($('work-court-filter')?.value || 'all') === c}" onclick="workCourt(this.dataset.court)"><b>${escapeHtml(c)}</b><strong>${g.length}건</strong><small>대상 ${g.filter(r => r.target).length}건</small>${courtSvg}</button>`;
            }).join('')}</div>` : '';
            if (view === 'calendar') courtHTML = calendarHTML(baseFiltered(rows));
            if (view === 'matrix') courtHTML = matrixHTML(baseFiltered(rows), courts);

            const content = renderGrouped(list, view === 'cards') || `<div class="work-empty">${rows.length ? '조건에 맞는 작업이 없습니다.' : '등록된 예약 작업이 없습니다. 상단 + 작업 버튼을 눌러 추가하세요.'}</div>`;
            const key = view + '|' + courtHTML + '|' + content;
            const wlEl = $('work-list');
            if (wlEl && (key !== sig || (force && !wlEl.innerHTML))) {
                const animateWork = force === true && !window.isSyncMotionSuppressed?.();
                const courtBox = $('work-court-box');
                if (courtBox && courtBox.innerHTML !== courtHTML) {
                    courtBox.innerHTML = courtHTML;
                    if (animateWork && courtHTML) window.tecoAnimateEnter?.(courtBox, 'te-panel-enter', 240);
                }
                wlEl.className = 'work-list wl-list ' + (view === 'cards' ? 'work-cardgrid' : view === 'timeline' ? 'work-timeline' : '') + (animateWork ? ' work-enter' : '');
                wlEl.innerHTML = content;
                if (animateWork) {
                    window.tecoAnimateEnter?.(wlEl, 'te-panel-enter', 260);
                    window.tecoStaggerList?.(wlEl, '.mg-work-row, .wl-day');
                }
                sig = key;
            }
        }

        window.renderWorkBoard = renderWorkBoard;
        window.workWeek = n => { week = shift(week, n * 7); day = ''; renderWorkBoard(true); window.tecoAnimateEnter?.($('work-court-box'), n < 0 ? 'te-step-back' : 'te-step-fwd', 220); };
        window.workDay = d => { day = day === d ? '' : d; renderWorkBoard(true); };
        window.workJumpDate = d => { if (validDate(d)) { week = monday(d); day = d; renderWorkBoard(true); } };
        window.workMatrixDate = d => { matrixDay = d; matrixSlot = ''; matrixCourt = ''; renderWorkBoard(true); };
        window.workMatrixCell = (s, c) => { if (matrixSlot === s && matrixCourt === c) { matrixSlot = ''; matrixCourt = ''; } else { matrixSlot = s; matrixCourt = c; } renderWorkBoard(true); };
        window.workSort = () => { reverseWork = !reverseWork; renderWorkBoard(true); };
        window.workView = v => { view = v; day = ''; matrixSlot = ''; matrixCourt = ''; localStorage.setItem('teco_work_view', v); window.bumpUiStateVersion?.(); if (v === 'folders') { renderCards(); window.tecoAnimateEnter?.($('taskCardList'), 'te-panel-enter', 250); } renderWorkBoard(true); };
        window.workFilter = () => { day = ''; matrixSlot = ''; matrixCourt = ''; week = ''; window.bumpUiStateVersion?.(); renderWorkBoard(true); };
        window.workCourt = c => { if ($('work-court-filter')) $('work-court-filter').value = $('work-court-filter').value === c ? 'all' : c; workFilter(); };
        window.workPage = () => {};
        window.workSelect = (i, on) => {
            if (isExecutionBusy() || !accountsData[i]) return;
            accountsData[i].enabled = !!on;
            const cb = document.querySelector(`#taskCardList .task-cb[data-index="${i}"]`);
            if (cb) cb.checked = !!on;
            autoSave();
            renderWorkBoard(false);
            syncFolioConsole();
        };
        window.workSelectVisible = on => {
            if (isExecutionBusy()) return;
            filtered(collect()).forEach(r => {
                accountsData[r.i].enabled = !!on;
                const cb = document.querySelector(`#taskCardList .task-cb[data-index="${r.i}"]`);
                if (cb) cb.checked = !!on;
            });
            autoSave();
            renderWorkBoard(false);
            syncFolioConsole();
        };
        window.polishToggleFilters = () => {
            const box = $('work-filters');
            if (!box) return;
            const on = box.classList.toggle('polish-open');
            if ($('polish-filter-toggle')) $('polish-filter-toggle').setAttribute('aria-expanded', String(on));
            if (on) window.tecoAnimateEnter?.(box, 'te-drawer-enter', 220);
        };
        window.polishResetWork = () => {
            if ($('work-search')) $('work-search').value = '';
            if ($('work-court-filter')) $('work-court-filter').value = 'all';
            if ($('work-state-filter')) $('work-state-filter').value = 'all';
            workFilter();
        };
        window.polishGoSelected = () => {
            if (isExecutionBusy()) { window.openDetailNotice?.('실행 중 변경 불가', '대기 또는 실행 중에는 대상 작업을 변경할 수 없습니다.'); return; }
            if (!accountsData.some(t => t.enabled !== false)) { window.openDetailNotice?.('선택된 작업 없음', '먼저 실행할 작업을 하나 이상 체크해 주세요.'); return; }
            setSchedTarget('sel');
            switchTab('sched');
        };
        window.openWorkDetail = function (i) {
            const r = collect().find(x => x.i === i);
            if (!r) return;
            detail = i;
            const t = r.t, st = rowState(r);
            const execMeta = window.TecoTaskStateMachine
                ? window.TecoTaskStateMachine.getMeta(t.execState || 'REGISTERED')
                : { label: st[0], canEdit: true, canDelete: true, canVerifyRecover: false };
            put('work-detail-title', t.name || '이름 없는 작업');
            const fbs = window.fbCandidates ? window.fbCandidates(t) : [];
            const fbDesc = fbs.length ? fbs.map((x, k) => `${k + 2}순위 ${x.court} ${x.time1}`).join(' / ') : (t.fallbackPolicy === 'NEAR_TIME_ANY_COURT' ? '인접시간 자동 대체' : t.fallbackPolicy === 'NONE' ? '대체 안 함' : '동일시간 타코트 자동');
            if ($('flow-work-hero')) {
                $('flow-work-hero').innerHTML = `<small class="flow-hero-state">${escapeHtml(st[0])}</small><small>${escapeHtml((t.date || '날짜 미설정') + ' · ' + (t.court || '코트 미지정'))}</small><strong>${escapeHtml(slotStr(t))}</strong><p>${escapeHtml((r.session?.a.name || '세션 미연결') + ' · ' + (t.folder || '기본 그룹') + (t.execStateReason ? ' · ' + t.execStateReason : ''))}</p>`;
            }
            if ($('work-detail-grid')) {
                $('work-detail-grid').innerHTML = [
                    ['이용 날짜', t.date || '미설정'], ['코트', t.court || '미지정'],
                    ['첫 번째 시간', t.time1 || '미설정'], ['두 번째 시간', t.time2 || '선택안함'],
                    ['연결 세션', r.session?.a.name || '미연결'], ['폴더', t.folder || '기본 그룹'],
                    ['작업 상태', `${execMeta.label}${t.execStateReason ? ' (' + t.execStateReason + ')' : ''}`], ['마지막 실행', t.lastRun || '미실행'],
                    ['대체 예약 후보', fbDesc]
                ].map(x => `<div><span>${escapeHtml(x[0])}</span><b>${escapeHtml(x[1])}</b></div>`).join('');
            }
            if ($('work-detail-recover')) $('work-detail-recover').hidden = !execMeta.canVerifyRecover;
            const m = $('workDetailModal');
            m.querySelectorAll('.work-detail-actions button').forEach(b => {
                const act = String(b.getAttribute('onclick') || '');
                if (act.includes("'verify_recover'")) {
                    b.disabled = isExecutionBusy() || !execMeta.canVerifyRecover;
                } else if (act.includes("'delete'")) {
                    b.disabled = isExecutionBusy() || !execMeta.canDelete;
                } else if (act.includes("'reservation'")) {
                    b.disabled = false;
                } else {
                    b.disabled = isExecutionBusy() || !execMeta.canEdit;
                }
            });
            window._safeModalOpen(m);
        };
        window.closeWorkDetail = () => {
            const m = $('workDetailModal');
            if (!m) return;
            detail = -1;
            window._safeModalClose(m, 200);
        };
        window.workDetailAction = a => {
            const i = detail;
            if (i < 0 || !accountsData[i]) return;
            if (isExecutionBusy() && a !== 'reservation') return;
            closeWorkDetail();
            if ($('execWorkPage')?.classList.contains('open') && ['edit', 'duplicate', 'move', 'reservation'].includes(a)) closeExecMore('execWorkPage');
            if (a === 'verify_recover') window.recoverTaskViaServerVerify?.(i);
            else if (a === 'edit') openModal(i);
            else if (a === 'duplicate') window.duplicateTask?.(i);
            else if (a === 'move') openMoveModal(i);
            else if (a === 'delete') deleteCard(i);
            else if (a === 'reservation') {
                const r = collect().find(x => x.i === i);
                if (r?.session) {
                    const idx = getResvAccounts().findIndex(x => getAccountStableKey(x) === r.session.accKey);
                    if (idx >= 0) { inspectAccountReservation(idx); return; }
                }
                switchTab('resv');
            }
        };
    })();

    /* === 8. Reservation Center (DBGTA Live Data + Isolated Simulation Tagging) === */
    (function () {
        const $ = id => document.getElementById(id);
        let mode = 'resv', status = 'active', reverse = false, detail = null, visible = [], scopeIdentity = null, updated = '';

        function sessState(a) {
            const k = getAccountStableKey(a);
            return String(liveSessionStatusStore[k] || (a.userId && liveSessionStatusStore[a.userId]) || a.sessionStatus || (hasAccountSession(a) ? 'VALID' : 'UNKNOWN')).toUpperCase();
        }
        function dataFor(a) {
            const k = getAccountStableKey(a);
            const v = realtimeReservationsStore[k] || (a.userId && realtimeReservationsStore[a.userId]) || realtimeReservationsStore[a.name];
            return Array.isArray(v) ? v : null;
        }
        function rKind(r) {
            const s = String(r.status || '').trim();
            if (s.includes('취소')) return 'cancel';
            if (s === '이용완료' || s === '지난예약') return 'done';
            const cleanDate = String(r.date || '').replace(/\./g, '-').trim();
            const parsedDate = parseLocalYmd(cleanDate);
            const ranges = extractResvSlotRanges(r.courtStr);
            if (parsedDate && ranges.length) {
                const lastEnd = Math.max(...ranges.map(x => x[1]));
                const endDt = new Date(parsedDate.getTime());
                endDt.setHours(Math.floor(lastEnd), Math.round((lastEnd % 1) * 60), 0, 0);
                if (endDt <= new Date()) return 'past';
                return 'active';
            }
            if (r.deleteUrl || s === '예약중' || s === '예약완료' || s === '예약확정') {
                if (parsedDate) {
                    const today = new Date(); today.setHours(0, 0, 0, 0);
                    return parsedDate < today ? 'past' : 'active';
                }
                return 'active';
            }
            return 'other';
        }
        function rLabel(k, r) { return k === 'active' ? '예약 확정' : k === 'done' ? '이용완료' : k === 'cancel' ? '취소' : k === 'past' ? '지난 일정' : (r.status || '확인'); }
        function dateParts(d) {
            const s = String(d || '').replace(/\./g, '-').trim();
            const dt = parseLocalYmd(s);
            if (!dt) return { key: s, day: '–', weekday: '', full: s || '날짜 미확인' };
            const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), da = String(dt.getDate()).padStart(2, '0');
            const w = '일월화수목금토'[dt.getDay()];
            return { key: `${y}-${m}-${da}`, day: `${m}.${da}`, weekday: w, full: `${y}.${m}.${da} (${w})` };
        }
        function slotInfo(r) {
            const raw = String(r.courtStr || '');
            const cm = raw.match(/(\d+\s*코트)/);
            const ranges = extractResvSlotRanges(raw);
            const timeTxt = ranges.length ? ranges.map(x => x[2]).join(', ') : raw.replace(/\d+\s*코트\s*[·:()–-]?\s*/g, '').replace(/\)/g, '').trim() || '시간 정보';
            return { court: cm ? cm[1].replace(/\s+/g, '') : '창골', time: timeTxt };
        }
        function accountState(a) {
            const s = sessState(a), list = dataFor(a);
            if (s === 'EXPIRED') return '세션 만료';
            if (s !== 'VALID' && !hasAccountSession(a)) return '인증 미확인';
            if (!list) return '미조회';
            return '조회 완료';
        }
        function collectRecords(accs, scope) {
            const out = [];
            accs.forEach((a, i) => {
                if (scope !== -2 && scope !== i) return;
                const list = dataFor(a);
                if (list) list.forEach((r, j) => out.push({ a, i, j, r, k: rKind(r), d: dateParts(r.date) }));
            });
            return out;
        }

        function updateOptions() {
            const accs = getResvAccounts(), sel = $('rv-account');
            if (!sel) return;
            if (scopeIdentity !== null) {
                currentSelectedAccountIndex = accs.findIndex(a => getAccountStableKey(a) === scopeIdentity);
                if (currentSelectedAccountIndex < 0) { currentSelectedAccountIndex = -2; scopeIdentity = null; }
            }
            if (currentSelectedAccountIndex !== -2 && (currentSelectedAccountIndex < 0 || currentSelectedAccountIndex >= accs.length)) currentSelectedAccountIndex = -2;
            const optHtml = `<option value="-2">전체 계정 (${accs.length})</option>` + accs.map((a, i) => `<option value="${i}">${escapeHtml(a.name || '계정 ' + (i + 1))}</option>`).join('');
            if (sel.dataset?.sig !== optHtml) {
                sel.innerHTML = optHtml;
                if (sel.dataset) sel.dataset.sig = optHtml;
            }
            sel.value = String(currentSelectedAccountIndex);
        }

        function syncCache() {
            const accs = getResvAccounts();
            allReservationsCache = {};
            accs.forEach((a, i) => {
                const list = dataFor(a);
                if (sessState(a) === 'EXPIRED') allReservationsCache[i] = { error: true, expired: true };
                else if (list) allReservationsCache[i] = list;
            });
        }

        window._rxRefreshAccount = function (i) {
            triggerAccountSessionRefresh(i);
            setTimeout(() => fetchAccountReservations(i), 1200);
        };

        function rxRender(animate = false) {
            updateOptions();
            syncCache();
            const accs = getResvAccounts(), scope = currentSelectedAccountIndex, all = collectRecords(accs, scope);
            const q = ($('rv-query')?.value || '').trim().toLowerCase();
            const scoped = accs.filter((_, i) => scope === -2 || scope === i);
            scopeIdentity = scope === -2 ? null : (scoped[0] ? getAccountStableKey(scoped[0]) : null);
            if ($('rx-scope-name')) $('rx-scope-name').textContent = scope === -2 ? '전체 세션' : (scoped[0]?.name || '전체 세션');
            if ($('rx-scope-clear')) $('rx-scope-clear').hidden = scope === -2;
            const unknown = scoped.filter(a => (!hasAccountSession(a) && sessState(a) !== 'VALID') || !dataFor(a)).length;

            const counts = { active: 0, done: 0, cancel: 0 };
            all.forEach(x => { if (x.k in counts) counts[x.k]++; else if (x.k === 'past') counts.done++; });
            ['active', 'done', 'cancel'].forEach(k => { if ($('rv-n-' + k)) $('rv-n-' + k).textContent = String(counts[k]); });
            if ($('rv-check-count')) $('rv-check-count').textContent = unknown ? `점검 필요 ${unknown}세션 ›` : '계정 상태 ›';
            if ($('rv-source')) $('rv-source').textContent = updated ? `실서버 조회 · ${updated}` : 'DBGTA 실서버 조회 연동';

            ['resv', 'history', 'accounts'].forEach(m => { const b = $('rv-mode-' + m); if (b) b.setAttribute('aria-pressed', String(mode === m)); });
            if ($('rv-history-filters')) {
                $('rv-history-filters').hidden = mode !== 'history';
                $('rv-history-filters').querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.status === status));
            }
            if ($('rx-court-wrap')) $('rx-court-wrap').hidden = mode === 'accounts';
            if ($('rx-date-wrap')) $('rx-date-wrap').hidden = mode === 'accounts';
            if ($('rx-auth-wrap')) $('rx-auth-wrap').hidden = mode !== 'accounts';

            const court = $('rx-court')?.value || 'all', dateF = $('rx-date')?.value || '', authF = $('rx-auth')?.value || 'all';
            const nf = Number(scope !== -2) + Number(mode === 'accounts' ? authF !== 'all' : court !== 'all') + Number(mode !== 'accounts' && !!dateF);
            if ($('rx-filter-count')) $('rx-filter-count').textContent = nf ? String(nf) : '';
            if ($('rx-filter-toggle')) $('rx-filter-toggle').classList.toggle('has-filter', nf > 0);
            const applied = [];
            if (court !== 'all' && mode !== 'accounts') applied.push([court, 'court']);
            if (dateF && mode !== 'accounts') applied.push([dateF, 'date']);
            if (authF !== 'all' && mode === 'accounts') applied.push([$('rx-auth')?.selectedOptions[0]?.textContent || authF, 'auth']);
            if ($('rx-active-filters')) {
                const fHtml = applied.map(x => `<button type="button" data-rx-key="${x[1]}" onclick="rxRemove(this.dataset.rxKey)">${escapeHtml(x[0])} ×</button>`).join('');
                if (window.setHtmlIfChanged) window.setHtmlIfChanged($('rx-active-filters'), fHtml);
                else $('rx-active-filters').innerHTML = fHtml;
                $('rx-active-filters').hidden = !applied.length;
            }
            if ($('rv-list-title')) $('rv-list-title').textContent = mode === 'accounts' ? '세션 조회 상태' : mode === 'resv' ? '확정 일정' : '예약 기록';
            if ($('rv-sort')) $('rv-sort').textContent = mode === 'accounts' ? (reverse ? '이름 역순' : '점검 우선') : mode === 'resv' ? (reverse ? '먼 날짜 순' : '가까운 순') : (reverse ? '오래된 순' : '최근 순');

            let rows;
            if (mode === 'accounts') {
                rows = accs.map((a, i) => ({ a, i, list: dataFor(a) })).filter(x =>
                    (scope === -2 || x.i === scope) &&
                    (!q || String((x.a.name || '') + ' ' + (x.a.userId || '') + ' ' + accountState(x.a)).toLowerCase().includes(q)) &&
                    (authF === 'all' || (authF === 'checked') === (accountState(x.a) === '조회 완료'))
                );
                rows.sort((a, b) => reverse ? String(b.a.name || '').localeCompare(String(a.a.name || ''), 'ko') : (Number(accountState(a.a) === '조회 완료') - Number(accountState(b.a) === '조회 완료') || a.i - b.i));
            } else {
                rows = all.filter(x =>
                    (status === 'history' ? ['done', 'cancel', 'past'].includes(x.k) : status === 'done' ? ['done', 'past'].includes(x.k) : x.k === status) &&
                    (!q || String(x.r.date + ' ' + x.r.courtStr + ' ' + x.a.name + ' ' + x.a.userId + ' ' + rLabel(x.k, x.r)).toLowerCase().includes(q)) &&
                    (court === 'all' || slotInfo(x.r).court === court) &&
                    (!dateF || x.d.key === dateF)
                );
                rows.sort((a, b) => (a.d.key.localeCompare(b.d.key) || slotInfo(a.r).time.localeCompare(slotInfo(b.r).time)) * (mode === 'resv' ? 1 : -1) * (reverse ? -1 : 1));
            }
            visible = rows;
            if ($('rv-count')) $('rv-count').textContent = rows.length + (mode === 'accounts' ? '개' : '건');

            const nextRec = all.filter(x => x.k === 'active').sort((a, b) => a.d.key.localeCompare(b.d.key) || slotInfo(a.r).time.localeCompare(slotInfo(b.r).time))[0];
            let overview = '';
            if (mode === 'resv') {
                if (nextRec) {
                    const t = slotInfo(nextRec.r), now = new Date(); now.setHours(0, 0, 0, 0);
                    const nextDt = parseLocalYmd(nextRec.d.key);
                    const delta = nextDt ? Math.round((nextDt - now) / 86400000) : NaN;
                    const dStr = Number.isFinite(delta) ? (delta === 0 ? '오늘' : delta > 0 ? `D−${delta}` : '지난 날짜') : '일정';
                    const tag = nextRec.r.source === 'simulation' ? ' · 드라이런' : '';
                    overview = `<div class="rx-next-top"><span><i></i> 다음 확정 일정${tag}</span><b>${escapeHtml(dStr)}</b></div>` +
                        `<div class="rx-next-main"><div><strong>${escapeHtml(t.time)}</strong><small>${escapeHtml(nextRec.d.full + ' · ' + t.court + ' · ' + (nextRec.a.name || ''))}</small></div><button type="button" onclick="rxNext()" aria-label="다음 예약 상세">›</button></div>`;
                } else {
                    overview = `<div class="rx-next-top"><span>다음 예약</span></div><strong class="rx-no-next">확정된 예약 일정 없음</strong><small>${unknown ? '우측 상단 새로고침으로 실서버 내역을 불러오세요.' : '새 예약을 실행하거나 다른 계정을 선택하세요.'}</small>`;
                }
            } else if (mode === 'history') {
                overview = `<div class="rx-next-top"><span>예약 보관함</span><b>${counts.done + counts.cancel}</b></div><strong class="rx-no-next">지난 예약 및 취소 기록</strong><small>이용 완료 및 취소된 DBGTA 예약 기록입니다.</small>`;
            } else {
                const checkedCount = scoped.length - unknown;
                overview = `<div class="rx-next-top"><span>실서버 조회 상태</span><b>${checkedCount} / ${scoped.length}</b></div><div class="rx-meter"><i style="width:${scoped.length ? (checkedCount / scoped.length * 100) : 0}%"></i></div><small>조회 완료 ${checkedCount} · 미조회/점검 ${unknown}</small>`;
            }
            const rxNextEl = $('rx-next');
            if (rxNextEl && rxNextEl.dataset?.sig !== overview) {
                rxNextEl.innerHTML = overview;
                if (rxNextEl.dataset) rxNextEl.dataset.sig = overview;
            }

            let out = '';
            if (mode === 'accounts') {
                out = rows.map(x => {
                    const st = accountState(x.a), ok = st === '조회 완료', list = x.list;
                    return `<button type="button" class="rx-row rx-account" ${window.tecoSessionProgress?.attrs(getAccountStableKey(x.a)) || `data-sess-key="${escapeAttr(getAccountStableKey(x.a))}"`} onclick="rvAccount(${x.i})"><span class="rx-court"><b>${String(x.i + 1).padStart(2, '0')}</b><small>세션</small></span>` +
                        `<span class="rx-row-copy"><strong>${escapeHtml(x.a.name || '이름 없음')}</strong><small>${list ? `예약 ${list.filter(r => rKind(r) === 'active').length}건 · 전체 ${list.length}건` : '미조회 (상단 새로고침)'}</small></span>` +
                        `<span class="rx-row-end"><span class="rx-state ${ok ? 'active' : 'unknown'}">${escapeHtml(st)}</span><span class="rx-chevron">›</span></span></button>`;
                }).join('');
            } else {
                const groups = new Map();
                rows.forEach((x, j) => { if (!groups.has(x.d.key)) groups.set(x.d.key, []); groups.get(x.d.key).push({ x, j }); });
                out = Array.from(groups.values()).map(g =>
                    `<section class="rx-group"><div class="rx-group-head"><b>${escapeHtml(g[0].x.d.full)}</b><span>${g.length}건</span></div><div class="rx-group-body">` +
                    g.map(({ x, j }) => {
                        const t = slotInfo(x.r);
                        return `<button type="button" class="rx-row" onclick="rvOpen(${j})"><span class="rx-court"><b>${escapeHtml(t.court.replace('코트', ''))}</b><small>코트</small></span>` +
                            `<span class="rx-row-copy"><strong>${escapeHtml(t.time)}</strong><small>${escapeHtml(x.a.name || '이름 없음')}${x.r.source === 'simulation' ? ' · 드라이런' : ''}</small></span>` +
                            `<span class="rx-row-end"><span class="rx-state ${x.k}">${escapeHtml(rLabel(x.k, x.r))}</span><span class="rx-chevron">›</span></span></button>`;
                    }).join('') + '</div></section>'
                ).join('');
            }
            const expScoped = scoped.find(a => sessState(a) === 'EXPIRED');
            if (!out && expScoped) {
                const expIdx = accs.indexOf(expScoped);
                out = `<div class="rx-empty"><span class="material-symbols-outlined">error</span><b>세션 만료 · ${escapeHtml(expScoped.name || '')}</b><small>자동 로그인 비밀번호가 저장된 경우 즉시 세션을 재발급합니다.</small>` +
                    (expScoped.userId && (expScoped.hasPassword || expScoped.userPw) ? `<button type="button" onclick="_rxRefreshAccount(${expIdx})">세션 쿠키 자동 재발급</button>` : `<button type="button" onclick="rvScope(-2);switchTab('accounts')">세션 관리로 이동</button>`) +
                    `</div>`;
            } else if (!out) {
                out = `<div class="rx-empty"><span class="material-symbols-outlined">event_note</span><b>${q || nf ? '조건에 맞는 항목 없음' : '표시할 내역 없음'}</b><small>${unknown ? '우측 상단 새로고침으로 서버 예약을 조회하세요.' : '검색·필터 조건을 초기화해 보세요.'}</small><button type="button" onclick="rxReset()">조건 초기화</button></div>`;
            }
            const boxEl = $('resvStatusBox');
            if (boxEl) {
                if (boxEl.dataset?.sig !== out || !boxEl.innerHTML) {
                    boxEl.innerHTML = out;
                    if (boxEl.dataset) boxEl.dataset.sig = out;
                    if (animate && !window.isSyncMotionSuppressed?.()) {
                        boxEl.classList.remove('rv-in'); void boxEl.offsetWidth; boxEl.classList.add('rv-in');
                        window.tecoStaggerList?.(boxEl, '.rx-row, .rx-group');
                    }
                }
            }
        }

        window.renderAllReservationsView = () => rxRender(false);
        window.populateResvAccountChips = function (skipFetch = false) {
            rxRender(false);
            if (!skipFetch) refreshCurrentReservation();
        };
        window.rxMarkUpdated = (animate = false) => {
            updated = new Date().toLocaleTimeString('ko-KR', { hour12: false });
            window.bumpUiStateVersion?.();
            rxRender(!!animate && !window.isSyncMotionSuppressed?.());
        };
        window.rxToggle = () => {
            const box = $('rv-filter'); if (!box) return;
            const nextShow = !!box.hidden;
            box.hidden = !nextShow;
            $('rx-filter-toggle')?.setAttribute('aria-expanded', String(nextShow));
            syncUnifiedPickers?.();
            if (nextShow) window.tecoAnimateEnter?.(box, 'te-drawer-enter', 220);
        };
        window.rxReset = () => { if ($('rv-query')) $('rv-query').value = ''; if ($('rx-court')) $('rx-court').value = 'all'; if ($('rx-date')) $('rx-date').value = ''; if ($('rx-auth')) $('rx-auth').value = 'all'; rvScope(-2); };
        window.rxRemove = k => { if (k === 'court' && $('rx-court')) $('rx-court').value = 'all'; if (k === 'date' && $('rx-date')) $('rx-date').value = ''; if (k === 'auth' && $('rx-auth')) $('rx-auth').value = 'all'; rvFilter(); };
        window.rxNext = () => { const a = collectRecords(getResvAccounts(), currentSelectedAccountIndex).filter(x => x.k === 'active').sort((a, b) => a.d.key.localeCompare(b.d.key))[0]; if (a) openRecord(a); };
        window.rvMode = m => { if ($('rv-query')) $('rv-query').value = ''; mode = m; status = m === 'history' ? 'history' : 'active'; reverse = false; rxRender(true); };
        window.rvStatus = k => { mode = k === 'active' ? 'resv' : 'history'; status = k; reverse = false; rxRender(true); };
        window.rvFilter = () => rxRender(false);
        window.rvSort = () => { reverse = !reverse; rxRender(true); };
        window.rvPage = () => {};
        window.rvScope = v => { scopeIdentity = null; currentSelectedAccountIndex = Number(v); localStorage.setItem('aurora_resv_selected_acc_idx', String(v)); rxRender(true); };
        window.rvAccount = i => { rvScope(i); rvMode('resv'); };
        window.rvRefresh = () => {
            updated = new Date().toLocaleTimeString('ko-KR', { hour12: false });
            const iconBtn = $('rv-refresh');
            if (iconBtn) { iconBtn.classList.remove('spinning'); void iconBtn.offsetWidth; iconBtn.classList.add('spinning'); }
            refreshCurrentReservation();
        };
        window.rvOpen = j => openRecord(visible[j]);

        function openRecord(x) {
            if (!x || !x.r) return;
            detail = x;
            if ($('rv-detail-state')) $('rv-detail-state').innerHTML = `<span class="rv-state ${x.k}">${escapeHtml(rLabel(x.k, x.r))}</span>`;
            if ($('rv-detail-heading')) $('rv-detail-heading').textContent = x.r.courtStr || '예약 상세';
            const sourceTxt = x.r.source === 'simulation' ? '드라이런 시뮬레이션' : 'DBGTA 실서버 조회';
            if ($('rv-detail-grid')) {
                $('rv-detail-grid').innerHTML = [
                    ['이용 날짜', x.d.full], ['계정', x.a.name || '이름 없음'],
                    ['계정 ID', x.a.userId || '미설정'], ['세션 상태', accountState(x.a)],
                    ['예약 상태', rLabel(x.k, x.r)], ['데이터 출처', sourceTxt]
                ].map(v => `<div><span>${escapeHtml(v[0])}</span><b>${escapeHtml(v[1])}</b></div>`).join('');
            }
            if ($('rv-detail-note')) $('rv-detail-note').textContent = x.r.source === 'simulation' ? '드라이런 시뮬레이션으로 생성된 가상 기록입니다. 실제 서버에는 영향이 없습니다.' : 'DBGTA 예약 확인 페이지(/m/sub01_07_02.html) 조회 기준입니다.';
            const canCancel = x.k === 'active' && (x.r.source === 'simulation' || (!!sanitizeUrlPath(x.r.deleteUrl) && sessState(x.a) !== 'EXPIRED'));
            if ($('rv-detail-cancel')) $('rv-detail-cancel').hidden = !canCancel;
            window._safeModalOpen($('rvDetailModal'));
        }
        window.rvClose = () => { const m = $('rvDetailModal'); if (!m) return; detail = null; window._safeModalClose(m, 200); };
        window.rvDetailAccount = () => {
            if (!detail) return;
            const a = detail.a;
            const i = registeredAccounts.findIndex(x => (a.id && x.id === a.id) || (a.userId && x.userId === a.userId));
            rvClose();
            if (i >= 0) { switchTab('accounts'); smOpen(i); } else { rvScope(-2); rvMode('accounts'); }
        };
        window.rvCancel = async function () {
            const x = detail;
            if (!x || x.k !== 'active') return;
            rvClose();
            if (x.r.source === 'simulation') {
                const ok = await showConfirmModal('시뮬레이션 예약 취소', `${x.a.name} · ${x.d.full}\n${x.r.courtStr}\n드라이런 가상 예약만 취소합니다.`, '예약 취소', true, 'delete');
                if (!ok) return;
                const key = getAccountStableKey(x.a);
                [key, x.a.userId, x.a.name].filter(Boolean).forEach(k => {
                    if (Array.isArray(realtimeReservationsStore[k])) {
                        realtimeReservationsStore[k] = realtimeReservationsStore[k].map(r => r.deleteUrl === x.r.deleteUrl ? { ...r, status: '취소', deleteUrl: '' } : r);
                    }
                });
                localStorage.setItem('aurora_realtime_reservations', JSON.stringify(realtimeReservationsStore));
                rxRender(true);
                showToast('시뮬레이션 예약 취소', 'check_circle', '실제 서버에는 영향 없음', 'success');
                return;
            }
            const cleanDel = sanitizeUrlPath(x.r.deleteUrl);
            if (!cleanDel) return;
            cancelReservation(cleanDel, x.i, x.r.date, x.r.courtStr);
        };
    })();

    /* === 9. Compact -> Full Sheet Manager (#page-detail-controller) === */
    (function () {
        const $ = id => document.getElementById(id);
        const compactIds = new Set(['workDetailModal', 'smDetailModal', 'hubDetailModal', 'rvDetailModal']);
        const fullIds = new Set(['modal', 'accountProfileModal', 'serverConfigModal', 'sessionDiagnosticModal', 'statsAnalyticsModal', 'customPluginModal', 'aboutModal', 'execTimePage', 'execOptionsPage', 'execWorkPage', 'execSessionPage', 'runCenterPage', 'axLogPage', 'rs-page', 'appUpdateModal']);
        const closeMap = {
            workDetailModal: 'closeWorkDetail', smDetailModal: 'smClose', hubDetailModal: 'closeHubDetail', rvDetailModal: 'rvClose',
            modal: 'closeModal', accountProfileModal: 'closeAccountProfileModal', serverConfigModal: 'closeServerConfigModal',
            sessionDiagnosticModal: 'closeSessionDiagnosticModal', statsAnalyticsModal: 'closeStatsAnalyticsModal',
            customPluginModal: 'closeCustomPluginModal', aboutModal: 'closeAboutModal', moveModal: 'closeMoveModal',
            runCenterPage: 'closeRunCenter', axLogPage: 'axLogClose', 'rs-page': 'rsClose',
            appUpdateModal: 'closeAppUpdateModal'
        };
        const opened = m => m.classList.contains('open');
        const read = (m, q) => m.querySelector(q)?.textContent.trim() || '';
        const node = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
        const vals = (m, q) => Array.from(m.querySelectorAll(q)).map(e => [e.children[0]?.textContent.trim() || '', e.children[1]?.textContent.trim() || '']);
        const find = (v, k) => v.find(x => x[0] === k)?.[1] || '미확인';
        const action = (m, q) => m.querySelector(q);
        const close = m => { const fn = window[closeMap[m.id]]; if (typeof fn === 'function') fn(); else { m.classList.remove('open'); m.style.display = 'none'; } };

        function button(text, cls, fn) { const b = node('button', 'btn ' + cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
        function link(m, title, sub, icon, anchor) {
            const b = node('button', 'page-more'); b.type = 'button';
            b.append(node('span', 'more-icon', icon));
            const copy = node('span', 'more-copy'); copy.append(node('b', '', title), node('small', '', sub));
            b.append(copy, node('span', '', '›'));
            b.addEventListener('click', () => full(m, anchor));
            return b;
        }
        function preview(m) {
            let title = '', kicker = '', sub = '', grid = [], links = [], primary = null;
            if (m.id === 'workDetailModal') {
                const v = vals(m, '#work-detail-grid>div');
                title = [find(v, '첫 번째 시간'), find(v, '두 번째 시간')].filter(x => x !== '선택안함' && x !== '미확인').join(' / ') || '시간 미설정';
                kicker = find(v, '이용 날짜') + ' · ' + find(v, '코트'); sub = find(v, '연결 세션');
                grid = [['실행 준비', find(v, '실행 준비')], ['폴더', find(v, '폴더')]];
                links = [['작업 정보 더보기', '대체 후보 · 실행 기록 · 관리', '↗', '#work-detail-grid']];
                primary = action(m, '.work-detail-actions .btn-filled');
            } else if (m.id === 'smDetailModal') {
                const v = vals(m, '#sm-detail-grid>div');
                title = read(m, '#sm-detail-name'); kicker = '계정 · ' + read(m, '#sm-detail-state'); sub = read(m, '#sm-detail-id');
                grid = [['연결 작업', find(v, '연결 작업')], ['예약 현황', find(v, '예약 현황')]];
                links = [['연결 작업 더보기', find(v, '연결 작업') + ' · 개별 작업 열기', '↗', '#sm-detail-tasks'], ['인증 정보 더보기', '세션 토큰 · Keystore 관리', '↗', '#sm-detail-grid']];
                primary = action(m, '.mg-detail-actions .btn-filled');
            } else if (m.id === 'hubDetailModal') {
                const v = vals(m, '.hub-detail-grid>div');
                title = read(m, '#hub-detail-title'); kicker = '실행 대상 세션'; sub = find(v, '인증 상태');
                grid = [['연결 작업', find(v, '연결 작업')], ['실행 상태', find(v, '실행 상태')]];
                links = [['연결 작업 더보기', find(v, '연결 작업') + ' · 상세 목록', '↗', '.hub-detail-heading'], ['예약 내역 더보기', find(v, '예약 조회') + ' · 서버 조회 기록', '↗', '.hub-detail-heading:nth-of-type(2)']];
                primary = action(m, '.hub-detail-actions .btn-filled');
            } else {
                const v = vals(m, '#rv-detail-grid>div');
                title = read(m, '#rv-detail-heading'); kicker = find(v, '이용 날짜') + ' · ' + read(m, '#rv-detail-state'); sub = find(v, '계정');
                grid = [['예약 상태', find(v, '예약 상태')], ['세션 상태', find(v, '세션 상태')]];
                links = [['예약 정보 더보기', '계정 정보 · 취소 관리', '↗', '#rv-detail-grid']];
                const cancel = action(m, '#rv-detail-cancel');
                primary = cancel && !cancel.hidden ? cancel : action(m, '#rv-detail-account');
            }
            let p = m.querySelector('.page-preview');
            if (!p) { p = node('div', 'page-preview'); m.querySelector('.modal-sheet')?.append(p); }
            p.replaceChildren();
            const hero = node('div', 'page-preview-hero'); hero.append(node('small', '', kicker), node('strong', '', title), node('p', '', sub)); p.append(hero);
            const g = node('div', 'page-preview-grid'); grid.forEach(v => { const e = node('div'); e.append(node('span', '', v[0]), node('b', '', v[1])); g.append(e); }); p.append(g);
            links.forEach(x => p.append(link(m, ...x)));
            const bar = node('div', 'page-preview-actions'); bar.append(button('닫기', 'btn-tonal', () => close(m)));
            const b = button(primary?.textContent.trim() || '전체 정보', primary?.classList.contains('btn-danger') ? 'btn-danger' : 'btn-filled', () => { if (primary) primary.click(); else full(m); });
            if (primary?.disabled) b.disabled = true;
            bar.append(b); p.append(bar);
        }
        function fit(m) { if (!opened(m) || m.classList.contains('page-full')) return; const s = m.querySelector('.modal-sheet'); if (s && s.getBoundingClientRect().height > (window.visualViewport?.height || innerHeight) - 8) full(m); }
        function full(m, anchor) {
            const wasCompact = m.classList.contains('page-compact');
            if (wasCompact) m.classList.remove('page-compact');
            if (!m.classList.contains('page-full')) m.classList.add('page-full');
            m.dataset.detailMode = 'full';
            m.scrollTop = 0;
            if (wasCompact && window.isTecoMotionActive?.()) {
                const s = m.querySelector('.modal-sheet');
                if (s) {
                    clearTimeout(s._teMorphTid);
                    s.classList.remove('te-morph-full');
                    void s.offsetWidth;
                    s.classList.add('te-morph-full');
                    s._teMorphTid = setTimeout(() => s.classList.remove('te-morph-full'), 260);
                }
            }
            if (anchor) requestAnimationFrame(() => { const e = m.querySelector(anchor); if (e) { const y = e.getBoundingClientRect().top - m.getBoundingClientRect().top + m.scrollTop - 12; if (y > 80) m.scrollTop = y; } });
        }
        function small(m) {
            const wasFull = m.classList.contains('page-full');
            if (wasFull) m.classList.remove('page-full');
            if (!m.classList.contains('page-compact')) m.classList.add('page-compact');
            m.dataset.detailMode = 'compact';
            m.scrollTop = 0;
            preview(m);
            if (wasFull && window.isTecoMotionActive?.()) {
                const p = m.querySelector('.page-preview');
                if (p) {
                    clearTimeout(p._teMorphTid);
                    p.classList.remove('te-morph-compact');
                    void p.offsetWidth;
                    p.classList.add('te-morph-compact');
                    p._teMorphTid = setTimeout(() => p.classList.remove('te-morph-compact'), 250);
                }
            }
            requestAnimationFrame(() => fit(m));
        }
        window._compactBackModal = m => { if (compactIds.has(m.id) && m.classList.contains('page-full')) { small(m); return true; } return false; };

        window.initPageDetailController = function () {
            const modals = Array.from(document.querySelectorAll('.modal-bg'));
            modals.forEach(m => {
                const h = m.querySelector('.modal-hdr');
                if (h && !h.querySelector('.page-back') && !['runCenterPage', 'axLogPage', 'rs-page'].includes(m.id)) {
                    const b = node('button', 'page-back'); b.type = 'button'; b.setAttribute('aria-label', '이전 화면');
                    b.innerHTML = '<span class="material-symbols-outlined">arrow_back</span>';
                    b.addEventListener('click', () => {
                        if (m.id === 'execOptionsPage' && window._execOptionsBack?.()) return;
                        if (m.id === 'modal' && window.twPrev) { window.twPrev(); return; }
                        if (m.id === 'appUpdateModal' && window.closeAppUpdateModal) { window.closeAppUpdateModal(); return; }
                        if (!window._compactBackModal(m)) close(m);
                    });
                    h.prepend(b);
                }
                if (fullIds.has(m.id) && !m.classList.contains('page-full')) m.classList.add('page-full');
            });
            const seen = new Set();
            let ob = null;
            function sync() {
                modals.forEach(m => {
                    if (opened(m)) {
                        if (!seen.has(m)) { seen.add(m); if (compactIds.has(m.id)) small(m); else if (fullIds.has(m.id)) full(m); else requestAnimationFrame(() => fit(m)); }
                    } else if (seen.has(m)) {
                        seen.delete(m);
                        if (m.classList.contains('page-compact')) m.classList.remove('page-compact');
                        if (!fullIds.has(m.id) && m.classList.contains('page-full')) m.classList.remove('page-full');
                        delete m.dataset.detailMode;
                    }
                });
                const c = $('confirmModal');
                if (c?.classList.contains('open')) {
                    requestAnimationFrame(() => { if (c.classList.contains('open') && c.querySelector('.confirm-modal-card')?.scrollHeight > (window.visualViewport?.height || innerHeight) - 24 && !c.classList.contains('long-confirm')) c.classList.add('long-confirm'); });
                } else if (c?.classList.contains('long-confirm')) {
                    c.classList.remove('long-confirm');
                }
                ob?.takeRecords?.();
            }
            if (typeof MutationObserver !== 'undefined') {
                ob = new MutationObserver(sync);
                modals.concat($('confirmModal')).filter(Boolean).forEach(m => ob.observe(m, { attributes: true, attributeFilter: ['class'] }));
            }
            window.addEventListener('resize', () => modals.filter(opened).forEach(fit));
        };
    })();

    /* === 10. 4-Step Task Wizard & Custom Fallback Builder (DBGTA 07~18 & Vault Aware) === */
    (function () {
        const $ = id => document.getElementById(id), m = $('modal'), v = id => ($(id)?.value || '').trim();
        let step = 0, high = 0, manualFolder = false, opening = false, editing = -1, fbList = [], fbSerial = 0;
        const labels = ['세션 선택', '예약 조건', '작업 정보', '최종 확인'];

        function fbKey(q) { return q.court + '|' + [q.time1, q.time2].filter(x => x && x !== '선택안함').sort().join('|'); }
        function parseSlotBounds(s) { const mt = String(s || '').match(/^(\d{1,2})\s*~\s*(\d{1,2})$/); return mt ? [+mt[1], +mt[2]] : null; }

        window.fbCandidates = function (t) {
            const out = [], seen = new Set();
            seen.add(fbKey({ court: t.court, time1: t.time1, time2: t.time2 || '선택안함' }));
            for (const x of (Array.isArray(t.fallbacks) ? t.fallbacks : []).slice(0, 3)) {
                if (!x || !['1코트', '2코트', '3코트', '4코트'].includes(x.court)) continue;
                const q = { court: x.court, time1: x.time1, time2: x.time2 || '선택안함' };
                const rs = [q.time1, q.time2].filter(z => z && z !== '선택안함').map(parseSlotBounds).filter(Boolean);
                const expected = q.time2 === '선택안함' ? 1 : 2;
                if (rs.length !== expected || rs.some(a => a[0] < 7 || a[1] > 18 || a[0] >= a[1])) continue;
                if (q.court === '4코트' && rs.some(a => a[0] === 7 || a[0] === 8)) continue;
                if (rs.length > 1 && rs[0][0] < rs[1][1] && rs[1][0] < rs[0][1]) continue;
                if (seen.has(fbKey(q))) continue;
                seen.add(fbKey(q)); out.push(q);
            }
            return out;
        };

        window.fbDraft = () => fbList.map(({ court, time1, time2 }) => ({ court, time1, time2 }));
        window.fbValidate = () => {
            const a = window.fbDraft();
            const p = { court: v('m_court'), time1: v('m_time1'), time2: v('m_time2') };
            return window.fbCandidates({ ...p, fallbacks: a }).length !== a.length ? '대체 후보의 4코트 오전 제한(07~09시) 또는 중복 시간대를 확인하세요.' : '';
        };

        function renderFbList() {
            const root = $('fb-list');
            if (!root) return;
            root.replaceChildren();
            fbList.forEach((q, i) => {
                const box = document.createElement('div'); box.className = 'fb-card';
                const head = document.createElement('div'); head.className = 'fb-cardhead';
                const title = document.createElement('b'); title.textContent = (i + 2) + '순위 지정'; head.append(title);
                [
                    ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>', '앞으로', -1],
                    ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 5v14m-6-6 6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>', '뒤로', 1],
                    ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" stroke-linecap="round" stroke-linejoin="round"/></svg>', '삭제', 0]
                ].forEach(([svgIcon, lbl, d]) => {
                    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = svgIcon;
                    b.setAttribute('aria-label', (i + 2) + '순위 ' + lbl);
                    b.disabled = (d < 0 && i === 0) || (d > 0 && i === fbList.length - 1);
                    b.onclick = () => { if (d) [fbList[i], fbList[i + d]] = [fbList[i + d], fbList[i]]; else fbList.splice(i, 1); renderFbList(); };
                    head.append(b);
                });
                const mkSel = (k, lbl, vals) => {
                    const d = document.createElement('div'); d.className = 'tw-field';
                    const l = document.createElement('label'); l.textContent = lbl;
                    const s = document.createElement('select'); s.id = `fb-${q.uid}-${k}`; l.htmlFor = s.id;
                    [...new Set([...vals, q[k]])].forEach(val => {
                        const o = document.createElement('option'); o.value = val; o.textContent = val === '선택안함' ? '없음' : val; s.append(o);
                    });
                    s.value = q[k];
                    s.addEventListener('change', () => { q[k] = s.value; syncFb(); });
                    d.append(l, s); return d;
                };
                const pair = document.createElement('div'); pair.className = 'fb-pair';
                pair.append(mkSel('time1', '첫 시간', ALL_TIME_SLOTS), mkSel('time2', '추가 시간', ['선택안함', ...ALL_TIME_SLOTS]));
                box.append(head, mkSel('court', '코트', ['1코트', '2코트', '3코트', '4코트']), pair);
                root.append(box);
            });
            const e = document.createElement('p'); e.className = 'fb-error'; e.id = 'fb-validation'; e.setAttribute('role', 'status'); root.append(e);
            syncFb();
        }
        function syncFb() {
            const n = fbList.length;
            const pol = $('m_fallback_policy')?.value || 'SAME_TIME_OTHER_COURT';
            const polLbl = pol === 'NONE' ? '자동 폴백 끄기' : pol === 'NEAR_TIME_ANY_COURT' ? '인접시간 자동' : '타코트 자동';
            if ($('fb-summary')) $('fb-summary').textContent = n ? `지정 ${n}개 → ${polLbl}` : `${polLbl} · 1순위 우선`;
            if ($('fb-add')) $('fb-add').disabled = n >= 3;
            if ($('fb-validation')) $('fb-validation').textContent = window.fbValidate();
        }
        window.fbAdd = function () {
            if (fbList.length >= 3) return;
            const p = { court: v('m_court'), time1: v('m_time1'), time2: v('m_time2') };
            const all = ['2코트', '1코트', '3코트', '4코트'].flatMap(c => [p.time1, ...ALL_TIME_SLOTS.filter(t => t !== p.time1)].map(t => ({ court: c, time1: t, time2: '선택안함' })));
            const q = all.find(x => window.fbCandidates({ ...p, fallbacks: [...window.fbDraft(), x] }).length === fbList.length + 1);
            if (!q) return;
            fbList.push({ ...q, uid: ++fbSerial });
            renderFbList();
        };

        function dateFolder() {
            const d = v('m_date'); if (!d) return '기본 그룹';
            const dt = parseLocalYmd(d); if (!dt) return '기본 그룹';
            return d + ' (' + ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()] + ')';
        }
        function getPickerAcc() {
            const p = $('m_account_picker');
            return p && p.value !== 'new' && p.value !== 'none' ? registeredAccounts[Number(p.value)] : null;
        }
        function getModalVaultStatus() {
            const acc = getPickerAcc();
            const task = editing >= 0 ? accountsData[editing] : null;
            const vid = acc?.id || task?.accountId || task?.id || (typeof _pendingTaskModalVaultId !== 'undefined' ? _pendingTaskModalVaultId : '');
            let nativeHasSess = false;
            let nativeHasPw = false;
            if (vid && window.AndroidBridge && window.AndroidBridge.getAccountCredentialStatusNative) {
                try {
                    const st = JSON.parse(window.AndroidBridge.getAccountCredentialStatusNative(vid) || '{}');
                    nativeHasSess = !!st.hasSession;
                    nativeHasPw = !!st.hasPassword;
                } catch (_) {}
            }
            const hasSess = !!(v('m_php') || nativeHasSess || (vid && window._pendingTaskModalSessionVid === vid) || (acc && hasAccountSession(acc)) || (task && hasAccountSession(task)));
            const hasPw = !!(v('m_user_pw') || nativeHasPw || acc?.hasPassword || task?.hasPassword || task?.userPw);
            return { acc, task, vid, hasSess, hasPw };
        }
        function hasCreds() {
            const st = getModalVaultStatus();
            return !!(st.hasSess || (v('m_user_id') && st.hasPw));
        }
        function authStateLabel() {
            const st = getModalVaultStatus();
            const acc = st.acc || st.task;
            const key = acc ? getAccountStableKey(acc) : (v('m_php') + '_' + v('m_uniq'));
            if (!hasCreds()) return '정보 부족';
            const s = liveSessionStatusStore[key] || (v('m_user_id') && liveSessionStatusStore[v('m_user_id')]) || acc?.sessionStatus || (st.hasSess ? 'VALID' : 'UNKNOWN');
            return s === 'VALID' ? '인증 정상' : s === 'EXPIRED' ? '인증 만료' : 'Keystore 저장됨';
        }
        function sessionName() { const acc = getPickerAcc(); return acc ? acc.name : (v('m_user_id') ? `직접 입력 (${v('m_user_id')})` : '직접 입력 계정'); }
        function setErr(t) { if ($('tw-error')) { $('tw-error').hidden = !t; $('tw-error').textContent = t || ''; } }
        function validStep(i) {
            if (isExecutionBusy()) return '대기 또는 실행 중에는 작업을 변경할 수 없습니다.';
            if (i === 0) {
                const p = $('m_account_picker');
                const acc = getPickerAcc();
                if (p && p.value !== 'new' && (!acc || p.selectedOptions[0]?.disabled)) return '등록 가능한 세션을 선택하세요.';
                if (!hasCreds()) return '아이디/비밀번호 또는 PHPSESSID를 입력하거나 자동 로그인을 진행하세요.';
                const candidate = { accountId: acc?.id || _pendingTaskModalVaultId || '', userId: v('m_user_id') || acc?.userId || '', phpsessid: v('m_php'), uniqid: v('m_uniq'), name: v('m_name') || acc?.name || '새 예약 작업' };
                if (isAccountAlreadyInTaskList(candidate, null, editing)) return '이미 다른 작업에 등록된 계정입니다 (1계정 1작업 원칙).';
            }
            if (i === 1) {
                if (!v('m_date') || !v('m_court') || !v('m_time1') || v('m_time1') === '선택안함') return '이용 날짜, 코트, 첫 번째 시간대를 지정하세요.';
                if (v('m_time1') === v('m_time2')) return '첫 번째 시간대와 추가 시간대를 서로 다르게 지정하세요.';
                if (v('m_court') === '4코트' && ([v('m_time1'), v('m_time2')].some(t => t === '07 ~ 08' || t === '08 ~ 09'))) return '4코트 07~09시는 운영 규정상 예약할 수 없습니다.';
                const fbErr = window.fbValidate();
                if (fbErr) return fbErr;
            }
            return '';
        }

        function buildReview() {
            const root = $('tw-review');
            if (!root) return;
            root.replaceChildren();
            const fbs = window.fbDraft();
            const pol = $('m_fallback_policy')?.value || 'SAME_TIME_OTHER_COURT';
            const polTxt = pol === 'NONE' ? '자동 폴백 안 함' : pol === 'NEAR_TIME_ANY_COURT' ? '인접 시간 전코트 대체' : '동일 시간 타코트 대체';
            const st = getModalVaultStatus();
            const storageLabel = st.hasSess ? 'Keystore 암호화' : (st.hasPw ? '자동 로그인 대기 (ID/PW 저장)' : '입력 필요');
            const rows = [
                ['연결 세션', 0, [['계정', sessionName()], ['인증 상태', authStateLabel()], ['저장 방식', storageLabel]]],
                ['예약 조건', 1, [['이용일', v('m_date') || '미설정'], ['코트', v('m_court')], ['첫 번째 시간', v('m_time1')], ['추가 시간', v('m_time2') === '선택안함' ? '없음' : v('m_time2')], ...fbs.map((x, idx) => [`${idx + 2}순위 지정`, `${x.court} · ${x.time1}${x.time2 === '선택안함' ? '' : ' / ' + x.time2}`]), ['자동 폴백', polTxt]]],
                ['작업 정보', 2, [['이름', v('m_name') || '새 예약 작업'], ['폴더', v('m_folder') || '기본 그룹']]]
            ];
            rows.forEach(([title, idx, data]) => {
                const g = document.createElement('div'); g.className = 'tw-review-group';
                const h = document.createElement('div'); h.className = 'tw-review-head'; h.textContent = title;
                const b = document.createElement('button'); b.type = 'button'; b.textContent = '수정'; b.onclick = () => goStep(idx);
                h.append(b); g.append(h);
                data.forEach(([k, val]) => {
                    const r = document.createElement('div'); r.className = 'tw-review-line';
                    const x = document.createElement('span'); x.textContent = k;
                    const y = document.createElement('b'); y.textContent = val;
                    r.append(x, y); g.append(r);
                });
                root.append(g);
            });
        }

        window.twSync = function () {
            if (!m || !m.classList.contains('open')) return;
            const s = authStateLabel();
            if ($('tw-session-name')) $('tw-session-name').textContent = sessionName();
            if ($('tw-session-desc')) $('tw-session-desc').textContent = s === '정보 부족' ? '인증 정보를 입력하거나 자동 로그인을 진행하세요.' : 'DBGTA 요청 전송 및 검증 준비 완료';
            if ($('m_acc_status_badge')) $('m_acc_status_badge').textContent = s;
            const icon = m.querySelector('.tw-status-icon');
            if (icon) icon.innerHTML = s === '인증 정상' || s === 'Keystore 저장됨'
                ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m5 13 4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
                : s === '인증 만료'
                    ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 8v5m0 3.5v.5" stroke-linecap="round"/></svg>'
                    : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9.5 9.5a2.7 2.7 0 0 1 5.2.9c0 1.8-2.7 2.1-2.7 3.8M12 17.5v.5" stroke-linecap="round"/></svg>';
            if ($('tw-time1-label')) $('tw-time1-label').textContent = v('m_time1');
            if ($('tw-extra-summary')) $('tw-extra-summary').textContent = v('m_time2') === '선택안함' ? '선택 안 함 · 최대 2타임' : v('m_time2');
            if ($('tw-preview-name')) $('tw-preview-name').textContent = v('m_name') || '새 예약 작업';
            if ($('tw-preview-sub')) $('tw-preview-sub').textContent = `${v('m_date') || '날짜 미지정'} · ${v('m_court')} · ${v('m_folder') || '기본 그룹'}`;
            if ($('tw-preview-time')) $('tw-preview-time').textContent = v('m_time1') || '—';
            if ($('tw-next')) $('tw-next').disabled = isExecutionBusy();
            syncFb();
            updateModalRuleWarning();
        };

        function goStep(n) {
            if (n < 0 || n > 3) return;
            if (n > step) {
                for (let i = step; i < n; i++) {
                    const t = validStep(i);
                    if (t) { setErr(t); if (i !== step) { goStep(i); setErr(t); } return; }
                }
            }
            const prevStep = step;
            step = n; high = Math.max(high, n); setErr('');
            const dirCls = n < prevStep ? 'tw-enter-back' : 'tw-enter';
            m.querySelectorAll('[data-tw-step]').forEach(e => {
                e.hidden = Number(e.dataset.twStep) !== n;
                e.classList.remove('tw-enter', 'tw-enter-back');
                if (!e.hidden) { void e.offsetWidth; e.classList.add(dirCls); }
            });
            m.querySelectorAll('[data-tw-go]').forEach(e => {
                const i = Number(e.dataset.twGo);
                e.disabled = i > high;
                e.setAttribute('aria-current', i === n ? 'step' : 'false');
            });
            if ($('tw-step-count')) $('tw-step-count').textContent = String(n + 1).padStart(2, '0') + ' / 04';
            if ($('tw-progress-caption')) $('tw-progress-caption').textContent = labels[n];
            if ($('tw-fill')) $('tw-fill').style.width = ((n + 1) * 25) + '%';
            if ($('tw-prev')) $('tw-prev').textContent = n === 0 ? '취소' : '이전 단계';
            if ($('tw-next')) $('tw-next').textContent = n === 3 ? (editing >= 0 ? '수정 저장' : '작업 등록') : '다음 단계 ›';
            window.twSync();
            if (n === 3) buildReview();
            m.scrollTop = 0;
        }
        window.twGo = n => { if (n <= high) goStep(n); };
        window.twPrev = () => { if (step > 0) goStep(step - 1); else closeModal(); };
        window.twNext = () => {
            if (step < 3) { goStep(step + 1); return; }
            for (let i = 0; i < 3; i++) { const t = validStep(i); if (t) { goStep(i); setErr(t); return; } }
            saveAccount();
        };
        window.twAutoFolder = () => { manualFolder = false; if ($('m_folder')) $('m_folder').value = dateFolder(); window.twSync(); };
        window.twRestoreFallbacks = list => {
            fbList = window.fbCandidates({ court: v('m_court'), time1: v('m_time1'), time2: v('m_time2'), fallbacks: Array.isArray(list) ? list : [] }).map(x => ({ ...x, uid: ++fbSerial }));
            renderFbList();
        };
        window.twInitOnOpen = (idx, task) => {
            opening = true; editing = idx; manualFolder = idx >= 0; step = 0; high = 0;
            fbList = (idx >= 0 && task ? window.fbCandidates(task) : []).map(x => ({ ...x, uid: ++fbSerial }));
            if ($('m_fallback_policy')) $('m_fallback_policy').value = (task && task.fallbackPolicy) || 'SAME_TIME_OTHER_COURT';
            renderFbList();
            const needCredOpen = !hasCreds();
            if ($('tw-credentials')) $('tw-credentials').open = needCredOpen;
            if ($('tw-extra')) $('tw-extra').open = v('m_time2') !== '선택안함';
            if ($('fb-panel')) $('fb-panel').open = fbList.length > 0;
            opening = false;
            goStep(0);
        };
        if (m) {
            m.addEventListener('input', e => { if (e.target.id === 'm_folder') manualFolder = true; setErr(''); window.twSync(); });
            m.addEventListener('change', e => { if (e.target.id === 'm_folder') manualFolder = true; window.twSync(); });
        }
    })();

    /* === 11. Run Center & Live Folio Telemetry Controller === */
    (function () {
        const $ = id => document.getElementById(id), page = $('runCenterPage');
        const esc = escapeHtml;
        const fmtTime = x => new Date(x).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
        const stageLabels = {
            prepare: '실행 준비', validate: '작업 정보 점검', attempt: '실서버 예약 전송 중',
            retry: '재시도 대기 중', commit: '실서버 예약 대조 검증 중', complete: '예약 확정',
            failed: '실패 / 점검', stopping: '중지 요청 처리 중', stopped: '실행 중지', finished: '실행 종료'
        };

        const RUN_HISTORY_STORAGE_KEY = 'teco_run_history_v1';

        function loadPersistedRunHistory() {
            try {
                const raw = localStorage.getItem(RUN_HISTORY_STORAGE_KEY);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                if (!Array.isArray(parsed)) return [];
                let changed = false;
                const clean = parsed.slice(0, 20).map(r => {
                    if (!r || typeof r !== 'object') return null;
                    if (!r.ended) {
                        changed = true;
                        r.ended = r.started || Date.now();
                        r.phase = 'stopped';
                        r.stopRequested = true;
                        if (Array.isArray(r.items)) {
                            r.items.forEach(it => {
                                if (it && (it.status === 'running' || it.status === 'pending')) {
                                    it.status = 'canceled';
                                    it.phase = 'stopped';
                                    it.reason = it.reason || '앱 재시작으로 실행 상태 종결';
                                }
                            });
                        }
                    }
                    return r;
                }).filter(Boolean);
                if (changed) {
                    try { localStorage.setItem(RUN_HISTORY_STORAGE_KEY, JSON.stringify(clean)); } catch (_) {}
                }
                return clean;
            } catch (_) {
                return [];
            }
        }

        function saveRunHistory() {
            const trimmed = hist.slice(0, 20);
            if (window.safeSetStorageJson) {
                window.safeSetStorageJson(RUN_HISTORY_STORAGE_KEY, trimmed);
            } else {
                try {
                    localStorage.setItem(RUN_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
                } catch (_) {}
            }
        }

        let view = 'check', filter = 'all', selectedRun = null, detail = null, extra = null, sig = '__unset__';
        let unreadResult = null, cardRun = null, prevPhase = '';
        const hist = loadPersistedRunHistory();
        if (hist.length > 0 && !hist[0].reservationSimulation) {
            cardRun = hist[0];
        }
        window._activeExecutionRun = null;
        window.rcClearHistory = function () {
            hist.length = 0;
            cardRun = null;
            unreadResult = null;
            selectedRun = null;
            detail = null;
            try { localStorage.removeItem(RUN_HISTORY_STORAGE_KEY); } catch (_) {}
            syncResultCard();
            syncFolioConsole();
            rcRender();
        };

        function taskInspect(t) {
            const acc = findAnyAccountByIdentifier(t.accountId || t.userId || t.name)?.acc;
            const key = acc ? getAccountStableKey(acc) : getAccountStableKey(t);
            const liveSt = String(liveSessionStatusStore[key] || (acc?.userId && liveSessionStatusStore[acc.userId]) || acc?.sessionStatus || (hasAccountSession(acc || t) ? 'VALID' : 'UNKNOWN')).toUpperCase();
            const execSt = window.TecoTaskStateMachine ? window.TecoTaskStateMachine.normalizeState(t.execState) : 'REGISTERED';
            const missing = !t.date || !t.court || !t.time1 || t.time1 === '선택안함';
            const dt = parseLocalYmd(t.date);
            const diffDays = typeof diffKstDays === 'function' ? diffKstDays(t.date) : null;
            const past = diffDays !== null ? diffDays < 0 : (!!dt && dt < new Date());
            const warns = getTaskValidationWarnings(t);
            const errWarn = warns.find(w => w.level === 'error');
            const serverConflict = typeof window.findSameDateReservationConflict === 'function'
                ? window.findSameDateReservationConflict(t, acc)
                : '';
            const fbs = window.fbCandidates ? window.fbCandidates(t) : [];
            let reason = '';
            if (t.vaultDecryptError || acc?.vaultDecryptError || liveSt === 'DECRYPT_ERROR') reason = 'Keystore 복호화 오류 (복구 필요)';
            else if (execSt === 'UNVERIFIED') reason = '이전 전송 결과 확인 불가 (실서버 확인 필요)';
            else if (execSt === 'RECOVERY_NEEDED') reason = '중단 복구 필요 (실서버 확인 필요)';
            else if (missing) reason = '예약 정보 누락';
            else if (!dt) reason = '날짜 형식 오류';
            else if (past) reason = '지난 이용일';
            else if (errWarn) reason = errWarn.text;
            else if (serverConflict) reason = serverConflict;
            else if (!hasAccountSession(acc || t) && !(t.userId && (t.hasPassword || t.userPw || acc?.hasPassword))) reason = '인증 정보 없음';
            else if (liveSt === 'EXPIRED' && !(t.hasPassword || t.userPw || acc?.hasPassword)) reason = '세션 만료 (재로그인 필요)';
            return {
                name: t.name || '이름 없는 작업', date: t.date || '미지정', court: t.court || '미지정',
                slot: [t.time1, t.time2].filter(x => x && x !== '선택안함').join(' / ') || '미지정',
                folder: t.folder || '기본 그룹', session: acc?.name || t.name || '연결 없음',
                taskId: t.id || null, sourceIndex: accountsData.findIndex(x => x === t || (t.id && x.id === t.id)),
                execState: execSt,
                reason, fallbackCount: fbs.length, status: 'pending', phase: 'prepare', events: [], attempt: 0, totalAttempts: 0
            };
        }
        window.txInspect = taskInspect;

        window.eoPreflight = function (mode) {
            const items = accountsData.filter(t => mode === 'all' || t.enabled !== false).map(taskInspect);
            return { total: items.length, bad: items.filter(r => r.reason).length };
        };

        function runCounts(r) {
            return {
                done: r.items.filter(i => i.status === 'done').length,
                failed: r.items.filter(i => i.status === 'failed').length,
                pending: r.items.filter(i => i.status === 'pending' || i.status === 'running').length,
                canceled: r.items.filter(i => i.status === 'canceled').length
            };
        }

        function elapsedStr(ms) {
            const sec = Math.max(0, Math.floor(ms / 1000));
            return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
        }

        window.rcStartRun = function (ts, modeLabel, isSim = false) {
            const items = ts.map((t, idx) => ({
                ...taskInspect(t),
                accountId: t.accountId || '',
                sourceIndex: accountsData.indexOf(t) >= 0 ? accountsData.indexOf(t) : idx,
                status: 'running', phase: 'attempt', sentAt: Date.now(), attempt: 1, totalAttempts: 1,
                primary: { court: t.court, slot: [t.time1, t.time2].filter(x => x && x !== '선택안함').join(' / ') },
                candidateTotal: 1 + (window.fbCandidates ? window.fbCandidates(t).length : 0),
                candidateRank: 1, events: [{ t: Date.now(), text: isSim ? '드라이런 시뮬레이션 시작' : '실서버 예약 요청 개시' }]
            }));
            const run = {
                id: nextUid('run'), started: Date.now(), ended: null, mode: modeLabel,
                items, attempts: retryCount, phase: 'attempt', current: 0, attempt: 1,
                stopRequested: false, parallel: true, dispatched: items.length,
                reservationSimulation: !!isSim
            };
            window._activeExecutionRun = run;
            hist.unshift(run);
            if (hist.length > 20) hist.pop();
            saveRunHistory();
            syncFolioConsole();
            lfUpdate();
            rcRender();
            return run;
        };

        window.rcUpdateRunItem = function (run, itemIdx, patch) {
            if (!run || !run.items[itemIdx]) return;
            const it = run.items[itemIdx];
            Object.assign(it, patch);
            if (patch.eventText) it.events.push({ t: Date.now(), text: patch.eventText });
            const runningList = run.items.filter(r => r.status === 'running');
            if (!run.stopRequested && !run.ended) {
                run.phase = runningList.some(r => r.phase === 'commit') ? 'commit' : runningList.some(r => r.phase === 'retry') ? 'retry' : runningList.length ? 'attempt' : 'finished';
                run.current = runningList.length ? run.items.indexOf(runningList[0]) : -1;
            }
            lfUpdate();
            rcRender();
        };

        window.rcFinishRun = function (run) {
            if (!run) return;
            run.ended = Date.now();
            run.phase = run.stopRequested ? 'stopped' : 'finished';
            if (window._activeExecutionRun === run) window._activeExecutionRun = null;
            saveRunHistory();
            cardRun = run;
            unreadResult = run.id;
            document.querySelector('.folio-history')?.setAttribute('data-unread', 'true');
            syncResultCard();
            syncFolioConsole();
            lfUpdate();
            rcRender();
        };

        window.rcRecordCompletedReport = function (report, modeLabel) {
            const items = (Array.isArray(report?.items) ? report.items : []).map(it => {
                const execSt = window.TecoTaskStateMachine
                    ? window.TecoTaskStateMachine.resolveReportItemState(it, !!report.cancelled)
                    : (it.status === 'COMPLETED' ? 'SUCCEEDED' : 'FAILED');
                const uiSt = execSt === 'SUCCEEDED' ? 'done' : (execSt === 'CANCELLED' ? 'canceled' : 'failed');
                return {
                    taskId: it.id || '', accountId: it.accountId || '', userId: it.userId || '',
                    name: it.name || it.userId || '작업', date: it.date || '', court: it.court || '',
                    slot: [it.time1, it.time2].filter(x => x && x !== '선택안함').join(' / '),
                    folder: it.folder || '기본 그룹', session: it.name || it.userId || '-',
                    status: uiSt,
                    execState: execSt,
                    serverVerified: it.serverVerified || '',
                    phase: uiSt === 'done' ? 'complete' : (uiSt === 'canceled' ? 'stopped' : 'failed'),
                    reason: uiSt === 'done' ? '' : (it.responseMsg || it.status),
                    attempt: it.attemptsUsed || 1, totalAttempts: it.attemptsUsed || 1,
                    bookingSlots: uiSt === 'done' ? (it.time2 && it.time2 !== '선택안함' ? 2 : 1) : 0,
                    candidateRank: it.fallbackUsed ? 2 : 1,
                    events: [{ t: Date.now(), text: it.responseMsg || it.status }]
                };
            });
            const run = { id: nextUid('run'), started: Date.now() - 500, ended: Date.now(), mode: modeLabel || '실행 기록', items, attempts: report.retryCount || retryCount, phase: 'finished', dispatched: items.length, reservationSimulation: false };
            hist.unshift(run);
            if (hist.length > 20) hist.pop();
            saveRunHistory();
            cardRun = run; unreadResult = run.id;
            syncResultCard();
            syncFolioConsole();
            return run;
        };

        window.tecoRunById = id => hist.find(r => r.id === id) || null;
        window.lfSnapshot = () => ({ run: window._activeExecutionRun || hist[0] || null, active: !!window._activeExecutionRun, waiting: isTimerWaiting, target: scheduledTargetTime, armedCount: resolveSchedulerTargets().length });

        function syncResultCard() {
            const e = $('resultPreviewCard');
            if (!e) return;
            const visible = !!cardRun && !window._activeExecutionRun && !isTimerWaiting;
            e.hidden = !visible;
            if (!cardRun) return;
            const c = runCounts(cardRun);
            if ($('rp-new')) $('rp-new').hidden = unreadResult !== cardRun.id;
            if ($('rp-time')) $('rp-time').textContent = new Date(cardRun.ended || Date.now()).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
            if ($('rp-status')) $('rp-status').textContent = c.canceled ? '실행 중지' : c.failed ? (c.done ? '일부 실패' : '예약 실패') : '예약 확정';
            if ($('rp-done')) $('rp-done').textContent = String(c.done);
            if ($('rp-failed')) $('rp-failed').textContent = String(c.failed);
            if ($('rp-canceled')) $('rp-canceled').textContent = String(c.canceled);
            if (e.dataset.run !== cardRun.id) {
                e.dataset.run = cardRun.id;
                if ($('rp-track')) $('rp-track').innerHTML = [[c.done, 'done'], [c.failed, 'failed'], [c.canceled, 'canceled']].filter(x => x[0] > 0).map(x => `<i class="${x[1]}" style="flex:${x[0]}"></i>`).join('');
            }
        }

        window.lfUpdate = function () {
            const s = window.lfSnapshot(), r = s.run, mini = $('lf-mini');
            const showMini = !!r && !s.waiting && s.active;
            if (mini) mini.hidden = !showMini;
            if (showMini) {
                const c = runCounts(r), total = r.items.length || 1, pct = Math.round(((c.done + c.failed + c.canceled) * 100) / total);
                if ($('lf-mini-next')) $('lf-mini-next').hidden = !r.ended;
                if ($('lf-mini-stage')) $('lf-mini-stage').textContent = stageLabels[r.phase] || '처리 중';
                if ($('lf-mini-progress')) $('lf-mini-progress').textContent = `${c.done + c.failed + c.canceled} / ${r.items.length}건`;
                if ($('lf-mini-task')) $('lf-mini-task').textContent = r.ended ? `성공 ${c.done} · 실패 ${c.failed}` : `${r.items.filter(i => i.status === 'running').length}건 병렬 실행 중`;
                if ($('lf-mini-fill')) $('lf-mini-fill').style.width = pct + '%';
            }
            const mon = $('lf-monitor');
            const showMon = page?.classList.contains('open') && !detail && !selectedRun && view === 'live' && (s.active || s.waiting);
            if (!mon) return;
            mon.hidden = !showMon;
            if (!showMon) return;
            const c = r ? runCounts(r) : { done: 0, failed: 0, pending: 0, canceled: 0 };
            const total = r?.items.length || 0;
            const pct = total ? Math.round(((c.done + c.failed + c.canceled) * 100) / total) : 0;
            if ($('lf-mode')) $('lf-mode').textContent = s.waiting ? '예약 대기' : (r?.mode || '실시간 실행');
            if ($('lf-clock')) $('lf-clock').textContent = s.waiting ? ($('countdown')?.textContent || '--') : elapsedStr((r?.ended || Date.now()) - (r?.started || Date.now()));
            if ($('lf-title')) $('lf-title').textContent = s.waiting ? '예약 대기 중' : (r?.ended ? '실행 종료' : '실행 중');
            if ($('lf-stage')) $('lf-stage').textContent = s.waiting ? '목표 시각 도달 시 정밀 발송' : (stageLabels[r?.phase] || '처리 중');
            if ($('lf-progress')) $('lf-progress').textContent = s.waiting ? `대상 ${s.armedCount}건` : `${c.done + c.failed + c.canceled} / ${total}건`;
            if ($('lf-percent')) $('lf-percent').textContent = s.waiting ? '대기' : pct + '%';
            if ($('lf-fill')) $('lf-fill').style.width = (s.waiting ? 0 : pct) + '%';
            if ($('lf-done')) $('lf-done').textContent = String(c.done);
            if ($('lf-failed')) $('lf-failed').textContent = String(c.failed);
            if ($('lf-pending')) $('lf-pending').textContent = String(s.waiting ? s.armedCount : c.pending);
            if ($('lf-canceled')) $('lf-canceled').textContent = String(c.canceled);
            if ($('lf-stop')) { $('lf-stop').hidden = s.waiting || !!r?.ended; $('lf-stop').disabled = !!r?.stopRequested; }
            if ($('lf-wait-stop')) $('lf-wait-stop').hidden = !s.waiting;
            const stepIdx = s.waiting ? 0 : ({ prepare: 0, validate: 0, attempt: 1, retry: 1, commit: 2, complete: 2, finished: 3, stopped: 3 }[r?.phase] ?? 1);
            document.querySelectorAll('#lf-steps span').forEach((e, i) => { e.classList.toggle('active', i === stepIdx); e.classList.toggle('past', i < stepIdx); });
        };

        window.lfStop = async function () {
            const run = window._activeExecutionRun;
            if (!run || run.stopRequested) return;
            if (!await showConfirmModal('실행 중지', '진행 중인 병렬 작업을 안전하게 중지할까요?', '중지', true, 'stop')) return;
            run.stopRequested = true;
            window._stopJsBatchRequested = true;
            run.phase = 'stopping';
            cancelActiveMultiAgentBatch();
            lfUpdate();
        };

        window.lfNext = () => { if (!isExecutionBusy()) openExecMore('execTimePage'); };
        window.openLatestResult = () => { if (!cardRun || isExecutionBusy()) return; openRunCenter('history'); rcRun(cardRun.id); };

        window.syncFolioConsole = function () {
            const root = $('folioExec');
            if (!root) return;
            const stText = $('sched-status')?.textContent || '실행 전';
            const phase = isTimerWaiting ? 'waiting' : (window._activeExecutionRun || stText.includes('전송 중')) ? 'running' : (cardRun || stText.includes('완료') || stText.includes('확정') || stText.includes('실패')) ? 'done' : 'ready';
            root.dataset.state = phase;
            if (prevPhase !== phase) {
                const copy = {
                    ready: ['01 / STANDBY', '실행 준비', '예약 작업과 목표 실행 시각을 확인하세요.'],
                    waiting: ['02 / SCHEDULED', '예약 대기 중', 'T-35s 예열 및 지정 시각 정밀 발송 대기중입니다.'],
                    running: ['03 / PROCESSING', '예약 요청 중', '스웜 워커가 병렬 예약 요청을 처리하고 있습니다.'],
                    done: ['04 / COMPLETE', '실행을 마쳤어요', '아래 결과 카드 또는 실행 센터에서 상세 확인하세요.']
                }[phase];
                if ($('folio-index')) { $('folio-index').textContent = copy[0]; window.tecoAnimateEnter?.($('folio-index'), 'te-state-pulse', 260); }
                if ($('folio-headline')) { $('folio-headline').textContent = copy[1]; window.tecoAnimateEnter?.($('folio-headline'), 'te-state-pulse', 260); }
                if ($('folio-description')) $('folio-description').textContent = copy[2];
                prevPhase = phase;
            }
            const sessRows = getExecutionSessionRows();
            const cReady = sessRows.filter(r => r.prepared && !r.waiting && !r.check).length;
            const cWait = sessRows.filter(r => r.waiting).length;
            const cCheck = sessRows.filter(r => r.check).length;
            const cIdle = sessRows.filter(r => !r.targets.length && !r.check && !r.waiting).length;
            const setTxt = (id, v) => { const e = $(id); if (e && e.textContent !== String(v)) e.textContent = String(v); };
            setTxt('tx-ready', cReady); setTxt('tx-waiting', cWait); setTxt('tx-check', cCheck); setTxt('tx-idle', cIdle);
            setTxt('exec-ready', cReady); setTxt('exec-waiting', cWait); setTxt('exec-check', cCheck); setTxt('polish-idle', cIdle);
            setTxt('folio-session-total', sessRows.length);
            setTxt('folio-session-summary', `준비 ${cReady} · 대기 ${cWait} · 점검 ${cCheck} · 제외 ${cIdle}`);
            if ($('tx-bar-ready')) $('tx-bar-ready').style.flex = String(cReady);
            if ($('tx-bar-waiting')) $('tx-bar-waiting').style.flex = String(cWait);
            if ($('tx-bar-check')) $('tx-bar-check').style.flex = String(cCheck);
            if ($('tx-bar-idle')) $('tx-bar-idle').style.flex = String(cIdle);

            const targetCount = resolveSchedulerTargets().length;
            setTxt('exec-target-count', targetCount);
            setTxt('sched-tasks', accountsData.length);
            setTxt('folio-target-summary', schedTarget === 'all' ? `전체 작업 · ${accountsData.length}건` : `직접 지정 · ${targetCount}건`);
            setTxt('folio-option-summary', `스웜 ×${agentSwarmConfig.agentCount}${agentSwarmConfig.enableScout ? ' 정찰' : ''} · ${retryCount}회 · 시계${serverConfig.clockSyncEnabled ? 'ON' : 'OFF'}`);
            setTxt('folio-time-text', $('targetTime')?.value || '--:--:--');
            setTxt('folio-rem-label', phase === 'waiting' ? '남은 시간' : '대기 타이머');
            const netSt = window._liveNetworkState || (() => {
                try {
                    if (window.AndroidBridge && window.AndroidBridge.getNetworkStateNative) {
                        return JSON.parse(window.AndroidBridge.getNetworkStateNative() || '{}');
                    }
                } catch (_) {}
                return null;
            })();
            const execDot = $('exec-dot');
            if (netSt && netSt.isOnline === false) {
                setTxt('sched-env-label', window.AndroidBridge ? 'ANDROID · 오프라인' : '오프라인');
                if (execDot) { execDot.className = 'nx-dot is-offline'; }
            } else if (netSt && String(netSt.transport || '').startsWith('CELLULAR')) {
                setTxt('sched-env-label', 'ANDROID · 모바일 데이터');
                if (execDot) { execDot.className = 'nx-dot is-cellular'; }
            } else if (netSt && String(netSt.transport || '').startsWith('WIFI')) {
                setTxt('sched-env-label', 'ANDROID · Wi-Fi');
                if (execDot) { execDot.className = 'nx-dot is-online'; }
            } else {
                setTxt('sched-env-label', window.AndroidBridge ? 'ANDROID NATIVE' : '실시간 콘솔');
                if (execDot) { execDot.className = 'nx-dot'; }
            }
            setTxt('nx-now-sub', `에이전트 ×${agentSwarmConfig.agentCount} · ${isBgEnabled ? '백그라운드' : '포그라운드'}`);
            ['opt-target-all', 'opt-target-sel'].forEach((id, i) => {
                const b = $(id); if (b) { b.classList.toggle('selected', schedTarget === (i ? 'sel' : 'all')); b.setAttribute('aria-pressed', String(schedTarget === (i ? 'sel' : 'all'))); }
            });
            const tVal = $('targetTime')?.value || '';
            if (tVal) {
                const nowMs = Date.now();
                const calc = typeof computeRawAndAdjustedScheduleTimes === 'function' ? computeRawAndAdjustedScheduleTimes(tVal, nowMs) : null;
                const tgtMs = isTimerWaiting && scheduledTargetTime ? scheduledTargetTime : (calc ? calc.rawTargetMs : nowMs);
                const kstNow = typeof getKstNowParts === 'function' ? getKstNowParts(nowMs) : null;
                const kstTgt = typeof getKstNowParts === 'function' ? getKstNowParts(tgtMs) : null;
                if (kstNow && kstTgt) {
                    setTxt('polish-target-day', (kstTgt.ymd === kstNow.ymd ? '오늘' : '내일') + ' · ' + kstTgt.month + '.' + kstTgt.day);
                }
            } else setTxt('polish-target-day', '시각 미설정');

            const selLen = accountsData.filter(t => t.enabled !== false).length;
            const busy = isExecutionBusy();
            if ($('schedBtn')) $('schedBtn').disabled = !!window._activeExecutionRun || (!isTimerWaiting && (!accountsData.length || (schedTarget === 'sel' && !selLen) || !tVal));
            if ($('btnRunAll')) $('btnRunAll').disabled = busy || !accountsData.length;
            if ($('btnRunSel')) $('btnRunSel').disabled = busy || !selLen;
            if ($('targetTime')) $('targetTime').disabled = busy;
            if ($('runEntryDot')) $('runEntryDot').classList.toggle('active', !!window._activeExecutionRun || isTimerWaiting);
            if ($('runEntryLabel')) $('runEntryLabel').textContent = window._activeExecutionRun || isTimerWaiting ? '진행 상황' : hist.length ? (unreadResult === hist[0]?.id ? '새 결과' : '최근 결과') : '실행 센터';
            syncResultCard();
        };

        function rcRender() {
            if (!page || !page.classList.contains('open')) return;
            const arr = resolveSchedulerTargets().map(taskInspect), bad = arr.filter(r => r.reason), latest = window._activeExecutionRun || hist[0];
            let h = '', title = '실행 센터';
            const btn = (t, act, filled) => `<button type="button" class="btn ${filled ? 'btn-filled' : 'btn-tonal'}" onclick="${act}">${esc(t)}</button>`;
            const hero = (k, t, sub, stats) => `<div class="rc-hero"><div class="rc-kicker">${esc(k)}</div><h2>${esc(t)}</h2><p class="rc-note">${esc(sub)}</p>${stats ? `<div class="rc-metrics">${stats.map(a => `<div><b>${esc(a[0])}</b><small>${esc(a[1])}</small></div>`).join('')}</div>` : ''}</div>`;
            const row = (icon, t, sub, stTxt, act, ok) => `<button type="button" class="rc-row" onclick="${act}"><span class="rc-symbol">${esc(icon)}</span><span><strong>${esc(t)}</strong><small>${esc(sub)}</small></span><span class="rc-status ${ok ? 'ok' : ''}">${esc(stTxt)} ›</span></button>`;

            if (detail) {
                const item = detail.id === 'check' ? arr[detail.i] : (hist.find(r => r.id === detail.id) || latest)?.items[detail.i];
                if (!item) { detail = null; return rcRender(); }
                title = '작업 상세';
                const itemMeta = window.TecoTaskStateMachine && item.execState ? window.TecoTaskStateMachine.getMeta(item.execState) : null;
                const itemSrcIdx = item.sourceIndex >= 0 ? item.sourceIndex : accountsData.findIndex(t =>
                    (item.taskId && t.id === item.taskId) ||
                    (item.accountId && t.accountId === item.accountId && (!item.date || t.date === item.date))
                );
                const canVerifyRecover = !!(itemMeta && itemMeta.canVerifyRecover && itemSrcIdx >= 0);
                h = hero(detail.id === 'check' ? '사전 점검' : (itemMeta ? itemMeta.label : (stageLabels[item.phase] || item.status)), item.name, item.reason || '예약 및 검증 정보') +
                    `<div class="rc-detail-grid">${[['이용 날짜', item.date], ['코트', item.court], ['시간', item.slot], ['세션', item.session], ['폴더', item.folder], ['상태', itemMeta ? itemMeta.label : item.status], ['시도 횟수', item.totalAttempts || item.attempt || 0]].map(x => `<div><small>${esc(x[0])}</small><b>${esc(x[1])}</b></div>`).join('')}</div>` +
                    `<div class="rc-section">처리 타임라인</div>${item.events.length ? item.events.map(e => `<div class="rc-event">${esc(e.text)}<small>${esc(fmtTime(e.t))}</small></div>`).join('') : '<div class="rc-empty">기록 없음</div>'}` +
                    `<div class="rc-actions">${canVerifyRecover ? btn('실서버 확인 복구', `closeRunCenter();window.recoverTaskViaServerVerify?.(${itemSrcIdx})`, true) : ''}${btn('작업 관리', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('tasks')")}${btn('세션 관리', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('accounts')", !canVerifyRecover)}</div>`;
            } else if (selectedRun) {
                const r = hist.find(x => x.id === selectedRun) || hist[0];
                if (unreadResult === r?.id) { unreadResult = null; syncResultCard(); }
                const c = runCounts(r);
                title = r?.ended ? '예약 실행 결과' : '진행 상황';
                h = hero(r.mode, c.failed ? (c.done ? '일부 성공' : '실행 실패') : '예약 확정', `전체 ${r.items.length}건 · 소요 ${((r.ended || Date.now()) - r.started) / 1000}초`, [[c.done, '성공'], [c.failed, '실패'], [c.canceled, '중지']]) +
                    `<div class="rc-list">${r.items.map((it, idx) => { const stMeta = window.TecoTaskStateMachine && it.execState ? window.TecoTaskStateMachine.getMeta(it.execState) : null; const stTxt = stMeta ? stMeta.label : (it.status === 'done' ? '성공' : it.status === 'failed' ? '실패' : '진행'); return row(it.status === 'done' ? '✓' : it.status === 'failed' ? '!' : '·', it.name, `${it.date} · ${it.court} · ${it.slot}${it.reason ? ' · ' + it.reason : ''}`, stTxt, `rcItem('${r.id}',${idx})`, it.status === 'done'); }).join('')}</div>` +
                    `<div class="rc-actions">${(c.failed > 0 || c.canceled > 0) ? btn('실패·중지 재시도', `rcRetryRunFailed('${r.id}')`, true) : ''}${btn('예약 내역', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('resv')")}${btn('실행 로그', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('logs')")}${btn('닫기', 'closeRunCenter()')}</div>`;
            } else if (view === 'check') {
                h = hero('실행 전 검토', bad.length ? `점검 필요 ${bad.length}건` : (arr.length ? '실행 준비 완료' : '실행 대상 없음'), '세션 인증, DBGTA 운영시간(07~18), 4코트 오전 제한을 점검합니다.', [[arr.length, '실행 대상'], [arr.length - bad.length, '준비 정상'], [bad.length, '점검 필요']]) +
                    `<div class="rc-list">${arr.map((it, n) => row(it.reason ? '!' : '✓', it.name, `${it.date} · ${it.court} · ${it.session}`, it.reason ? '점검' : '정상', `rcItem('check',${n})`, !it.reason)).join('')}</div>` +
                    `<div class="rc-actions">${btn('작업 관리', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('tasks')")}${btn('실행 화면', "window._cancelExecOptionsChild?.();closeRunCenter();switchTab('sched')", true)}</div>`;
            } else if (view === 'history') {
                h = hero('실행 기록 보관함', hist.length + '건 기록', '실서버 예약 실행 및 백그라운드 알람 결과 기록입니다.') +
                    `<div class="rc-list">${hist.length ? hist.map(r => { const c = runCounts(r); return row(r.ended ? '✓' : '·', fmtTime(r.started), `${r.mode} · 성공 ${c.done} / 실패 ${c.failed}`, r.items.length + '건', `rcRun('${r.id}')`, c.done > 0); }).join('') : '<div class="rc-empty">실행 기록이 아직 없습니다.</div>'}</div>`;
            } else if (view === 'issues') {
                h = hero('문제 해결', bad.length ? `${bad.length}건 점검 필요` : '모두 정상', '인증 만료 또는 DBGTA 규칙 위반이 있는 작업을 표시합니다.') +
                    `<div class="rc-list">${bad.length ? bad.map((it, n) => row('!', it.name, `${it.session} · ${it.reason}`, '확인', `rcItem('check',${arr.indexOf(it)})`, false)).join('') : '<div class="rc-empty">점검이 필요한 작업이 없습니다.</div>'}</div>`;
            } else {
                h = !window._activeExecutionRun && !isTimerWaiting ? hero('실시간 모니터', '현재 실행 없음', '실행 탭에서 예약 스케줄러 시작 또는 즉시 실행 시 실시간 진행률이 여기에 표시됩니다.') : '';
            }
            if ($('rc-title')) $('rc-title').textContent = title;
            if ($('rc-tabs')) $('rc-tabs').hidden = !!(detail || selectedRun);
            document.querySelectorAll('[data-rc]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rc === view)));
            if ($('rc-content') && (h !== sig || (h === '' && $('rc-content').childElementCount > 0))) {
                $('rc-content').innerHTML = h;
                sig = h;
                if (rcStageMotion) {
                    const stageMotion = rcStageMotion;
                    rcStageMotion = '';
                    window.tecoAnimateEnter?.($('rc-content'), stageMotion, 250);
                    window.tecoStaggerList?.($('rc-content'), '.rc-row');
                }
            }
            lfUpdate();
        }
        let rcStageMotion = '';
        window.rcRender = rcRender;
        window.openRunCenter = function (v) { view = v === 'auto' ? (window._activeExecutionRun || isTimerWaiting ? 'live' : hist.length ? 'history' : 'check') : v; selectedRun = null; detail = null; extra = null; rcStageMotion = ''; window._safeModalOpen(page); sig = '__unset__'; rcRender(); };
        window.closeRunCenter = () => { detail = null; selectedRun = null; rcStageMotion = ''; window._safeModalClose(page, 210); window._restoreExecOptionsChild?.('runCenterPage'); };
        window.rcBack = () => { rcStageMotion = 'te-step-back'; if (detail) { detail = null; sig = '__unset__'; rcRender(); return; } if (selectedRun) { selectedRun = null; sig = '__unset__'; rcRender(); return; } rcStageMotion = ''; closeRunCenter(); };
        window.rcView = v => { const order = ['check', 'live', 'history', 'issues']; const pi = order.indexOf(view), ni = order.indexOf(v); rcStageMotion = (pi >= 0 && ni >= 0 && ni !== pi) ? (ni < pi ? 'te-step-back' : 'te-step-fwd') : 'te-panel-enter'; view = v; selectedRun = null; detail = null; sig = '__unset__'; rcRender(); };
        window.rcRun = id => { rcStageMotion = 'te-step-fwd'; selectedRun = id; detail = null; sig = '__unset__'; rcRender(); };
        window.rcItem = (id, i) => { rcStageMotion = 'te-step-fwd'; detail = { id, i }; sig = '__unset__'; rcRender(); };
        window.rcRetryRunFailed = async function (runId) {
            if (isExecutionBusy()) {
                showToast('실행 중', 'hourglass_top', '현재 예약 대기 또는 실행이 진행 중입니다.', 'warn');
                return;
            }
            const r = hist.find(x => x.id === runId);
            if (!r) return;
            const retryItems = r.items.filter(it => it.status !== 'done');
            const retryTargets = [];
            const seen = new Set();
            let skippedUnverified = 0;
            retryItems.forEach(it => {
                if (it.execState === 'UNVERIFIED' || it.execState === 'RECOVERY_NEEDED') {
                    skippedUnverified++;
                    return;
                }
                const task = accountsData[it.sourceIndex] || accountsData.find(t =>
                    (it.taskId && t.id === it.taskId) ||
                    (it.accountId && t.accountId === it.accountId) ||
                    (it.name && t.name === it.name && (!it.date || t.date === it.date))
                );
                if (task && (task.execState === 'UNVERIFIED' || task.execState === 'RECOVERY_NEEDED')) {
                    skippedUnverified++;
                    return;
                }
                if (task && !seen.has(task)) {
                    seen.add(task);
                    retryTargets.push(task);
                }
            });
            if (!retryTargets.length) {
                window.openDetailNotice?.(
                    skippedUnverified > 0 ? '실서버 확인 먼저 필요' : '재시도 대상 없음',
                    skippedUnverified > 0
                        ? '결과 확인 불가 또는 복구 필요 상태 작업은 중복 예약을 막기 위해 먼저 실서버 예약 확인 후 재시도해야 합니다.'
                        : '삭제되었거나 일치하는 예약 작업을 찾을 수 없습니다.'
                );
                return;
            }
            const ok = await showConfirmModal(
                '미완료 작업 재시도',
                `실패·중지된 ${retryTargets.length}건에 대해 지금 바로 다시 예약을 시도할까요?`,
                '재시도 시작', false, 'refresh'
            );
            if (!ok) return;
            selectedRun = null;
            detail = null;
            view = 'live';
            executeBatch(retryTargets, { modeLabel: '실패·중지 재시도' });
        };
    })();

    /* === 12. ExecOptions / WorkTarget / SessionReady Controllers === */
    (function () {
        const $ = id => document.getElementById(id), page = $('execOptionsPage');
        let policy = localStorage.getItem('teco_exec_policy') || 'continue', slView = 'home', childModal = null, returnSlView = null;

        window.ndPolicy = () => policy;
        window._cancelExecOptionsChild = () => { childModal = null; returnSlView = null; };
        window._restoreExecOptionsChild = (id) => {
            if (childModal === id && id !== 'execOptionsPage') {
                childModal = null;
                openExecMore('execOptionsPage');
            }
        };
        window.openExecMore = function (id) {
            const m = $(id); if (!m) return;
            if (id === 'execOptionsPage' && !returnSlView) childModal = null;
            if ($('execTimePageValue')) $('execTimePageValue').textContent = $('targetTime')?.value || '미설정';
            if (!m.classList.contains('page-full')) m.classList.add('page-full');
            window._safeModalOpen(m);
            m.scrollTop = 0;
            if (id === 'execOptionsPage') { slOpen(returnSlView || 'home', false); returnSlView = null; }
            if (id === 'execWorkPage') txOpenInit();
            if (id === 'execSessionPage') txRenderSessions();
        };
        window.closeExecMore = function (id) {
            const m = $(id); if (!m) return;
            if (childModal === id && id !== 'execOptionsPage') {
                const delay = window._tecoAnimDelay?.(210) ?? 0;
                if (m.style) m.style.zIndex = '160';
                window._safeModalClose(m, delay);
                const optsPage = $('execOptionsPage');
                window._restoreExecOptionsChild?.(id);
                if (optsPage?.style) {
                    const sheet = optsPage.querySelector?.('.modal-sheet');
                    if (sheet) {
                        sheet.style.transition = 'none';
                        void sheet.offsetWidth;
                        requestAnimationFrame?.(() => { sheet.style.transition = ''; });
                    }
                }
                return;
            }
            window._safeModalClose(m, 210);
            window._restoreExecOptionsChild?.(id);
        };
        window._execOptionsBack = () => { if (slView && slView !== 'home') { slOpen('home'); return true; } return false; };
        window.slOpen = function (v, animateSub = true) {
            const prevSl = slView;
            slView = v;
            const titles = { home: '세부 실행 설정', target: '실행 대상 및 시각', policy: '스웜 · 재시도 정책', fallback: '대체 예약 전략', engine: '서버 · 시계 · 알람', conditions: '실행 조건', reset: '설정 초기화' };
            let targetSec = null;
            page?.querySelectorAll('[data-sl-view]').forEach(e => {
                const match = e.dataset.slView === v;
                e.hidden = !match;
                if (match) targetSec = e;
            });
            const h3 = page?.querySelector('.modal-hdr h3');
            if (h3) h3.textContent = titles[v] || '세부 실행 설정';
            if (page) page.scrollTop = 0;
            if (animateSub && targetSec && prevSl !== v) {
                window.tecoAnimateEnter?.(targetSec, v === 'home' ? 'sl-enter-back' : 'sl-enter', 240);
            }
            syncOptionsUI();
        };
        window.eoSet = function (k, v) {
            if (isExecutionBusy()) { showToast('대기·실행 중 변경 불가', 'error', '', 'warn'); return; }
            if (k === 'scope') setSchedTarget(v);
            else if (k === 'retry') setRetryCount(v);
            else if (k === 'bg') setBgDaemonMode(v);
            else if (k === 'preset') setSmartPreset(v);
            else if (k === 'policy') { policy = v; localStorage.setItem('teco_exec_policy', v); }
            syncOptionsUI();
            syncFolioConsole();
        };
        window.eoTime = v => { if (isExecutionBusy() || !v) return; if ($('targetTime')) $('targetTime').value = v; onTimeInputChange(); syncOptionsUI(); };
        window.eoNavigate = v => {
            returnSlView = slView;
            childModal = ({ work: 'execWorkPage', time: 'execTimePage', check: 'runCenterPage', server: 'serverConfigModal' })[v];
            if (page) { page.classList.remove('open'); page.style.display = 'none'; }
            if (v === 'work') openExecMore('execWorkPage');
            else if (v === 'time') openExecMore('execTimePage');
            else if (v === 'check') openRunCenter('check');
            else if (v === 'server') openServerConfigModal();
        };
        window.eoReset = async function () {
            if (isExecutionBusy()) return;
            if (!await showConfirmModal('실행 옵션 기본값 복원', '실행 범위(전체), 목표 시각, 스웜(안전 1x · 3회), 백그라운드 ON, 시계 보정 ON으로 복원합니다.', '복원', false, 'restart_alt')) return;
            setSchedTarget('all'); setRetryCount(3); setBgDaemonMode(true); setSwarmStrategyPreset('safe'); setClockSyncMode(true);
            setSmartPreset('next_min_00'); policy = 'continue'; localStorage.setItem('teco_exec_policy', 'continue');
            syncOptionsUI(); syncFolioConsole();
        };
        function syncPermissionStatusUI() {
            let batteryOk = true, exactOk = true, notifOk = true, hasBridge = false;
            let st = {};
            try {
                if (window.AndroidBridge && window.AndroidBridge.getSchedulerStatusNative) {
                    hasBridge = true;
                    st = JSON.parse(window.AndroidBridge.getSchedulerStatusNative() || '{}') || {};
                    if (typeof st.batteryOptimizationIgnored === 'boolean') batteryOk = st.batteryOptimizationIgnored;
                    if (typeof st.canScheduleExactAlarms === 'boolean') exactOk = st.canScheduleExactAlarms;
                    if (typeof st.canPostNotifications === 'boolean') notifOk = st.canPostNotifications;
                }
            } catch (_) {}

            const applyPermRow = (stateId, btnId, ok, okMsg, badMsg) => {
                const stEl = $(stateId), btnEl = $(btnId);
                if (stEl) stEl.textContent = !hasBridge ? '앱 환경에서 자동 점검' : (ok ? okMsg : badMsg);
                if (btnEl) {
                    btnEl.textContent = ok ? '허용 완료' : '권한 허용';
                    btnEl.classList.toggle('granted', ok);
                    btnEl.disabled = !hasBridge || ok;
                }
            };
            [
                ['perm-notif-state', 'perm-notif-btn', notifOk, '허용됨 (알림 표시 가능)', '거부됨 · 알림 권한 허용 필요'],
                ['settings-perm-notif-state', 'settings-perm-notif-btn', notifOk, '허용됨 (알림 표시 가능)', '거부됨 · 알림 권한 허용 필요'],
                ['perm-battery-state', 'perm-battery-btn', batteryOk, '허용됨 (절전 제외)', '제한됨 · 절전 해제 권장'],
                ['settings-perm-battery-state', 'settings-perm-battery-btn', batteryOk, '허용됨 (절전 제외)', '제한됨 · 절전 해제 권장'],
                ['perm-exact-state', 'perm-exact-btn', exactOk, '허용됨 (정확한 알람)', '미허용 · 정밀 알람 허용 필요'],
                ['settings-perm-exact-state', 'settings-perm-exact-btn', exactOk, '허용됨 (정확한 알람)', '미허용 · 정밀 알람 허용 필요']
            ].forEach(args => applyPermRow(...args));

            const rawTier = String(st.executionTier || '').toUpperCase();
            const standbyLabel = String(st.appStandbyBucketLabel || 'UNKNOWN').toUpperCase();
            const bgRestricted = !!st.isBackgroundRestricted;
            const powerSave = !!st.isPowerSaveMode;
            const dozeIdle = !!st.isDeviceIdleMode;
            const lastAlarmMode = String(st.lastAlarmMode || '');
            const lastPolicyError = String(st.lastPolicyError || '').trim();
            const warnings = Array.isArray(st.warnings) ? st.warnings.filter(Boolean) : [];
            const tier = (rawTier === 'BLOCKED' || rawTier === 'DEGRADED' || rawTier === 'OPTIMAL')
                ? rawTier
                : ((bgRestricted || standbyLabel === 'RESTRICTED')
                    ? 'BLOCKED'
                    : ((!batteryOk || !exactOk || !notifOk || powerSave || dozeIdle || !!lastPolicyError)
                        ? 'DEGRADED'
                        : 'OPTIMAL'));

            const applyPolicyCard = (cardId, prefix) => {
                const card = $(cardId);
                if (!card) return;
                const tierEl = $(prefix + 'policy-tier');
                const badgeEl = $(prefix + 'policy-badge');
                const metaEl = $(prefix + 'policy-meta');
                const errEl = $(prefix + 'policy-error');
                const guideEl = $(prefix + 'policy-guide');
                const gTitleEl = $(prefix + 'policy-guide-title');
                const gStepsEl = $(prefix + 'policy-guide-steps');
                const battBtn = $(prefix + 'policy-battery-btn');
                const saverBtn = $(prefix + 'policy-saver-btn');

                if (!hasBridge) {
                    card.dataset.tier = 'optimal';
                    if (tierEl) tierEl.textContent = '앱 환경에서 실시간 점검';
                    if (badgeEl) badgeEl.textContent = '대기';
                    if (metaEl) metaEl.textContent = '네이티브 Android APK 실행 시 절전·Doze·대기 버킷·제조사 제한을 점검합니다.';
                    if (errEl) errEl.hidden = true;
                    if (guideEl) guideEl.hidden = true;
                    if (battBtn) battBtn.disabled = true;
                    if (saverBtn) saverBtn.disabled = true;
                    return;
                }

                card.dataset.tier = tier.toLowerCase();
                if (tierEl) {
                    tierEl.textContent = tier === 'BLOCKED'
                        ? '백그라운드 실행 제한됨'
                        : (tier === 'DEGRADED' ? 'OS 실행 제약 감지됨' : '백그라운드 실행 최적');
                }
                if (badgeEl) {
                    badgeEl.textContent = tier === 'BLOCKED' ? '제한됨' : (tier === 'DEGRADED' ? '주의' : '정상');
                }
                if (metaEl) {
                    const sdkInfo = st.sdkInt ? `Android ${st.androidRelease || ''} (API ${st.sdkInt})` : 'Android';
                    const devInfo = [st.manufacturer, st.model].filter(Boolean).join(' ');
                    const parts = [sdkInfo];
                    if (devInfo) parts.push(devInfo);
                    if (standbyLabel && standbyLabel !== 'UNKNOWN') parts.push(`대기 버킷 ${standbyLabel}`);
                    if (powerSave) parts.push('배터리 절전 켜짐');
                    if (dozeIdle) parts.push('Doze 대기 중');
                    if (bgRestricted) parts.push('백그라운드 제한');
                    if (lastAlarmMode) parts.push(`알람 ${lastAlarmMode}`);
                    metaEl.textContent = parts.join(' · ');
                }
                if (errEl) {
                    const issues = [];
                    if (lastPolicyError) issues.push(lastPolicyError);
                    warnings.forEach(w => { if (!issues.includes(w)) issues.push(w); });
                    if (issues.length > 0) {
                        errEl.textContent = issues.join(' · ');
                        errEl.hidden = false;
                    } else {
                        errEl.hidden = true;
                    }
                }
                if (guideEl && gTitleEl && gStepsEl) {
                    const gt = String(st.oemGuideTitle || '').trim();
                    const gs = String(st.oemGuideSteps || '').trim();
                    if (gt || gs) {
                        gTitleEl.textContent = gt || '기기별 백그라운드 실행 안내';
                        gStepsEl.textContent = gs;
                        guideEl.hidden = false;
                    } else {
                        guideEl.hidden = true;
                    }
                }
                if (battBtn) battBtn.disabled = false;
                if (saverBtn) saverBtn.disabled = false;
            };
            applyPolicyCard('settings-runtime-policy-card', 'settings-');
            applyPolicyCard('eo-runtime-policy-card', 'eo-');

            return { hasBridge, batteryOk, exactOk, notifOk, tier, isBackgroundRestricted: bgRestricted, isPowerSaveMode: powerSave };
        }
        window.syncPermissionStatusUI = syncPermissionStatusUI;
        window.requestNotificationPermissionUI = () => {
            try { window.AndroidBridge?.requestNotificationPermissionNative?.(); } catch (_) {}
        };
        window.requestBatteryPermissionUI = () => {
            try { window.AndroidBridge?.requestBatteryOptimizationNative?.(); } catch (_) {}
        };
        window.requestExactAlarmPermissionUI = () => {
            try { window.AndroidBridge?.requestExactAlarmPermissionNative?.(); } catch (_) {}
        };
        window.openAppBatterySettingsUI = () => {
            try {
                if (window.AndroidBridge?.openAppBatterySettingsNative) {
                    if (!window.AndroidBridge.openAppBatterySettingsNative()) {
                        window.showToast?.('설정 열기 실패', 'warning', '기기 설정 > 애플리케이션 > TECO > 배터리로 직접 이동해 주세요.', 'warn');
                    }
                } else {
                    window.showToast?.('Android 앱 전용 기능', 'info', '네이티브 Android 앱에서 앱 배터리 설정을 열 수 있습니다.', 'default');
                }
            } catch (_) {}
        };
        window.openPowerSaverSettingsUI = () => {
            try {
                if (window.AndroidBridge?.openPowerSaverSettingsNative) {
                    if (!window.AndroidBridge.openPowerSaverSettingsNative()) {
                        window.showToast?.('설정 열기 실패', 'warning', '기기 설정 > 배터리 > 절전 모드에서 직접 확인해 주세요.', 'warn');
                    }
                } else {
                    window.showToast?.('Android 앱 전용 기능', 'info', '네이티브 Android 앱에서 절전 모드 설정을 열 수 있습니다.', 'default');
                }
            } catch (_) {}
        };

        function syncOptionsUI() {
            if (!page) return;
            const r = window.eoPreflight(schedTarget), b = isExecutionBusy();
            const perm = syncPermissionStatusUI();
            const permSummary = perm.hasBridge
                ? (perm.tier === 'BLOCKED'
                    ? ' · 백그라운드 제한됨'
                    : ((perm.batteryOk && perm.exactOk && perm.notifOk && perm.tier === 'OPTIMAL') ? ' · 권한 정상' : ' · 제약 확인 필요'))
                : '';
            const put = (id, t) => { const e = $(id); if (e) e.textContent = t; };
            put('eo-count', r.total + '건'); put('eo-swarm', `×${agentSwarmConfig.agentCount}`); put('eo-health', r.bad ? `${r.bad}건 주의` : '정상');
            put('sl-time', $('targetTime')?.value || '미설정'); put('sl-date', $('polish-target-day')?.textContent || '--');
            if ($('eo-time') && document.activeElement !== $('eo-time') && $('targetTime')) $('eo-time').value = $('targetTime').value || '';
            put('eo-date', $('polish-target-day')?.textContent || '--');
            put('sl-scope', schedTarget === 'all' ? '전체 작업' : '직접 지정');
            put('sl-health', `${r.total}건 중 ${r.bad}건 점검 필요`);
            put('sl-policy', `에이전트 ×${agentSwarmConfig.agentCount} (${agentSwarmConfig.staggerMs}ms) · ${retryCount}회`);
            put('sl-fallback', accountsData.filter(t => (t.fallbacks || []).length > 0).length + '건 지정 후보');
            put('sl-engine', `알람 ${isBgEnabled ? 'ON' : 'OFF'} · 시계보정 ${serverConfig.clockSyncEnabled ? 'ON' : 'OFF'}${permSummary}`);
            put('nd-swarm', `에이전트 ×${agentSwarmConfig.agentCount} · 정찰 ${agentSwarmConfig.enableScout ? 'ON' : 'OFF'}`);
            put('nd-health', r.bad ? `주의 ${r.bad}건` : '모두 정상');
            put('nd-policy', policy === 'block' ? '문제 시 차단' : '경고 허용 진행');
            put('nd-fallback', accountsData.filter(t => (t.fallbacks || []).length > 0).length + '개 작업 지정');
            if ($('eo-lock')) $('eo-lock').hidden = !b;
            page.querySelectorAll('[data-eo-lock]').forEach(x => { x.disabled = b; });
            page.querySelectorAll('[data-eo-scope]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.eoScope === schedTarget)));
            page.querySelectorAll('[data-eo-policy]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.eoPolicy === policy)));
            [1, 3, 5, 10].forEach(n => $('rc-' + n)?.setAttribute('aria-pressed', String(retryCount === n)));
            $('bg-mode-on')?.setAttribute('aria-pressed', String(isBgEnabled));
            $('bg-mode-off')?.setAttribute('aria-pressed', String(!isBgEnabled));
            $('clock-sync-on')?.setAttribute('aria-pressed', String(!!serverConfig.clockSyncEnabled));
            $('clock-sync-off')?.setAttribute('aria-pressed', String(!serverConfig.clockSyncEnabled));
            renderAgentSwarmConfigUI();
        }
        window.syncExecOptionsUI = syncOptionsUI;

        /* ExecWorkPage target selector */
        const tKey = t => t.id || t;
        let draft = new Set(), initial = new Set(), undo = [], wSig = '', sSig = '', vGroups = [];
        let presets = [];
        try { presets = JSON.parse(localStorage.getItem('aurora_task_scope_presets') || '[]'); } catch (_) { presets = []; }

        function wRows() { return accountsData.map((t, i) => ({ t, i, a: findAnyAccountByIdentifier(t.accountId || t.userId || t.name)?.acc, reason: window.txInspect(t).reason })); }
        function wMatch(r) {
            const q = ($('tx-query')?.value || '').trim().toLowerCase(), f = id => $(id)?.value || 'all';
            const period = f('tx2-time'), hrs = [r.t.time1, r.t.time2].map(x => String(x || '').match(/^\s*(\d{1,2})/)).filter(Boolean).map(m => Number(m[1]));
            const okTime = period === 'all' || hrs.some(h => period === 'morning' ? h < 12 : h >= 12);
            const accLabel = r.a?.name || r.t.name || '미연결';
            return okTime && (!q || [r.t.name, r.a?.name, r.t.court, r.t.date, r.t.folder, r.t.time1].join(' ').toLowerCase().includes(q)) &&
                (f('tx-account') === 'all' || f('tx-account') === accLabel) &&
                (f('tx-folder') === 'all' || f('tx-folder') === (r.t.folder || '기본 그룹')) &&
                (f('tx-court') === 'all' || f('tx-court') === (r.t.court || '미지정')) &&
                (f('tx-date') === 'all' || f('tx-date') === (r.t.date || '미지정')) &&
                (f('tx-health') === 'all' || (f('tx-health') === 'check') === !!r.reason) &&
                (f('tx-picked') === 'all' || (f('tx-picked') === 'yes') === draft.has(tKey(r.t)));
        }
        function txOpenInit() {
            draft = schedTarget === 'all' ? new Set(accountsData.map(tKey)) : new Set(accountsData.filter(t => t.enabled !== false).map(tKey));
            initial = new Set(draft); undo = []; wSig = ''; txResetFilters(); syncUnifiedPickers?.();
        }
        function toggleDisclosurePanel(el, btn, labelEl) {
            if (!el) return;
            const show = !!el.hidden;
            el.hidden = !show;
            btn?.setAttribute('aria-expanded', String(show));
            if (labelEl) labelEl.textContent = show ? '접기' : '펼치기';
            syncUnifiedPickers?.();
            if (show) window.tecoAnimateEnter?.(el, 'te-drawer-enter', 220);
        }
        window.tx3Toggle = () => toggleDisclosurePanel($('tx3-tools'), $('tx3-toggle'), $('tx3-toggle-text'));
        window.txToggleFilters = () => toggleDisclosurePanel($('tx2-filters'), $('tx2-filter-toggle'));
        window.txTogglePresets = () => toggleDisclosurePanel($('tx2-preset-body'), $('tx2-preset-toggle'));
        window.txQuick = v => { if ($('tx-picked')) $('tx-picked').value = v; txRenderTargets(); };
        window.txResetFilters = () => { if ($('tx-query')) $('tx-query').value = ''; ['tx-account', 'tx-folder', 'tx-court', 'tx-date', 'tx-health', 'tx-picked', 'tx2-time'].forEach(id => { if ($(id)) $(id).value = 'all'; }); txRenderTargets(); };
        window.txLoadPreset = pi => {
            const p = presets[pi]; if (!p || !Array.isArray(p.keys)) return;
            undo.push(new Set(draft));
            const validKeys = new Set(accountsData.map(tKey));
            draft = new Set(p.keys.filter(k => validKeys.has(k)));
            if ($('tx2-preset-feedback')) $('tx2-preset-feedback').textContent = `'${p.name}' 조합 적용 (${draft.size}건)`;
            txRenderTargets();
        };
        window.txDeletePreset = pi => {
            presets.splice(pi, 1);
            localStorage.setItem('aurora_task_scope_presets', JSON.stringify(presets));
            txRenderTargets();
        };
        window.txRenderTargets = function () {
            const opts = (id, vals) => { const e = $(id); if (!e) return; const v = e.value; const h = '<option value="all">전체</option>' + vals.map(x => `<option value="${escapeAttr(x)}">${escapeHtml(x)}</option>`).join(''); if (e.innerHTML !== h) { e.innerHTML = h; e.value = Array.from(e.options).some(o => o.value === v) ? v : 'all'; } };
            const all = wRows();
            opts('tx-account', [...new Set(all.map(r => r.a?.name || r.t.name || '미연결'))].sort());
            opts('tx-folder', [...new Set(accountsData.map(t => t.folder || '기본 그룹'))].sort());
            opts('tx-court', ['1코트', '2코트', '3코트', '4코트']);
            opts('tx-date', [...new Set(accountsData.map(t => t.date || '미지정'))].sort());
            const sortBy = $('tx2-sort')?.value || 'asc';
            const visible = all.filter(wMatch).sort((a, b) => {
                if (sortBy === 'desc') return String(b.t.date || '').localeCompare(String(a.t.date || '')) || String(a.t.time1 || '').localeCompare(String(b.t.time1 || ''));
                if (sortBy === 'name') return String(a.t.name || '').localeCompare(String(b.t.name || ''), 'ko');
                if (sortBy === 'check') return (Number(!!b.reason) - Number(!!a.reason)) || String(a.t.date || '').localeCompare(String(b.t.date || ''));
                return String(a.t.date || '').localeCompare(String(b.t.date || '')) || String(a.t.time1 || '').localeCompare(String(b.t.time1 || ''), undefined, { numeric: true });
            });
            const picked = all.filter(r => draft.has(tKey(r.t)));
            const added = picked.filter(r => !initial.has(tKey(r.t))).length;
            const removed = all.filter(r => initial.has(tKey(r.t)) && !draft.has(tKey(r.t))).length;
            const hiddenSel = picked.filter(r => !visible.includes(r)).length;
            const filterCnt = ['tx-account', 'tx-folder', 'tx-court', 'tx-date', 'tx-health', 'tx2-time'].filter(id => ($(id)?.value || 'all') !== 'all').length;
            const grp = $('tx2-group')?.value || 'date';
            const grpLabel = ({ date: '날짜별', session: '세션별', folder: '폴더별', court: '코트별', none: '전체' })[grp] || '날짜별';
            const sortLabel = ({ asc: '이용일·시간순', desc: '최근 이용일순', name: '작업명순', check: '점검 우선' })[sortBy] || '이용일·시간순';
            const viewScope = $('tx-picked')?.value || 'all';
            const viewLabel = ({ all: '전체', yes: '선택됨', no: '미선택' })[viewScope] || '전체';
            const setT = (id, t) => { const e = $(id); if (e) e.textContent = String(t); };
            setT('tx-all-count', all.length); setT('tx-picked-count', picked.length); setT('tx-bad-count', picked.filter(r => r.reason).length);
            setT('tx-visible-count', `검색 결과 ${visible.length}건`); setT('tx-apply', `선택 ${picked.length}건 적용`); setT('tx2-footer-count', `${picked.length}건 선택`);
            setT('tx2-filter-count', filterCnt);
            setT('tx2-diff', added || removed ? `+${added} / −${removed} 변경` : '변경 없음');
            setT('tx2-hidden', hiddenSel ? `필터 밖 선택 ${hiddenSel}건` : '');
            setT('tx3-list-view', grpLabel);
            setT('tx3-tool-summary', `${viewLabel} · ${grpLabel} · ${sortLabel}`);
            if ($('tx2-fill')) $('tx2-fill').style.width = (all.length ? picked.length / all.length * 100 : 0) + '%';
            if ($('tx-lock')) $('tx-lock').hidden = !isExecutionBusy();
            if ($('tx2-undo')) $('tx2-undo').disabled = !undo.length || isExecutionBusy();
            document.querySelectorAll('#execWorkPage [data-tx-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.txView === viewScope)));
            document.querySelectorAll('#execWorkPage [data-tx-lock]').forEach(b => { if (b.id !== 'tx2-undo') b.disabled = isExecutionBusy(); });
            if ($('tx2-presets')) {
                const pHtml = presets.map((p, pi) => `<div style="display:flex;gap:6px;margin-top:6px;align-items:center;"><button type="button" class="tx-secondary" style="flex:1;justify-content:flex-start" onclick="txLoadPreset(${pi})">${escapeHtml(p.name)} (${p.keys?.length || 0}건)</button><button type="button" class="tx-secondary" onclick="txDeletePreset(${pi})" aria-label="프리셋 삭제">×</button></div>`).join('') || '<div style="font-size:11px;color:var(--md-on-surface-variant);margin-top:6px;">저장된 프리셋 없음</div>';
                window.setHtmlIfChanged ? window.setHtmlIfChanged($('tx2-presets'), pHtml) : ($('tx2-presets').innerHTML = pHtml);
            }
            const groups = new Map();
            visible.forEach(r => {
                const n = grp === 'date' ? (r.t.date || '미지정') : grp === 'session' ? (r.a?.name || r.t.name || '미연결') : grp === 'folder' ? (r.t.folder || '기본 그룹') : grp === 'court' ? (r.t.court || '미지정') : '전체';
                if (!groups.has(n)) groups.set(n, { name: n, rows: [] });
                groups.get(n).rows.push(r);
            });
            vGroups = Array.from(groups.values());
            const html = vGroups.map((g, gi) => {
                const n = g.rows.filter(r => draft.has(tKey(r.t))).length;
                return `<section class="tx2-group"><div class="tx2-group-head"><div><b>${escapeHtml(g.name)}</b><small>${n} / ${g.rows.length}건</small></div><button type="button" onclick="txGroup(${gi})">${n === g.rows.length ? '그룹 해제' : '그룹 선택'}</button></div>` +
                    g.rows.map(r => `<div class="tx-item tx2-item${draft.has(tKey(r.t)) ? ' tx2-selected' : ''}"><input type="checkbox" id="tx-task-${r.i}" ${draft.has(tKey(r.t)) ? 'checked' : ''} onchange="txPick(${r.i},this.checked)"><label for="tx-task-${r.i}"><span class="tx2-item-top"><b>${escapeHtml(r.t.name || '작업')}</b><em data-check="${!!r.reason}">${r.reason ? '점검' : '정상'}</em></span><span class="tx2-slot">${escapeHtml([r.t.court, r.t.time1, r.t.time2 === '선택안함' ? '' : r.t.time2].filter(Boolean).join(' · '))}</span><small>${escapeHtml([r.t.date, r.a?.name || '세션', r.t.folder || '기본 그룹'].join(' · '))}</small></label></div>`).join('') + '</section>';
            }).join('') || '<div class="tx-empty">조건에 맞는 작업이 없습니다.</div>';
            if ($('tx-target-list') && wSig !== html) { $('tx-target-list').innerHTML = html; wSig = html; }
            syncUnifiedPickers?.();
        };
        window.txPick = (i, on) => { undo.push(new Set(draft)); const k = tKey(accountsData[i]); if (on) draft.add(k); else draft.delete(k); txRenderTargets(); };
        window.txBulk = on => { undo.push(new Set(draft)); wRows().filter(wMatch).forEach(r => on ? draft.add(tKey(r.t)) : draft.delete(tKey(r.t))); txRenderTargets(); };
        window.txClear = () => { undo.push(new Set(draft)); draft.clear(); txRenderTargets(); };
        window.txGroup = gi => { if (!vGroups[gi]) return; undo.push(new Set(draft)); const g = vGroups[gi].rows, all = g.every(r => draft.has(tKey(r.t))); g.forEach(r => all ? draft.delete(tKey(r.t)) : draft.add(tKey(r.t))); txRenderTargets(); };
        window.txReadyOnly = () => { undo.push(new Set(draft)); wRows().filter(wMatch).forEach(r => r.reason ? draft.delete(tKey(r.t)) : draft.add(tKey(r.t))); txRenderTargets(); };
        window.txInvert = () => { undo.push(new Set(draft)); wRows().filter(wMatch).forEach(r => draft.has(tKey(r.t)) ? draft.delete(tKey(r.t)) : draft.add(tKey(r.t))); txRenderTargets(); };
        window.txUndo = () => { if (!undo.length) return; draft = undo.pop(); txRenderTargets(); };
        window.txSavePreset = () => { const n = $('tx2-preset-name')?.value.trim(); if (!n || !draft.size) return; presets.push({ name: n, keys: [...draft] }); localStorage.setItem('aurora_task_scope_presets', JSON.stringify(presets)); $('tx2-preset-name').value = ''; txRenderTargets(); };
        window.txApply = all => {
            accountsData.forEach(t => { t.enabled = !!(all || draft.has(tKey(t))); });
            autoSave();
            setSchedTarget(all ? 'all' : 'sel');
            renderCards();
            closeExecMore('execWorkPage');
            syncFolioConsole();
        };

        window.polishOpenSession = f => { openExecMore('execSessionPage'); if ($('tx-s-state')) $('tx-s-state').value = f; txRenderSessions(); };
        window.txRenderSessions = function () {
            const all = getExecutionSessionRows();
            const cls = r => !r.targets.length ? 'idle' : r.check ? 'check' : r.waiting ? 'waiting' : r.prepared ? 'ready' : 'check';
            ['ready', 'waiting', 'check', 'idle'].forEach(k => { const e = $('tx-s-' + k); if (e) e.textContent = String(all.filter(r => cls(r) === k).length); });
            const q = ($('tx-s-query')?.value || '').trim().toLowerCase(), st = $('tx-s-state')?.value || 'all', au = $('tx-s-auth')?.value || 'all';
            const list = all.filter(r =>
                (!q || (((r.a.name || '') + ' ' + (r.a.userId || '')).toLowerCase().includes(q))) &&
                (st === 'all' || cls(r) === st) &&
                (au === 'all' || r.auth === au)
            );
            if ($('tx-s-count')) $('tx-s-count').textContent = list.length + '개 세션';
            const h = list.map(r => `<div class="tx-session-row" ${window.tecoSessionProgress?.attrs(r.accKey) || `data-sess-key="${escapeAttr(r.accKey)}"`}><button type="button" class="tx-session-head" onclick="closeExecMore('execSessionPage');openHubDetail(${r.i})"><span><b>${escapeHtml(r.a.name || '세션')}</b><small>${r.targets.length}/${r.tasks.length}건 대상</small></span><strong>${escapeHtml(r.macro)} ›</strong></button><div class="tx-session-actions"><button type="button" onclick="txSessionChange(${r.i},true)">연결 작업 포함</button><button type="button" onclick="txSessionChange(${r.i},false)">연결 작업 제외</button></div></div>`).join('') || '<div class="tx-empty">해당 세션이 없습니다.</div>';
            if ($('tx-session-list') && sSig !== h) { $('tx-session-list').innerHTML = h; sSig = h; }
        };
        window.txSessionChange = (i, on) => {
            if (isExecutionBusy()) { showToast('실행 중 변경 불가', 'error', '대기·실행 중에는 대상을 변경할 수 없습니다.', 'warn'); return; }
            const r = getExecutionSessionRows().find(x => x.i === i);
            if (!r) return;
            r.tasks.forEach(x => { if (accountsData[x.j]) accountsData[x.j].enabled = !!on; });
            autoSave(); setSchedTarget('sel'); renderCards(); txRenderSessions(); syncFolioConsole();
        };
        window.txSessionManage = () => { closeExecMore('execSessionPage'); switchTab('accounts'); };
    })();

    /* === 13. Logs & Plugins Enhanced List Controllers (AX) === */
    (function () {
        const $ = id => document.getElementById(id), esc = escapeHtml;
        let logFilter = 'all', newest = true, sig = '', rendered = [], pluginFilter = 'all', detailText = '';
        const kind = e => e.type === 'error' || e.cls === 'log-error' ? 'error' : e.type === 'success' || e.cls === 'log-success' ? 'success' : 'system';
        const labels = { error: '오류', success: '성공', system: '시스템' }, marks = { error: '!', success: '✓', system: '·' };

        function openPage(title, html) {
            if ($('ax-log-title')) $('ax-log-title').textContent = title;
            if ($('ax-log-body')) $('ax-log-body').innerHTML = html;
            const m = $('axLogPage');
            if (m) { window._safeModalOpen(m); m.scrollTop = 0; }
        }
        window.axLogClose = () => { const m = $('axLogPage'); if (m) window._safeModalClose(m, 200); };
        window.polishLogFilter = f => { logFilter = f; sig = ''; axRenderLogs(f); window.tecoAnimateEnter?.($('logArea'), 'te-list-fade', 200); };
        window.axSyncStats = function () {
            const sessId = currentViewingSessionId === 'live' ? currentLogSessionId : currentViewingSessionId;
            const sess = logSessionsHistory.find(s => s.id === sessId);
            const entries = sess?.entries || [];
            const counts = { all: entries.length, error: 0, success: 0, system: 0 };
            entries.forEach(e => counts[kind(e)]++);
            Object.keys(counts).forEach(k => { if ($('ax-log-' + k)) $('ax-log-' + k).textContent = String(counts[k]); });
            if ($('ax-log-empty')) $('ax-log-empty').hidden = !!entries.length;
            if ($('polish-log-count')) $('polish-log-count').textContent = `${entries.length} / ${entries.length}개`;
            if ($('ax-log-live')) $('ax-log-live').textContent = sessId === currentLogSessionId ? '현재 세션' : '보관 기록';
        };
        window.axRenderLogs = function (f) {
            if (f) logFilter = f;
            const sessId = currentViewingSessionId === 'live' ? currentLogSessionId : currentViewingSessionId;
            const sess = logSessionsHistory.find(s => s.id === sessId);
            const entries = (sess?.entries || []).slice(-MAX_ENTRIES_PER_SESSION);
            const query = ($('ax-log-query')?.value || '').trim().toLowerCase();
            const counts = { all: entries.length, error: 0, success: 0, system: 0 };
            entries.forEach(e => counts[kind(e)]++);
            Object.keys(counts).forEach(k => { if ($('ax-log-' + k)) $('ax-log-' + k).textContent = String(counts[k]); });
            document.querySelectorAll('[data-logfilter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.logfilter === logFilter)));
            rendered = entries.filter(e => (logFilter === 'all' || kind(e) === logFilter) && (!query || (e.time + ' ' + e.text).toLowerCase().includes(query)));
            if (newest) rendered.reverse();
            const formatLogRow = (e, i) => {
                const k = kind(e);
                const rawTxt = String(e.text || '');
                const tagM = rawTxt.match(/^\s*\[(SYS|ERR|NET|IO|AUTH|UPDATE|OK|WAIT|RECOVERY)\]\s*(.*)$/i);
                const subTagMap = { SYS: '시스템', ERR: '오류', NET: '네트워크', IO: '파일', AUTH: '인증', UPDATE: '업데이트', OK: '완료', WAIT: '대기', RECOVERY: '복구' };
                const badgeLabel = tagM ? (subTagMap[tagM[1].toUpperCase()] || labels[k]) : labels[k];
                const cleanTxt = tagM ? tagM[2] : rawTxt;
                return `<button type="button" class="ax-log-row log-${k}" onclick="axLogDetail(${i})"><time>${esc(e.time)}</time><span class="ax-eventmark">${marks[k]}</span><span class="ax-eventcopy"><b>${esc(badgeLabel)}</b><span>${esc(cleanTxt)}</span></span><span class="ax-eventchev">›</span></button>`;
            };
            const html = rendered.map(formatLogRow).join('');
            const logEl = $('logArea');
            if (logEl) {
                if (sig !== html || logEl.firstElementChild?.tagName === 'DIV' || !logEl.innerHTML) {
                    logEl.innerHTML = html;
                    sig = html;
                }
            }
            if ($('ax-log-empty')) $('ax-log-empty').hidden = !!rendered.length;
            if ($('polish-log-count')) $('polish-log-count').textContent = `${rendered.length} / ${entries.length}개`;
            if ($('ax-log-live')) $('ax-log-live').textContent = sessId === currentLogSessionId ? '현재 세션' : '보관 기록';
        };
        window.axLogEntriesRef = () => rendered;
        window.axLogRefresh = () => { sig = ''; axRenderLogs(); };
        window.axLogOrder = () => { newest = !newest; if ($('ax-log-order')) $('ax-log-order').textContent = newest ? '최근 순 ↓' : '오래된 순 ↑'; axLogRefresh(); };
        window.axLogDetail = i => {
            const e = rendered[i]; if (!e) return;
            detailText = `[${e.time}] ${e.text}`;
            openPage('이벤트 상세', `<div class="ax-log-detail-meta"><span>로그 이벤트</span><b>${esc(labels[kind(e)])} · ${esc(e.time)}</b></div><div class="ax-log-message">${esc(e.text)}</div><div class="ax-detail-actions"><button type="button" id="axCopyBtn" class="ax-primary" onclick="axCopyEvent(this)">이벤트 복사</button><button type="button" class="ax-small" onclick="axLogClose();openRunCenter('history')">실행 기록 보기</button></div>`);
        };
        window.axCopyEvent = (btn) => {
            const targetBtn = btn || document.getElementById('axCopyBtn');
            const done = () => window.flashInlineButtonLabel?.(targetBtn, '복사됨 ✓');
            if (navigator.clipboard?.writeText) navigator.clipboard.writeText(detailText).then(done).catch(() => { fallbackCopy(detailText); done(); });
            else { fallbackCopy(detailText); done(); }
        };
        window.axLogTools = () => {
            openPage('로그 관리', `<div class="ax-tool-list">${[
                ['copyCurrentLogs()', '전체 로그 복사', '현재 세션 로그 클립보드 복사'],
                ['exportCurrentLogs()', '텍스트 파일 저장', '로그 내역 .txt 다운로드'],
                ['shareCurrentLogs()', '공유하기', '안드로이드 공유 시트 열기'],
                ['axLogClose();deleteCurrentLogSession()', '현재 세션 초기화/삭제', '현재 조회 세션 비우기'],
                ['axLogClose();clearLogsPrompt()', '모든 로그 삭제', '전체 히스토리 초기화']
            ].map((a, i) => `<button type="button" onclick="${a[0]}"><span class="ax-num">0${i + 1}</span><span><b>${a[1]}</b><small>${a[2]}</small></span><span>›</span></button>`).join('')}</div>`);
        };
        window.axNewLog = () => { startNewManualLogSession(); returnToLiveLogSession(); axLogRefresh(); };
        window.axPluginFilter = f => { pluginFilter = f; renderPluginHub(); window.tecoAnimateEnter?.($('pluginListContainer'), 'te-list-fade', 200); };
        window.renderPluginHub = function () {
            const list = $('pluginListContainer'); if (!list) return;
            const rows = [];
            if (pluginFilter !== 'custom') builtInPlugins.forEach((p, i) => rows.push(`<button type="button" class="ax-plugin-row" onclick="axPluginDetail(false,${i})"><span class="ax-num">${String(rows.length + 1).padStart(2, '0')}</span><span><b>${esc(p.name)}</b><small>내장 · ${esc(p.category)}</small></span><span>›</span></button>`));
            if (pluginFilter !== 'built') customPlugins.forEach((p, i) => rows.push(`<button type="button" class="ax-plugin-row" onclick="axPluginDetail(true,${i})"><span class="ax-num">${String(rows.length + 1).padStart(2, '0')}</span><span><b>${esc(p.name)}</b><small>사용자 · 샌드박스 실행</small></span><span>›</span></button>`));
            const plHtml = rows.join('') || '<div class="ax-empty">등록된 확장 기능이 없습니다.</div>';
            if (list.dataset?.sig !== plHtml) {
                list.innerHTML = plHtml;
                if (list.dataset) list.dataset.sig = plHtml;
            }
            document.querySelectorAll('[data-axplugin]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.axplugin === pluginFilter)));
        };
        window.axPluginDetail = (custom, i) => {
            const p = (custom ? customPlugins : builtInPlugins)[i]; if (!p) return;
            openPage('확장 기능 상세', `<div class="ax-log-detail-meta"><span>${custom ? '사용자 샌드박스 스크립트' : '내장 공식 도구'}</span><b>${esc(p.name)}</b><span>${esc(custom ? 'iframe sandbox="allow-scripts"' : p.version + ' · ' + p.category)}</span></div><div class="ax-log-message">${esc(p.desc || '사용자 스크립트')}</div><div class="ax-detail-actions">${custom ? `<button type="button" class="ax-primary" onclick="axLogClose();runCustomPlugin(${i})">샌드박스 실행 ↗</button><button type="button" class="ax-small" onclick="axLogClose();deleteCustomPlugin(${i})">삭제</button>` : `<button type="button" class="ax-primary" onclick="axLogClose();${p.action}">도구 열기 ↗</button>`}</div>`);
        };
    })();

    /* === 14. Unified Picker Overlay (#pk-overlay) === */
    (function () {
        const $ = id => document.getElementById(id), root = $('pk-overlay'), content = $('pk-content');
        if (!root || !content) return;
        const panel = root.querySelector('.pk-panel'), controls = new Map();
        let active = null, draft = '', month = null, opener = null;
        const names = {
            'hub-filter': '세션 상태', 'sm-filter': '인증 상태', 'wl-view': '작업 보기 방식', 'work-court-filter': '코트 필터',
            'work-state-filter': '작업 상태', 'rv-account': '조회 세션', 'rx-court': '예약 코트', 'rx-date': '이용 날짜',
            'rx-auth': '조회 상태', 'logSessionSelect': '로그 세션', 'setting-retry': '최대 시도 횟수', 'm_account_picker': '등록 계정',
            'm_fallback_policy': '자동 폴백 정책', 'm_date': '예약 날짜', 'sa-date': '배정 날짜', 'targetTime': '목표 실행 시각',
            'eo-time': '목표 실행 시각', 'tx-account': '세션 필터', 'tx-folder': '대상 폴더', 'tx-court': '대상 코트', 'tx-date': '이용 날짜',
            'tx-health': '점검 상태', 'tx2-time': '시간대', 'tx2-group': '그룹 기준', 'tx2-sort': '정렬 기준',
            'tx-s-state': '세션 실행 상태', 'tx-s-auth': '세션 인증 상태', 'm_folder': '분류 폴더', 'move_target_folder': '이동할 폴더',
            'update-source-mode': '업데이트 소스'
        };
        const svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        const pad = n => String(n).padStart(2, '0');
        const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const kind = e => e.tagName === 'SELECT' ? 'select' : e.type === 'date' ? 'date' : e.type === 'time' ? 'time' : 'folder';
        const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; if (tag === 'button') e.type = 'button'; return e; };

        function valueText(e) {
            if (e.tagName === 'SELECT') return e.selectedOptions[0]?.textContent.trim() || '선택';
            if (e.type === 'time') return e.value ? (e.value.length === 5 ? e.value + ':00' : e.value) : '시각 선택';
            if (e.type === 'date') return e.value || '날짜 선택';
            return e.value || '폴더 선택';
        }
        window.syncUnifiedPickers = function () {
            for (const [el, triggerBtn] of controls) {
                if (!el.isConnected) {
                    try { triggerBtn.remove(); } catch (_) {}
                    controls.delete(el);
                }
            }
            const busyNow = isExecutionBusy();
            document.querySelectorAll('select,input[type=date],input[type=time],#m_folder,#move_target_folder').forEach(e => {
                if (!e.id || root.contains(e) || e.closest('.fb-card')) return;
                if (!controls.has(e)) {
                    const b = mk('button', 'pk-trigger'); b.innerHTML = '<span></span>' + svg; b.setAttribute('aria-haspopup', 'dialog');
                    b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openPk(e, b); });
                    if (kind(e) === 'folder') { const w = mk('div', 'pk-folder-field'); e.before(w); w.append(e, b); e.removeAttribute('list'); }
                    else { e.classList.add('pk-native'); e.tabIndex = -1; e.setAttribute('aria-hidden', 'true'); e.after(b); }
                    controls.set(e, b);
                }
                const b = controls.get(e), v = valueText(e);
                if (b.firstChild.textContent !== v) b.firstChild.textContent = v;
                b.disabled = e.disabled || ((e.id === 'targetTime' || e.id === 'eo-time' || e.id === 'setting-retry') && busyNow);
            });
        };
        let calAnimDir = 0;
        let customHandler = null;
        window.openCustomOptionPicker = function (title, note, items, currentVal, onApply) {
            if (!Array.isArray(items) || !items.length || typeof onApply !== 'function') return;
            clearTimeout(root._closeTid);
            delete root.dataset.closing;
            active = null; opener = document.activeElement; draft = String(currentVal ?? ''); calAnimDir = 0;
            customHandler = { items, onApply };
            root.classList.toggle('full', items.length > 5);
            $('pk-title').textContent = title || '항목 선택';
            $('pk-kicker').textContent = 'SELECT / ACCOUNT';
            $('pk-note').textContent = note || '원하는 항목을 선택하세요.';
            root.classList.remove('pk-open');
            root.hidden = false; $('pk-apply').disabled = false; content.replaceChildren();
            const list = mk('div', 'pk-list');
            items.forEach(it => {
                const b = mk('button', 'pk-row');
                b.setAttribute('aria-checked', String(String(it.value) === draft));
                b.disabled = !!it.disabled;
                b.append(mk('span', 'pk-radio'), mk('span', '', String(it.label || it.value || '')));
                if (it.sub) b.append(mk('small', '', String(it.sub)));
                b.onclick = () => { draft = String(it.value); list.querySelectorAll('.pk-row').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
                list.append(b);
            });
            content.append(list);
            window.tecoStaggerList?.(list, '.pk-row');
            void root.offsetHeight;
            root.classList.add('pk-open');
        };
        function openPk(e, b) {
            if (!e || b?.disabled) return;
            customHandler = null;
            clearTimeout(root._closeTid);
            delete root.dataset.closing;
            active = e; opener = b; draft = e.value; calAnimDir = 0;
            const k = kind(e);
            root.classList.toggle('full', k !== 'select' || (e.options?.length || 0) > 5);
            $('pk-title').textContent = names[e.id] || e.getAttribute('aria-label') || '선택';
            $('pk-kicker').textContent = ({ select: 'SELECT / OPTION', date: 'SELECT / CALENDAR', time: 'SELECT / TIME', folder: 'SELECT / FOLDER' })[k];
            $('pk-note').textContent = k === 'select' ? '원하는 항목을 선택하세요.' : k === 'date' ? '달력에서 날짜를 선택하세요.' : k === 'time' ? '시·분·초를 입력하세요.' : '폴더를 선택하거나 입력하세요.';
            root.classList.remove('pk-open');
            root.hidden = false; $('pk-apply').disabled = false; content.replaceChildren();
            if (k === 'select') renderSel(); else if (k === 'date') { const d = parseLocalYmd(draft) || new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); renderDate(); } else if (k === 'time') renderTime(); else renderFolder();
            void root.offsetHeight;
            root.classList.add('pk-open');
        }
        function closePk() {
            clearTimeout(root._closeTid);
            const delay = window._tecoAnimDelay?.(185) ?? 0;
            root.classList.remove('pk-open');
            active = null; customHandler = null; draft = '';
            opener?.focus?.({ preventScroll: true });
            if (!delay) {
                delete root.dataset.closing;
                root.hidden = true;
                return;
            }
            root.dataset.closing = '1';
            root._closeTid = setTimeout(() => {
                delete root.dataset.closing;
                if (!root.classList.contains('pk-open')) root.hidden = true;
            }, delay);
        }
        function applyPk() {
            if (customHandler) {
                const cb = customHandler.onApply;
                const val = draft;
                closePk();
                try { cb(val); } catch (_) {}
                return;
            }
            if (!active) return closePk();
            const e = active, k = kind(e);
            if (k === 'time') {
                const a = [0, 1, 2].map(i => $('pk-unit-' + i).value);
                if (a.some((v, i) => !/^\d{1,2}$/.test(v) || Number(v) > (i === 0 ? 23 : 59))) { $('pk-note').textContent = '시(00-23), 분·초(00-59)를 확인하세요.'; return; }
                draft = a.map(x => pad(Number(x))).join(':');
            }
            if (k === 'folder') draft = ($('pk-folder-input')?.value || '').trim();
            const old = e.value; e.value = draft; closePk();
            if (old !== e.value) { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
            syncUnifiedPickers();
        }
        function renderSel() {
            const opts = Array.from(active.options), list = mk('div', 'pk-list');
            opts.forEach(o => {
                if (o.hidden) return;
                const b = mk('button', 'pk-row'); b.setAttribute('aria-checked', String(o.value === draft)); b.disabled = o.disabled || !!o.parentElement?.disabled;
                b.append(mk('span', 'pk-radio'), mk('span', '', o.textContent.trim()));
                b.onclick = () => { draft = o.value; list.querySelectorAll('.pk-row').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
                list.append(b);
            });
            content.append(list);
            window.tecoStaggerList?.(list, '.pk-row');
        }
        function renderDate() {
            content.replaceChildren();
            const cur = mk('div', 'pk-current'); cur.append('선택 날짜: ', mk('b', '', draft || '선택 안 함'));
            const head = mk('div', 'pk-calhead'), prev = mk('button', 'pk-nav', '‹'), next = mk('button', 'pk-nav', '›');
            head.append(prev, mk('strong', '', `${month.getFullYear()}년 ${month.getMonth() + 1}월`), next);
            prev.onclick = () => { calAnimDir = -1; month.setMonth(month.getMonth() - 1); renderDate(); };
            next.onclick = () => { calAnimDir = 1; month.setMonth(month.getMonth() + 1); renderDate(); };
            const grid = mk('div', 'pk-calendar');
            ['일', '월', '화', '수', '목', '금', '토'].forEach(x => grid.append(mk('span', 'pk-week', x)));
            for (let i = 0; i < month.getDay(); i++) grid.append(mk('span'));
            const today = dayStr(new Date());
            for (let d = 1; d <= new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(); d++) {
                const ds = dayStr(new Date(month.getFullYear(), month.getMonth(), d)), b = mk('button', 'pk-day' + (ds === today ? ' today' : ''), String(d));
                b.setAttribute('aria-pressed', String(ds === draft));
                b.onclick = () => { calAnimDir = 0; draft = ds; renderDate(); };
                grid.append(b);
            }
            content.append(cur, head, grid);
            if (calAnimDir !== 0) {
                window.tecoAnimateEnter?.(grid, calAnimDir < 0 ? 'te-step-back' : 'te-step-fwd', 200);
                calAnimDir = 0;
            }
        }
        function renderTime() {
            const g = mk('div', 'pk-timegrid'), a = (draft || '00:00:00').split(':');
            ['시', '분', '초'].forEach((nm, i) => {
                const u = mk('div', 'pk-timeunit'), up = mk('button', 'pk-step', '+'), dn = mk('button', 'pk-step', '−'), f = mk('input');
                f.id = 'pk-unit-' + i; f.inputMode = 'numeric'; f.maxLength = 2; f.value = pad(Number(a[i] || 0));
                const stepFn = d => { f.value = pad(((Number(f.value) || 0) + d + (i === 0 ? 24 : 60)) % (i === 0 ? 24 : 60)); window.tecoAnimateEnter?.(f, 'te-state-pulse', 220); };
                up.onclick = () => stepFn(1); dn.onclick = () => stepFn(-1);
                u.append(mk('label', '', nm), up, f, dn); g.append(u);
            });
            const quick = mk('div', 'pk-presets');
            [['00:00:00', '00:00:00'], ['09:00:00', '09:00:00']].forEach(([l, val]) => {
                const b = mk('button', 'pk-preset', l); b.onclick = () => { draft = val; content.replaceChildren(); renderTime(); }; quick.append(b);
            });
            content.append(g, quick);
        }
        function renderFolder() {
            const f = mk('input', 'pk-search'); f.id = 'pk-folder-input'; f.value = draft; f.placeholder = '폴더 이름 입력';
            const list = mk('div', 'pk-list');
            getAllFolders().forEach(v => {
                const b = mk('button', 'pk-row'); b.append(mk('span', 'pk-radio'), mk('span', '', v)); b.setAttribute('aria-checked', String(v === draft));
                b.onclick = () => { f.value = v; list.querySelectorAll('.pk-row').forEach(x => x.setAttribute('aria-checked', String(x === b))); };
                list.append(b);
            });
            content.append(f, list);
        }
        const pkClose = root.querySelector('.pk-close');
        if (pkClose) pkClose.onclick = closePk;
        if ($('pk-cancel')) $('pk-cancel').onclick = closePk;
        if ($('pk-apply')) $('pk-apply').onclick = applyPk;
        root.addEventListener?.('click', e => { if (e.target === root) closePk(); });
        window.openTimeInput = () => { const e = $('targetTime'); if (e) openPk(e, controls.get(e)); };
        window.closeUnifiedPicker = closePk;
    })();

    /* === 15. Bulk Delete Full Page (#bd-page) === */
    (function () {
        const $ = id => document.getElementById(id), root = $('bd-page'), esc = escapeHtml;
        if (!root) return;
        let mode = 'tasks', step = 0, view = 'all', picked = new Set(), undo = [], returnTab = 'tasks';
        const data = () => mode === 'tasks' ? accountsData : registeredAccounts;
        const linked = (a, t) => !!((a.id && t.accountId === a.id) || (a.userId && t.userId === a.userId) || (!t.accountId && t.name === a.name));
        const sub = o => mode === 'tasks' ? [o.date, o.court, o.time1, o.folder].filter(Boolean).join(' · ') : [o.userId || 'ID 미등록', accountsData.filter(t => linked(o, t)).length + '개 연결 작업'].join(' · ');
        const filtered = () => { const q = ($('bd-query')?.value || '').trim().toLowerCase(); return data().filter(o => (view === 'all' || (view === 'selected') === picked.has(o)) && (!q || ((o.name || '') + ' ' + sub(o)).toLowerCase().includes(q))); };
        const chosen = () => data().filter(o => picked.has(o));
        const linkedChosen = () => accountsData.filter(t => chosen().some(a => linked(a, t)));

        function render() {
            if (root.hidden || step) return;
            const rows = filtered(), n = chosen().length;
            $('bd-total').textContent = String(data().length); $('bd-count').textContent = String(n);
            $('bd-outside').textContent = String(chosen().filter(o => !rows.includes(o)).length);
            $('bd-meter-fill').style.width = (data().length ? n / data().length * 100 : 0) + '%';
            $('bd-visible').textContent = `검색 결과 ${rows.length}개`;
            $('bd-undo').disabled = !undo.length;
            root.querySelectorAll('[data-bd-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bdView === view)));
            $('bd-list').innerHTML = rows.map(o => {
                const i = data().indexOf(o);
                return `<button type="button" class="bd-row" aria-pressed="${picked.has(o)}" onclick="bdToggle(${i})"><span class="bd-check" aria-hidden="true">✓</span><span class="bd-row-main"><b>${esc(o.name || '이름 없음')}</b><small>${esc(sub(o))}</small></span></button>`;
            }).join('') || '<div class="bd-empty">표시할 항목이 없습니다.</div>';
            window.tecoStaggerList?.($('bd-list'), '.bd-row');
            $('bd-foot-status').textContent = n ? `${n}개 선택됨` : '선택한 항목 없음';
            $('bd-primary').disabled = !n || isExecutionBusy();
        }
        window.bdRender = render;
        window.bdOpen = v => {
            if (isExecutionBusy()) { showToast('실행 중 변경 불가', 'error', '', 'warn'); return; }
            clearTimeout(root._closeTid);
            delete root.dataset.closing;
            mode = v === 'sessions' ? 'sessions' : 'tasks'; returnTab = mode === 'tasks' ? 'tasks' : 'accounts';
            step = 0; view = 'all'; picked = new Set(); undo = [];
            $('bd-query').value = ''; $('bd-title').textContent = mode === 'tasks' ? '작업 선택 삭제' : '세션 선택 삭제';
            $('bd-kicker').textContent = '01 / 삭제 대상 선택'; $('bd-select').hidden = false; $('bd-review').hidden = true;
            $('bd-secondary').textContent = '취소'; $('bd-primary').textContent = '삭제 검토';
            root.classList.remove('bd-open');
            root.hidden = false; render();
            void root.offsetHeight;
            root.classList.add('bd-open');
        };
        window.bdClose = () => {
            clearTimeout(root._closeTid);
            const delay = window._tecoAnimDelay?.(200) ?? 0;
            root.classList.remove('bd-open');
            picked.clear(); undo = [];
            if (!delay) {
                delete root.dataset.closing;
                root.hidden = true;
                return;
            }
            root.dataset.closing = '1';
            root._closeTid = setTimeout(() => {
                delete root.dataset.closing;
                if (!root.classList.contains('bd-open')) root.hidden = true;
            }, delay);
        };
        window.bdView = v => { view = v; render(); };
        window.bdToggle = i => { const o = data()[i]; if (!o) return; undo.push(new Set(picked)); if (picked.has(o)) picked.delete(o); else picked.add(o); render(); };
        window.bdSelectVisible = on => { const rs = filtered(); if (!rs.length) return; undo.push(new Set(picked)); rs.forEach(o => on ? picked.add(o) : picked.delete(o)); render(); };
        window.bdUndo = () => { if (!undo.length) return; picked = undo.pop(); render(); };
        window.bdRenderReview = () => {
            const rs = chosen(), lt = mode === 'sessions' ? linkedChosen() : [], cas = $('bd-cascade').checked;
            $('bd-review-title').textContent = `${rs.length}개 ${mode === 'tasks' ? '작업' : '세션'} 삭제`;
            $('bd-review-note').textContent = mode === 'sessions' ? '선택한 세션을 삭제하며 Keystore 볼트 자격증명도 제거됩니다.' : '선택한 예약 작업을 삭제합니다.';
            $('bd-impact').innerHTML = `<div><span>삭제 대상</span><b>${rs.length}개</b></div>` + (mode === 'sessions' ? `<div><span>연결 작업</span><b>${lt.length}개</b></div>` : '');
            $('bd-cascade-wrap').hidden = mode !== 'sessions' || !lt.length;
            $('bd-review-list').innerHTML = rs.map(o => `<div class="bd-review-item"><b>${esc(o.name || '이름 없음')}</b><small>${esc(sub(o))}</small></div>`).join('');
            $('bd-primary').textContent = `${rs.length}개 삭제 확정`;
            $('bd-primary').disabled = !rs.length || (mode === 'sessions' && lt.length > 0 && !cas);
        };
        window.bdBack = () => {
            if (step) {
                step = 0; $('bd-select').hidden = false; $('bd-review').hidden = true; $('bd-secondary').textContent = '취소'; $('bd-primary').textContent = '삭제 검토'; render();
                window.tecoAnimateEnter?.($('bd-select'), 'te-step-back', 240);
            } else bdClose();
        };
        window.bdNext = () => {
            if (!chosen().length) return;
            if (!step) {
                step = 1; $('bd-select').hidden = true; $('bd-review').hidden = false; $('bd-secondary').textContent = '이전'; $('bd-cascade').checked = false; bdRenderReview();
                window.tecoAnimateEnter?.($('bd-review'), 'te-step-fwd', 240);
                return;
            }
            const rs = chosen(), lt = mode === 'sessions' ? linkedChosen() : [];
            if (mode === 'sessions') {
                rs.forEach(a => { if (a.id && window.AndroidBridge?.deleteAccountCredentialsNative) window.AndroidBridge.deleteAccountCredentialsNative(a.id); });
                registeredAccounts = registeredAccounts.filter(a => !rs.includes(a));
            }
            const rmTasks = new Set(mode === 'tasks' ? rs : lt);
            accountsData = accountsData.filter(t => !rmTasks.has(t));
            autoSave(); saveRegisteredAccounts(); renderCards(); renderRegisteredAccounts(); renderWorkBoard(true); renderDashboard();
            appendLog(`[SYS] 선택 삭제 완료 (작업 ${rmTasks.size}건${mode === 'sessions' ? ', 세션 ' + rs.length + '개' : ''})`, 'system');
            bdClose(); switchTab(returnTab, false);
        };
    })();

    /* === 16. 3-Step Smart Allocation Wizard (#sa-page backed by Live DBGTA Rules) === */
    (function () {
        const $ = id => document.getElementById(id), root = $('sa-page'), esc = escapeHtml;
        if (!root) return;
        const courts = ['1코트', '2코트', '3코트', '4코트'], times = ALL_TIME_SLOTS.slice();
        let step = 0, cs = new Set(['2코트']), ts = new Set(['07 ~ 08', '08 ~ 09']), days = 7, policy = 2;
        let deselected = new Set(), manual = new Set(), slotOverrides = new Map();
        let manualFirst = false, folderDirty = false;
        const timeLbl = t => String(t).replace(/(\d+)\s*~\s*(\d+)/, '$1:00–$2:00');
        const uid = a => getAccountStableKey(a);

        function findExistingTaskForAccount(a) {
            if (!a || !Array.isArray(accountsData) || !accountsData.length) return null;
            const aAccId = String(a.accountId || a.id || '').trim();
            const aUid = String(a.userId || '').trim().toLowerCase();
            const aClean = cleanAccountName(a.name);
            return accountsData.find(t => {
                if (!t) return false;
                const tAccId = String(t.accountId || '').trim();
                const tUid = String(t.userId || '').trim().toLowerCase();
                if (aAccId && tAccId) return aAccId === tAccId;
                if (aUid && tUid) return aUid === tUid;
                const tClean = cleanAccountName(t.name);
                return !isGenericPlaceholderName(a.name) && !isGenericPlaceholderName(t.name) && !!aClean && aClean === tClean;
            }) || null;
        }

        function evals() {
            const baseList = getUniqueBaseAccounts();
            const nowMs = Date.now();
            const kstTodayMs = typeof parseYmdToKstEpochMs === 'function' ? parseYmdToKstEpochMs(getKstNowParts(nowMs).ymd) : nowMs;
            const items = baseList.map((a, origIdx) => {
                const key = uid(a);
                refreshNativeVaultStatus(a.accountId || a.id || key, a);
                const auth = String(liveSessionStatusStore[key] || (a.userId && liveSessionStatusStore[a.userId]) || a.sessionStatus || (hasAccountSession(a) ? 'VALID' : 'UNKNOWN')).toUpperCase();
                let hard = '';
                if (!a.id && !a.accountId && !a.userId && !a.name) hard = '식별 정보 없음';
                else if (a.vaultDecryptError || auth === 'DECRYPT_ERROR') hard = 'Keystore 복호화 오류';
                else if (auth === 'EXPIRED') hard = '세션 만료';
                else if (!hasAccountSession(a) && !(a.userId && (a.hasPassword || a.userPw))) hard = '인증 토큰 없음';

                const isAlready = isAccountAlreadyInTaskList(a);
                const existingTask = isAlready ? findExistingTaskForAccount(a) : null;
                const hasActive = hasActiveReservation(a);
                let daysAgo = Infinity;
                const hist = getAccountRealtimeReservationHistory(a);
                const uidKey = a.userId ? 'uid_' + String(a.userId).trim().toLowerCase() : '';
                const histLoaded = Array.isArray(realtimeReservationsStore[key]) ||
                    (uidKey && Array.isArray(realtimeReservationsStore[uidKey])) ||
                    (a.userId && Array.isArray(realtimeReservationsStore[a.userId])) ||
                    (isAccountNameUniqueInList(a.name) && Array.isArray(realtimeReservationsStore[a.name]));
                const fetchedAt = typeof getAccountReservationFetchedAt === 'function' ? getAccountReservationFetchedAt(a) : 0;
                const cacheAgeMin = fetchedAt > 0 ? Math.floor((nowMs - fetchedAt) / 60000) : null;
                const cacheStale = !histLoaded || (fetchedAt > 0 && cacheAgeMin > 30);
                let nonCancelledCount = 0;

                if (Array.isArray(hist) && hist.length) {
                    let latestTs = 0;
                    hist.forEach(r => {
                        if (!r || isReservationCancelled(r)) return;
                        nonCancelledCount++;
                        if (!r.date) return;
                        const rMidMs = typeof parseYmdToKstEpochMs === 'function' ? parseYmdToKstEpochMs(String(r.date).replace(/\./g, '-').trim()) : NaN;
                        if (rMidMs && !isNaN(rMidMs) && rMidMs > latestTs) latestTs = rMidMs;
                    });
                    if (latestTs > 0) daysAgo = Math.floor((kstTodayMs - latestTs) / 86400000);
                }

                const reasons = [];
                if (isAlready) {
                    const existHint = existingTask && existingTask.date ? ` (${existingTask.date.slice(5)} ${existingTask.court || ''})` : '';
                    reasons.push('기존 작업 있음' + existHint);
                }
                if (hasActive || daysAgo < 0) reasons.push('활성 예약 있음');
                if (days > 0 && daysAgo >= 0 && daysAgo < days) reasons.push(`최근 ${daysAgo}일 전 예약`);

                let score = 0;
                if (hard) score = -10000000;
                else if (hasActive || daysAgo < 0) score = -1000000;
                else {
                    score = (daysAgo === Infinity || nonCancelledCount === 0) ? 1000000 : daysAgo * 100;
                    if (histLoaded) score += 50;
                    if (auth === 'VALID') score += 20;
                    if (isAlready) score -= 500000;
                }
                return { a, key, origIdx, auth, histLoaded, cacheAgeMin, cacheStale, hasActive, isAlready, existingTask, hard, reason: hard || reasons.join(' · '), ago: daysAgo, score };
            });

            items.sort((x, y) => {
                const gx = x.hard ? 2 : (x.reason ? 1 : 0);
                const gy = y.hard ? 2 : (y.reason ? 1 : 0);
                if (gx !== gy) return gx - gy;
                if (y.score !== x.score) return y.score - x.score;
                return x.origIdx - y.origIdx;
            });
            return items;
        }

        function getSelectedPool(es = evals()) {
            const seen = new Set();
            const entries = [];
            es.forEach((x, rankIdx) => {
                if (x.hard || !x.key || seen.has(x.key)) return;
                const isManual = !!x.reason;
                const selected = isManual ? manual.has(x.key) : !deselected.has(x.key);
                if (!selected) return;
                seen.add(x.key);
                entries.push({ ...x, isManual, rankIdx });
            });
            entries.sort((a, b) => {
                if (a.isManual !== b.isManual) {
                    return (a.isManual === manualFirst) ? -1 : 1;
                }
                return a.rankIdx - b.rankIdx;
            });
            return entries;
        }

        function countBookedHoursOnDate(acc, ymd) {
            if (typeof window.countAccountBookedHoursOnDate === 'function') {
                return window.countAccountBookedHoursOnDate(acc, ymd);
            }
            return 0;
        }

        function setRuleBox(el, level, text) {
            if (!el) return;
            if (!text) {
                el.hidden = true;
                el.textContent = '';
                el.className = 'tw-rule-box';
                return;
            }
            el.hidden = false;
            el.textContent = text;
            el.className = 'tw-rule-box ' + (level === 'err' ? 'err' : level === 'ok' ? 'ok' : 'warn');
        }
        const fmtPairSlot = (court, t1, t2) => `${court} · ${t1}${t2 && t2 !== '선택안함' ? ' / ' + t2 : ''}`;

        function evalCondState() {
            const dVal = ($('sa-date')?.value || '').trim();
            const dt = dVal ? parseLocalYmd(dVal) : null;
            const kstDiff = typeof diffKstDays === 'function' ? diffKstDays(dVal) : null;
            const isPastDate = kstDiff !== null ? kstDiff < 0 : false;
            const dateWarns = getTaskValidationWarnings({ date: dVal, hasSession: true });
            const selCourts = courts.filter(c => cs.has(c));
            const selTimes = times.filter(t => ts.has(t));
            const condAlloc = calculateSmartAllocation(dVal, selCourts, selTimes, [], policy);
            const court4ExcludedCount = condAlloc.skippedCourt4Disabled || 0;
            const invalidSlotCount = condAlloc.skippedInvalidSlots || 0;
            const validSlotCount = condAlloc.totalSlots || 0;
            const neededAccounts = condAlloc.totalPairs || 0;
            const splitSingleCount = condAlloc.splitSingleCount || 0;
            const warns = [];
            if (!dVal) warns.push({ level: 'error', text: '예약 날짜를 선택하세요' });
            else if (!dt) warns.push({ level: 'error', text: '올바른 날짜 형식(YYYY-MM-DD)이 아닙니다' });
            dateWarns.forEach(w => {
                if (w && w.text && !warns.some(x => x.text === w.text)) warns.push(w);
            });
            if (selCourts.length === 0 || selTimes.length === 0) {
                warns.push({ level: 'error', text: '코트와 시간대를 최소 1개 이상 선택하세요' });
            }
            if (invalidSlotCount > 0) warns.push({ level: 'error', text: 'DBGTA 운영 시간(07~18시) 외 시간대가 포함되었습니다' });
            if (selCourts.length > 0 && selTimes.length > 0 && validSlotCount <= 0) {
                warns.push({ level: 'error', text: '선택한 코트·시간 조합(4코트 07~09시 등)에는 예약 가능한 슬롯이 없습니다' });
            } else if (court4ExcludedCount > 0) {
                warns.push({ level: 'warn', text: `4코트 07~09시는 운영 제한으로 자동 제외됩니다 (유효 ${validSlotCount}슬롯)` });
            }
            const hasHardError = !dVal || !dt || isPastDate || invalidSlotCount > 0 || selCourts.length === 0 || selTimes.length === 0 || validSlotCount <= 0;
            const canProceedStep0 = !hasHardError && validSlotCount > 0;
            return {
                dVal, dt, isPastDate, selCourts, selTimes,
                court4ExcludedCount, invalidSlotCount, validSlotCount,
                neededAccounts, splitSingleCount, slotPairs: condAlloc.slotPairs || [],
                warns, hasHardError, canProceedStep0
            };
        }

        function buildPlan() {
            const dateStr = $('sa-date')?.value || calculateTargetDate('next_week_sun').dateStr;
            const es = evals();
            const entries = getSelectedPool(es);
            const selCourts = courts.filter(c => cs.has(c));
            const selTimes = times.filter(t => ts.has(t));
            const alloc = calculateSmartAllocation(dateStr, selCourts, selTimes, entries.map(e => e.a), policy);
            const excluded = [];
            if (cs.has('4코트')) {
                ['07 ~ 08', '08 ~ 09'].forEach(t => { if (ts.has(t)) excluded.push({ c: '4코트', t, why: '4코트 07~09시 고정 마감' }); });
            }
            const rawAssignments = alloc.assignments || [];
            const entryByKey = new Map(entries.map(e => [e.key, e]));
            const usedKeys = new Set();
            const resolvedAccounts = rawAssignments.map(j => uid(j.account));

            // Apply explicit user per-slot reassignments cleanly without duplicating one account across slots
            slotOverrides.forEach((targetKey, idx) => {
                if (idx < 0 || idx >= rawAssignments.length || !entryByKey.has(targetKey)) return;
                const prevKey = resolvedAccounts[idx];
                if (prevKey === targetKey) return;
                const otherIdx = resolvedAccounts.indexOf(targetKey);
                if (otherIdx >= 0) {
                    resolvedAccounts[otherIdx] = prevKey;
                }
                resolvedAccounts[idx] = targetKey;
            });

            const jobs = rawAssignments.map((j, idx) => {
                let k = resolvedAccounts[idx];
                if (usedKeys.has(k) || !entryByKey.has(k)) {
                    const fallbackEntry = entries.find(e => !usedKeys.has(e.key));
                    if (fallbackEntry) k = fallbackEntry.key;
                }
                usedKeys.add(k);
                const meta = entryByKey.get(k);
                const acc = meta ? meta.a : j.account;
                const sameDateConflict = accountsData.some(t => {
                    if (!t || t.date !== dateStr) return false;
                    const accId = String(acc.accountId || acc.id || '').trim();
                    const tId = String(t.accountId || '').trim();
                    if (accId && tId) return accId === tId;
                    const aUid = String(acc.userId || '').trim().toLowerCase();
                    const tUid = String(t.userId || '').trim().toLowerCase();
                    if (aUid && tUid) return aUid === tUid;
                    return false;
                });
                const jobSlots = (j.time2 && j.time2 !== '선택안함') ? 2 : 1;
                const bookedSameDateHours = countBookedHoursOnDate(acc, dateStr);
                const sameDateHourExceeded = (bookedSameDateHours + jobSlots) > 2;
                return {
                    ...j,
                    a: acc,
                    key: k,
                    meta,
                    manual: !!(meta ? meta.isManual : manual.has(k)),
                    sameDateConflict,
                    bookedSameDateHours,
                    sameDateHourExceeded,
                    date: dateStr
                };
            });
            const slotsUsed = jobs.reduce((n, j) => n + (j.time2 && j.time2 !== '선택안함' ? 2 : 1), 0);
            const totalValidSlots = alloc.totalSlots || (selCourts.length * selTimes.length - excluded.length);
            const unassigned = alloc.unassignedSlotPairs || [];
            const unusedEntries = entries.filter(e => !usedKeys.has(e.key));
            const splitSingleCount = jobs.filter(j => !j.time2 || j.time2 === '선택안함').length;
            return {
                jobs,
                excluded,
                entries,
                total: totalValidSlots,
                totalPairs: alloc.totalPairs || jobs.length + unassigned.length,
                slots: slotsUsed,
                unassigned,
                unassignedSlots: Math.max(0, totalValidSlots - slotsUsed),
                unusedEntries,
                splitSingleCount: policy === 2 ? splitSingleCount : 0
            };
        }
        function renderCond() {
            const cond = evalCondState();
            const wBox = $('sa-rule-warning');
            if (wBox) {
                setRuleBox(wBox, cond.warns.some(w => w.level === 'error') ? 'err' : 'warn', cond.warns.length ? cond.warns.map(w => w.text).join(' / ') : '');
            }
            const capBox = $('sa-cond-capacity-alert');
            if (capBox) {
                const es = evals();
                const usableAll = es.filter(x => !x.hard);
                const autoGood = es.filter(x => !x.reason);
                const hardBad = es.filter(x => x.hard);
                let capLevel = 'warn', capMsg = '';
                if (!es.length) {
                    capMsg = '⚠ 등록된 세션이 없습니다 · 먼저 \'세션\' 탭에서 계정을 등록해 주세요.';
                } else if (!usableAll.length) {
                    capMsg = `⚠ 배정 가능한 정상 세션이 0개입니다 (만료·토큰 누락·복호화 오류 ${hardBad.length}개 · 세션 관리 점검 필요).`;
                } else if (cond.canProceedStep0 && cond.neededAccounts > usableAll.length) {
                    capMsg = `⚠ 필요 세션 부족 예상: ${cond.validSlotCount}타임(${cond.neededAccounts}건)을 모두 예약하려면 세션 ${cond.neededAccounts}개가 필요하지만 현재 선택 가능한 세션이 ${usableAll.length}개뿐입니다 (${cond.neededAccounts - usableAll.length}건 미배정 예상).`;
                } else if (cond.canProceedStep0 && cond.neededAccounts > autoGood.length) {
                    capMsg = `ℹ 자동 추천 세션(${autoGood.length}개)이 필요 수량(${cond.neededAccounts}개)보다 부족합니다 · 다음 단계 '직접 지정'에서 ${cond.neededAccounts - autoGood.length}개 추가 선택 가능합니다.`;
                } else if (cond.canProceedStep0 && cond.splitSingleCount > 0) {
                    capMsg = `ℹ 비연속 시간대 포함으로 총 ${cond.neededAccounts}개 작업 중 ${cond.splitSingleCount}건은 1시간 단독 작업으로 배정됩니다.`;
                }
                setRuleBox(capBox, capLevel, capMsg);
            }
            const setHtml = window.setHtmlIfChanged || ((e, s) => { if (e) e.innerHTML = s; });
            setHtml($('sa-courts'), courts.map((c, i) => `<button type="button" class="${cs.has(c) ? 'on' : ''}" aria-pressed="${cs.has(c)}" onclick="saCourt(${i})">${c}</button>`).join(''));
            const onlyCourt4 = cs.size === 1 && cs.has('4코트');
            setHtml($('sa-times'), times.map((t, i) => {
                const isRestricted = onlyCourt4 && (t === '07 ~ 08' || t === '08 ~ 09');
                const cls = [ts.has(t) ? 'on' : '', isRestricted ? 'restricted' : ''].filter(Boolean).join(' ');
                const titleAttr = isRestricted ? ' title="4코트 07~09시 운영 제한"' : '';
                return `<button type="button" class="${cls}" aria-pressed="${ts.has(t)}"${titleAttr} onclick="saTime(${i})">${timeLbl(t)}</button>`;
            }).join(''));
            if ($('sa-timecount')) $('sa-timecount').textContent = ts.size + '개 선택';
            if ($('sa-slotcount')) $('sa-slotcount').textContent = cond.court4ExcludedCount > 0 ? `${cond.validSlotCount}개 (제외 ${cond.court4ExcludedCount})` : `${cond.validSlotCount}개`;
            root.querySelectorAll('[data-sa-policy]').forEach(b => b.classList.toggle('on', +b.dataset.saPolicy === policy));
            window.syncUnifiedPickers?.();
        }
        function renderAccs() {
            const es = evals(), good = es.filter(x => !x.reason), direct = es.filter(x => !x.hard && x.reason), bad = es.filter(x => x.hard);
            const goodKeys = new Set(good.map(x => x.key));
            const directKeys = new Set(direct.map(x => x.key));
            manual.forEach(k => { if (!directKeys.has(k)) manual.delete(k); });
            const autoPickedCount = good.filter(x => !deselected.has(x.key)).length;
            const manualPickedCount = direct.filter(x => manual.has(x.key)).length;
            const selectedCount = autoPickedCount + manualPickedCount;
            if (goodKeys.size === 0 && manualPickedCount === 0 && direct.length > 0 && $('sd-direct')) {
                $('sd-direct').open = true;
            }
            const blockedDetails = $('sa-excluded')?.closest('details');
            if (blockedDetails && good.length === 0 && direct.length === 0 && bad.length > 0) {
                blockedDetails.open = true;
            }

            $('sd-auto-count').textContent = String(autoPickedCount);
            $('sd-manual-count').textContent = String(manualPickedCount);
            $('sd-total').textContent = String(selectedCount);
            $('sd-direct-count').textContent = manualPickedCount + '개 선택';
            $('sa-excludedcount').textContent = bad.length + '개';

            const cond = evalCondState();
            const neededAccounts = cond.neededAccounts || 0;
            const entries = getSelectedPool(es);
            const previewAlloc = calculateSmartAllocation(cond.dVal || null, cond.selCourts, cond.selTimes, entries.map(e => e.a), policy);
            const needBar = $('sd-need-bar');
            if (needBar) {
                if (neededAccounts > 0) {
                    needBar.hidden = false;
                    const diff = selectedCount - neededAccounts;
                    const badgeCls = selectedCount === 0 ? 'err' : (diff < 0 ? 'warn' : diff > 0 ? 'info' : 'ok');
                    const badgeTxt = selectedCount === 0
                        ? `선택 필요 (${neededAccounts}개)`
                        : (diff < 0 ? `${Math.abs(diff)}개 부족` : diff > 0 ? `${diff}개 초과` : '수량 일치');
                    needBar.innerHTML = `<span>필요 세션 <b>${neededAccounts}</b>개 · 현재 <b>${selectedCount}</b>개 선택 (${cond.validSlotCount}타임)</span><span class="sd-need-badge ${badgeCls}">${badgeTxt}</span>`;
                } else {
                    needBar.hidden = true;
                }
            }

            const step1Alert = $('sa-step1-alert');
            if (step1Alert) {
                const unpickedGood = good.filter(x => deselected.has(x.key)).length;
                const unpickedDirect = direct.filter(x => !manual.has(x.key)).length;
                const daysOnlyDirect = direct.filter(x => !x.isAlready && !x.hasActive).length;
                const perTaskMaxSlots = policy === 1 ? 1 : 2;
                const manualConflicts = entries.filter(e =>
                    e.isAlready || (cond.dVal && (countBookedHoursOnDate(e.a, cond.dVal) + perTaskMaxSlots) > 2)
                );
                let lvl = 'warn', lines = [];
                if (selectedCount === 0) {
                    lvl = 'err';
                    if (es.length === 0) {
                        lines.push('⚠ 등록된 세션이 없습니다 · 하단 \'세션 등록/관리\'에서 계정을 먼저 등록해 주세요.');
                    } else if (good.length === 0 && direct.length === 0 && bad.length > 0) {
                        lines.push(`⚠ 배정 가능한 정상 세션이 없습니다 (만료·토큰 누락·Keystore 오류 ${bad.length}개) · 하단 '배정 불가 세션'을 점검해 주세요.`);
                    } else if (good.length === 0 && daysOnlyDirect > 0) {
                        lines.push(`⚠ 선택된 세션이 0개입니다 (필요 ${neededAccounts}개) · '최근 ${days}일' 필터로 추천 세션이 없으니 기간을 '제한 없음'으로 변경하거나 '직접 지정'(${direct.length}개)에서 선택하세요.`);
                    } else {
                        lines.push(`⚠ 최소 1개 이상의 세션을 선택해야 다음 단계로 진행할 수 있습니다 (현재 0/${neededAccounts}개 선택).`);
                    }
                } else if (neededAccounts > 0 && selectedCount < neededAccounts) {
                    lvl = 'warn';
                    const shortCount = neededAccounts - selectedCount;
                    lines.push(`⚠ 세션 부족 (${selectedCount}/${neededAccounts}개 선택): 선택한 ${cond.validSlotCount}타임을 모두 예약하려면 세션 ${neededAccounts}개가 필요하지만 ${selectedCount}개만 선택되어 ${previewAlloc.assignedSlots}타임(${selectedCount}건)만 배정되고 ${previewAlloc.unassignedSlots}타임(${shortCount}건)은 미배정 됩니다.`);
                    const candHints = [];
                    if (unpickedGood > 0) candHints.push(`추천 목록 미선택 ${unpickedGood}개`);
                    if (unpickedDirect > 0) candHints.push(`'직접 지정' 대기 ${unpickedDirect}개`);
                    if (candHints.length) lines.push(`• 추가 선택 가능: ${candHints.join(', ')}`);
                    if (bad.length > 0) lines.push(`• 만료·인증오류로 제외된 세션 ${bad.length}개는 하단 '배정 불가 세션'에서 확인하세요.`);
                } else if (neededAccounts > 0 && selectedCount > neededAccounts) {
                    lvl = 'warn';
                    lines.push(`ℹ 필요 수량 초과 (${selectedCount}/${neededAccounts}개 선택): 선택한 ${cond.validSlotCount}타임 배정에는 ${neededAccounts}개 세션만 필요합니다. 우선순위 상위 ${neededAccounts}개만 배정되고 나머지 ${selectedCount - neededAccounts}개는 미사용 유지됩니다.`);
                } else if (neededAccounts > 0 && selectedCount === neededAccounts) {
                    lvl = 'ok';
                    lines.push(`✓ 필요 수량 일치 (${selectedCount}/${neededAccounts}개): 선택한 ${cond.validSlotCount}타임 전량(${neededAccounts}개 작업) 배정 가능합니다.`);
                }
                if (manualConflicts.length > 0 && cond.dVal) {
                    if (lvl === 'ok') lvl = 'warn';
                    const names = manualConflicts.map(x => x.a.name || x.a.userId || '세션').slice(0, 3).join(', ');
                    const moreTxt = manualConflicts.length > 3 ? ` 외 ${manualConflicts.length - 3}개` : '';
                    lines.push(`⚠ 충돌 주의: 직접 지정된 ${names}${moreTxt} 계정은 ${cond.dVal} 동일 날짜 기존 작업 또는 1일 2시간 제한을 초과해 검토 단계에서 차단됩니다.`);
                }
                setRuleBox(step1Alert, lvl, lines.join('\n'));
            }

            const staleOldCount = es.filter(x => !x.hard && x.cacheAgeMin !== null && x.cacheAgeMin > 30).length;
            const unqueriedCount = es.filter(x => !x.hard && !x.histLoaded).length;
            if ($('sa-freshness-pill')) {
                const pill = $('sa-freshness-pill');
                if (staleOldCount > 0) {
                    pill.hidden = false;
                    pill.textContent = `⚠ ${staleOldCount}개 계정 실서버 이력이 30분 이상 지났습니다 · 최신 예약 동기화 권장`;
                } else if (unqueriedCount > 0 && es.some(x => !x.hard)) {
                    pill.hidden = false;
                    pill.textContent = `ℹ ${unqueriedCount}개 계정 실서버 예약 미조회 · 상단 갱신으로 최신 이력을 확인하세요`;
                } else {
                    pill.hidden = true;
                }
            }

            const mkRow = (x, i, isMan) => {
                const on = isMan ? manual.has(x.key) : !deselected.has(x.key);
                const cacheHint = x.cacheAgeMin !== null && x.cacheAgeMin > 30 ? ` · ${x.cacheAgeMin}분 전 캐시` : '';
                const subTxt = isMan
                    ? x.reason + cacheHint
                    : (x.ago === Infinity
                        ? (x.histLoaded ? `예약 이력 없음 · 최우선${cacheHint}` : '이력 미조회 · 자동 대상')
                        : `${x.ago}일 전 이용 · ${x.auth === 'VALID' ? '인증 정상' : '확인 필요'}${cacheHint}`);
                const idHint = x.a.userId ? ` (${x.a.userId})` : '';
                return `<button type="button" class="sd-session ${on ? 'sd-selected' : ''}" aria-pressed="${on}" data-sa-role="${isMan ? 'manual' : 'auto'}" data-sa-key="${esc(x.key)}" data-sa-idx="${i}"><span class="sd-tick">${on ? '✓' : ''}</span><span class="sd-session-copy"><b>${esc((x.a.name || x.a.userId || '이름 없음') + idHint)}</b><small>${esc(subTxt)}</small></span><span class="sd-tag">${isMan ? '직접' : '추천'}</span></button>`;
            };
            const setHtml = window.setHtmlIfChanged || ((e, s) => { if (e) e.innerHTML = s; });
            setHtml($('sa-accounts'), good.map((x, i) => mkRow(x, i, false)).join('') || '<div class="sa-empty">추천 조건에 맞는 세션이 없습니다.</div>');
            const q = ($('sd-search')?.value || '').trim().toLowerCase();
            setHtml($('sd-manual'), direct.map((x, i) => ({ x, i })).filter(({ x }) => !q || ((x.a.name || '') + ' ' + (x.a.userId || '')).toLowerCase().includes(q)).map(({ x, i }) => mkRow(x, i, true)).join('') || '<div class="sa-empty">대상 없음</div>');
            if ($('sd-direct') && good.length === 0 && direct.length > 0) $('sd-direct').open = true;
            setHtml($('sa-excluded'), bad.map(x => `<div class="sa-row"><div><b>${esc(x.a.name || '이름 없음')}</b><small>${esc(x.hard)}</small></div><span>제외</span></div>`).join('') || '<div class="sa-empty">없음</div>');
            if ($('sd-auto-first')) $('sd-auto-first').classList.toggle('selected', !manualFirst);
            if ($('sd-manual-first')) $('sd-manual-first').classList.toggle('selected', !!manualFirst);
            root.querySelectorAll('[data-sa-days]').forEach(b => b.classList.toggle('on', +b.dataset.saDays === days));
        }
        function renderRev() {
            const p = buildPlan(), rd = $('sa-date').value, dt = parseLocalYmd(rd);
            $('saf-review-date').textContent = rd + (dt ? ` (${'일월화수목금토'[dt.getDay()]})` : '');
            $('sa-njobs').textContent = String(p.jobs.length); $('sa-nslots').textContent = String(p.slots); $('sa-nleft').textContent = String(p.unassignedSlots);
            $('sa-fill').style.width = (p.total ? p.slots / p.total * 100 : 0) + '%';
            $('sa-planmeta').textContent = p.jobs.length + '개'; $('sa-leftcount').textContent = p.excluded.length + '개';
            const manCnt = p.jobs.filter(j => j.manual).length;
            const dupCnt = p.jobs.filter(j => j.sameDateConflict).length;
            const overBookedCnt = p.jobs.filter(j => !j.sameDateConflict && j.sameDateHourExceeded).length;
            if ($('sd-review-summary')) {
                const sumEl = $('sd-review-summary');
                if (dupCnt > 0) {
                    sumEl.textContent = `⚠ 동일 날짜(${rd}) 기존 작업 중복 ${dupCnt}건 · 세션을 변경하거나 해제해야 생성 가능`;
                    sumEl.style.color = 'var(--md-error)';
                    sumEl.style.fontWeight = '700';
                } else if (overBookedCnt > 0) {
                    sumEl.textContent = `⚠ 동일 날짜(${rd}) 실예약 포함 1일 2시간 초과 ${overBookedCnt}건 · 세션을 변경하거나 1시간 정책 사용`;
                    sumEl.style.color = 'var(--md-error)';
                    sumEl.style.fontWeight = '700';
                } else {
                    sumEl.textContent = `자동 추천 ${p.jobs.length - manCnt}건 · 직접 지정 ${manCnt}건` + (p.unassigned.length > 0 ? ` · 미배정 ${p.unassigned.length}건(${p.unassignedSlots}타임)` : '');
                    sumEl.style.color = '';
                    sumEl.style.fontWeight = '';
                }
            }
            const revAlert = $('sa-review-alert');
            if (revAlert) {
                let rLvl = 'warn', rLines = [];
                if (dupCnt > 0 || overBookedCnt > 0) {
                    rLvl = 'err';
                    const badNames = p.jobs.filter(j => j.sameDateConflict || j.sameDateHourExceeded).map(j => j.a.name || j.a.userId || '세션').join(', ');
                    rLines.push(`⚠ 생성 차단 (${badNames}): 동일 날짜 기존 작업 중복 또는 1일 2시간 제한을 초과했습니다.`);
                    const cleanSpare = p.unusedEntries.filter(u => !u.isAlready && countBookedHoursOnDate(u.a, rd) + (policy === 1 ? 1 : 2) <= 2);
                    if (cleanSpare.length > 0) {
                        rLines.push(`• 각 항목 우측 '변경' 버튼으로 미사용 여유 세션(${cleanSpare.length}개)과 교체할 수 있습니다.`);
                    } else {
                        rLines.push('• 이전 단계로 돌아가 해당 세션을 해제하거나 \'1시간씩 배정\' 정책으로 조정하세요.');
                    }
                }
                if (p.unassigned.length > 0) {
                    if (rLvl !== 'err') rLvl = 'warn';
                    const slotList = p.unassigned.slice(0, 4).map(u => fmtPairSlot(u.court, u.time1, u.time2)).join(', ');
                    const moreUn = p.unassigned.length > 4 ? ` 외 ${p.unassigned.length - 4}건` : '';
                    rLines.push(`⚠ 세션 부족 부분 배정: 필요 세션 ${p.totalPairs}개 중 ${p.entries.length}개만 선택되어 ${p.jobs.length}건(${p.slots}타임)만 생성되고 ${p.unassigned.length}건(${p.unassignedSlots}타임)은 미배정 됩니다.`);
                    rLines.push(`• 미배정 자리: ${slotList}${moreUn}`);
                }
                if (p.unusedEntries.length > 0) {
                    const unusedNames = p.unusedEntries.slice(0, 4).map(u => u.a.name || u.a.userId || '세션').join(', ');
                    const moreEx = p.unusedEntries.length > 4 ? ` 외 ${p.unusedEntries.length - 4}개` : '';
                    rLines.push(`ℹ 여유 세션 ${p.unusedEntries.length}개 미사용: ${unusedNames}${moreEx} (우선순위 상위 ${p.jobs.length}개 우선 배정)`);
                }
                if (p.splitSingleCount > 0) {
                    rLines.push(`ℹ 비연속 시간대 포함으로 ${p.splitSingleCount}건은 1시간 단독 작업으로 배정되었습니다.`);
                }
                setRuleBox(revAlert, rLvl, rLines.join('\n'));
            }
            const canSwap = p.entries.length > 1;
            const setHtml = window.setHtmlIfChanged || ((e, s) => { if (e) e.innerHTML = s; });
            setHtml($('sa-plan'), p.jobs.map((j, i) => {
                const subTag = j.manual ? '직접 지정' : (j.meta?.ago === Infinity ? '미예약 최우선' : `${j.meta?.ago}일 전 이용`);
                const uidHint = j.a.userId ? ` (${j.a.userId})` : '';
                const warnTxt = j.sameDateConflict
                    ? ' · ⚠ 동일일 중복 차단'
                    : (j.sameDateHourExceeded ? ` · ⚠ 기예약 ${j.bookedSameDateHours}h (2시간 초과)` : (j.bookedSameDateHours > 0 ? ` · 기예약 ${j.bookedSameDateHours}h` : ''));
                const swapBtn = canSwap ? `<button type="button" class="sa-swap-btn" onclick="saSwapSlot(${i})">변경</button>` : '';
                return `<div class="sa-row"><span>${String(i + 1).padStart(2, '0')}</span><div><b>${esc(j.court)} · ${esc(j.time1)}${j.time2 && j.time2 !== '선택안함' ? ' / ' + esc(j.time2) : ''}</b><small>${esc((j.a.name || '') + uidHint)} · ${esc(subTag)}${esc(warnTxt)}</small></div>${swapBtn}</div>`;
            }).join('') || '<div class="sa-empty">배정 가능한 작업이 없습니다.</div>');
            const unWrap = $('sa-unassigned-wrap');
            if (unWrap) {
                unWrap.hidden = p.unassigned.length === 0;
                if ($('sa-unassigned-count')) $('sa-unassigned-count').textContent = `${p.unassigned.length}건 · ${p.unassignedSlots}타임`;
                setHtml($('sa-unassigned'), p.unassigned.map((u, idx) => `<div class="sa-row sa-row-unassigned"><span>—</span><div><b>${esc(fmtPairSlot(u.court, u.time1, u.time2))}</b><small>세션 부족 (${p.entries.length}/${p.totalPairs}개 선택됨) · 미배정 ${idx + 1}</small></div></div>`).join(''));
            }
            setHtml($('sa-left'), p.excluded.map(x => `<div class="sa-row"><div><b>${esc(x.c)} · ${esc(x.t)}</b><small>${esc(x.why)}</small></div></div>`).join('') || '<div class="sa-empty">제외된 시간대 없음</div>');
        }
        if (!root.dataset.saDelegatedBound) {
            root.dataset.saDelegatedBound = '1';
            root.addEventListener('click', ev => {
                const btn = ev.target?.closest?.('[data-sa-role]');
                if (!btn) return;
                const role = btn.dataset.saRole;
                const key = btn.dataset.saKey || '';
                const on = btn.getAttribute('aria-pressed') !== 'true';
                if (role === 'manual') saManualByKey(key, on);
                else saPickByKey(key, on);
            });
        }
        window.saRefreshIfOpen = () => { if (!root.hidden && step === 1) { renderAccs(); updateFoot(); } else if (!root.hidden && step === 2) { renderRev(); updateFoot(); } };
        function updateFoot() {
            const cond = evalCondState();
            const es = evals();
            const selectedCount = es.filter(x => !x.hard && (x.reason ? manual.has(x.key) : !deselected.has(x.key))).length;
            const p = step === 2 ? buildPlan() : null;
            const blockedRev = !!(p && p.jobs.some(j => j.sameDateConflict || j.sameDateHourExceeded));
            const ok = !isExecutionBusy() && (
                step === 0
                    ? cond.canProceedStep0
                    : step === 1
                        ? (cond.canProceedStep0 && selectedCount > 0)
                        : (cond.canProceedStep0 && !!p && p.jobs.length > 0 && !blockedRev)
            );
            $('sa-next').disabled = !ok;
            $('sa-next').textContent = step === 2 ? `작업 ${p.jobs.length}개 생성` : '다음 단계 ›';
            $('sa-secondary').textContent = step ? '이전' : '취소';
            let footMsg = '';
            if (step === 0) {
                if (!cond.dVal) footMsg = '예약 날짜를 선택하세요';
                else if (!cond.dt || cond.isPastDate) footMsg = '지난 날짜는 예약할 수 없습니다';
                else if (!cs.size || !ts.size) footMsg = '코트와 시간대를 선택하세요';
                else if (cond.validSlotCount <= 0) footMsg = '유효한 예약 슬롯이 없습니다 (4코트 07~09시 제한)';
                else footMsg = `${cs.size}개 코트 · ${ts.size}타임 선택` + (cond.court4ExcludedCount > 0 ? ` (유효 ${cond.validSlotCount}` : ` (필요 ${cond.neededAccounts}세션`) + (cond.court4ExcludedCount > 0 ? ` · 필요 ${cond.neededAccounts}세션)` : ')');
            } else if (step === 1) {
                if (selectedCount === 0) footMsg = `세션을 1개 이상 선택하세요 (필요 ${cond.neededAccounts}개)`;
                else if (selectedCount < cond.neededAccounts) footMsg = `세션 부족 (${selectedCount}/${cond.neededAccounts}개 · ${cond.neededAccounts - selectedCount}건 미배정 예정)`;
                else if (selectedCount > cond.neededAccounts) footMsg = `여유 선택 (${selectedCount}/${cond.neededAccounts}개 · 상위 ${cond.neededAccounts}개 배정)`;
                else footMsg = `${selectedCount}/${cond.neededAccounts}개 선택 · ${cond.validSlotCount}타임 전량 배정 가능`;
            } else {
                footMsg = blockedRev
                    ? '동일 날짜 중복·초과 세션을 변경하세요'
                    : (p.unassigned.length > 0 ? `${p.jobs.length}건(${p.slots}타임) 배정 · ${p.unassigned.length}건(${p.unassignedSlots}타임) 미배정` : `${p.slots}타임 전량 배정 예정`);
            }
            $('sa-footnote').textContent = footMsg;
            root.querySelectorAll('[data-sa-step]').forEach(b => {
                const idx = +b.dataset.saStep;
                const lockFwd = (idx > 0 && !cond.canProceedStep0) || (idx > 1 && (!cond.canProceedStep0 || selectedCount <= 0));
                b.disabled = idx > step && lockFwd;
            });
        }
        function showStep(n, animateStep = true) {
            const prevStep = step;
            step = n;
            ['예약 조건', '세션 선별', '배정 검토'].forEach((t, i) => { $('sa-step' + i).hidden = i !== n; if (i === n) $('sa-title').textContent = t; });
            root.querySelectorAll('[data-sa-step]').forEach(b => b.classList.toggle('on', +b.dataset.saStep === n));
            $('sa-progress').style.width = ((n + 1) / 3 * 100) + '%';
            if (n === 0) renderCond(); else if (n === 1) renderAccs(); else renderRev();
            if ($('sa-body')) $('sa-body').scrollTop = 0;
            if (animateStep && prevStep !== n) {
                window.tecoAnimateEnter?.($('sa-step' + n), n < prevStep ? 'te-step-back' : 'te-step-fwd', 240);
            }
            updateFoot();
        }

        function saPickByKey(key, on) {
            if (!key) return;
            slotOverrides.clear();
            if (on) deselected.delete(key); else deselected.add(key);
            renderAccs(); updateFoot();
            if ($('sa-step1-alert') && !$('sa-step1-alert').hidden) window.tecoFlashFeedback?.($('sa-step1-alert'), 'ok');
        }
        function saManualByKey(key, on) {
            if (!key) return;
            slotOverrides.clear();
            if (on) manual.add(key); else manual.delete(key);
            renderAccs(); updateFoot();
            if ($('sa-step1-alert') && !$('sa-step1-alert').hidden) window.tecoFlashFeedback?.($('sa-step1-alert'), 'warn');
        }

        window.saSwapSlot = (slotIdx) => {
            const p = buildPlan();
            const curJob = p.jobs[slotIdx];
            if (!curJob || p.entries.length < 2 || typeof window.openCustomOptionPicker !== 'function') return;
            const assignedIdxByKey = new Map(p.jobs.map((j, idx) => [j.key, idx]));
            const items = p.entries.map(e => {
                const slotOwner = assignedIdxByKey.get(e.key);
                const roleTag = slotOwner === slotIdx ? '현재 배정' : (slotOwner !== undefined ? `${p.jobs[slotOwner].court} · ${p.jobs[slotOwner].time1}와 맞교환` : '여유 세션');
                const ageTag = e.reason ? '직접 지정' : (e.ago === Infinity ? '미예약' : `${e.ago}일 전`);
                return {
                    value: e.key,
                    label: `${e.a.name || e.a.userId || '이름 없음'}${e.a.userId ? ' (' + e.a.userId + ')' : ''}`,
                    sub: `${ageTag} · ${roleTag}`
                };
            });
            window.openCustomOptionPicker(
                `${curJob.court} · ${curJob.time1} 계정 배정`,
                '이 작업에 배정할 세션을 선택하세요. 이미 다른 슬롯에 배정된 세션을 고르면 서로 맞교환됩니다.',
                items,
                curJob.key,
                (chosenKey) => {
                    if (!chosenKey) return;
                    slotOverrides.set(slotIdx, chosenKey);
                    renderRev();
                    updateFoot();
                }
            );
        };

        window.openSmartBookingModal = window.saOpen = () => {
            clearTimeout(root._closeTid);
            delete root.dataset.closing;
            const info = calculateTargetDate('next_week_sun');
            if ($('sa-date')) $('sa-date').value = info.dateStr;
            if ($('sa-folder')) $('sa-folder').value = `[스마트배정] ${info.dateStr} (${info.dayName})`;
            folderDirty = false; deselected.clear(); manual.clear(); slotOverrides.clear();
            root.classList.remove('sa-open');
            root.hidden = false; showStep(0, false); window.syncUnifiedPickers?.();
            void root.offsetHeight;
            root.classList.add('sa-open');
        };
        window.saClose = () => {
            clearTimeout(root._closeTid);
            const delay = window._tecoAnimDelay?.(200) ?? 0;
            root.classList.remove('sa-open');
            if (!delay) {
                delete root.dataset.closing;
                root.hidden = true;
                return;
            }
            root.dataset.closing = '1';
            root._closeTid = setTimeout(() => {
                delete root.dataset.closing;
                if (!root.classList.contains('sa-open')) root.hidden = true;
            }, delay);
        };
        window.saJump = n => {
            if (n < 0 || n > 2) return;
            if (n > step) {
                const cond = evalCondState();
                if (!cond.canProceedStep0) {
                    showStep(0);
                    window.openDetailNotice?.('예약 조건 확인 필요', cond.warns.find(w => w.level === 'error')?.text || '이용일, 코트, 시간대를 확인해 주세요.');
                    return;
                }
                const selectedCount = evals().filter(x => !x.hard && (x.reason ? manual.has(x.key) : !deselected.has(x.key))).length;
                if (n > 1 && selectedCount <= 0) {
                    showStep(1);
                    window.openDetailNotice?.('선택된 세션 없음', '배정할 세션을 최소 1개 이상 선택한 뒤 다음 단계로 진행해 주세요.');
                    return;
                }
            }
            showStep(n);
        };
        window.saBack = () => { if (step > 0) showStep(step - 1); else saClose(); };
        window.saDateChanged = () => {
            slotOverrides.clear();
            const v = $('sa-date')?.value || '';
            const dt = parseLocalYmd(v);
            const dn = dt ? ` (${'일월화수목금토'[dt.getDay()]})` : '';
            if (!folderDirty && $('sa-folder')) $('sa-folder').value = v ? `[스마트배정] ${v}${dn}` : '[스마트배정]';
            renderCond();
            updateFoot();
        };
        window.saDatePreset = p => { const info = calculateTargetDate(p); if ($('sa-date')) $('sa-date').value = info.dateStr; saDateChanged(); };
        window.saCourt = i => { slotOverrides.clear(); const c = courts[i]; if (cs.has(c) && cs.size > 1) cs.delete(c); else cs.add(c); renderCond(); updateFoot(); };
        window.saAllCourts = () => { slotOverrides.clear(); courts.forEach(c => cs.add(c)); renderCond(); updateFoot(); };
        window.saTime = i => { slotOverrides.clear(); const t = times[i]; if (ts.has(t) && ts.size > 1) ts.delete(t); else ts.add(t); renderCond(); updateFoot(); };
        window.saTimes = r => {
            slotOverrides.clear();
            if (r === 'none') ts.clear();
            else if (r === 'all') times.forEach(t => ts.add(t));
            else if (r === 'morning') ts = new Set(['07 ~ 08', '08 ~ 09', '09 ~ 10', '10 ~ 11', '11 ~ 12']);
            else if (r === 'afternoon') ts = new Set(['12 ~ 13', '13 ~ 14', '14 ~ 15']);
            else ts = new Set(['15 ~ 16', '16 ~ 17', '17 ~ 18']);
            renderCond(); updateFoot();
        };
        window.saPolicy = p => { slotOverrides.clear(); policy = p; renderCond(); updateFoot(); };
        window.saDays = d => { slotOverrides.clear(); days = d; renderAccs(); updateFoot(); };
        window.saPick = (i, on) => { const x = evals().filter(e => !e.reason)[i]; if (x) saPickByKey(x.key, on); };
        window.saPickAll = () => {
            slotOverrides.clear();
            deselected.clear();
            const es = evals(), good = es.filter(x => !x.reason), direct = es.filter(x => !x.hard && x.reason);
            renderAccs();
            updateFoot();
            if (!good.length) {
                const msg = direct.length
                    ? `최근 ${days}일 이용 제한으로 자동 추천 세션이 없습니다.\n'제한 없음' 기간을 선택하거나 아래 '직접 지정'(${direct.length}개)에서 선택해 주세요.`
                    : '자동 추천할 수 있는 정상 세션이 없습니다. 하단 배정 불가 세션 또는 세션 관리 탭을 확인해 주세요.';
                window.openDetailNotice?.('추천 가능 세션 없음', msg);
            }
        };
        window.saManual = (i, on) => { const x = evals().filter(e => !e.hard && e.reason)[i]; if (x) saManualByKey(x.key, on); };
        window.saSearch = () => renderAccs();
        window.saOrder = v => { slotOverrides.clear(); manualFirst = !!v; renderAccs(); };
        window.saFolderEdit = () => { folderDirty = true; };
        window.saNext = () => {
            if (isExecutionBusy()) {
                window.openDetailNotice?.('실행 중 변경 불가', '예약 대기 또는 실행 중에는 새 작업을 생성할 수 없습니다.');
                return;
            }
            const cond = evalCondState();
            if (!cond.canProceedStep0) {
                if (step !== 0) showStep(0);
                else { renderCond(); updateFoot(); }
                window.openDetailNotice?.('예약 조건 확인 필요', cond.warns.find(w => w.level === 'error')?.text || '이용일, 코트, 시간대를 확인해 주세요.');
                return;
            }
            if (step < 2) {
                if (step === 1) {
                    const selectedCount = evals().filter(x => !x.hard && (x.reason ? manual.has(x.key) : !deselected.has(x.key))).length;
                    if (selectedCount <= 0) {
                        updateFoot();
                        window.openDetailNotice?.('선택된 세션 없음', '최소 1개 이상의 세션을 선택해야 배정 검토 단계로 이동할 수 있습니다.');
                        return;
                    }
                }
                showStep(step + 1);
                return;
            }
            const p = buildPlan();
            if (!p.jobs.length || p.jobs.some(j => j.sameDateConflict || j.sameDateHourExceeded)) {
                renderRev();
                updateFoot();
                const conflictMsg = p.jobs.some(j => j.sameDateConflict)
                    ? '동일 날짜에 이미 등록된 작업이 있는 세션이 포함되어 있습니다. 세션을 변경하거나 해제해 주세요.'
                    : p.jobs.some(j => j.sameDateHourExceeded)
                        ? '실서버 기예약 이력 포함 1일 2시간 제한을 초과하는 세션이 있습니다. 세션을 변경하거나 1시간 정책을 선택해 주세요.'
                        : '배정 가능한 작업이 없습니다. 선택 조건과 세션을 확인해 주세요.';
                window.openDetailNotice?.('작업 생성 불가', conflictMsg);
                return;
            }
            const folder = ($('sa-folder')?.value || '').trim() || '[스마트배정]';
            if (!customFolders.includes(folder)) customFolders.push(folder);
            let regUpdated = false;
            const seenBatchAccounts = new Set();
            let createdCount = 0;
            const skippedRuntime = [];
            p.jobs.forEach(j => {
                let resolvedAccId = String(j.a.accountId || '').trim();
                const regIdx = registeredAccounts.findIndex(r =>
                    r && ((resolvedAccId && r.id === resolvedAccId) ||
                    (j.a.id && r.id === j.a.id) ||
                    (j.a.userId && r.userId && String(r.userId).trim().toLowerCase() === String(j.a.userId).trim().toLowerCase()))
                );
                if (regIdx >= 0) {
                    if (!registeredAccounts[regIdx].id) {
                        registeredAccounts[regIdx].id = nextUid('acc');
                        regUpdated = true;
                    }
                    resolvedAccId = registeredAccounts[regIdx].id;
                } else {
                    resolvedAccId = String(j.a.accountId || j.a.id || '').trim() || nextUid('acc');
                }
                const batchDedupKey = resolvedAccId || String(j.a.userId || '').trim().toLowerCase() || j.key;
                if (!batchDedupKey || seenBatchAccounts.has(batchDedupKey)) {
                    skippedRuntime.push(`${j.a.name || j.a.userId || '세션'}: 동일 세션 중복 제외`);
                    return;
                }
                seenBatchAccounts.add(batchDedupKey);

                const taskObj = {
                    id: nextUid('task'),
                    accountId: resolvedAccId,
                    name: j.a.name || j.a.userId || '자동배정',
                    userId: j.a.userId || '',
                    hasPassword: !!j.a.hasPassword || !!j.a.userPw,
                    hasSession: hasAccountSession(j.a),
                    maskedSession: j.a.maskedSession || '',
                    date: j.date,
                    court: j.court,
                    time1: j.time1,
                    time2: j.time2 || '선택안함',
                    fallbackPolicy: 'SAME_TIME_OTHER_COURT',
                    fallbacks: [],
                    folder,
                    enabled: true,
                    execState: 'REGISTERED',
                    execStateReason: ''
                };
                if (!(window.AndroidBridge && window.AndroidBridge.saveAccountCredentialsNative)) {
                    if (j.a.userPw) taskObj.userPw = j.a.userPw;
                    if (j.a.phpsessid) taskObj.phpsessid = j.a.phpsessid;
                    if (j.a.uniqid) taskObj.uniqid = j.a.uniqid;
                } else {
                    refreshNativeVaultStatus(resolvedAccId, taskObj);
                }
                const taskWarns = getTaskValidationWarnings({ ...taskObj, hasSession: true });
                const firstErr = taskWarns.find(w => w.level === 'error');
                if (firstErr) {
                    skippedRuntime.push(`${taskObj.name} (${taskObj.court} ${taskObj.time1}): ${firstErr.text}`);
                    return;
                }
                accountsData.push(scrubSecretFieldsForStorage(taskObj));
                createdCount++;
            });
            if (!createdCount) {
                const detailTxt = skippedRuntime.length ? `\n\n제외 사유:\n• ${skippedRuntime.join('\n• ')}` : '';
                window.openDetailNotice?.('작업 생성 불가', '유효한 DBGTA 규칙을 만족하는 배정 작업이 없습니다.' + detailTxt);
                return;
            }
            if (regUpdated) saveRegisteredAccounts();
            autoSave(); bumpUiStateVersion?.(); renderCards(); renderWorkBoard(true); renderDashboard(); renderSchedTargetPreview?.(); window.refreshHub?.(); syncFolioConsole();
            window.tecoHaptic?.('confirm');
            const summarySuffix = [
                p.unassigned.length > 0 ? `미배정 ${p.unassigned.length}건(${p.unassignedSlots}타임)` : '',
                p.unusedEntries.length > 0 ? `여유 세션 ${p.unusedEntries.length}개 미사용` : '',
                skippedRuntime.length > 0 ? `규칙 제외 ${skippedRuntime.length}건` : ''
            ].filter(Boolean).join(' · ');
            appendLog(`[SMART] 스마트 자동 배정으로 ${createdCount}개 작업 생성 완료 (${folder}${summarySuffix ? ' · ' + summarySuffix : ''})`, p.unassigned.length > 0 || skippedRuntime.length > 0 ? 'system' : 'success');
            saClose();
            if ($('sa-gosched')?.checked) switchTab('sched'); else switchTab('tasks');
            if (p.unassigned.length > 0 || p.unusedEntries.length > 0 || skippedRuntime.length > 0) {
                const noticeLines = [`${createdCount}개 작업(${p.slots}타임)이 '${folder}' 폴더에 등록되었습니다.`];
                if (p.unassigned.length > 0) {
                    const droppedList = p.unassigned.slice(0, 5).map(u => `• ${fmtPairSlot(u.court, u.time1, u.time2)}`).join('\n');
                    const extraCnt = p.unassigned.length > 5 ? `\n• 외 ${p.unassigned.length - 5}건` : '';
                    noticeLines.push(`\n[세션 부족 미배정 · ${p.unassigned.length}건 (${p.unassignedSlots}타임)]\n필요 세션 ${p.totalPairs}개 중 ${p.entries.length}개만 선택되어 아래 자리는 배정되지 않았습니다:\n${droppedList}${extraCnt}`);
                }
                if (p.unusedEntries.length > 0) {
                    const unusedList = p.unusedEntries.slice(0, 5).map(u => u.a.name || u.a.userId || '세션').join(', ');
                    noticeLines.push(`\n[여유 세션 미사용 · ${p.unusedEntries.length}개]\n필요 수량(${p.totalPairs}개) 초과로 ${unusedList}${p.unusedEntries.length > 5 ? ` 외 ${p.unusedEntries.length - 5}개` : ''} 세션은 대기 상태로 유지되었습니다.`);
                }
                if (skippedRuntime.length > 0) {
                    noticeLines.push(`\n[생성 직전 규칙 제외 · ${skippedRuntime.length}건]\n• ${skippedRuntime.join('\n• ')}`);
                }
                window.openDetailNotice?.(p.unassigned.length > 0 ? '부분 배정 완료 안내' : '스마트 배정 안내', noticeLines.join('\n'));
            }
        };
    })();

    /* === 17. Isolated Opt-In Dry-Run Simulator (#rs-page) === */
    (function () {
        const $ = id => document.getElementById(id), page = $('rs-page'), esc = escapeHtml;
        if (!page) return;
        let picked = null, mode = 'normal', simId = null;
        const labels = { normal: '정상 응답', first: '1순위 마감', all: '전체 후보 마감', retry: '1회 일시 오류', offline: '연결 실패' };
        const current = () => accountsData.find(t => t.id === picked) || accountsData[0];

        window.rsOpen = () => {
            if (isExecutionBusy()) return;
            mode = 'normal'; picked = accountsData[0]?.id || null;
            window._safeModalOpen(page);
            rsRender();
        };
        window.rsClose = () => { window._safeModalClose(page, 210); };
        window.rsManage = () => { rsClose(); switchTab('tasks'); };
        window.rsPick = i => { if (accountsData[i]) { picked = accountsData[i].id; $('rs-picker').open = false; rsRender(); } };
        window.rsMode = v => { if (labels[v]) { mode = v; rsRender(); } };
        window.rsRender = () => {
            const q = ($('rs-query')?.value || '').trim().toLowerCase();
            const list = accountsData.map((t, i) => ({ t, i })).filter(({ t }) => [t.name, t.date, t.court, t.time1].join(' ').toLowerCase().includes(q));
            $('rs-jobs').innerHTML = list.map(({ t, i }) => `<button type="button" class="rs-job" aria-pressed="${t.id === picked}" onclick="rsPick(${i})"><span><b>${esc(t.name)}</b><small>${esc([t.date, t.court, t.time1].filter(Boolean).join(' · '))}</small></span><em>${t.id === picked ? '✓' : '선택'}</em></button>`).join('') || '<div class="rs-empty">등록된 작업이 없습니다.</div>';
            page.querySelectorAll('[data-rs-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rsMode === mode)));
            const t = current();
            $('rs-selected-name').textContent = t ? t.name : '작업 선택';
            $('rs-selected-info').textContent = t ? `${t.date} · ${t.court} · ${t.time1}` : '작업을 먼저 등록하세요.';
            $('rs-summary').textContent = t ? `${t.name} · ${t.court} · ${t.time1} / ${labels[mode]}` : '선택된 작업 없음';
            $('rs-run').disabled = !t;
        };
        window.rsStart = async () => {
            const t = current(); if (!t) return;
            rsClose();
            const run = rcStartRun([t], '드라이런 시뮬레이션', true);
            simId = run.id;
            const sleep = ms => new Promise(r => setTimeout(r, ms));
            await sleep(320);
            const fbs = window.fbCandidates(t);
            let wonSlot = null;
            if (mode === 'normal') wonSlot = { court: t.court, time1: t.time1, time2: t.time2 };
            else if (mode === 'retry') { rcUpdateRunItem(run, 0, { phase: 'retry', attempt: 2, totalAttempts: 2, eventText: '1차 타임아웃 → 재시도 성공' }); await sleep(280); wonSlot = { court: t.court, time1: t.time1, time2: t.time2 }; }
            else if (mode === 'first' && fbs.length) { wonSlot = fbs[0]; }
            if (wonSlot) {
                rcUpdateRunItem(run, 0, { status: 'done', phase: 'complete', court: wonSlot.court, bookingSlots: wonSlot.time2 && wonSlot.time2 !== '선택안함' ? 2 : 1, eventText: `드라이런 가상 확정 (${wonSlot.court} ${wonSlot.time1})` });
            } else {
                rcUpdateRunItem(run, 0, { status: 'failed', phase: 'failed', reason: `드라이런 실패 (${labels[mode]})`, eventText: `드라이런 실패: ${labels[mode]}` });
            }
            rcFinishRun(run);
            const rec = $('rs-receipt');
            if (rec) {
                rec.hidden = false;
                $('rs-receipt-title').textContent = wonSlot ? '드라이런 가상 성공 (서버 전송 없음)' : '드라이런 실패 (서버 전송 없음)';
                $('rs-receipt-sub').textContent = `${t.name} · ${labels[mode]} · 결과 상세 보기`;
            }
        };
        window.rsResult = () => { if (!simId) return; openRunCenter('history'); rcRun(simId); };
    })();

    /* === 18. Search Clear Controls & Keyboard Navigation Shortcuts === */
    function initUpgradeUXControls() {
        ['work-search', 'sm-search', 'rv-query', 'rs-query'].forEach(id => {
            const input = document.getElementById(id);
            if (!input || !input.parentElement || input.dataset.clearBound) return;
            input.dataset.clearBound = '1';
            let parent = input.parentElement;
            if (id !== 'rv-query' && id !== 'rs-query') {
                const wrap = document.createElement('div'); wrap.className = 'upgrade-search-wrap';
                parent.insertBefore(wrap, input); wrap.append(input); parent = wrap;
            } else if (id === 'rs-query') parent.classList.add('upgrade-search-wrap');
            const clear = document.createElement('button');
            clear.type = 'button'; clear.className = 'upgrade-clear'; clear.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m7 7 10 10M7 17 17 7" stroke-linecap="round"/></svg>'; clear.setAttribute('aria-label', '검색어 지우기');
            parent.append(clear);
            const sync = () => clear.classList.toggle('on', !!input.value);
            input.addEventListener('input', sync);
            clear.addEventListener('click', () => { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); sync(); });
            sync();
        });
        document.addEventListener('keydown', e => {
            if (e.defaultPrevented || e.isComposing || e.repeat || e.target.closest('input,textarea,select,[contenteditable=true]')) return;
            if (document.querySelector('.modal-bg.open,.confirm-modal-bg.open,dialog[open],#sa-page:not([hidden]),#bd-page:not([hidden])')) return;
            if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-6]$/.test(e.key)) {
                e.preventDefault(); switchTab(['sched', 'dash', 'accounts', 'tasks', 'resv', 'settings'][Number(e.key) - 1]);
            } else if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey) {
                const inp = document.querySelector('.tab.active input[type=search]');
                if (inp && inp.getClientRects().length) { e.preventDefault(); inp.focus(); }
            }
        });
    }

    /* === 19. Unified Navigation, Back Stack & App Shell Hooks === */
    const ALL_APP_TABS = ['sched', 'dash', 'accounts', 'tasks', 'resv', 'settings', 'plugins', 'logs'];
    const _tabScrollOffsets = {};
    const _tabRenderedVer = Object.create(null);
    let _currentActiveTabId = (typeof localStorage !== 'undefined' && ALL_APP_TABS.includes(localStorage.getItem('aurora_active_tab')))
        ? localStorage.getItem('aurora_active_tab')
        : 'sched';
    function switchTab(id, pushHistory = true) {
        if (!ALL_APP_TABS.includes(id)) id = 'sched';
        const prevActive = document.querySelector('.tab.active');
        const prevId = (prevActive && prevActive.id) ? prevActive.id.replace(/^tab-/, '') : _currentActiveTabId;
        if (prevId && ALL_APP_TABS.includes(prevId) && prevId !== id) {
            try {
                const docEl = document.documentElement;
                _tabScrollOffsets[prevId] = Number(window.scrollY || window.pageYOffset || (docEl && docEl.scrollTop) || 0);
            } catch (_) {}
        }
        _currentActiveTabId = id;
        document.querySelectorAll('.modal-bg:not(.open)').forEach(m => {
            if (m.dataset?.closing !== '1') m.style.display = 'none';
        });
        if (pushHistory) {
            if (tabHistory.length === 0 || tabHistory[tabHistory.length - 1] !== id) {
                tabHistory.push(id);
                if (tabHistory.length > 30) tabHistory.shift();
            }
        }
        const prevIdx = ALL_APP_TABS.indexOf(prevId);
        const nextIdx = ALL_APP_TABS.indexOf(id);
        const targetTab = document.getElementById('tab-' + id);
        const targetNav = document.getElementById('nav-' + id);
        const sameActiveTab = !!(prevActive && prevId === id && targetTab && targetTab.classList.contains('active'));
        if (!sameActiveTab) {
            ALL_APP_TABS.forEach(t => {
                const tabEl = document.getElementById('tab-' + t);
                const navEl = document.getElementById('nav-' + t);
                if (tabEl) tabEl.classList.remove('active');
                if (navEl) navEl.classList.remove('active');
            });
            if (targetTab) {
                if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
                    targetTab.style?.setProperty?.('--motion-direction', nextIdx < prevIdx ? '-16px' : '16px');
                }
                targetTab.classList.add('active');
            }
            if (targetNav) targetNav.classList.add('active');
        }
        const fabEl = document.getElementById('fab');
        if (fabEl) fabEl.classList.toggle('vis', id === 'tasks');

        localStorage.setItem('aurora_active_tab', id);
        updateHeaderBackButton();
        window.syncNavMotionIndicator?.();

        const stateSig = `${typeof window.getUiStateVersion === 'function' ? window.getUiStateVersion() : 0}|${accountsData.length}|${registeredAccounts.length}|${customFolders.length}|${schedTarget}|${isTimerWaiting ? 1 : 0}|${retryCount}|${agentSwarmConfig.agentCount}`;
        const needsTabRefresh = _tabRenderedVer[id] !== stateSig;
        if (needsTabRefresh) {
            _tabRenderedVer[id] = stateSig;
            if (id === 'dash') { refreshHub(); renderDashboard(); }
            if (id === 'sched') { syncFolioConsole(); }
            if (id === 'accounts') renderRegisteredAccounts(false);
            if (id === 'tasks') renderWorkBoard(false);
            if (id === 'plugins') renderPluginHub();
            if (id === 'resv') populateResvAccountChips(true);
            if (id === 'logs') axRenderLogs();
            if (id === 'settings') { syncSettings(); updateServerConfigUI(); }
        } else if (id === 'sched') {
            window.syncHeaderClockUI?.();
        }
        if (prevId !== id && typeof window.scrollTo === 'function') {
            const savedY = Number(_tabScrollOffsets[id] || 0);
            try { window.scrollTo(0, savedY); } catch (_) {}
        }
    }

    function handleAppBackPress() {
        const isModalActive = el => !!(el && el.dataset?.closing !== '1' && (el.classList.contains('open') || el.style.display === 'flex'));
        const pk = document.getElementById('pk-overlay');
        if (pk && !pk.hidden && pk.dataset?.closing !== '1') { closeUnifiedPicker?.(); return true; }

        const inputModal = document.getElementById('inputModal');
        if (isModalActive(inputModal)) {
            window.resolveInputModal?.(null);
            return true;
        }

        const confirmModal = document.getElementById('confirmModal');
        if (isModalActive(confirmModal)) {
            resolveConfirmModal(false);
            return true;
        }
        const detailNotice = document.getElementById('detailNotice');
        if (detailNotice && detailNotice.dataset?.closing !== '1' && (detailNotice.open || detailNotice.hasAttribute?.('open'))) {
            if (typeof window.closeDetailNotice === 'function') window.closeDetailNotice();
            else {
                if (typeof detailNotice.close === 'function') detailNotice.close();
                detailNotice.open = false;
                detailNotice.removeAttribute?.('open');
            }
            return true;
        }
        const loadingOverlay = document.getElementById('globalLoadingOverlay');
        if (loadingOverlay && loadingOverlay.classList.contains('active')) {
            hideLoadingOverlay();
            return true;
        }
        const bdPage = document.getElementById('bd-page');
        if (bdPage && !bdPage.hidden && bdPage.dataset?.closing !== '1') { bdBack(); return true; }
        const saPage = document.getElementById('sa-page');
        if (saPage && !saPage.hidden && saPage.dataset?.closing !== '1') { saBack(); return true; }
        const rsPage = document.getElementById('rs-page');
        if (rsPage && rsPage.classList.contains('open')) { rsClose(); return true; }
        const axLogPage = document.getElementById('axLogPage');
        if (axLogPage && axLogPage.classList.contains('open')) { axLogClose(); return true; }
        const rcPage = document.getElementById('runCenterPage');
        if (rcPage && rcPage.classList.contains('open')) { rcBack(); return true; }

        for (const [id, closeFn] of [
            ['workDetailModal', closeWorkDetail],
            ['smDetailModal', smClose],
            ['hubDetailModal', closeHubDetail],
            ['rvDetailModal', rvClose]
        ]) {
            const el = document.getElementById(id);
            if (isModalActive(el)) {
                if (!window._compactBackModal?.(el)) closeFn();
                return true;
            }
        }

        const taskModal = document.getElementById('modal');
        if (isModalActive(taskModal)) {
            twPrev();
            return true;
        }

        for (const eid of ['execWorkPage', 'execSessionPage', 'execTimePage', 'execOptionsPage']) {
            const el = document.getElementById(eid);
            if (isModalActive(el)) {
                if (eid === 'execOptionsPage' && window._execOptionsBack?.()) return true;
                closeExecMore(eid);
                return true;
            }
        }

        const modals = [
            { id: 'appUpdateModal', closeFn: closeAppUpdateModal },
            { id: 'serverConfigModal', closeFn: closeServerConfigModal },
            { id: 'statsAnalyticsModal', closeFn: closeStatsAnalyticsModal },
            { id: 'sessionDiagnosticModal', closeFn: closeSessionDiagnosticModal },
            { id: 'customPluginModal', closeFn: closeCustomPluginModal },
            { id: 'aboutModal', closeFn: closeAboutModal },
            { id: 'moveModal', closeFn: closeMoveModal },
            { id: 'accountProfileModal', closeFn: closeAccountProfileModal }
        ];
        for (const m of modals) {
            const el = document.getElementById(m.id);
            if (isModalActive(el)) {
                m.closeFn();
                return true;
            }
        }

        if (tabHistory.length > 1) {
            tabHistory.pop();
            switchTab(tabHistory[tabHistory.length - 1], false);
            return true;
        }
        const curTab = localStorage.getItem('aurora_active_tab') || 'sched';
        if (curTab !== 'sched') {
            tabHistory = ['sched'];
            switchTab('sched', false);
            return true;
        }
        return false;
    }
    window.handleAppBackPress = handleAppBackPress;
    window.handleBackPress = handleAppBackPress;
    window.appGoBack = handleAppBackPress;

    /* === 20. Central App Update Manager Controller (#appUpdateBanner / #appUpdateModal) === */
    (function () {
        const $ = id => document.getElementById(id);
        let versionInfo = {
            versionName: '1.19',
            versionCode: 20,
            sourceMode: 'GITHUB_RELEASES',
            githubRepo: 'Jump2540/teco',
            customManifestUrl: '',
            autoCheckEnabled: true,
            lastCheckEpochMs: 0,
            ignoredVersionCode: 0,
            canRequestPackageInstalls: true
        };
        let latestManifest = null;
        let updateStage = 'IDLE';
        let pendingCheckBtn = null;

        function formatBytes(b) {
            const n = Number(b || 0);
            if (!n || n <= 0) return '크기 미상';
            if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
            if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
            return n + ' B';
        }

        function loadVersionInfoFromNative() {
            if (window.AndroidBridge && window.AndroidBridge.getAppVersionInfoNative) {
                try {
                    const parsed = JSON.parse(window.AndroidBridge.getAppVersionInfoNative() || '{}');
                    if (parsed && typeof parsed === 'object') {
                        versionInfo = { ...versionInfo, ...parsed };
                    }
                } catch (_) {}
            }
            return versionInfo;
        }

        function updateSourceFieldsVisibility() {
            const mode = ($('update-source-mode')?.value || versionInfo.sourceMode || 'GITHUB_RELEASES');
            const isCustom = mode === 'CUSTOM_MANIFEST';
            if ($('update-repo-wrap')) $('update-repo-wrap').hidden = isCustom;
            if ($('update-custom-wrap')) $('update-custom-wrap').hidden = !isCustom;
        }

        window.syncAppUpdateUI = function () {
            const info = loadVersionInfoFromNative();
            const verLabel = `v${info.versionName} (build ${info.versionCode})`;
            if ($('update-version-sub')) $('update-version-sub').textContent = `현재 설치 버전 ${verLabel}`;
            if ($('about-version-val')) $('about-version-val').textContent = verLabel;
            document.querySelectorAll('.app-badge').forEach(b => {
                b.textContent = 'v' + info.versionName;
            });
            const autoToggle = $('auto-update-toggle');
            if (autoToggle) autoToggle.setAttribute('aria-checked', String(info.autoCheckEnabled !== false));
            const modeSel = $('update-source-mode');
            if (modeSel) modeSel.value = info.sourceMode || 'GITHUB_RELEASES';
            const repoInput = $('update-github-repo');
            if (repoInput && document.activeElement !== repoInput) repoInput.value = info.githubRepo || 'Jump2540/teco';
            const customInput = $('update-custom-url');
            if (customInput && document.activeElement !== customInput) customInput.value = info.customManifestUrl || '';
            updateSourceFieldsVisibility();
            if ($('upd-cur-ver')) $('upd-cur-ver').textContent = 'v' + info.versionName;
            if ($('upd-cur-code')) $('upd-cur-code').textContent = `build ${info.versionCode}`;
            if ($('update-status-note') && info.lastCheckEpochMs > 0 && updateStage === 'IDLE') {
                const dt = new Date(info.lastCheckEpochMs);
                $('update-status-note').textContent = `마지막 확인: ${dt.toLocaleString('ko-KR')}`;
            }
            window.syncUnifiedPickers?.();
        };

        window.onUpdateSourceModeChange = function () {
            updateSourceFieldsVisibility();
        };

        function readConfigDraft() {
            return {
                sourceMode: $('update-source-mode')?.value || versionInfo.sourceMode || 'GITHUB_RELEASES',
                githubRepo: ($('update-github-repo')?.value || '').trim() || 'Jump2540/teco',
                customManifestUrl: ($('update-custom-url')?.value || '').trim(),
                autoCheckEnabled: versionInfo.autoCheckEnabled !== false
            };
        }

        window.toggleAutoUpdateCheck = function () {
            const nextVal = !(versionInfo.autoCheckEnabled !== false);
            versionInfo.autoCheckEnabled = nextVal;
            const cfg = { ...readConfigDraft(), autoCheckEnabled: nextVal };
            if (window.AndroidBridge && window.AndroidBridge.setAppUpdateConfigNative) {
                window.AndroidBridge.setAppUpdateConfigNative(JSON.stringify(cfg));
            }
            syncAppUpdateUI();
        };

        window.saveAppUpdateConfig = function (btn) {
            const cfg = readConfigDraft();
            if (cfg.sourceMode === 'CUSTOM_MANIFEST' && !/^https:\/\/\S+/i.test(cfg.customManifestUrl)) {
                window.openDetailNotice?.('업데이트 URL 확인', '커스텀 매니페스트 모드는 https:// 로 시작하는 안전한 주소만 허용됩니다.');
                return false;
            }
            let saved = true;
            if (window.AndroidBridge && window.AndroidBridge.setAppUpdateConfigNative) {
                saved = !!window.AndroidBridge.setAppUpdateConfigNative(JSON.stringify(cfg));
            }
            if (!saved) {
                window.openDetailNotice?.('저장 실패', '업데이트 소스 형식을 확인해 주세요. (GitHub: owner/repo, 커스텀: https:// URL)');
                return false;
            }
            versionInfo = { ...versionInfo, ...cfg };
            syncAppUpdateUI();
            if ($('update-status-note')) {
                $('update-status-note').textContent = cfg.sourceMode === 'CUSTOM_MANIFEST'
                    ? `저장됨: ${cfg.customManifestUrl}`
                    : `저장됨: GitHub Releases (${cfg.githubRepo})`;
            }
            window.flashInlineButtonLabel?.(btn || '#btnSaveUpdateConfig', '소스 저장됨 ✓');
            return true;
        };

        window.checkForAppUpdateManual = function (btn) {
            pendingCheckBtn = btn || null;
            updateStage = 'IDLE';
            const cfg = readConfigDraft();
            if (window.AndroidBridge && window.AndroidBridge.setAppUpdateConfigNative) {
                const ok = window.AndroidBridge.setAppUpdateConfigNative(JSON.stringify(cfg));
                if (!ok) {
                    window.openDetailNotice?.('업데이트 설정 오류', '저장소(owner/repo) 또는 HTTPS 매니페스트 URL을 확인해 주세요.');
                    return;
                }
            }
            if (btn) {
                if (!btn.dataset.origCheckText) btn.dataset.origCheckText = btn.textContent || '지금 업데이트 확인';
                btn.disabled = true;
                btn.textContent = '확인 중...';
            }
            if ($('update-status-note')) $('update-status-note').textContent = '중앙 서버에서 최신 버전을 확인하는 중...';
            if (window.AndroidBridge && window.AndroidBridge.checkForAppUpdateNative) {
                window.AndroidBridge.checkForAppUpdateNative(true);
            } else {
                const info = loadVersionInfoFromNative();
                onAppUpdateCheckResult(JSON.stringify({
                    success: true,
                    hasUpdate: false,
                    manual: true,
                    currentVersionName: info.versionName,
                    currentVersionCode: info.versionCode,
                    checkedAtEpochMs: Date.now()
                }));
            }
        };

        function populateUpdateModal(manifest) {
            const info = loadVersionInfoFromNative();
            if ($('upd-cur-ver')) $('upd-cur-ver').textContent = 'v' + info.versionName;
            if ($('upd-cur-code')) $('upd-cur-code').textContent = `build ${info.versionCode}`;
            if ($('upd-new-ver')) $('upd-new-ver').textContent = manifest ? ('v' + manifest.versionName) : ('v' + info.versionName);
            if ($('upd-new-code')) $('upd-new-code').textContent = manifest ? (manifest.versionCode > 0 ? `build ${manifest.versionCode}` : '새 릴리스') : '최신 상태';
            if ($('upd-source-badge')) $('upd-source-badge').textContent = manifest?.sourceLabel || 'GitHub Releases';
            if ($('upd-size-badge')) $('upd-size-badge').textContent = manifest?.fileSizeBytes ? formatBytes(manifest.fileSizeBytes) : 'APK 패키지';
            if ($('upd-notes')) $('upd-notes').textContent = (manifest?.releaseNotes || '').trim() || '안정성 및 기능 개선 업데이트입니다.';
            if ($('upd-skip-btn')) $('upd-skip-btn').hidden = !manifest || !!manifest.mandatory;
            if ($('upd-progress-wrap')) $('upd-progress-wrap').hidden = true;
            if ($('upd-verify-badges')) $('upd-verify-badges').innerHTML = '';
            const btn = $('upd-primary-btn');
            if (btn) {
                btn.disabled = !manifest;
                btn.textContent = '다운로드 및 설치';
                btn.onclick = window.confirmAppUpdateDownload;
            }
            if ($('upd-status-text')) {
                $('upd-status-text').textContent = manifest?.sha256
                    ? 'SHA-256 체크섬 및 앱 서명 키 일치를 검증한 뒤 안드로이드 설치 창을 엽니다.'
                    : '패키지 ID와 앱 서명 키 일치를 검증한 뒤 안드로이드 설치 창을 엽니다.';
            }
        }

        window.openAppUpdateModal = function () {
            if (latestManifest) populateUpdateModal(latestManifest);
            window._safeModalOpen($('appUpdateModal'));
        };

        window.closeAppUpdateModal = function () {
            const m = $('appUpdateModal');
            if (!m) return;
            if (updateStage === 'DOWNLOADING' && window.AndroidBridge?.cancelAppUpdateDownloadNative) {
                window.AndroidBridge.cancelAppUpdateDownloadNative();
            }
            window._safeModalClose(m, 210);
        };

        window.dismissAppUpdateBanner = function () {
            const b = $('appUpdateBanner');
            if (b) b.hidden = true;
        };

        window.skipCurrentAppUpdate = function () {
            if (latestManifest && latestManifest.versionCode > 0 && window.AndroidBridge?.skipAppUpdateVersionNative) {
                window.AndroidBridge.skipAppUpdateVersionNative(latestManifest.versionCode);
            }
            dismissAppUpdateBanner();
            closeAppUpdateModal();
        };

        window.confirmAppUpdateDownload = function () {
            if (!latestManifest) return;
            updateStage = 'DOWNLOADING';
            if ($('upd-progress-wrap')) $('upd-progress-wrap').hidden = false;
            if ($('upd-progress-fill')) $('upd-progress-fill').style.width = '0%';
            if ($('upd-progress-pct')) $('upd-progress-pct').textContent = '0%';
            if ($('upd-progress-stage')) $('upd-progress-stage').textContent = '다운로드 시작...';
            if ($('upd-primary-btn')) {
                $('upd-primary-btn').disabled = true;
                $('upd-primary-btn').textContent = '다운로드 중...';
            }
            if ($('upd-status-text')) $('upd-status-text').textContent = '중앙 서버에서 업데이트 APK를 안전하게 내려받는 중입니다...';

            if (window.AndroidBridge && window.AndroidBridge.startAppUpdateDownloadNative) {
                window.AndroidBridge.startAppUpdateDownloadNative(JSON.stringify(latestManifest));
            } else {
                onAppUpdateProgress(JSON.stringify({
                    stage: 'FAILED',
                    message: '네이티브 AndroidBridge 환경에서만 APK 직접 설치가 가능합니다.'
                }));
            }
        };

        let autoUpdateCheckDone = false;
        let autoUpdateNeedsRetry = false;
        window.onNetworkRecoveredForUpdates = function () {
            if (autoUpdateCheckDone || !autoUpdateNeedsRetry) return;
            if (versionInfo.autoCheckEnabled === false) return;
            if (window.AndroidBridge && window.AndroidBridge.checkForAppUpdateNative) {
                autoUpdateNeedsRetry = false;
                try { window.AndroidBridge.checkForAppUpdateNative(false); } catch (_) {}
            }
        };
        window._markAutoUpdatePendingOnOnline = function () {
            if (!autoUpdateCheckDone && versionInfo.autoCheckEnabled !== false) {
                autoUpdateNeedsRetry = true;
                if ($('update-status-note')) {
                    $('update-status-note').textContent = '오프라인 상태 · 네트워크 연결 시 자동으로 업데이트를 확인합니다';
                }
            }
        };

        function onAppUpdateCheckResult(rawJson) {
            let res;
            try {
                res = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
            } catch (_) {
                return;
            }
            if (!res) return;
            syncAppUpdateUI();
            const btnRef = pendingCheckBtn;
            pendingCheckBtn = null;
            if (btnRef) {
                btnRef.disabled = false;
                if (btnRef.dataset?.origCheckText) btnRef.textContent = btnRef.dataset.origCheckText;
            }

            if (!res.success) {
                const msg = res.errorMessage || '업데이트 정보를 가져오지 못했습니다.';
                const isSilentMissingRelease = !res.manual && msg.includes('HTTP 404');
                if (!res.manual && !isSilentMissingRelease) {
                    autoUpdateNeedsRetry = true;
                }
                if ($('update-status-note')) {
                    $('update-status-note').textContent = isSilentMissingRelease
                        ? '게시된 공식 릴리스가 아직 없습니다 (수동 확인 가능)'
                        : ('확인 실패: ' + msg);
                }
                if (res.manual) {
                    window.openDetailNotice?.('업데이트 확인 실패', msg);
                }
                return;
            }

            autoUpdateCheckDone = true;
            autoUpdateNeedsRetry = false;

            if (res.hasUpdate && res.manifest) {
                latestManifest = res.manifest;
                if ($('updateBannerTitle')) $('updateBannerTitle').textContent = `TECO v${res.manifest.versionName} 업데이트 출시`;
                if ($('updateBannerSub')) {
                    const sizePart = res.manifest.fileSizeBytes ? ` · ${formatBytes(res.manifest.fileSizeBytes)}` : '';
                    $('updateBannerSub').textContent = `${res.manifest.sourceLabel || '중앙 릴리스'}${sizePart} — 확인 후 설치할 수 있습니다.`;
                }
                if ($('update-status-note')) {
                    $('update-status-note').textContent = `새 버전 v${res.manifest.versionName} (${res.manifest.versionCode > 0 ? 'build ' + res.manifest.versionCode : '설치 가능'}) 발견됨`;
                }
                if (!res.isSkippedVersion || res.manual) {
                    if ($('appUpdateBanner')) $('appUpdateBanner').hidden = false;
                }
                if (res.manual) {
                    openAppUpdateModal();
                }
                appendLog?.(`[UPDATE] 새 버전 v${res.manifest.versionName} 감지됨 (${res.manifest.sourceLabel || 'GitHub'})`, 'system');
            } else {
                latestManifest = null;
                dismissAppUpdateBanner();
                const latestMsg = `최신 버전 v${res.currentVersionName || versionInfo.versionName} (build ${res.currentVersionCode || versionInfo.versionCode}) 사용 중`;
                if ($('update-status-note')) $('update-status-note').textContent = latestMsg;
                if (res.manual) {
                    if (btnRef) {
                        window.flashInlineButtonLabel?.(btnRef, '최신 버전입니다 ✓');
                    } else {
                        window.openDetailNotice?.('최신 버전', latestMsg);
                    }
                }
            }
        }

        function onAppUpdateProgress(rawJson) {
            let p;
            try {
                p = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
            } catch (_) {
                return;
            }
            if (!p) return;
            updateStage = p.stage || 'IDLE';
            if ($('upd-progress-wrap')) $('upd-progress-wrap').hidden = false;
            const pct = Math.max(0, Math.min(100, Number(p.percent || 0)));
            if ($('upd-progress-fill')) $('upd-progress-fill').style.width = pct + '%';
            if ($('upd-progress-pct')) $('upd-progress-pct').textContent = pct + '%';
            if ($('upd-status-text') && p.message) $('upd-status-text').textContent = p.message;

            const badges = [];
            if (p.sha256Verified) badges.push('<span class="plugin-tag">✓ SHA-256 일치</span>');
            if (p.signatureVerified) badges.push('<span class="plugin-tag">✓ 서명 키 검증됨</span>');
            if ($('upd-verify-badges')) $('upd-verify-badges').innerHTML = badges.join('');

            const stageLabels = {
                DOWNLOADING: `다운로드 중 (${formatBytes(p.downloadedBytes)}${p.totalBytes ? ' / ' + formatBytes(p.totalBytes) : ''})`,
                VERIFYING: '패키지 · 서명 키 무결성 검증 중',
                PERMISSION_REQUIRED: '설치 권한 허용 대기',
                READY_TO_INSTALL: '검증 완료 · 설치 준비됨',
                INSTALLER_LAUNCHED: '안드로이드 설치 화면 실행됨',
                FAILED: '업데이트 중단됨'
            };
            if ($('upd-progress-stage')) $('upd-progress-stage').textContent = stageLabels[updateStage] || updateStage;

            const btn = $('upd-primary-btn');
            if (!btn) return;
            if (updateStage === 'DOWNLOADING' || updateStage === 'VERIFYING') {
                btn.disabled = true;
                btn.textContent = updateStage === 'VERIFYING' ? '무결성 검증 중...' : `다운로드 ${pct}%`;
            } else if (updateStage === 'PERMISSION_REQUIRED') {
                btn.disabled = false;
                btn.textContent = '설치 권한 설정 · 다시 시도';
                btn.onclick = () => window.AndroidBridge?.installPendingUpdateNative?.();
            } else if (updateStage === 'READY_TO_INSTALL' || updateStage === 'INSTALLER_LAUNCHED') {
                btn.disabled = false;
                btn.textContent = '설치 화면 다시 열기';
                btn.onclick = () => window.AndroidBridge?.installPendingUpdateNative?.();
            } else if (updateStage === 'FAILED') {
                btn.disabled = false;
                btn.textContent = '다시 다운로드';
                btn.onclick = window.confirmAppUpdateDownload;
            }
        }

        window.onAppUpdateCheckResult = onAppUpdateCheckResult;
        window.onAppUpdateProgress = onAppUpdateProgress;
    })();



    /* === Startup Initialization === */
    (function () {
        if (localStorage.getItem('aurora_motion_emphasis') === 'off') {
            document.documentElement?.classList?.add('motion-lite');
        }
    })();

    syncAllCredentialsToNativeVault();
    initLogHistory();
    renderModalTimeChips();
    renderCards();
    renderRegisteredAccounts(false);
    renderWorkBoard(false);
    loadServerConfig();
    loadAgentSwarmConfig();
    renderAgentSwarmConfigUI();
    initOfflineMaterialIcons();
    initSmoothDetails();
    initGlobalButtonFeedback();
    initNavMotionIndicator();
    initPageDetailController();
    initUpgradeUXControls();
    syncUnifiedPickers();

    window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' || e.key === 'Back') {
            handleAppBackPress();
        }
    });

    restoreSchedulerState();

    const savedActiveTab = localStorage.getItem('aurora_active_tab');
    const initialTab = ALL_APP_TABS.includes(savedActiveTab) ? savedActiveTab : 'sched';
    tabHistory = [initialTab];
    switchTab(initialTab, false);

    if (window.AndroidBridge && window.AndroidBridge.startBackgroundService) {
        window.AndroidBridge.startBackgroundService();
    }

    if (typeof syncAppUpdateUI === 'function') {
        syncAppUpdateUI();
    }
    if (window.AndroidBridge && window.AndroidBridge.getAppVersionInfoNative && window.AndroidBridge.checkForAppUpdateNative) {
        try {
            const vInfo = JSON.parse(window.AndroidBridge.getAppVersionInfoNative() || '{}');
            if (vInfo.autoCheckEnabled !== false) {
                setTimeout(() => {
                    try {
                        const offlineNow = window._liveNetworkState?.isOnline === false ||
                            (typeof navigator !== 'undefined' && navigator.onLine === false);
                        if (offlineNow) {
                            window._markAutoUpdatePendingOnOnline?.();
                            return;
                        }
                        window.AndroidBridge?.checkForAppUpdateNative?.(false);
                    } catch (_) {}
                }, 1200);
            }
        } catch (_) {}
    }
