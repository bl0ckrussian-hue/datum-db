/* ============================================================================
 * DATUM ((주)해송홀딩스) — 배정 DB 열람(30일/720시간) · 모바일 Base64 녹취 · A/S 모듈
 * 주의: DATUM 전용 GAS 엔드포인트 및 세션 키 유지 (ItsRion과 절대 혼용 금지)
 * ============================================================================ */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxM8jHtjpXz91t6X-l54CNSoPKAVMuvpoqb3_V5V71X3r7Cx8Ah3OVvyW_fWpCc3T62vg/exec";
const currentAgent = localStorage.getItem('rion_logged_user');

let modifiedRows = new Set();
let currentDBList = [];
let activeAsModalIndex = null;
const activeAudioBlobUrls = new Map();

// ============================================================================
// 1. 공통 보안 가드 (캡처 · 우클릭 · 복사 차단 및 세션 활성 유지)
// ============================================================================
(function initAssignSecurity() {
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('selectstart', e => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        e.preventDefault();
    });
    document.addEventListener('copy', e => {
        if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
        e.preventDefault();
        try { navigator.clipboard.writeText(''); } catch (err) {}
    });
    window.addEventListener('blur', () => {
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') return;
        document.body.classList.add('capture-protect-mode');
    });
    window.addEventListener('focus', () => {
        document.body.classList.remove('capture-protect-mode');
    });
    document.addEventListener('keydown', e => {
        const k = e.key ? e.key.toLowerCase() : '';
        if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'i')) {
            e.preventDefault();
            return;
        }
        if ((e.ctrlKey || e.metaKey) && (k === 'u' || k === 's' || k === 'p')) {
            e.preventDefault();
            return;
        }
        if (e.key === 'PrintScreen' || e.keyCode === 44) {
            e.preventDefault();
            try { navigator.clipboard.writeText(''); } catch (err) {}
            alert('고객 정보 보호를 위해 화면 캡처가 금지되어 있습니다.');
        }
    });

    const syncActivity = () => {
        if (localStorage.getItem('datum_logged_id')) {
            localStorage.setItem('datum_last_activity', Date.now().toString());
        }
    };
    syncActivity();
    ['mousedown', 'keypress', 'scroll', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, syncActivity, { passive: true });
    });
    setInterval(syncActivity, 3 * 60 * 1000);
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
            const totalHours = 720;
            const elapsedHours = Math.max(0, Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60)));
            const remainHours = Math.max(0, totalHours - elapsedHours);
            const remainDays = Math.floor(remainHours / 24);
            const remH = remainHours % 24;
            return `${remainDays}일 ${remH}시간 남음`;
        }
    }
    return '30일 (720시간)';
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

// ============================================================================
// 2. 구글 드라이브 ID 추출 및 PC/모바일 무로그인 Blob URL 오디오 플레이어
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

    const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;

    if (isMobile) {
        return `
            <div id="m_audio_box_${index}" class="datum-audio-player">
                <button type="button" id="m_audio_btn_${index}" onclick="playMobileAudio('${fileId}', ${index})" class="datum-btn datum-btn-outline-dark datum-btn-full datum-btn-sm">
                    녹취 불러오기 · 바로 듣기
                </button>
                <div id="m_audio_player_wrap_${index}" class="hidden"></div>
            </div>
        `;
    }

    return `
        <div style="display:flex; align-items:center; gap:8px; width:100%;">
            <span style="font-size:11px; font-weight:600; color:#111111; letter-spacing:0.06em; flex-shrink:0;">AUDIO</span>
            <div style="flex:1; position:relative; overflow:hidden; height:40px; border:1px solid #E5E5E5; background:#141414;">
                <iframe src="${previewUrl}" style="position:absolute; top:-20px; left:0; width:100%; height:150px; border:none;" allow="autoplay"></iframe>
                <div style="position:absolute; top:0; right:0; width:45px; height:100%; background:#141414; z-index:10;"></div>
            </div>
        </div>
    `;
}

async function playMobileAudio(fileId, index) {
    const btn = document.getElementById(`m_audio_btn_${index}`);
    const wrap = document.getElementById(`m_audio_player_wrap_${index}`);
    if (!btn || !wrap) return;

    btn.disabled = true;
    btn.innerText = "녹취 데이터를 불러오는 중...";

    try {
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=getAudio&fileId=${encodeURIComponent(fileId)}`);
        const data = await res.json();

        if (data.success && data.base64) {
            if (activeAudioBlobUrls.has(index)) {
                try { URL.revokeObjectURL(activeAudioBlobUrls.get(index)); } catch (e) {}
            }

            const byteChars = atob(data.base64);
            const byteArray = new Uint8Array(byteChars.length);
            for (let i = 0; i < byteChars.length; i++) {
                byteArray[i] = byteChars.charCodeAt(i);
            }
            const mime = data.mimeType || 'audio/mp4';
            const blob = new Blob([byteArray], { type: mime });
            const audioBlobUrl = URL.createObjectURL(blob);
            activeAudioBlobUrls.set(index, audioBlobUrl);

            btn.classList.add('hidden');
            wrap.classList.remove('hidden');
            wrap.innerHTML = `
                <div class="datum-audio-bar-wrap">
                    <button type="button" id="m_audio_toggle_${index}" class="datum-audio-play-btn" aria-label="재생 또는 일시정지">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>
                    </button>
                    <div class="datum-audio-timeline">
                        <input type="range" id="m_audio_seek_${index}" min="0" max="100" value="0" step="0.1" class="datum-audio-range" aria-label="재생 위치">
                        <div class="datum-audio-time">
                            <span id="m_audio_cur_${index}">00:00</span>
                            <span id="m_audio_dur_${index}">00:00</span>
                        </div>
                    </div>
                </div>
                <audio id="m_audio_el_${index}" playsinline controlsList="nodownload" style="display:none;">
                    <source src="${audioBlobUrl}" type="${mime}">
                </audio>
            `;

            const audioEl = document.getElementById(`m_audio_el_${index}`);
            const toggleBtn = document.getElementById(`m_audio_toggle_${index}`);
            const seekEl = document.getElementById(`m_audio_seek_${index}`);
            const curEl = document.getElementById(`m_audio_cur_${index}`);
            const durEl = document.getElementById(`m_audio_dur_${index}`);

            const iconPlay = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><polygon points="2,1 11,6 2,11"/></svg>`;
            const iconPause = `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1" width="3" height="10"/><rect x="7" y="1" width="3" height="10"/></svg>`;

            if (audioEl && toggleBtn && seekEl) {
                audioEl.addEventListener('loadedmetadata', () => {
                    if (durEl) durEl.innerText = formatSeconds(audioEl.duration);
                });
                audioEl.addEventListener('timeupdate', () => {
                    if (curEl) curEl.innerText = formatSeconds(audioEl.currentTime);
                    if (audioEl.duration && isFinite(audioEl.duration)) {
                        seekEl.value = String((audioEl.currentTime / audioEl.duration) * 100);
                    }
                });
                audioEl.addEventListener('play', () => { toggleBtn.innerHTML = iconPause; });
                audioEl.addEventListener('pause', () => { toggleBtn.innerHTML = iconPlay; });
                audioEl.addEventListener('ended', () => { toggleBtn.innerHTML = iconPlay; });

                toggleBtn.addEventListener('click', () => {
                    if (audioEl.paused) {
                        audioEl.play().catch(() => {});
                    } else {
                        audioEl.pause();
                    }
                });

                seekEl.addEventListener('input', () => {
                    if (audioEl.duration && isFinite(audioEl.duration)) {
                        audioEl.currentTime = (Number(seekEl.value) / 100) * audioEl.duration;
                    }
                });

                audioEl.play().catch(() => {});
            }
        } else {
            alert("녹취 로드 실패: " + (data.error || "파일을 찾을 수 없습니다."));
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
// 3. 배정 DB 조회 · PC/모바일 양방향 동기화 렌더링
// ============================================================================
async function loadAssignedDBs() {
    modifiedRows.clear();
    try {
        const response = await fetch(`${GAS_WEBAPP_URL}?agent=${encodeURIComponent(currentAgent)}`);
        const data = await response.json();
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
        const addr = `${db.sido || ''} ${db.gugun || ''} ${db.dong || ''}`.trim() || '-';

        // 1. 데스크톱 테이블 행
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
                        <div style="width:24%; min-width:220px;">
                            ${buildAudioPlayerHtml(db.audioUrl, false, index)}
                        </div>
                        <div style="width:19%; min-width:170px;">
                            ${generateAsReasonSelect(`asReason_${index}`, valAsReason, index)}
                        </div>
                        <div style="flex:1; min-width:180px;">
                            <input type="text" id="note_${index}" value="${escHtml(valNote)}" oninput="syncAsField(${index}, 'note', this.value)" placeholder="상담 메모 또는 A/S 신청 근거 입력" class="datum-input" style="min-height:40px; font-size:12.5px;">
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                            <input type="file" id="asFile_${index}" accept="audio/*,image/*,.mp3,.m4a,.wav,.jpg,.png,.pdf" onchange="markModified(${index})" class="datum-file-input" style="width:190px;">
                            ${db.asFileUrl ? `<a href="${escHtml(db.asFileUrl)}" target="_blank" rel="noopener" class="datum-btn datum-btn-secondary datum-btn-xs">증빙확인</a>` : ''}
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
                            ${db.asFileUrl ? `<a href="${escHtml(db.asFileUrl)}" target="_blank" rel="noopener" class="datum-btn datum-btn-secondary datum-btn-xs">증빙확인</a>` : ''}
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
                        <th class="center" style="width:52px;">No.</th>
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
        ? `기존 제출 증빙: <a href="${escHtml(dbItem.asFileUrl)}" target="_blank" rel="noopener" style="color:#111111; font-weight:600; text-decoration:underline;">제출 파일 확인</a>`
        : `<span style="color:#888888;">기존 제출 증빙 없음</span>`;

    document.getElementById('asDetailModal').classList.remove('hidden');
}

function closeAsModal() {
    activeAsModalIndex = null;
    document.getElementById('asDetailModal').classList.add('hidden');
}

async function submitSingleAsFromModal() {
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
// 5. 변경사항 일괄 저장 (기존 GAS submitAsRequest 계약 100% 보존)
// ============================================================================
async function saveAllChanges() {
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

// 초기화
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
