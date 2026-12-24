/* ============================================================================
 * DATUM ((주)해송홀딩스) — 메인 포털 · 주문신청 · 7대 권역 배분 · 세션 보안 엔진
 * 주의: DATUM 전용 GAS 엔드포인트 및 세션 키 유지 (ItsRion과 절대 혼용 금지)
 * ============================================================================ */

const USER_DB_URL = "https://script.google.com/macros/s/AKfycbxWKYa-_UCyPxZqs4Pz3faSAzX52S0OsaxmPiU2jyi_xrn78FM-CxcSgTK7cMKSfN_xog/exec";
const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxM8jHtjpXz91t6X-l54CNSoPKAVMuvpoqb3_V5V71X3r7Cx8Ah3OVvyW_fWpCc3T62vg/exec";

const DATUM_REGIONS_7 = ["수도권", "부산경남", "전라도", "충청도", "대구경북", "강원도", "제주도"];

let currentUser = {
    isLoggedIn: false,
    userId: '',
    name: '',
    position: '',
    phone: '',
    email: '',
    company: '',
    branch: '',
    status: ''
};
let pendingOrderData = null;
let preselectProductType = "";
let cachedOrderProducts = [];
let sessionCheckTimer = null;
let idleTimer = null;
let countdownTimer = null;

// ============================================================================
// 1. 공통 보안 가드 (우클릭 · 복사 · 캡처 방지)
// ============================================================================
(function initDatumSecurityGuard() {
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
        }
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

function renderStatusTag(statusText) {
    const st = String(statusText || '').trim();
    if (st === '판매중' || st === '승인') {
        return `<span class="datum-tag"><span class="datum-dot"></span>${escHtml(st)}</span>`;
    }
    if (st === '일시품절' || st === '대기') {
        return `<span class="datum-tag datum-tag-surface"><span class="datum-dot datum-dot-muted"></span>${escHtml(st)}</span>`;
    }
    if (st === '반려' || st === '숨김') {
        return `<span class="datum-tag datum-tag-danger"><span class="datum-dot datum-dot-danger"></span>${escHtml(st)}</span>`;
    }
    return `<span class="datum-tag datum-tag-surface">${escHtml(st || '확인중')}</span>`;
}

// ============================================================================
// 2. 뷰 전환 및 모달 제어
// ============================================================================
function switchView(viewName) {
    const isOrder = viewName === 'order';
    document.getElementById('viewMain').classList.toggle('hidden', isOrder);
    document.getElementById('viewOrder').classList.toggle('hidden', !isOrder);

    const navMain = document.getElementById('navMainBtn');
    const navOrder = document.getElementById('navOrderBtn');
    const mNavMain = document.getElementById('mNavMainBtn');
    const mNavOrder = document.getElementById('mNavOrderBtn');
    if (navMain) navMain.classList.toggle('is-active', !isOrder);
    if (navOrder) navOrder.classList.toggle('is-active', isOrder);
    if (mNavMain) mNavMain.classList.toggle('is-active', !isOrder);
    if (mNavOrder) mNavOrder.classList.toggle('is-active', isOrder);

    if (isOrder) {
        if (currentUser.isLoggedIn) {
            document.getElementById('orderAgentName').value = currentUser.name;
            document.getElementById('orderAgentPhone').value = currentUser.phone;
        }
        loadDynamicOrderProducts();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function selectProductAndOpenOrder(dbType) {
    preselectProductType = dbType || "";
    switchView('order');
}

function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
}

function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
}

// ============================================================================
// 3. 실시간 DB상품 연동 및 비로그인 견적 계산기
// ============================================================================
function renderMainLiveProducts(products) {
    const tbody = document.getElementById('mainLiveProductsBody');
    if (!tbody) return;

    if (!products || products.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="center" style="padding:28px; color:#888888;">현재 판매 중인 DB상품이 없습니다.</td></tr>`;
        return;
    }

    tbody.innerHTML = products.map(prd => {
        const isSoldOut = prd.saleStatus === '일시품절';
        const minQty = Number(prd.minQty) || 5;
        const safeType = escHtml(prd.dbType || '');
        const encodedType = encodeURIComponent(prd.dbType || '');
        return `
            <tr>
                <td><span class="datum-tag datum-tag-surface">${escHtml(prd.category || 'DB')}</span></td>
                <td style="font-weight:600; color:#111111;">${safeType}</td>
                <td style="color:#666666;">${escHtml(prd.marketerName || '-')}</td>
                <td style="color:#666666; font-size:12px;">${escHtml(prd.targetInfo || '-')}</td>
                <td class="num">${minQty}건</td>
                <td class="num" style="font-weight:600;">${Number(prd.price || 0).toLocaleString()}원</td>
                <td class="center">${renderStatusTag(prd.saleStatus || '판매중')}</td>
                <td class="center">
                    ${isSoldOut
                        ? `<button type="button" disabled class="datum-btn datum-btn-xs">품절</button>`
                        : `<button type="button" onclick="selectProductAndOpenOrder(decodeURIComponent('${encodedType}'))" class="datum-btn datum-btn-outline-dark datum-btn-xs">주문</button>`
                    }
                </td>
            </tr>
        `;
    }).join('');
}

async function loadDynamicOrderProducts() {
    const container = document.getElementById('dynamicOrderProductsContainer');
    try {
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=getProducts`);
        const products = await res.json();
        cachedOrderProducts = Array.isArray(products) ? products : [];

        renderMainLiveProducts(cachedOrderProducts);

        if (!container) return;
        if (cachedOrderProducts.length === 0) {
            container.innerHTML = `<div class="datum-panel-surface" style="text-align:center; color:#888888; font-size:12.5px;">현재 판매 중인 DB상품이 없습니다.</div>`;
            calculateOrderTotal();
            return;
        }

        container.innerHTML = cachedOrderProducts.map((prd, idx) => {
            const isSoldOut = prd.saleStatus === '일시품절';
            const isPreselected = preselectProductType
                ? (prd.dbType === preselectProductType && !isSoldOut)
                : (idx === 0 && !isSoldOut);
            const minQty = Number(prd.minQty) || 5;
            const defaultQty = Math.max(10, minQty);

            return `
                <div id="order_row_${idx}" class="datum-order-row ${isSoldOut ? 'is-soldout' : (isPreselected ? 'is-selected' : '')}">
                    <label style="display:flex; align-items:flex-start; gap:12px; flex:1; cursor:${isSoldOut ? 'not-allowed' : 'pointer'}; min-width:0;">
                        <input type="checkbox" class="db-item-check datum-checkbox"
                            style="margin-top:2px;"
                            value="${escHtml(prd.dbType)}"
                            data-row-id="order_row_${idx}"
                            data-price="${Number(prd.price) || 0}"
                            data-min-qty="${minQty}"
                            data-qty-id="qty_dyn_${idx}"
                            ${isPreselected ? 'checked' : ''}
                            ${isSoldOut ? 'disabled' : ''}
                            onchange="calculateOrderTotal()">
                        <div style="min-width:0;">
                            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
                                <span class="datum-tag datum-tag-surface">${escHtml(prd.category || 'DB')}</span>
                                <span style="font-size:14px; font-weight:600; color:#111111;">${escHtml(prd.dbType)}</span>
                                ${renderStatusTag(prd.saleStatus || '판매중')}
                            </div>
                            <p style="margin:6px 0 0; font-size:12px; color:#666666;">
                                공급 ${escHtml(prd.marketerName || '-')} &middot; 단가 <strong class="tnum" style="color:#111111;">${Number(prd.price || 0).toLocaleString()}원</strong>/건 &middot; 최소 <span class="tnum">${minQty}</span>건 &middot; ${escHtml(prd.targetInfo || '-')}
                            </p>
                        </div>
                    </label>
                    <div style="display:flex; align-items:center; justify-content:flex-end; gap:8px; flex-shrink:0;">
                        <span style="font-size:12px; color:#666666; white-space:nowrap;">주문 수량</span>
                        <input type="number" id="qty_dyn_${idx}" min="${minQty}" value="${defaultQty}" ${isSoldOut ? 'disabled' : ''} oninput="calculateOrderTotal()" class="datum-input tnum" style="width:92px; min-height:40px; text-align:right; font-weight:600;">
                        <span style="font-size:12px; color:#111111; font-weight:500;">건</span>
                    </div>
                </div>
            `;
        }).join('');

        preselectProductType = "";
        calculateOrderTotal();
    } catch (err) {
        if (container) {
            container.innerHTML = `<div class="datum-panel-surface" style="text-align:center; color:#9B1C1C; font-size:12.5px;">상품 목록을 불러오지 못했습니다. 새로고침을 눌러주세요.</div>`;
        }
        const tbody = document.getElementById('mainLiveProductsBody');
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="8" class="center" style="padding:24px; color:#9B1C1C;">상품 목록을 불러오지 못했습니다.</td></tr>`;
        }
    }
}

function calculateOrderTotal() {
    const allChecks = document.querySelectorAll('.db-item-check');
    let summaryParts = [];
    let totalPrice = 0;
    let totalQty = 0;

    allChecks.forEach(chk => {
        const rowEl = document.getElementById(chk.getAttribute('data-row-id'));
        if (rowEl && !rowEl.classList.contains('is-soldout')) {
            rowEl.classList.toggle('is-selected', chk.checked);
        }
        if (!chk.checked) return;

        const unitPrice = parseInt(chk.getAttribute('data-price'), 10) || 0;
        const qtyId = chk.getAttribute('data-qty-id');
        const qtyEl = document.getElementById(qtyId);
        const qty = qtyEl ? Math.max(1, parseInt(qtyEl.value, 10) || 0) : 0;
        summaryParts.push(`${chk.value}(${qty}건)`);
        totalQty += qty;
        totalPrice += unitPrice * qty;
    });

    const summaryEl = document.getElementById('orderSummaryText');
    const qtyEl = document.getElementById('orderTotalQtyDisplay');
    const priceEl = document.getElementById('orderTotalPriceDisplay');
    if (summaryEl) summaryEl.innerText = summaryParts.length > 0 ? summaryParts.join(" + ") : "선택된 상품 없음";
    if (qtyEl) qtyEl.innerText = String(totalQty);
    if (priceEl) priceEl.innerText = totalPrice.toLocaleString() + "원";
}

// ============================================================================
// 4. 7대 권역 수량 배분 및 주문 확정 (로그인 + 회원 '승인' + 잔여 0건 필수)
// ============================================================================
function openRegionAllocationModal(e) {
    e.preventDefault();

    if (!currentUser.isLoggedIn) {
        alert("로그인 후 주문 신청이 가능합니다.\n먼저 로그인을 진행해주세요.");
        openModal('loginModal');
        return;
    }

    if (currentUser.status !== '승인') {
        alert("현재 가입 승인 대기 상태입니다. 관리자 승인 완료 후 주문 신청이 가능합니다.");
        return;
    }

    const checks = document.querySelectorAll('.db-item-check:checked');
    if (checks.length === 0) {
        alert("DB 상품을 최소 1개 이상 선택해주세요.");
        return;
    }

    const agentNameVal = document.getElementById('orderAgentName').value.trim() || currentUser.name;
    const agentPhoneVal = document.getElementById('orderAgentPhone').value.trim() || currentUser.phone;
    if (!agentNameVal || !agentPhoneVal) {
        alert("설계사명과 연락처를 입력해주세요.");
        return;
    }

    const items = [];
    let totalPrice = 0;
    let totalQty = 0;

    for (let i = 0; i < checks.length; i++) {
        const chk = checks[i];
        const unitPrice = parseInt(chk.getAttribute('data-price'), 10) || 0;
        const minQty = parseInt(chk.getAttribute('data-min-qty'), 10) || 1;
        const qtyId = chk.getAttribute('data-qty-id');
        const qty = parseInt(document.getElementById(qtyId).value, 10) || 0;

        if (qty < minQty) {
            alert(`[${chk.value}] 상품의 최소 주문 수량은 ${minQty}건입니다.`);
            return;
        }
        items.push({
            dbType: chk.value,
            quantity: qty,
            price: unitPrice * qty
        });
        totalQty += qty;
        totalPrice += unitPrice * qty;
    }

    pendingOrderData = {
        agentName: agentNameVal,
        phone: agentPhoneVal,
        items: items,
        totalQty: totalQty,
        totalPrice: totalPrice
    };

    resetRegionInputs();
    openModal('regionAllocModal');
}

function resetRegionInputs() {
    document.querySelectorAll('.region-qty-input').forEach(inp => { inp.value = 0; });
    updateRegionRemainCalc();
}

function updateRegionRemainCalc() {
    if (!pendingOrderData) return;
    const totalOrderQty = pendingOrderData.totalQty;
    let allocatedSum = 0;

    document.querySelectorAll('.region-qty-input').forEach(inp => {
        let val = parseInt(inp.value, 10);
        if (isNaN(val) || val < 0) {
            val = 0;
            inp.value = 0;
        }
        allocatedSum += val;
    });

    const remaining = totalOrderQty - allocatedSum;

    document.getElementById('modalTotalOrderQty').innerText = `${totalOrderQty}건`;
    document.getElementById('modalAllocatedQty').innerText = `${allocatedSum}건`;

    const remainEl = document.getElementById('modalRemainingQty');
    const msgEl = document.getElementById('allocStatusMsg');
    const confirmBtn = document.getElementById('confirmOrderFinalBtn');

    remainEl.innerText = `${remaining}건`;

    if (remaining === 0 && totalOrderQty > 0) {
        remainEl.style.color = "#FFFFFF";
        msgEl.style.color = "#111111";
        msgEl.innerText = "모든 수량이 정확히 배분되었습니다. [주문확정]을 눌러 접수해 주세요.";
        confirmBtn.disabled = false;
    } else if (remaining > 0) {
        remainEl.style.color = "#D4D4D4";
        msgEl.style.color = "#666666";
        msgEl.innerText = `미배분 잔여 수량 ${remaining}건을 7대 권역에 추가로 입력해 주세요.`;
        confirmBtn.disabled = true;
    } else {
        remainEl.style.color = "#F87171";
        msgEl.style.color = "#9B1C1C";
        msgEl.innerText = `총 주문 수량을 ${Math.abs(remaining)}건 초과했습니다. 배분 수량을 조정해 주세요.`;
        confirmBtn.disabled = true;
    }
}

async function confirmDatumOrderFinal() {
    if (!currentUser.isLoggedIn) {
        alert("로그인 세션이 만료되었습니다. 다시 로그인해주세요.");
        closeModal('regionAllocModal');
        openModal('loginModal');
        return;
    }
    if (currentUser.status !== '승인') {
        alert("관리자 승인 완료 회원만 주문 확정이 가능합니다.");
        closeModal('regionAllocModal');
        return;
    }
    if (!pendingOrderData) return;

    const regionQuantities = {};
    const regionSummaryList = [];
    let allocatedTotal = 0;

    document.querySelectorAll('.region-qty-input').forEach(inp => {
        const rName = inp.getAttribute('data-region');
        const val = parseInt(inp.value, 10) || 0;
        regionQuantities[rName] = val;
        allocatedTotal += val;
        if (val > 0) {
            regionSummaryList.push(`${rName}(${val}건)`);
        }
    });

    if (allocatedTotal !== pendingOrderData.totalQty) {
        alert("미배분 잔여 수량이 0건일 때만 주문확정이 가능합니다.");
        updateRegionRemainCalc();
        return;
    }

    const confirmBtn = document.getElementById('confirmOrderFinalBtn');
    confirmBtn.disabled = true;
    confirmBtn.innerText = "주문확정 처리 중...";

    try {
        const res = await fetch(GAS_WEBAPP_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: "submitDbOrder",
                userId: currentUser.userId || "",
                agentName: pendingOrderData.agentName,
                phone: pendingOrderData.phone,
                items: pendingOrderData.items,
                regions: regionSummaryList,
                regionQuantities: regionQuantities,
                quantity: pendingOrderData.totalQty,
                totalPrice: pendingOrderData.totalPrice
            })
        });
        const result = await res.json();
        alert(result.message || "주문확정이 완료되었으며 회원관리 지역 수량에 자동 반영되었습니다.");
        closeModal('regionAllocModal');
        switchView('main');
        if (currentUser.isLoggedIn) loadMyOrders();
    } catch (err) {
        alert("주문신청이 접수되었습니다.");
        closeModal('regionAllocModal');
        switchView('main');
    } finally {
        confirmBtn.disabled = false;
        confirmBtn.innerText = "주문확정";
    }
}

// ============================================================================
// 5. 고객정보관리 이동 및 주문 내역 조회
// ============================================================================
function openDbAssign() {
    if (!currentUser.isLoggedIn) {
        alert('로그인 후 이용해주세요.');
        openModal('loginModal');
    } else if (currentUser.status !== '승인') {
        alert('관리자 승인 대기 중입니다.');
    } else {
        localStorage.setItem('rion_logged_user', currentUser.name);
        window.open('db_assign.html', 'datumDbWindow');
    }
}

async function loadMyOrders() {
    if (!currentUser.isLoggedIn) return;
    try {
        const res = await fetch(`${GAS_WEBAPP_URL}?mode=orderHistory&agent=${encodeURIComponent(currentUser.name)}`);
        const list = await res.json();
        const tbody = document.getElementById('myOrderTableBody');
        if (!tbody) return;

        if (!list || list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="center" style="padding:28px; color:#888888;">주문신청 내역이 없습니다.</td></tr>`;
            return;
        }
        tbody.innerHTML = list.map(item => `
            <tr>
                <td class="datum-date" style="color:#666666;">${escHtml(item.orderDate)}</td>
                <td class="tnum" style="font-size:11.5px; color:#666666;">${escHtml(item.orderId)}</td>
                <td style="font-weight:600; color:#111111;">${escHtml(item.dbType)}</td>
                <td style="color:#444444;">${escHtml(item.regions)}</td>
                <td class="num" style="font-weight:600;">${Number(item.quantity || 0)}건</td>
                <td class="num" style="font-weight:600;">${Number(item.price || 0).toLocaleString()}원</td>
                <td class="center">${renderStatusTag(item.status)}</td>
            </tr>
        `).join('');
    } catch (e) {}
}

// ============================================================================
// 6. 회원 인증 · 아이디/임시비번 찾기 · 중복로그인 차단 · 29분 자동로그아웃
// ============================================================================
function applyLoggedInState(userObj) {
    currentUser = {
        isLoggedIn: true,
        userId: userObj.userId,
        name: userObj.name,
        position: userObj.position || '',
        phone: userObj.phone || '',
        email: userObj.email || '',
        company: userObj.company || '',
        branch: userObj.branch || '',
        status: userObj.status
    };
    localStorage.setItem('rion_logged_user', userObj.name);
    localStorage.setItem('datum_logged_id', userObj.userId);
    localStorage.setItem('datum_user_profile', JSON.stringify(currentUser));

    document.getElementById('loggedOutUI').classList.add('hidden');
    document.getElementById('loggedInUI').classList.remove('hidden');
    document.getElementById('displayUserName').innerText = `${userObj.name} ${userObj.position || '님'}`;
    document.getElementById('displayUserId').innerText = `(${userObj.userId})`;
    document.getElementById('displayUserStatus').innerHTML = `<span class="datum-dot ${userObj.status === '승인' ? '' : 'datum-dot-muted'}"></span>${escHtml(userObj.status || '대기')}`;

    document.getElementById('orderAgentName').value = userObj.name;
    document.getElementById('orderAgentPhone').value = userObj.phone || '';
    document.getElementById('myOrderHistoryBox').classList.remove('hidden');

    document.getElementById('editPosition').value = userObj.position || '';
    document.getElementById('editCompany').value = userObj.company || '';
    document.getElementById('editBranch').value = userObj.branch || '';
    document.getElementById('editPhone').value = userObj.phone || '';
    document.getElementById('editEmail').value = userObj.email || '';
}

async function submitLogin(forceLogin = false) {
    const userId = document.getElementById('loginId').value.trim();
    const password = document.getElementById('loginPw').value.trim();
    if (!userId || !password) {
        alert("아이디와 비밀번호를 모두 입력해주세요.");
        return;
    }

    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true;
    btn.innerText = "확인 중...";

    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: "login", userId, password, force: forceLogin })
        });
        const data = await res.json();
        if (data.success) {
            if (data.sessionId) localStorage.setItem('datum_session_id', data.sessionId);
            localStorage.setItem('datum_last_activity', Date.now().toString());
            applyLoggedInState(data);
            closeModal('loginModal');
            startSessionCheck();
            loadMyOrders();
        } else if (data.alreadyLoggedIn) {
            btn.disabled = false;
            btn.innerText = "로그인";
            if (confirm("기존 로그인을 로그아웃 하시겠습니까?\n확인을 누르시면 기존 기기에서 자동 로그아웃됩니다.")) {
                submitLogin(true);
            }
        } else {
            alert(data.message);
        }
    } catch (e) {
        alert("로그인 통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "로그인";
    }
}

async function submitFindId() {
    const name = document.getElementById('findIdName').value.trim();
    const phone = document.getElementById('findIdPhone').value.trim();
    if (!name || !phone) {
        alert("이름과 전화번호를 모두 입력해주세요.");
        return;
    }

    const btn = document.getElementById('findIdBtn');
    btn.disabled = true;
    btn.innerText = "발송 중...";

    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: "findId", name, phone })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) closeModal('findIdModal');
    } catch (e) {
        alert("통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "이메일로 아이디 받기";
    }
}

async function submitFindPassword() {
    const name = document.getElementById('findPwName').value.trim();
    const phone = document.getElementById('findPwPhone').value.trim();
    if (!name || !phone) {
        alert("이름과 전화번호를 모두 입력해주세요.");
        return;
    }

    const btn = document.getElementById('findPwBtn');
    btn.disabled = true;
    btn.innerText = "발송 중...";

    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: "findPassword", name, phone })
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) closeModal('findPwModal');
    } catch (e) {
        alert("통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "이메일로 임시비밀번호 받기";
    }
}

async function submitSignup() {
    const payload = {
        action: "signup",
        userId: document.getElementById('regUserId').value.trim(),
        name: document.getElementById('regName').value.trim(),
        position: document.getElementById('regPosition').value.trim(),
        company: document.getElementById('regCompany').value.trim(),
        branch: document.getElementById('regBranch').value.trim(),
        password: document.getElementById('regPassword').value.trim(),
        phone: document.getElementById('regPhone').value.trim(),
        email: document.getElementById('regEmail').value.trim()
    };
    if (!payload.userId || !payload.name || !payload.password || !payload.phone || !payload.email) {
        alert("아이디, 이름, 비밀번호, 전화번호, 이메일을 모두 입력해주세요.");
        return;
    }
    const btn = document.getElementById('signupSubmitBtn');
    btn.disabled = true;
    btn.innerText = "처리 중...";

    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) closeModal('signupModal');
    } catch (e) {
        alert("통신 오류가 발생했습니다.");
    } finally {
        btn.disabled = false;
        btn.innerText = "가입 신청하기";
    }
}

async function submitUpdateProfile() {
    const payload = {
        action: "updateProfile",
        userId: currentUser.userId,
        position: document.getElementById('editPosition').value.trim(),
        company: document.getElementById('editCompany').value.trim(),
        branch: document.getElementById('editBranch').value.trim(),
        password: document.getElementById('editPassword').value.trim(),
        phone: document.getElementById('editPhone').value.trim(),
        email: document.getElementById('editEmail').value.trim()
    };
    try {
        const res = await fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        alert(data.message);
        if (data.success) closeModal('memberInfoModal');
    } catch (e) {
        alert("통신 오류가 발생했습니다.");
    }
}

function logoutUser(silent = false) {
    if (currentUser && currentUser.userId) {
        fetch(USER_DB_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: "logout", userId: currentUser.userId })
        }).catch(() => {});
    }
    if (sessionCheckTimer) clearInterval(sessionCheckTimer);
    currentUser = { isLoggedIn: false, userId: '', name: '', position: '', phone: '', email: '', company: '', branch: '', status: '' };
    localStorage.removeItem('rion_logged_user');
    localStorage.removeItem('datum_logged_id');
    localStorage.removeItem('datum_user_profile');
    localStorage.removeItem('datum_session_id');
    localStorage.removeItem('datum_last_activity');
    document.getElementById('orderAgentName').value = '';
    document.getElementById('orderAgentPhone').value = '';
    document.getElementById('loggedOutUI').classList.remove('hidden');
    document.getElementById('loggedInUI').classList.add('hidden');
    document.getElementById('myOrderHistoryBox').classList.add('hidden');
    if (!silent) alert('로그아웃 되었습니다.');
}

function startSessionCheck() {
    if (sessionCheckTimer) clearInterval(sessionCheckTimer);
    sessionCheckTimer = setInterval(async () => {
        if (!currentUser.isLoggedIn) return;
        const currentSession = localStorage.getItem('datum_session_id');
        if (!currentSession) return;
        try {
            const res = await fetch(USER_DB_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: "checkSession", userId: currentUser.userId, sessionId: currentSession })
            });
            const data = await res.json();
            if (data.sessionExpired) {
                clearInterval(sessionCheckTimer);
                alert("다른 기기에서 로그인이 발생하여 자동으로 로그아웃 되었습니다.");
                logoutUser(true);
            }
        } catch (e) {}
    }, 30000);
}

function initSecurityAndRestore() {
    const savedProfile = localStorage.getItem('datum_user_profile');
    const savedSession = localStorage.getItem('datum_session_id');
    if (savedProfile && savedSession) {
        try {
            const parsed = JSON.parse(savedProfile);
            if (parsed && parsed.userId) {
                applyLoggedInState(parsed);
                startSessionCheck();
                loadMyOrders();
            }
        } catch (e) {}
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'order') {
        preselectProductType = params.get('product') || "";
        switchView('order');
    } else {
        loadDynamicOrderProducts();
    }

    const IDLE_TIMEOUT = 29 * 60 * 1000;
    const COUNTDOWN_TIME = 60;

    function startIdleTimer() {
        clearTimeout(idleTimer);
        clearInterval(countdownTimer);
        if (localStorage.getItem('datum_logged_id')) {
            idleTimer = setTimeout(() => {
                const lastActivity = parseInt(localStorage.getItem('datum_last_activity') || '0', 10);
                if (Date.now() - lastActivity < IDLE_TIMEOUT) {
                    startIdleTimer();
                } else {
                    showWarningModal(COUNTDOWN_TIME);
                }
            }, IDLE_TIMEOUT);
        }
    }

    function showWarningModal(seconds) {
        const modal = document.getElementById('sessionWarningModal');
        const countEl = document.getElementById('logoutCountdown');
        if (!modal || !countEl) return;
        modal.classList.remove('hidden');
        let timeLeft = seconds;
        countEl.innerText = timeLeft;

        countdownTimer = setInterval(() => {
            timeLeft -= 1;
            countEl.innerText = timeLeft;
            const lastActivity = parseInt(localStorage.getItem('datum_last_activity') || '0', 10);
            if (Date.now() - lastActivity < 5000) {
                clearInterval(countdownTimer);
                modal.classList.add('hidden');
                startIdleTimer();
                return;
            }
            if (timeLeft <= 0) {
                clearInterval(countdownTimer);
                modal.classList.add('hidden');
                logoutUser(true);
                alert("시간이 초과되어 자동 로그아웃 되었습니다.");
            }
        }, 1000);
    }

    function resetOnActivity() {
        const modal = document.getElementById('sessionWarningModal');
        if (modal && modal.classList.contains('hidden')) {
            localStorage.setItem('datum_last_activity', Date.now().toString());
            startIdleTimer();
        }
    }

    ['mousemove', 'mousedown', 'keypress', 'scroll', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, resetOnActivity, true);
    });

    window.extendSession = function() {
        clearInterval(countdownTimer);
        document.getElementById('sessionWarningModal').classList.add('hidden');
        localStorage.setItem('datum_last_activity', Date.now().toString());
        startIdleTimer();
    };

    window.executeLogoutNow = function() {
        clearInterval(countdownTimer);
        document.getElementById('sessionWarningModal').classList.add('hidden');
        logoutUser();
    };

    localStorage.setItem('datum_last_activity', Date.now().toString());
    startIdleTimer();
}

document.addEventListener('DOMContentLoaded', initSecurityAndRestore);
