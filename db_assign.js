/* ============================================================================
 * DATUM ((주)해송홀딩스) — 배정 DB 열람(1년/365일/8,760시간) · PC/모바일 통합 Blob URL 녹취 · A/S 모듈
 * 주의: DATUM 전용 GAS 엔드포인트 및 세션 키 유지 (ItsRion과 절대 혼용 금지)
 * - 구글 드라이브 전 폴더 비공개(제한됨) 정책에 맞춰 PC·모바일 모두 외부 iframe 완전 제거
 * - GAS mode=getAudio (인가 검증 + Base64 -> 브라우저 Blob URL) 단일 스트리밍 통일
 * ============================================================================ */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxM8jHtjpXz91t6X-l54CNSoPKAVMuvpoqb3_V5V71X3r7Cx8Ah3OVvyW_fWpCc3T62vg/exec";
const currentAgent = localStorage.getItem('rion_logged_user');
const currentUserId = localStorage.getItem('datum_logged_id') || '';

let modifiedRows = new Set();
let currentDBList = [];
let activeAsModalIndex = null;
const activeAudioBlobUrls = new Map();

const DATUM_LEGAL_DOCS = {
    terms: {
        title: "데이텀(DATUM) 서비스 이용약관",
        html: `
            <p style="margin-top:0;"><strong>배정 DB 열람 및 자동 회수 기준</strong><br>배정된 모든 DB 및 녹취 자료는 배정일 기준 일괄 1년(365일 / 8,760시간) 공개 후 자동 회수됩니다. A/S 승인 처리 시에도 즉시 회수 시트로 이관되어 열람 권한이 종료됩니다.</p>
            <p style="margin-bottom:0;"><strong>비공개 접근 통제</strong><br>구글 드라이브 원본 폴더는 관리자 전용 비공개로 보호되며, 본 뷰어에서 인가된 배정 회원에게만 세션 검증 후 스트리밍 재생됩니다.</p>
        `
    },
    privacy: {
        title: "개인정보처리방침 및 배정 DB 보안 서약",
        html: `
            <p style="margin-top:0;"><strong>목적 외 이용 · 외부 유출 · 재판매 금지</strong><br>배정받은 고객 개인정보 및 녹취 파일의 화면 캡처, 촬영, 복사, 파일 추출, 제3자 제공·양도·재판매를 엄격히 금지합니다.</p>
            <p style="margin-bottom:0;"><strong>증빙 파일 비공개 관리</strong><br>제출하신 A/S 증빙 파일은 외부 공유 링크가 차단된 관리자 전용 폴더에 보관됩니다.</p>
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
    if (localStorage.getItem('datum_logged_id') || localStorage.getItem('rion_logged_user')) {
        localStorage.setItem('datum_last_activity', Date.now().toString());
    }
}

// ============================================================================
// 1. 보안 뷰어 엔진 (캡처 · 우클릭 · 복사 · 소스보기 단축키 차단 및 세션 활성 동기화)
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

    window.addEventListener('blur', () => {
        document.body.classList.add('capture-protect-mode');
    });
    window.addEventListener('focus', () => {
        document.body.classList.remove('capture-protect-mode');
    });

    document.addEventListener('keydown', e => {
        const k = e.key ? e.key.toLowerCase() : '';
        if (e.key === 'F12') {
            e.preventDefault();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) {
            e.preventDefault();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && (k === 'u' || k === 's' || k === 'c' || k === 'p')) {
            if (k === 'c' && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
            e.preventDefault();
            try { navigator.clipboard.writeText(''); } catch (err) {}
            return;
        }
        if (
            e.key === 'PrintScreen' ||
            e.keyCode === 44 ||
            (e.altKey && e.shiftKey && k === 's') ||
            (e.metaKey && e.shiftKey && k === 's')
        ) {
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
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatSeconds(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function format30DayValidity(db) {
    if (db && db.timeLimit && String(db.timeLimit).trim() !== '') {
        return String(db.timeLimit).trim();
    }
    if (db && db.assignDate) {
        const cleaned = String(db.assignDate).replace(/\./g, '-').trim();
        const dt = new Date(cleaned);
        if (!isNaN(dt.getTime())) {
            const totalHours = 8760;
            const elapsedHours = Math.max(0, Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60)));
            const remainHours = Math.max(0, totalHours - elapsedHours);
            const remainDays = Math.floor(remainHours / 24);
            const remH = remainHours % 24;
            return `${remainDays}일 ${remH}시간 남음`;
        }
    }
    return '1년 (365일 / 8,760시간)';
}

function renderAsBadge(asApproval) {
    const st = String(asApproval || '').trim();
    if (!st) {
        return `<span class="datum-tag datum-tag-surface">정상</span>`;
    }
    if (st === '승인') {
        return `<span class="datum-tag datum-tag-dark">A/S 승인</span>`;
    }
    if (st === '반려') {
        return `<span class="datum-tag datum-tag-danger"><span class="datum-dot datum-dot-danger"></span>A/S 반려</span>`;
    }
    return `<span class="datum-tag"><span class="datum-dot datum-dot-muted"></span>A/S ${escHtml(st)}</span>`;
}

function renderProofStatusTag(asFileUrl) {
    if (!asFileUrl) return '';
    return `<span class="datum-tag datum-tag-surface"><span class="datum-dot"></span>증빙 제출완료</span>`;
}

// ============================================================================
// 2. 구글 드라이브 ID 추출 및 PC·모바일 통합 비공개 Blob URL 오디오 플레이어 (iframe 0건)
// ============================================================================
function extractDriveFileId(url) {
    if (!url) return "";
    const match1 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match1 && match1[1]) return match1[1];
    const match2 = String(url).match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match2 && match2[1]) return match2[1];
    return "";
}

function buildAudioPlayerHtml(rawUrl, isMobile, index) {
    const fileId = extractDriveFileId(rawUrl);
    if (!fileId) {
        return `<div style="height:40px; display:flex; align-items:center; justify-content:center; border:1px solid #E5E5E5; background:#FAFAFA; font-size:11.5px; color:#888888;">녹취 없음</div>`;
    }

    const pfx = isMobile ? 'm_' : 'd_';
    return `
        <div id="${pfx}audio_box_${index}" class="datum-audio-player">
            <button type="button" id="${pfx}audio_btn_${index}" onclick="playAudioStream('${fileId}', ${index}, '${pfx}')" class="datum-btn datum-btn-outline-dark datum-btn-full datum-btn-xs">
                녹취 불러오기 · 바로 듣기
            </button>
            <div id="${pfx}audio_player_wrap_${index}" class="hidden"></div>
        </div>
    `;
}

// 하위 호환 래퍼 유지
function playMobileAudio(fileId, index) {
    return playAudioStream(fileId, index, 'm_');
}

async function playAudioStream(fileId, index, pfx = 'm_') {
    syncDatumActivity();
    const btn = document.getElementById(`${pfx}audio_btn_${index}`);
    const wrap = document.getElementById(`${pfx}audio_player_wrap_${index}`);
    if (!btn || !wrap) return;

    btn.disabled = true;
    btn.innerText = "비공개 녹취 스트리밍 준비 중...";

    const sessionId = localStorage.getItem('datum_session_id') || '';
    const streamUrl = `${GAS_WEBAPP_URL}?mode=getAudio&fileId=${encodeURIComponent(fileId)}&agent=${encodeURIComponent(currentAgent || '')}&userId=${encodeURIComponent(currentUserId)}&sessionId=${encodeURIComponent(sessionId)}`;

    try {
        const res = await fetch(streamUrl);
        const data = await res.json();

        if (data.success && data.base64) {
            const blobKey = `${pfx}${index}`;
            if (activeAudioBlobUrls.has(blobKey)) {
                try { URL.revokeObjectURL(activeAudioBlobUrls.get(blobKey)); } catch (e) {}
            }

            const byteChars = atob(data.base64);
            const byteArray = new Uint8Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) {
                byteArray[i] = byteChars.charCodeAt(i);
            }
            const mime = data.mimeType || 'audio/mp4';
            const blob = new Blob([byteArray], { type: mime });
            const audioBlobUrl = URL.createObjectURL(blob);
            activeAudioBlobUrls.set(blobKey, audioBlobUrl);

            btn.classList.add('hidden');
            wrap.classList.remove('hidden');
            wrap.innerHTML = `
                <div class="datum-audio-bar-wrap">
                    <button type="button" id="${pfx}audio_toggle_${index}" class="datum-audio-play-btn" aria-label="재생 또는 일시정지">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>
                    </button>
                    <div class="datum-audio-timeline">
                        <input type="range" id="${pfx}audio_seek_${index}" min="0" max="100" value="0" step="0.1" class="datum-audio-range" aria-label="재생 위치">
                        <div class="datum-audio-time">
                            <span id="${pfx}audio_cur_${index}">00:00</span>
                            <span id="${pfx}audio_dur_${index}">00:00</span>
                        </div>
                    </div>
                </div>
                <audio id="${pfx}audio_el_${index}" playsinline controlsList="nodownload" style="display:none;">
                    <source src="${audioBlobUrl}" type="${mime}">
                </audio>
            `;

            const audioEl = document.getElementById(`${pfx}audio_el_${index}`);
            const toggleBtn = document.getElementById(`${pfx}audio_toggle_${index}`);
            const seekEl = document.getElementById(`${pfx}audio_seek_${index}`);
            const curEl = document.getElementById(`${pfx}audio_cur_${index}`);
            const durEl = document.getElementById(`${pfx}audio_dur_${index}`);

            const iconPlay = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>`;
            const iconPause = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1" width="3" height="10"/><rect x="7" y="1" width="3" height="10"/></svg>`;

            let lastSyncMs = 0;
            if (audioEl && toggleBtn && seekEl) {
                audioEl.addEventListener('loadedmetadata', () => {
                    if (durEl) durEl.innerText = formatSeconds(audioEl.duration);
                });
                audioEl.addEventListener('timeupdate', () => {
                    if (curEl) curEl.innerText = formatSeconds(audioEl.currentTime);
                    if (audioEl.duration && isFinite(audioEl.duration)) {
                        seekEl.value = String((audioEl.currentTime / audioEl.duration) * 100);
                    }
                    const now = Date.now();
                    if (now - lastSyncMs > 15000) {
                        lastSyncMs = now;
                        syncDatumActivity();
                    }
                });
                audioEl.addEventListener('play', () => {
                    toggleBtn.innerHTML = iconPause;
                    syncDatumActivity();
                });
                audioEl.addEventListener('pause', () => { toggleBtn.innerHTML = iconPlay; });
                audioEl.addEventListener('ended', () => { toggleBtn.innerHTML = iconPlay; });

                toggleBtn.addEventListener('click', () => {
                    syncDatumActivity();
                    if (audioEl.paused) {
                        audioEl.play().catch(() => {});
                    } else {
                        audioEl.pause();
                    }
                });

                seekEl.addEventListener('input', () => {
                    syncDatumActivity();
                    if (audioEl.duration && isFinite(audioEl.duration)) {
                        audioEl.currentTime = (Number(seekEl.value) / 100) * audioEl.duration;
                    }
                });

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
// 3. 배정 DB 조회 · PC/모바일 양방향 동기화 렌더링 (외부 드라이브 링크 0건)
// ============================================================================
async function loadAssignedDBs() {
    modifiedRows.clear();
    const sessionId = localStorage.getItem('datum_session_id') || '';
    try {
        const url = `${GAS_WEBAPP_URL}?agent=${encodeURIComponent(currentAgent || '')}&userId=${encodeURIComponent(currentUserId)}&sessionId=${encodeURIComponent(sessionId)}`;
        const response = await fetch(url);
        const data = await response.json();
        if (data && data.sessionExpired) {
            alert("로그인 세션이 만료되었습니다. 메인 홈페이지에서 다시 로그인해 주세요.");
            window.location.href = 'index.html';
            return;
        }
        currentDBList = Array.isArray(data) ? data : [];
        const cntEl = document.getElementById('assignedCountSummary');
        if (cntEl) cntEl.innerText = `총 ${currentDBList.length}건`;
        renderDBList(currentDBList);
    } catch (error) {
        document.getElementById('dbContainer').innerHTML = `
            <div class="datum-panel-surface" style="text-align:center; padding:56px 20px; color:#9B1C1C;">
                배정 데이터를 불러오는 중 오류가 발생했습니다.
            </div>`;
    }
}

function syncAsField(index, fieldBase, val) {
    syncDatumActivity();
    const dEl = document.getElementById(`${fieldBase}_${index}`);
    const mEl = document.getElementById(`m_${fieldBase}_${index}`);
    if (dEl && dEl.value !== val) dEl.value = val;
    if (mEl && mEl.value !== val) mEl.value = val;
    markModified(index);
}

function generateAsReasonSelect(id, val, index) {
    return `
        <select id="${id}" onchange="syncAsField(${index}, 'asReason', this.value)" class="datum-select" style="min-height:40px; font-size:12.5px;">
            <option value="" ${val === '' ? 'selected' : ''}>- 정상진행 (A/S 신청 시 사유선택) -</option>
            <option value="결번/없는번호" ${val === '결번/없는번호' ? 'selected' : ''}>A/S 신청: 결번/없는번호</option>
            <option value="신청자본인아님" ${val === '신청자본인아님' ? 'selected' : ''}>A/S 신청: 신청자 본인 아님</option>
            <option value="설계사/동종업계" ${val === '설계사/동종업계' ? 'selected' : ''}>A/S 신청: 설계사/동종업계</option>
            <option value="장기부재" ${val === '장기부재' ? 'selected' : ''}>A/S 신청: 장기부재</option>
            <option value="초기거절/불량" ${val === '초기거절/불량' ? 'selected' : ''}>A/S 신청: 초기거절/불량</option>
        </select>
    `;
}

function renderDBList(dbs) {
    const container = document.getElementById('dbContainer');
    if (!container) return;

    if (!dbs || dbs.length === 0) {
        container.innerHTML = `
            <div class="datum-panel-surface" style="text-align:center; padding:64px 20px; color:#888888;">
                현재 배정된 DB가 없습니다.
            </div>`;
        return;
    }

    let desktopHtml = '';
    let mobileHtml = '';

    dbs.forEach((db, index) => {
        const valAsReason = db.asReason || '';
        const valNote = db.note || '';
        const validityText = format30DayValidity(db);
        const approvalBadge = renderAsBadge(db.asApproval);
        const proofTag = renderProofStatusTag(db.asFileUrl);
        const addr = `${db.sido || ''} ${db.gugun || ''} ${db.dong || ''}`.trim() || '-';

        // 1. 데스크톱 테이블 행 (iframe 제거 -> 통합 Blob URL 오디오 바)
        desktopHtml += `
            <tr>
                <td class="center tnum" style="color:#666666; font-weight:600;">${String(index + 1).padStart(2, '0')}</td>
                <td class="datum-date">${escHtml(db.assignDate || '-')}</td>
                <td class="datum-phone" style="font-weight:600;">${escHtml(db.phone || '-')}</td>
                <td class="center"><span class="datum-tag datum-tag-surface">${escHtml(db.region || '-')}</span></td>
                <td style="font-weight:600; color:#111111;">${escHtml(db.customerName || '-')}</td>
                <td style="color:#444444;">${escHtml(addr)}</td>
                <td class="tnum" style="color:#666666;">${escHtml(db.birth || '-')} / ${escHtml(db.gender || '-')}</td>
                <td style="max-width:260px; white-space:normal; font-size:12px; color:#444444;">${escHtml(db.memo || '-')}</td>
                <td class="center">${approvalBadge}</td>
                <td class="center tnum" style="font-size:12px; font-weight:600; color:#111111;">${escHtml(validityText)}</td>
            </tr>
            <tr style="background:#FAFAFA;">
                <td colspan="10" style="padding:10px 14px; border-bottom:2px solid #111111;">
                    <div id="edit_area_${index}" style="display:flex; align-items:center; gap:10px;">
                        <div style="width:26%; min-width:240px;">
                            ${buildAudioPlayerHtml(db.audioUrl, false, index)}
                        </div>
                        <div style="width:19%; min-width:170px;">
                            ${generateAsReasonSelect(`asReason_${index}`, valAsReason, index)}
                        </div>
                        <div style="flex:1; min-width:180px;">
                            <input type="text" id="note_${index}" value="${escHtml(valNote)}" oninput="syncAsField(${index}, 'note', this.value)" placeholder="상담 메모 또는 A/S 신청 근거 입력" class="datum-input" style="min-height:40px; font-size:12.5px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                            <input type="file" id="asFile_${index}" accept="audio/*,image/*,.mp3,.m4a,.wav,.jpg,.png,.pdf" onchange="markModified(${index})" class="datum-file-input" style="width:185px;">
                            ${proofTag}
                            <button type="button" onclick="openAsModal(${index})" class="datum-btn datum-btn-outline-dark datum-btn-xs">A/S 모달</button>
                        </div>
                    </div>
                </td>
            </tr>
        `;

        // 2. 모바일 카드 뷰
        mobileHtml += `
            <article id="m_edit_area_${index}" class="datum-panel" style="padding:18px 16px; margin-bottom:14px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-bottom:12px; margin-bottom:12px; border-bottom:1px solid #E5E5E5;">
                    <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                        <span class="tnum" style="font-size:11.5px; color:#888888; font-weight:600;">${String(index + 1).padStart(2, '0')}</span>
                        <strong style="font-size:15.5px; color:#111111;">${escHtml(db.customerName || '-')}</strong>
                        <span class="datum-tag datum-tag-surface">${escHtml(db.region || '-')}</span>
                    </div>
                    ${approvalBadge}
                </div>

                <div class="datum-panel-surface" style="padding:12px; margin-bottom:14px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:12.5px;">
                    <div>
                        <span style="display:block; font-size:10.5px; color:#888888;">연락처 (터치 통화)</span>
                        <a href="tel:${escHtml(db.phone || '')}" class="datum-phone" style="font-weight:600; color:#111111; text-decoration:underline;">${escHtml(db.phone || '-')}</a>
                    </div>
                    <div>
                        <span style="display:block; font-size:10.5px; color:#888888;">생년월일 · 성별</span>
                        <span class="tnum" style="font-weight:500; color:#111111;">${escHtml(db.birth || '-')} / ${escHtml(db.gender || '-')}</span>
                    </div>
                    <div style="grid-column:span 2;">
                        <span style="display:block; font-size:10.5px; color:#888888;">주소</span>
                        <span style="font-weight:500; color:#111111;">${escHtml(addr)}</span>
                    </div>
                    <div style="grid-column:span 2;">
                        <span style="display:block; font-size:10.5px; color:#888888;">메모</span>
                        <span style="color:#444444;">${escHtml(db.memo || '-')}</span>
                    </div>
                    <div style="grid-column:span 2; padding-top:8px; border-top:1px solid #E5E5E5; display:flex; justify-content:space-between; align-items:center;">
                        <span class="datum-date" style="font-size:11.5px; color:#666666;">배정일 ${escHtml(db.assignDate || '-')}</span>
                        <span class="tnum" style="font-size:11.5px; font-weight:600; color:#111111;">${escHtml(validityText)}</span>
                    </div>
                </div>

                <div style="display:flex; flex-direction:column; gap:10px;">
                    ${buildAudioPlayerHtml(db.audioUrl, true, index)}
                    ${generateAsReasonSelect(`m_asReason_${index}`, valAsReason, index)}
                    <input type="text" id="m_note_${index}" value="${escHtml(valNote)}" oninput="syncAsField(${index}, 'note', this.value)" placeholder="상담 메모 또는 A/S 신청 근거 입력" class="datum-input">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-top:4px;">
                        <input type="file" id="m_asFile_${index}" accept="audio/*,image/*,.mp3,.m4a,.wav,.jpg,.png,.pdf" onchange="markModified(${index})" class="datum-file-input" style="flex:1; min-width:180px;">
                        <div style="display:flex; align-items:center; gap:6px;">
                            ${proofTag}
                            <button type="button" onclick="openAsModal(${index})" class="datum-btn datum-btn-outline-dark datum-btn-xs">A/S 모달</button>
                        </div>
                    </div>
                </div>
            </article>
        `;
    });

    container.innerHTML = `
        <div class="assign-desktop datum-table-wrap">
            <table class="datum-table">
                <thead>
                    <tr>
                        <th class="center" style="width:52px;">번호</th>
                        <th>배분날짜</th>
                        <th>연락처</th>
                        <th class="center">권역</th>
                        <th>고객명</th>
                        <th>상세주소</th>
                        <th>생년월일 · 성별</th>
                        <th>메모</th>
                        <th class="center">A/S 상태</th>
                        <th class="center">열람 기한</th>
                    </tr>
                </thead>
                <tbody>${desktopHtml}</tbody>
            </table>
        </div>
        <div class="assign-mobile">${mobileHtml}</div>
    `;
}

function markModified(index) {
    syncDatumActivity();
    modifiedRows.add(index);
    const dEl = document.getElementById(`edit_area_${index}`);
    if (dEl) dEl.classList.add('datum-row-modified');
    const mEl = document.getElementById(`m_edit_area_${index}`);
    if (mEl) mEl.classList.add('datum-row-modified');
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
    });
}

// ============================================================================
// 4. A/S 사유 및 증빙 업로드 모달
// ============================================================================
function openAsModal(index) {
    syncDatumActivity();
    const dbItem = currentDBList[index];
    if (!dbItem) return;
    activeAsModalIndex = index;

    const isMobile = window.innerWidth < 1280;
    const pfx = isMobile ? 'm_' : '';
    const curReason = (document.getElementById(`${pfx}asReason_${index}`) || {}).value || dbItem.asReason || '';
    const curNote = (document.getElementById(`${pfx}note_${index}`) || {}).value || dbItem.note || '';

    document.getElementById('asModalMeta').innerText = `${dbItem.customerName || '-'} · ${dbItem.region || '-'} · ${dbItem.phone || '-'}`;
    document.getElementById('asModalReason').value = curReason;
    document.getElementById('asModalNote').value = curNote;
    document.getElementById('asModalFile').value = '';
    document.getElementById('asModalExistingLink').innerHTML = dbItem.asFileUrl
        ? `<span class="datum-tag datum-tag-surface"><span class="datum-dot"></span>증빙 제출완료 (비공개 안전 보관)</span>`
        : `<span style="color:#888888;">기존 제출 증빙 없음</span>`;

    document.getElementById('asDetailModal').classList.remove('hidden');
}

function closeAsModal() {
    activeAsModalIndex = null;
    document.getElementById('asDetailModal').classList.add('hidden');
}

async function submitSingleAsFromModal() {
    syncDatumActivity();
    if (activeAsModalIndex === null) return;
    const idx = activeAsModalIndex;
    const dbItem = currentDBList[idx];
    if (!dbItem) return;

    const asReasonVal = document.getElementById('asModalReason').value;
    const noteVal = document.getElementById('asModalNote').value.trim();
    const fileInput = document.getElementById('asModalFile');

    const btn = document.getElementById('asModalSubmitBtn');
    btn.disabled = true;
    btn.innerText = "증빙 업로드 및 저장 중...";

    try {
        let fileBase64 = "";
        let fileName = "";
        let mimeType = "";

        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const f = fileInput.files[0];
            fileName = f.name;
            mimeType = f.type;
            fileBase64 = await fileToBase64(f);
        }

        const payload = {
            action: "submitAsRequest",
            userId: currentUserId,
            sessionId: localStorage.getItem('datum_session_id') || '',
            agentName: currentAgent,
            customerName: dbItem.customerName,
            region: dbItem.region,
            phone: dbItem.phone,
            status: asReasonVal ? "AS신청" : "상담진행",
            asReason: asReasonVal,
            note: noteVal,
            fileBase64: fileBase64,
            fileName: fileName,
            mimeType: mimeType,
            existingFileUrl: dbItem.asFileUrl || ""
        };

        await fetch(GAS_WEBAPP_URL, { method: 'POST', body: JSON.stringify(payload) });
        alert("A/S 신청 및 증빙 저장이 완료되었습니다.");
        closeAsModal();
        loadAssignedDBs();
    } catch (e) {
        alert("저장 중 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "A/S 신청 · 증빙 저장";
    }
}

// ============================================================================
// 5. 변경사항 일괄 저장 (userId · sessionId 병행 전송)
// ============================================================================
async function saveAllChanges() {
    syncDatumActivity();
    if (modifiedRows.size === 0) {
        alert("변경된 내용이 없습니다.");
        return;
    }
    const btn = document.getElementById('globalSaveBtn');
    const txt = document.getElementById('globalSaveText');
    btn.disabled = true;

    const isMobile = window.innerWidth < 1280;
    const pfx = isMobile ? 'm_' : '';
    const indexes = Array.from(modifiedRows);
    const sessionId = localStorage.getItem('datum_session_id') || '';

    for (let i = 0; i < indexes.length; i++) {
        const idx = indexes[i];
        const dbItem = currentDBList[idx];
        txt.innerText = `업로드 및 저장 중... (${i + 1}/${indexes.length})`;

        const asReasonVal = (document.getElementById(`${pfx}asReason_${idx}`) || {}).value || '';
        const noteVal = (document.getElementById(`${pfx}note_${idx}`) || {}).value || '';
        const fileInput = document.getElementById(`${pfx}asFile_${idx}`);

        let fileBase64 = "";
        let fileName = "";
        let mimeType = "";

        if (fileInput && fileInput.files && fileInput.files.length > 0) {
            const f = fileInput.files[0];
            fileName = f.name;
            mimeType = f.type;
            fileBase64 = await fileToBase64(f);
        }

        const payload = {
            action: "submitAsRequest",
            userId: currentUserId,
            sessionId: sessionId,
            agentName: currentAgent,
            customerName: dbItem.customerName,
            region: dbItem.region,
            phone: dbItem.phone,
            status: asReasonVal ? "AS신청" : "상담진행",
            asReason: asReasonVal,
            note: noteVal,
            fileBase64: fileBase64,
            fileName: fileName,
            mimeType: mimeType,
            existingFileUrl: dbItem.asFileUrl || ""
        };

        try {
            await fetch(GAS_WEBAPP_URL, { method: 'POST', body: JSON.stringify(payload) });
        } catch (e) {}
    }

    alert("저장이 완료되었습니다.");
    btn.disabled = false;
    txt.innerText = "변경사항 및 A/S 신청 저장";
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
