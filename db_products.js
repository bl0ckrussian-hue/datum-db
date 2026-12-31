/* ============================================================================
 * DATUM ((주)해송홀딩스) — DB상품 쇼룸 · 마케터 서류검증 · 단가/상태 관리 모듈
 * 주의: DATUM 전용 GAS 엔드포인트 및 세션 키 유지 (ItsRion과 절대 혼용 금지)
 * ============================================================================ */

const USER_DB_URL = "https://script.google.com/macros/s/AKfycbxWKYa-_UCyPxZqs4Pz3faSAzX52S0OsaxmPiU2jyi_xrn78FM-CxcSgTK7cMKSfN_xog/exec";
const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxM8jHtjpXz91t6X-l54CNSoPKAVMuvpoqb3_V5V71X3r7Cx8Ah3OVvyW_fWpCc3T62vg/exec";

let loggedUser = null;
let myMarketerStatus = "미신청"; // 미신청 | 대기 | 승인 | 반려
let allShowcaseProducts = [];
let currentCategory = "ALL";

const DATUM_LEGAL_DOCS = {
    terms: {
        title: "데이텀(DATUM) 서비스 이용약관",
        html: `
            <p style="margin-top:0;"><strong>제1조 (목적)</strong><br>본 약관은 (주)해송홀딩스(이하 "회사")가 운영하는 B2B DB 오픈 마켓플레이스 데이텀(DATUM)의 회원 가입, DB 상품 주문, 7대 통합 권역 무인 배분, A/S 접수 및 마케터 입점 이용 조건을 규정합니다.</p>
            <p><strong>제2조 (마케터 입점 및 서류 검증)</strong><br>마케터로 상품을 등록·판매하려면 사업자등록증과 개인정보 제3자 제공동의 증빙서류를 제출하여 관리자 승인을 완료해야 하며, 제출된 서류는 관리자 전용 비공개 폴더에 보관됩니다.</p>
            <p style="margin-bottom:0;"><strong>제3조 (배정 DB 열람 기한)</strong><br>모든 배정 DB는 배정일 기준 일괄 1년(365일 / 8,760시간) 공개 후 자동 회수됩니다.</p>
        `
    },
    privacy: {
        title: "개인정보처리방침 및 배정 DB 보안 서약",
        html: `
            <p style="margin-top:0;"><strong>1. 비공개 서류 보관</strong><br>사업자등록증 및 제3자 제공동의 증빙은 외부 공유 링크가 차단된 관리자 전용 폴더(04_마케터검증서류)에 안전하게 저장됩니다.</p>
            <p style="margin-bottom:0;"><strong>2. 목적 외 이용 및 외부 유출 금지</strong><br>모든 회원과 마케터는 배정 및 거래되는 DB 정보를 관련 법령 및 동의 범위 내에서만 처리해야 하며, 무단 유출·재판매 시 즉시 자격 박탈 및 법적 책임을 집니다.</p>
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

// 공통 보안 가드 및 세션 활동 동기화
(function initProductPageGuard() {
    document.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('selectstart', e => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
        e.preventDefault();
    });
    const syncActivity = () => {
        if (localStorage.getItem('datum_logged_id')) {
            localStorage.setItem('datum_last_activity', Date.now().toString());
        }
    };
    ['mousedown', 'keypress', 'scroll', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, syncActivity, { passive: true });
    });
})();

function escHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderSaleStatusTag(status) {
    const st = String(status || '판매중').trim();
    if (st === '판매중') {
        return `<span class="datum-tag"><span class="datum-dot"></span>판매중</span>`;
    }
    if (st === '일시품절') {
        return `<span class="datum-tag datum-tag-surface"><span class="datum-dot datum-dot-muted"></span>일시품절</span>`;
    }
    return `<span class="datum-tag datum-tag-danger"><span class="datum-dot datum-dot-danger"></span>${escHtml(st)}</span>`;
}

function switchPrdTab(tab) {
    ['showcase', 'verify', 'manage'].forEach(t => {
        const panel = document.getElementById(`tabPanel_${t}`);
        const btn = document.getElementById(`tabBtn_${t}`);
        if (panel) panel.classList.toggle('hidden', t !== tab);
        if (btn) btn.classList.toggle('is-active', t === tab);
    });

    if (tab === 'verify' && !loggedUser) {
        alert("마케터 자격 검증을 신청하시려면 먼저 메인 홈페이지에서 회원가입 및 로그인을 진행해 주세요.");
    }
    if (tab === 'manage') {
        refreshManageTabAccess();
    }
}

function validateClientUploadFile(file, allowedExts, maxMb) {
    if (!file || !file.name) return { ok: false, message: "파일을 선택해 주세요." };
    const blocked = ['html', 'htm', 'svg', 'js', 'mjs', 'exe', 'bat', 'cmd', 'sh', 'php', 'jsp', 'asp'];
    const segs = String(file.name).toLowerCase().split('.');
    if (segs.length < 2) return { ok: false, message: "파일 확장자가 없습니다." };
    for (let i = 1; i < segs.length; i++) {
        if (blocked.includes(segs[i])) return { ok: false, message: `보안상 업로드가 차단된 파일 형식(.${segs[i]})입니다.` };
    }
    const ext = segs[segs.length - 1];
    if (!allowedExts.includes(ext)) return { ok: false, message: `허용된 파일 형식(${allowedExts.join(', ')})만 업로드할 수 있습니다.` };
    if (file.size > (maxMb || 10) * 1024 * 1024) return { ok: false, message: `각 첨부파일 용량은 ${maxMb || 10}MB 이하로 업로드해 주세요.` };
    return { ok: true };
}

function openDbAssignFromProducts() {
    if (!loggedUser) {
        alert("메인 홈페이지에서 로그인 후 이용해 주세요.");
        location.href = "index.html";
        return;
    }
    if (loggedUser.status && loggedUser.status !== '승인') {
        alert("관리자 승인 대기 중입니다.");
        return;
    }
    localStorage.setItem('datum_logged_user', loggedUser.name);
    window.open('db_assign.html', 'datumDbWindow');
}

// ============================================================================
// 1. DB상품 쇼룸 로드 및 카테고리 필터링
// ============================================================================
async function loadShowcaseProducts() {
    try {
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=getProducts`);
        const data = await res.json();
        allShowcaseProducts = Array.isArray(data) ? data : [];
        renderShowcaseGrid();
    } catch (err) {
        document.getElementById('productGrid').innerHTML = `
            <div class="datum-panel-surface" style="grid-column:1 / -1; text-align:center; padding:48px 20px; color:#9B1C1C;">
                상품 정보를 불러오는 중 오류가 발생했습니다.
            </div>`;
    }
}

function filterCategory(cat) {
    currentCategory = cat;
    document.querySelectorAll('.cat-filter-btn').forEach(btn => {
        btn.classList.toggle('is-active', btn.getAttribute('data-cat') === cat);
    });
    renderShowcaseGrid();
}

function renderShowcaseGrid() {
    const grid = document.getElementById('productGrid');
    if (!grid) return;

    const filtered = currentCategory === 'ALL'
        ? allShowcaseProducts
        : allShowcaseProducts.filter(p => p.category === currentCategory);

    if (!filtered || filtered.length === 0) {
        grid.innerHTML = `
            <div class="datum-panel-surface" style="grid-column:1 / -1; text-align:center; padding:56px 20px; color:#888888;">
                해당 카테고리에 등록된 DB상품이 없습니다.
            </div>`;
        return;
    }

    grid.innerHTML = filtered.map(prd => {
        const isSoldOut = prd.saleStatus === '일시품절';
        const tagList = (prd.tags || '').split(',').map(t => t.trim()).filter(Boolean);
        const safeId = escHtml(prd.productId || '');

        return `
            <article class="datum-product-card ${isSoldOut ? 'is-soldout' : ''}">
                <div>
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:14px; flex-wrap:wrap;">
                        <span class="datum-tag datum-tag-surface">${escHtml(prd.category || 'DB')}</span>
                        ${renderSaleStatusTag(prd.saleStatus || '판매중')}
                    </div>

                    <h3 class="datum-title-md" style="margin-bottom:8px;">${escHtml(prd.dbType)}</h3>
                    <p style="margin:0; font-size:12.5px; color:#666666; line-height:1.6; min-height:40px;">
                        ${escHtml(prd.description || '사전 제3자 제공동의 및 사업자 검수가 완료된 DB 상품입니다.')}
                    </p>

                    ${tagList.length > 0 ? `
                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:14px;">
                            ${tagList.map(tag => `<span class="datum-tag datum-tag-surface" style="font-size:10.5px;">${escHtml(tag)}</span>`).join('')}
                        </div>
                    ` : ''}

                    <div style="margin-top:18px; padding-top:14px; border-top:1px solid #E5E5E5; display:flex; flex-direction:column; gap:6px; font-size:12px;">
                        <div style="display:flex; justify-content:space-between; gap:8px;">
                            <span style="color:#888888;">공급 마케터</span>
                            <span style="font-weight:500; color:#111111;">${escHtml(prd.marketerName || '-')}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; gap:8px;">
                            <span style="color:#888888;">타겟 · 권역</span>
                            <span style="font-weight:500; color:#111111; text-align:right;">${escHtml(prd.targetInfo || '-')}</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; gap:8px;">
                            <span style="color:#888888;">최소 주문수량</span>
                            <span class="tnum" style="font-weight:600; color:#111111;">${Number(prd.minQty || 5)}건 이상</span>
                        </div>
                    </div>
                </div>

                <div style="margin-top:20px; padding-top:16px; border-top:1px solid #111111;">
                    <div style="display:flex; align-items:baseline; justify-content:space-between; margin-bottom:14px;">
                        <span style="font-size:11.5px; color:#666666;">건당 공급가</span>
                        <span class="datum-price" style="font-size:20px; font-weight:600; color:#111111;">${Number(prd.price || 0).toLocaleString()}원</span>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        <button type="button" data-prd-id="${safeId}" onclick="openPrdDetail(this.getAttribute('data-prd-id'))" class="datum-btn datum-btn-secondary datum-btn-sm">상세명세 · A/S</button>
                        ${isSoldOut
                            ? `<button type="button" disabled class="datum-btn datum-btn-sm">일시품절</button>`
                            : `<a href="index.html?view=order&product=${encodeURIComponent(prd.dbType || '')}" class="datum-btn datum-btn-sm">주문신청 &rarr;</a>`
                        }
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

function openPrdDetail(productId) {
    const prd = allShowcaseProducts.find(p => p.productId === productId);
    if (!prd) return;

    document.getElementById('dtlCat').innerText = prd.category || 'DB';
    document.getElementById('dtlTitle').innerText = prd.dbType || '';
    document.getElementById('dtlMarketer').innerText = `공급 마케터: ${prd.marketerName || '-'} (사업자 · 제3자 제공동의 검증 완료)`;
    document.getElementById('dtlPrice').innerText = `${Number(prd.price || 0).toLocaleString()}원 / 건`;
    document.getElementById('dtlMinQty').innerText = `${Number(prd.minQty || 5)}건 이상`;
    document.getElementById('dtlTarget').innerText = prd.targetInfo || '-';
    document.getElementById('dtlDesc').innerText = prd.description || "상세 설명이 등록되지 않았습니다.";

    const orderBtn = document.getElementById('dtlOrderBtn');
    if (prd.saleStatus === '일시품절') {
        orderBtn.disabled = true;
        orderBtn.innerText = "현재 일시품절 상품입니다";
        orderBtn.onclick = null;
    } else {
        orderBtn.disabled = false;
        orderBtn.innerText = "이 상품 바로 주문신청 →";
        orderBtn.onclick = () => {
            location.href = `index.html?view=order&product=${encodeURIComponent(prd.dbType || '')}`;
        };
    }
    document.getElementById('prdDetailModal').classList.remove('hidden');
}

// ============================================================================
// 2. 마케터 승인 상태 조회 및 서류 검증 제출
// ============================================================================
async function checkMyMarketerStatus() {
    if (!loggedUser || !loggedUser.userId) return;
    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: "getMarketerStatus",
                userId: loggedUser.userId,
                sessionId: localStorage.getItem('datum_session_id') || "",
                sessionToken: localStorage.getItem('datum_session_token') || ""
            })
        });
        const data = await res.json();
        if (data.success) {
            myMarketerStatus = data.marketerStatus || "미신청";
            if (data.bizName) document.getElementById('mktBizName').value = data.bizName;
            if (data.bizNo) document.getElementById('mktBizNo').value = data.bizNo;
            updateMarketerBadges();
        }
    } catch (e) {}
}

function updateMarketerBadges() {
    const topBadge = document.getElementById('prdMarketerBadge');
    const formBadge = document.getElementById('myMarketerStatusBadge');
    if (!topBadge || !formBadge) return;

    if (myMarketerStatus === '승인') {
        topBadge.className = "datum-tag";
        topBadge.innerHTML = `<span class="datum-dot"></span>인증 마케터`;
        formBadge.className = "datum-tag datum-tag-dark";
        formBadge.innerText = "승인 완료 (상품 등록 가능)";
    } else if (myMarketerStatus === '대기') {
        topBadge.className = "datum-tag datum-tag-surface";
        topBadge.innerHTML = `<span class="datum-dot datum-dot-muted"></span>마케터 심사대기`;
        formBadge.className = "datum-tag datum-tag-surface";
        formBadge.innerText = "관리자 승인 대기중";
    } else if (myMarketerStatus === '반려') {
        topBadge.className = "datum-tag datum-tag-danger";
        topBadge.innerHTML = `<span class="datum-dot datum-dot-danger"></span>마케터 반려`;
        formBadge.className = "datum-tag datum-tag-danger";
        formBadge.innerText = "서류 반려 (재제출 필요)";
    } else {
        topBadge.className = "datum-tag datum-tag-surface";
        topBadge.innerText = "일반회원";
        formBadge.className = "datum-tag datum-tag-surface";
        formBadge.innerText = "미신청";
    }
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = err => reject(err);
        reader.readAsDataURL(file);
    });
}

function loadImageForMarketerPrep(file) {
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

async function preprocessMarketerDocFile(file, allowedExts, maxMb) {
    const ext = String((file && file.name) || '').toLowerCase().split('.').pop() || '';
    const rasterExts = ['jpg', 'jpeg', 'png', 'webp'];
    const limitMb = maxMb || 15;
    const TRIGGER_BYTES = 3 * 1024 * 1024;
    const MAX_LONG_EDGE = 2200;
    const JPEG_QUALITY = 0.84;

    // PDF 문서·비이미지 파일은 변형 없이 원본 그대로 통과
    if (!file || !rasterExts.includes(ext)) {
        const chk = validateClientUploadFile(file, allowedExts, limitMb);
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

    // 3MB 초과 또는 긴 변 2200px 초과 고해상도 촬영본만 Canvas 경량화(실패·용량 증가 시 원본 폴백)
    let outFile = file;
    let compressed = false;
    try {
        const img = await loadImageForMarketerPrep(file);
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
                if (blob && blob.size > 0 && blob.size < file.size) {
                    const baseNoExt = file.name.replace(/\.[^.]+$/, '');
                    outFile = new File([blob], `${baseNoExt}.jpg`, { type: 'image/jpeg' });
                    compressed = true;
                }
            }
        }
    } catch (_) {
        outFile = file;
        compressed = false;
    }

    const finalChk = validateClientUploadFile(outFile, allowedExts, limitMb);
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

window.__DATUM_PRODUCTS_TOOLS__ = { preprocessMarketerDocFile };

async function submitMarketerVerification(e) {
    e.preventDefault();
    if (!loggedUser || !loggedUser.userId) {
        alert("먼저 메인 홈페이지에서 로그인 후 신청해 주세요.");
        location.href = "index.html";
        return;
    }

    const bizFileEl = document.getElementById('mktBizFile');
    const consentFileEl = document.getElementById('mktConsentFile');
    if (!bizFileEl.files.length || !consentFileEl.files.length) {
        alert("사업자등록증과 제3자 제공동의 증빙파일을 모두 첨부해 주세요.");
        return;
    }

    const bizFile = bizFileEl.files[0];
    const consentFile = consentFileEl.files[0];
    const allowedDocExts = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

    const btn = document.getElementById('mktApplyBtn');
    btn.disabled = true;
    btn.innerText = "증빙서류 전처리 및 업로드 중...";

    try {
        const bizPre = await preprocessMarketerDocFile(bizFile, allowedDocExts, 15);
        if (!bizPre.ok) { alert("[사업자등록증] " + bizPre.message); return; }
        const conPre = await preprocessMarketerDocFile(consentFile, allowedDocExts, 15);
        if (!conPre.ok) { alert("[제3자동의 증빙] " + conPre.message); return; }

        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: "applyMarketer",
                userId: loggedUser.userId,
                sessionId: localStorage.getItem('datum_session_id') || "",
                sessionToken: localStorage.getItem('datum_session_token') || "",
                name: loggedUser.name,
                phone: loggedUser.phone || "",
                email: loggedUser.email || "",
                bizName: document.getElementById('mktBizName').value.trim(),
                bizNo: document.getElementById('mktBizNo').value.trim(),
                mediaDesc: document.getElementById('mktMediaDesc').value.trim(),
                consentDesc: document.getElementById('mktConsentDesc').value,
                bizFileBase64: bizPre.base64,
                bizFileName: bizPre.fileName,
                bizMimeType: bizPre.mimeType,
                consentFileBase64: conPre.base64,
                consentFileName: conPre.fileName,
                consentMimeType: conPre.mimeType
            })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            myMarketerStatus = "대기";
            updateMarketerBadges();
        }
    } catch (err) {
        alert("서류 업로드 중 통신 오류가 발생했습니다. 파일 용량을 확인 후 다시 시도해 주세요.");
    } finally {
        btn.disabled = false;
        btn.innerText = "마케터 검증 서류 제출하기";
    }
}

// ============================================================================
// 3. 승인 마케터 전용 상품 등록 및 단가/판매상태 실시간 관리
// ============================================================================
function refreshManageTabAccess() {
    const guardBox = document.getElementById('unapprovedGuardBox');
    const workspace = document.getElementById('approvedMarketerWorkspace');
    const msg = document.getElementById('unapprovedGuardMsg');

    if (!loggedUser) {
        guardBox.classList.remove('hidden');
        workspace.classList.add('hidden');
        msg.innerText = "메인 홈페이지에서 로그인 후 이용하실 수 있습니다.";
        return;
    }

    if (myMarketerStatus === '승인') {
        guardBox.classList.add('hidden');
        workspace.classList.remove('hidden');
        loadMyRegisteredProducts();
        loadMarketerSalesSummary();
    } else {
        guardBox.classList.remove('hidden');
        workspace.classList.add('hidden');
        if (myMarketerStatus === '대기') {
            msg.innerText = "제출하신 사업자등록증 및 제3자 제공동의 증빙서류를 관리자가 검토 중입니다. 승인 완료 즉시 상품 등록이 활성화됩니다.";
        }
    }
}

async function submitNewProduct(e) {
    e.preventDefault();
    if (!loggedUser || myMarketerStatus !== '승인') {
        alert("승인된 마케터만 등록할 수 있습니다.");
        return;
    }

    const btn = document.getElementById('newPrdSubmitBtn');
    btn.disabled = true;
    btn.innerText = "상품 등록 및 주문창 연동 중...";

    try {
        const res = await fetch(GAS_WEBAPP_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: "registerProduct",
                userId: loggedUser.userId,
                sessionId: localStorage.getItem('datum_session_id') || "",
                sessionToken: localStorage.getItem('datum_session_token') || "",
                category: document.getElementById('newPrdCategory').value,
                dbType: document.getElementById('newPrdName').value.trim(),
                price: Number(document.getElementById('newPrdPrice').value),
                minQty: Number(document.getElementById('newPrdMinQty').value),
                saleStatus: document.getElementById('newPrdStatus').value,
                targetInfo: document.getElementById('newPrdTarget').value.trim(),
                tags: document.getElementById('newPrdTags').value.trim(),
                description: document.getElementById('newPrdDesc').value.trim()
            })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) {
            document.getElementById('newPrdName').value = '';
            document.getElementById('newPrdDesc').value = '';
            await loadShowcaseProducts();
            await loadMyRegisteredProducts();
        }
    } catch (err) {
        alert("상품 등록 중 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "신규 DB상품 등록 및 주문창 실시간 연동";
    }
}

async function loadMyRegisteredProducts() {
    if (!loggedUser) return;
    const listEl = document.getElementById('myProductsManageList');
    if (!listEl) return;

    try {
        const sid = localStorage.getItem('datum_session_id') || "";
        const stk = localStorage.getItem('datum_session_token') || "";
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=getProducts&all=true&marketerId=${encodeURIComponent(loggedUser.userId)}&userId=${encodeURIComponent(loggedUser.userId)}&sessionId=${encodeURIComponent(sid)}&sessionToken=${encodeURIComponent(stk)}`);
        const myPrds = await res.json();

        if (!Array.isArray(myPrds) || myPrds.length === 0) {
            listEl.innerHTML = `<div class="datum-panel-surface" style="text-align:center; color:#888888; font-size:12.5px;">등록된 내 DB상품이 없습니다. 위 양식에서 첫 상품을 등록해 보세요.</div>`;
            return;
        }

        listEl.innerHTML = myPrds.map((p, idx) => {
            const safeId = escHtml(p.productId || '');
            return `
                <div class="datum-panel-surface" style="display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span class="tnum" style="font-size:11.5px; color:#666666;">${safeId} (${escHtml(p.regDate || '')})</span>
                            ${renderSaleStatusTag(p.saleStatus)}
                        </div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <button type="button" data-prd-id="${safeId}" onclick="saveProductUpdate(this.getAttribute('data-prd-id'), ${idx})" class="datum-btn datum-btn-xs">설정 저장</button>
                            <button type="button" data-prd-id="${safeId}" onclick="deleteMyProduct(this.getAttribute('data-prd-id'))" class="datum-btn datum-btn-danger-outline datum-btn-xs">삭제</button>
                        </div>
                    </div>

                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px;">
                        <select id="upd_cat_${idx}" class="datum-select">
                            <option value="퍼미션 DB" ${p.category === '퍼미션 DB' ? 'selected' : ''}>퍼미션 DB</option>
                            <option value="방문약속 DB" ${p.category === '방문약속 DB' ? 'selected' : ''}>방문약속 DB</option>
                            <option value="실버/유병자 DB" ${p.category === '실버/유병자 DB' ? 'selected' : ''}>실버/유병자 DB</option>
                            <option value="법인/CEO DB" ${p.category === '법인/CEO DB' ? 'selected' : ''}>법인/CEO DB</option>
                        </select>
                        <input type="text" id="upd_name_${idx}" value="${escHtml(p.dbType)}" class="datum-input" style="font-weight:600;">
                        <select id="upd_status_${idx}" class="datum-select">
                            <option value="판매중" ${p.saleStatus === '판매중' ? 'selected' : ''}>판매중</option>
                            <option value="일시품절" ${p.saleStatus === '일시품절' ? 'selected' : ''}>일시품절</option>
                            <option value="숨김" ${p.saleStatus === '숨김' ? 'selected' : ''}>숨김</option>
                        </select>
                    </div>

                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:10px;">
                        <div>
                            <label class="datum-label" style="color:#666666;">단가 (원)</label>
                            <input type="number" id="upd_price_${idx}" value="${Number(p.price || 0)}" class="datum-input tnum" style="text-align:right; font-weight:600;">
                        </div>
                        <div>
                            <label class="datum-label" style="color:#666666;">최소수량 (건)</label>
                            <input type="number" id="upd_min_${idx}" value="${Number(p.minQty || 1)}" class="datum-input tnum" style="text-align:right; font-weight:600;">
                        </div>
                        <div>
                            <label class="datum-label" style="color:#666666;">타겟 · 권역</label>
                            <input type="text" id="upd_target_${idx}" value="${escHtml(p.targetInfo)}" class="datum-input">
                        </div>
                        <div>
                            <label class="datum-label" style="color:#666666;">태그</label>
                            <input type="text" id="upd_tags_${idx}" value="${escHtml(p.tags)}" class="datum-input">
                        </div>
                    </div>

                    <textarea id="upd_desc_${idx}" rows="2" class="datum-textarea">${escHtml(p.description)}</textarea>
                </div>
            `;
        }).join('');
    } catch (e) {}
}

async function saveProductUpdate(productId, idx) {
    try {
        const res = await fetch(GAS_WEBAPP_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: "updateProduct",
                userId: loggedUser.userId,
                sessionId: localStorage.getItem('datum_session_id') || "",
                sessionToken: localStorage.getItem('datum_session_token') || "",
                productId: productId,
                category: document.getElementById(`upd_cat_${idx}`).value,
                dbType: document.getElementById(`upd_name_${idx}`).value.trim(),
                price: Number(document.getElementById(`upd_price_${idx}`).value),
                minQty: Number(document.getElementById(`upd_min_${idx}`).value),
                targetInfo: document.getElementById(`upd_target_${idx}`).value.trim(),
                tags: document.getElementById(`upd_tags_${idx}`).value.trim(),
                description: document.getElementById(`upd_desc_${idx}`).value.trim(),
                saleStatus: document.getElementById(`upd_status_${idx}`).value
            })
        });
        const data = await res.json();
        alert(data.message);
        loadShowcaseProducts();
        loadMyRegisteredProducts();
    } catch (e) {
        alert("수정 중 오류가 발생했습니다.");
    }
}

async function deleteMyProduct(productId) {
    if (!confirm("이 DB상품을 삭제하시겠습니까?\n메인 주문신청 목록에서도 즉시 제거됩니다.")) return;
    try {
        const res = await fetch(GAS_WEBAPP_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: "deleteProduct",
                userId: loggedUser.userId,
                sessionId: localStorage.getItem('datum_session_id') || "",
                sessionToken: localStorage.getItem('datum_session_token') || "",
                productId: productId
            })
        });
        const data = await res.json();
        alert(data.message);
        loadShowcaseProducts();
        loadMyRegisteredProducts();
    } catch (e) {
        alert("삭제 중 오류가 발생했습니다.");
    }
}

async function loadMarketerSalesSummary() {
    if (!loggedUser || !loggedUser.userId) return;
    const tbody = document.getElementById('marketerSalesSummaryBody');
    if (!tbody) return;
    const sessionId = localStorage.getItem('datum_session_id') || "";
    const sessionToken = localStorage.getItem('datum_session_token') || "";
    try {
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=marketerSalesSummary&userId=${encodeURIComponent(loggedUser.userId)}&sessionId=${encodeURIComponent(sessionId)}&sessionToken=${encodeURIComponent(sessionToken)}`);
        const data = await res.json();
        const rows = Array.isArray(data) ? data : (Array.isArray(data && data.items) ? data.items : []);
        if (rows.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="center" style="padding:24px; color:#888888;">등록된 상품의 누적 주문 집계 내역이 없습니다.</td></tr>`;
            return;
        }
        tbody.innerHTML = rows.map(r => `
            <tr>
                <td style="font-weight:600; color:#111111;">${escHtml(r.dbType || '-')}</td>
                <td class="num">${Number(r.totalOrders || 0).toLocaleString()}건</td>
                <td class="num" style="font-weight:600;">${Number(r.approvedOrders || 0).toLocaleString()}건</td>
                <td class="num">${Number(r.totalQty || 0).toLocaleString()}건</td>
                <td class="center">${renderSaleStatusTag(r.saleStatus || '판매중')}</td>
            </tr>
        `).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5" class="center" style="padding:24px; color:#888888;">주문 집계를 불러오지 못했습니다.</td></tr>`;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const savedProfile = localStorage.getItem('datum_user_profile');
    if (savedProfile) {
        try {
            loggedUser = JSON.parse(savedProfile);
            if (loggedUser && loggedUser.userId) {
                document.getElementById('prdLoggedOutUI').classList.add('hidden');
                document.getElementById('prdLoggedInUI').classList.remove('hidden');
                document.getElementById('prdUserName').innerText = `${loggedUser.name} 님`;
                document.getElementById('mktUserId').value = loggedUser.userId;
                document.getElementById('mktUserName').value = loggedUser.name;
                checkMyMarketerStatus();
            }
        } catch (e) {}
    }
    loadShowcaseProducts();
});
