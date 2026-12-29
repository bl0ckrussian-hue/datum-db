/* ============================================================================
 * DATUM ToCall ((주)해송홀딩스) — 데이텀투콜 17개 관제 시스템 & 웹 다이얼러 엔진
 * 격리 원칙: 기존 데이텀 DB관리 GAS(GAS_WEBAPP_URL)와 완전 분리된 TOCALL_GAS_URL 사용
 * GAS 미연결 상태에서도 브라우저 로컬 상태로 17개 전 메뉴 + 웹 다이얼러 즉시 시뮬레이션 가능
 * ============================================================================ */
(function (global) {
    'use strict';

    // 데이텀투콜 전용 GAS 웹앱 엔드포인트 (datum_tocall_gas.gs 배포 후 URL 입력 또는 환경설정에서 연동)
    const TOCALL_GAS_URL = '';
    const STORAGE_KEY = 'datum_tocall_state_v1';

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

    const SECOND_STAGE_LIST = ['대기', '2차통화중', '약속확정', 'DB승인', 'DB반려'];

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
            title: '데이텀투콜 안드로이드 앱 (v1.0.1) 설치 및 업데이트 안내',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 권장 단말 사양 및 보안 정책</h4>
                <ul>
                    <li>지원 운영체제: Android 8.0 (API 26) 이상 ~ Android 14/15 (API 34+)</li>
                    <li>배포 방식: 데이텀투콜 전용 비공개 폴더(03_투콜_앱배포및공지)에서 사내 서명 APK 직접 설치</li>
                    <li>보안 원칙: 단말 로컬 고객정보 AES 암호화 저장, 클라우드 자동 백업 비활성화, HTTPS 전용 통신</li>
                </ul>
                <h4>2. APK 최초 설치 및 알 수 없는 앱 허용 절차</h4>
                <ol>
                    <li>지사 관리자가 공지사항에서 안내한 최신 APK 파일(<code>datum-tocall-release.apk</code>)을 단말기에 내려받습니다.</li>
                    <li>파일 실행 시 <strong>[이 출처의 앱 허용]</strong> 안내가 뜨면 설정으로 이동해 허용 스위치를 켭니다.</li>
                    <li>설치 완료 후 앱을 실행하고 지사장으로부터 발급받은 아이디·비밀번호로 로그인합니다.</li>
                    <li>로그인 직후 요청되는 4종 필수 권한(전화 발신·통화상태·모든 파일 접근·다른 앱 위에 표시)을 모두 허용합니다.</li>
                </ol>
                <h4>3. 강제 업데이트 및 중복 기기 로그인 제어</h4>
                <ul>
                    <li>환경설정의 <strong>앱 최소 버전(강제 업데이트)</strong>보다 구버전인 경우 앱 실행 시 자동 업데이트 안내 창이 표시됩니다.</li>
                    <li>동일 아이디로 다른 단말기에서 로그인하면 기존 단말기는 즉시 자동 로그아웃 처리됩니다.</li>
                </ul>
            `
        },
        samsung: {
            title: '삼성 갤럭시폰 통화 자동녹음 · 권한 · 절전 예외 셋팅 가이드',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 삼성 기본 전화 앱 통화 자동녹음 설정 (필수)</h4>
                <ol>
                    <li>기본 <strong>[전화]</strong> 앱 실행 &rarr; 우측 상단 점 세 개(더보기) &rarr; <strong>[설정]</strong> 진입</li>
                    <li><strong>[통화 녹음]</strong> 메뉴 선택 &rarr; <strong>[통화 자동 녹음]</strong> 스위치를 <strong>켬</strong>으로 변경</li>
                    <li>녹음 대상은 반드시 <strong>[모든 번호]</strong>로 지정(저장되지 않은 번호만 선택 금지)</li>
                    <li>실제 녹취 저장 폴더 확인: <code>내장 메모리/Recordings/Call</code> (Android 11 이하 구형은 <code>내장 메모리/Call</code>)</li>
                </ol>
                <h4>2. Play 프로텍트 차단 해제 (사내 배포 APK 설치 시)</h4>
                <ol>
                    <li><strong>[Play 스토어]</strong> 앱 &rarr; 우측 상단 프로필 &rarr; <strong>[Play 프로텍트]</strong> &rarr; 우측 상단 톱니바퀴(설정)</li>
                    <li><strong>[Play 프로텍트로 앱 검사]</strong>를 일시 해제한 뒤 APK 설치를 완료합니다.</li>
                </ol>
                <h4>3. 데이텀투콜 앱 필수 권한 4종 허용</h4>
                <ol>
                    <li>휴대폰 <strong>[설정] &rarr; [애플리케이션] &rarr; [데이텀투콜] &rarr; [권한]</strong>에서 <strong>전화 · 통화 기록 · 마이크 · 알림</strong> 모두 허용</li>
                    <li><strong>[설정] &rarr; [애플리케이션] &rarr; 우측 상단 더보기 &rarr; [특별한 접근] &rarr; [전체 파일 접근 권한]</strong>에서 데이텀투콜 <strong>허용</strong></li>
                    <li><strong>[다른 앱 위에 표시]</strong> 메뉴에서 데이텀투콜 <strong>허용</strong> (통화 중 자동발신 화면 전면 유지용)</li>
                </ol>
                <h4>4. 배터리 절전 예외 설정 (백그라운드 녹취 업로드 중단 방지)</h4>
                <ol>
                    <li><strong>[설정] &rarr; [애플리케이션] &rarr; [데이텀투콜] &rarr; [배터리]</strong> 진입</li>
                    <li><strong>[제한 없음]</strong>으로 변경하여 2분 주기 녹취 스윕 및 7일 재전송 워커가 절전으로 종료되지 않도록 유지합니다.</li>
                </ol>
            `
        },
        lg: {
            title: 'LG 스마트폰 통화 자동녹음 · 녹취 경로 · 절전 예외 셋팅 가이드',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. LG 기본 전화 통화 자동녹음 활성화 (필수)</h4>
                <ol>
                    <li>기본 <strong>[전화]</strong> 앱 &rarr; 우측 상단 점 세 개 &rarr; <strong>[통화 설정]</strong> &rarr; <strong>[통화 녹음]</strong> 진입</li>
                    <li><strong>[모든 통화 자동 녹음]</strong> 활성화 확인</li>
                    <li>LG 단말 기본 녹취 저장 경로: <code>내장 메모리/VoiceRecorder/my_sounds/call_rec</code> 또는 <code>AudioRecorder/my_sounds/call_rec</code> (일부 모델 <code>Sounds/CallRecord</code>)</li>
                    <li>데이텀투콜 앱은 위 3개 LG 전용 디렉터리를 자동으로 우선 스캔하며, 서버 SHA-256 업로드 확정 후 단말 원본을 자동 정리합니다.</li>
                </ol>
                <h4>2. 앱 권한 · 다른 앱 위에 표시 · 알 수 없는 출처 허용</h4>
                <ol>
                    <li><strong>[설정] &rarr; [앱 및 알림] &rarr; [앱 정보] &rarr; [데이텀투콜] &rarr; [권한]</strong>에서 전화 · 저장공간 · 마이크 허용</li>
                    <li><strong>[특별한 앱 액세스] &rarr; [다른 앱 위에 그리기]</strong>에서 데이텀투콜 허용</li>
                    <li>Android 11 이상 LG 단말(벨벳·윙·Q92 등)은 <strong>[모든 파일에 대한 액세스]</strong> 추가 허용 필수</li>
                </ol>
                <h4>3. LG 배터리 사용량 최적화 제외</h4>
                <ol>
                    <li><strong>[설정] &rarr; [배터리] &rarr; [절전 모드 제외 앱]</strong> 목록에서 <strong>데이텀투콜</strong> 체크</li>
                    <li>Wi-Fi 자동 꺼짐 방지를 위해 <strong>[Wi-Fi 고급 설정] &rarr; [절전 모드 중 Wi-Fi 유지: 항상]</strong>으로 지정합니다.</li>
                </ol>
            `
        },
        manager: {
            title: '지사장 · 관리자용 데이텀투콜 운영 매뉴얼 (표준 SOP)',
            updatedAt: '2026-12-29',
            body: `
                <h4>1. 초기 세팅 순서 (최초 1회)</h4>
                <ol>
                    <li><strong>[06. 부서 관리]</strong>에서 1차 TM팀 · 2차 클로징팀 등 지사 조직을 등록합니다.</li>
                    <li><strong>[07. 직원 관리]</strong>에서 상담원 계정을 생성하고 권한(5단계), 담당 2차 상담원, 2차콜 ON/OFF를 지정합니다.</li>
                    <li><strong>[11. 환경설정]</strong>에서 배치 할당갯수(권장 3건), 결과 유지시간(60분), 자동스킵/종료잠금(30초), 미연결 재배정 주기(3일)를 확정합니다.</li>
                </ol>
                <h4>2. 일일 DB 투입 및 1차 자동발신 운영</h4>
                <ol>
                    <li><strong>[08. 자체 DB 관리]</strong>에서 [새 캠페인 등록]을 눌러 XLS/XLSX/CSV 파일(최대 5,000행)을 검증 업로드합니다.</li>
                    <li>부재(202)·전화돌림(203) 자동 재사용 옵션을 켜 두면 미연결 건이 지정 주기 후 자동으로 재투입됩니다.</li>
                    <li><strong>[01. 모니터링]</strong>에서 30초마다 갱신되는 상담원 상태(통화중/후처리/대기/일시정지)와 당일 접수율·평균통화시간을 실시간 관제합니다.</li>
                </ol>
                <h4>3. 200 접수전환 검수 · 2차 콜 균등 분배 · 블랙리스트 관리</h4>
                <ol>
                    <li>1차 상담원이 <strong>200 접수전환</strong>을 저장하면 <strong>[04. 접수관리]</strong>에 즉시 집계되며 <strong>[03. 녹취내역]</strong>에서 비공개 Blob 오디오로 즉시 검수할 수 있습니다.</li>
                    <li>검수 완료 건을 체크한 뒤 <strong>[선택 &rarr; 2차 콜 대기열 균등 분배]</strong> 버튼을 누르면 2차콜 ON 상태인 2차 상담원에게 라운드로빈 균등 배정됩니다.</li>
                    <li><strong>210 블랙고객</strong>은 결과 저장 즉시 <strong>[05. 블랙리스트]</strong>에 자동 등록되어 지사 전체 자동·수동 발신에서 원천 차단됩니다.</li>
                </ol>
                <h4>4. 유료 DB 전환 및 정산(1P = 1원) 관리</h4>
                <ul>
                    <li><strong>[10. 유료 DB]</strong>에서 유료 DB 과금 스위치를 켜면 연결 전 고객 개인정보가 자동 마스킹되며, 연결/10초/CPA 기준에 따라 포인트가 자동 정산됩니다.</li>
                    <li><strong>[13. 사용 금액]</strong> ~ <strong>[16. 포인트확인]</strong>에서 단말기 일할 사용료, 유료 DB 통계, 포인트 충전·차감 원장을 실시간 대조할 수 있습니다.</li>
                </ul>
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
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function fmtNum(n) {
        return Number(n || 0).toLocaleString('ko-KR');
    }

    function fmtSec(sec) {
        const s = Math.max(0, Math.floor(Number(sec || 0)));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function maskPhone(p) {
        const digits = String(p || '').replace(/\D/g, '');
        if (digits.length === 11) return `${digits.slice(0, 3)}-****-${digits.slice(7)}`;
        if (digits.length === 10) return `${digits.slice(0, 3)}-***-${digits.slice(6)}`;
        return '***-****-****';
    }

    function createInitialState() {
        const t0 = todayStr(0);
        const t1 = todayStr(-1);
        const t2 = todayStr(-2);
        const ym = t0.slice(0, 7);
        return {
            gasUrl: TOCALL_GAS_URL,
            branchName: '서울 강남 1지사',
            settings: {
                allocBatchSize: 3,
                holdMinutes: 60,
                autoSkipSec: 30,
                reassignDays: 3,
                minRecSec: 5,
                appLatestVersion: '1.0.1',
                appForceUpdate: false,
                branchSuspended: false,
                paidDbEnabled: false,
                paidBillingMode: '10sec', // connect | 10sec | cpa
                paidUnitPrice: 2500,
                dailyProgramFeePerPhone: 1100
            },
            departments: [
                { id: 'D01', name: '수도권 1차 TM본부', manager: '김도현 팀장', active: true, note: '자체 DB 1차 아웃바운드' },
                { id: 'D02', name: '영남 1차 TM본부', manager: '박서연 팀장', active: true, note: '부산경남·대구경북 전담' },
                { id: 'D03', name: '2차 클로징 전담팀', manager: '최진우 지사장', active: true, note: '200 접수전환 고객 2차 확정' }
            ],
            staff: [
                { id: 'S01', userId: 'tm_kim01', name: '김민지', dept: '수도권 1차 TM본부', role: '1차상담원', secondOwner: '최진우', secondCallOn: false, callerNo: '010-4112-8801', deviceModel: 'SM-S921N', appVersion: '1.0.1', status: '통화중', blocked: false, todayCalls: 84, todayConnect: 41, today200: 6, todayTalkSec: 5240 },
                { id: 'S02', userId: 'tm_lee02', name: '이준호', dept: '수도권 1차 TM본부', role: '1차상담원', secondOwner: '한소희', secondCallOn: false, callerNo: '010-4112-8802', deviceModel: 'SM-A546S', appVersion: '1.0.1', status: '후처리', blocked: false, todayCalls: 76, todayConnect: 35, today200: 5, todayTalkSec: 4610 },
                { id: 'S03', userId: 'tm_park03', name: '박지은', dept: '영남 1차 TM본부', role: '1차상담원', secondOwner: '최진우', secondCallOn: false, callerNo: '010-4112-8803', deviceModel: 'LM-G900N', appVersion: '1.0.1', status: '대기', blocked: false, todayCalls: 62, todayConnect: 28, today200: 4, todayTalkSec: 3380 },
                { id: 'S04', userId: 'tm_jung04', name: '정현우', dept: '영남 1차 TM본부', role: '팀장', secondOwner: '한소희', secondCallOn: true, callerNo: '010-4112-8804', deviceModel: 'SM-S911N', appVersion: '1.0.0', status: '일시정지', blocked: false, todayCalls: 39, todayConnect: 18, today200: 3, todayTalkSec: 2150 },
                { id: 'S05', userId: 'close_choi', name: '최진우', dept: '2차 클로징 전담팀', role: '2차상담원', secondOwner: '-', secondCallOn: true, callerNo: '010-4112-9001', deviceModel: 'SM-S928N', appVersion: '1.0.1', status: '통화중', blocked: false, todayCalls: 24, todayConnect: 21, today200: 9, todayTalkSec: 6120 },
                { id: 'S06', userId: 'close_han', name: '한소희', dept: '2차 클로징 전담팀', role: '2차상담원', secondOwner: '-', secondCallOn: true, callerNo: '010-4112-9002', deviceModel: 'SM-S918N', appVersion: '1.0.1', status: '대기', blocked: false, todayCalls: 21, todayConnect: 18, today200: 7, todayTalkSec: 5410 }
            ],
            campaigns: [
                { id: 'CMP-001', name: '12월 수도권 보장점검 1차', dept: '수도권 1차 TM본부', regDate: t0, fileName: 'seoul_1229_240.xlsx', totalRows: 240, dialedRows: 118, absentRows: 34, forwardRows: 12, status: '활성', reuseAbsent: true, reuseForward: true, isPaid: false },
                { id: 'CMP-002', name: '영남 실손전환 안내 캠페인', dept: '영남 1차 TM본부', regDate: t1, fileName: 'busan_1228_180.xlsx', totalRows: 180, dialedRows: 126, absentRows: 28, forwardRows: 9, status: '활성', reuseAbsent: true, reuseForward: false, isPaid: false },
                { id: 'CMP-003', name: '전국 유료 퍼미션 집중콜', dept: '수도권 1차 TM본부', regDate: t2, fileName: 'paid_perm_1227_100.csv', totalRows: 100, dialedRows: 62, absentRows: 14, forwardRows: 5, status: '활성', reuseAbsent: false, reuseForward: false, isPaid: true }
            ],
            dialQueue: [
                { id: 'Q-1001', campaignId: 'CMP-001', campaignName: '12월 수도권 보장점검 1차', name: '강태훈', phone: '010-3321-4812', birth: '1981-04-12', gender: '남', age: 45, address: '서울 강남구 역삼동', isPaid: false },
                { id: 'Q-1002', campaignId: 'CMP-001', campaignName: '12월 수도권 보장점검 1차', name: '윤서현', phone: '010-7745-2190', birth: '1987-09-23', gender: '여', age: 39, address: '경기 성남시 분당구', isPaid: false },
                { id: 'Q-1003', campaignId: 'CMP-003', campaignName: '전국 유료 퍼미션 집중콜', name: '조민석', phone: '010-5590-8834', birth: '1976-11-05', gender: '남', age: 50, address: '인천 연수구 송도동', isPaid: true },
                { id: 'Q-1004', campaignId: 'CMP-002', campaignName: '영남 실손전환 안내 캠페인', name: '임지혜', phone: '010-6214-9032', birth: '1983-02-18', gender: '여', age: 43, address: '부산 해운대구 우동', isPaid: false },
                { id: 'Q-1005', campaignId: 'CMP-001', campaignName: '12월 수도권 보장점검 1차', name: '송재현', phone: '010-8103-6421', birth: '1979-07-30', gender: '남', age: 47, address: '서울 송파구 잠실동', isPaid: false }
            ],
            calls: [
                { callId: 'C-20261229-001', calledAt: `${t0} 09:42:11`, branch: '서울 강남 1지사', campaignName: '12월 수도권 보장점검 1차', agent: '김민지', stage: '1차', dialType: '자동', customerName: '오세훈', phone: '010-2311-9041', resultCode: '200', resultLabel: '접수전환', durationSec: 184, isPaid: false, hasRecording: true, recFileId: 'demo_rec_1', recFileName: '01023119041_20261229_094211_8801.m4a', secondOwner: '최진우', secondStatus: 'DB승인', reserveAt: `${t0} 15:00`, memo: '실손 전환 및 가족 종합보장 점검 희망' },
                { callId: 'C-20261229-002', calledAt: `${t0} 10:15:08`, branch: '서울 강남 1지사', campaignName: '12월 수도권 보장점검 1차', agent: '이준호', stage: '1차', dialType: '자동', customerName: '배수진', phone: '010-4820-1135', resultCode: '200', resultLabel: '접수전환', durationSec: 142, isPaid: false, hasRecording: true, recFileId: 'demo_rec_2', recFileName: '01048201135_20261229_101508_8802.m4a', secondOwner: '', secondStatus: '대기', reserveAt: `${t0} 16:30`, memo: '오후 4시 반 이후 재연락 요청' },
                { callId: 'C-20261229-003', calledAt: `${t0} 10:28:44`, branch: '서울 강남 1지사', campaignName: '전국 유료 퍼미션 집중콜', agent: '김민지', stage: '1차', dialType: '자동', customerName: '장동민', phone: '010-6634-7721', resultCode: '200', resultLabel: '접수전환', durationSec: 215, isPaid: true, hasRecording: true, recFileId: 'demo_rec_3', recFileName: '01066347721_20261229_102844_8801.m4a', secondOwner: '한소희', secondStatus: '약속확정', reserveAt: `${t0} 18:00`, memo: '법인 대표 보장점검 자료 요청' },
                { callId: 'C-20261229-004', calledAt: `${t0} 11:03:19`, branch: '서울 강남 1지사', campaignName: '영남 실손전환 안내 캠페인', agent: '박지은', stage: '1차', dialType: '자동', customerName: '서영호', phone: '010-9120-5508', resultCode: '202', resultLabel: '부재', durationSec: 18, isPaid: false, hasRecording: false, recFileId: '', recFileName: '', secondOwner: '', secondStatus: '', reserveAt: '', memo: '' },
                { callId: 'C-20261229-005', calledAt: `${t0} 11:22:50`, branch: '서울 강남 1지사', campaignName: '영남 실손전환 안내 캠페인', agent: '박지은', stage: '1차', dialType: '자동', customerName: '문정아', phone: '010-3981-2044', resultCode: '201', resultLabel: '상담 중 거절', durationSec: 46, isPaid: false, hasRecording: true, recFileId: 'demo_rec_5', recFileName: '01039812044_20261229_112250_8803.m4a', secondOwner: '', secondStatus: '', reserveAt: '', memo: '기존 설계사 유지 의사' },
                { callId: 'C-20261229-006', calledAt: `${t0} 13:11:05`, branch: '서울 강남 1지사', campaignName: '12월 수도권 보장점검 1차', agent: '최진우', stage: '2차', dialType: '수동', customerName: '오세훈', phone: '010-2311-9041', resultCode: '200', resultLabel: '접수전환', durationSec: 392, isPaid: false, hasRecording: true, recFileId: 'demo_rec_6', recFileName: '01023119041_20261229_131105_9001.m4a', secondOwner: '최진우', secondStatus: 'DB승인', reserveAt: `${t0} 15:00`, memo: '방문 미팅 최종 확정' },
                { callId: 'C-20261229-007', calledAt: `${t0} 14:05:31`, branch: '서울 강남 1지사', campaignName: '전국 유료 퍼미션 집중콜', agent: '이준호', stage: '1차', dialType: '자동', customerName: '권기태', phone: '010-8871-4099', resultCode: '210', resultLabel: '블랙고객', durationSec: 27, isPaid: true, hasRecording: true, recFileId: 'demo_rec_7', recFileName: '01088714099_20261229_140531_8802.m4a', secondOwner: '', secondStatus: 'DB반려', reserveAt: '', memo: '수신거부 강력 요청(자동 블랙 등록)' }
            ],
            blacklist: [
                { id: 'BLK-01', phone: '010-8871-4099', reason: '210 블랙고객 자동 차단', source: '자동(210)', regBy: '이준호', regAt: `${t0} 14:05:31` },
                { id: 'BLK-02', phone: '010-9912-3040', reason: '민원 이력 번호', source: '수동등록', regBy: '지사장', regAt: `${t1} 17:20:10` },
                { id: 'BLK-03', phone: '010-2048-7710', reason: '동종업계 요청 제외', source: '엑셀일괄', regBy: '지사장', regAt: `${t2} 11:08:00` }
            ],
            pointsLedger: [
                { id: 'PT-001', date: `${ym}-01 09:00`, type: '충전', category: '무통장입금', amount: 1000000, balance: 1000000, note: '12월 지사 운영 포인트 충전 (1P=1원)' },
                { id: 'PT-002', date: `${ym}-15 23:59`, type: '차감', category: '프로그램사용', amount: -99000, balance: 901000, note: '전화기 6대 × 15일 일할 정산' },
                { id: 'PT-003', date: `${t1} 23:59`, type: '차감', category: '유료DB사용', amount: -87500, balance: 813500, note: '유료 DB 10초 이상 통화 35건 과금' },
                { id: 'PT-004', date: `${t0} 14:05`, type: '차감', category: '유료DB사용', amount: -2500, balance: 811000, note: '유료 DB 연결 과금 (1건)' }
            ],
            loginLogs: [
                { at: `${t0} 08:52:14`, userId: 'close_choi', name: '최진우', channel: '웹 콘솔', device: 'Windows Chrome', appVer: '-', ip: '211.104.**.18', result: '성공' },
                { at: `${t0} 08:55:03`, userId: 'tm_kim01', name: '김민지', channel: '안드로이드 앱', device: 'SM-S921N (Android 14)', appVer: '1.0.1', ip: '175.223.**.91', result: '성공' },
                { at: `${t0} 08:56:41`, userId: 'tm_lee02', name: '이준호', channel: '안드로이드 앱', device: 'SM-A546S (Android 14)', appVer: '1.0.1', ip: '175.223.**.92', result: '성공' },
                { at: `${t0} 09:02:18`, userId: 'tm_park03', name: '박지은', channel: '안드로이드 앱', device: 'LM-G900N (Android 13)', appVer: '1.0.1', ip: '223.38.**.44', result: '성공' },
                { at: `${t0} 09:14:27`, userId: 'tm_jung04', name: '정현우', channel: '안드로이드 앱', device: 'SM-S911N (Android 14)', appVer: '1.0.0', ip: '110.70.**.52', result: '구버전 안내' }
            ],
            calendarMonth: ym
        };
    }

    let state = loadState();
    let currentMenu = 'monitoring';
    let currentRecTab = 'all';
    let currentNoticeKey = 'apk';
    let selectedReceptions = new Set();
    let pendingUploadRows = null;
    let monitorTimer = null;
    let currentBlobUrl = '';

    // 웹 테스트 다이얼러 상태 (APK 역추출 로직 1:1 반영)
    const dialer = {
        mode: 'auto', // auto | manual
        phase: 'idle', // idle | countdown | calling | after_call
        paused: false,
        currentLead: null,
        callStartMs: 0,
        callEndMs: 0,
        elapsedSec: 0,
        endLockLeft: 0,
        countdownTimer: null,
        callTimer: null,
        remindTimer: null,
        remindElapsedMin: 0,
        lastSavedCallId: null,
        statusText: '대기 중 — [통화시작]을 누르면 자동발신을 시작합니다.'
    };

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.settings && Array.isArray(parsed.staff)) return parsed;
            }
        } catch (_) {}
        return createInitialState();
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (_) {}
        updateSidebarBadges();
    }

    function updateSidebarBadges() {
        const onlineCount = state.staff.filter(s => !s.blocked && s.status !== '오프라인').length;
        const recCount = state.calls.filter(c => c.hasRecording).length;
        const c200 = state.calls.filter(c => c.resultCode === '200').length;
        const blkCount = state.blacklist.length;
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setTxt('navBadgeOnline', `${onlineCount}명`);
        setTxt('navBadgeRec', String(recCount));
        setTxt('navBadge200', String(c200));
        setTxt('navBadgeBlk', String(blkCount));
        const connEl = document.getElementById('tcConnBadge');
        if (connEl) {
            connEl.textContent = state.gasUrl ? 'GAS 실시간 연동' : '로컬 시뮬레이션';
        }
        const userEl = document.getElementById('tcUserBadge');
        const loggedName = localStorage.getItem('rion_logged_user');
        if (userEl && loggedName) {
            userEl.textContent = `${loggedName} 관리자`;
        }
    }

    // ── GAS API 공용 브리지 (TOCALL_GAS_URL 설정 시 원격 동기화) ──
    async function callToCallGas(route, payload) {
        if (!state.gasUrl) return null;
        const userId = localStorage.getItem('datum_logged_id') || '';
        const sessionId = localStorage.getItem('datum_session_id') || '';
        const resp = await fetch(state.gasUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(Object.assign({ route, userId, sessionId }, payload || {}))
        });
        return resp.json();
    }

    // ── 비공개 녹취 Blob URL 스트리밍 (시뮬레이션 시 브라우저 내 WAV Blob 합성) ──
    function createDemoWavBlob(durationSec) {
        const sampleRate = 8000;
        const sec = Math.min(4, Math.max(1, durationSec || 2));
        const numSamples = sampleRate * sec;
        const buffer = new ArrayBuffer(44 + numSamples * 2);
        const view = new DataView(buffer);
        const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + numSamples * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, numSamples * 2, true);
        for (let i = 0; i < numSamples; i++) {
            const t = i / sampleRate;
            const env = Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * Math.min(1, (sec - t) * 4);
            const tone = (Math.sin(2 * Math.PI * 440 * t) * 0.25 + Math.sin(2 * Math.PI * 660 * t) * 0.12) * env;
            view.setInt16(44 + i * 2, Math.round(tone * 14000), true);
        }
        return new Blob([buffer], { type: 'audio/wav' });
    }

    async function openRecordingPlayer(callId) {
        const rec = state.calls.find(c => c.callId === callId);
        if (!rec) return;
        const modal = document.getElementById('tcAudioModal');
        const meta = document.getElementById('tcAudioMeta');
        const player = document.getElementById('tcAudioPlayer');
        if (!modal || !player) return;

        if (currentBlobUrl) {
            try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {}
            currentBlobUrl = '';
        }

        meta.textContent = `${rec.calledAt} · ${rec.agent}(${rec.stage}/${rec.dialType}) · ${rec.customerName} (${rec.phone}) · 파일명: ${rec.recFileName || '녹취파일'}`;
        modal.classList.remove('hidden');

        if (state.gasUrl && rec.recFileId && !rec.recFileId.startsWith('demo_')) {
            try {
                const res = await callToCallGas('recording/stream', { fileId: rec.recFileId, callId: rec.callId });
                if (res && res.success && res.base64) {
                    const bin = atob(res.base64);
                    const arr = new Uint8Array(bin.length);
                    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
                    const blob = new Blob([arr], { type: res.mimeType || 'audio/mp4' });
                    currentBlobUrl = URL.createObjectURL(blob);
                    player.src = currentBlobUrl;
                    return;
                }
            } catch (_) {}
        }
        const demoBlob = createDemoWavBlob(3);
        currentBlobUrl = URL.createObjectURL(demoBlob);
        player.src = currentBlobUrl;
    }

    function closeAudioModal() {
        const player = document.getElementById('tcAudioPlayer');
        if (player) {
            player.pause();
            player.removeAttribute('src');
            player.load();
        }
        if (currentBlobUrl) {
            try { URL.revokeObjectURL(currentBlobUrl); } catch (_) {}
            currentBlobUrl = '';
        }
        closeModal('tcAudioModal');
    }

    function closeModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    }

    function openModal(id) {
        const el = document.getElementById(id);
        if (el) el.classList.remove('hidden');
    }

    // ── 엑셀 다운로드 공용 유틸 (SheetJS 우선, 폴백 CSV UTF-8 BOM) ──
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
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileBase}_${todayStr(0)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // =========================================================================
    // [17개 메뉴 렌더러]
    // =========================================================================
    function pageHeaderHtml(menuKey, extraToolbarHtml) {
        const m = MENU_META[menuKey] || { title: menuKey, desc: '' };
        return `
            <div class="tc-page-head">
                <div>
                    <h1 class="tc-page-title">${esc(m.title)}</h1>
                    <p class="tc-page-desc">${esc(m.desc)}</p>
                </div>
                <div class="tc-toolbar">${extraToolbarHtml || ''}</div>
            </div>
        `;
    }

    // 01. 모니터링
    function renderMonitoring() {
        const totalCalls = state.staff.reduce((a, s) => a + s.todayCalls, 0);
        const totalConnect = state.staff.reduce((a, s) => a + s.todayConnect, 0);
        const total200 = state.staff.reduce((a, s) => a + s.today200, 0);
        const totalTalkSec = state.staff.reduce((a, s) => a + s.todayTalkSec, 0);
        const connectRate = totalCalls ? ((totalConnect / totalCalls) * 100).toFixed(1) : '0.0';
        const convRate = totalConnect ? ((total200 / totalConnect) * 100).toFixed(1) : '0.0';
        const avgTalkSec = totalConnect ? Math.round(totalTalkSec / totalConnect) : 0;
        const activeAgents = state.staff.filter(s => !s.blocked && s.status !== '오프라인').length;
        const callingNow = state.staff.filter(s => s.status === '통화중').length;
        const pending2nd = state.calls.filter(c => c.resultCode === '200' && c.secondStatus === '대기').length;
        const approved2nd = state.calls.filter(c => c.secondStatus === 'DB승인').length;
        const remainQueue = state.dialQueue.length + state.campaigns.reduce((a, c) => a + Math.max(0, c.totalRows - c.dialedRows), 0);
        const blkCount = state.blacklist.length;

        const paidCalls = state.calls.filter(c => c.isPaid).length + 62;
        const freeCalls = state.calls.filter(c => !c.isPaid).length + 244;
        const paidPct = Math.round((paidCalls / Math.max(1, paidCalls + freeCalls)) * 100);
        const freePct = 100 - paidPct;
        const maxAgentCalls = Math.max(1, ...state.staff.map(s => s.todayCalls));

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
            { label: '자동 차단 블랙리스트', val: `${blkCount}건`, sub: '210·수동 통합' },
            { label: '보유 운영 포인트', val: `${fmtNum(getCurrentPoints())}P`, sub: '1P = 1원 정산' }
        ];

        const agentCardsHtml = state.staff.map(s => {
            const pillClass = s.blocked ? 'is-danger' : (s.status === '통화중' ? 'is-solid' : '');
            const cardClass = s.status === '통화중' ? 'state-calling' : '';
            return `
                <div class="tc-agent-card ${cardClass}">
                    <div class="tc-agent-top">
                        <div>
                            <strong style="font-size:13.5px; color:#111111;">${esc(s.name)}</strong>
                            <span style="font-size:11px; color:#888888; margin-left:4px;">${esc(s.role)}</span>
                        </div>
                        <span class="tc-status-pill ${pillClass}">${esc(s.blocked ? '차단' : s.status)}</span>
                    </div>
                    <div style="font-size:11.5px; color:#666666;">${esc(s.dept)}</div>
                    <div class="tnum" style="display:flex; justify-content:space-between; font-size:11.5px; padding-top:6px; border-top:1px solid #E5E5E5;">
                        <span>발신 ${s.todayCalls}</span>
                        <span>연결 ${s.todayConnect}</span>
                        <strong>접수 ${s.today200}</strong>
                    </div>
                    <div class="tnum" style="font-size:11px; color:#888888;">${esc(s.callerNo)} · ${esc(s.deviceModel)} (v${esc(s.appVersion)})</div>
                </div>
            `;
        }).join('');

        const agentBarsHtml = state.staff.map(s => {
            const pct = Math.round((s.todayCalls / maxAgentCalls) * 100);
            return `
                <div class="tc-bar-row">
                    <span style="font-weight:600; color:#111111; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(s.name)}</span>
                    <div class="tc-bar-track"><div class="tc-bar-fill" style="width:${pct}%;"></div></div>
                    <span class="tnum" style="text-align:right; font-weight:600;">${s.todayCalls}콜 (${s.today200})</span>
                </div>
            `;
        }).join('');

        return `
            ${pageHeaderHtml('monitoring', `
                <span class="datum-tag datum-tag-surface tnum" id="tcMonClock">30초 자동 갱신 · ${nowDateTimeStr().slice(11)}</span>
                <button type="button" onclick="ToCallApp.refreshMonitoring()" class="datum-btn datum-btn-secondary datum-btn-xs">즉시 새로고침</button>
                <button type="button" onclick="ToCallApp.selectMenu('own_db')" class="datum-btn datum-btn-xs">웹 다이얼러 테스트</button>
            `)}
            <div class="tc-kpi-grid">
                ${kpis.map(k => `
                    <div class="tc-kpi-card ${k.dark ? 'is-dark' : ''}">
                        <span class="tc-kpi-label">${esc(k.label)}</span>
                        <strong class="tc-kpi-val">${esc(k.val)}</strong>
                        <span class="tc-kpi-sub">${esc(k.sub)}</span>
                    </div>
                `).join('')}
            </div>

            <div class="tc-card">
                <div class="tc-card-head">
                    <h2 class="tc-card-title">상담원 실시간 상태 카드</h2>
                    <span class="tnum" style="font-size:12px; color:#666666;">지점 상태: ${state.settings.branchSuspended ? '중지됨' : '정상 가동중'} · 배치 ${state.settings.allocBatchSize}건</span>
                </div>
                <div class="tc-agent-grid">${agentCardsHtml}</div>
            </div>

            <div class="tc-grid-2">
                <div class="tc-card">
                    <div class="tc-card-head">
                        <h2 class="tc-card-title">자체 무료 DB vs 유료 DB 비중</h2>
                        <span class="tnum" style="font-size:12px; color:#666666;">유료 ${paidPct}% · 자체 ${freePct}%</span>
                    </div>
                    <div class="tc-ratio-bar">
                        <div class="tc-ratio-seg-dark" style="width:${freePct}%;">자체 ${freePct}% (${fmtNum(freeCalls)})</div>
                        <div class="tc-ratio-seg-light" style="width:${paidPct}%;">유료 ${paidPct}% (${fmtNum(paidCalls)})</div>
                    </div>
                    <p style="margin:12px 0 0; font-size:12px; color:#666666;">
                        현재 유료 DB 과금 모드: <strong style="color:#111111;">${state.settings.paidDbEnabled ? 'ON (유료 DB 공급중)' : 'OFF (자체 무료 DB 전용)'}</strong>
                    </p>
                </div>

                <div class="tc-card">
                    <div class="tc-card-head">
                        <h2 class="tc-card-title">상담원별 당일 콜 차트 (괄호: 200 접수)</h2>
                        <span style="font-size:11.5px; color:#888888;">실시간 누적</span>
                    </div>
                    <div>${agentBarsHtml}</div>
                </div>
            </div>
        `;
    }

    // 02. 통계확인
    function renderStats() {
        const groupBy = (document.getElementById('statGroupSel') || {}).value || 'agent';
        const map = {};
        state.calls.forEach(c => {
            const key = groupBy === 'branch' ? (c.branch || state.branchName)
                : (groupBy === 'campaign' ? (c.campaignName || '미분류') : (c.agent || '미지정'));
            if (!map[key]) {
                map[key] = { key, total: 0, c200: 0, c201: 0, c202: 0, c203: 0, c204: 0, c205: 0, c206: 0, c210: 0, s2Wait: 0, s2Prom: 0, s2Appr: 0, s2Rej: 0 };
            }
            const g = map[key];
            g.total++;
            const ck = 'c' + c.resultCode;
            if (g[ck] !== undefined) g[ck]++;
            if (c.secondStatus === '대기') g.s2Wait++;
            if (c.secondStatus === '약속확정') g.s2Prom++;
            if (c.secondStatus === 'DB승인') g.s2Appr++;
            if (c.secondStatus === 'DB반려') g.s2Rej++;
        });
        const rows = Object.values(map);

        return `
            ${pageHeaderHtml('stats', `
                <select id="statGroupSel" onchange="ToCallApp.renderCurrent()" class="datum-select" style="width:150px; min-height:36px;">
                    <option value="agent" ${groupBy === 'agent' ? 'selected' : ''}>담당자별 집계</option>
                    <option value="campaign" ${groupBy === 'campaign' ? 'selected' : ''}>캠페인별 집계</option>
                    <option value="branch" ${groupBy === 'branch' ? 'selected' : ''}>지사별 집계</option>
                </select>
                <button type="button" onclick="ToCallApp.exportStatsExcel()" class="datum-btn datum-btn-xs">통계 엑셀 다운로드</button>
            `)}
            <div class="tc-card">
                <div class="tc-card-head">
                    <h2 class="tc-card-title">1차 결과 8종 + 2차 퍼널 통합 집계</h2>
                    <span class="tnum" style="font-size:12px; color:#666666;">집계 대상 ${state.calls.length}건</span>
                </div>
                <div class="datum-table-wrap">
                    <table class="datum-table" style="min-width:980px;">
                        <thead>
                            <tr>
                                <th>구분</th>
                                <th class="num">총 콜</th>
                                <th class="num">200 접수</th>
                                <th class="num">201 거절</th>
                                <th class="num">202 부재</th>
                                <th class="num">203 돌림</th>
                                <th class="num">204 타인</th>
                                <th class="num">205 결번</th>
                                <th class="num">206 예약</th>
                                <th class="num">210 블랙</th>
                                <th class="num">2차 대기</th>
                                <th class="num">약속확정</th>
                                <th class="num">DB승인</th>
                                <th class="num">DB반려</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows.map(r => `
                                <tr>
                                    <td style="font-weight:600;">${esc(r.key)}</td>
                                    <td class="num tnum" style="font-weight:700;">${r.total}</td>
                                    <td class="num tnum" style="font-weight:700;">${r.c200}</td>
                                    <td class="num tnum">${r.c201}</td>
                                    <td class="num tnum">${r.c202}</td>
                                    <td class="num tnum">${r.c203}</td>
                                    <td class="num tnum">${r.c204}</td>
                                    <td class="num tnum">${r.c205}</td>
                                    <td class="num tnum">${r.c206}</td>
                                    <td class="num tnum" style="color:#9B1C1C;">${r.c210}</td>
                                    <td class="num tnum">${r.s2Wait}</td>
                                    <td class="num tnum">${r.s2Prom}</td>
                                    <td class="num tnum" style="font-weight:700;">${r.s2Appr}</td>
                                    <td class="num tnum" style="color:#9B1C1C;">${r.s2Rej}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    // 03. 녹취내역
    function renderRecordings() {
        const list = state.calls.filter(c => {
            if (!c.hasRecording) return false;
            if (currentRecTab === '1st') return c.stage === '1차';
            if (currentRecTab === '2nd') return c.stage === '2차';
            if (currentRecTab === 'auto') return c.dialType === '자동';
            if (currentRecTab === 'manual') return c.dialType === '수동';
            return true;
        });

        const tabs = [
            { k: 'all', label: '전체 녹취' },
            { k: '1st', label: '1차 상담' },
            { k: '2nd', label: '2차 상담' },
            { k: 'auto', label: '자동발신' },
            { k: 'manual', label: '수동발신' }
        ];

        return `
            ${pageHeaderHtml('recordings', `
                <span class="datum-tag datum-tag-surface tnum">비공개 Blob URL 스트리밍 · ${list.length}건</span>
            `)}
            <div class="tc-tabs">
                ${tabs.map(t => `<button type="button" class="tc-tab ${currentRecTab === t.k ? 'is-active' : ''}" onclick="ToCallApp.setRecTab('${t.k}')">${t.label}</button>`).join('')}
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:860px;">
                    <thead>
                        <tr>
                            <th>통화일시</th>
                            <th>구분</th>
                            <th>담당자</th>
                            <th>고객명</th>
                            <th>전화번호</th>
                            <th>결과</th>
                            <th class="num">통화시간</th>
                            <th>녹취 파일명</th>
                            <th class="center">청취</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.length ? list.map(c => `
                            <tr>
                                <td class="tnum">${esc(c.calledAt)}</td>
                                <td><span class="datum-tag datum-tag-surface">${esc(c.stage)} · ${esc(c.dialType)}</span></td>
                                <td style="font-weight:600;">${esc(c.agent)}</td>
                                <td>${esc(c.customerName)}</td>
                                <td class="tnum">${esc(c.phone)}</td>
                                <td>${esc(c.resultCode)} ${esc(c.resultLabel)}</td>
                                <td class="num tnum">${fmtSec(c.durationSec)}</td>
                                <td class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.recFileName)}</td>
                                <td class="center">
                                    <button type="button" onclick="ToCallApp.openRecordingPlayer('${esc(c.callId)}')" class="datum-btn datum-btn-outline-dark datum-btn-xs">Blob 청취</button>
                                </td>
                            </tr>
                        `).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">조건에 해당하는 녹취 내역이 없습니다.</td></tr>`}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 04. 접수관리
    function renderReceptions() {
        const list = state.calls.filter(c => c.resultCode === '200');
        const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
        return `
            ${pageHeaderHtml('receptions', `
                <span class="datum-tag datum-tag-surface tnum">2차콜 ON 상담원 ${secondAgents.length}명</span>
                <button type="button" onclick="ToCallApp.distributeSelectedTo2nd()" class="datum-btn datum-btn-xs">선택 &rarr; 2차 콜 대기열 균등 분배</button>
            `)}
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:980px;">
                    <thead>
                        <tr>
                            <th class="center" style="width:40px;">선택</th>
                            <th>접수일시</th>
                            <th>1차 담당자</th>
                            <th>고객명 · 연락처</th>
                            <th>담당 2차</th>
                            <th>예약일시</th>
                            <th>상담 메모</th>
                            <th class="center">2차 상태</th>
                            <th class="center">승인/반려</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${list.length ? list.map(c => `
                            <tr>
                                <td class="center">
                                    <input type="checkbox" ${selectedReceptions.has(c.callId) ? 'checked' : ''} onchange="ToCallApp.toggleRecSelect('${esc(c.callId)}', this.checked)" style="width:15px; height:15px; accent-color:#111111;">
                                </td>
                                <td class="tnum">${esc(c.calledAt)}</td>
                                <td style="font-weight:600;">${esc(c.agent)}</td>
                                <td><strong>${esc(c.customerName)}</strong><br><span class="tnum" style="font-size:11.5px; color:#666666;">${esc(c.phone)}</span></td>
                                <td style="font-weight:600;">${esc(c.secondOwner || '미배정')}</td>
                                <td>
                                    <input type="text" value="${esc(c.reserveAt || '')}" placeholder="YYYY-MM-DD HH:MM" onchange="ToCallApp.updateReceptionField('${esc(c.callId)}', 'reserveAt', this.value)" class="datum-input tnum" style="min-height:32px; padding:4px 8px; font-size:11.5px; width:136px;">
                                </td>
                                <td>
                                    <input type="text" value="${esc(c.memo || '')}" placeholder="예약/특이사항 메모" onchange="ToCallApp.updateReceptionField('${esc(c.callId)}', 'memo', this.value)" class="datum-input" style="min-height:32px; padding:4px 8px; font-size:11.5px; min-width:170px;">
                                </td>
                                <td class="center">
                                    <span class="tc-status-pill ${c.secondStatus === 'DB승인' ? 'is-solid' : (c.secondStatus === 'DB반려' ? 'is-danger' : '')}">${esc(c.secondStatus || '대기')}</span>
                                </td>
                                <td class="center" style="white-space:nowrap;">
                                    <button type="button" onclick="ToCallApp.setReceptionDecision('${esc(c.callId)}', 'DB승인')" class="datum-btn datum-btn-xs" style="min-height:30px; padding:0 9px;">DB승인</button>
                                    <button type="button" onclick="ToCallApp.setReceptionDecision('${esc(c.callId)}', 'DB반려')" class="datum-btn datum-btn-danger-outline datum-btn-xs" style="min-height:30px; padding:0 9px;">DB반려</button>
                                </td>
                            </tr>
                        `).join('') : `<tr><td colspan="9" class="center" style="padding:36px; color:#888888;">200 접수전환 내역이 없습니다.</td></tr>`}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 05. 블랙리스트
    function renderBlacklist() {
        return `
            ${pageHeaderHtml('blacklist', `
                <label class="datum-btn datum-btn-secondary datum-btn-xs" style="cursor:pointer;">
                    엑셀 일괄 등록
                    <input type="file" accept=".xls,.xlsx,.csv" onchange="ToCallApp.importBlacklistFile(this.files[0]); this.value='';" class="hidden">
                </label>
                <button type="button" onclick="ToCallApp.exportBlacklistExcel()" class="datum-btn datum-btn-xs">블랙리스트 다운로드</button>
            `)}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">단건 블랙리스트 등록 (전 상담원 발신 즉시 차단)</h2></div>
                <form onsubmit="ToCallApp.addBlacklistSingle(event)" style="display:grid; grid-template-columns:220px 1fr 140px; gap:10px;">
                    <input type="tel" id="blkPhoneInput" required placeholder="010-0000-0000" class="datum-input datum-phone">
                    <input type="text" id="blkReasonInput" required placeholder="차단 사유 입력 (예: 수신거부 강력 요청)" class="datum-input">
                    <button type="submit" class="datum-btn">즉시 차단 등록</button>
                </form>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead>
                        <tr>
                            <th>차단 번호</th>
                            <th>등록 사유</th>
                            <th>등록 경로</th>
                            <th>등록자</th>
                            <th>등록일시</th>
                            <th class="center">해제</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.blacklist.map(b => `
                            <tr>
                                <td class="tnum" style="font-weight:700;">${esc(b.phone)}</td>
                                <td>${esc(b.reason)}</td>
                                <td><span class="datum-tag datum-tag-surface">${esc(b.source)}</span></td>
                                <td>${esc(b.regBy)}</td>
                                <td class="tnum">${esc(b.regAt)}</td>
                                <td class="center"><button type="button" onclick="ToCallApp.removeBlacklist('${esc(b.id)}')" class="datum-btn datum-btn-danger-outline datum-btn-xs">삭제</button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 06. 부서 관리
    function renderDepartments() {
        return `
            ${pageHeaderHtml('departments', '')}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">신규 부서 추가</h2></div>
                <form onsubmit="ToCallApp.addDepartment(event)" style="display:grid; grid-template-columns:1fr 180px 1fr 130px; gap:10px;">
                    <input type="text" id="deptNameInput" required placeholder="부서명 (예: 충청 1차 TM팀)" class="datum-input">
                    <input type="text" id="deptMgrInput" required placeholder="책임자 성명" class="datum-input">
                    <input type="text" id="deptNoteInput" placeholder="운영 메모" class="datum-input">
                    <button type="submit" class="datum-btn">부서 등록</button>
                </form>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead>
                        <tr>
                            <th>부서 코드</th>
                            <th>부서명</th>
                            <th>책임자</th>
                            <th class="num">소속 인원</th>
                            <th>비고</th>
                            <th class="center">상태</th>
                            <th class="center">관리</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.departments.map(d => {
                            const cnt = state.staff.filter(s => s.dept === d.name).length;
                            return `
                                <tr>
                                    <td class="tnum">${esc(d.id)}</td>
                                    <td style="font-weight:700;">${esc(d.name)}</td>
                                    <td>${esc(d.manager)}</td>
                                    <td class="num tnum">${cnt}명</td>
                                    <td>${esc(d.note)}</td>
                                    <td class="center"><span class="tc-status-pill ${d.active ? 'is-solid' : ''}">${d.active ? '운영중' : '중지'}</span></td>
                                    <td class="center"><button type="button" onclick="ToCallApp.toggleDept('${esc(d.id)}')" class="datum-btn datum-btn-secondary datum-btn-xs">${d.active ? '중지' : '활성화'}</button></td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 07. 직원 관리
    function renderStaff() {
        return `
            ${pageHeaderHtml('staff', `
                <button type="button" onclick="ToCallApp.openStaffModal()" class="datum-btn datum-btn-xs">+ 직원 계정 등록</button>
            `)}
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:1020px;">
                    <thead>
                        <tr>
                            <th>아이디 · 성명</th>
                            <th>소속 부서</th>
                            <th>권한 (5단계)</th>
                            <th>담당 2차</th>
                            <th class="center">2차콜</th>
                            <th>발신번호</th>
                            <th>단말모델 · 앱버전</th>
                            <th class="center">차단</th>
                            <th class="center">수정</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.staff.map(s => `
                            <tr>
                                <td><strong>${esc(s.name)}</strong><br><span class="tnum" style="font-size:11px; color:#888888;">${esc(s.userId)}</span></td>
                                <td>${esc(s.dept)}</td>
                                <td><span class="datum-tag datum-tag-surface">${esc(s.role)}</span></td>
                                <td>${esc(s.secondOwner || '-')}</td>
                                <td class="center">
                                    <button type="button" onclick="ToCallApp.toggleStaffField('${esc(s.id)}', 'secondCallOn')" class="tc-status-pill ${s.secondCallOn ? 'is-solid' : ''}" style="cursor:pointer;">${s.secondCallOn ? 'ON' : 'OFF'}</button>
                                </td>
                                <td class="tnum">${esc(s.callerNo)}</td>
                                <td class="tnum" style="font-size:12px;">${esc(s.deviceModel)} · v${esc(s.appVersion)}</td>
                                <td class="center">
                                    <button type="button" onclick="ToCallApp.toggleStaffField('${esc(s.id)}', 'blocked')" class="datum-btn ${s.blocked ? 'datum-btn-danger-outline' : 'datum-btn-secondary'} datum-btn-xs">${s.blocked ? '차단중' : '정상'}</button>
                                </td>
                                <td class="center">
                                    <button type="button" onclick="ToCallApp.openStaffModal('${esc(s.id)}')" class="datum-btn datum-btn-outline-dark datum-btn-xs">설정</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 08. 자체 DB 관리 (월간 달력 + 새 캠페인 모달 + 웹 테스트 다이얼러)
    function renderOwnDb() {
        const ym = state.calendarMonth || todayStr(0).slice(0, 7);
        const [yr, mo] = ym.split('-').map(Number);
        const firstDay = new Date(yr, mo - 1, 1);
        const startWeekday = firstDay.getDay();
        const daysInMonth = new Date(yr, mo, 0).getDate();

        const dayCells = [];
        for (let i = 0; i < startWeekday; i++) {
            dayCells.push('<div class="tc-cal-cell is-muted"></div>');
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const ds = `${ym}-${String(d).padStart(2, '0')}`;
            const cmps = state.campaigns.filter(c => c.regDate === ds);
            dayCells.push(`
                <div class="tc-cal-cell">
                    <span class="tc-cal-day">${d}</span>
                    ${cmps.map(c => `<div class="tc-cal-item" title="${esc(c.name)} (${c.totalRows}건)">${esc(c.name)} (${c.totalRows})</div>`).join('')}
                </div>
            `);
        }

        const lead = dialer.currentLead;
        const maskedPhone = lead && lead.isPaid && dialer.phase === 'idle' ? maskPhone(lead.phone) : (lead ? lead.phone : '대기 DB 없음');
        const canHangup = dialer.phase === 'calling' && dialer.endLockLeft <= 0;
        const canSaveResult = dialer.phase === 'after_call';

        return `
            ${pageHeaderHtml('own_db', `
                <button type="button" onclick="ToCallApp.shiftMonth(-1)" class="datum-btn datum-btn-secondary datum-btn-xs">&larr; 이전달</button>
                <span class="datum-tag tnum">${esc(ym)}</span>
                <button type="button" onclick="ToCallApp.shiftMonth(1)" class="datum-btn datum-btn-secondary datum-btn-xs">다음달 &rarr;</button>
                <button type="button" onclick="ToCallApp.openCampaignModal()" class="datum-btn datum-btn-xs">+ 새 캠페인 등록</button>
            `)}

            <!-- 웹 테스트 다이얼러 (APK 역추출 자동발신·종료잠금·결과저장·녹취 자동적재 시뮬레이터) -->
            <div class="tc-dialer-shell">
                <div class="tc-dialer-phone">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <strong style="font-size:13.5px;">웹 테스트 다이얼러</strong>
                        <div style="display:flex; gap:4px;">
                            <button type="button" onclick="ToCallApp.setDialerMode('auto')" class="datum-btn ${dialer.mode === 'auto' ? '' : 'datum-btn-secondary'} datum-btn-xs">자동발신</button>
                            <button type="button" onclick="ToCallApp.setDialerMode('manual')" class="datum-btn ${dialer.mode === 'manual' ? '' : 'datum-btn-secondary'} datum-btn-xs">수동발신</button>
                        </div>
                    </div>

                    <div class="tc-dialer-screen">
                        <div style="display:flex; justify-content:space-between; font-size:11.5px; color:#666666;">
                            <span>${lead ? esc(lead.campaignName) : '발신 대기열'}</span>
                            <span class="tnum">${lead && lead.isPaid ? '유료 DB' : '자체 DB'} · 잔여 ${state.dialQueue.length}건</span>
                        </div>
                        <div class="tc-dialer-number">${esc(maskedPhone)}</div>
                        ${dialer.mode === 'manual' ? `
                            <input type="tel" id="tcManualPhoneInput" placeholder="직접 발신 번호 입력 (010-...)" class="datum-input datum-phone" style="min-height:36px;">
                        ` : `
                            <div style="font-size:12px; color:#333333;">
                                ${lead ? `<strong>${esc(lead.isPaid && dialer.phase === 'idle' ? lead.name[0] + '**' : lead.name)}</strong> (${esc(lead.gender)} · ${lead.age}세) · ${esc(lead.address)}` : '하단 [통화시작]을 눌러 대기열에서 배정받으세요.'}
                            </div>
                        `}
                        <div class="tnum" style="display:flex; justify-content:space-between; font-size:12px; padding-top:8px; border-top:1px solid #E5E5E5;">
                            <span>발신 경과 ${fmtSec(dialer.elapsedSec)}</span>
                            <span>${dialer.phase === 'calling' && dialer.endLockLeft > 0 ? `종료 잠금 ${dialer.endLockLeft}초` : esc(dialer.phase === 'calling' ? '통화중' : (dialer.phase === 'after_call' ? '결과 입력 대기' : '대기'))}</span>
                        </div>
                    </div>

                    <div style="font-size:11.5px; color:#555555; background:#FFFFFF; border:1px solid #E5E5E5; padding:8px 10px;">
                        ${esc(dialer.statusText)}
                    </div>

                    <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
                        <button type="button" onclick="ToCallApp.dialerStart()" ${dialer.phase === 'calling' || dialer.phase === 'after_call' ? 'disabled' : ''} class="datum-btn datum-btn-xs">통화시작</button>
                        <button type="button" onclick="ToCallApp.dialerTogglePause()" class="datum-btn datum-btn-secondary datum-btn-xs">${dialer.paused ? '다시시작' : '일시정지'}</button>
                        <button type="button" onclick="ToCallApp.dialerEnd()" ${!canHangup ? 'disabled' : ''} class="datum-btn datum-btn-danger-outline datum-btn-xs">${dialer.phase === 'calling' && dialer.endLockLeft > 0 ? `잠금(${dialer.endLockLeft}s)` : '통화종료'}</button>
                    </div>
                </div>

                <div style="padding:18px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
                        <strong style="font-size:13.5px;">통화 결과 선택 (8종 코드 · 저장 1초 뒤 자동 다음 발신)</strong>
                        <span class="tnum" style="font-size:11.5px; color:#666666;">종료잠금 ${state.settings.autoSkipSec}초 · 5분 독촉 · ${state.settings.holdMinutes}분 자동회수</span>
                    </div>
                    <div class="tc-result-grid">
                        ${RESULT_CODES.map(r => `
                            <button type="button" ${!canSaveResult ? 'disabled' : ''} onclick="ToCallApp.dialerSaveResult('${r.code}')" class="tc-result-btn ${r.primary ? 'is-primary' : ''}">
                                ${r.code} · ${esc(r.label)}
                            </button>
                        `).join('')}
                    </div>
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:8px; border-top:1px solid #E5E5E5; flex-wrap:wrap;">
                        <span style="font-size:11.5px; color:#666666;">통화 결과 저장 시 녹취내역 · 통계 · 접수관리(200) · 블랙리스트(210)에 즉시 반영됩니다.</span>
                        ${dialer.lastSavedCallId ? `<button type="button" onclick="ToCallApp.dialerRevisePrompt()" class="datum-btn datum-btn-secondary datum-btn-xs">직전 결과 정정</button>` : ''}
                    </div>
                </div>
            </div>

            <!-- 월간 자체 DB 등록 달력 -->
            <div class="tc-card">
                <div class="tc-card-head">
                    <h2 class="tc-card-title">${esc(ym)} 월간 자체 DB 캠페인 등록 달력</h2>
                    <span class="tnum" style="font-size:12px; color:#666666;">등록 캠페인 ${state.campaigns.length}건</span>
                </div>
                <div class="tc-cal-grid">
                    ${['일', '월', '화', '수', '목', '금', '토'].map(w => `<div class="tc-cal-head">${w}</div>`).join('')}
                    ${dayCells.join('')}
                </div>
            </div>
        `;
    }

    // 09. 자체 DB파일
    function renderOwnFiles() {
        return `
            ${pageHeaderHtml('own_files', `
                <button type="button" onclick="ToCallApp.openCampaignModal()" class="datum-btn datum-btn-xs">+ DB 파일 신규 등록</button>
            `)}
            <div class="datum-table-wrap">
                <table class="datum-table" style="min-width:920px;">
                    <thead>
                        <tr>
                            <th>등록일</th>
                            <th>캠페인명 · 파일명</th>
                            <th>배정 부서</th>
                            <th class="num">총 건수</th>
                            <th class="num">발신 완료</th>
                            <th class="num">부재/돌림</th>
                            <th class="center">재사용</th>
                            <th class="center">상태</th>
                            <th class="center">작업</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${state.campaigns.map(c => `
                            <tr>
                                <td class="tnum">${esc(c.regDate)}</td>
                                <td><strong>${esc(c.name)}</strong><br><span class="tnum" style="font-size:11.5px; color:#888888;">${esc(c.fileName)}</span></td>
                                <td>${esc(c.dept)}</td>
                                <td class="num tnum">${fmtNum(c.totalRows)}</td>
                                <td class="num tnum">${fmtNum(c.dialedRows)}</td>
                                <td class="num tnum">${c.absentRows} / ${c.forwardRows}</td>
                                <td class="center" style="font-size:11.5px;">${c.reuseAbsent ? '부재ON' : '부재OFF'} · ${c.reuseForward ? '돌림ON' : '돌림OFF'}</td>
                                <td class="center"><span class="tc-status-pill ${c.status === '활성' ? 'is-solid' : ''}">${esc(c.status)}</span></td>
                                <td class="center" style="white-space:nowrap;">
                                    <button type="button" onclick="ToCallApp.toggleCampaignStatus('${esc(c.id)}')" class="datum-btn datum-btn-secondary datum-btn-xs">${c.status === '활성' ? '비활성' : '활성'}</button>
                                    <button type="button" onclick="ToCallApp.redialCampaign('${esc(c.id)}')" class="datum-btn datum-btn-outline-dark datum-btn-xs">재통화</button>
                                    <button type="button" onclick="ToCallApp.deleteCampaign('${esc(c.id)}')" class="datum-btn datum-btn-danger-outline datum-btn-xs">삭제</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 10. 유료 DB
    function renderPaidDb() {
        const s = state.settings;
        return `
            ${pageHeaderHtml('paid_db', '')}
            <div class="tc-grid-2">
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">자체 무료 DB vs 유료 DB 과금 스위치</h2></div>
                    <div style="display:flex; flex-direction:column; gap:16px;">
                        <label class="tc-switch">
                            <input type="checkbox" ${s.paidDbEnabled ? 'checked' : ''} onchange="ToCallApp.updateSetting('paidDbEnabled', this.checked)">
                            유료 DB 공급 모드 활성화 (비활성 시 자체 무료 DB만 발신)
                        </label>
                        <div>
                            <label for="paidModeSel" class="datum-label">유료 DB 과금 기준</label>
                            <select id="paidModeSel" onchange="ToCallApp.updateSetting('paidBillingMode', this.value)" class="datum-select">
                                <option value="connect" ${s.paidBillingMode === 'connect' ? 'selected' : ''}>연결 과금 (통화 연결 즉시 차감)</option>
                                <option value="10sec" ${s.paidBillingMode === '10sec' ? 'selected' : ''}>10초 과금 (통화 10초 이상 유지 시 차감)</option>
                                <option value="cpa" ${s.paidBillingMode === 'cpa' ? 'selected' : ''}>CPA 과금 (200 접수전환 확정 시 차감)</option>
                            </select>
                        </div>
                        <div>
                            <label for="paidUnitInput" class="datum-label">유료 DB 건당 차감 포인트 (1P = 1원)</label>
                            <input type="number" id="paidUnitInput" value="${s.paidUnitPrice}" min="100" step="100" onchange="ToCallApp.updateSetting('paidUnitPrice', Number(this.value))" class="datum-input tnum">
                        </div>
                    </div>
                </div>
                <div class="tc-card">
                    <div class="tc-card-head"><h2 class="tc-card-title">유료 DB 개인정보 보호 정책</h2></div>
                    <ul style="margin:0; padding-left:18px; font-size:12.5px; color:#333333; line-height:1.8;">
                        <li>유료 DB는 앱에서 실제 발신·연결되기 전까지 고객 성명과 연락처 중간 자리를 <strong>자동 마스킹</strong>합니다.</li>
                        <li>블랙리스트(210) 및 결번(205)은 발신 직전 사전 검증(<code>call/check</code>) 및 과금 제외 처리됩니다.</li>
                        <li>차감 내역은 <strong>[15. 유료DB사용통계]</strong>와 <strong>[16. 포인트확인]</strong> 원장에 실시간 기록됩니다.</li>
                    </ul>
                </div>
            </div>
        `;
    }

    // 11. 환경설정
    function renderSettings() {
        const s = state.settings;
        return `
            ${pageHeaderHtml('settings', `
                <button type="button" onclick="ToCallApp.resetDemoData()" class="datum-btn datum-btn-danger-outline datum-btn-xs">시뮬레이션 초기화</button>
            `)}
            <form onsubmit="ToCallApp.saveAllSettings(event)" class="tc-card" style="display:flex; flex-direction:column; gap:18px; max-width:920px;">
                <div class="tc-card-head"><h2 class="tc-card-title">데이텀투콜 운영 · 앱 제어 파라미터 (1분 주기 앱 동기화)</h2></div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:14px;">
                    <div>
                        <label for="setAlloc" class="datum-label">1회 배치 할당갯수 (기본 3건)</label>
                        <input type="number" id="setAlloc" min="1" max="20" value="${s.allocBatchSize}" class="datum-input tnum">
                    </div>
                    <div>
                        <label for="setHold" class="datum-label">결과 미입력 유지시간 (분 · 기본 60분)</label>
                        <input type="number" id="setHold" min="10" max="240" value="${s.holdMinutes}" class="datum-input tnum">
                    </div>
                    <div>
                        <label for="setAutoSkip" class="datum-label">통화종료 잠금 / 자동스킵 (초 · 기본 30초)</label>
                        <input type="number" id="setAutoSkip" min="0" max="120" value="${s.autoSkipSec}" class="datum-input tnum">
                    </div>
                    <div>
                        <label for="setReassign" class="datum-label">미연결 DB 재배정 주기 (일 · 기본 3일)</label>
                        <input type="number" id="setReassign" min="1" max="30" value="${s.reassignDays}" class="datum-input tnum">
                    </div>
                    <div>
                        <label for="setMinRec" class="datum-label">최소 녹취 업로드 기준 (초)</label>
                        <input type="number" id="setMinRec" min="1" max="30" value="${s.minRecSec}" class="datum-input tnum">
                    </div>
                    <div>
                        <label for="setAppVer" class="datum-label">안드로이드 앱 최신/최소 버전</label>
                        <input type="text" id="setAppVer" value="${esc(s.appLatestVersion)}" class="datum-input tnum">
                    </div>
                </div>
                <div style="display:flex; gap:24px; flex-wrap:wrap; padding:12px 14px; background:#FAFAFA; border:1px solid #E5E5E5;">
                    <label class="tc-switch"><input type="checkbox" id="setForceUpd" ${s.appForceUpdate ? 'checked' : ''}> 안드로이드 앱 강제 업데이트 활성화</label>
                    <label class="tc-switch"><input type="checkbox" id="setSuspend" ${s.branchSuspended ? 'checked' : ''}> 지점 전체 발신 일시 중지 (긴급 잠금)</label>
                </div>
                <div>
                    <label for="setGasUrl" class="datum-label">데이텀투콜 전용 GAS 웹앱 URL (미입력 시 브라우저 로컬 시뮬레이션 모드 유지)</label>
                    <input type="url" id="setGasUrl" value="${esc(state.gasUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" class="datum-input">
                </div>
                <div>
                    <button type="submit" class="datum-btn">환경설정 저장 및 앱 정책 반영</button>
                </div>
            </form>
        `;
    }

    // 12. 공지사항
    function renderNotices() {
        const tabs = [
            { k: 'apk', label: '앱 APK 다운로드 안내' },
            { k: 'samsung', label: '삼성폰 셋팅 가이드' },
            { k: 'lg', label: 'LG폰 셋팅 가이드' },
            { k: 'manager', label: '지사장용 사용설명서' }
        ];
        const doc = BUILTIN_NOTICES[currentNoticeKey] || BUILTIN_NOTICES.apk;
        return `
            ${pageHeaderHtml('notices', `
                <button type="button" onclick="window.print()" class="datum-btn datum-btn-secondary datum-btn-xs">매뉴얼 인쇄</button>
            `)}
            <div class="tc-tabs">
                ${tabs.map(t => `<button type="button" class="tc-tab ${currentNoticeKey === t.k ? 'is-active' : ''}" onclick="ToCallApp.setNoticeTab('${t.k}')">${t.label}</button>`).join('')}
            </div>
            <div class="tc-manual-box">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding-bottom:12px; margin-bottom:14px; border-bottom:1px solid #111111; flex-wrap:wrap;">
                    <strong style="font-size:15.5px; color:#111111;">${esc(doc.title)}</strong>
                    <span class="tnum" style="font-size:11.5px; color:#666666;">최종 갱신: ${esc(doc.updatedAt)}</span>
                </div>
                ${doc.body}
            </div>
        `;
    }

    // 13. 사용 금액
    function renderBillingAmount() {
        const activePhones = state.staff.filter(s => !s.blocked).length;
        const daysElapsed = new Date().getDate();
        const progFee = activePhones * daysElapsed * state.settings.dailyProgramFeePerPhone;
        const paidUsed = state.pointsLedger.filter(p => p.category === '유료DB사용').reduce((a, p) => a + Math.abs(p.amount), 0);
        const totalFee = progFee + paidUsed;
        return `
            ${pageHeaderHtml('billing_amount', '')}
            <div class="tc-kpi-grid">
                <div class="tc-kpi-card is-dark"><span class="tc-kpi-label">당월 총 정산 예상액</span><strong class="tc-kpi-val">${fmtNum(totalFee)}원</strong><span class="tc-kpi-sub">유료DB + 프로그램 일할 합산</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 이용 금액</span><strong class="tc-kpi-val">${fmtNum(paidUsed)}원</strong><span class="tc-kpi-sub">과금 기준: ${esc(state.settings.paidBillingMode)}</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">프로그램 일할 사용료</span><strong class="tc-kpi-val">${fmtNum(progFee)}원</strong><span class="tc-kpi-sub">${activePhones}대 × ${daysElapsed}일 × ${fmtNum(state.settings.dailyProgramFeePerPhone)}원</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">현재 잔여 포인트</span><strong class="tc-kpi-val">${fmtNum(getCurrentPoints())}P</strong><span class="tc-kpi-sub">1P = 1원</span></div>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead>
                        <tr><th>정산 항목</th><th>산출 근거</th><th class="num">단가</th><th class="num">수량/일수</th><th class="num">합계 금액</th></tr>
                    </thead>
                    <tbody>
                        <tr><td style="font-weight:600;">프로그램 전화기 일할 이용료</td><td>활성 단말기 대수 기준 일할 과금</td><td class="num tnum">${fmtNum(state.settings.dailyProgramFeePerPhone)}원/일</td><td class="num tnum">${activePhones}대 × ${daysElapsed}일</td><td class="num tnum" style="font-weight:700;">${fmtNum(progFee)}원</td></tr>
                        <tr><td style="font-weight:600;">유료 DB 사용 금액</td><td>연결/10초/CPA 과금 누적 차감</td><td class="num tnum">${fmtNum(state.settings.paidUnitPrice)}원/건</td><td class="num tnum">${Math.round(paidUsed / Math.max(1, state.settings.paidUnitPrice))}건</td><td class="num tnum" style="font-weight:700;">${fmtNum(paidUsed)}원</td></tr>
                    </tbody>
                </table>
            </div>
        `;
    }

    // 14. 프로그램사용포인트
    function renderProgramPoints() {
        const list = state.pointsLedger.filter(p => p.category === '프로그램사용');
        return `
            ${pageHeaderHtml('program_points', '')}
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead><tr><th>정산일시</th><th>구분</th><th class="num">차감 포인트</th><th class="num">잔액</th><th>산출 내역</th></tr></thead>
                    <tbody>
                        ${list.map(p => `
                            <tr>
                                <td class="tnum">${esc(p.date)}</td>
                                <td>${esc(p.category)}</td>
                                <td class="num tnum" style="color:#9B1C1C; font-weight:600;">${fmtNum(p.amount)}P</td>
                                <td class="num tnum">${fmtNum(p.balance)}P</td>
                                <td>${esc(p.note)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 15. 유료DB사용통계
    function renderPaidDbStats() {
        const paidCalls = state.calls.filter(c => c.isPaid);
        const over10 = paidCalls.filter(c => c.durationSec >= 10).length;
        const cpaCnt = paidCalls.filter(c => c.resultCode === '200').length;
        return `
            ${pageHeaderHtml('paid_db_stats', '')}
            <div class="tc-kpi-grid">
                <div class="tc-kpi-card"><span class="tc-kpi-label">유료 DB 연결 건수</span><strong class="tc-kpi-val">${paidCalls.length}건</strong><span class="tc-kpi-sub">연결 과금 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">10초 이상 통화 건수</span><strong class="tc-kpi-val">${over10}건</strong><span class="tc-kpi-sub">10초 과금 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">CPA 접수전환(200)</span><strong class="tc-kpi-val">${cpaCnt}건</strong><span class="tc-kpi-sub">CPA 성과 과금 기준</span></div>
                <div class="tc-kpi-card"><span class="tc-kpi-label">적용 단가</span><strong class="tc-kpi-val">${fmtNum(state.settings.paidUnitPrice)}P</strong><span class="tc-kpi-sub">현재 기준: ${esc(state.settings.paidBillingMode)}</span></div>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead><tr><th>통화일시</th><th>캠페인</th><th>담당자</th><th>고객명</th><th>결과</th><th class="num">통화시간</th><th class="center">10초 충족</th></tr></thead>
                    <tbody>
                        ${paidCalls.map(c => `
                            <tr>
                                <td class="tnum">${esc(c.calledAt)}</td>
                                <td>${esc(c.campaignName)}</td>
                                <td>${esc(c.agent)}</td>
                                <td>${esc(c.customerName)}</td>
                                <td>${esc(c.resultCode)} ${esc(c.resultLabel)}</td>
                                <td class="num tnum">${fmtSec(c.durationSec)}</td>
                                <td class="center"><span class="tc-status-pill ${c.durationSec >= 10 ? 'is-solid' : ''}">${c.durationSec >= 10 ? '과금대상' : '미충족'}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 16. 포인트확인
    function getCurrentPoints() {
        return state.pointsLedger.length ? state.pointsLedger[state.pointsLedger.length - 1].balance : 0;
    }

    function renderPointsLedger() {
        const curBal = getCurrentPoints();
        return `
            ${pageHeaderHtml('points_ledger', `
                <span class="datum-tag tnum" style="font-weight:700;">현재 잔액: ${fmtNum(curBal)}P (1P = 1원)</span>
            `)}
            <div class="tc-card">
                <div class="tc-card-head"><h2 class="tc-card-title">지사 포인트 충전 · 차감 · 관리자 조정</h2></div>
                <form onsubmit="ToCallApp.adjustPoints(event)" style="display:grid; grid-template-columns:130px 160px 1fr 130px; gap:10px;">
                    <select id="ptTypeSel" class="datum-select">
                        <option value="충전">충전 (+)</option>
                        <option value="차감">차감 (-)</option>
                        <option value="조정">관리자 조정</option>
                    </select>
                    <input type="number" id="ptAmtInput" required min="100" step="100" placeholder="금액(P)" class="datum-input tnum">
                    <input type="text" id="ptNoteInput" required placeholder="사유 입력 (예: 무통장 입금 확인 충전)" class="datum-input">
                    <button type="submit" class="datum-btn">원장 반영</button>
                </form>
            </div>
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead><tr><th>일시</th><th>유형</th><th>항목</th><th class="num">변동 포인트</th><th class="num">거래 후 잔액</th><th>비고</th></tr></thead>
                    <tbody>
                        ${state.pointsLedger.slice().reverse().map(p => `
                            <tr>
                                <td class="tnum">${esc(p.date)}</td>
                                <td><span class="tc-status-pill ${p.amount > 0 ? 'is-solid' : 'is-danger'}">${esc(p.type)}</span></td>
                                <td>${esc(p.category)}</td>
                                <td class="num tnum" style="font-weight:700; color:${p.amount >= 0 ? '#111111' : '#9B1C1C'};">${p.amount >= 0 ? '+' : ''}${fmtNum(p.amount)}P</td>
                                <td class="num tnum" style="font-weight:600;">${fmtNum(p.balance)}P</td>
                                <td>${esc(p.note)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // 17. 로그인 기록
    function renderLoginLogs() {
        return `
            ${pageHeaderHtml('login_logs', `
                <button type="button" onclick="ToCallApp.exportLoginLogsExcel()" class="datum-btn datum-btn-secondary datum-btn-xs">감사 로그 엑셀 저장</button>
            `)}
            <div class="datum-table-wrap">
                <table class="datum-table">
                    <thead><tr><th>접속일시</th><th>아이디</th><th>성명</th><th>접속 채널</th><th>단말 · 브라우저</th><th>앱 버전</th><th>IP 주소</th><th class="center">결과</th></tr></thead>
                    <tbody>
                        ${state.loginLogs.map(l => `
                            <tr>
                                <td class="tnum">${esc(l.at)}</td>
                                <td class="tnum">${esc(l.userId)}</td>
                                <td style="font-weight:600;">${esc(l.name)}</td>
                                <td>${esc(l.channel)}</td>
                                <td>${esc(l.device)}</td>
                                <td class="tnum">${esc(l.appVer)}</td>
                                <td class="tnum">${esc(l.ip)}</td>
                                <td class="center"><span class="tc-status-pill ${l.result === '성공' ? 'is-solid' : ''}">${esc(l.result)}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    const RENDERERS = {
        monitoring: renderMonitoring,
        stats: renderStats,
        recordings: renderRecordings,
        receptions: renderReceptions,
        blacklist: renderBlacklist,
        departments: renderDepartments,
        staff: renderStaff,
        own_db: renderOwnDb,
        own_files: renderOwnFiles,
        paid_db: renderPaidDb,
        settings: renderSettings,
        notices: renderNotices,
        billing_amount: renderBillingAmount,
        program_points: renderProgramPoints,
        paid_db_stats: renderPaidDbStats,
        points_ledger: renderPointsLedger,
        login_logs: renderLoginLogs
    };

    function renderCurrent() {
        const ws = document.getElementById('tcWorkspace');
        if (!ws) return;
        const fn = RENDERERS[currentMenu] || renderMonitoring;
        ws.innerHTML = fn();
        updateSidebarBadges();
    }

    function selectMenu(menuKey) {
        if (!RENDERERS[menuKey]) return;
        currentMenu = menuKey;
        document.querySelectorAll('.tc-nav-item').forEach(btn => {
            btn.classList.toggle('is-active', btn.getAttribute('data-menu') === menuKey);
        });
        const mobTitle = document.getElementById('tcMobileCurrentTitle');
        if (mobTitle && MENU_META[menuKey]) mobTitle.textContent = MENU_META[menuKey].title;
        const sb = document.getElementById('tcSidebar');
        if (sb) sb.classList.remove('is-open');
        renderCurrent();
        window.scrollTo({ top: 0, behavior: 'auto' });
    }

    // =========================================================================
    // [웹 테스트 다이얼러 엔진 — APK 역추출 규격 1:1 시뮬레이션]
    // =========================================================================
    function clearDialerTimers() {
        if (dialer.countdownTimer) { clearTimeout(dialer.countdownTimer); dialer.countdownTimer = null; }
        if (dialer.callTimer) { clearInterval(dialer.callTimer); dialer.callTimer = null; }
        if (dialer.remindTimer) { clearInterval(dialer.remindTimer); dialer.remindTimer = null; }
    }

    function isBlacklisted(phone) {
        const norm = String(phone || '').replace(/\D/g, '');
        return state.blacklist.some(b => String(b.phone || '').replace(/\D/g, '') === norm);
    }

    function dialerStart() {
        if (state.settings.branchSuspended) {
            alert('현재 지점 전체 발신이 일시 중지되어 있습니다. 환경설정에서 중지를 해제해 주세요.');
            return;
        }
        if (dialer.paused) {
            dialer.statusText = '일시정지 상태입니다. [다시시작]을 눌러 발신을 재개하세요.';
            renderCurrent();
            return;
        }
        clearDialerTimers();

        let lead = null;
        if (dialer.mode === 'manual') {
            const inp = document.getElementById('tcManualPhoneInput');
            const rawPhone = inp ? inp.value.trim() : '';
            if (!rawPhone || rawPhone.replace(/\D/g, '').length < 9) {
                alert('수동발신 전화번호를 정확히 입력해 주세요.');
                return;
            }
            if (isBlacklisted(rawPhone)) {
                dialer.statusText = `발신 사전 차단(call/check): ${rawPhone}은(는) 블랙리스트 등록 번호입니다.`;
                renderCurrent();
                return;
            }
            lead = { id: 'M-' + Date.now(), campaignId: 'MANUAL', campaignName: '수동발신', name: '수동발신 고객', phone: rawPhone, birth: '-', gender: '-', age: '-', address: '-', isPaid: false };
        } else {
            // 블랙리스트 자동 건너뛰기 후 다음 배정
            while (state.dialQueue.length > 0) {
                const cand = state.dialQueue[0];
                if (isBlacklisted(cand.phone)) {
                    state.dialQueue.shift();
                    continue;
                }
                if (!state.settings.paidDbEnabled && cand.isPaid) {
                    state.dialQueue.push(state.dialQueue.shift());
                    if (state.dialQueue.every(x => x.isPaid)) break;
                    continue;
                }
                lead = state.dialQueue.shift();
                break;
            }
            if (!lead) {
                dialer.statusText = '자동발신 대기열이 비어 있습니다. 새 캠페인을 등록하거나 [자체 DB파일]에서 [재통화]를 눌러 주세요.';
                renderCurrent();
                return;
            }
        }

        dialer.currentLead = lead;
        dialer.phase = 'calling';
        dialer.callStartMs = Date.now();
        dialer.elapsedSec = 0;
        dialer.endLockLeft = Math.min(5, state.settings.autoSkipSec); // 웹 테스트 시 5초 체험 상한 (실 앱은 autoSkipSec 전체)
        dialer.statusText = `발신 연결중 (${lead.phone}) — 종료 잠금 ${dialer.endLockLeft}초 후 통화종료 가능`;
        saveState();
        renderCurrent();

        dialer.callTimer = setInterval(() => {
            dialer.elapsedSec = Math.floor((Date.now() - dialer.callStartMs) / 1000);
            if (dialer.endLockLeft > 0) dialer.endLockLeft--;
            if (currentMenu === 'own_db') renderCurrent();
        }, 1000);
    }

    function dialerEnd() {
        if (dialer.phase !== 'calling') return;
        if (dialer.endLockLeft > 0) {
            dialer.statusText = `${dialer.endLockLeft}초가 지나야 통화종료할 수 있습니다.`;
            renderCurrent();
            return;
        }
        clearDialerTimers();
        dialer.phase = 'after_call';
        dialer.callEndMs = Date.now();
        dialer.remindElapsedMin = 0;
        dialer.statusText = '통화가 종료되었습니다. 우측 8종 결과 버튼 중 하나를 선택해 저장하세요 (5분 미입력 시 독촉, 60분 경과 시 자동 회수).';
        renderCurrent();

        dialer.remindTimer = setInterval(() => {
            dialer.remindElapsedMin++;
            if (dialer.remindElapsedMin >= 5 && dialer.phase === 'after_call') {
                dialer.statusText = `후처리 독촉: 통화 종료 후 ${dialer.remindElapsedMin}분 경과 — 결과 버튼을 눌러 주세요.`;
                if (currentMenu === 'own_db') renderCurrent();
            }
        }, 60000);
    }

    function dialerSaveResult(code) {
        if (dialer.phase !== 'after_call' || !dialer.currentLead) return;
        clearDialerTimers();
        const lead = dialer.currentLead;
        const meta = RESULT_CODES.find(r => r.code === code) || { code, label: '기타' };
        const dur = Math.max(1, dialer.elapsedSec);
        const callId = 'C-' + Date.now();
        const nowStr = nowDateTimeStr();
        const hasRec = dur >= state.settings.minRecSec;
        const recName = hasRec ? `${lead.phone.replace(/\D/g, '')}_${nowStr.replace(/[- :]/g, '').slice(0, 14)}_8801.m4a` : '';

        const newCall = {
            callId,
            calledAt: nowStr,
            branch: state.branchName,
            campaignName: lead.campaignName,
            agent: state.staff[0] ? state.staff[0].name : '테스트상담원',
            stage: '1차',
            dialType: dialer.mode === 'auto' ? '자동' : '수동',
            customerName: lead.name,
            phone: lead.phone,
            resultCode: meta.code,
            resultLabel: meta.label,
            durationSec: dur,
            isPaid: !!lead.isPaid,
            hasRecording: hasRec,
            recFileId: hasRec ? 'demo_rec_' + callId : '',
            recFileName: recName,
            secondOwner: '',
            secondStatus: meta.code === '200' ? '대기' : '',
            reserveAt: '',
            memo: ''
        };
        state.calls.unshift(newCall);

        if (state.staff[0]) {
            state.staff[0].todayCalls++;
            if (dur >= 5) state.staff[0].todayConnect++;
            if (meta.code === '200') state.staff[0].today200++;
            state.staff[0].todayTalkSec += dur;
        }

        // 210 블랙고객 자동 등록
        if (meta.code === '210' && !isBlacklisted(lead.phone)) {
            state.blacklist.unshift({
                id: 'BLK-' + Date.now(),
                phone: lead.phone,
                reason: '210 블랙고객 자동 차단',
                source: '자동(210)',
                regBy: newCall.agent,
                regAt: nowStr
            });
        }

        // 유료 DB 과금 차감
        if (lead.isPaid) {
            const billable = (state.settings.paidBillingMode === 'connect')
                || (state.settings.paidBillingMode === '10sec' && dur >= 10)
                || (state.settings.paidBillingMode === 'cpa' && meta.code === '200');
            if (billable) {
                const cur = getCurrentPoints();
                const amt = -Math.abs(state.settings.paidUnitPrice);
                state.pointsLedger.push({
                    id: 'PT-' + Date.now(),
                    date: nowStr.slice(0, 16),
                    type: '차감',
                    category: '유료DB사용',
                    amount: amt,
                    balance: cur + amt,
                    note: `유료 DB 과금 (${state.settings.paidBillingMode} · ${lead.name})`
                });
            }
        }

        dialer.lastSavedCallId = callId;
        dialer.phase = 'idle';
        dialer.currentLead = null;
        dialer.elapsedSec = 0;
        dialer.statusText = `[${meta.code} ${meta.label}] 저장 완료${hasRec ? ' · 녹취 자동 업로드 확정' : ''}. ${dialer.mode === 'auto' && !dialer.paused && state.dialQueue.length > 0 ? '1초 뒤 다음 전화를 겁니다.' : ''}`;
        saveState();
        renderCurrent();

        if (dialer.mode === 'auto' && !dialer.paused && state.dialQueue.length > 0) {
            dialer.countdownTimer = setTimeout(() => {
                if (dialer.phase === 'idle' && !dialer.paused) dialerStart();
            }, 1000);
        }
    }

    function dialerTogglePause() {
        dialer.paused = !dialer.paused;
        if (dialer.paused && dialer.countdownTimer) {
            clearTimeout(dialer.countdownTimer);
            dialer.countdownTimer = null;
        }
        dialer.statusText = dialer.paused ? '일시정지됨 — 자동 다음 발신이 대기 상태입니다.' : '일시정지 해제 — [통화시작]으로 재개하세요.';
        renderCurrent();
    }

    function setDialerMode(mode) {
        if (dialer.phase === 'calling' || dialer.phase === 'after_call') {
            alert('통화 중이거나 결과 입력 전에는 모드를 바꿀 수 없습니다.');
            return;
        }
        clearDialerTimers();
        dialer.mode = mode;
        dialer.statusText = mode === 'auto' ? '자동발신 모드로 전환했습니다.' : '수동발신 모드로 전환했습니다. 번호 입력 후 통화시작을 누르세요.';
        renderCurrent();
    }

    function dialerRevisePrompt() {
        const target = state.calls.find(c => c.callId === dialer.lastSavedCallId);
        if (!target) return;
        const code = prompt('정정할 결과 코드를 입력하세요 (200 접수전환 / 201 거절 / 202 부재 / 203 돌림 / 204 본인아님 / 205 결번 / 206 예약 / 210 블랙)', target.resultCode);
        if (!code) return;
        const found = RESULT_CODES.find(r => r.code === code.trim());
        if (!found) { alert('유효하지 않은 결과 코드입니다.'); return; }
        target.resultCode = found.code;
        target.resultLabel = found.label;
        if (found.code === '200' && !target.secondStatus) target.secondStatus = '대기';
        saveState();
        renderCurrent();
    }

    // =========================================================================
    // [업무 액션 핸들러]
    // =========================================================================
    function openCampaignModal() {
        pendingUploadRows = null;
        const sel = document.getElementById('cmpDept');
        if (sel) {
            sel.innerHTML = state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('');
        }
        const prev = document.getElementById('cmpParsePreview');
        if (prev) prev.textContent = '';
        const f = document.getElementById('cmpFile');
        if (f) {
            f.value = '';
            f.onchange = () => parseCampaignFile(f.files[0]);
        }
        openModal('tcCampaignModal');
    }

    function parseCampaignFile(file) {
        const prev = document.getElementById('cmpParsePreview');
        if (!file) { pendingUploadRows = null; if (prev) prev.textContent = ''; return; }
        const ext = file.name.split('.').pop().toLowerCase();
        const handleAoA = (aoa) => {
            const cleaned = [];
            for (let i = 1; i < aoa.length; i++) {
                const r = aoa[i] || [];
                const name = String(r[0] || '').trim();
                const phone = String(r[1] || '').replace(/[^0-9-]/g, '').trim();
                if (!phone || phone.replace(/\D/g, '').length < 9) continue;
                cleaned.push({
                    name: name || `고객${i}`,
                    phone,
                    birth: String(r[2] || '').trim() || '1982-01-01',
                    gender: String(r[3] || '').trim() || '여',
                    age: Number(r[4]) || 44,
                    address: String(r[5] || '').trim() || '수도권'
                });
                if (cleaned.length >= 5000) break;
            }
            if (aoa.length - 1 > 5000) {
                alert('최대 5,000행 제한에 따라 상위 5,000건만 검증 적재됩니다.');
            }
            pendingUploadRows = cleaned;
            if (prev) prev.textContent = `검증 완료: 유효 전화번호 ${fmtNum(cleaned.length)}행 확인 (${file.name})`;
        };

        if (ext === 'csv') {
            const reader = new FileReader();
            reader.onload = () => {
                const lines = String(reader.result || '').split(/\r?\n/).filter(Boolean);
                handleAoA(lines.map(l => l.split(',').map(s => s.replace(/^"|"$/g, '').trim())));
            };
            reader.readAsText(file, 'utf-8');
        } else if (typeof global.XLSX !== 'undefined') {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const wb = global.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                handleAoA(global.XLSX.utils.sheet_to_json(ws, { header: 1 }));
            };
            reader.readAsArrayBuffer(file);
        } else {
            alert('엑셀 파서가 로드되지 않았습니다. CSV 파일을 이용해 주세요.');
        }
    }

    function submitNewCampaign(ev) {
        ev.preventDefault();
        const name = document.getElementById('cmpName').value.trim();
        const dept = document.getElementById('cmpDept').value;
        const reuseAbsent = document.getElementById('cmpReuseAbsent').checked;
        const reuseForward = document.getElementById('cmpReuseForward').checked;
        const f = document.getElementById('cmpFile');
        const fileName = (f && f.files[0]) ? f.files[0].name : `${name.replace(/\s+/g, '_')}.xlsx`;
        const rows = pendingUploadRows && pendingUploadRows.length ? pendingUploadRows : Array.from({ length: 10 }, (_, i) => ({
            name: `신규고객${i + 1}`,
            phone: `010-${String(3100 + i * 17).slice(0, 4)}-${String(4200 + i * 31).slice(0, 4)}`,
            birth: '1984-05-10',
            gender: i % 2 === 0 ? '여' : '남',
            age: 42,
            address: '서울 수도권'
        }));

        const id = 'CMP-' + String(Date.now()).slice(-4);
        state.campaigns.unshift({
            id, name, dept, regDate: todayStr(0), fileName,
            totalRows: rows.length, dialedRows: 0, absentRows: 0, forwardRows: 0,
            status: '활성', reuseAbsent, reuseForward, isPaid: false
        });
        rows.slice(0, 30).forEach((r, idx) => {
            state.dialQueue.push(Object.assign({ id: `${id}-${idx + 1}`, campaignId: id, campaignName: name, isPaid: false }, r));
        });
        saveState();
        closeModal('tcCampaignModal');
        renderCurrent();
        alert(`캠페인 [${name}] ${fmtNum(rows.length)}건이 등록되었습니다.`);
    }

    function toggleCampaignStatus(id) {
        const c = state.campaigns.find(x => x.id === id);
        if (!c) return;
        c.status = c.status === '활성' ? '비활성' : '활성';
        saveState();
        renderCurrent();
    }

    function redialCampaign(id) {
        const c = state.campaigns.find(x => x.id === id);
        if (!c) return;
        const cnt = Math.max(3, c.absentRows + c.forwardRows);
        for (let i = 0; i < Math.min(cnt, 5); i++) {
            state.dialQueue.push({
                id: 'RD-' + Date.now() + '-' + i,
                campaignId: c.id,
                campaignName: c.name + ' (재통화)',
                name: `재통화대상${i + 1}`,
                phone: `010-72${String(10 + i)}-${String(5510 + i * 13)}`,
                birth: '1980-08-14', gender: '남', age: 46, address: '수도권', isPaid: c.isPaid
            });
        }
        c.status = '활성';
        saveState();
        renderCurrent();
        alert(`[${c.name}] 부재·전화돌림 미연결 건이 발신 대기열에 재투입되었습니다.`);
    }

    function deleteCampaign(id) {
        if (!confirm('해당 DB 파일 캠페인을 목록에서 제거하시겠습니까?')) return;
        state.campaigns = state.campaigns.filter(x => x.id !== id);
        saveState();
        renderCurrent();
    }

    function toggleRecSelect(callId, checked) {
        if (checked) selectedReceptions.add(callId);
        else selectedReceptions.delete(callId);
    }

    function distributeSelectedTo2nd() {
        const secondAgents = state.staff.filter(s => s.secondCallOn && !s.blocked);
        if (!secondAgents.length) {
            alert('2차콜 ON 상태인 2차 상담원이 없습니다. [직원 관리]에서 2차콜을 켜 주세요.');
            return;
        }
        const targets = selectedReceptions.size
            ? state.calls.filter(c => selectedReceptions.has(c.callId))
            : state.calls.filter(c => c.resultCode === '200' && !c.secondOwner);
        if (!targets.length) {
            alert('분배할 200 접수전환 건을 체크해 주세요.');
            return;
        }
        targets.forEach((c, idx) => {
            const owner = secondAgents[idx % secondAgents.length];
            c.secondOwner = owner.name;
            c.secondStatus = '2차통화중';
        });
        selectedReceptions.clear();
        saveState();
        renderCurrent();
        alert(`총 ${targets.length}건을 2차 상담원 ${secondAgents.length}명에게 균등 분배했습니다.`);
    }

    function updateReceptionField(callId, field, value) {
        const c = state.calls.find(x => x.callId === callId);
        if (!c) return;
        c[field] = value;
        saveState();
    }

    function setReceptionDecision(callId, decision) {
        const c = state.calls.find(x => x.callId === callId);
        if (!c) return;
        c.secondStatus = decision;
        saveState();
        renderCurrent();
    }

    function addBlacklistSingle(ev) {
        ev.preventDefault();
        const phone = document.getElementById('blkPhoneInput').value.trim();
        const reason = document.getElementById('blkReasonInput').value.trim();
        if (!phone) return;
        if (isBlacklisted(phone)) { alert('이미 차단 등록된 번호입니다.'); return; }
        state.blacklist.unshift({
            id: 'BLK-' + Date.now(), phone, reason, source: '수동등록',
            regBy: localStorage.getItem('rion_logged_user') || '관리자', regAt: nowDateTimeStr()
        });
        saveState();
        renderCurrent();
    }

    function removeBlacklist(id) {
        state.blacklist = state.blacklist.filter(b => b.id !== id);
        saveState();
        renderCurrent();
    }

    function importBlacklistFile(file) {
        if (!file) return;
        const addMany = (rows) => {
            let added = 0;
            rows.forEach(r => {
                const phone = String(r[0] || '').replace(/[^0-9-]/g, '').trim();
                const reason = String(r[1] || '엑셀 일괄 차단').trim();
                if (phone.replace(/\D/g, '').length >= 9 && !isBlacklisted(phone)) {
                    state.blacklist.unshift({ id: 'BLK-' + Date.now() + '-' + added, phone, reason, source: '엑셀일괄', regBy: '관리자', regAt: nowDateTimeStr() });
                    added++;
                }
            });
            saveState();
            renderCurrent();
            alert(`블랙리스트 ${added}건이 일괄 등록되었습니다.`);
        };
        if (file.name.toLowerCase().endsWith('.csv')) {
            const rd = new FileReader();
            rd.onload = () => addMany(String(rd.result || '').split(/\r?\n/).slice(1).map(l => l.split(',')));
            rd.readAsText(file, 'utf-8');
        } else if (typeof global.XLSX !== 'undefined') {
            const rd = new FileReader();
            rd.onload = (e) => {
                const wb = global.XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                addMany(global.XLSX.utils.sheet_to_json(ws, { header: 1 }).slice(1));
            };
            rd.readAsArrayBuffer(file);
        }
    }

    function addDepartment(ev) {
        ev.preventDefault();
        const name = document.getElementById('deptNameInput').value.trim();
        const manager = document.getElementById('deptMgrInput').value.trim();
        const note = document.getElementById('deptNoteInput').value.trim();
        if (!name) return;
        state.departments.push({ id: 'D' + String(state.departments.length + 1).padStart(2, '0'), name, manager, active: true, note });
        saveState();
        renderCurrent();
    }

    function toggleDept(id) {
        const d = state.departments.find(x => x.id === id);
        if (!d) return;
        d.active = !d.active;
        saveState();
        renderCurrent();
    }

    function openStaffModal(editId) {
        const deptSel = document.getElementById('stfDept');
        if (deptSel) deptSel.innerHTML = state.departments.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('');
        const s = editId ? state.staff.find(x => x.id === editId) : null;
        document.getElementById('stfEditId').value = s ? s.id : '';
        document.getElementById('stfUserId').value = s ? s.userId : '';
        document.getElementById('stfName').value = s ? s.name : '';
        if (s && deptSel) deptSel.value = s.dept;
        document.getElementById('stfRole').value = s ? s.role : '1차상담원';
        document.getElementById('stfSecondOwner').value = s ? s.secondOwner : '';
        document.getElementById('stfCallerNo').value = s ? s.callerNo : '';
        document.getElementById('stfSecondCallOn').checked = s ? !!s.secondCallOn : false;
        document.getElementById('stfBlocked').checked = s ? !!s.blocked : false;
        openModal('tcStaffModal');
    }

    function submitStaffForm(ev) {
        ev.preventDefault();
        const editId = document.getElementById('stfEditId').value;
        const rec = {
            userId: document.getElementById('stfUserId').value.trim(),
            name: document.getElementById('stfName').value.trim(),
            dept: document.getElementById('stfDept').value,
            role: document.getElementById('stfRole').value,
            secondOwner: document.getElementById('stfSecondOwner').value.trim() || '-',
            callerNo: document.getElementById('stfCallerNo').value.trim() || '010-0000-0000',
            secondCallOn: document.getElementById('stfSecondCallOn').checked,
            blocked: document.getElementById('stfBlocked').checked
        };
        if (editId) {
            const idx = state.staff.findIndex(x => x.id === editId);
            if (idx > -1) state.staff[idx] = Object.assign(state.staff[idx], rec);
        } else {
            state.staff.push(Object.assign({
                id: 'S' + String(Date.now()).slice(-4),
                deviceModel: '미등록', appVersion: state.settings.appLatestVersion,
                status: '대기', todayCalls: 0, todayConnect: 0, today200: 0, todayTalkSec: 0
            }, rec));
        }
        saveState();
        closeModal('tcStaffModal');
        renderCurrent();
    }

    function toggleStaffField(id, field) {
        const s = state.staff.find(x => x.id === id);
        if (!s) return;
        s[field] = !s[field];
        saveState();
        renderCurrent();
    }

    function updateSetting(key, val) {
        state.settings[key] = val;
        saveState();
        renderCurrent();
    }

    function saveAllSettings(ev) {
        ev.preventDefault();
        state.settings.allocBatchSize = Number(document.getElementById('setAlloc').value) || 3;
        state.settings.holdMinutes = Number(document.getElementById('setHold').value) || 60;
        state.settings.autoSkipSec = Number(document.getElementById('setAutoSkip').value) || 30;
        state.settings.reassignDays = Number(document.getElementById('setReassign').value) || 3;
        state.settings.minRecSec = Number(document.getElementById('setMinRec').value) || 5;
        state.settings.appLatestVersion = document.getElementById('setAppVer').value.trim() || '1.0.1';
        state.settings.appForceUpdate = document.getElementById('setForceUpd').checked;
        state.settings.branchSuspended = document.getElementById('setSuspend').checked;
        state.gasUrl = document.getElementById('setGasUrl').value.trim();
        saveState();
        renderCurrent();
        alert('환경설정이 저장되었습니다. 안드로이드 앱은 1분 이내 정책을 자동 동기화합니다.');
    }

    function adjustPoints(ev) {
        ev.preventDefault();
        const type = document.getElementById('ptTypeSel').value;
        const rawAmt = Math.abs(Number(document.getElementById('ptAmtInput').value) || 0);
        const note = document.getElementById('ptNoteInput').value.trim();
        if (!rawAmt) return;
        const signed = type === '차감' ? -rawAmt : rawAmt;
        const nextBal = getCurrentPoints() + signed;
        state.pointsLedger.push({
            id: 'PT-' + Date.now(), date: nowDateTimeStr().slice(0, 16),
            type, category: type === '충전' ? '지사충전' : '관리자조정',
            amount: signed, balance: nextBal, note
        });
        saveState();
        renderCurrent();
    }

    function shiftMonth(delta) {
        const [y, m] = (state.calendarMonth || todayStr(0).slice(0, 7)).split('-').map(Number);
        const d = new Date(y, m - 1 + delta, 1);
        state.calendarMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        renderCurrent();
    }

    function resetDemoData() {
        if (!confirm('로컬 시뮬레이션 데이터를 초기 상태로 되돌리시겠습니까?')) return;
        localStorage.removeItem(STORAGE_KEY);
        state = createInitialState();
        saveState();
        renderCurrent();
    }

    // ── 초기화 ──
    function init() {
        document.querySelectorAll('.tc-nav-item').forEach(btn => {
            btn.addEventListener('click', () => selectMenu(btn.getAttribute('data-menu')));
        });
        const mobBtn = document.getElementById('tcMobileMenuToggle');
        if (mobBtn) {
            mobBtn.addEventListener('click', () => {
                const sb = document.getElementById('tcSidebar');
                if (sb) sb.classList.toggle('is-open');
            });
        }
        renderCurrent();

        // 모니터링 30초 자동 갱신
        monitorTimer = setInterval(() => {
            if (currentMenu === 'monitoring') {
                const clk = document.getElementById('tcMonClock');
                if (clk) clk.textContent = `30초 자동 갱신 · ${nowDateTimeStr().slice(11)}`;
            }
        }, 30000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    global.ToCallApp = {
        selectMenu,
        renderCurrent,
        refreshMonitoring: renderCurrent,
        setRecTab: (k) => { currentRecTab = k; renderCurrent(); },
        setNoticeTab: (k) => { currentNoticeKey = k; renderCurrent(); },
        openRecordingPlayer,
        closeAudioModal,
        openModal,
        closeModal,
        openCampaignModal,
        submitNewCampaign,
        toggleCampaignStatus,
        redialCampaign,
        deleteCampaign,
        toggleRecSelect,
        distributeSelectedTo2nd,
        updateReceptionField,
        setReceptionDecision,
        addBlacklistSingle,
        removeBlacklist,
        importBlacklistFile,
        addDepartment,
        toggleDept,
        openStaffModal,
        submitStaffForm,
        toggleStaffField,
        updateSetting,
        saveAllSettings,
        adjustPoints,
        shiftMonth,
        resetDemoData,
        dialerStart,
        dialerEnd,
        dialerSaveResult,
        dialerTogglePause,
        setDialerMode,
        dialerRevisePrompt,
        exportStatsExcel: () => {
            const headers = ['통화일시', '지사', '캠페인', '담당자', '구분', '발신방식', '고객명', '전화번호', '결과코드', '결과명', '통화초', '2차담당', '2차상태'];
            const rows = state.calls.map(c => [c.calledAt, c.branch, c.campaignName, c.agent, c.stage, c.dialType, c.customerName, c.phone, c.resultCode, c.resultLabel, c.durationSec, c.secondOwner, c.secondStatus]);
            exportRowsExcel('데이텀투콜_통계집계', '통계확인', headers, rows);
        },
        exportBlacklistExcel: () => {
            exportRowsExcel('데이텀투콜_블랙리스트', '블랙리스트', ['전화번호', '차단사유', '경로', '등록자', '등록일시'], state.blacklist.map(b => [b.phone, b.reason, b.source, b.regBy, b.regAt]));
        },
        exportLoginLogsExcel: () => {
            exportRowsExcel('데이텀투콜_로그인감사', '로그인기록', ['접속일시', '아이디', '성명', '채널', '단말', '앱버전', 'IP', '결과'], state.loginLogs.map(l => [l.at, l.userId, l.name, l.channel, l.device, l.appVer, l.ip, l.result]));
        }
    };
})(window);
