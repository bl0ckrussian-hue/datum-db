/* ============================================================================
 * 데이텀투콜(DATUM ToCall) 독립 완결형 17개 관제 시스템 & 웹 다이얼러 (`tocall/tocall.js`)
 * - 상위 폴더 정적 자산 의존성 0% (자체 완결형 독립 모듈)
 * - 전용 설정: window.TOCALL_CONFIG (tocall_config.js)
 * - 전용 세션 키: tocall_* 네임스페이스만 사용
 * - ALLOW_DATUM_SSO: false 전환 시 자체 로그인 게이트 즉시 작동
 * ============================================================================ */
(function (global) {
    'use strict';

    const CFG = Object.assign({
        BRAND_NAME: '데이텀투콜',
        BRAND_MARK: 'DATUM',
        COMPANY_NAME: '(주)해송홀딩스',
        TOCALL_GAS_URL: '',
        ALLOW_DATUM_SSO: true,
        STORAGE_PREFIX: 'tocall_',
        APK_VERSION: '1.0.0',
        APK_FILENAME: 'datum-tocall-1.0.0.apk',
        PARENT_PORTAL_URL: '../index.html'
    }, global.TOCALL_CONFIG || {});

    const PFX = CFG.STORAGE_PREFIX || 'tocall_';
    const KEY_STATE_LEGACY = PFX + 'state_v1';
    const KEY_STATE = PFX + 'state_prod_v2';
    const KEY_TOKEN = PFX + 'session_token';
    const KEY_USER = PFX + 'user_name';
    const KEY_UID = PFX + 'user_id';
    const KEY_ROLE = PFX + 'user_role';
    const KEY_GAS_OVERRIDE = PFX + 'gas_url_override';

    const RESULT_CODES = [
        { code: '200', label: '접수전환', primary: true },
        { code: '201', label: '상담 중 거절' },
        { code: '202', label: '부재' },
        { code: '203', label: '전화돌림' },
        { code: '204', label: '본인아님' },
        { code: '205', label: '결번' },
        { code: '206', label: '예약재통화' },
        { code: '210', label: '블랙고객', danger: true }
    ];

    const MENU_META = {
        monitoring:     { title: '모니터링', desc: '30초 자동 갱신 실시간 상담원 현황 · 11대 운영 지표 · 유료/무료 DB 비중 및 상담원별 콜 집계' },
        stats:          { title: '통계확인', desc: '지사별 · 캠페인별 · 담당자별 1차 결과 8종 및 2차 퍼널 통합 집계와 엑셀 다운로드' },
        recordings:     { title: '녹취내역', desc: '1차 · 2차 · 자동 · 수동 통화 녹취 조회 및 비공개 Blob URL 스트리밍 청취' },
        receptions:     { title: '접수관리', desc: '200 접수전환 고객 목록 관리 · 2차 콜 대기열 균등 분배 · 예약 · 메모 · DB승인/DB반려' },
        blacklist:      { title: '블랙리스트', desc: '210 블랙고객 자동 차단 원장 · 단건/엑셀 일괄 등록 및 다운로드' },
        departments:    { title: '부서 관리', desc: '지사 · 본부 · 팀 조직 편성 및 부서별 기본 배정 정책 관리' },
        staff:          { title: '직원 관리', desc: '권한 5단계, 담당 2차 지정, 2차콜 ON/OFF, 발신번호 · 단말모델 · 앱버전 및 계정 차단 관리' },
        own_db:         { title: '자체 DB 관리', desc: '월간 등록 달력 · 새 캠페인 등록(최대 5,000행 XLS/XLSX/CSV 검증) · 웹 테스트 다이얼러' },
        own_files:      { title: '자체 DB파일', desc: '업로드된 자체 DB 파일 활성/비활성/삭제 및 미연결 건 [재통화] 대기열 재투입' },
        paid_db:        { title: '유료 DB', desc: '자체 무료 DB 대비 유료 DB 과금 스위치 · 연결 전 개인정보 마스킹 및 과금 방식 설정' },
        settings:       { title: '환경설정', desc: '배치 할당 · 유지시간 · 자동스킵(종료잠금) · 재배정 주기 · 앱 강제업데이트 · 지점 중지 제어' },
        notices:        { title: '공지사항', desc: '데이텀투콜 안드로이드 앱 APK 다운로드 · 삼성폰 셋팅 · LG폰 셋팅 · 지사장용 운영 설명서' },
        billing_amount: { title: '사용 금액', desc: '유료 DB 이용료 + 프로그램 기본료 + 활성 전화기 대수 일할 정산 명세' },
        program_points: { title: '프로그램사용포인트', desc: '일별 활성 단말기 대수 기반 프로그램 사용 포인트 차감 내역' },
        paid_db_stats:  { title: '유료DB사용통계', desc: '연결 과금 · 10초 이상 통화 과금 · CPA 접수 과금 기준별 유료 DB 사용 통계' },
        points_ledger:  { title: '포인트확인', desc: '1P = 1원 기준 지사 포인트 충전 · 차감 · 관리자 조정 원장' },
        login_logs:     { title: '로그인 기록', desc: '웹 콘솔 및 안드로이드 앱 접속 시각 · 기기 · IP 보안 감사 로그' }
    };

    const BUILTIN_NOTICES = {
        apk: {
            title: `${CFG.BRAND_NAME} 안드로이드 앱 (v${CFG.APK_VERSION}) 설치 및 배포 안내`,
            updatedAt: '2026-12-29',
            body: `
                <div style="background:#FAFAFA; border:1px solid #111111; padding:18px 20px; margin-bottom:18px;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:14px; flex-wrap:wrap;">
                        <div>
                            <div style="font-size:14px; font-weight:700; color:#111111; margin-bottom:4px;">${CFG.BRAND_NAME} 안드로이드 설치 파일 즉시 내려받기</div>
                            <div style="font-size:12px; color:#555555; line-height:1.6;">비공개 사내 배포 폴더(<code>03_투콜_앱배포및공지</code>)의 최신 APK를 구글 계정 로그인 없이 단말기로 바로 내려받습니다.</div>
                        </div>
                        <button type="button" id="tcApkDownloadBtnBody" onclick="ToCallApp.downloadLatestApk(this)" class="tc-btn">앱 설치 파일 내려받기 (.apk)</button>
                    </div>
                    <div id="tcApkDownloadStatus" class="tnum" style="margin-top:10px; font-size:12px; color:#111111; min-height:18px;">최신 배포 파일 자동 감지 · 기본 파일명 <code>${CFG.APK_FILENAME}</code></div>
                    <div id="tcKakaoBrowserNotice" style="margin-top:10px; padding:10px 12px; background:#FFFFFF; border:1px solid #E5E5E5; font-size:12px; color:#444444; line-height:1.6;">
                        <strong style="color:#111111;">카카오톡으로 링크를 여신 경우 안내:</strong> 카카오톡 내장 브라우저에서는 보안 정책상 <code>.apk</code> 파일 다운로드가 차단될 수 있습니다. 화면 우측 하단(또는 상단) 메뉴에서 <strong>[다른 브라우저로 열기]</strong>를 선택해 <strong>크롬(Chrome)</strong> 또는 <strong>삼성 인터넷</strong>으로 전환한 뒤 내려받아 주세요.
                    </div>
                </div>
                <h4>1. 앱 배포 파일 및 권장 사양</h4>
                <ul>
                    <li>설치 파일명: <code>${CFG.APK_FILENAME}</code> (식별자 <code>com.tocall.autodialer</code> · 표시명 <strong>${CFG.BRAND_NAME}</strong>)</li>
                    <li>지원 운영체제: Android 8.0 (API 26) 이상 ~ Android 14/15 (API 34+)</li>
                    <li>보관 위치: 구글 드라이브 <code>DATUM_System / 05_데이텀투콜_System / 03_투콜_앱배포및공지</code> (비공개 사내 배포 전용 · 최신 파일 자동 서빙)</li>
                    <li>보안 원칙: HTTPS 전용 통신(GAS 302 리다이렉트 호환), 단말 백업 비활성화, 서버 SHA-256 검증 후 로컬 녹취 안전 정리</li>
                </ul>
                <h4>2. APK 최초 설치 절차</h4>
                <ol>
                    <li>상단의 <strong>[앱 설치 파일 내려받기 (.apk)]</strong> 버튼을 눌러 최신 <code>${CFG.APK_FILENAME}</code>을 단말기로 내려받습니다.</li>
                    <li>내려받은 파일 실행 시 <strong>[이 출처의 앱 허용]</strong> 설정을 켜고 설치를 완료합니다.</li>
                    <li>앱 실행 후 <strong>[07. 직원 관리]</strong>에 등록된 아이디·비밀번호로 로그인하고 4종 필수 권한을 허용합니다.</li>
                </ol>
                <h4>3. 강제 업데이트 및 중복 기기 로그인 제어</h4>
                <ul>
                    <li><strong>[11. 환경설정]</strong>에서 강제 업데이트를 활성화하면 구버전 단말에 업데이트 안내가 자동 표시됩니다.</li>
                    <li>동일 아이디로 타 단말에 로그인하면 기존 기기는 즉시 자동 로그아웃됩니다.</li>
                </ul>
            `
        },
        samsung: {
            title: '삼성 갤럭시폰 통화 자동녹음 · 권한 · 절전 예외 셋팅 가이드',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 삼성 기본 전화 앱 통화 자동녹음 설정 (필수)</h4>
                <ol>
                    <li>기본 <strong>[전화]</strong> 앱 &rarr; 우측 상단 더보기 &rarr; <strong>[설정]</strong> &rarr; <strong>[통화 녹음]</strong></li>
                    <li><strong>[통화 자동 녹음]</strong> 스위치를 <strong>켬</strong>으로 변경하고 녹음 대상을 <strong>[모든 번호]</strong>로 지정합니다.</li>
                    <li>실제 저장 경로: <code>내장 메모리/Recordings/Call</code> (Android 11 이하 구형: <code>내장 메모리/Call</code>)</li>
                </ol>
                <h4>2. Play 프로텍트 일시 해제 (사내 APK 설치 시)</h4>
                <ol>
                    <li><strong>[Play 스토어]</strong> &rarr; 우측 상단 프로필 &rarr; <strong>[Play 프로텍트]</strong> &rarr; 설정(톱니바퀴)</li>
                    <li><strong>[Play 프로텍트로 앱 검사]</strong>를 일시 해제한 뒤 설치를 완료합니다.</li>
                </ol>
                <h4>3. 필수 권한 4종 및 배터리 제한 없음 설정</h4>
                <ol>
                    <li><strong>[설정] &rarr; [애플리케이션] &rarr; [데이텀투콜] &rarr; [권한]</strong>: 전화 · 통화 기록 · 마이크 · 알림 모두 허용</li>
                    <li><strong>[특별한 접근] &rarr; [전체 파일 접근 권한]</strong> 및 <strong>[다른 앱 위에 표시]</strong>에서 데이텀투콜 허용</li>
                    <li><strong>[배터리]</strong> 항목을 <strong>[제한 없음]</strong>으로 설정해 2분 주기 녹취 스윕 및 7일 재시도 워커를 유지합니다.</li>
                </ol>
            `
        },
        lg: {
            title: 'LG 스마트폰 통화 자동녹음 · 녹취 경로 · 절전 예외 셋팅 가이드',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. LG 기본 전화 통화 자동녹음 설정 (필수)</h4>
                <ol>
                    <li>기본 <strong>[전화]</strong> 앱 &rarr; 우측 상단 더보기 &rarr; <strong>[통화 설정]</strong> &rarr; <strong>[통화 녹음]</strong></li>
                    <li><strong>[모든 통화 자동 녹음]</strong>을 활성화합니다.</li>
                    <li>LG 기본 녹취 경로: <code>VoiceRecorder/my_sounds/call_rec</code>, <code>AudioRecorder/my_sounds/call_rec</code>, <code>Sounds/CallRecord</code></li>
                </ol>
                <h4>2. 권한 및 배터리 절전 예외 설정</h4>
                <ol>
                    <li><strong>[설정] &rarr; [앱 정보] &rarr; [데이텀투콜] &rarr; [권한]</strong>에서 전화 · 저장공간 · 마이크 허용</li>
                    <li><strong>[특별한 앱 액세스] &rarr; [다른 앱 위에 그리기]</strong> 및 Android 11+ <strong>[모든 파일 액세스]</strong> 허용</li>
                    <li><strong>[배터리] &rarr; [절전 모드 제외 앱]</strong>에 데이텀투콜 추가 및 Wi-Fi 절전 중 유지(항상) 설정</li>
                </ol>
            `
        },
        manager: {
            title: '지사장 · 관리자용 데이텀투콜 운영 매뉴얼',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 초기 운영 세팅 순서</h4>
                <ol>
                    <li><strong>[06. 부서 관리]</strong>에서 1차 TM팀 · 2차 클로징팀 조직을 구성합니다.</li>
                    <li><strong>[07. 직원 관리]</strong>에서 상담원 계정을 등록하고 5단계 권한, 담당 2차, 2차콜 ON/OFF를 지정합니다.</li>
                    <li><strong>[11. 환경설정]</strong>에서 할당갯수(3건), 유지시간(60분), 자동스킵/종료잠금(30초), 재배정 주기(3일)를 저장합니다.</li>
                </ol>
                <h4>2. DB 투입 · 실시간 관제 · 2차 균등 분배</h4>
                <ol>
                    <li><strong>[08. 자체 DB 관리]</strong>에서 새 캠페인을 등록(XLS/XLSX/CSV 최대 5,000행)하고 부재·전화돌림 재사용 옵션을 선택합니다.</li>
                    <li><strong>[01. 모니터링]</strong>에서 30초마다 갱신되는 상담원 상태와 11대 지표를 실시간 확인합니다.</li>
                    <li><strong>[04. 접수관리]</strong>에서 200 접수전환 건을 선택해 <strong>[선택 &rarr; 2차 콜 대기열 균등 분배]</strong>로 2차 상담원에게 라운드로빈 배정합니다.</li>
                    <li><strong>210 블랙고객</strong>은 즉시 <strong>[05. 블랙리스트]</strong>에 자동 등록되어 전 지사 발신에서 차단됩니다.</li>
                </ol>
            `
        }
    };

    function todayStr(offsetDays) {
        const d = new Date();
        if (offsetDays) d.setDate(d.getDate() + offsetDays);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function nowDateTimeStr() {
        const d = new Date();
        return `${todayStr(0)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function fmtNum(n) { return Number(n || 0).toLocaleString('ko-KR'); }
    function fmtSec(sec) {
        const s = Math.max(0, Math.floor(Number(sec || 0)));
        return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    }
    function maskPhone(p) {
        const d = String(p || '').replace(/\D/g, '');
        if (d.length === 11) return `${d.slice(0, 3)}-****-${d.slice(7)}`;
        if (d.length === 10) return `${d.slice(0, 3)}-***-${d.slice(6)}`;
        return '***-****-****';
    }

    function createEmptyState() {
        const ym = todayStr(0).slice(0, 7);
        return {
            branchName: '본사 지사',
            settings: {
                allocBatchSize: 3, holdMinutes: 60, autoSkipSec: 30, reassignDays: 3, minRecSec: 5,
                appLatestVersion: CFG.APK_VERSION || '1.0.0', appForceUpdate: false, branchSuspended: false,
                paidDbEnabled: false, paidBillingMode: '10sec', paidUnitPrice: 2500, dailyProgramFeePerPhone: 1100
            },
            departments: [],
            staff: [],
            campaigns: [],
            dialQueue: [],
            calls: [],
            blacklist: [],
            pointsLedger: [],
            loginLogs: [],
            calendarMonth: ym
        };
    }

    let state = loadState();
    let currentMenu = 'monitoring';
    let currentRecTab = 'all';
    let currentNoticeKey = 'apk';
    let selectedReceptions = new Set();
    let pendingUploadRows = null;
    let currentBlobUrl = '';
    let liveSyncOk = false;
    let lastSyncAt = '';
    let apkDownloadBusy = false;

    const dialer = {
        mode: 'auto', phase: 'idle', paused: false, currentLead: null,
        callStartMs: 0, callEndMs: 0, elapsedSec: 0, endLockLeft: 0,
        countdownTimer: null, callTimer: null, remindTimer: null, remindElapsedMin: 0,
        lastSavedCallId: null, statusText: '대기 중 — [통화시작]을 누르면 자동발신을 시작합니다.'
    };

    function getActiveGasUrl() {
        return (localStorage.getItem(KEY_GAS_OVERRIDE) || CFG.TOCALL_GAS_URL || '').trim();
    }

    function loadState() {
        try { localStorage.removeItem(KEY_STATE_LEGACY); } catch (_) {}
        try {
            const raw = localStorage.getItem(KEY_STATE);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.settings && Array.isArray(parsed.staff)) return Object.assign(createEmptyState(), parsed);
            }
        } catch (_) {}
        return createEmptyState();
    }

    function saveState() {
        try { localStorage.setItem(KEY_STATE, JSON.stringify(state)); } catch (_) {}
        updateBadges();
    }

    function getToCallUser() {
        const tcName = localStorage.getItem(KEY_USER) || '';
        const tcToken = localStorage.getItem(KEY_TOKEN) || '';
        if (tcName && tcToken) {
            return { authenticated: true, name: tcName, userId: localStorage.getItem(KEY_UID) || '', role: localStorage.getItem(KEY_ROLE) || '관리자', token: tcToken, source: 'tocall' };
        }
        if (CFG.ALLOW_DATUM_SSO) {
            // SSO 허용 시에만 상위 포털 로그인 세션을 읽기 전용으로 승계해 tocall_* 네임스페이스로 브리지
            const ssoName = localStorage.getItem('rion_logged_user') || '';
            if (ssoName) {
                return { authenticated: true, name: ssoName, userId: localStorage.getItem('datum_logged_id') || '', role: 'SSO 연동', token: '', source: 'sso' };
            }
            return { authenticated: true, name: '지사장 콘솔', userId: '', role: '운영모드', token: '', source: 'open' };
        }
        return { authenticated: false, name: '', userId: '', role: '', token: '', source: 'none' };
    }

    function updateBadges() {
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt('navBadgeOnline', `${state.staff.filter(s => !s.blocked && s.status !== '오프라인').length}명`);
        setTxt('navBadgeRec', String(state.calls.filter(c => c.hasRecording).length));
        setTxt('navBadge200', String(state.calls.filter(c => c.resultCode === '200').length));
        setTxt('navBadgeBlk', String(state.blacklist.length));

        const connEl = document.getElementById('tcConnBadge');
        if (connEl) {
            connEl.textContent = liveSyncOk ? `실서버 GAS 연동 (${lastSyncAt})` : (getActiveGasUrl() ? 'GAS 동기화 대기' : 'GAS 주소 미설정');
            connEl.className = liveSyncOk ? 'tc-tag tc-tag-dark' : 'tc-tag tc-tag-surface';
        }
        const u = getToCallUser();
        setTxt('tcUserBadge', u.name ? `${u.name} (${u.role})` : '미로그인');
        const portalLink = document.getElementById('tcParentPortalLink');
        if (portalLink) {
            if (!CFG.ALLOW_DATUM_SSO) portalLink.classList.add('hidden');
            else portalLink.setAttribute('href', CFG.PARENT_PORTAL_URL || '../index.html');
        }
    }

    // ── GAS 실서버 통신 엔진 (POST text/plain -> GAS 302 자동 리다이렉트 호환) ──
    async function callToCallGas(route, payload) {
        const url = getActiveGasUrl();
        if (!url) return null;
        const body = Object.assign({
            route,
            token: localStorage.getItem(KEY_TOKEN) || '',
            userId: localStorage.getItem(KEY_UID) || ''
        }, payload || {});
        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(body)
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return resp.json();
    }

    function normalizeBool(v) {
        if (v === true) return true;
        const s = String(v == null ? '' : v).trim().toLowerCase();
        return s === 'true' || s === 'on' || s === 'y' || s === 'yes' || s === '1' || s === '차단' || s === '유료';
    }

    function cleanVersionText(v, fallback) {
        const cleaned = String(v == null ? '' : v).replace(/\.apk$/i, '').replace(/^v/i, '').trim();
        return cleaned || String(fallback || CFG.APK_VERSION || '1.0.0');
    }

    async function hydrateFromLiveGas() {
        const url = getActiveGasUrl();
        if (!url) return false;
        try {
            const res = await callToCallGas('web/bootstrap', {});
            if (res && res.ok) {
                liveSyncOk = true;
                lastSyncAt = nowDateTimeStr().slice(11, 16);
                if (res.settings && typeof res.settings === 'object') {
                    const st = res.settings;
                    if (st.allocBatchSize != null) state.settings.allocBatchSize = Number(st.allocBatchSize) || 3;
                    if (st.holdMinutes != null) state.settings.holdMinutes = Number(st.holdMinutes) || 60;
                    if (st.autoSkipSec != null) state.settings.autoSkipSec = Number(st.autoSkipSec) || 30;
                    if (st.reassignDays != null) state.settings.reassignDays = Number(st.reassignDays) || 3;
                    if (st.minRecSec != null) state.settings.minRecSec = Number(st.minRecSec) || 5;
                    if (st.appLatestVersion) state.settings.appLatestVersion = cleanVersionText(st.appLatestVersion, CFG.APK_VERSION);
                    if (st.appForceUpdate != null) state.settings.appForceUpdate = normalizeBool(st.appForceUpdate);
                    if (st.branchSuspended != null) state.settings.branchSuspended = normalizeBool(st.branchSuspended);
                    if (st.paidDbEnabled != null) state.settings.paidDbEnabled = normalizeBool(st.paidDbEnabled);
                    if (st.paidBillingMode) state.settings.paidBillingMode = String(st.paidBillingMode);
                    if (st.paidUnitPrice != null) state.settings.paidUnitPrice = Number(st.paidUnitPrice) || 2500;
                    if (st.dailyProgramFeePerPhone != null) state.settings.dailyProgramFeePerPhone = Number(st.dailyProgramFeePerPhone) || 1100;
                }

                // 실서버 데이텀투콜_통합DB(12탭) 전체 정직 동기화 (0건이면 빈 상태 유지)
                if (Array.isArray(res.departments)) {
                    state.departments = res.departments.map(d => ({
                        id: String(d['부서ID'] || ''),
                        name: String(d['부서명'] || ''),
                        manager: String(d['책임자'] || ''),
                        active: String(d['상태'] || '운영중') !== '중지',
                        note: String(d['비고'] || '')
                    })).filter(d => d.name);
                }

                const recMap = {};
                if (Array.isArray(res.receptions)) {
                    res.receptions.forEach(rc => {
                        const cid = String(rc['콜ID'] || '').trim();
                        if (cid) recMap[cid] = rc;
                    });
                }

                if (Array.isArray(res.calls)) {
                    state.calls = res.calls.map(c => {
                        const cid = String(c['콜ID'] || '').trim();
                        const rc = recMap[cid] || {};
                        const recFileId = String(c['녹취파일ID'] || '').trim();
                        const recFileName = String(c['녹취파일명'] || '').trim();
                        return {
                            callId: cid,
                            receptionId: String(rc['접수ID'] || ''),
                            calledAt: String(c['통화일시'] || ''),
                            branch: String(c['지사명'] || state.branchName),
                            campaignName: String(c['캠페인명'] || ''),
                            agent: String(c['담당자'] || ''),
                            stage: String(c['구분'] || '1차'),
                            dialType: String(c['발신방식'] || '자동'),
                            customerName: String(c['고객명'] || ''),
                            phone: String(c['전화번호'] || ''),
                            resultCode: String(c['결과코드'] || ''),
                            resultLabel: String(c['결과명'] || ''),
                            durationSec: Number(c['통화초'] || 0) || 0,
                            isPaid: normalizeBool(c['유료여부']),
                            hasRecording: Boolean(recFileId || recFileName),
                            recFileId,
                            recFileName,
                            secondOwner: String(rc['담당2차'] || ''),
                            secondStatus: String(rc['2차상태'] || (String(c['결과코드'] || '') === '200' ? '대기' : '')),
                            reserveAt: String(rc['예약일시'] || ''),
                            memo: String(rc['상담메모'] || '')
                        };
                    }).filter(c => c.callId).reverse();
                }

                if (Array.isArray(res.campaigns)) {
                    state.campaigns = res.campaigns.map(cp => ({
                        id: String(cp['캠페인ID'] || ''),
                        name: String(cp['캠페인명'] || ''),
                        dept: String(cp['부서명'] || ''),
                        regDate: String(cp['등록일'] || ''),
                        fileName: String(cp['파일명'] || ''),
                        totalRows: Number(cp['총건수'] || 0) || 0,
                        dialedRows: Number(cp['발신완료'] || 0) || 0,
                        absentRows: Number(cp['부재수'] || 0) || 0,
                        forwardRows: Number(cp['돌림수'] || 0) || 0,
                        status: String(cp['상태'] || '활성'),
                        reuseAbsent: normalizeBool(cp['부재재사용']),
                        reuseForward: normalizeBool(cp['돌림재사용']),
                        isPaid: normalizeBool(cp['유료여부'])
                    })).filter(cp => cp.id || cp.name);
                }

                if (Array.isArray(res.staff)) {
                    const today = todayStr(0);
                    state.staff = res.staff.map(s => {
                        const name = String(s['성명'] || '').trim();
                        const todayAgentCalls = state.calls.filter(c => c.agent === name && String(c.calledAt || '').startsWith(today));
                        return {
                            id: String(s['직원ID'] || ''),
                            userId: String(s['아이디'] || ''),
                            name,
                            dept: String(s['부서명'] || ''),
                            role: String(s['권한등급'] || '1차상담원'),
                            secondOwner: String(s['담당2차'] || '-'),
                            secondCallOn: normalizeBool(s['2차콜ON']),
                            callerNo: String(s['발신번호'] || '-'),
                            deviceModel: String(s['단말모델'] || '미등록'),
                            appVersion: cleanVersionText(s['앱버전'], CFG.APK_VERSION),
                            status: String(s['실시간상태'] || '오프라인'),
                            blocked: normalizeBool(s['차단여부']),
                            todayCalls: todayAgentCalls.length,
                            todayConnect: todayAgentCalls.filter(c => c.durationSec >= 5).length,
                            today200: todayAgentCalls.filter(c => c.resultCode === '200').length,
                            todayTalkSec: todayAgentCalls.reduce((a, c) => a + (Number(c.durationSec) || 0), 0)
                        };
                    }).filter(s => s.userId || s.name);
                }

                if (Array.isArray(res.blacklist)) {
                    state.blacklist = res.blacklist.map(b => ({
                        id: String(b['블랙ID'] || ''),
                        phone: String(b['전화번호'] || ''),
                        reason: String(b['차단사유'] || ''),
                        source: String(b['등록경로'] || ''),
                        regBy: String(b['등록자'] || ''),
                        regAt: String(b['등록일시'] || '')
                    })).filter(b => b.phone);
                }

                if (Array.isArray(res.pointsLedger)) {
                    state.pointsLedger = res.pointsLedger.map(pt => ({
                        id: String(pt['원장ID'] || ''),
                        date: String(pt['일시'] || ''),
                        type: String(pt['유형'] || ''),
                        category: String(pt['항목'] || ''),
                        amount: Number(pt['변동포인트'] || 0) || 0,
                        balance: Number(pt['거래후잔액'] || 0) || 0,
                        note: String(pt['비고'] || '')
                    })).filter(pt => pt.id || pt.date);
                }

                if (Array.isArray(res.loginLogs)) {
                    state.loginLogs = res.loginLogs.map(lg => ({
                        at: String(lg['접속일시'] || ''),
                        userId: String(lg['아이디'] || ''),
                        name: String(lg['성명'] || ''),
                        channel: String(lg['채널'] || ''),
                        device: String(lg['단말정보'] || ''),
                        appVer: cleanVersionText(lg['앱버전'], '-'),
                        ip: String(lg['IP'] || ''),
                        result: String(lg['결과'] || '')
                    })).filter(lg => lg.at || lg.userId).reverse();
                }

                saveState();
                renderCurrent();
                return true;
            }
        } catch (_) {
            liveSyncOk = false;
            updateBadges();
        }
        return false;
    }

    // ── 자체 로그인 게이트 (ALLOW_DATUM_SSO: false 시 필수) ──
    function openLoginGate() {
        const closeBtn = document.getElementById('tcLoginCloseBtn');
        const u = getToCallUser();
        if (closeBtn) closeBtn.classList.toggle('hidden', !CFG.ALLOW_DATUM_SSO && !u.authenticated);
        const err = document.getElementById('tcLoginError');
        if (err) { err.textContent = ''; err.classList.add('hidden'); }
        openModal('tcLoginGate');
    }

    async function submitStandaloneLogin(ev) {
        ev.preventDefault();
        const username = document.getElementById('tcLoginId').value.trim();
        const password = document.getElementById('tcLoginPw').value.trim();
        const errEl = document.getElementById('tcLoginError');
        const btn = document.getElementById('tcLoginSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const res = await callToCallGas('auth/login_v2', { username, password, deviceModel: 'WebConsole', appVersion: CFG.APK_VERSION });
            if (res && res.ok) {
                localStorage.setItem(KEY_TOKEN, res.token || '');
                localStorage.setItem(KEY_UID, res.userId || username);
                localStorage.setItem(KEY_USER, res.name || username);
                localStorage.setItem(KEY_ROLE, res.role || '관리자');
                closeModal('tcLoginGate');
                updateBadges();
                hydrateFromLiveGas();
            } else {
                if (errEl) {
                    errEl.textContent = (res && res.error) ? res.error : '로그인에 실패했습니다.';
                    errEl.classList.remove('hidden');
                }
            }
        } catch (err) {
            if (errEl) {
                errEl.textContent = '서버 통신 오류: ' + err.message;
                errEl.classList.remove('hidden');
            }
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    // ── 비공개 녹취 Blob URL 스트리밍 ──
    async function openRecordingPlayer(callId) {
        const rec = state.calls.find(c => c.callId === callId);
        if (!rec) return;
        const modal = document.getElementById('tcAudioModal');
        const meta = document.getElementById('tcAudioMeta');
        const player = document.getElementById('tcAudioPlayer');
        if (!modal || !player) return;
        if (currentBlobUrl) { try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {} currentBlobUrl = ''; }
        player.pause();
        player.removeAttribute('src');
        player.load();
        meta.textContent = `${rec.calledAt} · ${rec.agent}(${rec.stage}/${rec.dialType}) · ${rec.customerName} (${rec.phone}) · ${rec.recFileName || '녹취'}`;
        modal.classList.remove('hidden');

        if (!getActiveGasUrl() || !rec.recFileId) {
            meta.textContent += ' — 서버에 등록된 녹취 파일 ID가 없습니다.';
            return;
        }
        try {
            const res = await callToCallGas('recording/stream', { fileId: rec.recFileId, callId: rec.callId });
            if (res && res.success && res.base64) {
                const bin = atob(String(res.base64).replace(/\s+/g, '')), arr = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                currentBlobUrl = URL.createObjectURL(new Blob([arr], { type: res.mimeType || 'audio/mp4' }));
                player.src = currentBlobUrl;
                return;
            }
            meta.textContent += ` — 녹취 불러오기 실패(${(res && res.error) ? res.error : '응답 없음'})`;
        } catch (err) {
            meta.textContent += ` — 서버 스트리밍 오류(${err && err.message ? err.message : '통신 실패'})`;
        }
    }

    function closeAudioModal() {
        const player = document.getElementById('tcAudioPlayer');
        if (player) { player.pause(); player.removeAttribute('src'); player.load(); }
        if (currentBlobUrl) { try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {} currentBlobUrl = ''; }
        closeModal('tcAudioModal');
    }

    function closeModal(id) { const el = document.getElementById(id); if (el) el.classList.add('hidden'); }
    function openModal(id) { const el = document.getElementById(id); if (el) el.classList.remove('hidden'); }

    function exportRowsExcel(fileBase, sheetName, headers, rows) {
        if (typeof global.XLSX !== 'undefined') {
            const wb = global.XLSX.utils.book_new();
            const ws = global.XLSX.utils.aoa_to_sheet([headers, ...rows]);
            global.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
            global.XLSX.writeFile(wb, `${fileBase}_${todayStr(0)}.xlsx`);
            return;
        }
        const csvLines = [headers, ...rows].map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(','));
        const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `${fileBase}_${todayStr(0)}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function pageHeaderHtml(menuKey, extraToolbarHtml) {
        const m = MENU_META[menuKey] || { title: menuKey, desc: '' };
        return `<div class="tc-page-head"><div><h1 class="tc-page-title">${esc(m.title)}</h1><p class="tc-page-desc">${esc(m.desc)}</p></div><div class="tc-toolbar">${extraToolbarHtml || ''}</div></div>`;
    }

    function getCurrentPoints() {
        return state.pointsLedger.length ? state.pointsLedger[state.pointsLedger.length - 1].balance : 0;
    }

    function renderMonitoring() {
        const today = todayStr(0);
        const todayCallsList = state.calls.filter(c => String(c.calledAt || '').startsWith(today));
        const totalCalls = todayCallsList.length;
        const totalConnect = todayCallsList.filter(c => Number(c.durationSec || 0) >= 5).length;
        const total200 = todayCallsList.filter(c => c.resultCode === '200').length;
        const totalTalkSec = todayCallsList.reduce((a, c) => a + (Number(c.durationSec) || 0), 0);
        const connectRate = totalCalls ? ((totalConnect / totalCalls) * 100).toFixed(1) : '0.0';
        const convRate = totalConnect ? ((total200 / totalConnect) * 100).toFixed(1) : '0.0';
        const avgTalkSec = totalConnect ? Math.round(totalTalkSec / totalConnect) : 0;
        const activeAgents = state.staff.filter(s => !s.blocked && s.status !== '오프라인').length;
        const callingNow = state.staff.filter(s => s.status === '통화중').length;
        const pending2nd = state.calls.filter(c => c.resultCode === '200' && c.secondStatus === '대기').length;
        const approved2nd = state.calls.filter(c => c.secondStatus === 'DB승인').length;
        const remainQueue = state.dialQueue.length + state.campaigns.reduce((a, c) => a + Math.max(0, c.totalRows - c.dialedRows), 0);
        const paidCalls = state.calls.filter(c => c.isPaid).length;
        const freeCalls = state.calls.filter(c => !c.isPaid).length;
        const totalRatioCalls = paidCalls + freeCalls;
        const paidPct = totalRatioCalls ? Math.round((paidCalls / totalRatioCalls) * 100) : 0;
        const freePct = totalRatioCalls ? (100 - paidPct) : 0;
        const maxAgentCalls = Math.max(1, ...state.staff.map(s => s.todayCalls || 0));

        const kpis = [
            { label: '당일 총 발신', val: `${fmtNum(totalCalls)}건`, sub: '1차·2차 합산', dark: true },
            { label: '총 연결 건수', val: `${fmtNum(totalConnect)}건`, sub: `연결률 ${connectRate}%` },
            { label: '200 접수전환', val: `${fmtNum(total200)}건`, sub: `전환율 ${convRate}%` },
            { label: '평균 통화시간', val: fmtSec(avgTalkSec), sub: `누적 ${fmtSec(totalTalkSec)}` },
            { label: '접속 상담원', val: `${activeAgents}명`, sub: `전체 ${state.staff.length}명 중` },
            { label: '현재 통화중', val: `${callingNow}명`, sub: '실시간 회선 점유' },
            { label: '2차 분배 대기', val: `${pending2nd}건`, sub: '접수관리 이관 대기' },
            { label: '2차 DB 승인', val: `${approved2nd}건`, sub: '최종 클로징 확정' },
            { label: '잔여 발신 대기 DB', val: `${fmtNum(remainQueue)}건`, sub: '활성 캠페인 합계' },
            { label: '자동 차단 블랙리스트', val: `${state.blacklist.length}건`, sub: '210·수동 통합' },
            { label: '보유 운영 포인트', val: `${fmtNum(getCurrentPoints())}P`, sub: '1P = 1원 정산' }
        ];

        const agentCardsHtml = state.staff.length
            ? `<div class="tc-agent-grid">${state.staff.map(s => `
                    <div class="tc-agent-card ${s.status === '통화중' ? 'state-calling' : ''}">
                        <div class="tc-agent-top"><div><strong style="font-size:13.5px;">${esc(s.name)}</strong><span style="font-size:11px; color:#888888; margin-left:4px;">${esc(s.role)}</span></div><span class="tc-status-pill ${s.blocked ? 'is-danger' : (s.status === '통화중' ? 'is-solid' : '')}">${esc(s.blocked ? '차단' : s.status)}</span></div>
                        <div style="font-size:11.5px; color:#666666;">${esc(s.dept || '미배정')}</div>
                        <div class="tnum" style="display:flex; justify-content:space-between; font-size:11.5px; padding-top:6px; border-top:1px solid #E5E5E5;"><span>발신 ${s.todayCalls || 0}</span><span>연결 ${s.todayConnect || 0}</span><strong>접수 ${s.today200 || 0}</strong></div>
                        <div class="tnum" style="font-size:11px; color:#888888;">${esc(s.callerNo)} · ${esc(s.deviceModel)} (v${esc(cleanVersionText(s.appVersion, CFG.APK_VERSION))})</div>
                    </div>`).join('')}</div>`
            : `<div class="tc-panel-surface" style="text-align:center; padding:28px; font-size:12.5px; color:#888888;">등록된 내역이 없습니다. [07. 직원 관리]에서 상담원을 등록해 주세요.</div>`;

        const ratioBarHtml = totalRatioCalls
            ? `<div class="tc-ratio-bar"><div class="tc-ratio-seg-dark" style="width:${freePct}%;">자체 ${freePct}% (${fmtNum(freeCalls)})</div><div class="tc-ratio-seg-light" style="width:${paidPct}%;">유료 ${paidPct}% (${fmtNum(paidCalls)})</div></div>`
            : `<div class="tc-panel-surface" style="text-align:center; padding:14px; font-size:12px; color:#888888;">등록된 내역이 없습니다. (자체 0건 · 유료 0건)</div>`;

        const agentBarsHtml = state.staff.length
            ? `<div>${state.staff.map(s => `<div class="tc-bar-row"><span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(s.name)}</span><div class="tc-bar-track"><div class="tc-bar-fill" style="width:${Math.round(((s.todayCalls || 0) / maxAgentCalls) * 100)}%;"></div></div><span class="tnum" style="text-align:right; font-weight:600;">${s.todayCalls || 0}콜 (${s.today200 || 0})</span></div>`).join('')}</div>`
            : `<div style="padding:24px; text-align:center; font-size:12.5px; color:#888888;">등록된 내역이 없습니다.</div>`;

        return `
            ${pageHeaderHtml('monitoring', `
                <span class="tc-tag tc-tag-surface tnum" id="tcMonClock">30초 자동 갱신 · ${nowDateTimeStr().slice(11)}</span>
                <button type="button" onclick="ToCallApp.syncLiveNow()" class="tc-btn tc-btn-secondary tc-btn-xs">GAS 동기화</button>
                <button type="button" onclick="ToCallApp.selectMenu('own_db')" class="tc-btn tc-btn-xs">웹 다이얼러</button>
            `)}
            <div class="tc-kpi-grid">${kpis.map(k => `<div class="tc-kpi-card ${k.dark ? 'is-dark' : ''}"><span class="tc-kpi-label">${esc(k.label)}</span><strong class="tc-kpi-val">${esc(k.val)}</strong><span class="tc-kpi-sub">${esc(k.sub)}</span></div>`).join('')}</div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">상담원 실시간 상태 카드</h2><span class="tnum" style="font-size:12px; color:#666666;">지점 상태: ${state.settings.branchSuspended ? '중지됨' : '정상 가동중'} · 배치 ${state.settings.allocBatchSize}건</span></div>
                ${agentCardsHtml}
            </div>
            <div class="tc-grid-2">
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">자체 무료 DB vs 유료 DB 비중</h2><span class="tnum" style="font-size:12px; color:#666666;">유료 ${paidPct}% · 자체 ${freePct}%</span></div>
                    ${ratioBarHtml}
                    <p style="margin:12px 0 0; font-size:12px; color:#666666;">유료 DB 과금 스위치: <strong style="color:#111111;">${state.settings.paidDbEnabled ? 'ON (유료 DB 공급중)' : 'OFF (자체 무료 DB 전용)'}</strong></p>
                </div>
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">상담원별 당일 콜 차트 (괄호: 200 접수)</h2><span style="font-size:11.5px; color:#888888;">실시간 누적</span></div>
                    ${agentBarsHtml}
                </div>
            </div>`;
    }

    function renderStats() {
        const groupBy = (document.getElementById('statGroupSel') || {}).value || 'agent';
        const map = {};
        state.calls.forEach(c => {
            const key = groupBy === 'branch' ? (c.branch || state.branchName) : (groupBy === 'campaign' ? (c.campaignName || '미분류') : (c.agent || '미지정'));
            if (!map[key]) map[key] = { key, total: 0, c200: 0, c201: 0, c202: 0, c203: 0, c204: 0, c205: 0, c206: 0, c210: 0, s2Wait: 0, s2Prom: 0, s2Appr: 0, s2Rej: 0 };
            const g = map[key]; g.total++;
            if (g['c' + c.resultCode] !== undefined) g['c' + c.resultCode]++;
            if (c.secondStatus === '대기') g.s2Wait++;
            if (c.secondStatus === '약속확정') g.s2Prom++;
            if (c.secondStatus === 'DB승인') g.s2Appr++;
            if (c.secondStatus === 'DB반려') g.s2Rej++;
        });
        const rows = Object.values(map);
        return `
            ${pageHeaderHtml('stats', `
                <select id="statGroupSel" onchange="ToCallApp.renderCurrent()" class="tc-select" style="width:150px; min-height:34px;">
                    <option value="agent" ${groupBy === 'agent' ? 'selected' : ''}>담당자별 집계</option>
                    <option value="campaign" ${groupBy === 'campaign' ? 'selected' : ''}>캠페인별 집계</option>
                    <option value="branch" ${groupBy === 'branch' ? 'selected' : ''}>지사별 집계</option>
                </select>
                <button type="button" onclick="ToCallApp.exportStatsExcel()" class="tc-btn tc-btn-xs">통계 엑셀 다운로드</button>
            `)}
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:960px;">
                <thead><tr><th>구분</th><th class="num">총 콜</th><th class="num">200 접수</th><th class="num">201 거절</th><th class="num">202 부재</th><th class="num">203 돌림</th><th class="num">204 타인</th><th class="num">205 결번</th><th class="num">206 예약</th><th class="num">210 블랙</th><th class="num">2차 대기</th><th class="num">약속확정</th><th class="num">DB승인</th><th class="num">DB반려</th></tr></thead>
                <tbody>${rows.length ? rows.map(r => `<tr><td style="font-weight:600;">${esc(r.key)}</td><td class="num tnum" style="font-weight:700;">${r.total}</td><td class="num tnum" style="font-weight:700;">${r.c200}</td><td class="num tnum">${r.c201}</td><td class="num tnum">${r.c202}</td><td class="num tnum">${r.c203}</td><td class="num tnum">${r.c204}</td><td class="num tnum">${r.c205}</td><td class="num tnum">${r.c206}</td><td class="num tnum" style="color:#9B1C1C;">${r.c210}</td><td class="num tnum">${r.s2Wait}</td><td class="num tnum">${r.s2Prom}</td><td class="num tnum" style="font-weight:700;">${r.s2Appr}</td><td class="num tnum" style="color:#9B1C1C;">${r.s2Rej}</td></tr>`).join('') : `<tr><td colspan="14" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderRecordings() {
        const list = state.calls.filter(c => {
            if (!c.hasRecording) return false;
            if (currentRecTab === '1st') return c.stage === '1차';
            if (currentRecTab === '2nd') return c.stage === '2차';
            if (currentRecTab === 'auto') return c.dialType === '자동';
            if (currentRecTab === 'manual') return c.dialType === '수동';
            return true;
        });
        const tabs = [{ k: 'all', label: '전체 녹취' }, { k: '1st', label: '1차 상담' }, { k: '2nd', label: '2차 상담' }, { k: 'auto', label: '자동발신' }, { k: 'manual', label: '수동발신' }];
        return `
            ${pageHeaderHtml('recordings', `<span class="tc-tag tc-tag-surface tnum">비공개 Blob URL · ${list.length}건</span>`)}
            <div class="tc-tabs">${tabs.map(t => `<button type="button" class="tc-tab ${currentRecTab === t.k ? 'is-active' : ''}" onclick="ToCallApp.setRecTab('${t.k}')">${t.label}</button>`).join('')}</div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:860px;">
                <thead><tr><th>통화일시</th><th>구분</th><th>담당자</th><th>고객명</th><th>전화번호</th><th>결과</th><th class="num">통화시간</th><th>녹취 파일명</th><th class="center">청취</th></tr></thead>
                <tbody>${list.length ? list.map(c => `<tr><td class="tnum">${esc(c.calledAt)}</td><td><span class="tc-tag tc-tag-surface">${esc(c.stage)} · ${esc(c.dialType)}</span></td><td style="font-weight:600;">${esc(c.agent)}</td><td>${esc(c.customerName)}</td><td class="tnum">${esc(c.phone)}</td><td>${esc(c.resultCode)} ${esc(c.resultLabel)}</td><td class="num tnum">${fmtSec(c.durationSec)}</td><td class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.recFileName)}</td><td class="center"><button type="button" onclick="ToCallApp.openRecordingPlayer('${esc(c.callId)}')" class="tc-btn tc-btn-outline tc-btn-xs">Blob 청취</button></td></tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderReceptions() {
        const list = state.calls.filter(c => c.resultCode === '200');
        const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
        return `
            ${pageHeaderHtml('receptions', `
                <span class="tc-tag tc-tag-surface tnum">2차콜 ON 상담원 ${secondAgents.length}명</span>
                <button type="button" onclick="ToCallApp.distributeSelectedTo2nd()" class="tc-btn tc-btn-xs">선택 &rarr; 2차 콜 대기열 균등 분배</button>
            `)}
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:960px;">
                <thead><tr><th class="center" style="width:40px;">선택</th><th>접수일시</th><th>1차 담당자</th><th>고객명 · 연락처</th><th>담당 2차</th><th>예약일시</th><th>상담 메모</th><th class="center">2차 상태</th><th class="center">승인/반려</th></tr></thead>
                <tbody>${list.length ? list.map(c => `<tr>
                    <td class="center"><input type="checkbox" ${selectedReceptions.has(c.callId) ? 'checked' : ''} onchange="ToCallApp.toggleRecSelect('${esc(c.callId)}', this.checked)" style="width:15px; height:15px; accent-color:#111111;"></td>
                    <td class="tnum">${esc(c.calledAt)}</td><td style="font-weight:600;">${esc(c.agent)}</td>
                    <td><strong>${esc(c.customerName)}</strong><br><span class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.phone)}</span></td>
                    <td style="font-weight:600;">${esc(c.secondOwner || '미배정')}</td>
                    <td><input type="text" value="${esc(c.reserveAt || '')}" placeholder="YYYY-MM-DD HH:MM" onchange="ToCallApp.updateReceptionField('${esc(c.callId)}', 'reserveAt', this.value)" class="tc-input tnum" style="min-height:32px; padding:4px 8px; font-size:11.5px; width:136px;"></td>
                    <td><input type="text" value="${esc(c.memo || '')}" placeholder="상담 메모" onchange="ToCallApp.updateReceptionField('${esc(c.callId)}', 'memo', this.value)" class="tc-input" style="min-height:32px; padding:4px 8px; font-size:11.5px; min-width:160px;"></td>
                    <td class="center"><span class="tc-status-pill ${c.secondStatus === 'DB승인' ? 'is-solid' : (c.secondStatus === 'DB반려' ? 'is-danger' : '')}">${esc(c.secondStatus || '대기')}</span></td>
                    <td class="center" style="white-space:nowrap;">
                        <button type="button" onclick="ToCallApp.setReceptionDecision('${esc(c.callId)}', 'DB승인')" class="tc-btn tc-btn-xs" style="min-height:30px; padding:0 9px;">DB승인</button>
                        <button type="button" onclick="ToCallApp.setReceptionDecision('${esc(c.callId)}', 'DB반려')" class="tc-btn tc-btn-danger tc-btn-xs" style="min-height:30px; padding:0 9px;">DB반려</button>
                    </td>
                </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderBlacklist() {
        return `
            ${pageHeaderHtml('blacklist', `
                <label class="tc-btn tc-btn-secondary tc-btn-xs" style="cursor:pointer;">엑셀 일괄 등록<input type="file" accept=".xls,.xlsx,.csv" onchange="ToCallApp.importBlacklistFile(this.files[0]); this.value='';" class="hidden"></label>
                <button type="button" onclick="ToCallApp.exportBlacklistExcel()" class="tc-btn tc-btn-xs">블랙리스트 다운로드</button>
            `)}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">단건 블랙리스트 등록 (GAS 원장 동기화)</h2></div>
                <form onsubmit="ToCallApp.addBlacklistSingle(event)" style="display:grid; grid-template-columns:220px 1fr 140px; gap:10px;">
                    <input type="tel" id="blkPhoneInput" required placeholder="010-0000-0000" class="tc-input tc-phone">
                    <input type="text" id="blkReasonInput" required placeholder="차단 사유 입력" class="tc-input">
                    <button type="submit" class="tc-btn">즉시 차단 등록</button>
                </form>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>차단 번호</th><th>등록 사유</th><th>등록 경로</th><th>등록자</th><th>등록일시</th><th class="center">해제</th></tr></thead>
                <tbody>${state.blacklist.length ? state.blacklist.map(b => `<tr><td class="tnum" style="font-weight:700;">${esc(b.phone)}</td><td>${esc(b.reason)}</td><td><span class="tc-tag tc-tag-surface">${esc(b.source)}</span></td><td>${esc(b.regBy)}</td><td class="tnum">${esc(b.regAt)}</td><td class="center"><button type="button" onclick="ToCallApp.removeBlacklist('${esc(b.id)}')" class="tc-btn tc-btn-danger tc-btn-xs">삭제</button></td></tr>`).join('') : `<tr><td colspan="6" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderDepartments() {
        return `
            ${pageHeaderHtml('departments', '')}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">신규 부서 추가</h2></div>
                <form onsubmit="ToCallApp.addDepartment(event)" style="display:grid; grid-template-columns:1fr 180px 1fr 130px; gap:10px;">
                    <input type="text" id="deptNameInput" required placeholder="부서명 (예: 충청 1차 TM팀)" class="tc-input">
                    <input type="text" id="deptMgrInput" required placeholder="책임자 성명" class="tc-input">
                    <input type="text" id="deptNoteInput" placeholder="운영 메모" class="tc-input">
                    <button type="submit" class="tc-btn">부서 등록</button>
                </form>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>부서 코드</th><th>부서명</th><th>책임자</th><th class="num">소속 인원</th><th>비고</th><th class="center">상태</th><th class="center">관리</th></tr></thead>
                <tbody>${state.departments.length ? state.departments.map(d => `<tr><td class="tnum">${esc(d.id)}</td><td style="font-weight:700;">${esc(d.name)}</td><td>${esc(d.manager)}</td><td class="num tnum">${state.staff.filter(s => s.dept === d.name).length}명</td><td>${esc(d.note)}</td><td class="center"><span class="tc-status-pill ${d.active ? 'is-solid' : ''}">${d.active ? '운영중' : '중지'}</span></td><td class="center"><button type="button" onclick="ToCallApp.toggleDept('${esc(d.id)}')" class="tc-btn tc-btn-secondary tc-btn-xs">${d.active ? '중지' : '활성화'}</button></td></tr>`).join('') : `<tr><td colspan="7" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderStaff() {
        return `
            ${pageHeaderHtml('staff', `<button type="button" onclick="ToCallApp.openStaffModal()" class="tc-btn tc-btn-xs">+ 직원 계정 등록</button>`)}
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:980px;">
                <thead><tr><th>아이디 · 성명</th><th>소속 부서</th><th>권한 (5단계)</th><th>담당 2차</th><th class="center">2차콜</th><th>발신번호</th><th>단말모델 · 앱버전</th><th class="center">차단</th><th class="center">수정</th></tr></thead>
                <tbody>${state.staff.length ? state.staff.map(s => `<tr>
                    <td><strong>${esc(s.name)}</strong><br><span class="tnum" style="font-size:11px; color:#888888;">${esc(s.userId)}</span></td>
                    <td>${esc(s.dept)}</td><td><span class="tc-tag tc-tag-surface">${esc(s.role)}</span></td><td>${esc(s.secondOwner || '-')}</td>
                    <td class="center"><button type="button" onclick="ToCallApp.toggleStaffField('${esc(s.id)}', 'secondCallOn')" class="tc-status-pill ${s.secondCallOn ? 'is-solid' : ''}" style="cursor:pointer;">${s.secondCallOn ? 'ON' : 'OFF'}</button></td>
                    <td class="tnum">${esc(s.callerNo)}</td><td class="tnum" style="font-size:12px;">${esc(s.deviceModel)} · v${esc(cleanVersionText(s.appVersion, CFG.APK_VERSION))}</td>
                    <td class="center"><button type="button" onclick="ToCallApp.toggleStaffField('${esc(s.id)}', 'blocked')" class="tc-btn ${s.blocked ? 'tc-btn-danger' : 'tc-btn-secondary'} tc-btn-xs">${s.blocked ? '차단중' : '정상'}</button></td>
                    <td class="center"><button type="button" onclick="ToCallApp.openStaffModal('${esc(s.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">설정</button></td>
                </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderOwnDb() {
        const ym = state.calendarMonth || todayStr(0).slice(0, 7);
        const [yr, mo] = ym.split('-').map(Number);
        const startWeekday = new Date(yr, mo - 1, 1).getDay();
        const daysInMonth = new Date(yr, mo, 0).getDate();
        const dayCells = [];
        for (let i = 0; i < startWeekday; i++) dayCells.push('<div class="tc-cal-cell is-muted"></div>');
        for (let d = 1; d <= daysInMonth; d++) {
            const ds = `${ym}-${String(d).padStart(2, '0')}`;
            const cmps = state.campaigns.filter(c => c.regDate === ds);
            dayCells.push(`<div class="tc-cal-cell"><span class="tc-cal-day">${d}</span>${cmps.map(c => `<div class="tc-cal-item" title="${esc(c.name)}">${esc(c.name)} (${c.totalRows})</div>`).join('')}</div>`);
        }

        const lead = dialer.currentLead;
        const maskedPhone = lead && lead.isPaid && dialer.phase === 'idle' ? maskPhone(lead.phone) : (lead ? lead.phone : '대기 DB 없음');
        const canHangup = dialer.phase === 'calling' && dialer.endLockLeft <= 0;
        const canSaveResult = dialer.phase === 'after_call';

        return `
            ${pageHeaderHtml('own_db', `
                <button type="button" onclick="ToCallApp.shiftMonth(-1)" class="tc-btn tc-btn-secondary tc-btn-xs">&larr; 이전달</button>
                <span class="tc-tag tnum">${esc(ym)}</span>
                <button type="button" onclick="ToCallApp.shiftMonth(1)" class="tc-btn tc-btn-secondary tc-btn-xs">다음달 &rarr;</button>
                <button type="button" onclick="ToCallApp.openCampaignModal()" class="tc-btn tc-btn-xs">+ 새 캠페인 등록</button>
            `)}
            <div class="tc-dialer-shell">
                <div class="tc-dialer-phone">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <strong style="font-size:13.5px;">웹 테스트 다이얼러</strong>
                        <div style="display:flex; gap:4px;">
                            <button type="button" onclick="ToCallApp.setDialerMode('auto')" class="tc-btn ${dialer.mode === 'auto' ? '' : 'tc-btn-secondary'} tc-btn-xs">자동발신</button>
                            <button type="button" onclick="ToCallApp.setDialerMode('manual')" class="tc-btn ${dialer.mode === 'manual' ? '' : 'tc-btn-secondary'} tc-btn-xs">수동발신</button>
                        </div>
                    </div>
                    <div class="tc-dialer-screen">
                        <div style="display:flex; justify-content:space-between; font-size:11.5px; color:#666666;">
                            <span>${lead ? esc(lead.campaignName) : '발신 대기열'}</span>
                            <span class="tnum">${lead && lead.isPaid ? '유료 DB' : '자체 DB'} · 잔여 ${state.dialQueue.length}건</span>
                        </div>
                        <div class="tc-dialer-number">${esc(maskedPhone)}</div>
                        ${dialer.mode === 'manual'
                            ? `<input type="tel" id="tcManualPhoneInput" placeholder="직접 발신 번호 입력 (010-...)" class="tc-input tc-phone" style="min-height:36px;">`
                            : `<div style="font-size:12px; color:#333333;">${lead ? `<strong>${esc(lead.isPaid && dialer.phase === 'idle' ? lead.name[0] + '**' : lead.name)}</strong> (${esc(lead.gender)} · ${lead.age}세) · ${esc(lead.address)}` : '하단 [통화시작]을 눌러 대기열에서 배정받으세요.'}</div>`
                        }
                        <div class="tnum" style="display:flex; justify-content:space-between; font-size:12px; padding-top:8px; border-top:1px solid #E5E5E5;">
                            <span>발신 경과 ${fmtSec(dialer.elapsedSec)}</span>
                            <span>${dialer.phase === 'calling' && dialer.endLockLeft > 0 ? `종료 잠금 ${dialer.endLockLeft}초` : esc(dialer.phase === 'calling' ? '통화중' : (dialer.phase === 'after_call' ? '결과 입력 대기' : '대기'))}</span>
                        </div>
                    </div>
                    <div style="font-size:11.5px; color:#555555; background:#FFFFFF; border:1px solid #E5E5E5; padding:8px 10px;">${esc(dialer.statusText)}</div>
                    <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
                        <button type="button" onclick="ToCallApp.dialerStart()" ${dialer.phase === 'calling' || dialer.phase === 'after_call' ? 'disabled' : ''} class="tc-btn tc-btn-xs">통화시작</button>
                        <button type="button" onclick="ToCallApp.dialerTogglePause()" class="tc-btn tc-btn-secondary tc-btn-xs">${dialer.paused ? '다시시작' : '일시정지'}</button>
                        <button type="button" onclick="ToCallApp.dialerEnd()" ${!canHangup ? 'disabled' : ''} class="tc-btn tc-btn-danger tc-btn-xs">${dialer.phase === 'calling' && dialer.endLockLeft > 0 ? `잠금(${dialer.endLockLeft}s)` : '통화종료'}</button>
                    </div>
                </div>
                <div style="padding:18px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                        <strong style="font-size:13.5px;">통화 결과 선택 (8종 코드 · 저장 1초 뒤 자동 다음 발신)</strong>
                        <span class="tnum" style="font-size:11.5px; color:#666666;">종료잠금 ${state.settings.autoSkipSec}초 · 5분 독촉 · ${state.settings.holdMinutes}분 회수</span>
                    </div>
                    <div class="tc-result-grid">${RESULT_CODES.map(r => `<button type="button" ${!canSaveResult ? 'disabled' : ''} onclick="ToCallApp.dialerSaveResult('${r.code}')" class="tc-result-btn ${r.primary ? 'is-primary' : ''}">${r.code} · ${esc(r.label)}</button>`).join('')}</div>
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:8px; border-top:1px solid #E5E5E5; flex-wrap:wrap;">
                        <span style="font-size:11.5px; color:#666666;">결과 저장 시 녹취내역 · 통계 · 접수관리(200) · 블랙리스트(210)에 즉시 반영됩니다.</span>
                        ${dialer.lastSavedCallId ? `<button type="button" onclick="ToCallApp.dialerRevisePrompt()" class="tc-btn tc-btn-secondary tc-btn-xs">직전 결과 정정</button>` : ''}
                    </div>
                </div>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">${esc(ym)} 월간 자체 DB 캠페인 등록 달력</h2><span class="tnum" style="font-size:12px; color:#666666;">등록 캠페인 ${state.campaigns.length}건</span></div>
                <div class="tc-cal-grid">${['일', '월', '화', '수', '목', '금', '토'].map(w => `<div class="tc-cal-head">${w}</div>`).join('')}${dayCells.join('')}</div>
            </div>`;
    }

    function renderOwnFiles() {
        return `
            ${pageHeaderHtml('own_files', `<button type="button" onclick="ToCallApp.openCampaignModal()" class="tc-btn tc-btn-xs">+ DB 파일 신규 등록</button>`)}
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:920px;">
                <thead><tr><th>등록일</th><th>캠페인명 · 파일명</th><th>배정 부서</th><th class="num">총 건수</th><th class="num">발신 완료</th><th class="num">부재/돌림</th><th class="center">재사용</th><th class="center">상태</th><th class="center">작업</th></tr></thead>
                <tbody>${state.campaigns.length ? state.campaigns.map(c => `<tr>
                    <td class="tnum">${esc(c.regDate)}</td><td><strong>${esc(c.name)}</strong><br><span class="tnum" style="font-size:11.5px; color:#888888;">${esc(c.fileName)}</span></td>
                    <td>${esc(c.dept)}</td><td class="num tnum">${fmtNum(c.totalRows)}</td><td class="num tnum">${fmtNum(c.dialedRows)}</td><td class="num tnum">${c.absentRows} / ${c.forwardRows}</td>
                    <td class="center" style="font-size:11.5px;">${c.reuseAbsent ? '부재ON' : '부재OFF'} · ${c.reuseForward ? '돌림ON' : '돌림OFF'}</td>
                    <td class="center"><span class="tc-status-pill ${c.status === '활성' ? 'is-solid' : ''}">${esc(c.status)}</span></td>
                    <td class="center" style="white-space:nowrap;">
                        <button type="button" onclick="ToCallApp.toggleCampaignStatus('${esc(c.id)}')" class="tc-btn tc-btn-secondary tc-btn-xs">${c.status === '활성' ? '비활성' : '활성'}</button>
                        <button type="button" onclick="ToCallApp.redialCampaign('${esc(c.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">재통화</button>
                        <button type="button" onclick="ToCallApp.deleteCampaign('${esc(c.id)}')" class="tc-btn tc-btn-danger tc-btn-xs">삭제</button>
                    </td>
                </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderPaidDb() {
        const s = state.settings;
        return `
            ${pageHeaderHtml('paid_db', '')}
            <div class="tc-grid-2">
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">자체 무료 DB vs 유료 DB 과금 스위치</h2></div>
                    <div style="display:flex; flex-direction:column; gap:16px;">
                        <label class="tc-switch"><input type="checkbox" ${s.paidDbEnabled ? 'checked' : ''} onchange="ToCallApp.updateSetting('paidDbEnabled', this.checked)"> 유료 DB 공급 모드 활성화 (비활성 시 자체 무료 DB 전용)</label>
                        <div><label for="paidModeSel" class="tc-label">유료 DB 과금 기준</label>
                            <select id="paidModeSel" onchange="ToCallApp.updateSetting('paidBillingMode', this.value)" class="tc-select">
                                <option value="connect" ${s.paidBillingMode === 'connect' ? 'selected' : ''}>연결 과금 (통화 연결 즉시 차감)</option>
                                <option value="10sec" ${s.paidBillingMode === '10sec' ? 'selected' : ''}>10초 과금 (통화 10초 이상 유지 시 차감)</option>
                                <option value="cpa" ${s.paidBillingMode === 'cpa' ? 'selected' : ''}>CPA 과금 (200 접수전환 확정 시 차감)</option>
                            </select>
                        </div>
                        <div><label for="paidUnitInput" class="tc-label">유료 DB 건당 차감 포인트 (1P = 1원)</label>
                            <input type="number" id="paidUnitInput" value="${s.paidUnitPrice}" min="100" step="100" onchange="ToCallApp.updateSetting('paidUnitPrice', Number(this.value))" class="tc-input tnum">
                        </div>
                    </div>
                </div>
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">유료 DB 개인정보 보호 정책</h2></div>
                    <ul style="margin:0; padding-left:18px; font-size:12.5px; color:#333333; line-height:1.8;">
                        <li>유료 DB는 앱에서 실제 연결되기 전까지 고객 성명·연락처 중간 자리를 <strong>자동 마스킹</strong>합니다.</li>
                        <li>블랙리스트(210) 및 결번(205)은 발신 직전 사전 검증(<code>call/check</code>)으로 차단됩니다.</li>
                        <li>차감 내역은 <strong>[15. 유료DB사용통계]</strong>와 <strong>[16. 포인트확인]</strong>에 실시간 기록됩니다.</li>
                    </ul>
                </div>
            </div>`;
    }

    function renderSettings() {
        const s = state.settings;
        return `
            ${pageHeaderHtml('settings', `
                <button type="button" onclick="ToCallApp.syncLiveNow()" class="tc-btn tc-btn-secondary tc-btn-xs">GAS 설정 다시 불러오기</button>
                <button type="button" onclick="ToCallApp.clearCacheAndResync()" class="tc-btn tc-btn-danger tc-btn-xs">캐시 비우기 및 서버 재동기화</button>
            `)}
            <form onsubmit="ToCallApp.saveAllSettings(event)" class="tc-card" style="display:flex; flex-direction:column; gap:18px; max-width:920px;">
                <div class="tc-card-head"><h2 class="tc-card-title">데이텀투콜 운영 · 앱 제어 파라미터 (실서버 12탭 시트 실시간 반영)</h2></div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:14px;">
                    <div><label for="setAlloc" class="tc-label">1회 배치 할당갯수 (기본 3건)</label><input type="number" id="setAlloc" min="1" max="20" value="${s.allocBatchSize}" class="tc-input tnum"></div>
                    <div><label for="setHold" class="tc-label">결과 미입력 유지시간 (분 · 기본 60분)</label><input type="number" id="setHold" min="10" max="240" value="${s.holdMinutes}" class="tc-input tnum"></div>
                    <div><label for="setAutoSkip" class="tc-label">통화종료 잠금 / 자동스킵 (초 · 기본 30초)</label><input type="number" id="setAutoSkip" min="0" max="120" value="${s.autoSkipSec}" class="tc-input tnum"></div>
                    <div><label for="setReassign" class="tc-label">미연결 DB 재배정 주기 (일 · 기본 3일)</label><input type="number" id="setReassign" min="1" max="30" value="${s.reassignDays}" class="tc-input tnum"></div>
                    <div><label for="setMinRec" class="tc-label">최소 녹취 업로드 기준 (초)</label><input type="number" id="setMinRec" min="1" max="30" value="${s.minRecSec}" class="tc-input tnum"></div>
                    <div><label for="setAppVer" class="tc-label">안드로이드 앱 최신/최소 버전</label><input type="text" id="setAppVer" value="${esc(s.appLatestVersion)}" class="tc-input tnum"></div>
                </div>
                <div style="display:flex; gap:24px; flex-wrap:wrap; padding:12px 14px; background:#FAFAFA; border:1px solid #E5E5E5;">
                    <label class="tc-switch"><input type="checkbox" id="setForceUpd" ${s.appForceUpdate ? 'checked' : ''}> 안드로이드 앱 강제 업데이트 활성화</label>
                    <label class="tc-switch"><input type="checkbox" id="setSuspend" ${s.branchSuspended ? 'checked' : ''}> 지점 전체 발신 일시 중지 (긴급 잠금)</label>
                </div>
                <div>
                    <label for="setGasUrl" class="tc-label">연동된 데이텀투콜 GAS 웹앱 URL (tocall_config.js 기본값 바인딩)</label>
                    <input type="url" id="setGasUrl" value="${esc(getActiveGasUrl())}" class="tc-input">
                </div>
                <div><button type="submit" class="tc-btn">환경설정 저장 및 실서버 시트 동기화</button></div>
            </form>`;
    }

    function renderNotices() {
        const tabs = [{ k: 'apk', label: '앱 APK 다운로드 안내' }, { k: 'samsung', label: '삼성폰 셋팅 가이드' }, { k: 'lg', label: 'LG폰 셋팅 가이드' }, { k: 'manager', label: '지사장용 사용설명서' }];
        const doc = BUILTIN_NOTICES[currentNoticeKey] || BUILTIN_NOTICES.apk;
        return `
            ${pageHeaderHtml('notices', `
                <button type="button" id="tcApkDownloadBtnTop" onclick="ToCallApp.downloadLatestApk(this)" class="tc-btn tc-btn-xs">앱 설치 파일 내려받기 (.apk)</button>
                <button type="button" onclick="window.print()" class="tc-btn tc-btn-secondary tc-btn-xs">매뉴얼 인쇄</button>
            `)}
            <div class="tc-tabs">${tabs.map(t => `<button type="button" class="tc-tab ${currentNoticeKey === t.k ? 'is-active' : ''}" onclick="ToCallApp.setNoticeTab('${t.k}')">${t.label}</button>`).join('')}</div>
            <div class="tc-manual-box">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:12px; margin-bottom:14px; border-bottom:1px solid #111111; flex-wrap:wrap;">
                    <strong style="font-size:15.5px;">${esc(doc.title)}</strong>
                    <span class="tnum" style="font-size:11.5px; color:#666666;">최종 갱신: ${esc(doc.updatedAt)}</span>
                </div>
                ${doc.body}
            </div>`;
    }

    function setApkDownloadUi(label, disabled, statusMsg, isError) {
        const btnIds = ['tcApkDownloadBtnTop', 'tcApkDownloadBtnBody'];
        btnIds.forEach(id => {
            const btn = document.getElementById(id);
            if (btn) {
                btn.disabled = !!disabled;
                btn.textContent = label;
            }
        });
        const statusEl = document.getElementById('tcApkDownloadStatus');
        if (statusEl && statusMsg != null) {
            statusEl.style.color = isError ? '#9B1C1C' : '#111111';
            statusEl.textContent = statusMsg;
        } else if (!statusEl && isError && statusMsg) {
            alert(statusMsg);
        }
    }

    async function downloadLatestApk() {
        if (apkDownloadBusy) return;
        const ua = (navigator.userAgent || '');
        const isKakaoInApp = /KAKAOTALK/i.test(ua);
        if (isKakaoInApp) {
            const noticeEl = document.getElementById('tcKakaoBrowserNotice');
            if (noticeEl) {
                noticeEl.style.borderColor = '#111111';
                noticeEl.style.background = '#FAFAFA';
            }
            alert('카카오톡 내장 브라우저에서는 설치 파일(.apk) 다운로드가 차단될 수 있습니다.\n우측 하단 또는 상단 메뉴에서 [다른 브라우저로 열기]를 눌러 크롬 또는 삼성 인터넷으로 접속한 뒤 내려받아 주세요.');
        }

        const url = getActiveGasUrl();
        if (!url) {
            setApkDownloadUi('앱 설치 파일 내려받기 (.apk)', false, '연동된 데이텀투콜 백엔드 주소가 설정되어 있지 않습니다.', true);
            return;
        }

        apkDownloadBusy = true;
        setApkDownloadUi('파일 준비 중...', true, '비공개 배포 서버에서 최신 APK 설치 파일을 불러오는 중입니다...', false);

        try {
            let res = null;
            try {
                res = await callToCallGas('app/apk', {});
            } catch (_) {
                const sep = url.indexOf('?') > -1 ? '&' : '?';
                const resp = await fetch(`${url}${sep}route=app/apk`, { method: 'GET' });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                res = await resp.json();
            }

            if (!res || !res.ok || !res.base64) {
                const rawErr = (res && res.error) ? String(res.error) : '최신 APK 데이터를 불러오지 못했습니다.';
                const hint = rawErr.indexOf('지원하지 않는 라우트') > -1
                    ? ' (구글 앱스 스크립트에 최신 datum_tocall_gas.gs 반영 및 새 버전 배포가 필요합니다.)'
                    : '';
                setApkDownloadUi('앱 설치 파일 내려받기 (.apk)', false, `내려받기 실패: ${rawErr}${hint}`, true);
                return;
            }

            const cleanB64 = String(res.base64).replace(/\s+/g, '');
            const bin = atob(cleanB64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

            const mimeType = res.mimeType || 'application/vnd.android.package-archive';
            const fileName = res.fileName || CFG.APK_FILENAME || 'datum-tocall-1.0.0.apk';
            const blob = new Blob([bytes], { type: mimeType });
            const objUrl = URL.createObjectURL(blob);

            const link = document.createElement('a');
            link.href = objUrl;
            link.download = fileName;
            link.style.display = 'none';
            document.body.appendChild(link);
            link.click();
            setTimeout(() => {
                try { document.body.removeChild(link); } catch (_) {}
                try { URL.revokeObjectURL(objUrl); } catch (_) {}
            }, 5000);

            const kb = (bytes.length / 1024).toFixed(1);
            const cleanVer = String(res.version || CFG.APK_VERSION || '1.0.0').replace(/\.apk$/i, '').replace(/^v/i, '').trim();
            const verTxt = `v${cleanVer || CFG.APK_VERSION}`;
            setApkDownloadUi('다운로드 완료', false, `다운로드 완료: ${fileName} (${verTxt} · ${kb} KB)`, false);
            setTimeout(() => {
                if (!apkDownloadBusy) {
                    const btnIds = ['tcApkDownloadBtnTop', 'tcApkDownloadBtnBody'];
                    btnIds.forEach(id => {
                        const b = document.getElementById(id);
                        if (b && b.textContent === '다운로드 완료') b.textContent = '앱 설치 파일 내려받기 (.apk)';
                    });
                }
            }, 3500);
        } catch (err) {
            setApkDownloadUi('앱 설치 파일 내려받기 (.apk)', false, `내려받기 오류: ${err && err.message ? err.message : String(err)}`, true);
        } finally {
            apkDownloadBusy = false;
        }
    }

    function renderBillingAmount() {
        const activePhones = state.staff.filter(s => !s.blocked).length;
        const daysElapsed = new Date().getDate();
        const progFee = activePhones * daysElapsed * state.settings.dailyProgramFeePerPhone;
        const paidUsed = state.pointsLedger.filter(p => p.category === '유료DB사용').reduce((a, p) => a + Math.abs(p.amount), 0);
        return `
            ${pageHeaderHtml('billing_amount', '')}
            <div class="tc-kpi-grid">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">당월 총 정산 예상액</span><strong class="tc-kpi-val">${fmtNum(progFee + paidUsed)}원</strong><span class="tc-kpi-sub">유료DB + 프로그램 일할</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 이용 금액</span><strong class="tc-kpi-val">${fmtNum(paidUsed)}원</strong><span class="tc-kpi-sub">기준: ${esc(state.settings.paidBillingMode)}</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">프로그램 일할 사용료</span><strong class="tc-kpi-val">${fmtNum(progFee)}원</strong><span class="tc-kpi-sub">${activePhones}대 × ${daysElapsed}일</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">현재 잔여 포인트</span><strong class="tc-kpi-val">${fmtNum(getCurrentPoints())}P</strong><span class="tc-kpi-sub">1P = 1원</span></div>
            </div>`;
    }

    function renderProgramPoints() {
        const list = state.pointsLedger.filter(p => p.category === '프로그램사용');
        return `${pageHeaderHtml('program_points', '')}<div class="tc-table-wrap"><table class="tc-table"><thead><tr><th>정산일시</th><th>구분</th><th class="num">차감 포인트</th><th class="num">잔액</th><th>산출 내역</th></tr></thead><tbody>${list.length ? list.map(p => `<tr><td class="tnum">${esc(p.date)}</td><td>${esc(p.category)}</td><td class="num tnum" style="color:#9B1C1C; font-weight:600;">${fmtNum(p.amount)}P</td><td class="num tnum">${fmtNum(p.balance)}P</td><td>${esc(p.note)}</td></tr>`).join('') : `<tr><td colspan="5" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody></table></div>`;
    }

    function renderPaidDbStats() {
        const paidCalls = state.calls.filter(c => c.isPaid);
        const over10 = paidCalls.filter(c => c.durationSec >= 10).length;
        const cpaCnt = paidCalls.filter(c => c.resultCode === '200').length;
        return `
            ${pageHeaderHtml('paid_db_stats', '')}
            <div class="tc-kpi-grid">
                <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 연결 건수</span><strong class="tc-kpi-val">${paidCalls.length}건</strong><span class="tc-kpi-sub">연결 과금 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">10초 이상 통화</span><strong class="tc-kpi-val">${over10}건</strong><span class="tc-kpi-sub">10초 과금 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">CPA 접수전환(200)</span><strong class="tc-kpi-val">${cpaCnt}건</strong><span class="tc-kpi-sub">CPA 성과 과금</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">적용 단가</span><strong class="tc-kpi-val">${fmtNum(state.settings.paidUnitPrice)}P</strong><span class="tc-kpi-sub">기준: ${esc(state.settings.paidBillingMode)}</span></div>
            </div>`;
    }

    function renderPointsLedger() {
        return `
            ${pageHeaderHtml('points_ledger', `<span class="tc-tag tnum" style="font-weight:700;">현재 잔액: ${fmtNum(getCurrentPoints())}P (1P = 1원)</span>`)}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">지사 포인트 충전 · 차감 · 관리자 조정</h2></div>
                <form onsubmit="ToCallApp.adjustPoints(event)" style="display:grid; grid-template-columns:130px 160px 1fr 130px; gap:10px;">
                    <select id="ptTypeSel" class="tc-select"><option value="충전">충전 (+)</option><option value="차감">차감 (-)</option><option value="조정">관리자 조정</option></select>
                    <input type="number" id="ptAmtInput" required min="100" step="100" placeholder="금액(P)" class="tc-input tnum">
                    <input type="text" id="ptNoteInput" required placeholder="사유 입력" class="tc-input">
                    <button type="submit" class="tc-btn">원장 반영</button>
                </form>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>일시</th><th>유형</th><th>항목</th><th class="num">변동 포인트</th><th class="num">거래 후 잔액</th><th>비고</th></tr></thead>
                <tbody>${state.pointsLedger.length ? state.pointsLedger.slice().reverse().map(p => `<tr><td class="tnum">${esc(p.date)}</td><td><span class="tc-status-pill ${p.amount > 0 ? 'is-solid' : 'is-danger'}">${esc(p.type)}</span></td><td>${esc(p.category)}</td><td class="num tnum" style="font-weight:700; color:${p.amount >= 0 ? '#111111' : '#9B1C1C'};">${p.amount >= 0 ? '+' : ''}${fmtNum(p.amount)}P</td><td class="num tnum" style="font-weight:600;">${fmtNum(p.balance)}P</td><td>${esc(p.note)}</td></tr>`).join('') : `<tr><td colspan="6" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    function renderLoginLogs() {
        return `
            ${pageHeaderHtml('login_logs', `<button type="button" onclick="ToCallApp.exportLoginLogsExcel()" class="tc-btn tc-btn-secondary tc-btn-xs">감사 로그 엑셀 저장</button>`)}
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>접속일시</th><th>아이디</th><th>성명</th><th>접속 채널</th><th>단말 · 브라우저</th><th>앱 버전</th><th>IP 주소</th><th class="center">결과</th></tr></thead>
                <tbody>${state.loginLogs.length ? state.loginLogs.map(l => `<tr><td class="tnum">${esc(l.at)}</td><td class="tnum">${esc(l.userId)}</td><td style="font-weight:600;">${esc(l.name)}</td><td>${esc(l.channel)}</td><td>${esc(l.device)}</td><td class="tnum">${esc(l.appVer)}</td><td class="tnum">${esc(l.ip)}</td><td class="center"><span class="tc-status-pill ${l.result === '성공' ? 'is-solid' : ''}">${esc(l.result)}</span></td></tr>`).join('') : `<tr><td colspan="8" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>`;
    }

    const RENDERERS = {
        monitoring: renderMonitoring, stats: renderStats, recordings: renderRecordings, receptions: renderReceptions,
        blacklist: renderBlacklist, departments: renderDepartments, staff: renderStaff, own_db: renderOwnDb,
        own_files: renderOwnFiles, paid_db: renderPaidDb, settings: renderSettings, notices: renderNotices,
        billing_amount: renderBillingAmount, program_points: renderProgramPoints, paid_db_stats: renderPaidDbStats,
        points_ledger: renderPointsLedger, login_logs: renderLoginLogs
    };

    function renderCurrent() {
        const ws = document.getElementById('tcWorkspace');
        if (!ws) return;
        ws.innerHTML = (RENDERERS[currentMenu] || renderMonitoring)();
        updateBadges();
    }

    function selectMenu(menuKey) {
        if (!RENDERERS[menuKey]) return;
        currentMenu = menuKey;
        document.querySelectorAll('.tc-nav-item').forEach(btn => btn.classList.toggle('is-active', btn.getAttribute('data-menu') === menuKey));
        const mobTitle = document.getElementById('tcMobileCurrentTitle');
        if (mobTitle && MENU_META[menuKey]) mobTitle.textContent = MENU_META[menuKey].title;
        const sb = document.getElementById('tcSidebar');
        if (sb) sb.classList.remove('is-open');
        renderCurrent();
        window.scrollTo({ top: 0, behavior: 'auto' });
    }

    // ── 웹 다이얼러 액션 ──
    function clearDialerTimers() {
        if (dialer.countdownTimer) { clearTimeout(dialer.countdownTimer); dialer.countdownTimer = null; }
        if (dialer.callTimer) { clearInterval(dialer.callTimer); dialer.callTimer = null; }
        if (dialer.remindTimer) { clearInterval(dialer.remindTimer); dialer.remindTimer = null; }
    }
    function isBlacklisted(phone) {
        const n = String(phone || '').replace(/\D/g, '');
        return state.blacklist.some(b => String(b.phone || '').replace(/\D/g, '') === n);
    }
    function dialerStart() {
        if (state.settings.branchSuspended) { alert('현재 지점 발신이 일시 중지되어 있습니다.'); return; }
        if (dialer.paused) { dialer.statusText = '일시정지 상태입니다. [다시시작]을 눌러 주세요.'; renderCurrent(); return; }
        clearDialerTimers();
        let lead = null;
        if (dialer.mode === 'manual') {
            const inp = document.getElementById('tcManualPhoneInput');
            const rawPhone = inp ? inp.value.trim() : '';
            if (!rawPhone || rawPhone.replace(/\D/g, '').length < 9) { alert('전화번호를 정확히 입력해 주세요.'); return; }
            if (isBlacklisted(rawPhone)) { dialer.statusText = `발신 차단: ${rawPhone}은(는) 블랙리스트 번호입니다.`; renderCurrent(); return; }
            lead = { id: 'M-' + Date.now(), campaignId: 'MANUAL', campaignName: '수동발신', name: '수동발신 고객', phone: rawPhone, birth: '-', gender: '-', age: '-', address: '-', isPaid: false };
        } else {
            while (state.dialQueue.length > 0) {
                const cand = state.dialQueue[0];
                if (isBlacklisted(cand.phone)) { state.dialQueue.shift(); continue; }
                if (!state.settings.paidDbEnabled && cand.isPaid) { state.dialQueue.push(state.dialQueue.shift()); if (state.dialQueue.every(x => x.isPaid)) break; continue; }
                lead = state.dialQueue.shift(); break;
            }
            if (!lead) { dialer.statusText = '발신 대기열이 비어 있습니다. 새 캠페인을 등록하거나 [재통화]를 눌러 주세요.'; renderCurrent(); return; }
        }
        dialer.currentLead = lead; dialer.phase = 'calling'; dialer.callStartMs = Date.now(); dialer.elapsedSec = 0;
        dialer.endLockLeft = Math.min(5, state.settings.autoSkipSec);
        dialer.statusText = `발신 연결중 (${lead.phone}) — 종료 잠금 ${dialer.endLockLeft}초`;
        saveState(); renderCurrent();
        dialer.callTimer = setInterval(() => {
            dialer.elapsedSec = Math.floor((Date.now() - dialer.callStartMs) / 1000);
            if (dialer.endLockLeft > 0) dialer.endLockLeft--;
            if (currentMenu === 'own_db') renderCurrent();
        }, 1000);
    }
    function dialerEnd() {
        if (dialer.phase !== 'calling') return;
        if (dialer.endLockLeft > 0) { dialer.statusText = `${dialer.endLockLeft}초가 지나야 통화종료할 수 있습니다.`; renderCurrent(); return; }
        clearDialerTimers(); dialer.phase = 'after_call'; dialer.callEndMs = Date.now(); dialer.remindElapsedMin = 0;
        dialer.statusText = '통화가 종료되었습니다. 우측 8종 결과 버튼 중 하나를 선택해 저장하세요.';
        renderCurrent();
    }
    function dialerSaveResult(code) {
        if (dialer.phase !== 'after_call' || !dialer.currentLead) return;
        clearDialerTimers();
        const lead = dialer.currentLead, meta = RESULT_CODES.find(r => r.code === code) || { code, label: '기타' };
        const dur = Math.max(1, dialer.elapsedSec), callId = 'C-' + Date.now(), nowStr = nowDateTimeStr();
        const hasRec = dur >= state.settings.minRecSec;
        const recName = hasRec ? `${lead.phone.replace(/\D/g, '')}_${nowStr.replace(/[- :]/g, '').slice(0, 14)}_8801.m4a` : '';
        const newCall = {
            callId, calledAt: nowStr, branch: state.branchName, campaignName: lead.campaignName,
            agent: state.staff[0] ? state.staff[0].name : (getToCallUser().name || '관리자'), stage: '1차', dialType: dialer.mode === 'auto' ? '자동' : '수동',
            customerName: lead.name, phone: lead.phone, resultCode: meta.code, resultLabel: meta.label,
            durationSec: dur, isPaid: !!lead.isPaid, hasRecording: false, recFileId: '',
            recFileName: '', secondOwner: '', secondStatus: meta.code === '200' ? '대기' : '', reserveAt: '', memo: ''
        };
        state.calls.unshift(newCall);
        if (state.staff[0]) {
            state.staff[0].todayCalls++; if (dur >= 5) state.staff[0].todayConnect++;
            if (meta.code === '200') state.staff[0].today200++; state.staff[0].todayTalkSec += dur;
        }
        if (meta.code === '210' && !isBlacklisted(lead.phone)) {
            state.blacklist.unshift({ id: 'BLK-' + Date.now(), phone: lead.phone, reason: '210 블랙고객 자동 차단', source: '자동(210)', regBy: newCall.agent, regAt: nowStr });
            callToCallGas('web/blacklist/add', { phone: lead.phone, reason: '210 블랙고객 자동 차단', source: '자동(210)', regBy: newCall.agent }).catch(() => {});
        }
        dialer.lastSavedCallId = callId; dialer.phase = 'idle'; dialer.currentLead = null; dialer.elapsedSec = 0;
        dialer.statusText = `[${meta.code} ${meta.label}] 저장 완료.${dialer.mode === 'auto' && !dialer.paused && state.dialQueue.length > 0 ? ' 1초 뒤 다음 전화를 겁니다.' : ''}`;
        saveState(); renderCurrent();
        if (dialer.mode === 'auto' && !dialer.paused && state.dialQueue.length > 0) {
            dialer.countdownTimer = setTimeout(() => { if (dialer.phase === 'idle' && !dialer.paused) dialerStart(); }, 1000);
        }
    }

    // ── 업무 액션 ──
    function openCampaignModal() {
        pendingUploadRows = null;
        const sel = document.getElementById('cmpDept');
        if (sel) {
            sel.innerHTML = state.departments.length
                ? state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('')
                : '<option value="미배정">미배정 (부서 미등록)</option>';
        }
        const prev = document.getElementById('cmpParsePreview'); if (prev) prev.textContent = '';
        const f = document.getElementById('cmpFile');
        if (f) { f.value = ''; f.onchange = () => parseCampaignFile(f.files[0]); }
        openModal('tcCampaignModal');
    }
    function parseCampaignFile(file) {
        const prev = document.getElementById('cmpParsePreview');
        if (!file) { pendingUploadRows = null; if (prev) prev.textContent = ''; return; }
        const ext = file.name.split('.').pop().toLowerCase();
        const handleAoA = (aoa) => {
            const cleaned = [];
            for (let i = 1; i < aoa.length; i++) {
                const r = aoa[i] || [], phone = String(r[1] || '').replace(/[^0-9-]/g, '').trim();
                if (!phone || phone.replace(/\D/g, '').length < 9) continue;
                cleaned.push({ name: String(r[0] || `고객${i}`).trim(), phone, birth: String(r[2] || '1982-01-01'), gender: String(r[3] || '여'), age: Number(r[4]) || 44, address: String(r[5] || '수도권') });
                if (cleaned.length >= 5000) break;
            }
            pendingUploadRows = cleaned;
            if (prev) prev.textContent = `검증 완료: 유효 전화번호 ${fmtNum(cleaned.length)}행 (${file.name})`;
        };
        if (ext === 'csv') { const r = new FileReader(); r.onload = () => handleAoA(String(r.result || '').split(/\r?\n/).filter(Boolean).map(l => l.split(','))); r.readAsText(file, 'utf-8'); }
        else if (typeof global.XLSX !== 'undefined') { const r = new FileReader(); r.onload = (e) => { const wb = global.XLSX.read(new Uint8Array(e.target.result), { type: 'array' }); handleAoA(global.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })); }; r.readAsArrayBuffer(file); }
    }
    function submitNewCampaign(ev) {
        ev.preventDefault();
        const name = document.getElementById('cmpName').value.trim(), dept = document.getElementById('cmpDept').value;
        const reuseAbsent = document.getElementById('cmpReuseAbsent').checked, reuseForward = document.getElementById('cmpReuseForward').checked;
        const f = document.getElementById('cmpFile'), fileName = (f && f.files[0]) ? f.files[0].name : '';
        if (!pendingUploadRows || !pendingUploadRows.length) {
            alert('유효한 전화번호가 포함된 DB 파일(XLS/XLSX/CSV)을 먼저 선택해 주세요.');
            return;
        }
        const rows = pendingUploadRows;
        const id = 'CMP-' + String(Date.now()).slice(-4);
        state.campaigns.unshift({ id, name, dept, regDate: todayStr(0), fileName: fileName || `${name.replace(/\s+/g, '_')}.xlsx`, totalRows: rows.length, dialedRows: 0, absentRows: 0, forwardRows: 0, status: '활성', reuseAbsent, reuseForward, isPaid: false });
        rows.slice(0, 100).forEach((r, idx) => state.dialQueue.push(Object.assign({ id: `${id}-${idx + 1}`, campaignId: id, campaignName: name, isPaid: false }, r)));
        saveState(); closeModal('tcCampaignModal'); renderCurrent();
    }

    async function saveAllSettings(ev) {
        ev.preventDefault();
        state.settings.allocBatchSize = Number(document.getElementById('setAlloc').value) || 3;
        state.settings.holdMinutes = Number(document.getElementById('setHold').value) || 60;
        state.settings.autoSkipSec = Number(document.getElementById('setAutoSkip').value) || 30;
        state.settings.reassignDays = Number(document.getElementById('setReassign').value) || 3;
        state.settings.minRecSec = Number(document.getElementById('setMinRec').value) || 5;
        state.settings.appLatestVersion = cleanVersionText(document.getElementById('setAppVer').value, CFG.APK_VERSION);
        state.settings.appForceUpdate = document.getElementById('setForceUpd').checked;
        state.settings.branchSuspended = document.getElementById('setSuspend').checked;
        const customUrl = document.getElementById('setGasUrl').value.trim();
        if (customUrl && customUrl !== CFG.TOCALL_GAS_URL) localStorage.setItem(KEY_GAS_OVERRIDE, customUrl);
        else localStorage.removeItem(KEY_GAS_OVERRIDE);
        saveState();
        try {
            const r = await callToCallGas('web/settings/save', { settings: state.settings });
            if (r && r.ok) { liveSyncOk = true; lastSyncAt = nowDateTimeStr().slice(11, 16); }
        } catch (_) {}
        renderCurrent();
        alert('환경설정이 저장 및 실서버 시트에 동기화되었습니다.');
    }

    function init() {
        const bm = document.getElementById('tcBrandMark'); if (bm) bm.textContent = CFG.BRAND_MARK;
        const bn = document.getElementById('tcBrandName'); if (bn) bn.textContent = CFG.BRAND_NAME;
        document.title = `${CFG.BRAND_NAME} — 통합 관제 시스템`;
        document.querySelectorAll('.tc-nav-item').forEach(btn => btn.addEventListener('click', () => selectMenu(btn.getAttribute('data-menu'))));
        const mobBtn = document.getElementById('tcMobileMenuToggle');
        if (mobBtn) mobBtn.addEventListener('click', () => { const sb = document.getElementById('tcSidebar'); if (sb) sb.classList.toggle('is-open'); });

        renderCurrent();
        hydrateFromLiveGas();
        if (!CFG.ALLOW_DATUM_SSO && !getToCallUser().authenticated) {
            openLoginGate();
        }
        setInterval(() => {
            if (currentMenu === 'monitoring') {
                const clk = document.getElementById('tcMonClock');
                if (clk) clk.textContent = `30초 자동 갱신 · ${nowDateTimeStr().slice(11)}`;
            }
        }, 30000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    global.ToCallApp = {
        selectMenu, renderCurrent, syncLiveNow: hydrateFromLiveGas, openLoginGate, submitStandaloneLogin,
        setRecTab: (k) => { currentRecTab = k; renderCurrent(); },
        setNoticeTab: (k) => { currentNoticeKey = k; renderCurrent(); },
        downloadLatestApk,
        openRecordingPlayer, closeAudioModal, openModal, closeModal, openCampaignModal, submitNewCampaign,
        toggleCampaignStatus: (id) => { const c = state.campaigns.find(x => x.id === id); if (c) { c.status = c.status === '활성' ? '비활성' : '활성'; saveState(); renderCurrent(); } },
        redialCampaign: (id) => {
            const c = state.campaigns.find(x => x.id === id);
            if (!c) return;
            const retryTargets = state.calls.filter(call => call.campaignName === c.name && (call.resultCode === '202' || call.resultCode === '203') && !isBlacklisted(call.phone));
            if (!retryTargets.length) { alert('재통화할 미연결(부재·전화돌림) 통화 이력이 없습니다.'); return; }
            retryTargets.forEach((call, idx) => state.dialQueue.push({
                id: 'RD-' + Date.now() + '-' + idx, campaignId: c.id, campaignName: c.name + ' (재통화)',
                name: call.customerName, phone: call.phone, birth: '-', gender: '-', age: '-', address: '-', isPaid: c.isPaid
            }));
            c.status = '활성'; saveState(); renderCurrent();
            alert(`미연결 ${retryTargets.length}건이 발신 대기열에 재투입되었습니다.`);
        },
        deleteCampaign: (id) => { if (!confirm('해당 DB 파일 캠페인을 제거하시겠습니까?')) return; state.campaigns = state.campaigns.filter(x => x.id !== id); saveState(); renderCurrent(); },
        toggleRecSelect: (id, ch) => { if (ch) selectedReceptions.add(id); else selectedReceptions.delete(id); },
        distributeSelectedTo2nd: () => {
            const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
            if (!secondAgents.length) { alert('2차콜 ON 상태인 상담원이 없습니다.'); return; }
            const targets = selectedReceptions.size ? state.calls.filter(c => selectedReceptions.has(c.callId)) : state.calls.filter(c => c.resultCode === '200' && !c.secondOwner);
            if (!targets.length) { alert('분배할 200 접수전환 건을 선택해 주세요.'); return; }
            targets.forEach((c, idx) => { c.secondOwner = secondAgents[idx % secondAgents.length].name; c.secondStatus = '2차통화중'; });
            selectedReceptions.clear(); saveState(); renderCurrent();
        },
        updateReceptionField: (id, field, val) => { const c = state.calls.find(x => x.callId === id); if (c) { c[field] = val; saveState(); } },
        setReceptionDecision: (id, dec) => { const c = state.calls.find(x => x.callId === id); if (c) { c.secondStatus = dec; saveState(); renderCurrent(); } },
        addBlacklistSingle: (ev) => {
            ev.preventDefault();
            const phone = document.getElementById('blkPhoneInput').value.trim(), reason = document.getElementById('blkReasonInput').value.trim();
            if (!phone || isBlacklisted(phone)) return;
            const regBy = getToCallUser().name || '관리자';
            state.blacklist.unshift({ id: 'BLK-' + Date.now(), phone, reason, source: '수동등록', regBy, regAt: nowDateTimeStr() });
            saveState(); renderCurrent();
            callToCallGas('web/blacklist/add', { phone, reason, source: '수동등록', regBy }).catch(() => {});
        },
        removeBlacklist: (id) => { state.blacklist = state.blacklist.filter(b => b.id !== id); saveState(); renderCurrent(); },
        importBlacklistFile: (file) => {
            if (!file) return;
            const addMany = (rows) => { rows.forEach((r, i) => { const p = String(r[0] || '').replace(/[^0-9-]/g, '').trim(); if (p.replace(/\D/g, '').length >= 9 && !isBlacklisted(p)) state.blacklist.unshift({ id: 'BLK-' + Date.now() + '-' + i, phone: p, reason: String(r[1] || '엑셀일괄'), source: '엑셀일괄', regBy: '관리자', regAt: nowDateTimeStr() }); }); saveState(); renderCurrent(); };
            if (file.name.toLowerCase().endsWith('.csv')) { const rd = new FileReader(); rd.onload = () => addMany(String(rd.result || '').split(/\r?\n/).slice(1).map(l => l.split(','))); rd.readAsText(file, 'utf-8'); }
            else if (typeof global.XLSX !== 'undefined') { const rd = new FileReader(); rd.onload = (e) => { const wb = global.XLSX.read(new Uint8Array(e.target.result), { type: 'array' }); addMany(global.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }).slice(1)); }; rd.readAsArrayBuffer(file); }
        },
        addDepartment: (ev) => { ev.preventDefault(); const n = document.getElementById('deptNameInput').value.trim(), m = document.getElementById('deptMgrInput').value.trim(), nt = document.getElementById('deptNoteInput').value.trim(); if (!n) return; state.departments.push({ id: 'D' + String(state.departments.length + 1).padStart(2, '0'), name: n, manager: m, active: true, note: nt }); saveState(); renderCurrent(); },
        toggleDept: (id) => { const d = state.departments.find(x => x.id === id); if (d) { d.active = !d.active; saveState(); renderCurrent(); } },
        openStaffModal: (editId) => {
            const deptSel = document.getElementById('stfDept');
            if (deptSel) {
                deptSel.innerHTML = state.departments.length
                    ? state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('')
                    : '<option value="미배정">미배정 (부서 미등록)</option>';
            }
            const s = editId ? state.staff.find(x => x.id === editId) : null;
            document.getElementById('stfEditId').value = s ? s.id : ''; document.getElementById('stfUserId').value = s ? s.userId : ''; document.getElementById('stfName').value = s ? s.name : '';
            if (s && deptSel) deptSel.value = s.dept; document.getElementById('stfRole').value = s ? s.role : '1차상담원';
            document.getElementById('stfSecondOwner').value = s ? s.secondOwner : ''; document.getElementById('stfCallerNo').value = s ? s.callerNo : '';
            document.getElementById('stfSecondCallOn').checked = s ? !!s.secondCallOn : false; document.getElementById('stfBlocked').checked = s ? !!s.blocked : false;
            openModal('tcStaffModal');
        },
        submitStaffForm: (ev) => {
            ev.preventDefault();
            const editId = document.getElementById('stfEditId').value;
            const rec = { userId: document.getElementById('stfUserId').value.trim(), name: document.getElementById('stfName').value.trim(), dept: document.getElementById('stfDept').value, role: document.getElementById('stfRole').value, secondOwner: document.getElementById('stfSecondOwner').value.trim() || '-', callerNo: document.getElementById('stfCallerNo').value.trim() || '010-0000-0000', secondCallOn: document.getElementById('stfSecondCallOn').checked, blocked: document.getElementById('stfBlocked').checked };
            if (editId) { const idx = state.staff.findIndex(x => x.id === editId); if (idx > -1) state.staff[idx] = Object.assign(state.staff[idx], rec); }
            else state.staff.push(Object.assign({ id: 'S' + String(Date.now()).slice(-4), deviceModel: '미등록', appVersion: state.settings.appLatestVersion, status: '대기', todayCalls: 0, todayConnect: 0, today200: 0, todayTalkSec: 0 }, rec));
            saveState(); closeModal('tcStaffModal'); renderCurrent();
        },
        toggleStaffField: (id, field) => { const s = state.staff.find(x => x.id === id); if (s) { s[field] = !s[field]; saveState(); renderCurrent(); } },
        updateSetting: (key, val) => { state.settings[key] = val; saveState(); renderCurrent(); callToCallGas('web/settings/save', { settings: { [key]: val } }).catch(() => {}); },
        saveAllSettings,
        adjustPoints: (ev) => {
            ev.preventDefault();
            const type = document.getElementById('ptTypeSel').value, rawAmt = Math.abs(Number(document.getElementById('ptAmtInput').value) || 0), note = document.getElementById('ptNoteInput').value.trim();
            if (!rawAmt) return;
            const signed = type === '차감' ? -rawAmt : rawAmt, nextBal = getCurrentPoints() + signed;
            state.pointsLedger.push({ id: 'PT-' + Date.now(), date: nowDateTimeStr().slice(0, 16), type, category: type === '충전' ? '지사충전' : '관리자조정', amount: signed, balance: nextBal, note });
            saveState(); renderCurrent();
            callToCallGas('web/points/adjust', { type, category: type === '충전' ? '지사충전' : '관리자조정', amount: signed, note, actor: getToCallUser().name || '관리자' }).catch(() => {});
        },
        shiftMonth: (delta) => { const [y, m] = (state.calendarMonth || todayStr(0).slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); state.calendarMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; renderCurrent(); },
        clearCacheAndResync: async () => {
            if (!confirm('브라우저 임시 캐시(tocall_*)를 비우고 실서버 GAS 데이터를 다시 불러오시겠습니까?')) return;
            try {
                localStorage.removeItem(KEY_STATE_LEGACY);
                localStorage.removeItem(KEY_STATE);
                localStorage.removeItem(KEY_GAS_OVERRIDE);
            } catch (_) {}
            state = createEmptyState();
            selectedReceptions.clear();
            liveSyncOk = false;
            renderCurrent();
            const ok = await hydrateFromLiveGas();
            alert(ok ? '로컬 캐시를 비우고 실서버 GAS 최신 데이터로 재동기화했습니다.' : '로컬 캐시를 비웠으나 실서버 GAS 연결에 실패했습니다.');
        },
        dialerStart, dialerEnd, dialerSaveResult,
        dialerTogglePause: () => { dialer.paused = !dialer.paused; if (dialer.paused && dialer.countdownTimer) { clearTimeout(dialer.countdownTimer); dialer.countdownTimer = null; } dialer.statusText = dialer.paused ? '일시정지됨' : '일시정지 해제'; renderCurrent(); },
        setDialerMode: (mode) => { if (dialer.phase === 'calling' || dialer.phase === 'after_call') { alert('통화 중에는 모드를 바꿀 수 없습니다.'); return; } clearDialerTimers(); dialer.mode = mode; dialer.statusText = mode === 'auto' ? '자동발신 모드' : '수동발신 모드'; renderCurrent(); },
        dialerRevisePrompt: () => { const t = state.calls.find(c => c.callId === dialer.lastSavedCallId); if (!t) return; const code = prompt('정정할 결과 코드(200~210)', t.resultCode); const f = RESULT_CODES.find(r => r.code === String(code || '').trim()); if (f) { t.resultCode = f.code; t.resultLabel = f.label; saveState(); renderCurrent(); } },
        exportStatsExcel: () => exportRowsExcel('데이텀투콜_통계집계', '통계확인', ['통화일시', '지사', '캠페인', '담당자', '구분', '발신방식', '고객명', '전화번호', '결과코드', '결과명', '통화초', '2차담당', '2차상태'], state.calls.map(c => [c.calledAt, c.branch, c.campaignName, c.agent, c.stage, c.dialType, c.customerName, c.phone, c.resultCode, c.resultLabel, c.durationSec, c.secondOwner, c.secondStatus])),
        exportBlacklistExcel: () => exportRowsExcel('데이텀투콜_블랙리스트', '블랙리스트', ['전화번호', '차단사유', '경로', '등록자', '등록일시'], state.blacklist.map(b => [b.phone, b.reason, b.source, b.regBy, b.regAt])),
        exportLoginLogsExcel: () => exportRowsExcel('데이텀투콜_로그인감사', '로그인기록', ['접속일시', '아이디', '성명', '채널', '단말', '앱버전', 'IP', '결과'], state.loginLogs.map(l => [l.at, l.userId, l.name, l.channel, l.device, l.appVer, l.ip, l.result]))
    };
})(window);
