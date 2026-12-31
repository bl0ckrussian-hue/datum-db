/* ============================================================================
 * 데이텀투콜(DATUM ToCall) 독립 완결형 17개 관제 시스템 & 웹 다이얼러 v1.0.1
 * - 상위 폴더 정적 자산 의존성 0% (자체 완결형 독립 모듈)
 * - 순수 실운영(Clean Production) 모드: 실서버 GAS 12탭 시트 100% 정직 동기화
 * - 내부 상태 코드 8종 통일 · 화면 표기는 100% 순수 한글 명칭 전용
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
        APK_VERSION: '1.0.1',
        APK_FILENAME: 'datum-tocall-1.0.1.apk',
        PARENT_PORTAL_URL: '../index.html'
    }, global.TOCALL_CONFIG || {});

    const PFX = CFG.STORAGE_PREFIX || 'tocall_';
    const KEY_STATE_LEGACY_1 = PFX + 'state_v1';
    const KEY_STATE_LEGACY_2 = PFX + 'state_prod_v2';
    const KEY_STATE = PFX + 'state_prod_v3';
    const KEY_TOKEN = PFX + 'session_token';
    const KEY_USER = PFX + 'user_name';
    const KEY_UID = PFX + 'user_id';
    const KEY_ROLE = PFX + 'user_role';
    const KEY_GAS_OVERRIDE = PFX + 'gas_url_override';

    // 통일된 8종 상태 코드 (화면 표기는 label 순수 한글 명칭만 사용)
    const RESULT_CODES = [
        { code: '200', label: '접수전환', success: true, primary: true },
        { code: '230', label: '가망고객', success: true },
        { code: '220', label: '전화돌림', success: false },
        { code: '420', label: '상담 중 거절', success: false },
        { code: '430', label: '본인아님', success: false },
        { code: '400', label: '부재', success: false },
        { code: '410', label: '결번', success: false },
        { code: '210', label: '블랙고객', success: false, danger: true }
    ];

    const LEGACY_CODE_MAP = {
        '201': '420', '202': '400', '203': '220',
        '204': '430', '205': '410', '206': '230'
    };

    const RECEPTION_STATUSES = [
        '전체 상태', '2차 콜 대기', '2차 콜 완료', '할당', '즉시상담',
        '제안완료', 'DB전환', 'DB승인', '예약', '부재', '최종부재', '취소', 'DB반려'
    ];

    const STAFF_ROLES = ['전체', '지사장', '부서 담당', '2차 상담원', '상담원'];

    const MENU_META = {
        monitoring:     { group: '운영 현황', title: '모니터링', desc: '실시간 상담원 상태 · 11대 운영 지표 · 유료/자체 DB 사용 현황 및 상담원별 콜 집계' },
        stats:          { group: '운영 현황', title: '통계확인', desc: '지사별 · 캠페인별 · 담당자별 1차 결과 및 2차 전환 통합 통계와 세부 통화 목록 조회' },
        recordings:     { group: '상담 기록', title: '녹취내역', desc: '전체 · 1차 · 2차 · 자동 · 수동 통화 및 비공개 드라이브 Blob URL 오디오 청취' },
        receptions:     { group: '상담 기록', title: '접수관리', desc: '접수전환 고객 13종 상태 필터 · 2차 콜 대기열 균등 배정 · 메모 · 예약 · DB승인/DB반려' },
        blacklist:      { group: '상담 기록', title: '블랙리스트', desc: '블랙고객 자동 차단 원장 · 인라인 단건 즉시 등록 · 엑셀 일괄 등록 및 3종 엑셀 다운로드' },
        departments:    { group: '관리', title: '부서 관리', desc: '지사 · 부서 조직 편성 및 운영 상태 관리' },
        staff:          { group: '관리', title: '직원 관리', desc: '권한별 회원 등록·비밀번호 관리·담당 2차·2차콜 온오프·단말/앱버전·유료DB 사용 관리' },
        own_db:         { group: 'DB 관리', title: '자체 DB 관리', desc: '월간 DB 등록 달력 · DB파일(캠페인) 만들기 · 파일/직접 입력 업로드 · 웹 다이얼러' },
        own_files:      { group: 'DB 관리', title: '자체 DB파일', desc: '캠페인 파일별 활성/비활성/삭제 · 잔여율 및 결과별 집계 · 미연결 건 재통화 투입' },
        paid_db:        { group: 'DB 관리', title: '유료 DB', desc: '지사별 자체 DB(무료) 대비 유료 DB(연결 통화당 차감) 전환 스위치 및 과금 기준' },
        settings:       { group: '설정', title: '환경설정', desc: '지사 · 할당갯수 · 유지시간 · 자동 스킵 · 앱 최신 버전 · 강제 업데이트 · 서버 재동기화' },
        notices:        { group: '설정', title: '공지사항', desc: '앱 설치 파일 원클릭 내려받기 · 공지 등록/수정 · 삼성/LG 휴대폰 셋팅 및 지사장 매뉴얼' },
        billing_amount: { group: '이용료', title: '사용 금액', desc: '월별 사용 금액 합계 · 유료 DB · 프로그램 사용료 · 고유 발신번호 기준 전화기 일할 정산' },
        program_points: { group: '이용료', title: '프로그램사용포인트', desc: '월 사용료 처리 및 프로그램 사용 포인트 충전 · 차감 내역' },
        paid_db_stats:  { group: '이용료', title: '유료DB사용통계', desc: '지사별 연결 · 10초 · CPA 과금 통계 및 직원별 세부 보기' },
        points_ledger:  { group: '이용료', title: '포인트확인', desc: '잔액 · 기간별 충전/차감 원장 · 관리자 포인트 조정 및 직원별 유료 DB 차감 내역' },
        login_logs:     { group: '이용료', title: '로그인 기록', desc: '기간·검색어·실패 필터별 웹 콘솔 및 안드로이드 앱 접속 보안 감사 로그' }
    };

    const BUILTIN_NOTICES = {
        apk: {
            target: '모든 본사',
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
                        <strong style="color:#111111;">카카오톡으로 링크를 여신 경우 안내:</strong> 카카오톡 내장 브라우저에서는 보안 정책상 <code>.apk</code> 파일 다운로드가 차단될 수 있습니다. 화면 우측 하단 또는 상단 메뉴에서 <strong>[다른 브라우저로 열기]</strong>를 선택해 <strong>크롬(Chrome)</strong> 또는 <strong>삼성 인터넷</strong>으로 전환한 뒤 내려받아 주세요.
                    </div>
                </div>
                <h4>1. 앱 배포 파일 및 권장 사양</h4>
                <ul>
                    <li>설치 파일명: <code>${CFG.APK_FILENAME}</code> (식별자 <code>com.tocall.autodialer</code> · 표시명 <strong>${CFG.BRAND_NAME}</strong>)</li>
                    <li>지원 운영체제: Android 8.0 이상 ~ Android 15</li>
                    <li>보관 위치: 구글 드라이브 <code>05_데이텀투콜_System / 03_투콜_앱배포및공지</code> (비공개 사내 배포 전용 · 최신 파일 자동 서빙)</li>
                    <li>보안 원칙: HTTPS 전용 통신, 전용 로그인 게이트 적용, 서버 SHA-256 검증 완료 후 로컬 녹취 안전 정리</li>
                </ul>
                <h4>2. APK 최초 설치 및 로그인 절차</h4>
                <ol>
                    <li>상단의 <strong>[앱 설치 파일 내려받기 (.apk)]</strong> 버튼을 눌러 최신 설치 파일을 단말기로 내려받습니다.</li>
                    <li>내려받은 파일 실행 시 <strong>[이 출처의 앱 허용]</strong> 설정을 켜고 설치를 완료합니다.</li>
                    <li>앱 실행 후 <strong>[07. 직원 관리]</strong>에 등록된 아이디·비밀번호·발신 전화번호를 입력해 로그인하고 필수 권한을 허용합니다.</li>
                </ol>
                <h4>3. 강제 업데이트 및 중복 기기 로그인 제어</h4>
                <ul>
                    <li><strong>[11. 환경설정]</strong>에서 강제 업데이트를 활성화하면 구버전 단말에 업데이트 안내가 자동 표시됩니다.</li>
                    <li>동일 아이디로 타 단말에 로그인하면 기존 기기는 즉시 자동 로그아웃됩니다.</li>
                </ul>
            `
        },
        samsung: {
            target: '모든 본사',
            title: '삼성 갤럭시폰 통화 자동녹음 · 권한 · 절전 예외 셋팅 가이드',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 삼성 기본 전화 앱 통화 자동녹음 설정 (필수)</h4>
                <ol>
                    <li>기본 <strong>[전화]</strong> 앱 &rarr; 우측 상단 더보기 &rarr; <strong>[설정]</strong> &rarr; <strong>[통화 녹음]</strong></li>
                    <li><strong>[통화 자동 녹음]</strong> 스위치를 <strong>켬</strong>으로 변경하고 녹음 대상을 <strong>[모든 번호]</strong>로 지정합니다.</li>
                    <li>실제 저장 경로: <code>내장 메모리/Recordings/Call</code> (구형 기종: <code>내장 메모리/Call</code>)</li>
                </ol>
                <h4>2. Play 프로텍트 일시 해제 (사내 APK 설치 시)</h4>
                <ol>
                    <li><strong>[Play 스토어]</strong> &rarr; 우측 상단 프로필 &rarr; <strong>[Play 프로텍트]</strong> &rarr; 설정</li>
                    <li><strong>[Play 프로텍트로 앱 검사]</strong>를 일시 해제한 뒤 설치를 완료합니다.</li>
                </ol>
                <h4>3. 필수 권한 및 배터리 제한 없음 설정</h4>
                <ol>
                    <li><strong>[설정] &rarr; [애플리케이션] &rarr; [데이텀투콜] &rarr; [권한]</strong>: 전화 · 통화 기록 · 마이크 · 오디오 파일 · 알림 허용</li>
                    <li><strong>[특별한 접근] &rarr; [전체 파일 접근 권한]</strong> 및 <strong>[다른 앱 위에 표시]</strong>에서 데이텀투콜 허용</li>
                    <li><strong>[배터리]</strong> 항목을 <strong>[제한 없음]</strong>으로 설정해 백그라운드 녹취 자동 업로드를 유지합니다.</li>
                </ol>
            `
        },
        lg: {
            target: '모든 본사',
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
                    <li><strong>[특별한 앱 액세스] &rarr; [다른 앱 위에 그리기]</strong> 및 <strong>[모든 파일 액세스]</strong> 허용</li>
                    <li><strong>[배터리] &rarr; [절전 모드 제외 앱]</strong>에 데이텀투콜 추가 및 Wi-Fi 절전 중 유지(항상) 설정</li>
                </ol>
            `
        },
        manager: {
            target: '지사만',
            title: '지사(지사장)용 데이텀투콜 운영 사용설명서',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 초기 운영 세팅 순서</h4>
                <ol>
                    <li><strong>[06. 부서 관리]</strong>에서 1차 영업팀 · 2차 클로징팀 조직을 구성합니다.</li>
                    <li><strong>[07. 직원 관리]</strong>에서 상담원 계정을 등록(아이디·비밀번호·권한·담당 2차·2차콜 온오프 지정)합니다.</li>
                    <li><strong>[11. 환경설정]</strong>에서 할당갯수(기본 3건), 유지시간(기본 60분), 자동 스킵(기본 30초)을 저장합니다.</li>
                </ol>
                <h4>2. DB 투입 · 실시간 관제 · 2차 균등 분배</h4>
                <ol>
                    <li><strong>[08. 자체 DB 관리]</strong>에서 <strong>[+ DB파일 만들기]</strong>로 파일 업로드 또는 고객 직접 입력을 통해 DB를 등록합니다.</li>
                    <li><strong>[01. 모니터링]</strong>에서 상담원 실시간 상태와 11대 지표, 유료/자체 DB 비중을 확인합니다.</li>
                    <li><strong>[04. 접수관리]</strong>에서 접수전환 건을 선택해 <strong>[선택 &rarr; 2차 콜 대기열]</strong>로 2차 상담원에게 균등 배정합니다.</li>
                    <li><strong>블랙고객</strong> 결과로 저장된 번호는 즉시 <strong>[05. 블랙리스트]</strong>에 자동 등록되어 전 지사 발신에서 차단됩니다.</li>
                </ol>
            `
        }
    };

    function todayStr(offsetDays) {
        const d = new Date();
        if (offsetDays) d.setDate(d.getDate() + offsetDays);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function todayWithWeekday() {
        const d = new Date();
        const wk = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
        return `${todayStr(0)} (${wk})`;
    }

    function nowDateTimeStr() {
        const d = new Date();
        return `${todayStr(0)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    }

    function fileStampStr() {
        const d = new Date();
        return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function escJsArg(s) {
        return esc(String(s == null ? '' : s)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r|\n/g, ' '));
    }

    function validateSpreadsheetFile(file) {
        if (!file || !file.name) return { ok: false, message: '파일을 선택해 주세요.' };
        const blocked = ['html', 'htm', 'svg', 'js', 'mjs', 'exe', 'bat', 'cmd', 'sh', 'php'];
        const segs = String(file.name).toLowerCase().split('.');
        if (segs.length < 2) return { ok: false, message: '확장자가 없는 파일은 업로드할 수 없습니다.' };
        for (let i = 1; i < segs.length; i++) {
            if (blocked.includes(segs[i])) return { ok: false, message: `보안상 차단된 파일 형식(.${segs[i]})입니다.` };
        }
        const ext = segs[segs.length - 1];
        if (!['xls', 'xlsx', 'csv'].includes(ext)) return { ok: false, message: '허용된 엑셀/CSV 형식(.xls, .xlsx, .csv)만 업로드할 수 있습니다.' };
        if (file.size > 15 * 1024 * 1024) return { ok: false, message: '파일 용량은 15MB 이하만 업로드할 수 있습니다.' };
        return { ok: true, ext };
    }

    async function computeSha256HexClient(uint8Bytes) {
        if (!global.crypto || !global.crypto.subtle) return '';
        try {
            const hashBuf = await global.crypto.subtle.digest('SHA-256', uint8Bytes);
            return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (_) {
            return '';
        }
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
    function normalizeBool(v) {
        if (v === true) return true;
        const s = String(v == null ? '' : v).trim().toLowerCase();
        return s === 'true' || s === 'on' || s === 'y' || s === 'yes' || s === '1' || s === '차단' || s === '유료' || s === '보관';
    }
    function cleanVersionText(v, fallback) {
        const cleaned = String(v == null ? '' : v).replace(/\.apk$/i, '').replace(/^v/i, '').trim();
        return cleaned || String(fallback || CFG.APK_VERSION || '1.0.1');
    }
    function normalizeCode(raw) {
        const c = String(raw == null ? '' : raw).trim();
        if (RESULT_CODES.some(r => r.code === c)) return c;
        if (LEGACY_CODE_MAP[c]) return LEGACY_CODE_MAP[c];
        const byLabel = RESULT_CODES.find(r => r.label === c);
        return byLabel ? byLabel.code : '400';
    }
    function codeToLabel(raw) {
        const c = normalizeCode(raw);
        const f = RESULT_CODES.find(r => r.code === c);
        return f ? f.label : '부재';
    }
    function isSuccessCode(raw) {
        const c = normalizeCode(raw);
        return c === '200' || c === '230';
    }

    function createEmptyState() {
        const ym = todayStr(0).slice(0, 7);
        return {
            branchName: '본사 지사',
            settings: {
                allocBatchSize: 3, holdMinutes: 60, autoSkipSec: 30, reassignDays: 3, minRecSec: 5,
                appLatestVersion: CFG.APK_VERSION || '1.0.1', appForceUpdate: false, branchSuspended: false,
                paidDbEnabled: false, paidBillingMode: 'connect', paidUnitPrice: 100, dailyProgramFeePerPhone: 1100,
                paidAppliedAt: ''
            },
            departments: [],
            staff: [],
            campaigns: [],
            dialQueue: [],
            calls: [],
            blacklist: [],
            paidDbStats: [],
            pointsLedger: [],
            loginLogs: [],
            customNotices: [],
            latestApk: null,
            calendarMonth: ym,
            billingMonth: ym
        };
    }

    let state = loadState();
    let currentMenu = 'monitoring';
    let currentNoticeKey = 'apk';
    let selectedReceptions = new Set();
    let selectedBlacklist = new Set();
    let selectedFiles = new Set();
    let pendingUploadRows = null;
    let currentBlobUrl = '';
    let liveSyncOk = false;
    let lastSyncAt = '';
    let apkDownloadBusy = false;
    let monitorIntervalSec = 30;
    let monitorTimerId = null;

    const ui = {
        page: {},
        pageSize: { receptions: 15, blacklist: 15 },
        mon: { q: '', branch: '', dept: '', agent: '', from: '', to: '', result: '' },
        stats: { showCallList: false, badge: '전체' },
        rec: { tab: 'all', includeNoAudio: true, q: '' },
        recp: { tab: 'all', status: '전체 상태', q: '' },
        blk: { branch: '', phone: '', q: '', from: '', to: '' },
        staff: { role: '전체', includeBlocked: false, q: '' },
        ownDb: { selectedDate: '' },
        ownFiles: { status: '전체' },
        paidStats: { drillBranch: '' },
        points: { from: '', to: '' },
        logs: { from: '', to: '', q: '', failOnly: false }
    };

    const dialer = {
        mode: 'auto', phase: 'idle', paused: false, currentLead: null,
        callStartMs: 0, callEndMs: 0, elapsedSec: 0, endLockLeft: 0,
        countdownTimer: null, callTimer: null, lastSavedCallId: null,
        statusText: '대기 중 — [통화시작]을 누르면 자동발신을 시작합니다.'
    };

    function getActiveGasUrl() {
        return (localStorage.getItem(KEY_GAS_OVERRIDE) || CFG.TOCALL_GAS_URL || '').trim();
    }

    function loadState() {
        try { localStorage.removeItem(KEY_STATE_LEGACY_1); } catch (_) {}
        try { localStorage.removeItem(KEY_STATE_LEGACY_2); } catch (_) {}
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
            const ssoName = localStorage.getItem('datum_logged_user') || '';
            if (ssoName) {
                return { authenticated: false, name: ssoName, userId: localStorage.getItem('datum_logged_id') || '', role: '투콜 로그인 필요', token: '', source: 'sso_hint' };
            }
        }
        return { authenticated: false, name: '', userId: '', role: '', token: '', source: 'none' };
    }

    function getCurrentPoints() {
        return state.pointsLedger.length ? Number(state.pointsLedger[state.pointsLedger.length - 1].balance || 0) : 0;
    }

    function getProgramPointsSummary() {
        const list = state.pointsLedger.filter(p => p.category === '프로그램사용' || p.category === '프로그램충전');
        const charged = list.filter(p => p.amount > 0).reduce((a, p) => a + p.amount, 0);
        const used = list.filter(p => p.amount < 0).reduce((a, p) => a + Math.abs(p.amount), 0);
        return { charged, used, remain: Math.max(0, charged - used), rawRemain: charged - used };
    }

    // [TOP 2 / 항목 14] 관리자 권한 판별 · 정산/원장 자동 검산 · 150ms 변경 수치 하이라이트
    const prevMetricSnapshot = new Map();

    function isToCallAdminRole() {
        const u = getToCallUser();
        const role = String(u.role || '').trim();
        return ['최고관리자', '지사장', '관리자', '부서담당'].includes(role);
    }

    function renderLedgerAssertBanner(key, issues) {
        if (!issues || !issues.length || !isToCallAdminRole()) return '';
        return `<div id="tcAssertBanner_${esc(key)}" class="tc-assert-banner" role="status">
            <span>관리자 검산 확인: ${esc(issues.join(' / '))}</span>
            <span style="font-size:11px; color:#666666;">비차단 알림 · 원장 점검 권장</span>
        </div>`;
    }

    function computePointsLedgerAudit() {
        const all = Array.isArray(state.pointsLedger) ? state.pointsLedger : [];
        const totalCharged = all.filter(p => Number(p.amount || 0) > 0).reduce((a, p) => a + Number(p.amount || 0), 0);
        const totalDeducted = all.filter(p => Number(p.amount || 0) < 0).reduce((a, p) => a + Math.abs(Number(p.amount || 0)), 0);
        const expectedNet = totalCharged - totalDeducted;
        const currentBal = getCurrentPoints();
        const issues = [];
        if (all.length > 0 && Math.abs(currentBal - expectedNet) >= 1) {
            issues.push(`현재 잔액(${fmtNum(currentBal)}P) ≠ 총 충전(${fmtNum(totalCharged)}P) - 총 차감(${fmtNum(totalDeducted)}P) [차이 ${fmtNum(Math.abs(currentBal - expectedNet))}P]`);
        }
        for (let i = 1; i < all.length; i++) {
            const prevBal = Number(all[i - 1].balance || 0);
            const delta = Number(all[i].amount || 0);
            const curBal = Number(all[i].balance || 0);
            if (Math.abs((prevBal + delta) - curBal) >= 1) {
                issues.push(`원장 ${i + 1}행 잔액 연속성 불일치 (기대 ${fmtNum(prevBal + delta)}P vs 기록 ${fmtNum(curBal)}P)`);
                break;
            }
        }
        return { ok: issues.length === 0, totalCharged, totalDeducted, expectedNet, currentBal, issues };
    }

    function pulseIfChangedEl(el, metricKey, nextText) {
        if (!el) return;
        const nextStr = String(nextText);
        const prev = prevMetricSnapshot.get(metricKey);
        el.textContent = nextStr;
        prevMetricSnapshot.set(metricKey, nextStr);
        if (prev !== undefined && prev !== nextStr) {
            el.classList.remove('tc-val-updated');
            void el.offsetWidth;
            el.classList.add('tc-val-updated');
        }
    }

    function applyWorkspaceMetricHighlights(rootEl) {
        if (!rootEl) return;
        rootEl.querySelectorAll('[data-metric-key]').forEach(el => {
            const key = el.getAttribute('data-metric-key');
            if (!key) return;
            const nextStr = (el.textContent || '').trim();
            const prev = prevMetricSnapshot.get(key);
            prevMetricSnapshot.set(key, nextStr);
            if (prev !== undefined && prev !== nextStr) {
                el.classList.add('tc-val-updated');
            }
        });
    }

    function updateBadges() {
        const setTxt = (id, v, pulseKey) => {
            const el = document.getElementById(id);
            if (!el) return;
            if (pulseKey) pulseIfChangedEl(el, pulseKey, v);
            else el.textContent = v;
        };
        setTxt('navBadgeOnline', `${state.staff.filter(s => !s.blocked && s.status !== '오프라인').length}명`, 'hdr_online');
        setTxt('navBadgeRec', String(state.calls.filter(c => c.hasRecording).length), 'hdr_rec');
        setTxt('navBadgeRecp', String(state.calls.filter(c => c.resultCode === '200').length), 'hdr_recp');
        setTxt('navBadgeBlk', String(state.blacklist.length), 'hdr_blk');

        const meta = MENU_META[currentMenu] || { group: '운영 현황', title: '모니터링' };
        setTxt('tcBreadcrumb', `${meta.group} > ${meta.title}`);
        setTxt('tcHdrRemainPt', `잔여포인트: ${fmtNum(getCurrentPoints())}점`, 'hdr_remain_pt');
        setTxt('tcHdrProgPt', `프로그램포인트: ${fmtNum(getProgramPointsSummary().remain)}점`, 'hdr_prog_pt');
        setTxt('tcHdrToday', todayWithWeekday());

        const apkVer = state.latestApk ? cleanVersionText(state.latestApk.version, CFG.APK_VERSION) : cleanVersionText(state.settings.appLatestVersion, CFG.APK_VERSION);
        setTxt('tcPinNotice1', `${CFG.BRAND_NAME} 최신 앱 설치 파일(v${apkVer}) 내려받기 안내`);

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

    // ── 공통 CSV(UTF-8 BOM) 엑셀 다운로드 유틸리티 (9개 메뉴 공통 · 수식 인젝션 방어) ──
    function sanitizeCsvCell(v) {
        const s = String(v == null ? '' : v);
        const neutralized = /^[=+\-@\t\r]/.test(s) ? ("'" + s) : s;
        return `"${neutralized.replace(/"/g, '""')}"`;
    }

    function exportCsvExcel(menuLabel, headers, rows) {
        const safeMenu = String(menuLabel || '내보내기').replace(/[\\/:*?"<>|\s]+/g, '_');
        const filename = `데이텀투콜_${safeMenu}_${fileStampStr()}.csv`;
        const lines = [headers.map(sanitizeCsvCell).join(',')].concat((rows || []).map(r => r.map(sanitizeCsvCell).join(',')));
        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            try { document.body.removeChild(a); } catch (_) {}
            try { URL.revokeObjectURL(url); } catch (_) {}
        }, 1500);
        return filename;
    }

    // ── 공통 페이지네이션 유틸리티 ──
    function getPageSize(menuKey) {
        return Number(ui.pageSize[menuKey] || 30);
    }
    function getPage(menuKey) {
        return Math.max(1, Number(ui.page[menuKey] || 1));
    }
    function paginateList(list, menuKey) {
        const size = getPageSize(menuKey);
        const total = list.length;
        const totalPages = Math.max(1, Math.ceil(total / size));
        const cur = Math.min(getPage(menuKey), totalPages);
        ui.page[menuKey] = cur;
        const start = (cur - 1) * size;
        return { slice: list.slice(start, start + size), page: cur, totalPages, total, size };
    }
    function renderPageSizeSelect(menuKey, include15) {
        const cur = getPageSize(menuKey);
        const opts = include15 ? [15, 30, 50, 100] : [30, 50, 100];
        return `<select aria-label="표시 건수" onchange="ToCallApp.setPageSize('${menuKey}', Number(this.value))" class="tc-select" style="width:124px; min-height:34px; padding:4px 8px; font-size:12px;">${opts.map(n => `<option value="${n}" ${cur === n ? 'selected' : ''}>${n}개씩 보기</option>`).join('')}</select>`;
    }
    function renderPaginationHtml(menuKey, pg) {
        const cur = pg.page, max = pg.totalPages;
        const nums = [];
        const from = Math.max(1, cur - 2), to = Math.min(max, from + 4);
        for (let i = from; i <= to; i++) nums.push(i);
        return `<div class="tc-pagination" aria-label="페이지 이동">
            <button type="button" class="tc-page-btn" ${cur <= 1 ? 'disabled' : ''} onclick="ToCallApp.setPage('${menuKey}', 1)">처음</button>
            <button type="button" class="tc-page-btn" ${cur <= 1 ? 'disabled' : ''} onclick="ToCallApp.setPage('${menuKey}', ${cur - 1})">이전</button>
            ${nums.map(n => `<button type="button" class="tc-page-btn ${n === cur ? 'is-active' : ''}" onclick="ToCallApp.setPage('${menuKey}', ${n})">${n}</button>`).join('')}
            <button type="button" class="tc-page-btn" ${cur >= max ? 'disabled' : ''} onclick="ToCallApp.setPage('${menuKey}', ${cur + 1})">다음</button>
            <button type="button" class="tc-page-btn" ${cur >= max ? 'disabled' : ''} onclick="ToCallApp.setPage('${menuKey}', ${max})">끝</button>
            <span class="tnum" style="margin-left:8px; font-size:11.5px; color:#666666;">총 ${fmtNum(pg.total)}건 (${cur}/${max}쪽)</span>
        </div>`;
    }

    // ── GAS 실서버 통신 엔진 (세션 만료 401 자동 로그인 게이트 유도) ──
    function handleSessionExpiredUi(msg) {
        localStorage.removeItem(KEY_TOKEN);
        liveSyncOk = false;
        updateBadges();
        const err = document.getElementById('tcLoginError');
        if (err && msg) {
            err.textContent = msg;
            err.classList.remove('hidden');
        }
        openLoginGate();
    }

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
        const json = await resp.json();
        if (json && (json.sessionExpired || json.code === 401) && route !== 'auth/login_v2') {
            handleSessionExpiredUi(json.error || '인증 세션이 만료되었습니다. 다시 로그인해 주세요.');
        }
        return json;
    }

    async function fetchPublicAppLatest() {
        const url = getActiveGasUrl();
        if (!url) return;
        try {
            const sep = url.indexOf('?') > -1 ? '&' : '?';
            const resp = await fetch(`${url}${sep}route=app/latest`, { method: 'GET' });
            if (!resp.ok) return;
            const res = await resp.json();
            if (res && res.ok) {
                state.latestApk = {
                    fileName: res.fileName || CFG.APK_FILENAME,
                    version: cleanVersionText(res.versionName, CFG.APK_VERSION),
                    sizeBytes: Number(res.sizeBytes || 0),
                    sha256: String(res.sha256 || ''),
                    updatedAt: String(res.updatedAt || '')
                };
                updateBadges();
                if (currentMenu === 'notices') renderCurrent();
            }
        } catch (_) {}
    }

    async function hydrateFromLiveGas() {
        const url = getActiveGasUrl();
        if (!url) return false;
        if (!localStorage.getItem(KEY_TOKEN)) {
            liveSyncOk = false;
            updateBadges();
            openLoginGate();
            return false;
        }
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
                    if (st.paidUnitPrice != null) state.settings.paidUnitPrice = Number(st.paidUnitPrice) || 100;
                    if (st.dailyProgramFeePerPhone != null) state.settings.dailyProgramFeePerPhone = Number(st.dailyProgramFeePerPhone) || 1100;
                    if (st.branchName) state.branchName = String(st.branchName);
                }
                if (res.latestApk) state.latestApk = res.latestApk;

                if (Array.isArray(res.departments)) {
                    state.departments = res.departments.map(d => ({
                        id: String(d['부서ID'] || ''), name: String(d['부서명'] || ''),
                        manager: String(d['책임자'] || ''), active: String(d['상태'] || '운영중') !== '중지',
                        note: String(d['비고'] || ''), regAt: String(d['등록일시'] || ''),
                        branch: String(d['지사명'] || state.branchName)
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
                        const code = normalizeCode(c['결과코드'] || c['결과명']);
                        const recFileId = String(c['녹취파일ID'] || '').trim();
                        const recFileName = String(c['녹취파일명'] || '').trim();
                        return {
                            callId: cid,
                            receptionId: String(rc['접수ID'] || ''),
                            calledAt: String(c['통화일시'] || ''),
                            branch: String(c['지사명'] || state.branchName),
                            dept: String(c['부서명'] || ''),
                            campaignName: String(c['캠페인명'] || ''),
                            agent: String(c['담당자'] || ''),
                            stage: String(c['구분'] || '1차'),
                            dialType: String(c['발신방식'] || '자동'),
                            customerName: String(c['고객명'] || ''),
                            phone: String(c['전화번호'] || ''),
                            resultCode: code,
                            resultLabel: codeToLabel(code),
                            durationSec: Number(c['통화초'] || 0) || 0,
                            isPaid: normalizeBool(c['유료여부']),
                            hasRecording: Boolean(recFileId || recFileName),
                            recFileId, recFileName,
                            secondOwner: String(rc['담당2차'] || ''),
                            secondStatus: String(rc['2차상태'] || (code === '200' ? '2차 콜 대기' : '')),
                            reserveAt: String(rc['예약일시'] || ''),
                            memo: String(rc['상담메모'] || c['상담메모'] || '')
                        };
                    }).filter(c => c.callId).reverse();
                }

                if (Array.isArray(res.campaigns)) {
                    state.campaigns = res.campaigns.map(cp => ({
                        id: String(cp['캠페인ID'] || ''), name: String(cp['캠페인명'] || ''),
                        dept: String(cp['부서명'] || '공통(부서 구분 없음)'), regDate: String(cp['등록일'] || ''),
                        fileName: String(cp['파일명'] || ''), totalRows: Number(cp['총건수'] || 0) || 0,
                        dialedRows: Number(cp['발신완료'] || 0) || 0, absentRows: Number(cp['부재수'] || 0) || 0,
                        forwardRows: Number(cp['돌림수'] || 0) || 0, status: String(cp['상태'] || '활성'),
                        reuseAbsent: normalizeBool(cp['부재재사용']), reuseForward: normalizeBool(cp['돌림재사용']),
                        isPaid: normalizeBool(cp['유료여부']), branch: String(cp['지사명'] || state.branchName),
                        sourceType: String(cp['구분'] || '파일 업로드'), uploader: String(cp['올린사람'] || '관리자'),
                        dupExcluded: Number(cp['중복제외'] || 0) || 0, archived: normalizeBool(cp['보관함']),
                        memo: String(cp['메모'] || '')
                    })).filter(cp => cp.id || cp.name);
                }

                if (Array.isArray(res.dialQueue)) {
                    state.dialQueue = res.dialQueue.map(q => ({
                        id: String(q['대상ID'] || ''), campaignId: String(q['캠페인ID'] || ''),
                        campaignName: String(q['캠페인명'] || ''), name: String(q['고객명'] || ''),
                        phone: String(q['전화번호'] || ''), birth: String(q['생년월일'] || ''),
                        gender: String(q['성별'] || ''), age: String(q['나이'] || ''),
                        address: String(q['주소'] || ''), isPaid: normalizeBool(q['유료여부']),
                        status: String(q['배정상태'] || '대기'), assignedTo: String(q['배정담당자'] || ''),
                        memo: String(q['메모'] || '')
                    })).filter(q => q.phone);
                }

                if (Array.isArray(res.staff)) {
                    const today = todayStr(0);
                    state.staff = res.staff.map(s => {
                        const name = String(s['성명'] || '').trim();
                        const todayAgentCalls = state.calls.filter(c => c.agent === name && String(c.calledAt || '').startsWith(today));
                        return {
                            id: String(s['직원ID'] || ''), userId: String(s['아이디'] || ''), name,
                            dept: String(s['부서명'] || ''), role: String(s['권한등급'] || '상담원'),
                            secondOwner: String(s['담당2차'] || '-'), secondCallOn: normalizeBool(s['2차콜ON']),
                            callerNo: String(s['발신번호'] || '-'), deviceModel: String(s['단말모델'] || '미등록'),
                            appVersion: cleanVersionText(s['앱버전'], CFG.APK_VERSION),
                            status: String(s['실시간상태'] || '오프라인'), blocked: normalizeBool(s['차단여부']),
                            lastLoginAt: String(s['최근접속일시'] || ''),
                            contactPhone: String(s['대표연락처'] || ''),
                            hqName: String(s['본사명'] || '본사'),
                            branch: String(s['지사명'] || state.branchName),
                            paidDbAllowed: normalizeBool(s['유료DB사용']),
                            regDate: String(s['등록일'] || ''),
                            todayCalls: todayAgentCalls.length,
                            todaySuccess: todayAgentCalls.filter(c => isSuccessCode(c.resultCode)).length,
                            todayFail: todayAgentCalls.filter(c => !isSuccessCode(c.resultCode)).length,
                            todayTalkSec: todayAgentCalls.reduce((a, c) => a + (Number(c.durationSec) || 0), 0)
                        };
                    }).filter(s => s.userId || s.name);
                }

                if (Array.isArray(res.blacklist)) {
                    state.blacklist = res.blacklist.map(b => ({
                        id: String(b['블랙ID'] || ''), phone: String(b['전화번호'] || ''),
                        reason: String(b['차단사유'] || ''), source: String(b['등록경로'] || ''),
                        regBy: String(b['등록자'] || ''), regAt: String(b['등록일시'] || ''),
                        branch: String(b['지사명'] || '전체 공통'), name: String(b['이름'] || ''),
                        memo: String(b['메모'] || '')
                    })).filter(b => b.phone);
                }

                if (Array.isArray(res.paidDbStats)) {
                    state.paidDbStats = res.paidDbStats.map(p => ({
                        id: String(p['집계ID'] || ''), at: String(p['통화일시'] || ''),
                        callId: String(p['콜ID'] || ''), campaignName: String(p['캠페인명'] || ''),
                        agent: String(p['담당자'] || ''), phone: String(p['전화번호'] || ''),
                        durationSec: Number(p['통화초'] || 0) || 0, resultCode: normalizeCode(p['결과코드']),
                        mode: String(p['과금기준'] || 'connect'), amount: Number(p['과금금액'] || 0) || 0,
                        branch: String(p['지사명'] || state.branchName)
                    }));
                }

                if (Array.isArray(res.pointsLedger)) {
                    state.pointsLedger = res.pointsLedger.map(pt => ({
                        id: String(pt['원장ID'] || ''), date: String(pt['일시'] || ''),
                        type: String(pt['유형'] || ''), category: String(pt['항목'] || ''),
                        amount: Number(pt['변동포인트'] || 0) || 0, balance: Number(pt['거래후잔액'] || 0) || 0,
                        note: String(pt['비고'] || ''), actor: String(pt['처리자'] || ''),
                        branch: String(pt['지사명'] || state.branchName)
                    })).filter(pt => pt.id || pt.date);
                }

                if (Array.isArray(res.loginLogs)) {
                    state.loginLogs = res.loginLogs.map(lg => ({
                        at: String(lg['접속일시'] || ''), userId: String(lg['아이디'] || ''),
                        name: String(lg['성명'] || ''), channel: String(lg['채널'] || ''),
                        device: String(lg['단말정보'] || ''), appVer: cleanVersionText(lg['앱버전'], '-'),
                        ip: String(lg['IP'] || ''), result: String(lg['결과'] || ''),
                        branch: String(lg['지사명'] || state.branchName)
                    })).filter(lg => lg.at || lg.userId).reverse();
                }

                if (Array.isArray(res.notices)) {
                    state.customNotices = res.notices.map(n => ({
                        id: String(n['공지ID'] || ''), category: String(n['구분'] || '일반'),
                        target: String(n['열람대상'] || '모든 본사'), title: String(n['제목'] || ''),
                        body: String(n['내용'] || ''), author: String(n['작성자'] || '관리자'),
                        createdAt: String(n['등록일시'] || ''), updatedAt: String(n['수정일시'] || '')
                    })).filter(n => n.id && n.title);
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

    function openLoginGate() {
        const closeBtn = document.getElementById('tcLoginCloseBtn');
        const u = getToCallUser();
        if (closeBtn) closeBtn.classList.toggle('hidden', !u.authenticated);
        openModal('tcLoginGate');
    }

    function logoutSession() {
        if (!confirm('데이텀투콜 세션에서 로그아웃하시겠습니까?')) return;
        const curTok = localStorage.getItem(KEY_TOKEN) || '';
        if (curTok) {
            callToCallGas('auth/logout', { token: curTok }).catch(() => {});
        }
        localStorage.removeItem(KEY_TOKEN);
        localStorage.removeItem(KEY_UID);
        localStorage.removeItem(KEY_USER);
        localStorage.removeItem(KEY_ROLE);
        liveSyncOk = false;
        updateBadges();
        openLoginGate();
    }

    async function submitStandaloneLogin(ev) {
        ev.preventDefault();
        const username = document.getElementById('tcLoginId').value.trim();
        const password = document.getElementById('tcLoginPw').value.trim();
        const errEl = document.getElementById('tcLoginError');
        const btn = document.getElementById('tcLoginSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const res = await callToCallGas('auth/login_v2', {
                username, password, deviceModel: 'WebConsole', channel: '웹 콘솔', appVersion: CFG.APK_VERSION
            });
            if (res && res.ok) {
                localStorage.setItem(KEY_TOKEN, res.token || '');
                localStorage.setItem(KEY_UID, res.userId || username);
                localStorage.setItem(KEY_USER, res.name || username);
                localStorage.setItem(KEY_ROLE, res.role || '관리자');
                closeModal('tcLoginGate');
                updateBadges();
                hydrateFromLiveGas();
            } else if (errEl) {
                errEl.textContent = (res && res.error) ? res.error : '로그인에 실패했습니다.';
                errEl.classList.remove('hidden');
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
            if (res && (res.success || res.ok) && res.base64) {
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

    function pageHeaderHtml(menuKey, extraToolbarHtml) {
        const m = MENU_META[menuKey] || { title: menuKey, desc: '' };
        return `<div class="tc-page-head"><div><h1 class="tc-page-title">${esc(m.title)}</h1><p class="tc-page-desc">${esc(m.desc)}</p></div><div class="tc-toolbar">${extraToolbarHtml || ''}</div></div>`;
    }

    function getUniqueBranches() {
        const set = new Set([state.branchName || '본사 지사']);
        state.departments.forEach(d => { if (d.branch) set.add(d.branch); });
        state.staff.forEach(s => { if (s.branch) set.add(s.branch); });
        state.calls.forEach(c => { if (c.branch) set.add(c.branch); });
        state.blacklist.forEach(b => { if (b.branch && b.branch !== '전체 공통') set.add(b.branch); });
        return Array.from(set);
    }

    // =========================================================================
    // [01] 모니터링
    // =========================================================================
    function getFilteredMonitoringCalls() {
        const f = ui.mon;
        return state.calls.filter(c => {
            if (f.branch && c.branch !== f.branch) return false;
            if (f.dept && c.dept !== f.dept) return false;
            if (f.agent && c.agent !== f.agent) return false;
            if (f.result && c.resultLabel !== f.result) return false;
            if (f.from && String(c.calledAt || '').slice(0, 10) < f.from) return false;
            if (f.to && String(c.calledAt || '').slice(0, 10) > f.to) return false;
            if (f.q) {
                const hay = `${c.agent} ${c.customerName} ${c.phone} ${c.campaignName} ${c.memo}`.toLowerCase();
                if (!hay.includes(f.q.toLowerCase())) return false;
            }
            return true;
        });
    }

    function renderMonitoring() {
        const calls = getFilteredMonitoringCalls();
        const totalCalls = calls.length;
        const successCalls = calls.filter(c => isSuccessCode(c.resultCode)).length;
        const failCalls = totalCalls - successCalls;
        const successRate = totalCalls ? ((successCalls / totalCalls) * 100).toFixed(1) : '0.0';
        const totalTalkSec = calls.reduce((a, c) => a + (Number(c.durationSec) || 0), 0);
        const avgTalkSec = totalCalls ? Math.round(totalTalkSec / totalCalls) : 0;
        const consultSec = calls.filter(c => isSuccessCode(c.resultCode)).reduce((a, c) => a + (Number(c.durationSec) || 0), 0);
        const blackCount = calls.filter(c => c.resultCode === '210').length;
        const activeAgents = state.staff.filter(s => !s.blocked && s.status !== '오프라인').length;
        const activeBranches = new Set(state.staff.filter(s => !s.blocked).map(s => s.branch || state.branchName)).size;
        const remainDb = state.dialQueue.filter(q => q.status === '대기').length + state.campaigns.reduce((a, c) => a + Math.max(0, c.totalRows - c.dialedRows), 0);

        const paidCalls = calls.filter(c => c.isPaid);
        const freeCalls = calls.filter(c => !c.isPaid);
        const paidUsedAmt = state.paidDbStats.reduce((a, x) => a + (Number(x.amount) || 0), 0);

        const kpis = [
            { label: '잔여DB', val: `${fmtNum(remainDb)}건`, sub: '발신 대기 합계', dark: true },
            { label: '총 통화', val: `${fmtNum(totalCalls)}건`, sub: '조회 기간 전체' },
            { label: '성공', val: `${fmtNum(successCalls)}건`, sub: '접수전환·가망고객' },
            { label: '실패', val: `${fmtNum(failCalls)}건`, sub: '거절·부재·결번·돌림' },
            { label: '성공률', val: `${successRate}%`, sub: '총 통화 대비' },
            { label: '평균 통화(초)', val: `${fmtNum(avgTalkSec)}초`, sub: fmtSec(avgTalkSec) },
            { label: '총 통화시간', val: fmtSec(totalTalkSec), sub: `${fmtNum(totalTalkSec)}초 누적` },
            { label: '총 상담시간', val: fmtSec(consultSec), sub: '성공 통화 합산' },
            { label: '블랙고객 발생', val: `${fmtNum(blackCount)}건`, sub: '자동 차단 연동' },
            { label: '활성 상담원 수', val: `${activeAgents}명`, sub: `전체 ${state.staff.length}명 중` },
            { label: '활성 지사 수', val: `${activeBranches}개`, sub: state.settings.branchSuspended ? '발신 중지' : '정상 운영' }
        ];

        const staffList = state.staff.filter(s => {
            if (ui.mon.branch && s.branch !== ui.mon.branch) return false;
            if (ui.mon.dept && s.dept !== ui.mon.dept) return false;
            if (ui.mon.agent && s.name !== ui.mon.agent) return false;
            return true;
        });
        const pgStaff = paginateList(staffList, 'monitoring');

        const agentCardsHtml = pgStaff.slice.length
            ? `<div class="tc-agent-grid">${pgStaff.slice.map(s => `
                <div class="tc-agent-card ${s.status === '통화중' || s.status === '발신중' ? 'state-calling' : ''}">
                    <div class="tc-agent-top">
                        <div><strong style="font-size:13.5px;">${esc(s.name)}</strong><span class="tnum" style="font-size:11px; color:#888888; margin-left:5px;">${esc(s.userId)}</span></div>
                        <span class="tc-status-pill ${s.blocked ? 'is-danger' : (s.status === '통화중' || s.status === '발신중' ? 'is-solid' : '')}">${esc(s.blocked ? '차단' : (s.status || '오프라인'))}</span>
                    </div>
                    <div style="font-size:11.5px; color:#666666;">${esc(s.branch)} · ${esc(s.dept || '미배정')} · ${esc(s.role)}</div>
                    <div class="tnum" style="display:flex; justify-content:space-between; font-size:11.5px; padding-top:6px; border-top:1px solid #E5E5E5;">
                        <span>성공 ${s.todaySuccess || 0}</span><span>실패 ${s.todayFail || 0}</span><strong>갱신 ${esc((s.lastLoginAt || '-').slice(11, 16) || '-')}</strong>
                    </div>
                </div>`).join('')}</div>${renderPaginationHtml('monitoring', pgStaff)}`
            : `<div class="tc-panel-surface" style="text-align:center; padding:28px; font-size:12.5px; color:#888888;">등록된 내역이 없습니다.</div>`;

        const maxCalls = Math.max(1, ...staffList.map(s => (s.todayCalls || 0)));
        const chartHtml = staffList.length
            ? staffList.map(s => {
                const avg = s.todayCalls ? Math.round((s.todayTalkSec || 0) / s.todayCalls) : 0;
                return `<div class="tc-bar-row" style="grid-template-columns:110px minmax(0,1fr) 170px;">
                    <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(s.name)}</span>
                    <div class="tc-bar-track"><div class="tc-bar-fill" style="width:${Math.round(((s.todayCalls || 0) / maxCalls) * 100)}%;"></div></div>
                    <span class="tnum" style="text-align:right; font-size:11.5px;">성공 ${s.todaySuccess || 0} · 실패 ${s.todayFail || 0} · 평균 ${avg}초</span>
                </div>`;
            }).join('')
            : `<div style="padding:24px; text-align:center; font-size:12.5px; color:#888888;">등록된 내역이 없습니다.</div>`;

        const branches = getUniqueBranches();
        return `
            ${pageHeaderHtml('monitoring', `
                <button type="button" onclick="ToCallApp.syncLiveNow()" class="tc-btn tc-btn-xs">새로고침</button>
                <select aria-label="자동 갱신 주기" onchange="ToCallApp.setMonitorInterval(Number(this.value))" class="tc-select" style="width:118px; min-height:34px; padding:4px 8px; font-size:12px;">
                    <option value="30" ${monitorIntervalSec === 30 ? 'selected' : ''}>30초 갱신</option>
                    <option value="10" ${monitorIntervalSec === 10 ? 'selected' : ''}>10초 갱신</option>
                    <option value="0" ${monitorIntervalSec === 0 ? 'selected' : ''}>수동</option>
                </select>
                ${renderPageSizeSelect('monitoring', false)}
            `)}
            <form onsubmit="ToCallApp.applyMonitorFilter(event)" class="tc-filter-bar">
                <input type="text" id="monQ" value="${esc(ui.mon.q)}" placeholder="검색어 (이름·번호·캠페인)" class="tc-input" style="min-width:170px;">
                <select id="monBranch" class="tc-select"><option value="">전체 지사</option>${branches.map(b => `<option value="${esc(b)}" ${ui.mon.branch === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
                <select id="monDept" class="tc-select"><option value="">전체 부서</option>${state.departments.map(d => `<option value="${esc(d.name)}" ${ui.mon.dept === d.name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
                <select id="monAgent" class="tc-select"><option value="">전체 담당자</option>${state.staff.map(s => `<option value="${esc(s.name)}" ${ui.mon.agent === s.name ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
                <input type="date" id="monFrom" value="${esc(ui.mon.from)}" class="tc-input tnum">
                <input type="date" id="monTo" value="${esc(ui.mon.to)}" class="tc-input tnum">
                <select id="monResult" class="tc-select"><option value="">전체 결과</option>${RESULT_CODES.map(r => `<option value="${esc(r.label)}" ${ui.mon.result === r.label ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
                <button type="submit" class="tc-btn tc-btn-xs">검색</button>
                <button type="button" onclick="ToCallApp.resetMonitorFilter()" class="tc-btn tc-btn-secondary tc-btn-xs">초기화</button>
            </form>
            <div class="tc-kpi-grid">${kpis.map((k, idx) => `<div class="tc-kpi-card ${k.dark ? 'is-dark' : ''}"><span class="tc-kpi-label">${esc(k.label)}</span><strong class="tc-kpi-val tnum" data-metric-key="mon_kpi_${idx}">${esc(k.val)}</strong><span class="tc-kpi-sub">${esc(k.sub)}</span></div>`).join('')}</div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">상담원 현재 상태 카드</h2><span class="tnum" style="font-size:12px; color:#666666;">오프라인 · 대기 · 발신중 · 통화중 · 후처리</span></div>
                ${agentCardsHtml}
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">유료 DB · 자체 DB(무료) 사용 요약</h2><span class="tnum" style="font-size:12px; color:#666666;">유료 스위치: ${state.settings.paidDbEnabled ? '사용중' : '자체 DB 전용'}</span></div>
                <div class="tc-kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(190px, 1fr));">
                    <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 통화 건수</span><strong class="tc-kpi-val">${fmtNum(paidCalls.length)}건</strong><span class="tc-kpi-sub">유료 DB 배정 통화</span></div>
                    <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 차감 합계</span><strong class="tc-kpi-val">${fmtNum(paidUsedAmt)}P</strong><span class="tc-kpi-sub">건당 ${fmtNum(state.settings.paidUnitPrice)}P 기준</span></div>
                    <div class="tc-kpi-card"><span class="tc-kpi-label">자체 DB(무료) 통화</span><strong class="tc-kpi-val">${fmtNum(freeCalls.length)}건</strong><span class="tc-kpi-sub">추가 과금 0P</span></div>
                    <div class="tc-kpi-card"><span class="tc-kpi-label">현재 보유 잔여포인트</span><strong class="tc-kpi-val">${fmtNum(getCurrentPoints())}P</strong><span class="tc-kpi-sub">실시간 원장 잔액</span></div>
                </div>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">상담원별 콜 현황 (성공 · 실패 · 평균 통화초)</h2><span class="tnum" style="font-size:11.5px; color:#888888;">실시간 집계</span></div>
                ${chartHtml}
            </div>`;
    }

    // =========================================================================
    // [02] 통계확인 (3단 통계 + 요약 바 + 세부 통화 목록 토글 + 엑셀 다운로드)
    // =========================================================================
    function buildStatGroupRows(mode) {
        const map = {};
        state.calls.forEach(c => {
            const key = mode === 'branch' ? (c.branch || state.branchName)
                : (mode === 'campaign' ? (c.campaignName || '미분류') : `${c.branch || state.branchName} / ${c.agent || '미지정'}`);
            if (!map[key]) {
                map[key] = {
                    key, total: 0, success: 0, fail: 0,
                    c200: 0, c230: 0, c220: 0, c420: 0, c430: 0, c400: 0, c410: 0, c210: 0,
                    dbTarget: 0, dbConv: 0,
                    sWait: 0, sAlloc: 0, sImm: 0, sProp: 0, sAppr: 0, sRes: 0, sAbs: 0, sFinAbs: 0, sCancel: 0, sRej: 0
                };
            }
            const g = map[key];
            g.total++;
            if (isSuccessCode(c.resultCode)) g.success++; else g.fail++;
            const fKey = 'c' + c.resultCode;
            if (g[fKey] !== undefined) g[fKey]++;
            if (c.resultCode === '200') {
                g.dbTarget++;
                const st = c.secondStatus || '2차 콜 대기';
                if (st === 'DB승인' || st === 'DB전환') g.dbConv++;
                if (st === '2차 콜 대기' || st === '대기') g.sWait++;
                else if (st === '할당') g.sAlloc++;
                else if (st === '즉시상담') g.sImm++;
                else if (st === '제안완료') g.sProp++;
                else if (st === 'DB승인') g.sAppr++;
                else if (st === '예약') g.sRes++;
                else if (st === '부재') g.sAbs++;
                else if (st === '최종부재') g.sFinAbs++;
                else if (st === '취소') g.sCancel++;
                else if (st === 'DB반려') g.sRej++;
            }
        });
        return Object.values(map);
    }

    function renderStatTable(title, rows) {
        return `<div class="tc-card">
            <div class="tc-card-head"><h2 class="tc-card-title">${esc(title)}</h2><span class="tnum" style="font-size:11.5px; color:#666666;">${rows.length}건</span></div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:1360px;">
                <thead><tr>
                    <th>구분</th><th class="num">총 통화</th>
                    <th class="num">접수전환</th><th class="num">가망고객</th><th class="num">전화돌림</th><th class="num">상담 중 거절</th>
                    <th class="num">본인아님</th><th class="num">부재</th><th class="num">결번</th><th class="num">블랙고객</th>
                    <th class="num">DB대상수</th><th class="num">DB전환수</th><th class="num">DB전환율</th>
                    <th class="num">대기</th><th class="num">할당</th><th class="num">즉시상담</th><th class="num">제안완료</th>
                    <th class="num">DB승인</th><th class="num">예약</th><th class="num">부재</th><th class="num">최종부재</th><th class="num">취소</th><th class="num">DB반려</th>
                </tr></thead>
                <tbody>${rows.length ? rows.map(r => {
                    const rate = r.dbTarget ? ((r.dbConv / r.dbTarget) * 100).toFixed(1) : '0.0';
                    return `<tr>
                        <td style="font-weight:600;">${esc(r.key)}</td><td class="num tnum" style="font-weight:700;">${r.total}</td>
                        <td class="num tnum" style="font-weight:700;">${r.c200}</td><td class="num tnum">${r.c230}</td><td class="num tnum">${r.c220}</td><td class="num tnum">${r.c420}</td>
                        <td class="num tnum">${r.c430}</td><td class="num tnum">${r.c400}</td><td class="num tnum">${r.c410}</td><td class="num tnum" style="color:#9B1C1C;">${r.c210}</td>
                        <td class="num tnum">${r.dbTarget}</td><td class="num tnum" style="font-weight:700;">${r.dbConv}</td><td class="num tnum">${rate}%</td>
                        <td class="num tnum">${r.sWait}</td><td class="num tnum">${r.sAlloc}</td><td class="num tnum">${r.sImm}</td><td class="num tnum">${r.sProp}</td>
                        <td class="num tnum" style="font-weight:700;">${r.sAppr}</td><td class="num tnum">${r.sRes}</td><td class="num tnum">${r.sAbs}</td><td class="num tnum">${r.sFinAbs}</td><td class="num tnum">${r.sCancel}</td><td class="num tnum" style="color:#9B1C1C;">${r.sRej}</td>
                    </tr>`;
                }).join('') : `<tr><td colspan="23" class="center" style="padding:28px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
        </div>`;
    }

    function renderStats() {
        const total = state.calls.length;
        const succ = state.calls.filter(c => isSuccessCode(c.resultCode)).length;
        const fail = total - succ;
        const recpCnt = state.calls.filter(c => c.resultCode === '200').length;
        const recpRate = total ? ((recpCnt / total) * 100).toFixed(1) : '0.0';
        const dbConvCnt = state.calls.filter(c => c.resultCode === '200' && (c.secondStatus === 'DB승인' || c.secondStatus === 'DB전환')).length;
        const dbConvRate = recpCnt ? ((dbConvCnt / recpCnt) * 100).toFixed(1) : '0.0';

        const branchRows = buildStatGroupRows('branch');
        const cmpRows = buildStatGroupRows('campaign');
        const agentRows = buildStatGroupRows('agent');

        // [02. 통계확인] 행·열 합계 자동 검산 (1건 이상 차이 시 관리자 비차단 알림)
        const statIssues = [];
        if (succ + fail !== total) statIssues.push(`성공(${succ})+실패(${fail}) ≠ 총 통화(${total})`);
        const sumRows = (arr) => arr.reduce((a, r) => a + Number(r.total || 0), 0);
        if (sumRows(branchRows) !== total) statIssues.push(`지사별 합계(${sumRows(branchRows)}건) ≠ 총 통화(${total}건)`);
        if (sumRows(cmpRows) !== total) statIssues.push(`캠페인별 합계(${sumRows(cmpRows)}건) ≠ 총 통화(${total}건)`);
        if (sumRows(agentRows) !== total) statIssues.push(`담당자별 합계(${sumRows(agentRows)}건) ≠ 총 통화(${total}건)`);
        branchRows.forEach(r => {
            const codeSum = r.c200 + r.c230 + r.c220 + r.c420 + r.c430 + r.c400 + r.c410 + r.c210;
            if (codeSum !== r.total) statIssues.push(`${r.key} 결과열 합계(${codeSum}) ≠ 행 합계(${r.total})`);
        });

        const badgeDefs = ['전체', '정상통화'].concat(RESULT_CODES.map(r => r.label));
        const badgeCount = (lbl) => {
            if (lbl === '전체') return state.calls.length;
            if (lbl === '정상통화') return state.calls.filter(c => Number(c.durationSec || 0) >= 5).length;
            return state.calls.filter(c => c.resultLabel === lbl).length;
        };
        const detailCalls = state.calls.filter(c => {
            if (ui.stats.badge === '전체') return true;
            if (ui.stats.badge === '정상통화') return Number(c.durationSec || 0) >= 5;
            return c.resultLabel === ui.stats.badge;
        });
        const pgDetail = paginateList(detailCalls, 'stats');

        return `
            ${pageHeaderHtml('stats', `
                <button type="button" onclick="ToCallApp.exportStatsExcel()" class="tc-btn tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('stats', false)}
            `)}
            ${renderLedgerAssertBanner('stats', statIssues)}
            <div class="tc-summary-strip">
                <span>총 통화: <strong data-metric-key="stat_total">${fmtNum(total)}건</strong></span>
                <span>성공 / 실패: <strong data-metric-key="stat_sf">${fmtNum(succ)} / ${fmtNum(fail)}건</strong></span>
                <span>접수전환율: <strong data-metric-key="stat_recprate">${recpRate}%</strong></span>
                <span>대상수: <strong data-metric-key="stat_recp">${fmtNum(recpCnt)}건</strong></span>
                <span>DB전환수: <strong data-metric-key="stat_dbconv">${fmtNum(dbConvCnt)}건</strong></span>
                <span>DB전환율: <strong data-metric-key="stat_dbconvrate">${dbConvRate}%</strong></span>
            </div>
            ${renderStatTable('지사별 통계', branchRows)}
            ${renderStatTable('캠페인별 통계', cmpRows)}
            ${renderStatTable('지사별 담당자 통계', agentRows)}
            <div class="tc-card">
                <div class="tc-card-head">
                    <button type="button" onclick="ToCallApp.toggleStatsCallList()" class="tc-btn tc-btn-outline tc-btn-xs">${ui.stats.showCallList ? '통화 목록 접기' : '통화 목록 보기'}</button>
                    <div class="tc-chip-row">${badgeDefs.map(b => `<button type="button" class="tc-chip ${ui.stats.badge === b ? 'is-active' : ''}" onclick="ToCallApp.setStatsBadge('${esc(b)}')">${esc(b)} (${badgeCount(b)})</button>`).join('')}</div>
                </div>
                ${ui.stats.showCallList ? `
                    <div class="tc-table-wrap"><table class="tc-table" style="min-width:860px;">
                        <thead><tr><th>통화일시</th><th>지사</th><th>캠페인</th><th>담당자</th><th>고객명</th><th>전화번호</th><th>결과</th><th class="num">통화시간</th><th>메모</th></tr></thead>
                        <tbody>${pgDetail.slice.length ? pgDetail.slice.map(c => `<tr><td class="tnum">${esc(c.calledAt)}</td><td>${esc(c.branch)}</td><td>${esc(c.campaignName)}</td><td style="font-weight:600;">${esc(c.agent)}</td><td>${esc(c.customerName)}</td><td class="tnum">${esc(c.phone)}</td><td><span class="tc-status-pill ${c.resultCode === '200' ? 'is-solid' : (c.resultCode === '210' ? 'is-danger' : '')}">${esc(c.resultLabel)}</span></td><td class="num tnum">${fmtSec(c.durationSec)}</td><td>${esc(c.memo)}</td></tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:28px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                    </table></div>
                    ${renderPaginationHtml('stats', pgDetail)}
                ` : `<div style="font-size:12px; color:#666666;">상단 [통화 목록 보기] 또는 결과 배지를 누르면 세부 통화 목록이 펼쳐집니다.</div>`}
            </div>`;
    }

    // =========================================================================
    // [03] 녹취내역 (6종 서브탭 + 전체 보기 체크 + 엑셀 다운로드 + Blob 스트리밍)
    // =========================================================================
    function getFilteredRecordings() {
        return state.calls.filter(c => {
            const tab = ui.rec.tab;
            if (tab === '1st' && c.stage !== '1차') return false;
            if (tab === '2nd' && c.stage !== '2차') return false;
            if (tab === 'rec_only' && !c.hasRecording) return false;
            if (tab === 'auto_rec' && (!c.hasRecording || c.dialType !== '자동')) return false;
            if (tab === 'manual_rec' && (!c.hasRecording || c.dialType !== '수동')) return false;
            if (!ui.rec.includeNoAudio && !c.hasRecording) return false;
            if (ui.rec.q) {
                const hay = `${c.agent} ${c.customerName} ${c.phone} ${c.recFileName} ${c.campaignName}`.toLowerCase();
                if (!hay.includes(ui.rec.q.toLowerCase())) return false;
            }
            return true;
        });
    }

    function renderRecordings() {
        const list = getFilteredRecordings();
        const pg = paginateList(list, 'recordings');
        const tabs = [
            { k: 'all', label: '통화 내역' },
            { k: '1st', label: '1차 통화' },
            { k: '2nd', label: '2차 통화' },
            { k: 'rec_only', label: '녹취 내역' },
            { k: 'auto_rec', label: '자동 녹취 내역' },
            { k: 'manual_rec', label: '수동 녹취 내역' }
        ];
        return `
            ${pageHeaderHtml('recordings', `
                <label class="tc-switch"><input type="checkbox" ${ui.rec.includeNoAudio ? 'checked' : ''} onchange="ToCallApp.toggleRecIncludeNoAudio(this.checked)"> 전체 보기 (녹취 없는 통화 포함)</label>
                <button type="button" onclick="ToCallApp.exportRecordingsExcel()" class="tc-btn tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('recordings', false)}
            `)}
            <div class="tc-tabs">${tabs.map(t => `<button type="button" class="tc-tab ${ui.rec.tab === t.k ? 'is-active' : ''}" onclick="ToCallApp.setRecTab('${t.k}')">${t.label}</button>`).join('')}</div>
            <div class="tc-filter-bar">
                <input type="text" value="${esc(ui.rec.q)}" placeholder="담당자 · 고객명 · 전화번호 · 파일명 검색" oninput="ToCallApp.setRecQuery(this.value)" class="tc-input" style="min-width:260px;">
                <span class="tc-tag tc-tag-surface tnum">조회 결과 ${fmtNum(list.length)}건</span>
            </div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:900px;">
                <thead><tr><th>통화일시</th><th>구분</th><th>담당자</th><th>고객명</th><th>전화번호</th><th>결과</th><th class="num">통화시간</th><th>녹취 파일명</th><th class="center">청취</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(c => `<tr>
                    <td class="tnum">${esc(c.calledAt)}</td>
                    <td><span class="tc-tag tc-tag-surface">${esc(c.stage)} · ${esc(c.dialType)}</span></td>
                    <td style="font-weight:600;">${esc(c.agent)}</td>
                    <td>${esc(c.customerName)}</td>
                    <td class="tnum">${esc(c.phone)}</td>
                    <td>${esc(c.resultLabel)}</td>
                    <td class="num tnum">${fmtSec(c.durationSec)}</td>
                    <td class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.recFileName || '-')}</td>
                    <td class="center">${c.hasRecording ? `<button type="button" onclick="ToCallApp.openRecordingPlayer('${escJsArg(c.callId)}')" class="tc-btn tc-btn-outline tc-btn-xs">Blob 청취</button>` : '<span style="color:#888888; font-size:11.5px;">녹취 없음</span>'}</td>
                </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('recordings', pg)}`;
    }

    // =========================================================================
    // [04] 접수관리 (3종 서브탭 + 13종 상태 필터 + 대기열 배정/빼기 + 엑셀 다운로드)
    // =========================================================================
    function getFilteredReceptions() {
        return state.calls.filter(c => {
            if (c.resultCode !== '200') return false;
            if (ui.recp.tab === 'auto' && c.dialType !== '자동') return false;
            if (ui.recp.tab === 'manual' && c.dialType !== '수동') return false;
            const st = c.secondStatus || '2차 콜 대기';
            if (ui.recp.status !== '전체 상태' && st !== ui.recp.status) return false;
            if (ui.recp.q) {
                const hay = `${c.agent} ${c.customerName} ${c.phone} ${c.secondOwner} ${c.memo}`.toLowerCase();
                if (!hay.includes(ui.recp.q.toLowerCase())) return false;
            }
            return true;
        });
    }

    function renderReceptions() {
        const list = getFilteredReceptions();
        const pg = paginateList(list, 'receptions');
        const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
        const subTabs = [{ k: 'all', label: '전체' }, { k: 'auto', label: '자동 발신 녹취' }, { k: 'manual', label: '수동 녹취' }];

        return `
            ${pageHeaderHtml('receptions', `
                <span class="tc-tag tc-tag-surface tnum">2차콜 ON 상담원 ${secondAgents.length}명</span>
                <button type="button" onclick="ToCallApp.distributeSelectedTo2nd()" class="tc-btn tc-btn-xs">선택 &rarr; 2차 콜 대기열</button>
                <button type="button" onclick="ToCallApp.unassignSelectedFrom2nd()" class="tc-btn tc-btn-secondary tc-btn-xs">대기열에서 빼기</button>
                <button type="button" onclick="ToCallApp.exportReceptionsExcel()" class="tc-btn tc-btn-outline tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('receptions', true)}
            `)}
            <div class="tc-tabs">${subTabs.map(t => `<button type="button" class="tc-tab ${ui.recp.tab === t.k ? 'is-active' : ''}" onclick="ToCallApp.setRecpTab('${t.k}')">${t.label}</button>`).join('')}</div>
            <div class="tc-chip-row">${RECEPTION_STATUSES.map(st => `<button type="button" class="tc-chip ${ui.recp.status === st ? 'is-active' : ''}" onclick="ToCallApp.setRecpStatus('${esc(st)}')">${esc(st)}</button>`).join('')}</div>
            <div class="tc-filter-bar">
                <input type="text" value="${esc(ui.recp.q)}" placeholder="고객명 · 연락처 · 1차/2차 담당자 · 메모 검색" oninput="ToCallApp.setRecpQuery(this.value)" class="tc-input" style="min-width:280px;">
                <span class="tc-tag tc-tag-surface tnum">조회 ${fmtNum(list.length)}건</span>
            </div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:1020px;">
                <thead><tr><th class="center" style="width:40px;">선택</th><th>접수일시</th><th>1차 담당자</th><th>고객명 · 연락처</th><th>담당 2차</th><th>예약일시</th><th>상담 메모</th><th class="center">진행 상태</th><th class="center">처리</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(c => `<tr>
                    <td class="center"><input type="checkbox" ${selectedReceptions.has(c.callId) ? 'checked' : ''} onchange="ToCallApp.toggleRecSelect('${esc(c.callId)}', this.checked)" style="width:15px; height:15px; accent-color:#111111;"></td>
                    <td class="tnum">${esc(c.calledAt)}</td>
                    <td style="font-weight:600;">${esc(c.agent)}</td>
                    <td><strong>${esc(c.customerName)}</strong><br><span class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.phone)}</span></td>
                    <td style="font-weight:600;">${esc(c.secondOwner || '미배정')}</td>
                    <td class="tnum" style="font-size:12px;">${esc(c.reserveAt || '-')}</td>
                    <td style="font-size:12px; max-width:220px;">${esc(c.memo || '-')}</td>
                    <td class="center"><span class="tc-status-pill ${c.secondStatus === 'DB승인' ? 'is-solid' : (c.secondStatus === 'DB반려' ? 'is-danger' : '')}">${esc(c.secondStatus || '2차 콜 대기')}</span></td>
                    <td class="center" style="white-space:nowrap;">
                        <button type="button" onclick="ToCallApp.openReceptionModal('${escJsArg(c.callId)}')" class="tc-btn tc-btn-outline tc-btn-xs">상세·메모</button>
                        <button type="button" onclick="ToCallApp.setReceptionDecision('${escJsArg(c.callId)}', 'DB승인')" class="tc-btn tc-btn-xs">DB승인</button>
                        <button type="button" onclick="ToCallApp.setReceptionDecision('${escJsArg(c.callId)}', 'DB반려')" class="tc-btn tc-btn-danger tc-btn-xs">DB반려</button>
                    </td>
                </tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('receptions', pg)}`;
    }

    // =========================================================================
    // [05] 블랙리스트 (3종 엑셀다운 + 일괄등록 + 인라인 즉시 등록 + 선택삭제)
    // =========================================================================
    function getFilteredBlacklist() {
        const f = ui.blk;
        return state.blacklist.filter(b => {
            if (f.branch && b.branch !== f.branch) return false;
            if (f.phone) {
                const d = String(f.phone).replace(/\D/g, '');
                const norm = String(b.phone || '').replace(/\D/g, '');
                if (d && !norm.includes(d)) return false;
            }
            if (f.q) {
                const hay = `${b.phone} ${b.name} ${b.reason} ${b.memo} ${b.regBy}`.toLowerCase();
                if (!hay.includes(f.q.toLowerCase())) return false;
            }
            if (f.from && String(b.regAt || '').slice(0, 10) < f.from) return false;
            if (f.to && String(b.regAt || '').slice(0, 10) > f.to) return false;
            return true;
        });
    }

    function renderBlacklist() {
        const filtered = getFilteredBlacklist();
        const pg = paginateList(filtered, 'blacklist');
        const branches = ['전체 공통'].concat(getUniqueBranches());
        const commonCount = state.blacklist.filter(b => !b.branch || b.branch === '전체 공통').length;

        return `
            ${pageHeaderHtml('blacklist', `
                <span class="tc-tag tc-tag-dark tnum">전체 공통 블랙 ${fmtNum(commonCount)}</span>
                <button type="button" onclick="ToCallApp.exportBlacklistExcel('all')" class="tc-btn tc-btn-xs">전체 엑셀다운</button>
                <button type="button" onclick="ToCallApp.exportBlacklistExcel('filtered')" class="tc-btn tc-btn-outline tc-btn-xs">현재조건 엑셀다운</button>
                <button type="button" onclick="ToCallApp.exportBlacklistExcel('page')" class="tc-btn tc-btn-secondary tc-btn-xs">현재화면 엑셀다운</button>
                <label class="tc-btn tc-btn-secondary tc-btn-xs" style="cursor:pointer;">엑셀 일괄 등록<input type="file" accept=".xls,.xlsx,.csv" onchange="ToCallApp.importBlacklistFile(this.files[0]); this.value='';" class="hidden"></label>
            `)}
            <form onsubmit="ToCallApp.applyBlacklistFilter(event)" class="tc-filter-bar">
                <select id="blkFiltBranch" class="tc-select"><option value="">전체 지사</option>${branches.map(br => `<option value="${esc(br)}" ${ui.blk.branch === br ? 'selected' : ''}>${esc(br)}</option>`).join('')}</select>
                <input type="text" id="blkFiltPhone" value="${esc(ui.blk.phone)}" placeholder="전화번호 (끝4자리 또는 전체)" class="tc-input tnum" style="width:190px;">
                <input type="text" id="blkFiltQ" value="${esc(ui.blk.q)}" placeholder="이름·사유·메모 검색" class="tc-input" style="width:170px;">
                <input type="date" id="blkFiltFrom" value="${esc(ui.blk.from)}" class="tc-input tnum">
                <input type="date" id="blkFiltTo" value="${esc(ui.blk.to)}" class="tc-input tnum">
                ${renderPageSizeSelect('blacklist', true)}
                <button type="submit" class="tc-btn tc-btn-xs">검색</button>
                <button type="button" onclick="ToCallApp.resetBlacklistFilter()" class="tc-btn tc-btn-secondary tc-btn-xs">초기화</button>
            </form>
            <div class="tc-card" style="padding:14px 16px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                    <strong style="font-size:13px;">단건 즉시 블랙리스트 등록</strong>
                    <span style="font-size:11.5px; color:#666666;">통화 결과를 <strong>블랙고객</strong>으로 저장하면 자동으로 블랙리스트에 등록됩니다.</span>
                </div>
                <form onsubmit="ToCallApp.addBlacklistSingle(event)" style="display:grid; grid-template-columns:140px 160px 110px 1fr 1fr 130px; gap:8px;">
                    <select id="blkBranchInput" class="tc-select">${branches.map(br => `<option value="${esc(br)}">${esc(br)}</option>`).join('')}</select>
                    <input type="tel" id="blkPhoneInput" required placeholder="전화번호(숫자 9~11자리)" class="tc-input tc-phone">
                    <input type="text" id="blkNameInput" placeholder="이름(선택)" class="tc-input">
                    <input type="text" id="blkReasonInput" placeholder="사유(선택)" class="tc-input">
                    <input type="text" id="blkMemoInput" placeholder="메모(선택)" class="tc-input">
                    <button type="submit" class="tc-btn">블랙리스트 등록</button>
                </form>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span class="tnum" style="font-size:12px; color:#666666;">조회 ${fmtNum(filtered.length)}건 / 전체 ${fmtNum(state.blacklist.length)}건</span>
                <button type="button" onclick="ToCallApp.deleteSelectedBlacklist()" class="tc-btn tc-btn-danger tc-btn-xs">선택 삭제</button>
            </div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:860px;">
                <thead><tr><th class="center" style="width:40px;">선택</th><th>지사</th><th>차단 번호</th><th>이름</th><th>사유</th><th>메모</th><th>등록 경로</th><th>등록자</th><th>등록일시</th><th class="center">삭제</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(b => `<tr>
                    <td class="center"><input type="checkbox" ${selectedBlacklist.has(b.id) ? 'checked' : ''} onchange="ToCallApp.toggleBlkSelect('${esc(b.id)}', this.checked)" style="width:15px; height:15px; accent-color:#111111;"></td>
                    <td>${esc(b.branch || '전체 공통')}</td>
                    <td class="tnum" style="font-weight:700;">${esc(b.phone)}</td>
                    <td>${esc(b.name || '-')}</td>
                    <td>${esc(b.reason || '-')}</td>
                    <td>${esc(b.memo || '-')}</td>
                    <td><span class="tc-tag tc-tag-surface">${esc(b.source)}</span></td>
                    <td>${esc(b.regBy)}</td>
                    <td class="tnum">${esc(b.regAt)}</td>
                    <td class="center"><button type="button" onclick="ToCallApp.removeBlacklist('${escJsArg(b.id)}')" class="tc-btn tc-btn-danger tc-btn-xs">삭제</button></td>
                </tr>`).join('') : `<tr><td colspan="10" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('blacklist', pg)}`;
    }

    // =========================================================================
    // [06] 부서 관리
    // =========================================================================
    function renderDepartments() {
        const pg = paginateList(state.departments, 'departments');
        return `
            ${pageHeaderHtml('departments', renderPageSizeSelect('departments', false))}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">신규 부서 추가</h2></div>
                <form onsubmit="ToCallApp.addDepartment(event)" style="display:grid; grid-template-columns:150px 1fr 160px 1fr 120px; gap:8px;">
                    <input type="text" id="deptBranchInput" value="${esc(state.branchName)}" placeholder="지사명" class="tc-input">
                    <input type="text" id="deptNameInput" required placeholder="부서명 (예: 수도권 1차 영업팀)" class="tc-input">
                    <input type="text" id="deptMgrInput" required placeholder="책임자 성명" class="tc-input">
                    <input type="text" id="deptNoteInput" placeholder="운영 메모" class="tc-input">
                    <button type="submit" class="tc-btn">부서 등록</button>
                </form>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>부서 코드</th><th>지사명</th><th>부서명</th><th>책임자</th><th class="num">소속 인원</th><th>비고</th><th class="center">상태</th><th class="center">관리</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(d => `<tr><td class="tnum">${esc(d.id)}</td><td>${esc(d.branch || state.branchName)}</td><td style="font-weight:700;">${esc(d.name)}</td><td>${esc(d.manager)}</td><td class="num tnum">${state.staff.filter(s => s.dept === d.name).length}명</td><td>${esc(d.note)}</td><td class="center"><span class="tc-status-pill ${d.active ? 'is-solid' : ''}">${d.active ? '운영중' : '중지'}</span></td><td class="center"><button type="button" onclick="ToCallApp.toggleDept('${escJsArg(d.id)}')" class="tc-btn tc-btn-secondary tc-btn-xs">${d.active ? '중지' : '활성화'}</button></td></tr>`).join('') : `<tr><td colspan="8" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('departments', pg)}`;
    }

    // =========================================================================
    // [07] 직원 관리 (권한 라디오 + 차단 포함 + 비밀번호 모달 + 엑셀 다운로드)
    // =========================================================================
    function getFilteredStaff() {
        return state.staff.filter(s => {
            if (!ui.staff.includeBlocked && s.blocked) return false;
            if (ui.staff.role !== '전체') {
                const normRole = String(s.role || '').replace(/\s+/g, '');
                const want = ui.staff.role.replace(/\s+/g, '');
                if (want === '상담원') {
                    if (normRole !== '상담원' && normRole !== '1차상담원') return false;
                } else if (normRole !== want) return false;
            }
            if (ui.staff.q) {
                const hay = `${s.name} ${s.userId} ${s.dept} ${s.branch} ${s.callerNo} ${s.contactPhone}`.toLowerCase();
                if (!hay.includes(ui.staff.q.toLowerCase())) return false;
            }
            return true;
        });
    }

    function renderStaff() {
        const list = getFilteredStaff();
        const pg = paginateList(list, 'staff');
        return `
            ${pageHeaderHtml('staff', `
                <span class="tc-tag tc-tag-surface tnum">총 회원 ${fmtNum(state.staff.length)}명</span>
                <button type="button" onclick="ToCallApp.openStaffModal()" class="tc-btn tc-btn-xs">+ 회원 등록</button>
                <button type="button" onclick="ToCallApp.exportStaffExcel()" class="tc-btn tc-btn-outline tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('staff', false)}
            `)}
            <div class="tc-filter-bar" style="justify-content:space-between;">
                <div class="tc-radio-group">${STAFF_ROLES.map(r => `<label><input type="radio" name="stfRoleFilter" value="${esc(r)}" ${ui.staff.role === r ? 'checked' : ''} onchange="ToCallApp.setStaffRoleFilter('${esc(r)}')"> ${esc(r)}</label>`).join('')}</div>
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <label class="tc-switch"><input type="checkbox" ${ui.staff.includeBlocked ? 'checked' : ''} onchange="ToCallApp.toggleStaffIncludeBlocked(this.checked)"> 차단 포함</label>
                    <input type="text" value="${esc(ui.staff.q)}" placeholder="이름 · 아이디 · 지사 · 번호 검색" oninput="ToCallApp.setStaffQuery(this.value)" class="tc-input" style="width:220px;">
                </div>
            </div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:1380px;">
                <thead><tr>
                    <th>권한</th><th>대표연락처</th><th>본사</th><th>지사명</th><th>부서명</th><th>이름</th><th>아이디</th><th>담당 2차</th>
                    <th class="center">2차콜</th><th>최근발신번호 (단말 · 버전)</th><th class="center">상태</th><th>등록일</th><th>최종접속일</th>
                    <th class="center">유료DB 사용</th><th class="center">관리</th>
                </tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(s => `<tr>
                    <td><span class="tc-tag tc-tag-surface">${esc(s.role)}</span></td>
                    <td class="tnum">${esc(s.contactPhone || '-')}</td>
                    <td>${esc(s.hqName || '본사')}</td>
                    <td>${esc(s.branch || state.branchName)}</td>
                    <td>${esc(s.dept || '-')}</td>
                    <td style="font-weight:700;">${esc(s.name)}</td>
                    <td class="tnum">${esc(s.userId)}</td>
                    <td>${esc(s.secondOwner || '-')}</td>
                    <td class="center"><button type="button" onclick="ToCallApp.toggleStaffField('${escJsArg(s.id)}', 'secondCallOn')" class="tc-status-pill ${s.secondCallOn ? 'is-solid' : ''}" style="cursor:pointer;">${s.secondCallOn ? 'ON' : 'OFF'}</button></td>
                    <td class="tnum" style="font-size:11.5px;">${esc(s.callerNo || '-')}<br><span style="color:#666666;">${esc(s.deviceModel || '미등록')} · v${esc(cleanVersionText(s.appVersion, CFG.APK_VERSION))}</span></td>
                    <td class="center"><span class="tc-status-pill ${s.blocked ? 'is-danger' : (s.status === '통화중' ? 'is-solid' : '')}">${esc(s.blocked ? '차단' : (s.status || '오프라인'))}</span></td>
                    <td class="tnum" style="font-size:11.5px;">${esc(s.regDate || '-')}</td>
                    <td class="tnum" style="font-size:11.5px;">${esc(s.lastLoginAt || '-')}</td>
                    <td class="center"><button type="button" onclick="ToCallApp.toggleStaffField('${escJsArg(s.id)}', 'paidDbAllowed')" class="tc-status-pill ${s.paidDbAllowed ? 'is-solid' : ''}" style="cursor:pointer;">${s.paidDbAllowed ? 'ON' : 'OFF'}</button></td>
                    <td class="center" style="white-space:nowrap;">
                        <button type="button" onclick="ToCallApp.openStaffModal('${escJsArg(s.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">수정</button>
                        <button type="button" onclick="ToCallApp.toggleStaffField('${escJsArg(s.id)}', 'blocked')" class="tc-btn ${s.blocked ? 'tc-btn-secondary' : 'tc-btn-danger'} tc-btn-xs">${s.blocked ? '해제' : '차단'}</button>
                    </td>
                </tr>`).join('') : `<tr><td colspan="15" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('staff', pg)}`;
    }

    // =========================================================================
    // [08] 자체 DB 관리 (달력 + DB 표 목록 + 고객 보기 + 웹 다이얼러 + 엑셀 다운로드)
    // =========================================================================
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
            const sumRows = cmps.reduce((a, c) => a + (Number(c.totalRows) || 0), 0);
            const sel = ui.ownDb.selectedDate === ds;
            dayCells.push(`<div class="tc-cal-cell is-clickable ${sel ? 'is-selected' : ''}" onclick="ToCallApp.toggleOwnDbDate('${ds}')">
                <span class="tc-cal-day">${d}</span>
                ${cmps.length ? `<div class="tc-cal-item tnum">DB ${cmps.length}개 · ${fmtNum(sumRows)}명</div>` : ''}
            </div>`);
        }

        const filteredCmps = state.campaigns.filter(c => !ui.ownDb.selectedDate || c.regDate === ui.ownDb.selectedDate);
        const pg = paginateList(filteredCmps, 'own_db');

        const lead = dialer.currentLead;
        const maskedPhone = lead && lead.isPaid && dialer.phase === 'idle' ? maskPhone(lead.phone) : (lead ? lead.phone : '대기 DB 없음');
        const canHangup = dialer.phase === 'calling' && dialer.endLockLeft <= 0;
        const canSaveResult = dialer.phase === 'after_call';

        return `
            ${pageHeaderHtml('own_db', `
                <button type="button" onclick="ToCallApp.openCampaignModal('create')" class="tc-btn tc-btn-xs">+ DB파일 만들기</button>
                <button type="button" onclick="ToCallApp.openCampaignModal('upload')" class="tc-btn tc-btn-outline tc-btn-xs">+ DB 업로드</button>
                <button type="button" onclick="ToCallApp.exportOwnDbExcel()" class="tc-btn tc-btn-secondary tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('own_db', false)}
            `)}
            <div class="tc-card">
                <div class="tc-card-head">
                    <h2 class="tc-card-title">${esc(ym)} 월간 DB 등록 달력</h2>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        ${ui.ownDb.selectedDate ? `<button type="button" onclick="ToCallApp.toggleOwnDbDate('')" class="tc-btn tc-btn-danger tc-btn-xs">날짜 필터 해제 (${esc(ui.ownDb.selectedDate)})</button>` : ''}
                        <button type="button" onclick="ToCallApp.shiftMonth(-1)" class="tc-btn tc-btn-secondary tc-btn-xs">전달</button>
                        <button type="button" onclick="ToCallApp.resetCalendarMonth()" class="tc-btn tc-btn-secondary tc-btn-xs">이번 달</button>
                        <button type="button" onclick="ToCallApp.shiftMonth(1)" class="tc-btn tc-btn-secondary tc-btn-xs">다음 달</button>
                    </div>
                </div>
                <div class="tc-cal-grid">${['일', '월', '화', '수', '목', '금', '토'].map(w => `<div class="tc-cal-head">${w}</div>`).join('')}${dayCells.join('')}</div>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">DB 표 목록</h2><span class="tnum" style="font-size:12px; color:#666666;">조회 ${fmtNum(filteredCmps.length)}건</span></div>
                <div class="tc-table-wrap"><table class="tc-table" style="min-width:1240px;">
                    <thead><tr>
                        <th>올린 날짜</th><th>구분</th><th>DB 표 이름</th><th>DB파일(캠페인)</th><th>지사</th><th>받을 부서</th><th>올린 사람</th>
                        <th class="num">들어간 수</th><th class="num">중복 제외</th><th class="num">지금 고객 수</th><th class="num">남은(미배정)</th><th class="num">통화함</th>
                        <th class="center">상태</th><th class="center">관리</th>
                    </tr></thead>
                    <tbody>${pg.slice.length ? pg.slice.map(c => {
                        const remain = Math.max(0, c.totalRows - c.dialedRows);
                        return `<tr>
                            <td class="tnum">${esc(c.regDate)}</td>
                            <td><span class="tc-tag tc-tag-surface">${esc(c.sourceType || '파일 업로드')}</span></td>
                            <td style="font-weight:700;">${esc(c.fileName)}</td>
                            <td>${esc(c.name)}</td>
                            <td>${esc(c.branch || state.branchName)}</td>
                            <td>${esc(c.dept || '공통(부서 구분 없음)')}</td>
                            <td>${esc(c.uploader || '관리자')}</td>
                            <td class="num tnum">${fmtNum(c.totalRows)}</td>
                            <td class="num tnum">${fmtNum(c.dupExcluded || 0)}</td>
                            <td class="num tnum">${fmtNum(c.totalRows)}</td>
                            <td class="num tnum" style="font-weight:700;">${fmtNum(remain)}</td>
                            <td class="num tnum">${fmtNum(c.dialedRows)}</td>
                            <td class="center"><span class="tc-status-pill ${c.status === '활성' ? 'is-solid' : ''}">${esc(c.status)}</span></td>
                            <td class="center" style="white-space:nowrap;">
                                <button type="button" onclick="ToCallApp.openCustomerListModal('${escJsArg(c.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">고객 보기</button>
                                <button type="button" onclick="ToCallApp.openCampaignModal('upload', '${escJsArg(c.id)}')" class="tc-btn tc-btn-secondary tc-btn-xs">추가</button>
                            </td>
                        </tr>`;
                    }).join('') : `<tr><td colspan="14" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                </table></div>
                ${renderPaginationHtml('own_db', pg)}
            </div>
            <div class="tc-dialer-shell">
                <div class="tc-dialer-phone">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <strong style="font-size:13.5px;">웹 다이얼러</strong>
                        <div style="display:flex; gap:4px;">
                            <button type="button" onclick="ToCallApp.setDialerMode('auto')" class="tc-btn ${dialer.mode === 'auto' ? '' : 'tc-btn-secondary'} tc-btn-xs">자동발신</button>
                            <button type="button" onclick="ToCallApp.setDialerMode('manual')" class="tc-btn ${dialer.mode === 'manual' ? '' : 'tc-btn-secondary'} tc-btn-xs">수동발신</button>
                        </div>
                    </div>
                    <div class="tc-dialer-screen">
                        <div style="display:flex; justify-content:space-between; font-size:11.5px; color:#666666;">
                            <span>${lead ? esc(lead.campaignName) : '발신 대기열'}</span>
                            <span class="tnum">${lead && lead.isPaid ? '유료 DB' : '자체 DB'} · 잔여 ${state.dialQueue.filter(q => q.status === '대기').length}건</span>
                        </div>
                        <div class="tc-dialer-number">${esc(maskedPhone)}</div>
                        ${dialer.mode === 'manual'
                            ? `<input type="tel" id="tcManualPhoneInput" placeholder="직접 발신 번호 입력 (010-...)" class="tc-input tc-phone" style="min-height:36px;">`
                            : `<div style="font-size:12px; color:#333333;">${lead ? `<strong>${esc(lead.isPaid && dialer.phase === 'idle' ? lead.name[0] + '**' : lead.name)}</strong> (${esc(lead.gender || '-')} · ${esc(lead.age || '-')}세) · ${esc(lead.address || '-')}` : '하단 [통화시작]을 눌러 대기열에서 배정받으세요.'}</div>`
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
                        <button type="button" onclick="ToCallApp.dialerEnd()" ${!canHangup ? 'disabled' : ''} class="tc-btn tc-btn-danger tc-btn-xs">${dialer.phase === 'calling' && dialer.endLockLeft > 0 ? `잠금(${dialer.endLockLeft}초)` : '통화종료'}</button>
                    </div>
                </div>
                <div style="padding:18px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                        <strong style="font-size:13.5px;">통화 결과 선택 (저장 1초 뒤 자동 다음 발신)</strong>
                        <span class="tnum" style="font-size:11.5px; color:#666666;">종료잠금 ${state.settings.autoSkipSec}초 · 유지시간 ${state.settings.holdMinutes}분</span>
                    </div>
                    <div class="tc-result-grid">${RESULT_CODES.map(r => `<button type="button" ${!canSaveResult ? 'disabled' : ''} onclick="ToCallApp.dialerSaveResult('${r.code}')" class="tc-result-btn ${r.primary ? 'is-primary' : ''}">${esc(r.label)}</button>`).join('')}</div>
                    <div style="font-size:11.5px; color:#666666; padding-top:8px; border-top:1px solid #E5E5E5;">결과 저장 시 통계 · 녹취내역 · 접수관리(접수전환) · 블랙리스트(블랙고객)에 자동 반영됩니다.</div>
                </div>
            </div>`;
    }

    // =========================================================================
    // [09] 자체 DB파일 (라디오 필터 + 선택 활성/비활성/삭제 + 엑셀 다운로드)
    // =========================================================================
    function getFilteredOwnFiles() {
        return state.campaigns.filter(c => {
            if (ui.ownFiles.status === '활성') return c.status === '활성';
            if (ui.ownFiles.status === '비활성') return c.status !== '활성';
            return true;
        });
    }

    function renderOwnFiles() {
        const list = getFilteredOwnFiles();
        const pg = paginateList(list, 'own_files');
        return `
            ${pageHeaderHtml('own_files', `
                <button type="button" onclick="ToCallApp.bulkCampaignStatus('활성')" class="tc-btn tc-btn-xs">선택활성화</button>
                <button type="button" onclick="ToCallApp.bulkCampaignStatus('비활성')" class="tc-btn tc-btn-secondary tc-btn-xs">선택비활성화</button>
                <button type="button" onclick="ToCallApp.bulkDeleteCampaigns()" class="tc-btn tc-btn-danger tc-btn-xs">선택삭제</button>
                <button type="button" onclick="ToCallApp.exportOwnFilesExcel()" class="tc-btn tc-btn-outline tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('own_files', false)}
            `)}
            <div class="tc-filter-bar" style="justify-content:space-between;">
                <div class="tc-radio-group">${['전체', '활성', '비활성'].map(st => `<label><input type="radio" name="ownFilesStatus" value="${st}" ${ui.ownFiles.status === st ? 'checked' : ''} onchange="ToCallApp.setOwnFilesStatus('${st}')"> ${st}</label>`).join('')}</div>
                <button type="button" onclick="ToCallApp.openCampaignModal('create')" class="tc-btn tc-btn-xs">+ DB파일 만들기</button>
            </div>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:1180px;">
                <thead><tr>
                    <th class="center" style="width:40px;">선택</th><th>등록일</th><th>캠페인명 · 파일명</th><th>배정 부서</th>
                    <th class="num">총 건수</th><th class="num">잔여율</th><th class="num">통화성공</th><th class="num">접수전환</th><th class="num">부재</th><th class="num">전화돌림</th><th class="num">거절</th>
                    <th class="center">상태</th><th class="center">관리</th>
                </tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(c => {
                    const cmpCalls = state.calls.filter(x => x.campaignName === c.name);
                    const remain = Math.max(0, c.totalRows - c.dialedRows);
                    const remainPct = c.totalRows ? Math.round((remain / c.totalRows) * 100) : 0;
                    const succ = cmpCalls.filter(x => isSuccessCode(x.resultCode)).length;
                    const recp = cmpCalls.filter(x => x.resultCode === '200').length;
                    const abs = cmpCalls.filter(x => x.resultCode === '400').length || c.absentRows;
                    const fwd = cmpCalls.filter(x => x.resultCode === '220').length || c.forwardRows;
                    const rej = cmpCalls.filter(x => x.resultCode === '420').length;
                    return `<tr>
                        <td class="center"><input type="checkbox" ${selectedFiles.has(c.id) ? 'checked' : ''} onchange="ToCallApp.toggleFileSelect('${esc(c.id)}', this.checked)" style="width:15px; height:15px; accent-color:#111111;"></td>
                        <td class="tnum">${esc(c.regDate)}</td>
                        <td><strong>${esc(c.name)}</strong><br><span class="tnum" style="font-size:11.5px; color:#888888;">${esc(c.fileName)}</span></td>
                        <td>${esc(c.dept)}</td>
                        <td class="num tnum">${fmtNum(c.totalRows)}</td>
                        <td class="num tnum">${remainPct}%</td>
                        <td class="num tnum">${succ}</td>
                        <td class="num tnum" style="font-weight:700;">${recp}</td>
                        <td class="num tnum">${abs}</td>
                        <td class="num tnum">${fwd}</td>
                        <td class="num tnum">${rej}</td>
                        <td class="center"><span class="tc-status-pill ${c.status === '활성' ? 'is-solid' : ''}">${esc(c.status)}</span></td>
                        <td class="center" style="white-space:nowrap;">
                            <button type="button" onclick="ToCallApp.openCampaignModal('edit', '${escJsArg(c.id)}')" class="tc-btn tc-btn-secondary tc-btn-xs">수정</button>
                            <button type="button" onclick="ToCallApp.openCampaignModal('upload', '${escJsArg(c.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">DB 등록</button>
                            <button type="button" onclick="ToCallApp.redialCampaign('${escJsArg(c.id)}')" class="tc-btn tc-btn-xs">재통화</button>
                        </td>
                    </tr>`;
                }).join('') : `<tr><td colspan="13" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('own_files', pg)}`;
    }

    // =========================================================================
    // [10] 유료 DB
    // =========================================================================
    function renderPaidDb() {
        const s = state.settings;
        const unit = Number(s.paidUnitPrice || 100);
        return `
            ${pageHeaderHtml('paid_db', `<span class="tc-tag tc-tag-surface tnum">적용 일시: ${esc(s.paidAppliedAt || lastSyncAt || '-')}</span>`)}
            <div class="tc-grid-2">
                <label class="tc-card" style="cursor:pointer; border-color:${!s.paidDbEnabled ? '#111111' : '#E5E5E5'}; background:${!s.paidDbEnabled ? '#FAFAFA' : '#FFFFFF'};">
                    <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
                        <input type="radio" name="paidDbModeCard" ${!s.paidDbEnabled ? 'checked' : ''} onchange="ToCallApp.setPaidDbEnabled(false)" style="width:16px; height:16px; accent-color:#111111;">
                        <strong style="font-size:15px;">자체 DB 사용 (무료)</strong>
                    </div>
                    <p style="margin:0; font-size:12.5px; color:#555555; line-height:1.6;">지사가 직접 업로드한 자체 DB 파일만 발신합니다. 통화 연결 시 추가 포인트 차감이 발생하지 않습니다.</p>
                </label>
                <label class="tc-card" style="cursor:pointer; border-color:${s.paidDbEnabled ? '#111111' : '#E5E5E5'}; background:${s.paidDbEnabled ? '#FAFAFA' : '#FFFFFF'};">
                    <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
                        <input type="radio" name="paidDbModeCard" ${s.paidDbEnabled ? 'checked' : ''} onchange="ToCallApp.setPaidDbEnabled(true)" style="width:16px; height:16px; accent-color:#111111;">
                        <strong style="font-size:15px;">유료 DB 사용 (연결된 통화당 ${fmtNum(unit)}P 차감)</strong>
                    </div>
                    <p style="margin:0; font-size:12.5px; color:#555555; line-height:1.6;">유료 DB를 활성화하면 통화 연결 전까지 고객 연락처 중간 자리가 자동 마스킹되며, 과금 기준에 따라 포인트가 차감됩니다.</p>
                </label>
            </div>
            <div class="tc-card" style="max-width:720px;">
                <div class="tc-card-head"><h2 class="tc-card-title">유료 DB 세부 과금 기준 설정 (${esc(state.branchName)})</h2></div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px;">
                    <div>
                        <label for="paidModeSel" class="tc-label">유료 DB 과금 방식</label>
                        <select id="paidModeSel" onchange="ToCallApp.updateSetting('paidBillingMode', this.value)" class="tc-select">
                            <option value="connect" ${s.paidBillingMode === 'connect' ? 'selected' : ''}>연결 과금 (통화 연결 시 차감)</option>
                            <option value="10sec" ${s.paidBillingMode === '10sec' ? 'selected' : ''}>10초 과금 (10초 이상 유지 시 차감)</option>
                            <option value="cpa" ${s.paidBillingMode === 'cpa' ? 'selected' : ''}>CPA 과금 (접수전환 확정 시 차감)</option>
                        </select>
                    </div>
                    <div>
                        <label for="paidUnitInput" class="tc-label">통화당 차감 포인트 (기본 100P)</label>
                        <input type="number" id="paidUnitInput" value="${unit}" min="50" step="50" onchange="ToCallApp.updateSetting('paidUnitPrice', Number(this.value))" class="tc-input tnum">
                    </div>
                </div>
            </div>`;
    }

    // =========================================================================
    // [11] 환경설정
    // =========================================================================
    function renderSettings() {
        const s = state.settings;
        return `
            ${pageHeaderHtml('settings', `
                <button type="button" onclick="ToCallApp.syncLiveNow()" class="tc-btn tc-btn-secondary tc-btn-xs">GAS 설정 다시 불러오기</button>
                <button type="button" onclick="ToCallApp.clearCacheAndResync()" class="tc-btn tc-btn-danger tc-btn-xs">캐시 비우기 및 서버 재동기화</button>
            `)}
            <form onsubmit="ToCallApp.saveAllSettings(event)" class="tc-card" style="display:flex; flex-direction:column; gap:18px; max-width:920px;">
                <div class="tc-card-head"><h2 class="tc-card-title">지사 운영 · 앱 제어 파라미터 (실서버 시트 실시간 반영)</h2></div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:14px;">
                    <div><label for="setBranch" class="tc-label">지사</label><input type="text" id="setBranch" value="${esc(state.branchName)}" class="tc-input"></div>
                    <div><label for="setAlloc" class="tc-label">할당갯수 (기본 3)</label><input type="number" id="setAlloc" min="1" max="20" value="${s.allocBatchSize}" class="tc-input tnum"></div>
                    <div><label for="setHold" class="tc-label">유지시간 (분 · 기본 60)</label><input type="number" id="setHold" min="10" max="240" value="${s.holdMinutes}" class="tc-input tnum"></div>
                    <div><label for="setAutoSkip" class="tc-label">자동 스킵 (초 · 기본 30)</label><input type="number" id="setAutoSkip" min="0" max="120" value="${s.autoSkipSec}" class="tc-input tnum"></div>
                    <div><label for="setMinRec" class="tc-label">최소 녹취 기준 (초)</label><input type="number" id="setMinRec" min="1" max="30" value="${s.minRecSec}" class="tc-input tnum"></div>
                    <div><label for="setAppVer" class="tc-label">안드로이드 앱 최신 버전</label><input type="text" id="setAppVer" value="${esc(cleanVersionText(s.appLatestVersion, CFG.APK_VERSION))}" class="tc-input tnum"></div>
                </div>
                <div class="tc-panel-surface" style="font-size:12px; color:#444444; line-height:1.6;">
                    <strong style="color:#111111;">과금 · 사용료 안내:</strong> 유료 DB는 설정 기준(기본 연결당 ${fmtNum(s.paidUnitPrice)}P)에 따라 실시간 차감되며, 전화기 사용료는 당월 발신 고유 번호 1개당 1대로 일할 계산(일 ${fmtNum(s.dailyProgramFeePerPhone)}원 · 부가세 10% 별도)됩니다.
                </div>
                <div style="display:flex; gap:24px; flex-wrap:wrap; padding:12px 14px; background:#FAFAFA; border:1px solid #E5E5E5;">
                    <label class="tc-switch"><input type="checkbox" id="setForceUpd" ${s.appForceUpdate ? 'checked' : ''}> 안드로이드 앱 강제 업데이트 활성화</label>
                    <label class="tc-switch"><input type="checkbox" id="setSuspend" ${s.branchSuspended ? 'checked' : ''}> 지점 전체 발신 일시 중지</label>
                </div>
                <div>
                    <label for="setGasUrl" class="tc-label">연동된 데이텀투콜 GAS 웹앱 주소</label>
                    <input type="url" id="setGasUrl" value="${esc(getActiveGasUrl())}" class="tc-input">
                </div>
                <div><button type="submit" class="tc-btn">저장</button></div>
            </form>`;
    }

    // =========================================================================
    // [12] 공지사항 (공지 등록·수정 + 대상 배지 + 원클릭 APK 다운로드 + 4종 기본 가이드)
    // =========================================================================
    function renderNotices() {
        const tabs = [
            { k: 'apk', label: '앱 APK 다운로드 안내' },
            { k: 'samsung', label: '삼성폰 셋팅 가이드' },
            { k: 'lg', label: 'LG폰 셋팅 가이드' },
            { k: 'manager', label: '지사(지사장)용 사용설명서' },
            { k: 'custom', label: `등록 공지 (${state.customNotices.length})` }
        ];
        const isCustom = currentNoticeKey === 'custom';
        const doc = BUILTIN_NOTICES[currentNoticeKey] || BUILTIN_NOTICES.apk;
        const apkInfo = state.latestApk || {};
        const apkVerTxt = `v${cleanVersionText(apkInfo.version || state.settings.appLatestVersion, CFG.APK_VERSION)}`;
        const apkFileTxt = apkInfo.fileName || CFG.APK_FILENAME;
        const apkSizeTxt = apkInfo.sizeBytes ? `${(Number(apkInfo.sizeBytes) / 1024).toFixed(1)} KB` : '확인 중';
        const apkShaTxt = apkInfo.sha256 ? String(apkInfo.sha256) : '서버 무결성 해시 조회 대기';
        const apkIntegrityBanner = currentNoticeKey === 'apk' ? `
            <div id="tcApkIntegrityBox" style="margin-bottom:14px; padding:12px 14px; border:1px solid #E5E5E5; background:#FFFFFF; font-size:12px; line-height:1.6;">
                <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:4px;">
                    <strong style="color:#111111;">배포 패키지 무결성 정보 (SHA-256)</strong>
                    <span class="tnum" style="color:#555555;">${esc(apkFileTxt)} &middot; ${esc(apkVerTxt)} &middot; ${esc(apkSizeTxt)}</span>
                </div>
                <div class="tnum" style="font-family:monospace; font-size:11px; color:#444444; word-break:break-all;">SHA-256: <span id="tcApkSha256Value">${esc(apkShaTxt)}</span></div>
            </div>` : '';

        return `
            ${pageHeaderHtml('notices', `
                <button type="button" id="tcApkDownloadBtnTop" onclick="ToCallApp.downloadLatestApk(this)" class="tc-btn tc-btn-xs">앱 설치 파일 내려받기 (.apk)</button>
                <button type="button" onclick="ToCallApp.openNoticeModal()" class="tc-btn tc-btn-outline tc-btn-xs">+ 공지 등록</button>
                <button type="button" onclick="window.print()" class="tc-btn tc-btn-secondary tc-btn-xs">인쇄</button>
            `)}
            <div class="tc-tabs">${tabs.map(t => `<button type="button" class="tc-tab ${currentNoticeKey === t.k ? 'is-active' : ''}" onclick="ToCallApp.setNoticeTab('${t.k}')">${t.label}</button>`).join('')}</div>
            ${isCustom ? `
                <div class="tc-table-wrap"><table class="tc-table">
                    <thead><tr><th>열람 대상</th><th>제목</th><th>작성자</th><th>수정일시</th><th class="center">관리</th></tr></thead>
                    <tbody>${state.customNotices.length ? state.customNotices.map(n => `<tr>
                        <td><span class="tc-status-pill ${n.target === '모든 본사' ? 'is-solid' : ''}">${esc(n.target)}</span></td>
                        <td><strong>${esc(n.title)}</strong><div style="font-size:12px; color:#555555; margin-top:4px; white-space:pre-wrap;">${esc(n.body)}</div></td>
                        <td>${esc(n.author)}</td>
                        <td class="tnum">${esc(n.updatedAt || n.createdAt)}</td>
                        <td class="center" style="white-space:nowrap;">
                            <button type="button" onclick="ToCallApp.openNoticeModal('${escJsArg(n.id)}')" class="tc-btn tc-btn-outline tc-btn-xs">공지 수정</button>
                            <button type="button" onclick="ToCallApp.deleteNotice('${escJsArg(n.id)}')" class="tc-btn tc-btn-danger tc-btn-xs">삭제</button>
                        </td>
                    </tr>`).join('') : `<tr><td colspan="5" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                </table></div>
            ` : `
                <div class="tc-manual-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:12px; margin-bottom:14px; border-bottom:1px solid #111111; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span class="tc-status-pill ${doc.target === '모든 본사' ? 'is-solid' : ''}">${esc(doc.target)}</span>
                            <strong style="font-size:15.5px;">${esc(doc.title)}</strong>
                        </div>
                        <span class="tnum" style="font-size:11.5px; color:#666666;">최종 갱신: ${esc(doc.updatedAt)}</span>
                    </div>
                    ${apkIntegrityBanner}
                    ${doc.body}
                </div>
            `}`;
    }

    function setApkDownloadUi(label, disabled, statusMsg, isError) {
        ['tcApkDownloadBtnTop', 'tcApkDownloadBtnBody'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) { btn.disabled = !!disabled; btn.textContent = label; }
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
        if (/KAKAOTALK/i.test(navigator.userAgent || '')) {
            const noticeEl = document.getElementById('tcKakaoBrowserNotice');
            if (noticeEl) { noticeEl.style.borderColor = '#111111'; noticeEl.style.background = '#FAFAFA'; }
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
            try { res = await callToCallGas('app/apk', {}); }
            catch (_) {
                const sep = url.indexOf('?') > -1 ? '&' : '?';
                const resp = await fetch(`${url}${sep}route=app/apk`, { method: 'GET' });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                res = await resp.json();
            }

            if (!res || !res.ok || !res.base64) {
                const rawErr = (res && res.error) ? String(res.error) : '최신 APK 데이터를 불러오지 못했습니다.';
                setApkDownloadUi('앱 설치 파일 내려받기 (.apk)', false, `내려받기 실패: ${rawErr}`, true);
                return;
            }

            const bin = atob(String(res.base64).replace(/\s+/g, ''));
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

            // 클라이언트 SHA-256 무결성 검증
            const expectedSha = String(res.sha256 || '').trim().toLowerCase();
            let verifiedShaLabel = '';
            if (expectedSha) {
                const actualSha = await computeSha256HexClient(bytes);
                if (actualSha && actualSha !== expectedSha) {
                    setApkDownloadUi('앱 설치 파일 내려받기 (.apk)', false, 'APK SHA-256 무결성 검증에 실패하여 다운로드를 차단했습니다.', true);
                    return;
                }
                const shaEl = document.getElementById('tcApkSha256Value');
                if (shaEl) shaEl.textContent = expectedSha;
                verifiedShaLabel = ` · SHA-256 검증 통과 (${expectedSha.slice(0, 12)}...)`;
            }

            const fileName = res.fileName || CFG.APK_FILENAME;
            const blob = new Blob([bytes], { type: res.mimeType || 'application/vnd.android.package-archive' });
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
            const verTxt = `v${cleanVersionText(res.version, CFG.APK_VERSION)}`;
            setApkDownloadUi('다운로드 완료', false, `다운로드 완료: ${fileName} (${verTxt} · ${kb} KB${verifiedShaLabel})`, false);
            setTimeout(() => {
                if (!apkDownloadBusy) {
                    ['tcApkDownloadBtnTop', 'tcApkDownloadBtnBody'].forEach(id => {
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

    // =========================================================================
    // [13] 사용 금액 (월 선택 + 새로 계산 + 4대 카드 + 지사/직원별 표)
    // =========================================================================
    function renderBillingAmount() {
        const ym = state.billingMonth || todayStr(0).slice(0, 7);
        const [yr, mo] = ym.split('-').map(Number);
        const monthCalls = state.calls.filter(c => String(c.calledAt || '').startsWith(ym));
        const monthPaid = state.paidDbStats.filter(p => String(p.at || '').startsWith(ym)).reduce((a, p) => a + p.amount, 0);
        const monthProg = state.pointsLedger.filter(p => String(p.date || '').startsWith(ym) && p.category === '프로그램사용').reduce((a, p) => a + Math.abs(p.amount), 0);

        // 그달 발신 고유 번호 1개 = 1대 일할 계산
        const uniqueCallerDays = {};
        monthCalls.forEach(c => {
            const stf = state.staff.find(s => s.name === c.agent);
            const caller = (stf && stf.callerNo && stf.callerNo !== '-') ? stf.callerNo : c.agent;
            const day = String(c.calledAt || '').slice(0, 10);
            if (caller && day) {
                if (!uniqueCallerDays[caller]) uniqueCallerDays[caller] = new Set();
                uniqueCallerDays[caller].add(day);
            }
        });
        const phoneKeys = Object.keys(uniqueCallerDays);
        const dailyFee = Number(state.settings.dailyProgramFeePerPhone || 1100);
        const phoneFeeTotal = phoneKeys.reduce((a, k) => a + uniqueCallerDays[k].size * dailyFee, 0);
        const grandTotal = monthPaid + monthProg + phoneFeeTotal;

        const agentBilling = state.staff.map(s => {
            const aPaid = state.paidDbStats.filter(p => String(p.at || '').startsWith(ym) && p.agent === s.name).reduce((a, p) => a + p.amount, 0);
            const caller = (s.callerNo && s.callerNo !== '-') ? s.callerNo : s.name;
            const activeDays = uniqueCallerDays[caller] ? uniqueCallerDays[caller].size : 0;
            const pFee = activeDays * dailyFee;
            return { branch: s.branch || state.branchName, name: s.name, callerNo: s.callerNo || '-', activeDays, paid: aPaid, phoneFee: pFee, total: aPaid + pFee };
        });

        // [13. 사용 금액] 지사·직원별 합계 자동 검산 (1원 이상 차이 시 관리자 비차단 알림)
        const billingIssues = [];
        if (Math.abs(grandTotal - (monthPaid + monthProg + phoneFeeTotal)) >= 1) {
            billingIssues.push(`총 사용금액(${fmtNum(grandTotal)}원) ≠ 항목 합계(${fmtNum(monthPaid + monthProg + phoneFeeTotal)}원)`);
        }
        const sumAgentPaid = agentBilling.reduce((a, r) => a + r.paid, 0);
        if (agentBilling.length > 0 && Math.abs(monthPaid - sumAgentPaid) >= 1) {
            billingIssues.push(`유료 DB 합계(${fmtNum(monthPaid)}원) vs 직원별 유료 DB 합계(${fmtNum(sumAgentPaid)}원) 차이 ${fmtNum(Math.abs(monthPaid - sumAgentPaid))}원`);
        }
        const sumAgentPhone = agentBilling.reduce((a, r) => a + r.phoneFee, 0);
        if (agentBilling.length > 0 && Math.abs(phoneFeeTotal - sumAgentPhone) >= 1) {
            billingIssues.push(`전화기 사용료(${fmtNum(phoneFeeTotal)}원) vs 직원별 합계(${fmtNum(sumAgentPhone)}원) 차이 ${fmtNum(Math.abs(phoneFeeTotal - sumAgentPhone))}원`);
        }

        return `
            ${pageHeaderHtml('billing_amount', `
                <button type="button" onclick="ToCallApp.shiftBillingMonth(-1)" class="tc-btn tc-btn-secondary tc-btn-xs">전달</button>
                <span class="tc-tag tnum">${yr}년 ${mo}월</span>
                <button type="button" onclick="ToCallApp.shiftBillingMonth(1)" class="tc-btn tc-btn-secondary tc-btn-xs">다음 달</button>
                <button type="button" onclick="ToCallApp.syncLiveNow()" class="tc-btn tc-btn-xs">새로 계산</button>
            `)}
            ${renderLedgerAssertBanner('billing_amount', billingIssues)}
            <div class="tc-kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">사용 금액 합계</span><strong class="tc-kpi-val tnum" data-metric-key="bill_grand">${fmtNum(grandTotal)}원</strong><span class="tc-kpi-sub">부가세 10% 별도</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 사용</span><strong class="tc-kpi-val tnum" data-metric-key="bill_paid">${fmtNum(monthPaid)}원</strong><span class="tc-kpi-sub">${yr}년 ${mo}월 누적</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">프로그램 사용료</span><strong class="tc-kpi-val tnum" data-metric-key="bill_prog">${fmtNum(monthProg)}원</strong><span class="tc-kpi-sub">월 정산 반영분</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">전화기 사용료</span><strong class="tc-kpi-val tnum" data-metric-key="bill_phone">${fmtNum(phoneFeeTotal)}원</strong><span class="tc-kpi-sub">고유 발신번호 ${phoneKeys.length}대 일할 · VAT 별도</span></div>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">① 지사 사용 금액</h2><span style="font-size:11.5px; color:#666666;">그달 발신 고유 번호 1개 = 1대 일할 계산 · 부가세 10% 별도</span></div>
                <div class="tc-table-wrap"><table class="tc-table">
                    <thead><tr><th>지사명</th><th class="num">활성 전화기 수</th><th class="num">유료 DB 사용</th><th class="num">프로그램 사용료</th><th class="num">전화기 사용료</th><th class="num">합계 (VAT 별도)</th></tr></thead>
                    <tbody>${grandTotal > 0 || state.staff.length > 0 ? `<tr><td style="font-weight:700;">${esc(state.branchName)}</td><td class="num tnum">${phoneKeys.length}대</td><td class="num tnum">${fmtNum(monthPaid)}원</td><td class="num tnum">${fmtNum(monthProg)}원</td><td class="num tnum">${fmtNum(phoneFeeTotal)}원</td><td class="num tnum" style="font-weight:700;">${fmtNum(grandTotal)}원</td></tr>` : `<tr><td colspan="6" class="center" style="padding:28px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                </table></div>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">② 직원별 사용 금액</h2></div>
                <div class="tc-table-wrap"><table class="tc-table">
                    <thead><tr><th>지사명</th><th>직원명</th><th>발신번호</th><th class="num">발신 일수</th><th class="num">유료 DB 사용</th><th class="num">전화기 사용료</th><th class="num">합계</th></tr></thead>
                    <tbody>${agentBilling.length ? agentBilling.map(a => `<tr><td>${esc(a.branch)}</td><td style="font-weight:600;">${esc(a.name)}</td><td class="tnum">${esc(a.callerNo)}</td><td class="num tnum">${a.activeDays}일</td><td class="num tnum">${fmtNum(a.paid)}원</td><td class="num tnum">${fmtNum(a.phoneFee)}원</td><td class="num tnum" style="font-weight:700;">${fmtNum(a.total)}원</td></tr>`).join('') : `<tr><td colspan="7" class="center" style="padding:28px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                </table></div>
            </div>`;
    }

    // =========================================================================
    // [14] 프로그램사용포인트 (월 사용료 처리 + 총충전/총사용/남은 + 엑셀 다운로드)
    // =========================================================================
    function renderProgramPoints() {
        const list = state.pointsLedger.filter(p => p.category === '프로그램사용' || p.category === '프로그램충전');
        const pg = paginateList(list.slice().reverse(), 'program_points');
        const sum = getProgramPointsSummary();
        const progIssues = [];
        if (sum.rawRemain < 0) {
            progIssues.push(`프로그램 포인트 초과 차감 감지 (총 충전 ${fmtNum(sum.charged)}P - 총 사용 ${fmtNum(sum.used)}P = ${fmtNum(sum.rawRemain)}P)`);
        }
        const ledgerAudit = computePointsLedgerAudit();
        if (!ledgerAudit.ok) progIssues.push(ledgerAudit.issues[0]);
        return `
            ${pageHeaderHtml('program_points', `
                <button type="button" onclick="ToCallApp.processMonthlyProgramFee()" class="tc-btn tc-btn-xs">월 사용료 처리</button>
                <button type="button" onclick="ToCallApp.exportProgramPointsExcel()" class="tc-btn tc-btn-outline tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('program_points', false)}
            `)}
            ${renderLedgerAssertBanner('program_points', progIssues)}
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <span class="tc-tag tnum" data-metric-key="prog_charged">총 충전: ${fmtNum(sum.charged)}P</span>
                <span class="tc-tag tc-tag-surface tnum" data-metric-key="prog_used">총 사용: ${fmtNum(sum.used)}P</span>
                <span class="tc-tag tc-tag-dark tnum" data-metric-key="prog_remain">남은 포인트: ${fmtNum(sum.remain)}P</span>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>정산일시</th><th>지사</th><th>구분</th><th class="num">변동 포인트</th><th class="num">잔액</th><th>산출 내역</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(p => `<tr><td class="tnum">${esc(p.date)}</td><td>${esc(p.branch || state.branchName)}</td><td>${esc(p.category)}</td><td class="num tnum" style="color:${p.amount >= 0 ? '#111111' : '#9B1C1C'}; font-weight:600;">${p.amount >= 0 ? '+' : ''}${fmtNum(p.amount)}P</td><td class="num tnum">${fmtNum(p.balance)}P</td><td>${esc(p.note)}</td></tr>`).join('') : `<tr><td colspan="6" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('program_points', pg)}`;
    }

    // =========================================================================
    // [15] 유료DB사용통계 (3대 카드 + 지사별 과금 표 + 세부 보기 직원 드릴다운)
    // =========================================================================
    function renderPaidDbStats() {
        const list = state.paidDbStats;
        const totalAmt = list.reduce((a, p) => a + p.amount, 0);
        const avgAmt = list.length ? Math.round(totalAmt / list.length) : 0;

        const branchMap = {};
        list.forEach(p => {
            const br = p.branch || state.branchName;
            if (!branchMap[br]) branchMap[br] = { branch: br, connCnt: 0, connAmt: 0, sec10Cnt: 0, sec10Amt: 0, cpaCnt: 0, cpaAmt: 0, totalAmt: 0 };
            const g = branchMap[br];
            if (p.mode === 'connect') { g.connCnt++; g.connAmt += p.amount; }
            else if (p.mode === '10sec') { g.sec10Cnt++; g.sec10Amt += p.amount; }
            else if (p.mode === 'cpa') { g.cpaCnt++; g.cpaAmt += p.amount; }
            g.totalAmt += p.amount;
        });
        const branchRows = Object.values(branchMap);

        const drillList = ui.paidStats.drillBranch ? list.filter(p => (p.branch || state.branchName) === ui.paidStats.drillBranch) : [];
        const agentMap = {};
        drillList.forEach(p => {
            const k = p.agent || '미지정';
            if (!agentMap[k]) agentMap[k] = { agent: k, cnt: 0, amt: 0 };
            agentMap[k].cnt++; agentMap[k].amt += p.amount;
        });
        const drillAgents = Object.values(agentMap);

        return `
            ${pageHeaderHtml('paid_db_stats', '')}
            <div class="tc-kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">유료 DB 사용 금액 합계</span><strong class="tc-kpi-val">${fmtNum(totalAmt)}P</strong><span class="tc-kpi-sub">1P = 1원</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">차감 건수</span><strong class="tc-kpi-val">${fmtNum(list.length)}건</strong><span class="tc-kpi-sub">과금 확정 합계</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">건당 평균</span><strong class="tc-kpi-val">${fmtNum(avgAmt)}P</strong><span class="tc-kpi-sub">평균 차감 단가</span></div>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>지사명</th><th class="num">연결 과금 (건/P)</th><th class="num">10초 과금 (건/P)</th><th class="num">CPA 과금 (건/P)</th><th class="num">합계 포인트</th><th class="center">직원별 세부</th></tr></thead>
                <tbody>${branchRows.length ? branchRows.map(r => `<tr>
                    <td style="font-weight:700;">${esc(r.branch)}</td>
                    <td class="num tnum">${r.connCnt}건 / ${fmtNum(r.connAmt)}P</td>
                    <td class="num tnum">${r.sec10Cnt}건 / ${fmtNum(r.sec10Amt)}P</td>
                    <td class="num tnum">${r.cpaCnt}건 / ${fmtNum(r.cpaAmt)}P</td>
                    <td class="num tnum" style="font-weight:700;">${fmtNum(r.totalAmt)}P</td>
                    <td class="center"><button type="button" onclick="ToCallApp.togglePaidDrill('${escJsArg(r.branch)}')" class="tc-btn tc-btn-outline tc-btn-xs">세부 보기</button></td>
                </tr>`).join('') : `<tr><td colspan="6" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${ui.paidStats.drillBranch ? `
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">${esc(ui.paidStats.drillBranch)} — 직원별 유료 DB 차감 세부</h2><button type="button" onclick="ToCallApp.togglePaidDrill('')" class="tc-btn tc-btn-secondary tc-btn-xs">닫기</button></div>
                    <div class="tc-table-wrap"><table class="tc-table">
                        <thead><tr><th>담당자</th><th class="num">차감 건수</th><th class="num">차감 합계</th></tr></thead>
                        <tbody>${drillAgents.length ? drillAgents.map(a => `<tr><td style="font-weight:600;">${esc(a.agent)}</td><td class="num tnum">${a.cnt}건</td><td class="num tnum" style="font-weight:700;">${fmtNum(a.amt)}P</td></tr>`).join('') : `<tr><td colspan="3" class="center" style="padding:24px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                    </table></div>
                </div>
            ` : ''}`;
    }

    // =========================================================================
    // [16] 포인트확인 (4대 카드 + 원장 + 직원별 유료 DB 차감 + 엑셀 다운로드)
    // =========================================================================
    function getFilteredPointsLedger() {
        return state.pointsLedger.filter(p => {
            const d = String(p.date || '').slice(0, 10);
            if (ui.points.from && d < ui.points.from) return false;
            if (ui.points.to && d > ui.points.to) return false;
            return true;
        });
    }

    function renderPointsLedger() {
        const list = getFilteredPointsLedger();
        const pg = paginateList(list.slice().reverse(), 'points_ledger');
        const periodCharged = list.filter(p => p.amount > 0).reduce((a, p) => a + p.amount, 0);
        const periodDeducted = list.filter(p => p.amount < 0).reduce((a, p) => a + Math.abs(p.amount), 0);
        const ledgerAudit = computePointsLedgerAudit();

        const agentDeduct = {};
        state.paidDbStats.forEach(p => {
            const k = p.agent || '미지정';
            if (!agentDeduct[k]) agentDeduct[k] = { agent: k, cnt: 0, amt: 0 };
            agentDeduct[k].cnt++; agentDeduct[k].amt += p.amount;
        });
        const agentDeductRows = Object.values(agentDeduct);

        return `
            ${pageHeaderHtml('points_ledger', `
                <button type="button" onclick="ToCallApp.exportPointsLedgerExcel()" class="tc-btn tc-btn-xs">엑셀 다운로드</button>
                ${renderPageSizeSelect('points_ledger', false)}
            `)}
            ${renderLedgerAssertBanner('points_ledger', ledgerAudit.issues)}
            <div class="tc-kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">현재 잔액</span><strong class="tc-kpi-val tnum" data-metric-key="pt_bal">${fmtNum(getCurrentPoints())}P</strong><span class="tc-kpi-sub">1P = 1원</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">조회 기간 충전</span><strong class="tc-kpi-val tnum" data-metric-key="pt_chg">+${fmtNum(periodCharged)}P</strong><span class="tc-kpi-sub">충전 합계</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">조회 기간 차감</span><strong class="tc-kpi-val tnum" data-metric-key="pt_ded">-${fmtNum(periodDeducted)}P</strong><span class="tc-kpi-sub">사용·차감 합계</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">원장 내역</span><strong class="tc-kpi-val tnum" data-metric-key="pt_cnt">${fmtNum(list.length)}건</strong><span class="tc-kpi-sub">조회 기간 거래 수</span></div>
            </div>
            <div class="tc-filter-bar">
                <input type="date" id="ptFrom" value="${esc(ui.points.from)}" class="tc-input tnum">
                <input type="date" id="ptTo" value="${esc(ui.points.to)}" class="tc-input tnum">
                <button type="button" onclick="ToCallApp.applyPointsFilter()" class="tc-btn tc-btn-xs">조회</button>
                <button type="button" onclick="ToCallApp.resetPointsFilter()" class="tc-btn tc-btn-secondary tc-btn-xs">초기화</button>
            </div>
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">관리자 포인트 충전 · 차감 · 조정</h2></div>
                <form onsubmit="ToCallApp.adjustPoints(event)" style="display:grid; grid-template-columns:130px 150px 1fr 120px; gap:8px;">
                    <select id="ptTypeSel" class="tc-select"><option value="충전">충전 (+)</option><option value="차감">차감 (-)</option><option value="조정">관리자 조정</option></select>
                    <input type="number" id="ptAmtInput" required min="100" step="100" placeholder="금액(P)" class="tc-input tnum">
                    <input type="text" id="ptNoteInput" required placeholder="사유 입력" class="tc-input">
                    <button type="submit" class="tc-btn">원장 반영</button>
                </form>
            </div>
            <div class="tc-table-wrap"><table class="tc-table">
                <thead><tr><th>일시</th><th>유형</th><th>항목</th><th class="num">변동 포인트</th><th class="num">거래 후 잔액</th><th>비고</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(p => `<tr><td class="tnum">${esc(p.date)}</td><td><span class="tc-status-pill ${p.amount > 0 ? 'is-solid' : 'is-danger'}">${esc(p.type)}</span></td><td>${esc(p.category)}</td><td class="num tnum" style="font-weight:700; color:${p.amount >= 0 ? '#111111' : '#9B1C1C'};">${p.amount >= 0 ? '+' : ''}${fmtNum(p.amount)}P</td><td class="num tnum" style="font-weight:600;">${fmtNum(p.balance)}P</td><td>${esc(p.note)}</td></tr>`).join('') : `<tr><td colspan="6" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('points_ledger', pg)}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">직원별 유료 DB 차감 내역</h2></div>
                <div class="tc-table-wrap"><table class="tc-table">
                    <thead><tr><th>직원명</th><th class="num">유료 DB 차감 건수</th><th class="num">차감 포인트 합계</th></tr></thead>
                    <tbody>${agentDeductRows.length ? agentDeductRows.map(a => `<tr><td style="font-weight:600;">${esc(a.agent)}</td><td class="num tnum">${a.cnt}건</td><td class="num tnum" style="color:#9B1C1C; font-weight:700;">-${fmtNum(a.amt)}P</td></tr>`).join('') : `<tr><td colspan="3" class="center" style="padding:24px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
                </table></div>
            </div>`;
    }

    // =========================================================================
    // [17] 로그인 기록 (기간·검색·실패만·오늘 + 3대 카드 + 감사 로그 표)
    // =========================================================================
    function getFilteredLoginLogs() {
        const f = ui.logs;
        return state.loginLogs.filter(l => {
            const d = String(l.at || '').slice(0, 10);
            if (f.from && d < f.from) return false;
            if (f.to && d > f.to) return false;
            if (f.failOnly && l.result === '성공') return false;
            if (f.q) {
                const hay = `${l.userId} ${l.name} ${l.branch} ${l.ip} ${l.device}`.toLowerCase();
                if (!hay.includes(f.q.toLowerCase())) return false;
            }
            return true;
        });
    }

    function renderLoginLogs() {
        const list = getFilteredLoginLogs();
        const pg = paginateList(list, 'login_logs');
        const okCnt = list.filter(l => l.result === '성공').length;
        const failCnt = list.filter(l => l.result !== '성공').length;
        const uniqUsers = new Set(list.filter(l => l.result === '성공').map(l => l.userId)).size;

        return `
            ${pageHeaderHtml('login_logs', `
                <button type="button" onclick="ToCallApp.exportLoginLogsExcel()" class="tc-btn tc-btn-secondary tc-btn-xs">감사 로그 엑셀 저장</button>
                ${renderPageSizeSelect('login_logs', false)}
            `)}
            <div class="tc-kpi-grid" style="grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">로그인 성공</span><strong class="tc-kpi-val">${fmtNum(okCnt)}건</strong><span class="tc-kpi-sub">조회 기간 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">로그인한 사람</span><strong class="tc-kpi-val">${fmtNum(uniqUsers)}명</strong><span class="tc-kpi-sub">고유 아이디 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">로그인 실패</span><strong class="tc-kpi-val">${fmtNum(failCnt)}건</strong><span class="tc-kpi-sub">오류 · 차단 포함</span></div>
            </div>
            <form onsubmit="ToCallApp.applyLogsFilter(event)" class="tc-filter-bar">
                <input type="date" id="logFrom" value="${esc(ui.logs.from)}" class="tc-input tnum">
                <input type="date" id="logTo" value="${esc(ui.logs.to)}" class="tc-input tnum">
                <input type="text" id="logQ" value="${esc(ui.logs.q)}" placeholder="아이디 · 이름 · 지사 · IP 검색" class="tc-input" style="min-width:210px;">
                <label class="tc-switch"><input type="checkbox" id="logFailOnly" ${ui.logs.failOnly ? 'checked' : ''}> 실패만</label>
                <button type="submit" class="tc-btn tc-btn-xs">조회</button>
                <button type="button" onclick="ToCallApp.setLogsToday()" class="tc-btn tc-btn-secondary tc-btn-xs">오늘</button>
            </form>
            <div class="tc-table-wrap"><table class="tc-table" style="min-width:920px;">
                <thead><tr><th>접속일시</th><th>지사</th><th>아이디</th><th>성명</th><th>접속 매체</th><th>단말 · 브라우저</th><th>앱 버전</th><th>공인 IP</th><th class="center">결과</th></tr></thead>
                <tbody>${pg.slice.length ? pg.slice.map(l => `<tr><td class="tnum">${esc(l.at)}</td><td>${esc(l.branch || state.branchName)}</td><td class="tnum">${esc(l.userId)}</td><td style="font-weight:600;">${esc(l.name)}</td><td>${esc(l.channel)}</td><td>${esc(l.device)}</td><td class="tnum">${esc(l.appVer)}</td><td class="tnum">${esc(l.ip)}</td><td class="center"><span class="tc-status-pill ${l.result === '성공' ? 'is-solid' : 'is-danger'}">${esc(l.result)}</span></td></tr>`).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table></div>
            ${renderPaginationHtml('login_logs', pg)}`;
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
        applyWorkspaceMetricHighlights(ws);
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

    function restartMonitorTimer() {
        if (monitorTimerId) { clearInterval(monitorTimerId); monitorTimerId = null; }
        if (monitorIntervalSec > 0) {
            monitorTimerId = setInterval(() => {
                if (currentMenu === 'monitoring') hydrateFromLiveGas();
            }, monitorIntervalSec * 1000);
        }
    }

    // ── 웹 다이얼러 액션 ──
    function clearDialerTimers() {
        if (dialer.countdownTimer) { clearTimeout(dialer.countdownTimer); dialer.countdownTimer = null; }
        if (dialer.callTimer) { clearInterval(dialer.callTimer); dialer.callTimer = null; }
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
            lead = { id: 'M-' + Date.now(), campaignId: 'MANUAL', campaignName: '[수동발신] 직접 건 번호', name: '수동발신 고객', phone: rawPhone, gender: '-', age: '-', address: '-', isPaid: false };
        } else {
            const idx = state.dialQueue.findIndex(q => q.status === '대기' && !isBlacklisted(q.phone) && (state.settings.paidDbEnabled || !q.isPaid));
            if (idx === -1) { dialer.statusText = '발신 대기열이 비어 있습니다. DB파일을 등록하거나 [재통화]를 실행해 주세요.'; renderCurrent(); return; }
            lead = state.dialQueue[idx];
            lead.status = '배정중';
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
        clearDialerTimers(); dialer.phase = 'after_call'; dialer.callEndMs = Date.now();
        dialer.statusText = '통화가 종료되었습니다. 우측 결과 버튼 중 하나를 선택해 저장하세요.';
        renderCurrent();
    }
    function dialerSaveResult(code) {
        if (dialer.phase !== 'after_call' || !dialer.currentLead) return;
        clearDialerTimers();
        const normCode = normalizeCode(code);
        const lead = dialer.currentLead, label = codeToLabel(normCode);
        const dur = Math.max(1, dialer.elapsedSec), callId = 'C-' + Date.now(), nowStr = nowDateTimeStr();
        lead.status = '완료';
        const agentName = state.staff[0] ? state.staff[0].name : (getToCallUser().name || '관리자');
        const newCall = {
            callId, calledAt: nowStr, branch: state.branchName, dept: '', campaignName: lead.campaignName,
            agent: agentName, stage: '1차', dialType: dialer.mode === 'auto' ? '자동' : '수동',
            customerName: lead.name, phone: lead.phone, resultCode: normCode, resultLabel: label,
            durationSec: dur, isPaid: !!lead.isPaid, hasRecording: false, recFileId: '', recFileName: '',
            secondOwner: '', secondStatus: normCode === '200' ? '2차 콜 대기' : '', reserveAt: '', memo: ''
        };
        state.calls.unshift(newCall);
        if (normCode === '210' && !isBlacklisted(lead.phone)) {
            state.blacklist.unshift({ id: 'BLK-' + Date.now(), phone: lead.phone, reason: '블랙고객 통화결과 자동 차단', source: '자동등록', regBy: agentName, regAt: nowStr, branch: '전체 공통', name: lead.name, memo: '' });
            callToCallGas('web/blacklist/add', { phone: lead.phone, reason: '블랙고객 통화결과 자동 차단', source: '자동등록', regBy: agentName, branch: '전체 공통', name: lead.name }).catch(() => {});
        }
        dialer.lastSavedCallId = callId; dialer.phase = 'idle'; dialer.currentLead = null; dialer.elapsedSec = 0;
        dialer.statusText = `[${label}] 저장 완료.`;
        saveState(); renderCurrent();
    }

    // ── 캠페인 / DB 모달 & 직접 입력 파싱 ──
    function openCampaignModal(mode, editId) {
        pendingUploadRows = null;
        document.getElementById('cmpMode').value = mode || 'create';
        document.getElementById('cmpEditId').value = editId || '';
        const titleEl = document.getElementById('tcCampaignModalTitle');
        if (titleEl) titleEl.textContent = mode === 'edit' ? 'DB파일(캠페인) 수정' : (mode === 'upload' ? '고객 DB 추가 업로드' : '새 DB파일(캠페인) 만들기');
        const sel = document.getElementById('cmpDept');
        if (sel) {
            const opts = ['<option value="공통(부서 구분 없음)">공통 (부서 구분 없음)</option>'].concat(
                state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`)
            );
            sel.innerHTML = opts.join('');
        }
        const existing = editId ? state.campaigns.find(c => c.id === editId) : null;
        document.getElementById('cmpName').value = existing ? existing.name : '';
        document.getElementById('cmpBranch').value = existing ? (existing.branch || state.branchName) : state.branchName;
        if (existing && sel) sel.value = existing.dept || '공통(부서 구분 없음)';
        document.getElementById('cmpActive').checked = existing ? existing.status === '활성' : true;
        document.getElementById('cmpReuseAbsent').checked = existing ? !!existing.reuseAbsent : true;
        document.getElementById('cmpArchived').checked = existing ? !!existing.archived : false;
        document.getElementById('cmpMemo').value = existing ? (existing.memo || '') : '';
        document.getElementById('cmpDirectInput').value = '';
        const prev = document.getElementById('cmpParsePreview'); if (prev) prev.textContent = '';
        const f = document.getElementById('cmpFile');
        if (f) { f.value = ''; f.onchange = () => parseCampaignFile(f.files[0]); }
        openModal('tcCampaignModal');
    }

    function parseCampaignFile(file) {
        const prev = document.getElementById('cmpParsePreview');
        if (!file) { pendingUploadRows = null; if (prev) prev.textContent = ''; return; }
        const chk = validateSpreadsheetFile(file);
        if (!chk.ok) { pendingUploadRows = null; alert(chk.message); return; }
        const ext = chk.ext;
        const handleAoA = (aoa) => {
            const cleaned = [];
            for (let i = 1; i < aoa.length; i++) {
                const r = aoa[i] || [], phone = String(r[1] || '').replace(/[^0-9-]/g, '').trim();
                if (!phone || phone.replace(/\D/g, '').length < 9) continue;
                cleaned.push({ name: String(r[0] || `고객${i}`).trim(), phone, gender: String(r[2] || '').trim(), age: String(r[3] || '').trim(), address: String(r[4] || '').trim() });
                if (cleaned.length >= 5000) break;
            }
            pendingUploadRows = cleaned;
            if (prev) prev.textContent = `파일 검증 완료: 유효 전화번호 ${fmtNum(cleaned.length)}건 (${file.name})`;
        };
        if (ext === 'csv') { const r = new FileReader(); r.onload = () => handleAoA(String(r.result || '').split(/\r?\n/).filter(Boolean).map(l => l.split(','))); r.readAsText(file, 'utf-8'); }
        else if (typeof global.XLSX !== 'undefined') { const r = new FileReader(); r.onload = (e) => { const wb = global.XLSX.read(new Uint8Array(e.target.result), { type: 'array' }); handleAoA(global.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })); }; r.readAsArrayBuffer(file); }
    }

    function parseDirectTextarea(txt) {
        const out = [];
        String(txt || '').split(/\r?\n/).forEach((line, idx) => {
            const trimmed = line.trim();
            if (!trimmed) return;
            const cols = trimmed.split(/[,\t]+/).map(x => x.trim());
            let name = cols[0] || '', phone = cols[1] || '';
            if (!phone && name.replace(/\D/g, '').length >= 9) { phone = name; name = `고객${idx + 1}`; }
            if (phone.replace(/\D/g, '').length < 9) return;
            out.push({ name: name || `고객${idx + 1}`, phone, gender: cols[2] || '', age: cols[3] || '', address: cols[4] || '' });
        });
        return out;
    }

    async function submitNewCampaign(ev) {
        ev.preventDefault();
        const mode = document.getElementById('cmpMode').value;
        const editId = document.getElementById('cmpEditId').value;
        const name = document.getElementById('cmpName').value.trim();
        const branch = document.getElementById('cmpBranch').value.trim() || state.branchName;
        const dept = document.getElementById('cmpDept').value;
        const active = document.getElementById('cmpActive').checked;
        const reuseAbsent = document.getElementById('cmpReuseAbsent').checked;
        const archived = document.getElementById('cmpArchived').checked;
        const memo = document.getElementById('cmpMemo').value.trim();

        if (mode === 'edit' && editId) {
            const c = state.campaigns.find(x => x.id === editId);
            if (c) { c.name = name; c.branch = branch; c.dept = dept; c.status = active ? '활성' : '비활성'; c.reuseAbsent = reuseAbsent; c.archived = archived; c.memo = memo; }
            saveState(); closeModal('tcCampaignModal'); renderCurrent();
            callToCallGas('web/campaigns/update', { id: editId, name, dept, status: active ? '활성' : '비활성' }).catch(() => {});
            return;
        }

        const directRows = parseDirectTextarea(document.getElementById('cmpDirectInput').value);
        const fileRows = Array.isArray(pendingUploadRows) ? pendingUploadRows : [];
        const rows = fileRows.concat(directRows);
        if (!rows.length) {
            alert('DB 파일(XLS/XLSX/CSV)을 첨부하거나 하단 [고객 직접 입력]란에 전화번호를 1건 이상 입력해 주세요.');
            return;
        }
        const f = document.getElementById('cmpFile');
        const fileName = (f && f.files[0]) ? f.files[0].name : `${name.replace(/\s+/g, '_')}_직접입력.csv`;
        const sourceType = (fileRows.length && directRows.length) ? '파일+직접입력' : (directRows.length ? '직접 입력' : '파일 업로드');
        const uploader = getToCallUser().name || '관리자';

        const seen = new Set();
        let dupExcluded = 0;
        const validRows = [];
        rows.forEach(r => {
            const norm = String(r.phone).replace(/\D/g, '');
            if (seen.has(norm) || isBlacklisted(norm)) { dupExcluded++; return; }
            seen.add(norm);
            validRows.push(r);
        });

        const id = 'CMP-' + String(Date.now()).slice(-6);
        state.campaigns.unshift({
            id, name, dept, branch, regDate: todayStr(0), fileName, sourceType, uploader,
            totalRows: validRows.length, dialedRows: 0, absentRows: 0, forwardRows: 0, dupExcluded,
            status: active ? '활성' : '비활성', reuseAbsent, reuseForward: reuseAbsent, archived, memo, isPaid: false
        });
        validRows.forEach((r, idx) => state.dialQueue.push(Object.assign({ id: `${id}-${idx + 1}`, campaignId: id, campaignName: name, status: '대기', isPaid: false }, r)));
        saveState(); closeModal('tcCampaignModal'); renderCurrent();

        try {
            const res = await callToCallGas('web/campaigns/create', {
                id, name, dept, branch, fileName, sourceType, uploader, active, reuseAbsent, reuseForward: reuseAbsent, archived, memo, rows: validRows
            });
            if (res && res.ok) hydrateFromLiveGas();
        } catch (_) {}
    }

    function openCustomerListModal(cmpId) {
        const cmp = state.campaigns.find(c => c.id === cmpId);
        const list = state.dialQueue.filter(q => q.campaignId === cmpId || (cmp && q.campaignName === cmp.name));
        const titleEl = document.getElementById('tcCustomerListModalTitle');
        if (titleEl) titleEl.textContent = `DB 표 고객 목록 — ${cmp ? cmp.name : cmpId} (${fmtNum(list.length)}명)`;
        const bodyEl = document.getElementById('tcCustomerListBody');
        if (bodyEl) {
            bodyEl.innerHTML = `<table class="tc-table">
                <thead><tr><th>고객명</th><th>전화번호</th><th>성별</th><th>나이</th><th>주소</th><th class="center">배정상태</th><th>담당자</th></tr></thead>
                <tbody>${list.length ? list.map(q => `<tr><td style="font-weight:600;">${esc(q.name)}</td><td class="tnum">${esc(q.phone)}</td><td>${esc(q.gender || '-')}</td><td class="tnum">${esc(q.age || '-')}</td><td>${esc(q.address || '-')}</td><td class="center"><span class="tc-status-pill">${esc(q.status || '대기')}</span></td><td>${esc(q.assignedTo || '-')}</td></tr>`).join('') : `<tr><td colspan="7" class="center" style="padding:28px; color:#888888;">등록된 내역이 없습니다.</td></tr>`}</tbody>
            </table>`;
        }
        openModal('tcCustomerListModal');
    }

    async function saveAllSettings(ev) {
        ev.preventDefault();
        state.branchName = document.getElementById('setBranch').value.trim() || '본사 지사';
        state.settings.allocBatchSize = Number(document.getElementById('setAlloc').value) || 3;
        state.settings.holdMinutes = Number(document.getElementById('setHold').value) || 60;
        state.settings.autoSkipSec = Number(document.getElementById('setAutoSkip').value) || 30;
        state.settings.minRecSec = Number(document.getElementById('setMinRec').value) || 5;
        state.settings.appLatestVersion = cleanVersionText(document.getElementById('setAppVer').value, CFG.APK_VERSION);
        state.settings.appForceUpdate = document.getElementById('setForceUpd').checked;
        state.settings.branchSuspended = document.getElementById('setSuspend').checked;
        const customUrl = document.getElementById('setGasUrl').value.trim();
        if (customUrl && customUrl !== CFG.TOCALL_GAS_URL) localStorage.setItem(KEY_GAS_OVERRIDE, customUrl);
        else localStorage.removeItem(KEY_GAS_OVERRIDE);
        saveState();
        try {
            const payload = Object.assign({ branchName: state.branchName }, state.settings);
            const r = await callToCallGas('web/settings/save', { settings: payload });
            if (r && r.ok) { liveSyncOk = true; lastSyncAt = nowDateTimeStr().slice(11, 16); }
        } catch (_) {}
        renderCurrent();
        alert('환경설정이 저장 및 실서버 시트에 동기화되었습니다.');
    }

    // ── 9개 메뉴 엑셀 다운로드 핸들러 (UTF-8 BOM CSV) ──
    function exportStatsExcel() {
        const rows = [];
        [['지사별', buildStatGroupRows('branch')], ['캠페인별', buildStatGroupRows('campaign')], ['담당자별', buildStatGroupRows('agent')]].forEach(([grp, list]) => {
            list.forEach(r => {
                const rate = r.dbTarget ? ((r.dbConv / r.dbTarget) * 100).toFixed(1) + '%' : '0.0%';
                rows.push([grp, r.key, r.total, r.c200, r.c230, r.c220, r.c420, r.c430, r.c400, r.c410, r.c210, r.dbTarget, r.dbConv, rate, r.sWait, r.sAlloc, r.sImm, r.sProp, r.sAppr, r.sRes, r.sAbs, r.sFinAbs, r.sCancel, r.sRej]);
            });
        });
        exportCsvExcel('통계확인', ['구분유형', '대상', '총통화', '접수전환', '가망고객', '전화돌림', '상담 중 거절', '본인아님', '부재', '결번', '블랙고객', 'DB대상수', 'DB전환수', 'DB전환율', '대기', '할당', '즉시상담', '제안완료', 'DB승인', '예약', '부재(2차)', '최종부재', '취소', 'DB반려'], rows);
    }
    function exportRecordingsExcel() {
        const list = getFilteredRecordings();
        exportCsvExcel('녹취내역', ['통화일시', '구분', '발신방식', '담당자', '고객명', '전화번호', '결과', '통화초', '녹취파일명'], list.map(c => [c.calledAt, c.stage, c.dialType, c.agent, c.customerName, c.phone, c.resultLabel, c.durationSec, c.recFileName]));
    }
    function exportReceptionsExcel() {
        const list = getFilteredReceptions();
        exportCsvExcel('접수관리', ['접수일시', '1차담당자', '고객명', '전화번호', '담당2차', '예약일시', '상담메모', '진행상태'], list.map(c => [c.calledAt, c.agent, c.customerName, c.phone, c.secondOwner, c.reserveAt, c.memo, c.secondStatus || '2차 콜 대기']));
    }
    function exportBlacklistExcel(scope) {
        const all = state.blacklist;
        const filtered = getFilteredBlacklist();
        const pg = paginateList(filtered, 'blacklist');
        const target = scope === 'all' ? all : (scope === 'page' ? pg.slice : filtered);
        const suffix = scope === 'all' ? '블랙리스트_전체' : (scope === 'page' ? '블랙리스트_현재화면' : '블랙리스트_현재조건');
        exportCsvExcel(suffix, ['지사', '전화번호', '이름', '차단사유', '메모', '등록경로', '등록자', '등록일시'], target.map(b => [b.branch || '전체 공통', b.phone, b.name, b.reason, b.memo, b.source, b.regBy, b.regAt]));
    }
    function exportStaffExcel() {
        const list = getFilteredStaff();
        exportCsvExcel('직원관리', ['권한', '대표연락처', '본사', '지사명', '부서명', '이름', '아이디', '담당2차', '2차콜', '최근발신번호', '단말모델', '앱버전', '상태', '등록일', '최종접속일', '유료DB사용'], list.map(s => [s.role, s.contactPhone, s.hqName, s.branch, s.dept, s.name, s.userId, s.secondOwner, s.secondCallOn ? 'ON' : 'OFF', s.callerNo, s.deviceModel, cleanVersionText(s.appVersion, CFG.APK_VERSION), s.blocked ? '차단' : s.status, s.regDate, s.lastLoginAt, s.paidDbAllowed ? 'ON' : 'OFF']));
    }
    function exportOwnDbExcel() {
        const list = state.campaigns.filter(c => !ui.ownDb.selectedDate || c.regDate === ui.ownDb.selectedDate);
        exportCsvExcel('자체DB관리', ['올린날짜', '구분', 'DB표이름', '캠페인명', '지사', '받을부서', '올린사람', '들어간수', '중복제외', '지금고객수', '남은미배정', '통화함', '상태'], list.map(c => [c.regDate, c.sourceType, c.fileName, c.name, c.branch, c.dept, c.uploader, c.totalRows, c.dupExcluded || 0, c.totalRows, Math.max(0, c.totalRows - c.dialedRows), c.dialedRows, c.status]));
    }
    function exportOwnFilesExcel() {
        const list = getFilteredOwnFiles();
        exportCsvExcel('자체DB파일', ['등록일', '캠페인명', '파일명', '부서', '총건수', '발신완료', '잔여건수', '부재', '전화돌림', '상태'], list.map(c => [c.regDate, c.name, c.fileName, c.dept, c.totalRows, c.dialedRows, Math.max(0, c.totalRows - c.dialedRows), c.absentRows, c.forwardRows, c.status]));
    }
    function exportProgramPointsExcel() {
        const list = state.pointsLedger.filter(p => p.category === '프로그램사용' || p.category === '프로그램충전');
        exportCsvExcel('프로그램사용포인트', ['정산일시', '지사', '구분', '변동포인트', '잔액', '산출내역'], list.map(p => [p.date, p.branch || state.branchName, p.category, p.amount, p.balance, p.note]));
    }
    function exportPointsLedgerExcel() {
        const list = getFilteredPointsLedger();
        exportCsvExcel('포인트확인', ['일시', '지사', '유형', '항목', '변동포인트', '거래후잔액', '비고'], list.map(p => [p.date, p.branch || state.branchName, p.type, p.category, p.amount, p.balance, p.note]));
    }
    function exportLoginLogsExcel() {
        const list = getFilteredLoginLogs();
        exportCsvExcel('로그인기록', ['접속일시', '지사', '아이디', '성명', '접속매체', '단말정보', '앱버전', '공인IP', '결과'], list.map(l => [l.at, l.branch || state.branchName, l.userId, l.name, l.channel, l.device, l.appVer, l.ip, l.result]));
    }

    function init() {
        const bm = document.getElementById('tcBrandMark'); if (bm) bm.textContent = CFG.BRAND_MARK;
        const bn = document.getElementById('tcBrandName'); if (bn) bn.textContent = CFG.BRAND_NAME;
        document.title = `${CFG.BRAND_NAME} — 통합 관제 시스템`;
        document.querySelectorAll('.tc-nav-item').forEach(btn => btn.addEventListener('click', () => selectMenu(btn.getAttribute('data-menu'))));
        const mobBtn = document.getElementById('tcMobileMenuToggle');
        if (mobBtn) mobBtn.addEventListener('click', () => { const sb = document.getElementById('tcSidebar'); if (sb) sb.classList.toggle('is-open'); });
        window.addEventListener('beforeunload', () => {
            if (currentBlobUrl) { try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {} currentBlobUrl = ''; }
        });

        renderCurrent();
        fetchPublicAppLatest();
        if (localStorage.getItem(KEY_TOKEN)) {
            hydrateFromLiveGas();
        } else {
            openLoginGate();
        }
        restartMonitorTimer();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    global.ToCallApp = {
        selectMenu, renderCurrent, syncLiveNow: hydrateFromLiveGas, openLoginGate, logoutSession, submitStandaloneLogin,
        openNoticeShortcut: (tabKey) => { currentNoticeKey = tabKey || 'apk'; selectMenu('notices'); },
        setPage: (menuKey, pageNum) => { ui.page[menuKey] = Math.max(1, pageNum); renderCurrent(); },
        setPageSize: (menuKey, size) => { ui.pageSize[menuKey] = size; ui.page[menuKey] = 1; renderCurrent(); },
        setMonitorInterval: (sec) => { monitorIntervalSec = sec; restartMonitorTimer(); },
        applyMonitorFilter: (ev) => {
            ev.preventDefault();
            ui.mon = {
                q: document.getElementById('monQ').value.trim(),
                branch: document.getElementById('monBranch').value,
                dept: document.getElementById('monDept').value,
                agent: document.getElementById('monAgent').value,
                from: document.getElementById('monFrom').value,
                to: document.getElementById('monTo').value,
                result: document.getElementById('monResult').value
            };
            ui.page.monitoring = 1;
            renderCurrent();
        },
        resetMonitorFilter: () => { ui.mon = { q: '', branch: '', dept: '', agent: '', from: '', to: '', result: '' }; ui.page.monitoring = 1; renderCurrent(); },
        toggleStatsCallList: () => { ui.stats.showCallList = !ui.stats.showCallList; renderCurrent(); },
        setStatsBadge: (b) => { ui.stats.badge = b; ui.stats.showCallList = true; ui.page.stats = 1; renderCurrent(); },
        setRecTab: (k) => { ui.rec.tab = k; ui.page.recordings = 1; renderCurrent(); },
        toggleRecIncludeNoAudio: (checked) => { ui.rec.includeNoAudio = checked; ui.page.recordings = 1; renderCurrent(); },
        setRecQuery: (q) => { ui.rec.q = q.trim(); ui.page.recordings = 1; renderCurrent(); },
        setRecpTab: (k) => { ui.recp.tab = k; ui.page.receptions = 1; renderCurrent(); },
        setRecpStatus: (st) => { ui.recp.status = st; ui.page.receptions = 1; renderCurrent(); },
        setRecpQuery: (q) => { ui.recp.q = q.trim(); ui.page.receptions = 1; renderCurrent(); },
        setNoticeTab: (k) => { currentNoticeKey = k; renderCurrent(); },
        downloadLatestApk, openRecordingPlayer, closeAudioModal, openModal, closeModal,
        openCampaignModal, submitNewCampaign, openCustomerListModal,
        downloadSampleDbCsv: () => {
            exportCsvExcel('DB표준양식', ['이름', '전화번호', '성별', '나이', '주소'], [['홍길동', '010-1234-5678', '남', '42', '서울 강남구']]);
        },
        toggleOwnDbDate: (ds) => { ui.ownDb.selectedDate = (ui.ownDb.selectedDate === ds) ? '' : ds; ui.page.own_db = 1; renderCurrent(); },
        resetCalendarMonth: () => { state.calendarMonth = todayStr(0).slice(0, 7); ui.ownDb.selectedDate = ''; renderCurrent(); },
        setOwnFilesStatus: (st) => { ui.ownFiles.status = st; ui.page.own_files = 1; renderCurrent(); },
        toggleFileSelect: (id, ch) => { if (ch) selectedFiles.add(id); else selectedFiles.delete(id); },
        bulkCampaignStatus: (st) => {
            const ids = Array.from(selectedFiles);
            if (!ids.length) { alert('대상 DB파일을 먼저 선택해 주세요.'); return; }
            state.campaigns.forEach(c => { if (selectedFiles.has(c.id)) c.status = st; });
            selectedFiles.clear(); saveState(); renderCurrent();
            callToCallGas('web/campaigns/update', { ids, status: st }).catch(() => {});
        },
        bulkDeleteCampaigns: () => {
            const ids = Array.from(selectedFiles);
            if (!ids.length) { alert('삭제할 DB파일을 먼저 선택해 주세요.'); return; }
            if (!confirm(`선택한 ${ids.length}개 DB파일을 삭제하시겠습니까?`)) return;
            state.campaigns = state.campaigns.filter(c => !selectedFiles.has(c.id));
            selectedFiles.clear(); saveState(); renderCurrent();
            callToCallGas('web/campaigns/delete', { ids }).catch(() => {});
        },
        redialCampaign: (id) => {
            const c = state.campaigns.find(x => x.id === id);
            if (!c) return;
            const retryTargets = state.calls.filter(call => call.campaignName === c.name && (call.resultCode === '400' || call.resultCode === '220') && !isBlacklisted(call.phone));
            retryTargets.forEach((call, idx) => state.dialQueue.push({
                id: 'RD-' + Date.now() + '-' + idx, campaignId: c.id, campaignName: c.name,
                name: call.customerName, phone: call.phone, status: '대기', isPaid: c.isPaid
            }));
            c.status = '활성'; saveState(); renderCurrent();
            callToCallGas('web/campaigns/redial', { id }).catch(() => {});
            alert(retryTargets.length ? `미연결(부재·전화돌림) ${retryTargets.length}건을 발신 대기열에 재투입했습니다.` : '실서버에 미연결 건 재통화 요청을 전송했습니다.');
        },
        toggleRecSelect: (id, ch) => { if (ch) selectedReceptions.add(id); else selectedReceptions.delete(id); },
        distributeSelectedTo2nd: () => {
            const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
            if (!secondAgents.length) { alert('2차콜 ON 상태인 상담원이 없습니다.'); return; }
            const targets = selectedReceptions.size ? state.calls.filter(c => selectedReceptions.has(c.callId)) : state.calls.filter(c => c.resultCode === '200' && !c.secondOwner);
            if (!targets.length) { alert('배정할 접수전환 건을 선택해 주세요.'); return; }
            targets.forEach((c, idx) => { c.secondOwner = secondAgents[idx % secondAgents.length].name; c.secondStatus = '할당'; });
            const ids = targets.map(c => c.receptionId || c.callId);
            selectedReceptions.clear(); saveState(); renderCurrent();
            callToCallGas('web/receptions/distribute', { receptionIds: ids }).catch(() => {});
        },
        unassignSelectedFrom2nd: () => {
            if (!selectedReceptions.size) { alert('대기열에서 뺄 접수 건을 선택해 주세요.'); return; }
            const ids = [];
            state.calls.forEach(c => {
                if (selectedReceptions.has(c.callId)) {
                    c.secondOwner = ''; c.secondStatus = '2차 콜 대기';
                    ids.push(c.receptionId || c.callId);
                }
            });
            selectedReceptions.clear(); saveState(); renderCurrent();
            callToCallGas('web/receptions/unassign', { receptionIds: ids }).catch(() => {});
        },
        openReceptionModal: (callId) => {
            const c = state.calls.find(x => x.callId === callId);
            if (!c) return;
            document.getElementById('recModalCallId').value = c.callId;
            document.getElementById('tcRecModalInfo').textContent = `${c.calledAt} · 1차 ${c.agent} · 고객 ${c.customerName} (${c.phone})`;
            document.getElementById('recModalOwner').value = c.secondOwner || '';
            document.getElementById('recModalStatus').value = c.secondStatus || '2차 콜 대기';
            document.getElementById('recModalReserve').value = c.reserveAt || '';
            document.getElementById('recModalMemo').value = c.memo || '';
            openModal('tcReceptionModal');
        },
        submitReceptionModal: (ev) => {
            ev.preventDefault();
            const callId = document.getElementById('recModalCallId').value;
            const c = state.calls.find(x => x.callId === callId);
            if (!c) return;
            c.secondOwner = document.getElementById('recModalOwner').value.trim();
            c.secondStatus = document.getElementById('recModalStatus').value;
            c.reserveAt = document.getElementById('recModalReserve').value.trim();
            c.memo = document.getElementById('recModalMemo').value.trim();
            saveState(); closeModal('tcReceptionModal'); renderCurrent();
            callToCallGas('web/receptions/decide', { receptionId: c.receptionId || c.callId, callId: c.callId, secondOwner: c.secondOwner, decision: c.secondStatus, reserveAt: c.reserveAt, memo: c.memo }).catch(() => {});
        },
        quickDecideReceptionModal: (dec) => {
            document.getElementById('recModalStatus').value = dec;
            const form = document.querySelector('#tcReceptionModal form');
            if (form) form.requestSubmit();
        },
        setReceptionDecision: (id, dec) => {
            const c = state.calls.find(x => x.callId === id);
            if (!c) return;
            c.secondStatus = dec; saveState(); renderCurrent();
            callToCallGas('web/receptions/decide', { receptionId: c.receptionId || c.callId, callId: c.callId, decision: dec }).catch(() => {});
        },
        applyBlacklistFilter: (ev) => {
            ev.preventDefault();
            ui.blk = {
                branch: document.getElementById('blkFiltBranch').value,
                phone: document.getElementById('blkFiltPhone').value.trim(),
                q: document.getElementById('blkFiltQ').value.trim(),
                from: document.getElementById('blkFiltFrom').value,
                to: document.getElementById('blkFiltTo').value
            };
            ui.page.blacklist = 1; renderCurrent();
        },
        resetBlacklistFilter: () => { ui.blk = { branch: '', phone: '', q: '', from: '', to: '' }; ui.page.blacklist = 1; renderCurrent(); },
        toggleBlkSelect: (id, ch) => { if (ch) selectedBlacklist.add(id); else selectedBlacklist.delete(id); },
        addBlacklistSingle: (ev) => {
            ev.preventDefault();
            const branch = document.getElementById('blkBranchInput').value || '전체 공통';
            const rawPhone = document.getElementById('blkPhoneInput').value.trim();
            const digits = rawPhone.replace(/\D/g, '');
            if (digits.length < 9 || digits.length > 11) { alert('전화번호는 숫자 9~11자리로 입력해 주세요.'); return; }
            if (isBlacklisted(digits)) { alert('이미 블랙리스트에 등록된 번호입니다.'); return; }
            const name = document.getElementById('blkNameInput').value.trim();
            const reason = document.getElementById('blkReasonInput').value.trim() || '관리자 수동 등록';
            const memo = document.getElementById('blkMemoInput').value.trim();
            const regBy = getToCallUser().name || '관리자';
            state.blacklist.unshift({ id: 'BLK-' + Date.now(), branch, phone: rawPhone, name, reason, memo, source: '수동등록', regBy, regAt: nowDateTimeStr() });
            saveState(); renderCurrent();
            callToCallGas('web/blacklist/add', { branch, phone: rawPhone, name, reason, memo, source: '수동등록', regBy }).catch(() => {});
        },
        removeBlacklist: (id) => {
            state.blacklist = state.blacklist.filter(b => b.id !== id);
            selectedBlacklist.delete(id); saveState(); renderCurrent();
            callToCallGas('web/blacklist/delete', { id }).catch(() => {});
        },
        deleteSelectedBlacklist: () => {
            const ids = Array.from(selectedBlacklist);
            if (!ids.length) { alert('삭제할 블랙리스트 항목을 선택해 주세요.'); return; }
            if (!confirm(`선택한 ${ids.length}건을 블랙리스트에서 삭제하시겠습니까?`)) return;
            state.blacklist = state.blacklist.filter(b => !selectedBlacklist.has(b.id));
            selectedBlacklist.clear(); saveState(); renderCurrent();
            callToCallGas('web/blacklist/delete', { ids }).catch(() => {});
        },
        importBlacklistFile: (file) => {
            if (!file) return;
            const chk = validateSpreadsheetFile(file);
            if (!chk.ok) { alert(chk.message); return; }
            const regBy = getToCallUser().name || '관리자';
            const addMany = (rows) => {
                const addedItems = [];
                rows.forEach((r, i) => {
                    const p = String(r[0] || '').replace(/[^0-9-]/g, '').trim();
                    if (p.replace(/\D/g, '').length >= 9 && !isBlacklisted(p)) {
                        const item = { id: 'BLK-' + Date.now() + '-' + i, branch: String(r[3] || '전체 공통'), phone: p, reason: String(r[1] || '엑셀 일괄 등록'), name: String(r[2] || ''), memo: String(r[4] || ''), source: '엑셀일괄', regBy, regAt: nowDateTimeStr() };
                        state.blacklist.unshift(item);
                        addedItems.push(item);
                    }
                });
                saveState(); renderCurrent();
                if (addedItems.length) {
                    callToCallGas('web/blacklist/bulk', { items: addedItems, regBy }).catch(() => {});
                    alert(`${addedItems.length}건의 블랙리스트가 일괄 등록되었습니다.`);
                }
            };
            if (file.name.toLowerCase().endsWith('.csv')) { const rd = new FileReader(); rd.onload = () => addMany(String(rd.result || '').split(/\r?\n/).slice(1).map(l => l.split(','))); rd.readAsText(file, 'utf-8'); }
            else if (typeof global.XLSX !== 'undefined') { const rd = new FileReader(); rd.onload = (e) => { const wb = global.XLSX.read(new Uint8Array(e.target.result), { type: 'array' }); addMany(global.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 }).slice(1)); }; rd.readAsArrayBuffer(file); }
        },
        addDepartment: (ev) => {
            ev.preventDefault();
            const branch = document.getElementById('deptBranchInput').value.trim() || state.branchName;
            const name = document.getElementById('deptNameInput').value.trim();
            const manager = document.getElementById('deptMgrInput').value.trim();
            const note = document.getElementById('deptNoteInput').value.trim();
            if (!name) return;
            const id = 'D' + String(state.departments.length + 1).padStart(2, '0');
            state.departments.push({ id, branch, name, manager, active: true, note, regAt: nowDateTimeStr() });
            saveState(); renderCurrent();
            callToCallGas('web/departments/save', { id, branch, name, manager, note }).catch(() => {});
        },
        toggleDept: (id) => {
            const d = state.departments.find(x => x.id === id);
            if (!d) return;
            d.active = !d.active; saveState(); renderCurrent();
            callToCallGas('web/departments/toggle', { id }).catch(() => {});
        },
        setStaffRoleFilter: (r) => { ui.staff.role = r; ui.page.staff = 1; renderCurrent(); },
        toggleStaffIncludeBlocked: (ch) => { ui.staff.includeBlocked = ch; ui.page.staff = 1; renderCurrent(); },
        setStaffQuery: (q) => { ui.staff.q = q.trim(); ui.page.staff = 1; renderCurrent(); },
        toggleStaffPwVis: () => {
            const inp = document.getElementById('stfPassword');
            const btn = document.getElementById('stfPwToggleBtn');
            if (!inp || !btn) return;
            const show = inp.type === 'password';
            inp.type = show ? 'text' : 'password';
            btn.textContent = show ? '숨김' : '보기';
        },
        openStaffModal: (editId) => {
            const deptSel = document.getElementById('stfDept');
            if (deptSel) {
                deptSel.innerHTML = state.departments.length
                    ? state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('')
                    : '<option value="미배정">미배정 (부서 미등록)</option>';
            }
            const s = editId ? state.staff.find(x => x.id === editId) : null;
            document.getElementById('stfEditId').value = s ? s.id : '';
            document.getElementById('stfUserId').value = s ? s.userId : '';
            const pwInp = document.getElementById('stfPassword');
            pwInp.value = ''; pwInp.type = 'password'; pwInp.required = !s;
            const pwBtn = document.getElementById('stfPwToggleBtn'); if (pwBtn) pwBtn.textContent = '보기';
            const pwHint = document.getElementById('stfPwHint'); if (pwHint) pwHint.textContent = s ? '(변경 시에만 입력 · 비워두면 기존 유지)' : '(신규 필수)';
            document.getElementById('stfName').value = s ? s.name : '';
            document.getElementById('stfRole').value = s ? s.role : '상담원';
            document.getElementById('stfHqName').value = s ? (s.hqName || '본사') : '본사';
            document.getElementById('stfBranch').value = s ? (s.branch || state.branchName) : state.branchName;
            if (s && deptSel) deptSel.value = s.dept;
            document.getElementById('stfContactPhone').value = s ? (s.contactPhone || '') : '';
            document.getElementById('stfCallerNo').value = s ? (s.callerNo === '-' ? '' : s.callerNo) : '';
            document.getElementById('stfSecondOwner').value = s ? (s.secondOwner === '-' ? '' : s.secondOwner) : '';
            document.getElementById('stfSecondCallOn').checked = s ? !!s.secondCallOn : false;
            document.getElementById('stfPaidDbAllowed').checked = s ? !!s.paidDbAllowed : false;
            document.getElementById('stfBlocked').checked = s ? !!s.blocked : false;
            openModal('tcStaffModal');
        },
        submitStaffForm: async (ev) => {
            ev.preventDefault();
            const editId = document.getElementById('stfEditId').value;
            const password = document.getElementById('stfPassword').value.trim();
            if (!editId && !password) { alert('신규 직원 등록 시 비밀번호를 입력해 주세요.'); return; }
            const rec = {
                id: editId,
                userId: document.getElementById('stfUserId').value.trim(),
                password,
                name: document.getElementById('stfName').value.trim(),
                role: document.getElementById('stfRole').value,
                hqName: document.getElementById('stfHqName').value.trim() || '본사',
                branch: document.getElementById('stfBranch').value.trim() || state.branchName,
                dept: document.getElementById('stfDept').value,
                contactPhone: document.getElementById('stfContactPhone').value.trim(),
                callerNo: document.getElementById('stfCallerNo').value.trim(),
                secondOwner: document.getElementById('stfSecondOwner').value.trim() || '-',
                secondCallOn: document.getElementById('stfSecondCallOn').checked,
                paidDbAllowed: document.getElementById('stfPaidDbAllowed').checked,
                blocked: document.getElementById('stfBlocked').checked
            };
            try {
                const res = await callToCallGas('web/staff/save', rec);
                if (res && !res.ok) { alert(res.error || '직원 저장에 실패했습니다.'); return; }
                closeModal('tcStaffModal');
                await hydrateFromLiveGas();
            } catch (_) {
                const localRec = Object.assign({}, rec); delete localRec.password;
                if (editId) { const idx = state.staff.findIndex(x => x.id === editId); if (idx > -1) state.staff[idx] = Object.assign(state.staff[idx], localRec); }
                else state.staff.push(Object.assign({ id: 'S' + String(Date.now()).slice(-6), deviceModel: '미등록', appVersion: CFG.APK_VERSION, status: '오프라인', regDate: todayStr(0), lastLoginAt: '', todayCalls: 0, todaySuccess: 0, todayFail: 0, todayTalkSec: 0 }, localRec));
                saveState(); closeModal('tcStaffModal'); renderCurrent();
            }
        },
        toggleStaffField: (id, field) => {
            const s = state.staff.find(x => x.id === id);
            if (!s) return;
            s[field] = !s[field]; saveState(); renderCurrent();
            callToCallGas('web/staff/toggle', { id, field }).catch(() => {});
        },
        setPaidDbEnabled: (enabled) => {
            state.settings.paidDbEnabled = enabled;
            state.settings.paidAppliedAt = nowDateTimeStr();
            saveState(); renderCurrent();
            callToCallGas('web/settings/save', { settings: { paidDbEnabled: enabled } }).catch(() => {});
        },
        updateSetting: (key, val) => { state.settings[key] = val; saveState(); renderCurrent(); callToCallGas('web/settings/save', { settings: { [key]: val } }).catch(() => {}); },
        saveAllSettings,
        openNoticeModal: (editId) => {
            const n = editId ? state.customNotices.find(x => x.id === editId) : null;
            document.getElementById('ntcEditId').value = n ? n.id : '';
            document.getElementById('ntcTarget').value = n ? n.target : '모든 본사';
            document.getElementById('ntcTitle').value = n ? n.title : '';
            document.getElementById('ntcBody').value = n ? n.body : '';
            openModal('tcNoticeModal');
        },
        submitNoticeForm: async (ev) => {
            ev.preventDefault();
            const id = document.getElementById('ntcEditId').value;
            const target = document.getElementById('ntcTarget').value;
            const title = document.getElementById('ntcTitle').value.trim();
            const body = document.getElementById('ntcBody').value.trim();
            const author = getToCallUser().name || '관리자';
            const nowStr = nowDateTimeStr();
            if (id) {
                const idx = state.customNotices.findIndex(x => x.id === id);
                if (idx > -1) state.customNotices[idx] = Object.assign(state.customNotices[idx], { target, title, body, author, updatedAt: nowStr });
            } else {
                state.customNotices.unshift({ id: 'NTC-' + Date.now(), target, title, body, author, createdAt: nowStr, updatedAt: nowStr });
            }
            currentNoticeKey = 'custom';
            saveState(); closeModal('tcNoticeModal'); renderCurrent();
            callToCallGas('web/notices/save', { id, target, title, body, author }).catch(() => {});
        },
        deleteNotice: (id) => {
            if (!confirm('해당 공지사항을 삭제하시겠습니까?')) return;
            state.customNotices = state.customNotices.filter(n => n.id !== id);
            saveState(); renderCurrent();
            callToCallGas('web/notices/delete', { id }).catch(() => {});
        },
        shiftBillingMonth: (delta) => {
            const [y, m] = (state.billingMonth || todayStr(0).slice(0, 7)).split('-').map(Number);
            const d = new Date(y, m - 1 + delta, 1);
            state.billingMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            renderCurrent();
        },
        processMonthlyProgramFee: () => {
            const activePhones = state.staff.filter(s => !s.blocked).length;
            const days = new Date().getDate();
            const amt = activePhones * days * Number(state.settings.dailyProgramFeePerPhone || 1100);
            if (!amt) { alert('정산 대상 활성 전화기가 없습니다 (0원).'); return; }
            if (!confirm(`당월 프로그램 사용료 ${fmtNum(amt)}P (${activePhones}대 × ${days}일)를 차감 처리하시겠습니까?`)) return;
            const note = `${todayStr(0).slice(0, 7)} 월 프로그램 사용료 정산 (${activePhones}대 × ${days}일)`;
            const nextBal = getCurrentPoints() - amt;
            state.pointsLedger.push({ id: 'PT-' + Date.now(), date: nowDateTimeStr().slice(0, 16), type: '차감', category: '프로그램사용', amount: -amt, balance: nextBal, note, branch: state.branchName });
            saveState(); renderCurrent();
            callToCallGas('web/points/monthly_fee', { amount: amt, note, actor: getToCallUser().name || '관리자', branch: state.branchName }).catch(() => {});
        },
        togglePaidDrill: (br) => { ui.paidStats.drillBranch = (ui.paidStats.drillBranch === br) ? '' : br; renderCurrent(); },
        applyPointsFilter: () => { ui.points.from = document.getElementById('ptFrom').value; ui.points.to = document.getElementById('ptTo').value; ui.page.points_ledger = 1; renderCurrent(); },
        resetPointsFilter: () => { ui.points = { from: '', to: '' }; ui.page.points_ledger = 1; renderCurrent(); },
        adjustPoints: (ev) => {
            ev.preventDefault();
            const type = document.getElementById('ptTypeSel').value;
            const rawAmt = Math.abs(Number(document.getElementById('ptAmtInput').value) || 0);
            const note = document.getElementById('ptNoteInput').value.trim();
            if (!rawAmt) return;
            const signed = type === '차감' ? -rawAmt : rawAmt;
            const nextBal = getCurrentPoints() + signed;
            const category = type === '충전' ? '지사충전' : '관리자조정';
            state.pointsLedger.push({ id: 'PT-' + Date.now(), date: nowDateTimeStr().slice(0, 16), type, category, amount: signed, balance: nextBal, note, branch: state.branchName });
            saveState(); renderCurrent();
            callToCallGas('web/points/adjust', { type, category, amount: signed, note, actor: getToCallUser().name || '관리자', branch: state.branchName }).catch(() => {});
        },
        applyLogsFilter: (ev) => {
            ev.preventDefault();
            ui.logs = {
                from: document.getElementById('logFrom').value,
                to: document.getElementById('logTo').value,
                q: document.getElementById('logQ').value.trim(),
                failOnly: document.getElementById('logFailOnly').checked
            };
            ui.page.login_logs = 1; renderCurrent();
        },
        setLogsToday: () => { const t = todayStr(0); ui.logs.from = t; ui.logs.to = t; ui.page.login_logs = 1; renderCurrent(); },
        shiftMonth: (delta) => { const [y, m] = (state.calendarMonth || todayStr(0).slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + delta, 1); state.calendarMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; renderCurrent(); },
        clearCacheAndResync: async () => {
            if (!confirm('브라우저 임시 캐시(tocall_*)를 비우고 실서버 GAS 데이터를 다시 불러오시겠습니까?')) return;
            try { localStorage.removeItem(KEY_STATE_LEGACY_1); localStorage.removeItem(KEY_STATE_LEGACY_2); localStorage.removeItem(KEY_STATE); localStorage.removeItem(KEY_GAS_OVERRIDE); } catch (_) {}
            state = createEmptyState(); selectedReceptions.clear(); selectedBlacklist.clear(); selectedFiles.clear(); liveSyncOk = false;
            renderCurrent();
            const ok = await hydrateFromLiveGas();
            alert(ok ? '로컬 캐시를 비우고 실서버 GAS 최신 데이터로 재동기화했습니다.' : '로컬 캐시를 비웠으나 실서버 GAS 연결에 실패했습니다.');
        },
        dialerStart, dialerEnd, dialerSaveResult,
        dialerTogglePause: () => { dialer.paused = !dialer.paused; if (dialer.paused && dialer.countdownTimer) { clearTimeout(dialer.countdownTimer); dialer.countdownTimer = null; } dialer.statusText = dialer.paused ? '일시정지됨' : '일시정지 해제'; renderCurrent(); },
        setDialerMode: (mode) => { if (dialer.phase === 'calling' || dialer.phase === 'after_call') { alert('통화 중에는 모드를 바꿀 수 없습니다.'); return; } clearDialerTimers(); dialer.mode = mode; dialer.statusText = mode === 'auto' ? '자동발신 모드' : '수동발신 모드'; renderCurrent(); },
        exportStatsExcel, exportRecordingsExcel, exportReceptionsExcel, exportBlacklistExcel,
        exportStaffExcel, exportOwnDbExcel, exportOwnFilesExcel, exportProgramPointsExcel,
        exportPointsLedgerExcel, exportLoginLogsExcel, sanitizeCsvCell, computePointsLedgerAudit
    };
})(window);
