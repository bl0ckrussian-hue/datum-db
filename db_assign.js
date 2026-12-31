/* ============================================================================
 * DATUM ((주)해송홀딩스) — 고객정보관리 · 양방향 3요소 팀연결 · 팀장 배분관제 · 녹취 자동매칭
 * 주의: DATUM 전용 GAS 엔드포인트 및 세션 키 유지 (ItsRion · /tocall/과 완전 분리)
 * - 단일 개인 구매자 기존 1년 열람·회수·비공개 Blob URL 녹취 재생 100% 무회귀 보존
 * ============================================================================ */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxM8jHtjpXz91t6X-l54CNSoPKAVMuvpoqb3_V5V71X3r7Cx8Ah3OVvyW_fWpCc3T62vg/exec";
const currentAgent = localStorage.getItem('datum_logged_user');
const currentUserId = localStorage.getItem('datum_logged_id') || '';

let modifiedRows = new Set();
let selectedRowIdxs = new Set();
let allDBList = [];
let filteredDBList = [];
let registeredProducts = [];
let approvedRecallCount = 0;
let approvedRecallByMember = {};
let isAdminUser = false;
let teamContext = {
    userId: currentUserId,
    name: currentAgent || '',
    birthdate: '',
    hasBirthdate: false,
    phoneLast4: '',
    memberType: '개인',
    leaderId: '',
    teamName: '',
    linkedAt: '',
    isAdmin: false,
    leaderInfo: null,
    members: []
};
let activeTab = 'db';
let activeAsModalRowIdx = null;
let adminRecordings = [];
let adminUnmatchedDbs = [];
let adminRecalls = [];
let adminOnlyUnlinked = false;
const activeAudioBlobUrls = new Map();
const prevAssignMetricMap = new Map();

function verifyAllocationTotals(baseList) {
    const list = Array.isArray(baseList) ? baseList : [];
    const total = list.length;
    const assigned = list.filter(d => Boolean(d && d.assignedMemberId)).length;
    const unassigned = list.filter(d => !(d && d.assignedMemberId)).length;
    const issues = [];
    if (total !== assigned + unassigned) {
        issues.push(`총 입고(${fmtNum(total)}건) ≠ 배정(${fmtNum(assigned)}건) + 미배정(${fmtNum(unassigned)}건)`);
    }
    if (typeof buildLeaderMatrixData === 'function' && !isSubMemberView()) {
        const mat = buildLeaderMatrixData(list);
        const matrixTotal = (mat.rows || []).reduce((acc, r) => acc + Number(r.total || 0), 0);
        if (matrixTotal !== total) {
            const diff = total - matrixTotal;
            issues.push(`팀원 교차현황 합계(${fmtNum(matrixTotal)}건)와 총 입고(${fmtNum(total)}건) 차이 ${fmtNum(Math.abs(diff))}건 (미연결 소속 ID 점검 필요)`);
        }
    }
    return { ok: issues.length === 0, total, assigned, unassigned, issues };
}

function getMetricUpdateCls(metricKey, nextValText) {
    const prev = prevAssignMetricMap.get(metricKey);
    const nextStr = String(nextValText);
    prevAssignMetricMap.set(metricKey, nextStr);
    return (prev !== undefined && prev !== nextStr) ? ' datum-val-updated' : '';
}

const DATUM_LEGAL_DOCS = {
    terms: {
        title: "데이텀(DATUM) 서비스 이용약관",
        html: `
            <p style="margin-top:0;"><strong>배정 DB 열람 및 자동 회수 기준</strong><br>배정된 모든 DB 및 녹취 자료는 배정일 기준 일괄 1년(365일 / 8,760시간) 공개 후 자동 회수됩니다. 회수(A/S) 승인 처리 시에도 즉시 회수 시트로 이관되어 열람 권한이 종료됩니다.</p>
            <p style="margin-bottom:0;"><strong>비공개 접근 통제</strong><br>구글 드라이브 원본 폴더는 관리자 전용 비공개로 보호되며, 본 뷰어에서 인가된 배정 회원에게만 세션 검증 후 스트리밍 재생됩니다.</p>
        `
    },
    privacy: {
        title: "개인정보처리방침 및 배정 DB 보안 서약",
        html: `
            <p style="margin-top:0;"><strong>목적 외 이용 · 외부 유출 · 재판매 금지</strong><br>배정받은 고객 개인정보 및 녹취 파일의 화면 캡처, 촬영, 복사, 파일 추출, 제3자 제공·양도·재판매를 엄격히 금지합니다.</p>
            <p style="margin-bottom:0;"><strong>증빙 파일 비공개 관리</strong><br>제출하신 회수(A/S) 증빙 파일은 외부 공유 링크가 차단된 관리자 전용 폴더에 보관됩니다.</p>
        `
    }
};

function openPolicyModal(docType) {
    const doc = DATUM_LEGAL_DOCS[docType] || DATUM_LEGAL_DOCS.terms;
    const t = document.getElementById('policyModalTitle');
    const b = document.getElementById('policyModalBody');
    if (t) t.innerText = doc.title;
    if (b) b.innerHTML = doc.html;
    const m = document.getElementById('datumPolicyModal');
    if (m) m.classList.remove('hidden');
}

function syncDatumActivity() {
    if (localStorage.getItem('datum_logged_id') || localStorage.getItem('datum_logged_user')) {
        localStorage.setItem('datum_last_activity', Date.now().toString());
    }
}

function revokeAllAudioBlobs() {
    activeAudioBlobUrls.forEach(url => {
        try { URL.revokeObjectURL(url); } catch (_) {}
    });
    activeAudioBlobUrls.clear();
}

function validateAssignUploadFile(file, allowedExts, maxMb) {
    if (!file || !file.name) return { ok: false, message: "파일을 선택해 주세요." };
    const blocked = ['html', 'htm', 'svg', 'js', 'mjs', 'exe', 'bat', 'cmd', 'sh', 'php', 'jsp', 'asp'];
    const segs = String(file.name).toLowerCase().split('.');
    if (segs.length < 2) return { ok: false, message: "파일 확장자가 없습니다." };
    for (let i = 1; i < segs.length; i++) {
        if (blocked.includes(segs[i])) return { ok: false, message: `보안상 업로드가 차단된 파일 형식(.${segs[i]})입니다.` };
    }
    const ext = segs[segs.length - 1];
    if (!allowedExts.includes(ext)) return { ok: false, message: `허용된 파일 형식(${allowedExts.join(', ')})만 업로드할 수 있습니다.` };
    if (file.size > (maxMb || 15) * 1024 * 1024) return { ok: false, message: `파일 용량은 ${maxMb || 15}MB 이하만 가능합니다.` };
    return { ok: true };
}

window.addEventListener('beforeunload', revokeAllAudioBlobs);

// ============================================================================
// 1. 보안 뷰어 엔진
// ============================================================================
(function initAssignSecurity() {
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('selectstart', e => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        e.preventDefault();
    });
    window.addEventListener('dragstart', e => e.preventDefault());
    document.addEventListener('copy', e => {
        if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
        e.preventDefault();
        try { navigator.clipboard.writeText(''); } catch (err) {}
        alert('고객 정보 보호를 위해 복사는 금지되어 있습니다.');
    });
    document.addEventListener('cut', e => {
        if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
        e.preventDefault();
    });
    window.addEventListener('blur', () => document.body.classList.add('capture-protect-mode'));
    window.addEventListener('focus', () => document.body.classList.remove('capture-protect-mode'));
    document.addEventListener('keydown', e => {
        const k = e.key ? e.key.toLowerCase() : '';
        if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))) {
            e.preventDefault(); return;
        }
        if ((e.ctrlKey || e.metaKey) && (k === 'u' || k === 's' || k === 'c' || k === 'p')) {
            if (k === 'c' && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
            e.preventDefault();
            try { navigator.clipboard.writeText(''); } catch (err) {}
            return;
        }
        if (e.key === 'PrintScreen' || e.keyCode === 44 || ((e.altKey || e.metaKey) && e.shiftKey && k === 's')) {
            e.preventDefault();
            try { navigator.clipboard.writeText(''); } catch (err) {}
            alert('고객 정보 보호를 위해 화면 캡처 및 복사가 금지되어 있습니다.');
        }
    });
    syncDatumActivity();
    ['mousedown', 'keypress', 'input', 'scroll', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, syncDatumActivity, { passive: true });
    });
    setInterval(syncDatumActivity, 2 * 60 * 1000);
})();

function escHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function fmtNum(n) { return Number(n || 0).toLocaleString('ko-KR'); }

function formatSeconds(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function stampNowFile() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
}

const _datumAdminExportCore = Object.freeze((() => {
    let _serverVerifiedAdmin = false;
    let _verifiedUserId = '';
    let _verifiedSessionId = '';

    async function fetchAssignedPayload(url, reqUserId, reqSessionId) {
        _serverVerifiedAdmin = false;
        _verifiedUserId = '';
        _verifiedSessionId = '';
        const response = await fetch(url);
        const data = await response.json();
        if (
            data &&
            !Array.isArray(data) &&
            data.success === true &&
            data.isAdmin === true &&
            data.teamContext &&
            data.teamContext.isAdmin === true
        ) {
            _serverVerifiedAdmin = true;
            _verifiedUserId = String(reqUserId || '').trim();
            _verifiedSessionId = String(reqSessionId || '').trim();
        }
        return data;
    }

    function isVerifiedAdmin() {
        if (!_serverVerifiedAdmin) return false;
        const liveUid = String(localStorage.getItem('datum_logged_id') || currentUserId || '').trim();
        const liveSid = String(localStorage.getItem('datum_session_id') || '').trim();
        const liveAgent = String(localStorage.getItem('datum_logged_user') || currentAgent || '').trim();
        if (!liveAgent) return false;
        if (liveUid !== _verifiedUserId || liveSid !== _verifiedSessionId) return false;
        return Boolean(isAdminUser === true && teamContext && teamContext.isAdmin === true);
    }

    function canExportNow() {
        return isVerifiedAdmin() && activeTab === 'admin';
    }

    function sanitizeCsvCell(v) {
        const s = String(v == null ? '' : v);
        const neutralized = /^[=+\-@\t\r]/.test(s) ? ("'" + s) : s;
        return `"${neutralized.replace(/"/g, '""')}"`;
    }

    function downloadAdminCsv(filePrefix, headers, rows) {
        if (!canExportNow()) {
            console.warn('[DATUM 보안] 본사 최고관리자 어드민 탭 전용 기능입니다. 엑셀 다운로드가 차단되었습니다.');
            return false;
        }
        const lines = [headers.map(sanitizeCsvCell).join(',')].concat((rows || []).map(r => r.map(sanitizeCsvCell).join(',')));
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filePrefix}_${stampNowFile()}.csv`;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            try { document.body.removeChild(a); } catch (_) {}
            try { URL.revokeObjectURL(url); } catch (_) {}
        }, 1500);
        return true;
    }

    return { fetchAssignedPayload, isVerifiedAdmin, canExportNow, sanitizeCsvCell, downloadAdminCsv };
})());

function downloadUtf8Csv(filePrefix, headers, rows) {
    return _datumAdminExportCore.downloadAdminCsv(filePrefix, headers, rows);
}

function getSessionPayload(extra) {
    return Object.assign({
        userId: currentUserId,
        agentName: currentAgent || '',
        sessionId: localStorage.getItem('datum_session_id') || '',
        sessionToken: localStorage.getItem('datum_session_token') || ''
    }, extra || {});
}

async function postGas(payload) {
    const res = await fetch(GAS_WEBAPP_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(getSessionPayload(payload))
    });
    const data = await res.json();
    if (data && data.sessionExpired) {
        alert(data.message || "로그인 세션이 만료되었습니다. 메인 홈페이지에서 다시 로그인해 주세요.");
        window.location.href = 'index.html';
    }
    return data;
}

function isLeaderView() {
    return Boolean(teamContext && (teamContext.memberType === '팀장' || (teamContext.members && teamContext.members.length > 0)));
}

function isSubMemberView() {
    return Boolean(teamContext && teamContext.memberType === '소속팀원' && teamContext.leaderId);
}

function switchAssignTab(tab) {
    if (tab === 'admin' && !_datumAdminExportCore.isVerifiedAdmin()) {
        console.warn('[DATUM 보안] 본사 최고관리자 전용 탭 접근이 차단되었습니다.');
        const adminPnl = document.getElementById('panelAdminTab');
        const adminBox = document.getElementById('adminPanelContainer');
        if (adminPnl) adminPnl.classList.add('hidden');
        if (adminBox) adminBox.innerHTML = '';
        return false;
    }
    activeTab = tab;
    ['db', 'team', 'admin'].forEach(k => {
        const cap = k.charAt(0).toUpperCase() + k.slice(1);
        const btn = document.getElementById(`tabBtn${cap}`);
        const pnl = document.getElementById(`panel${cap}Tab`);
        if (btn) btn.classList.toggle('is-active', k === tab);
        if (pnl) pnl.classList.toggle('hidden', k !== tab);
    });
    const saveWrap = document.getElementById('floatingSaveWrap');
    if (saveWrap) saveWrap.classList.toggle('hidden', tab !== 'db');
    if (tab === 'team') renderTeamManagePanel();
    if (tab === 'admin') loadAdminPanelData();
    return true;
}

function format30DayValidity(db) {
    if (db && db.timeLimit && String(db.timeLimit).trim() !== '') return String(db.timeLimit).trim();
    if (db && db.assignDate) {
        const dt = new Date(String(db.assignDate).replace(/\./g, '-').trim());
        if (!isNaN(dt.getTime())) {
            const remainHours = Math.max(0, 8760 - Math.max(0, Math.floor((Date.now() - dt.getTime()) / 3600000)));
            return `${Math.floor(remainHours / 24)}일 ${remainHours % 24}시간 남음`;
        }
    }
    return '1년 (365일 / 8,760시간)';
}

function renderAsBadge(asApproval, asReason) {
    const st = String(asApproval || '').trim();
    if (st === '승인') return `<span class="datum-tag datum-tag-dark">회수승인</span>`;
    if (st === '반려') return `<span class="datum-tag datum-tag-danger"><span class="datum-dot datum-dot-danger"></span>회수반려</span>`;
    if (st === '대기' || asReason) return `<span class="datum-tag"><span class="datum-dot datum-dot-muted"></span>회수요청</span>`;
    return `<span class="datum-tag datum-tag-surface">정상</span>`;
}

function renderProofStatusTag(asFileUrl) {
    if (!asFileUrl) return '';
    return `<span class="datum-tag datum-tag-surface"><span class="datum-dot"></span>증빙 제출완료</span>`;
}

// ============================================================================
// 2. 비공개 Blob URL 오디오 플레이어 (iframe 0건)
// ============================================================================
function extractDriveFileId(url) {
    if (!url) return "";
    const m1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (m1 && m1[1]) return m1[1];
    const m2 = String(url).match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (m2 && m2[1]) return m2[1];
    return "";
}

function buildAudioPlayerHtml(rawUrl, isMobile, keyId) {
    const fileId = extractDriveFileId(rawUrl);
    if (!fileId) {
        return `<div style="height:40px; display:flex; align-items:center; justify-content:center; border:1px solid #E5E5E5; background:#FAFAFA; font-size:11.5px; color:#888888;">녹취 미연결</div>`;
    }
    const pfx = isMobile ? 'm_' : 'd_';
    return `
        <div id="${pfx}audio_box_${keyId}" class="datum-audio-player">
            <button type="button" id="${pfx}audio_btn_${keyId}" onclick="playAudioStream('${fileId}', '${keyId}', '${pfx}')" class="datum-btn datum-btn-outline-dark datum-btn-full datum-btn-xs">
                녹취 불러오기 · 바로 듣기
            </button>
            <div id="${pfx}audio_player_wrap_${keyId}" class="hidden"></div>
        </div>
    `;
}

function playMobileAudio(fileId, index) { return playAudioStream(fileId, index, 'm_'); }

async function playAudioStream(fileId, keyId, pfx = 'm_') {
    syncDatumActivity();
    const btn = document.getElementById(`${pfx}audio_btn_${keyId}`);
    const wrap = document.getElementById(`${pfx}audio_player_wrap_${keyId}`);
    if (!btn || !wrap) return;
    btn.disabled = true;
    btn.innerText = "비공개 녹취 스트리밍 준비 중...";

    const sessionId = localStorage.getItem('datum_session_id') || '';
    const sessionToken = localStorage.getItem('datum_session_token') || '';
    const streamUrl = `${GAS_WEBAPP_URL}?mode=getAudio&fileId=${encodeURIComponent(fileId)}&agent=${encodeURIComponent(currentAgent || '')}&userId=${encodeURIComponent(currentUserId)}&sessionId=${encodeURIComponent(sessionId)}&sessionToken=${encodeURIComponent(sessionToken)}`;
    try {
        const res = await fetch(streamUrl);
        const data = await res.json();
        if (data && data.sessionExpired) {
            alert(data.message || "로그인 세션이 만료되었습니다. 메인 홈페이지에서 다시 로그인해 주세요.");
            window.location.href = 'index.html';
            return;
        }
        if (data.success && data.base64) {
            const blobKey = `${pfx}${keyId}`;
            if (activeAudioBlobUrls.has(blobKey)) {
                try { URL.revokeObjectURL(activeAudioBlobUrls.get(blobKey)); } catch (e) {}
            }
            const bin = atob(data.base64), arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const mime = data.mimeType || 'audio/mp4';
            const audioBlobUrl = URL.createObjectURL(new Blob([arr], { type: mime }));
            activeAudioBlobUrls.set(blobKey, audioBlobUrl);

            btn.classList.add('hidden');
            wrap.classList.remove('hidden');
            wrap.innerHTML = `
                <div class="datum-audio-bar-wrap">
                    <button type="button" id="${pfx}audio_toggle_${keyId}" class="datum-audio-play-btn" aria-label="재생 또는 일시정지">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>
                    </button>
                    <div class="datum-audio-timeline">
                        <input type="range" id="${pfx}audio_seek_${keyId}" min="0" max="100" value="0" step="0.1" class="datum-audio-range" aria-label="재생 위치">
                        <div class="datum-audio-time">
                            <span id="${pfx}audio_cur_${keyId}">00:00</span>
                            <span id="${pfx}audio_dur_${keyId}">00:00</span>
                        </div>
                    </div>
                </div>
                <audio id="${pfx}audio_el_${keyId}" playsinline controlsList="nodownload noplaybackrate" disablePictureInPicture oncontextmenu="return false" style="display:none;"><source src="${audioBlobUrl}" type="${escHtml(mime)}"></audio>`;

            const audioEl = document.getElementById(`${pfx}audio_el_${keyId}`);
            const toggleBtn = document.getElementById(`${pfx}audio_toggle_${keyId}`);
            const seekEl = document.getElementById(`${pfx}audio_seek_${keyId}`);
            const curEl = document.getElementById(`${pfx}audio_cur_${keyId}`);
            const durEl = document.getElementById(`${pfx}audio_dur_${keyId}`);
            const iconPlay = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>`;
            const iconPause = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1" width="3" height="10"/><rect x="7" y="1" width="3" height="10"/></svg>`;
            if (audioEl && toggleBtn && seekEl) {
                audioEl.addEventListener('loadedmetadata', () => { if (durEl) durEl.innerText = formatSeconds(audioEl.duration); });
                audioEl.addEventListener('timeupdate', () => {
                    if (curEl) curEl.innerText = formatSeconds(audioEl.currentTime);
                    if (audioEl.duration && isFinite(audioEl.duration)) seekEl.value = String((audioEl.currentTime / audioEl.duration) * 100);
                });
                audioEl.addEventListener('play', () => { toggleBtn.innerHTML = iconPause; syncDatumActivity(); });
                audioEl.addEventListener('pause', () => { toggleBtn.innerHTML = iconPlay; });
                audioEl.addEventListener('ended', () => { toggleBtn.innerHTML = iconPlay; });
                toggleBtn.addEventListener('click', () => { syncDatumActivity(); if (audioEl.paused) audioEl.play().catch(() => {}); else audioEl.pause(); });
                seekEl.addEventListener('input', () => { if (audioEl.duration && isFinite(audioEl.duration)) audioEl.currentTime = (Number(seekEl.value) / 100) * audioEl.duration; });
                audioEl.play().catch(() => {});
            }
        } else {
            alert("녹취 로드 실패: " + (data.error || "열람 권한이 없거나 파일을 찾을 수 없습니다."));
            btn.disabled = false;
            btn.innerText = "다시 시도하기";
        }
    } catch (err) {
        alert("통신 오류가 발생했습니다. 다시 눌러주세요.");
        btn.disabled = false;
        btn.innerText = "녹취 불러오기 · 바로 듣기";
    }
}

// ============================================================================
// 3. 데이터 로드 · 다차원 필터 · 실시간 요약 · 팀장 교차 집계 현황판
// ============================================================================
async function loadAssignedDBs() {
    modifiedRows.clear();
    selectedRowIdxs.clear();
    revokeAllAudioBlobs();
    const sessionId = localStorage.getItem('datum_session_id') || '';
    const sessionToken = localStorage.getItem('datum_session_token') || '';
    try {
        const url = `${GAS_WEBAPP_URL}?includeMeta=1&agent=${encodeURIComponent(currentAgent || '')}&userId=${encodeURIComponent(currentUserId)}&sessionId=${encodeURIComponent(sessionId)}&sessionToken=${encodeURIComponent(sessionToken)}`;
        const data = await _datumAdminExportCore.fetchAssignedPayload(url, currentUserId, sessionId);
        if (data && data.sessionExpired) {
            alert("로그인 세션이 만료되었습니다. 메인 홈페이지에서 다시 로그인해 주세요.");
            window.location.href = 'index.html';
            return;
        }

        if (Array.isArray(data)) {
            // 구버전 GAS 응답 하위 호환
            allDBList = data.map(normalizeDbItem);
            isAdminUser = false;
            teamContext.isAdmin = false;
        } else if (data && data.success) {
            allDBList = (Array.isArray(data.items) ? data.items : []).map(normalizeDbItem);
            if (data.teamContext) teamContext = Object.assign(teamContext, data.teamContext);
            registeredProducts = Array.isArray(data.products) ? data.products : [];
            approvedRecallCount = Number(data.approvedRecallCount || 0);
            approvedRecallByMember = data.approvedRecallByMember || {};
            isAdminUser = Boolean(data.isAdmin === true && teamContext && teamContext.isAdmin === true);
        } else {
            allDBList = [];
            isAdminUser = false;
            teamContext.isAdmin = false;
        }

        updateRoleHeaderUI();
        populateFilterDropdowns();
        applyDbFilters();
        if (activeTab === 'team') renderTeamManagePanel();
    } catch (error) {
        document.getElementById('dbContainer').innerHTML = `
            <div class="datum-panel-surface" style="text-align:center; padding:56px 20px; color:#9B1C1C;">
                배정 데이터를 불러오는 중 오류가 발생했습니다.
            </div>`;
    }
}

function normalizeDbItem(db) {
    const dt = String(db.assignDate || '').trim();
    return Object.assign({}, db, {
        assignMonth: db.assignMonth || (dt.length >= 7 ? dt.slice(0, 7) : ''),
        productName: db.productName || '일반 DB',
        hasAudio: db.hasAudio !== undefined ? Boolean(db.hasAudio) : Boolean(extractDriveFileId(db.audioUrl)),
        assignedMemberId: String(db.assignedMemberId || '').trim(),
        assignedMemberName: String(db.assignedMemberName || '').trim()
    });
}

function updateRoleHeaderUI() {
    const roleEl = document.getElementById('memberRoleBadge');
    if (roleEl) {
        const tName = teamContext.teamName ? ` · ${teamContext.teamName}` : '';
        roleEl.innerText = `${teamContext.memberType || '개인'}${tName}`;
        roleEl.className = teamContext.memberType === '팀장' ? 'datum-tag datum-tag-dark' : 'datum-tag datum-tag-surface';
    }
    const verifiedAdmin = _datumAdminExportCore.isVerifiedAdmin();
    const tabsBar = document.getElementById('assignTabsBar');
    let adminTabBtn = document.getElementById('tabBtnAdmin');
    if (verifiedAdmin) {
        if (!adminTabBtn && tabsBar) {
            adminTabBtn = document.createElement('button');
            adminTabBtn.type = 'button';
            adminTabBtn.id = 'tabBtnAdmin';
            adminTabBtn.className = `assign-tab${activeTab === 'admin' ? ' is-active' : ''}`;
            adminTabBtn.innerText = '녹취 자동매칭 · 회수요청 어드민';
            adminTabBtn.setAttribute('onclick', "switchAssignTab('admin')");
            tabsBar.appendChild(adminTabBtn);
        }
    } else {
        if (adminTabBtn) adminTabBtn.remove();
        const adminPnl = document.getElementById('panelAdminTab');
        const adminBox = document.getElementById('adminPanelContainer');
        if (adminPnl) adminPnl.classList.add('hidden');
        if (adminBox) adminBox.innerHTML = '';
        if (activeTab === 'admin') switchAssignTab('db');
    }

    const filtMem = document.getElementById('filtMember');
    const leaderSec = document.getElementById('leaderControlSection');
    const showLeader = isLeaderView();
    if (filtMem) filtMem.classList.toggle('hidden', !showLeader);
    if (leaderSec) leaderSec.classList.toggle('hidden', !showLeader);
}

function populateFilterDropdowns() {
    const mSel = document.getElementById('filtMonth');
    if (mSel) {
        const prevM = mSel.value;
        const months = Array.from(new Set(allDBList.map(d => d.assignMonth).filter(Boolean))).sort().reverse();
        mSel.innerHTML = `<option value="">전체 기간 (귀속월)</option>` + months.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join('');
        if (prevM && months.includes(prevM)) mSel.value = prevM;
    }

    const pSel = document.getElementById('filtProduct');
    if (pSel) {
        const prevP = pSel.value;
        const prods = Array.from(new Set(registeredProducts.concat(allDBList.map(d => d.productName)).filter(Boolean)));
        pSel.innerHTML = `<option value="">전체 상품</option>` + prods.map(p => `<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('');
        if (prevP && prods.includes(prevP)) pSel.value = prevP;
    }

    const members = teamContext.members || [];
    const memFilt = document.getElementById('filtMember');
    if (memFilt) {
        const prevMem = memFilt.value;
        memFilt.innerHTML = `<option value="">담당 팀원 전체</option><option value="__LEADER_POOL__">팀장 본인 (미배정)</option>` +
            members.map(m => `<option value="${escHtml(m.userId)}">${escHtml(m.name)} (${escHtml(m.userId)})</option>`).join('');
        if (prevMem) memFilt.value = prevMem;
    }

    const quickSel = document.getElementById('quickAssignMemberSel');
    if (quickSel) {
        const prevQ = quickSel.value;
        quickSel.innerHTML = `<option value="">배정할 산하 팀원 선택</option>` +
            members.map(m => `<option value="${escHtml(m.userId)}">${escHtml(m.name)} (${escHtml(m.userId)})</option>`).join('');
        if (prevQ) quickSel.value = prevQ;
    }
}

function getBaseMonthProductFiltered() {
    const month = (document.getElementById('filtMonth') || {}).value || '';
    const dFrom = (document.getElementById('filtDateFrom') || {}).value || '';
    const dTo = (document.getElementById('filtDateTo') || {}).value || '';
    const prod = (document.getElementById('filtProduct') || {}).value || '';
    return allDBList.filter(db => {
        if (month && db.assignMonth !== month) return false;
        if (dFrom && db.assignDate && db.assignDate < dFrom) return false;
        if (dTo && db.assignDate && db.assignDate > dTo) return false;
        if (prod && db.productName !== prod) return false;
        return true;
    });
}

function applyDbFilters() {
    const baseList = getBaseMonthProductFiltered();
    const assignState = (document.getElementById('filtAssignState') || {}).value || '';
    const memVal = (document.getElementById('filtMember') || {}).value || '';
    const kw = ((document.getElementById('filtKeyword') || {}).value || '').trim().toLowerCase();

    filteredDBList = baseList.filter(db => {
        if (assignState === 'unassigned' && db.assignedMemberId) return false;
        if (assignState === 'assigned' && !db.assignedMemberId) return false;
        if (assignState === 'recall' && !db.asReason && !db.asApproval) return false;
        if (memVal === '__LEADER_POOL__' && db.assignedMemberId) return false;
        if (memVal && memVal !== '__LEADER_POOL__' && db.assignedMemberId !== memVal) return false;
        if (kw) {
            const hay = `${db.customerName} ${db.phone} ${db.region} ${db.sido} ${db.gugun} ${db.productName} ${db.assignedMemberName} ${db.note}`.toLowerCase();
            if (!hay.includes(kw)) return false;
        }
        return true;
    });

    const cntEl = document.getElementById('assignedCountSummary');
    if (cntEl) cntEl.innerText = `조회 ${fmtNum(filteredDBList.length)}건 / 전체 ${fmtNum(allDBList.length)}건`;

    renderSummaryCards(baseList);
    if (isLeaderView()) renderLeaderMatrix(baseList);
    renderDBList(filteredDBList);
    updateSelectedCountBadge();
}

function resetDbFilters() {
    ['filtMonth', 'filtDateFrom', 'filtDateTo', 'filtProduct', 'filtAssignState', 'filtMember', 'filtKeyword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    applyDbFilters();
}

function renderSummaryCards(baseList) {
    const box = document.getElementById('dbSummaryCards');
    if (!box) return;
    const audit = verifyAllocationTotals(baseList);
    const total = audit.total;
    const assigned = audit.assigned;
    const unassigned = audit.unassigned;
    const withAudio = baseList.filter(d => d.hasAudio).length;
    const recallReq = baseList.filter(d => d.asReason || d.asApproval === '대기').length;

    const cards = isSubMemberView()
        ? [
            { key: 'sub_total', label: '본인 배정 수량', val: `${fmtNum(total)}건`, dark: true },
            { key: 'sub_audio', label: '녹취 연결 완료', val: `${fmtNum(withAudio)}건` },
            { key: 'sub_normal', label: '상담 진행 · 정상', val: `${fmtNum(total - recallReq)}건` },
            { key: 'sub_recall', label: '회수(A/S) 요청', val: `${fmtNum(recallReq)}건` }
        ]
        : [
            { key: 'tot_in', label: '총 구매(입고) 수량', val: `${fmtNum(total)}건`, dark: true },
            { key: 'tot_assigned', label: '팀원 배정 수량', val: `${fmtNum(assigned)}건` },
            { key: 'tot_unassigned', label: '미배정 잔여 수량', val: `${fmtNum(unassigned)}건` },
            { key: 'tot_audio', label: '녹취 연결 완료', val: `${fmtNum(withAudio)}건` },
            { key: 'tot_recall', label: '회수(A/S) 요청 · 승인', val: `${fmtNum(recallReq)} / ${fmtNum(approvedRecallCount)}건` }
        ];

    box.innerHTML = cards.map(c => {
        const pulseCls = getMetricUpdateCls('kpi_' + c.key, c.val);
        return `
        <div class="assign-kpi-card ${c.dark ? 'is-dark' : ''}">
            <span class="assign-kpi-label">${escHtml(c.label)}</span>
            <strong class="assign-kpi-val tnum${pulseCls}">${escHtml(c.val)}</strong>
        </div>`;
    }).join('');

    // 비차단 관리자 전용 수량 검산 배지 (시트 데이터 불일치 시 업무 중단 없이 최고관리자에게만 노출)
    let badgeEl = document.getElementById('adminAllocationCheckBadge');
    if (!audit.ok && _datumAdminExportCore.isVerifiedAdmin()) {
        if (!badgeEl) {
            badgeEl = document.createElement('div');
            badgeEl.id = 'adminAllocationCheckBadge';
            badgeEl.className = 'datum-assert-badge';
            box.insertAdjacentElement('afterend', badgeEl);
        }
        badgeEl.innerHTML = `<span><span class="datum-dot datum-dot-danger" style="margin-right:6px;"></span>관리자 배분 검산 확인: ${escHtml(audit.issues.join(' / '))}</span><span style="font-size:11px; color:#666666;">업무 화면 정상 유지</span>`;
    } else if (badgeEl) {
        badgeEl.remove();
    }
}

function buildLeaderMatrixData(baseList) {
    const prods = Array.from(new Set(baseList.map(d => d.productName).filter(Boolean)));
    const activeProds = prods.length ? prods : ['일반 DB'];
    const members = teamContext.members || [];
    const rowDefs = [{ id: '__LEADER_POOL__', label: `${teamContext.name || currentAgent} (미배정 잔여)` }]
        .concat(members.map(m => ({ id: m.userId, label: `${m.name} (${m.userId})` })));

    const rows = rowDefs.map(def => {
        const subset = baseList.filter(d => def.id === '__LEADER_POOL__' ? !d.assignedMemberId : d.assignedMemberId === def.id);
        const byProd = {};
        activeProds.forEach(p => { byProd[p] = subset.filter(d => d.productName === p).length; });
        const recallPending = subset.filter(d => d.asReason || d.asApproval === '대기').length;
        const normalCnt = subset.length - recallPending;
        const recallApproved = Number(approvedRecallByMember[def.id] || 0);
        return { id: def.id, label: def.label, byProd, total: subset.length, normalCnt, recallPending, recallApproved };
    });
    return { activeProds, rows };
}

function renderLeaderMatrix(baseList) {
    const wrap = document.getElementById('leaderMatrixWrap');
    if (!wrap) return;
    const { activeProds, rows } = buildLeaderMatrixData(baseList);
    const activeMemFilter = (document.getElementById('filtMember') || {}).value || '';

    wrap.innerHTML = `
        <table class="datum-table" style="min-width:780px;">
            <thead>
                <tr>
                    <th>산하 팀원 (클릭 시 필터)</th>
                    ${activeProds.map(p => `<th class="num">${escHtml(p)}</th>`).join('')}
                    <th class="num">총 배정 합계</th>
                    <th class="num">정상 · 상담진행</th>
                    <th class="num">회수요청(대기)</th>
                    <th class="num">회수승인(차감)</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(r => `
                    <tr class="assign-matrix-row-click ${activeMemFilter === r.id ? 'is-selected' : ''}" data-mem-id="${escHtml(r.id)}" onclick="filterByMatrixMember(this.getAttribute('data-mem-id'))">
                        <td style="font-weight:600;">${escHtml(r.label)}</td>
                        ${activeProds.map(p => `<td class="num tnum">${fmtNum(r.byProd[p])}</td>`).join('')}
                        <td class="num tnum" style="font-weight:700;">${fmtNum(r.total)}건</td>
                        <td class="num tnum">${fmtNum(r.normalCnt)}건</td>
                        <td class="num tnum">${fmtNum(r.recallPending)}건</td>
                        <td class="num tnum">${fmtNum(r.recallApproved)}건</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>`;
}

function filterByMatrixMember(memId) {
    const sel = document.getElementById('filtMember');
    if (!sel) return;
    sel.value = (sel.value === memId) ? '' : memId;
    applyDbFilters();
}

function exportFilteredDbCsv() {
    if (!_datumAdminExportCore.canExportNow()) {
        console.warn('[DATUM 보안] 본사 최고관리자 어드민 탭 전용 기능입니다. 고객 DB 엑셀 다운로드가 차단되었습니다.');
        return false;
    }
    const headers = ['귀속월', '배분날짜', 'DB상품명', '권역', '고객명', '연락처', '상세주소', '생년월일', '성별', '담당팀원', '녹취연결', '상태', '회수사유', '회수승인', '메모'];
    const rows = filteredDBList.map(d => [
        d.assignMonth, d.assignDate, d.productName, d.region, d.customerName, d.phone,
        `${d.sido || ''} ${d.gugun || ''} ${d.dong || ''}`.trim(), d.birth, d.gender,
        d.assignedMemberName || '미배정(팀장보유)', d.hasAudio ? 'Y' : 'N',
        d.status, d.asReason, d.asApproval, d.note || d.memo
    ]);
    return downloadUtf8Csv('데이텀_고객정보관리', headers, rows);
}

function exportLeaderMatrixCsv() {
    if (!_datumAdminExportCore.canExportNow()) {
        console.warn('[DATUM 보안] 본사 최고관리자 어드민 탭 전용 기능입니다. 배분통계 엑셀 다운로드가 차단되었습니다.');
        return false;
    }
    const baseList = getBaseMonthProductFiltered();
    const { activeProds, rows } = buildLeaderMatrixData(baseList);
    const headers = ['담당팀원'].concat(activeProds).concat(['총배정합계', '정상상담진행', '회수요청대기', '회수승인차감']);
    const dataRows = rows.map(r => [r.label].concat(activeProds.map(p => r.byProd[p])).concat([r.total, r.normalCnt, r.recallPending, r.recallApproved]));
    return downloadUtf8Csv('데이텀_팀배분통계', headers, dataRows);
}

// ============================================================================
// 4. 고객 DB 목록 렌더링 (PC 테이블 + 모바일 카드 · 체크박스 선택 배분)
// ============================================================================
function syncAsField(rowIdx, fieldBase, val) {
    syncDatumActivity();
    const dEl = document.getElementById(`${fieldBase}_${rowIdx}`);
    const mEl = document.getElementById(`m_${fieldBase}_${rowIdx}`);
    if (dEl && dEl.value !== val) dEl.value = val;
    if (mEl && mEl.value !== val) mEl.value = val;
    markModified(rowIdx);
}

function generateAsReasonSelect(id, val, rowIdx) {
    return `
        <select id="${id}" onchange="syncAsField(${rowIdx}, 'asReason', this.value)" class="datum-select" style="min-height:40px; font-size:12.5px;">
            <option value="" ${val === '' ? 'selected' : ''}>- 정상진행 (회수요청 시 사유선택) -</option>
            <option value="결번/없는번호" ${val === '결번/없는번호' ? 'selected' : ''}>회수요청: 결번/없는번호</option>
            <option value="신청자본인아님" ${val === '신청자본인아님' ? 'selected' : ''}>회수요청: 신청자 본인 아님</option>
            <option value="설계사/동종업계" ${val === '설계사/동종업계' ? 'selected' : ''}>회수요청: 설계사/동종업계</option>
            <option value="장기부재" ${val === '장기부재' ? 'selected' : ''}>회수요청: 장기부재</option>
            <option value="초기거절/불량" ${val === '초기거절/불량' ? 'selected' : ''}>회수요청: 초기거절/불량</option>
        </select>`;
}

function toggleDbRowCheck(rowIdx, checked) {
    if (checked) selectedRowIdxs.add(Number(rowIdx));
    else selectedRowIdxs.delete(Number(rowIdx));
    updateSelectedCountBadge();
}

function toggleSelectAllFiltered(checked) {
    filteredDBList.forEach(d => {
        if (checked) selectedRowIdxs.add(Number(d.rowIdx));
        else selectedRowIdxs.delete(Number(d.rowIdx));
    });
    renderDBList(filteredDBList);
    updateSelectedCountBadge();
}

function updateSelectedCountBadge() {
    const b = document.getElementById('selectedDbCountBadge');
    if (b) b.innerText = `선택 ${selectedRowIdxs.size}건`;
}

function renderDBList(dbs) {
    const container = document.getElementById('dbContainer');
    if (!container) return;

    if (!dbs || dbs.length === 0) {
        container.innerHTML = `<div class="datum-panel-surface" style="text-align:center; padding:64px 20px; color:#888888;">조회 조건에 해당하는 DB가 없습니다.</div>`;
        return;
    }

    const showLeaderCols = isLeaderView();
    let desktopHtml = '';
    let mobileHtml = '';

    dbs.forEach((db, idx) => {
        const rKey = Number(db.rowIdx);
        const valAsReason = db.asReason || '';
        const valNote = db.note || '';
        const validityText = format30DayValidity(db);
        const approvalBadge = renderAsBadge(db.asApproval, db.asReason);
        const proofTag = renderProofStatusTag(db.asFileUrl);
        const addr = `${db.sido || ''} ${db.gugun || ''} ${db.dong || ''}`.trim() || '-';
        const assigneeTag = db.assignedMemberId
            ? `<span class="datum-tag datum-tag-dark">${escHtml(db.assignedMemberName || db.assignedMemberId)}</span>`
            : `<span class="datum-tag datum-tag-surface">미배정</span>`;

        desktopHtml += `
            <tr>
                ${showLeaderCols ? `<td class="center"><input type="checkbox" ${selectedRowIdxs.has(rKey) ? 'checked' : ''} onchange="toggleDbRowCheck(${rKey}, this.checked)" class="datum-checkbox"></td>` : ''}
                <td class="center tnum" style="color:#666666; font-weight:600;">${String(idx + 1).padStart(2, '0')}</td>
                <td class="datum-date">${escHtml(db.assignDate || '-')}</td>
                <td style="font-size:12px; color:#333333;">${escHtml(db.productName)}</td>
                <td class="datum-phone" style="font-weight:600;">${escHtml(db.phone || '-')}</td>
                <td class="center"><span class="datum-tag datum-tag-surface">${escHtml(db.region || '-')}</span></td>
                <td style="font-weight:600; color:#111111;">${escHtml(db.customerName || '-')}</td>
                <td style="color:#444444;">${escHtml(addr)}</td>
                <td class="tnum" style="color:#666666;">${escHtml(db.birth || '-')} / ${escHtml(db.gender || '-')}</td>
                ${showLeaderCols ? `<td class="center">${assigneeTag}</td>` : ''}
                <td class="center">${approvalBadge}</td>
                <td class="center tnum" style="font-size:12px; font-weight:600; color:#111111;">${escHtml(validityText)}</td>
            </tr>
            <tr style="background:#FAFAFA;">
                <td colspan="${showLeaderCols ? 12 : 10}" style="padding:10px 14px; border-bottom:2px solid #111111;">
                    <div id="edit_area_${rKey}" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <div style="width:24%; min-width:220px;">${buildAudioPlayerHtml(db.audioUrl, false, rKey)}</div>
                        <div style="width:19%; min-width:170px;">${generateAsReasonSelect(`asReason_${rKey}`, valAsReason, rKey)}</div>
                        <div style="flex:1; min-width:180px;">
                            <input type="text" id="note_${rKey}" value="${escHtml(valNote)}" oninput="syncAsField(${rKey}, 'note', this.value)" placeholder="상담 메모 또는 회수요청 근거 입력" class="datum-input" style="min-height:40px; font-size:12.5px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                            <input type="file" id="asFile_${rKey}" accept="audio/*,image/*,.mp3,.m4a,.wav,.jpg,.png,.pdf" onchange="markModified(${rKey})" class="datum-file-input" style="width:175px;">
                            ${proofTag}
                            <button type="button" onclick="openAsModal(${rKey})" class="datum-btn datum-btn-outline-dark datum-btn-xs">회수요청</button>
                        </div>
                    </div>
                </td>
            </tr>`;

        mobileHtml += `
            <article id="m_edit_area_${rKey}" class="datum-panel" style="padding:18px 16px; margin-bottom:14px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-bottom:12px; margin-bottom:12px; border-bottom:1px solid #E5E5E5;">
                    <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                        ${showLeaderCols ? `<input type="checkbox" ${selectedRowIdxs.has(rKey) ? 'checked' : ''} onchange="toggleDbRowCheck(${rKey}, this.checked)" class="datum-checkbox">` : ''}
                        <strong style="font-size:15.5px; color:#111111;">${escHtml(db.customerName || '-')}</strong>
                        <span class="datum-tag datum-tag-surface">${escHtml(db.region || '-')}</span>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">${showLeaderCols ? assigneeTag : ''}${approvalBadge}</div>
                </div>
                <div class="datum-panel-surface" style="padding:12px; margin-bottom:14px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:12.5px;">
                    <div><span style="display:block; font-size:10.5px; color:#888888;">연락처</span><a href="tel:${escHtml(db.phone || '')}" class="datum-phone" style="font-weight:600; color:#111111; text-decoration:underline;">${escHtml(db.phone || '-')}</a></div>
                    <div><span style="display:block; font-size:10.5px; color:#888888;">상품 · 생년월일</span><span class="tnum">${escHtml(db.productName)} · ${escHtml(db.birth || '-')}</span></div>
                    <div style="grid-column:span 2;"><span style="display:block; font-size:10.5px; color:#888888;">주소</span><span>${escHtml(addr)}</span></div>
                    <div style="grid-column:span 2; padding-top:8px; border-top:1px solid #E5E5E5; display:flex; justify-content:space-between;"><span class="datum-date" style="font-size:11.5px; color:#666666;">배정일 ${escHtml(db.assignDate || '-')}</span><span class="tnum" style="font-size:11.5px; font-weight:600;">${escHtml(validityText)}</span></div>
                </div>
                <div style="display:flex; flex-direction:column; gap:10px;">
                    ${buildAudioPlayerHtml(db.audioUrl, true, rKey)}
                    ${generateAsReasonSelect(`m_asReason_${rKey}`, valAsReason, rKey)}
                    <input type="text" id="m_note_${rKey}" value="${escHtml(valNote)}" oninput="syncAsField(${rKey}, 'note', this.value)" placeholder="상담 메모 또는 회수요청 근거 입력" class="datum-input">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                        <input type="file" id="m_asFile_${rKey}" accept="audio/*,image/*,.mp3,.m4a,.wav,.jpg,.png,.pdf" onchange="markModified(${rKey})" class="datum-file-input" style="flex:1; min-width:170px;">
                        <div style="display:flex; align-items:center; gap:6px;">${proofTag}<button type="button" onclick="openAsModal(${rKey})" class="datum-btn datum-btn-outline-dark datum-btn-xs">회수요청</button></div>
                    </div>
                </div>
            </article>`;
    });

    container.innerHTML = `
        <div class="assign-desktop datum-table-wrap">
            <table class="datum-table">
                <thead>
                    <tr>
                        ${showLeaderCols ? `<th class="center" style="width:42px;"><input type="checkbox" onchange="toggleSelectAllFiltered(this.checked)" class="datum-checkbox" aria-label="전체 선택"></th>` : ''}
                        <th class="center" style="width:48px;">번호</th>
                        <th>배분날짜</th>
                        <th>DB상품</th>
                        <th>연락처</th>
                        <th class="center">권역</th>
                        <th>고객명</th>
                        <th>상세주소</th>
                        <th>생년월일 · 성별</th>
                        ${showLeaderCols ? `<th class="center">배정 팀원</th>` : ''}
                        <th class="center">회수 상태</th>
                        <th class="center">열람 기한</th>
                    </tr>
                </thead>
                <tbody>${desktopHtml}</tbody>
            </table>
        </div>
        <div class="assign-mobile">${mobileHtml}</div>`;
}

function markModified(rowIdx) {
    syncDatumActivity();
    modifiedRows.add(Number(rowIdx));
    const dEl = document.getElementById(`edit_area_${rowIdx}`);
    if (dEl) dEl.classList.add('datum-row-modified');
    const mEl = document.getElementById(`m_edit_area_${rowIdx}`);
    if (mEl) mEl.classList.add('datum-row-modified');
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = err => reject(err);
        reader.readAsDataURL(file);
    });
}

function loadImageElementFromFile(file) {
    return new Promise((resolve, reject) => {
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try { URL.revokeObjectURL(objUrl); } catch (_) {}
            resolve(img);
        };
        img.onerror = (err) => {
            try { URL.revokeObjectURL(objUrl); } catch (_) {}
            reject(err || new Error('이미지 디코딩 실패'));
        };
        img.src = objUrl;
    });
}

async function preprocessUploadFileForGas(file, allowedExts, maxMb) {
    const ext = String((file && file.name) || '').toLowerCase().split('.').pop() || '';
    const rasterExts = ['jpg', 'jpeg', 'png', 'webp'];
    const rawLimitMb = maxMb || 15;
    const TRIGGER_BYTES = 3 * 1024 * 1024;
    const MAX_LONG_EDGE = 2200;
    const JPEG_QUALITY = 0.84;

    // PDF 및 오디오(.m4a/.mp3/.wav) 등 비-래스터 파일은 변형 없이 원본 그대로 통과
    if (!file || !rasterExts.includes(ext)) {
        const chk = validateAssignUploadFile(file, allowedExts, rawLimitMb);
        if (!chk.ok) return { ok: false, message: chk.message };
        return {
            ok: true,
            compressed: false,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            originalBytes: file.size,
            base64: await fileToBase64(file)
        };
    }

    // 래스터 이미지: 3MB 초과 또는 긴 변 2200px 초과 고해상도 촬영본만 Canvas 경량 전처리
    let outFile = file;
    let compressed = false;
    try {
        const img = await loadImageElementFromFile(file);
        const origW = img.naturalWidth || img.width || 0;
        const origH = img.naturalHeight || img.height || 0;
        const longEdge = Math.max(origW, origH);
        const needsResize = (file.size > TRIGGER_BYTES) || (longEdge > MAX_LONG_EDGE);

        if (needsResize && origW > 0 && origH > 0) {
            const scale = longEdge > MAX_LONG_EDGE ? (MAX_LONG_EDGE / longEdge) : 1;
            const targetW = Math.max(1, Math.round(origW * scale));
            const targetH = Math.max(1, Math.round(origH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, targetW, targetH);
                ctx.drawImage(img, 0, 0, targetW, targetH);
                const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY));
                // 압축 결과가 원본보다 작을 때만 채택; 크거나 실패 시 원본 안전 폴백
                if (blob && blob.size > 0 && blob.size < file.size) {
                    const baseNoExt = file.name.replace(/\.[^.]+$/, '');
                    outFile = new File([blob], `${baseNoExt}.jpg`, { type: 'image/jpeg' });
                    compressed = true;
                }
            }
        }
    } catch (_) {
        // Canvas 디코딩 예외 시 원본 파일로 즉시 안전 폴백
        outFile = file;
        compressed = false;
    }

    const finalChk = validateAssignUploadFile(outFile, allowedExts, rawLimitMb);
    if (!finalChk.ok) return { ok: false, message: finalChk.message };

    return {
        ok: true,
        compressed,
        fileName: outFile.name,
        mimeType: outFile.type || 'image/jpeg',
        sizeBytes: outFile.size,
        originalBytes: file.size,
        base64: await fileToBase64(outFile)
    };
}

window.__DATUM_ASSIGN_TOOLS__ = {
    verifyAllocationTotals,
    preprocessUploadFileForGas
};

// ============================================================================
// 5. 팀장 배정 · 일괄 수량 배정 · 회수 액션
// ============================================================================
async function assignSelectedDbsToMember() {
    const targetMemberId = (document.getElementById('quickAssignMemberSel') || {}).value || '';
    if (!targetMemberId) { alert("배정할 산하 팀원을 선택해 주세요."); return; }
    const rowIdxs = Array.from(selectedRowIdxs);
    if (!rowIdxs.length) { alert("배정할 DB 행을 체크박스로 먼저 선택해 주세요."); return; }

    try {
        const res = await postGas({ action: "teamAssignSelected", targetMemberId, rowIdxs });
        alert(res.message || "배정이 처리되었습니다.");
        if (res.success) loadAssignedDBs();
    } catch (e) {
        alert("배정 처리 중 통신 오류가 발생했습니다.");
    }
}

async function recallSelectedDbsToPool() {
    const rowIdxs = Array.from(selectedRowIdxs);
    if (!rowIdxs.length) { alert("팀장 풀로 회수할 DB 행을 선택해 주세요."); return; }
    if (!confirm(`선택한 ${rowIdxs.length}건을 팀장 미배정 풀로 회수하시겠습니까?`)) return;
    try {
        const res = await postGas({ action: "teamRecallToPool", rowIdxs });
        alert(res.message || "회수가 완료되었습니다.");
        if (res.success) loadAssignedDBs();
    } catch (e) {
        alert("회수 처리 중 통신 오류가 발생했습니다.");
    }
}

function openBatchAssignModal() {
    const members = teamContext.members || [];
    if (!members.length) { alert("등록된 산하 팀원이 없습니다. 먼저 [팀 관리]에서 팀원을 등록해 주세요."); return; }

    const months = Array.from(new Set(allDBList.map(d => d.assignMonth).filter(Boolean))).sort().reverse();
    const prods = Array.from(new Set(allDBList.map(d => d.productName).filter(Boolean)));
    document.getElementById('batchMonthSel').innerHTML = `<option value="">전체 기간</option>` + months.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join('');
    document.getElementById('batchProductSel').innerHTML = `<option value="">전체 상품</option>` + prods.map(p => `<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('');

    document.getElementById('batchMembersList').innerHTML = members.map((m, idx) => `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 14px; border-bottom:1px solid #E5E5E5;">
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px; font-weight:600;">
                <input type="checkbox" class="batch-mem-chk datum-checkbox" data-idx="${idx}" data-uid="${escHtml(m.userId)}" onchange="refreshBatchAvailablePool()" checked>
                <span>${escHtml(m.name)} (${escHtml(m.userId)})</span>
            </label>
            <div style="display:flex; align-items:center; gap:6px;">
                <input type="number" id="batchQty_${idx}" min="0" value="0" oninput="refreshBatchAvailablePool()" class="datum-input tnum" style="width:84px; min-height:36px; text-align:right;">
                <span style="font-size:12px;">건</span>
            </div>
        </div>`).join('');

    refreshBatchAvailablePool();
    document.getElementById('batchAssignModal').classList.remove('hidden');
}

function closeBatchAssignModal() {
    document.getElementById('batchAssignModal').classList.add('hidden');
}

function getBatchAvailableCount() {
    const m = (document.getElementById('batchMonthSel') || {}).value || '';
    const p = (document.getElementById('batchProductSel') || {}).value || '';
    return allDBList.filter(d => !d.assignedMemberId && (!m || d.assignMonth === m) && (!p || d.productName === p)).length;
}

function getBatchRequestedTotal() {
    let sum = 0;
    document.querySelectorAll('.batch-mem-chk').forEach(c => {
        if (!c.checked) return;
        const idx = c.getAttribute('data-idx');
        const qty = parseInt((document.getElementById(`batchQty_${idx}`) || {}).value || '0', 10) || 0;
        if (qty > 0) sum += qty;
    });
    return sum;
}

function refreshBatchAvailablePool() {
    const cnt = getBatchAvailableCount();
    const reqSum = getBatchRequestedTotal();
    const remAfter = cnt - reqSum;
    const el = document.getElementById('batchAvailCount');
    if (el) {
        const text = remAfter < 0
            ? `${fmtNum(cnt)}건 (요청 ${fmtNum(reqSum)}건 · ${fmtNum(Math.abs(remAfter))}건 초과)`
            : `${fmtNum(cnt)}건 (요청 ${fmtNum(reqSum)}건 · 배정 후 잔여 ${fmtNum(remAfter)}건)`;
        el.innerText = text;
        el.style.color = remAfter < 0 ? '#9B1C1C' : '#111111';
    }
    const submitBtn = document.getElementById('batchAssignSubmitBtn');
    if (submitBtn && !submitBtn.innerText.includes('배정 중')) {
        submitBtn.disabled = remAfter < 0;
    }
}

function applyEqualSplitToBatch() {
    const avail = getBatchAvailableCount();
    const checks = Array.from(document.querySelectorAll('.batch-mem-chk')).filter(c => c.checked);
    if (!checks.length) { alert("균등 배분할 팀원을 1명 이상 체크해 주세요."); return; }
    document.querySelectorAll('.batch-mem-chk').forEach(c => {
        const inp = document.getElementById(`batchQty_${c.getAttribute('data-idx')}`);
        if (inp) inp.value = '0';
    });
    const base = Math.floor(avail / checks.length);
    let rem = avail % checks.length;
    checks.forEach(c => {
        const inp = document.getElementById(`batchQty_${c.getAttribute('data-idx')}`);
        if (inp) {
            inp.value = String(base + (rem > 0 ? 1 : 0));
            if (rem > 0) rem--;
        }
    });
    refreshBatchAvailablePool();
}

async function submitBatchAssign() {
    const allocations = [];
    let requestedTotal = 0;
    document.querySelectorAll('.batch-mem-chk').forEach(c => {
        if (!c.checked) return;
        const idx = c.getAttribute('data-idx');
        const qty = parseInt((document.getElementById(`batchQty_${idx}`) || {}).value || '0', 10) || 0;
        if (qty > 0) {
            allocations.push({ memberId: c.getAttribute('data-uid'), qty });
            requestedTotal += qty;
        }
    });
    if (!allocations.length) { alert("배정할 수량(1건 이상)을 입력해 주세요."); return; }

    // 이중 프론트 수량 검산 차단: 미배정 잔여 초과 및 총 구매 수량 초과 원천 방지
    const availablePool = getBatchAvailableCount();
    if (requestedTotal > availablePool) {
        alert(`배정 요청 합계(${fmtNum(requestedTotal)}건)가 현재 미배정 잔여 수량(${fmtNum(availablePool)}건)을 초과합니다. 수량을 조정해 주세요.`);
        refreshBatchAvailablePool();
        return;
    }
    const overallAudit = verifyAllocationTotals(allDBList);
    if (overallAudit.assigned + requestedTotal > overallAudit.total) {
        alert(`총 구매(입고) 수량(${fmtNum(overallAudit.total)}건)을 초과하여 배정할 수 없습니다.`);
        return;
    }

    const btn = document.getElementById('batchAssignSubmitBtn');
    btn.disabled = true;
    btn.innerText = "일괄 배정 중...";
    try {
        const res = await postGas({
            action: "teamAssignBatch",
            month: (document.getElementById('batchMonthSel') || {}).value || '',
            productName: (document.getElementById('batchProductSel') || {}).value || '',
            allocations
        });
        alert(res.message || "일괄 배정이 완료되었습니다.");
        if (res.success) {
            closeBatchAssignModal();
            loadAssignedDBs();
        }
    } catch (e) {
        alert("일괄 배정 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "수량 일괄 배정 실행";
    }
}

// ============================================================================
// 6. 양방향 3요소 일치 팀 관리 탭 (`[팀 관리]`)
// ============================================================================
function renderTeamManagePanel() {
    const container = document.getElementById('teamManageContainer');
    if (!container) return;
    const tc = teamContext;
    const members = tc.members || [];
    const isSub = isSubMemberView();
    const hasSubMembers = members.length > 0;

    const birthBanner = `
        <div class="datum-panel" style="padding:16px 18px; margin-bottom:16px; border-color:${tc.hasBirthdate ? '#E5E5E5' : '#111111'}; background:${tc.hasBirthdate ? '#FAFAFA' : '#FFFFFF'};">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                <div>
                    <strong style="font-size:13.5px; color:#111111;">내 본인인증 정보 (3요소 팀 연결 기준)</strong>
                    <p style="margin:4px 0 0; font-size:12px; color:#666666;">
                        아이디: <strong class="tnum" style="color:#111111;">${escHtml(tc.userId || currentUserId)}</strong> &middot;
                        휴대폰 뒷 4자리: <strong class="tnum" style="color:#111111;">${escHtml(tc.phoneLast4 || '미등록')}</strong> &middot;
                        생년월일: <strong class="tnum" style="color:${tc.hasBirthdate ? '#111111' : '#9B1C1C'};">${tc.hasBirthdate ? escHtml(tc.birthdate) : '미등록 (팀 연결 전 본인 생년월일을 먼저 등록해 주세요)'}</strong>
                    </p>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <input type="text" id="inlineBirthInput" value="${escHtml(tc.birthdate || '')}" maxlength="10" placeholder="YYYYMMDD 또는 YYMMDD" class="datum-input tnum" style="width:185px; min-height:36px; font-size:12.5px;">
                    <button type="button" onclick="saveMyBirthdateInline()" class="datum-btn datum-btn-xs">생년월일 저장</button>
                </div>
            </div>
        </div>`;

    const subMemberBanner = isSub ? `
        <div class="datum-panel" style="padding:18px 20px; margin-bottom:18px; border-color:#111111;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                <div>
                    <span class="datum-tag datum-tag-dark" style="margin-bottom:8px;">소속팀원 연결 완료</span>
                    <h3 style="margin:4px 0 4px; font-size:16px; font-weight:700;">${escHtml(tc.teamName || (tc.leaderInfo ? tc.leaderInfo.teamName : '소속 팀'))}</h3>
                    <p style="margin:0; font-size:12.5px; color:#555555;">
                        담당 팀장: <strong>${escHtml(tc.leaderInfo ? `${tc.leaderInfo.name} (${tc.leaderInfo.userId})` : tc.leaderId)}</strong> &middot;
                        연결일시: <span class="tnum">${escHtml(tc.linkedAt || '-')}</span>
                    </p>
                    <p style="margin:6px 0 0; font-size:12px; color:#666666;">소속팀원 계정은 본인에게 배정된 고객 DB만 안전하게 분리 열람할 수 있습니다.</p>
                </div>
                <button type="button" data-uid="${escHtml(tc.userId)}" data-name="${escHtml(tc.name)}" onclick="removeTeamMember(this.getAttribute('data-uid'), this.getAttribute('data-name'), true)" class="datum-btn datum-btn-danger datum-btn-xs">소속 해제 (팀 탈퇴)</button>
            </div>
        </div>` : '';

    const dirACard = !isSub ? `
        <div class="datum-panel" style="padding:18px 20px;">
            <h3 style="margin:0 0 6px; font-size:15px; font-weight:700;">[방향 A] 팀장이 산하 팀원 직접 등록</h3>
            <p style="margin:0 0 14px; font-size:12px; color:#666666; line-height:1.6;">산하 팀원의 <strong>아이디 · 휴대폰 뒷 4자리 · 생년월일</strong> 3가지가 모두 일치하면 승인 대기 없이 즉시 소속팀원으로 연결됩니다.</p>
            <div style="display:flex; flex-direction:column; gap:10px;">
                <input type="text" id="dirATeamName" value="${escHtml(tc.teamName || '')}" placeholder="소속 팀명 (선택 · 예: 해송 강남 1팀)" class="datum-input">
                <input type="text" id="dirATargetId" placeholder="팀원 아이디 *" class="datum-input">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <input type="text" id="dirATargetPhone4" maxlength="4" placeholder="휴대폰 뒷 4자리 *" class="datum-input tnum">
                    <input type="text" id="dirATargetBirth" maxlength="10" placeholder="생년월일 (8자리/6자리) *" class="datum-input tnum">
                </div>
                <button type="button" id="dirASubmitBtn" onclick="submitTeamAddMember()" class="datum-btn datum-btn-full">팀원 즉시 등록</button>
            </div>
        </div>` : '';

    const dirBCard = (!isSub && !hasSubMembers) ? `
        <div class="datum-panel" style="padding:18px 20px;">
            <h3 style="margin:0 0 6px; font-size:15px; font-weight:700;">[방향 B] 팀장 소속으로 직접 합류</h3>
            <p style="margin:0 0 14px; font-size:12px; color:#666666; line-height:1.6;">소속될 팀장(대표)의 <strong>아이디 · 휴대폰 뒷 4자리 · 생년월일</strong> 3가지를 입력해 검증이 일치하면 즉시 산하 팀원으로 편입됩니다.</p>
            <div style="display:flex; flex-direction:column; gap:10px;">
                <input type="text" id="dirBLeaderId" placeholder="팀장 아이디 *" class="datum-input">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <input type="text" id="dirBLeaderPhone4" maxlength="4" placeholder="팀장 휴대폰 뒷 4자리 *" class="datum-input tnum">
                    <input type="text" id="dirBLeaderBirth" maxlength="10" placeholder="팀장 생년월일 (8자리/6자리) *" class="datum-input tnum">
                </div>
                <button type="button" id="dirBSubmitBtn" onclick="submitTeamJoinLeader()" class="datum-btn datum-btn-outline-dark datum-btn-full">팀 합류하기</button>
            </div>
        </div>` : '';

    const memberListHtml = !isSub ? `
        <div class="datum-panel" style="padding:18px 20px;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px;">
                <h3 style="margin:0; font-size:15px; font-weight:700;">연결된 산하 팀원 목록 (${members.length}명)</h3>
                <span style="font-size:11.5px; color:#666666;">소속 해제 시 미처리 배정 DB 회수 여부를 선택할 수 있습니다.</span>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead><tr><th>팀원명</th><th>아이디</th><th>직책</th><th class="center">휴대폰 뒷4자리</th><th class="num">현재 배정 수량</th><th>연결일시</th><th class="center">관리</th></tr></thead>
                    <tbody>${members.length ? members.map(m => {
                        const cnt = allDBList.filter(d => d.assignedMemberId === m.userId).length;
                        return `<tr>
                            <td style="font-weight:700;">${escHtml(m.name)}</td>
                            <td class="tnum">${escHtml(m.userId)}</td>
                            <td>${escHtml(m.position || '-')}</td>
                            <td class="center tnum">${escHtml(m.phoneLast4 || '-')}</td>
                            <td class="num tnum" style="font-weight:700;">${fmtNum(cnt)}건</td>
                            <td class="tnum" style="font-size:12px; color:#666666;">${escHtml(m.linkedAt || '-')}</td>
                            <td class="center"><button type="button" data-uid="${escHtml(m.userId)}" data-name="${escHtml(m.name)}" onclick="removeTeamMember(this.getAttribute('data-uid'), this.getAttribute('data-name'), false)" class="datum-btn datum-btn-danger datum-btn-xs">소속 해제</button></td>
                        </tr>`;
                    }).join('') : `<tr><td colspan="7" class="center" style="padding:32px; color:#888888;">등록된 산하 팀원이 없습니다.</td></tr>`}</tbody>
                </table>
            </div>
        </div>` : '';

    container.innerHTML = `${birthBanner}${subMemberBanner}<div class="assign-team-grid">${dirACard}${dirBCard}</div>${memberListHtml}`;
}

async function saveMyBirthdateInline() {
    const val = (document.getElementById('inlineBirthInput') || {}).value || '';
    const digits = val.replace(/[^0-9]/g, '');
    if (digits.length !== 8 && digits.length !== 6) {
        alert("생년월일은 8자리(YYYYMMDD) 또는 6자리(YYMMDD) 숫자로 입력해 주세요.");
        return;
    }
    try {
        const res = await postGas({ action: "updateMyBirthdate", birthdate: digits });
        alert(res.message || "생년월일이 저장되었습니다.");
        if (res.success) {
            teamContext.birthdate = digits;
            teamContext.hasBirthdate = true;
            renderTeamManagePanel();
        }
    } catch (e) {
        alert("생년월일 저장 중 통신 오류가 발생했습니다.");
    }
}

async function submitTeamAddMember() {
    const targetUserId = (document.getElementById('dirATargetId') || {}).value.trim();
    const targetPhoneLast4 = ((document.getElementById('dirATargetPhone4') || {}).value || '').replace(/[^0-9]/g, '');
    const targetBirth = ((document.getElementById('dirATargetBirth') || {}).value || '').replace(/[^0-9]/g, '');
    const teamName = (document.getElementById('dirATeamName') || {}).value.trim();
    if (!targetUserId || targetPhoneLast4.length !== 4 || (targetBirth.length !== 6 && targetBirth.length !== 8)) {
        alert("입력하신 3가지 회원 정보(아이디·휴대폰 뒷 4자리·생년월일)가 일치하지 않습니다.");
        return;
    }
    const btn = document.getElementById('dirASubmitBtn');
    btn.disabled = true; btn.innerText = "3요소 검증 및 등록 중...";
    try {
        const res = await postGas({ action: "teamAddMember", targetUserId, targetPhoneLast4, targetBirth, teamName });
        alert(res.message || "처리가 완료되었습니다.");
        if (res.success) await loadAssignedDBs();
    } catch (e) {
        alert("팀원 등록 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false; btn.innerText = "팀원 즉시 등록";
    }
}

async function submitTeamJoinLeader() {
    const leaderUserId = (document.getElementById('dirBLeaderId') || {}).value.trim();
    const leaderPhoneLast4 = ((document.getElementById('dirBLeaderPhone4') || {}).value || '').replace(/[^0-9]/g, '');
    const leaderBirth = ((document.getElementById('dirBLeaderBirth') || {}).value || '').replace(/[^0-9]/g, '');
    if (!leaderUserId || leaderPhoneLast4.length !== 4 || (leaderBirth.length !== 6 && leaderBirth.length !== 8)) {
        alert("입력하신 3가지 회원 정보(아이디·휴대폰 뒷 4자리·생년월일)가 일치하지 않습니다.");
        return;
    }
    const btn = document.getElementById('dirBSubmitBtn');
    btn.disabled = true; btn.innerText = "팀장 3요소 검증 및 합류 중...";
    try {
        const res = await postGas({ action: "teamJoinLeader", leaderUserId, leaderPhoneLast4, leaderBirth });
        alert(res.message || "처리가 완료되었습니다.");
        if (res.success) await loadAssignedDBs();
    } catch (e) {
        alert("팀 합류 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false; btn.innerText = "팀 합류하기";
    }
}

async function removeTeamMember(targetUserId, targetName, isSelfLeave) {
    if (!confirm(isSelfLeave ? "현재 소속된 팀에서 탈퇴(소속 해제)하시겠습니까?" : `${targetName} (${targetUserId}) 님을 산하 팀원에서 소속 해제하시겠습니까?`)) return;
    const recallUnprocessed = confirm("해당 인원에게 배정된 미처리 DB를 팀장 미배정 풀로 일괄 회수하시겠습니까?\n[확인: 팀장 풀로 회수 / 취소: 기존 배정 유지]");
    try {
        const res = await postGas({ action: "teamRemoveMember", targetUserId, recallUnprocessed });
        alert(res.message || "소속이 해제되었습니다.");
        if (res.success) await loadAssignedDBs();
    } catch (e) {
        alert("소속 해제 중 통신 오류가 발생했습니다.");
    }
}

// ============================================================================
// 7. 어드민 전용: 녹취 자동매칭(디비연결 Y/N) · 회수요청(A/S) 승인 관리
// ============================================================================
async function loadAdminPanelData() {
    const container = document.getElementById('adminPanelContainer');
    if (!container) return;
    if (!_datumAdminExportCore.isVerifiedAdmin()) {
        container.innerHTML = '';
        return;
    }
    container.innerHTML = `<div class="datum-panel-surface" style="text-align:center; padding:40px; color:#888888;">어드민 녹취 매칭 및 회수요청 데이터를 불러오는 중입니다...</div>`;

    const sessionId = localStorage.getItem('datum_session_id') || '';
    const sessionToken = localStorage.getItem('datum_session_token') || '';
    const qs = `agent=${encodeURIComponent(currentAgent || '')}&userId=${encodeURIComponent(currentUserId)}&sessionId=${encodeURIComponent(sessionId)}&sessionToken=${encodeURIComponent(sessionToken)}`;
    try {
        const [rRec, rAs] = await Promise.all([
            fetch(`${GAS_WEBAPP_URL}?mode=getRecordingsList&${qs}`).then(r => r.json()),
            fetch(`${GAS_WEBAPP_URL}?mode=getAdminRecallList&${qs}`).then(r => r.json())
        ]);
        adminRecordings = (rRec && rRec.recordings) ? rRec.recordings : [];
        adminUnmatchedDbs = (rRec && rRec.unmatchedDbs) ? rRec.unmatchedDbs : [];
        adminRecalls = (rAs && rAs.recalls) ? rAs.recalls : [];
        renderAdminPanel();
    } catch (e) {
        container.innerHTML = `<div class="datum-panel-surface" style="text-align:center; padding:40px; color:#9B1C1C;">어드민 데이터를 불러오지 못했습니다.</div>`;
    }
}

function toggleAdminUnlinkedFilter(checked) {
    adminOnlyUnlinked = checked;
    renderAdminPanel();
}

function renderAdminPanel() {
    const container = document.getElementById('adminPanelContainer');
    if (!container) return;
    if (!_datumAdminExportCore.isVerifiedAdmin()) {
        container.innerHTML = '';
        return;
    }
    const recRows = adminOnlyUnlinked ? adminRecordings.filter(r => r.dbLinked === 'N') : adminRecordings;
    const linkedY = adminRecordings.filter(r => r.dbLinked === 'Y').length;
    const linkedN = adminRecordings.filter(r => r.dbLinked === 'N').length;

    const dbOptHtml = `<option value="">연결할 미매칭 DB 선택</option>` + adminUnmatchedDbs.map(d =>
        `<option value="${d.rowIdx}">${escHtml(d.assignDate)} · ${escHtml(d.customerName)} (${escHtml(d.phone)}) · ${escHtml(d.agentName)}</option>`
    ).join('');

    container.innerHTML = `
        <div id="adminExportSection" class="datum-panel" style="padding:18px 20px; margin-bottom:20px; border-color:#111111;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
                <div>
                    <h2 style="margin:0; font-size:15px; font-weight:700;">본사 최고관리자 전용 엑셀 (.csv) 내보내기</h2>
                    <p style="margin:4px 0 0; font-size:12px; color:#666666;">
                        DB 외부 반출 방지를 위해 일반 수령자(개인 · 팀장 · 소속팀원) 화면의 엑셀 다운로드는 전면 차단되어 있습니다.
                        현재 조회 대상: <strong class="tnum" style="color:#111111;">${fmtNum(filteredDBList.length)}건</strong> / 전체 <strong class="tnum" style="color:#111111;">${fmtNum(allDBList.length)}건</strong>
                    </p>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <button type="button" id="adminExportDbCsvBtn" onclick="exportFilteredDbCsv()" class="datum-btn datum-btn-xs">고객 DB 목록 엑셀 다운로드 (.csv)</button>
                    <button type="button" id="adminExportMatrixCsvBtn" onclick="exportLeaderMatrixCsv()" class="datum-btn datum-btn-outline-dark datum-btn-xs">배분통계 엑셀 다운로드 (.csv)</button>
                </div>
            </div>
        </div>

        <div class="datum-panel" style="padding:18px 20px; margin-bottom:20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
                <div>
                    <h2 style="margin:0; font-size:15px; font-weight:700;">녹취파일 자동 매칭 관리 (디비연결 Y / N)</h2>
                    <p style="margin:4px 0 0; font-size:12px; color:#666666;">파일명 패턴(예: <code>고객명_전화번호끝4자리_순번.m4a</code>)으로 대상 고객 DB 행을 자동 탐색·연결합니다.</p>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span class="datum-tag datum-tag-dark tnum">연결 Y: ${linkedY}</span>
                    <span class="datum-tag datum-tag-danger tnum">미연결 N: ${linkedN}</span>
                    <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; font-weight:600; cursor:pointer;">
                        <input type="checkbox" class="datum-checkbox" ${adminOnlyUnlinked ? 'checked' : ''} onchange="toggleAdminUnlinkedFilter(this.checked)"> 미연결(N)만 보기
                    </label>
                </div>
            </div>
            <div class="datum-panel-surface" style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:14px; padding:12px 14px;">
                <input type="file" id="adminMultiAudioFiles" multiple accept="audio/*,.m4a,.mp3,.wav" class="datum-file-input" style="flex:1; min-width:220px;">
                <button type="button" id="adminUploadMatchBtn" onclick="uploadAndAutoMatchAudios()" class="datum-btn datum-btn-xs">다건 업로드 및 자동 매칭</button>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:860px;">
                    <thead><tr><th>녹취 파일명</th><th>업로드 일시</th><th class="center">디비연결</th><th>연결 고객 (연락처 · 담당)</th><th>수동 매칭</th></tr></thead>
                    <tbody>${recRows.length ? recRows.map((r, i) => `<tr>
                        <td class="tnum" style="font-weight:600;">${escHtml(r.fileName)}</td>
                        <td class="tnum" style="font-size:12px; color:#666666;">${escHtml(r.updatedAt)}</td>
                        <td class="center"><span class="datum-tag ${r.dbLinked === 'Y' ? 'datum-tag-dark' : 'datum-tag-danger'}">${escHtml(r.dbLinked)}</span></td>
                        <td>${r.dbLinked === 'Y' ? `<strong>${escHtml(r.customerName)}</strong> (${escHtml(r.phone)}) · ${escHtml(r.agentName)}` : '<span style="color:#888888;">미연결</span>'}</td>
                        <td>${r.dbLinked === 'N' ? `<div style="display:flex; gap:6px; align-items:center;"><select id="manualDbSel_${i}" class="datum-select" style="min-height:34px; font-size:12px; width:240px;">${dbOptHtml}</select><button type="button" data-file-id="${escHtml(r.fileId)}" onclick="saveManualRecordingMatch(this.getAttribute('data-file-id'), ${i})" class="datum-btn datum-btn-outline-dark datum-btn-xs">매칭 저장</button></div>` : '<span style="font-size:12px; color:#666666;">연결 완료</span>'}</td>
                    </tr>`).join('') : `<tr><td colspan="5" class="center" style="padding:32px; color:#888888;">표시할 녹취 파일이 없습니다.</td></tr>`}</tbody>
                </table>
            </div>
        </div>

        <div class="datum-panel" style="padding:18px 20px;">
            <h2 style="margin:0 0 12px; font-size:15px; font-weight:700;">본사 회수요청 (불량 DB A/S) 승인 관리</h2>
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:920px;">
                    <thead><tr><th>배분날짜</th><th>담당/소유계정</th><th>고객명 · 연락처</th><th>권역</th><th>회수 사유</th><th>근거 메모</th><th class="center">증빙</th><th class="center">승인상태</th><th class="center">처리</th></tr></thead>
                    <tbody>${adminRecalls.length ? adminRecalls.map(rc => `<tr>
                        <td class="tnum">${escHtml(rc.assignDate)}</td>
                        <td style="font-weight:600;">${escHtml(rc.agentName)}</td>
                        <td><strong>${escHtml(rc.customerName)}</strong><br><span class="tnum" style="font-size:11.5px; color:#666666;">${escHtml(rc.phone)}</span></td>
                        <td>${escHtml(rc.region)}</td>
                        <td>${escHtml(rc.asReason)}</td>
                        <td style="font-size:12px; max-width:200px;">${escHtml(rc.note)}</td>
                        <td class="center">${rc.hasProof ? '<span class="datum-tag datum-tag-surface">제출</span>' : '-'}</td>
                        <td class="center">${renderAsBadge(rc.asApproval, rc.asReason)}</td>
                        <td class="center" style="white-space:nowrap;">
                            <button type="button" onclick="decideAdminRecall(${rc.rowIdx}, '승인')" class="datum-btn datum-btn-xs">승인</button>
                            <button type="button" onclick="decideAdminRecall(${rc.rowIdx}, '반려')" class="datum-btn datum-btn-danger datum-btn-xs">반려</button>
                        </td>
                    </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:32px; color:#888888;">접수된 회수요청 내역이 없습니다.</td></tr>`}</tbody>
                </table>
            </div>
        </div>`;
}

async function uploadAndAutoMatchAudios() {
    if (!_datumAdminExportCore.isVerifiedAdmin()) return;
    const inp = document.getElementById('adminMultiAudioFiles');
    if (!inp || !inp.files || !inp.files.length) { alert("업로드할 녹취 파일을 1개 이상 선택해 주세요."); return; }
    const btn = document.getElementById('adminUploadMatchBtn');
    btn.disabled = true; btn.innerText = "업로드 및 자동 매칭 중...";
    try {
        const filesPayload = [];
        for (let i = 0; i < inp.files.length; i++) {
            const f = inp.files[i];
            const chk = validateAssignUploadFile(f, ['m4a', 'mp3', 'wav'], 20);
            if (!chk.ok) { alert(`[${f.name}] ${chk.message}`); return; }
            filesPayload.push({ fileName: f.name, mimeType: f.type || 'audio/mp4', base64: await fileToBase64(f) });
        }
        const res = await postGas({ action: "uploadAndMatchRecordings", files: filesPayload });
        if (res.success) {
            alert(`업로드 완료: 총 ${res.uploaded}건 중 자동 연결(Y) ${res.matched}건, 미연결(N) ${res.unmatched}건`);
            inp.value = '';
            loadAdminPanelData();
            loadAssignedDBs();
        } else {
            alert(res.message || "업로드 중 오류가 발생했습니다.");
        }
    } catch (e) {
        alert("녹취 업로드 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false; btn.innerText = "다건 업로드 및 자동 매칭";
    }
}

async function saveManualRecordingMatch(fileId, idx) {
    if (!_datumAdminExportCore.isVerifiedAdmin()) return;
    const sel = document.getElementById(`manualDbSel_${idx}`);
    const rowIdx = Number(sel ? sel.value : 0);
    if (!rowIdx) { alert("연결할 대상 DB를 선택해 주세요."); return; }
    try {
        const res = await postGas({ action: "manualMatchRecording", fileId, rowIdx });
        alert(res.message || "매칭이 저장되었습니다.");
        if (res.success) { loadAdminPanelData(); loadAssignedDBs(); }
    } catch (e) {
        alert("수동 매칭 중 통신 오류가 발생했습니다.");
    }
}

async function decideAdminRecall(rowIdx, decision) {
    if (!_datumAdminExportCore.isVerifiedAdmin()) return;
    if (!confirm(`해당 회수요청 건을 [${decision}] 처리하시겠습니까?`)) return;
    try {
        const res = await postGas({ action: "decideRecallRequest", rowIdx, decision });
        alert(res.message || "처리가 완료되었습니다.");
        if (res.success) { loadAdminPanelData(); loadAssignedDBs(); }
    } catch (e) {
        alert("승인/반려 처리 중 통신 오류가 발생했습니다.");
    }
}

// ============================================================================
// 8. 회수요청(A/S) 모달 및 변경사항 일괄 저장
// ============================================================================
function openAsModal(rowIdx) {
    syncDatumActivity();
    const dbItem = allDBList.find(d => Number(d.rowIdx) === Number(rowIdx));
    if (!dbItem) return;
    activeAsModalRowIdx = Number(rowIdx);

    const isMobile = window.innerWidth < 1280;
    const pfx = isMobile ? 'm_' : '';
    const curReason = (document.getElementById(`${pfx}asReason_${rowIdx}`) || {}).value || dbItem.asReason || '';
    const curNote = (document.getElementById(`${pfx}note_${rowIdx}`) || {}).value || dbItem.note || '';

    document.getElementById('asModalMeta').innerText = `${dbItem.customerName || '-'} · ${dbItem.productName} · ${dbItem.region || '-'} · ${dbItem.phone || '-'}`;
    document.getElementById('asModalReason').value = curReason;
    document.getElementById('asModalNote').value = curNote;
    document.getElementById('asModalFile').value = '';
    document.getElementById('asModalExistingLink').innerHTML = dbItem.asFileUrl
        ? `<span class="datum-tag datum-tag-surface"><span class="datum-dot"></span>증빙 제출완료 (비공개 안전 보관)</span>`
        : `<span style="color:#888888;">기존 제출 증빙 없음</span>`;
    document.getElementById('asDetailModal').classList.remove('hidden');
}

function closeAsModal() {
    activeAsModalRowIdx = null;
    document.getElementById('asDetailModal').classList.add('hidden');
}

async function submitSingleAsFromModal() {
    syncDatumActivity();
    if (activeAsModalRowIdx === null) return;
    const dbItem = allDBList.find(d => Number(d.rowIdx) === activeAsModalRowIdx);
    if (!dbItem) return;

    const asReasonVal = document.getElementById('asModalReason').value;
    const noteVal = document.getElementById('asModalNote').value.trim();
    const fileInput = document.getElementById('asModalFile');
    const btn = document.getElementById('asModalSubmitBtn');
    btn.disabled = true; btn.innerText = "증빙 업로드 및 저장 중...";

    try {
        let fileBase64 = "", fileName = "", mimeType = "";
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const f = fileInput.files[0];
            const pre = await preprocessUploadFileForGas(f, ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'm4a', 'mp3', 'wav'], 15);
            if (!pre.ok) { alert(pre.message); return; }
            fileName = pre.fileName; mimeType = pre.mimeType; fileBase64 = pre.base64;
        }
        await postGas({
            action: "submitAsRequest",
            customerName: dbItem.customerName,
            region: dbItem.region,
            phone: dbItem.phone,
            status: asReasonVal ? "AS신청" : "상담진행",
            asReason: asReasonVal,
            note: noteVal,
            fileBase64, fileName, mimeType,
            existingFileUrl: dbItem.asFileUrl || ""
        });
        alert("회수요청 및 증빙 저장이 완료되었습니다.");
        closeAsModal();
        loadAssignedDBs();
    } catch (e) {
        alert("저장 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false; btn.innerText = "회수요청 · 증빙 저장";
    }
}

async function saveAllChanges() {
    syncDatumActivity();
    if (modifiedRows.size === 0) { alert("변경된 내용이 없습니다."); return; }
    const btn = document.getElementById('globalSaveBtn');
    const txt = document.getElementById('globalSaveText');
    btn.disabled = true;

    const isMobile = window.innerWidth < 1280;
    const pfx = isMobile ? 'm_' : '';
    const rowIdxs = Array.from(modifiedRows);

    for (let i = 0; i < rowIdxs.length; i++) {
        const rKey = rowIdxs[i];
        const dbItem = allDBList.find(d => Number(d.rowIdx) === rKey);
        if (!dbItem) continue;
        txt.innerText = `업로드 및 저장 중... (${i + 1}/${rowIdxs.length})`;
        const asReasonVal = (document.getElementById(`${pfx}asReason_${rKey}`) || {}).value || '';
        const noteVal = (document.getElementById(`${pfx}note_${rKey}`) || {}).value || '';
        const fileInput = document.getElementById(`${pfx}asFile_${rKey}`);
        let fileBase64 = "", fileName = "", mimeType = "";
        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const f = fileInput.files[0];
            const pre = await preprocessUploadFileForGas(f, ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'm4a', 'mp3', 'wav'], 15);
            if (!pre.ok) { alert(`[${f.name}] ${pre.message}`); continue; }
            fileName = pre.fileName; mimeType = pre.mimeType; fileBase64 = pre.base64;
        }
        try {
            await postGas({
                action: "submitAsRequest",
                customerName: dbItem.customerName,
                region: dbItem.region,
                phone: dbItem.phone,
                status: asReasonVal ? "AS신청" : "상담진행",
                asReason: asReasonVal,
                note: noteVal,
                fileBase64, fileName, mimeType,
                existingFileUrl: dbItem.asFileUrl || ""
            });
        } catch (e) {}
    }

    alert("저장이 완료되었습니다.");
    btn.disabled = false;
    txt.innerText = "변경사항 및 회수(A/S) 저장";
    loadAssignedDBs();
}

document.addEventListener('DOMContentLoaded', () => {
    if (!currentAgent) {
        alert('메인 홈페이지에서 로그인을 먼저 진행해주세요.');
        window.location.href = 'index.html';
        return;
    }
    const nameEl = document.getElementById('agentNameDisplay');
    if (nameEl) nameEl.innerText = `${currentAgent} 님`;
    loadAssignedDBs();
});
