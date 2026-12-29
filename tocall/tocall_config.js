/* ============================================================================
 * 데이텀투콜(DATUM ToCall) 단일 설정 파일 (`tocall/tocall_config.js`)
 * 추후 독립 도메인/저장소로 분리 시 본 파일 1개만 수정하면 즉시 독립 가동됩니다.
 * - ALLOW_DATUM_SSO: false 전환 시 자체 로그인 게이트(tocall_* 세션 전용) 즉시 작동
 * ============================================================================ */
(function (global) {
    'use strict';

    global.TOCALL_CONFIG = Object.freeze({
        BRAND_NAME: '데이텀투콜',
        BRAND_MARK: 'DATUM',
        COMPANY_NAME: '(주)해송홀딩스',
        TOCALL_GAS_URL: 'https://script.google.com/macros/s/AKfycbx74G7srQx7iqTC6PsrU6fFoEsAqPxrAxS8_YAXKAkiQ_i7j5DfhuWtOYE9W9FgbVupFg/exec',
        ALLOW_DATUM_SSO: true,
        STORAGE_PREFIX: 'tocall_',
        APK_VERSION: '1.0.1',
        APK_FILENAME: 'datum-tocall-1.0.1.apk',
        PARENT_PORTAL_URL: '../index.html'
    });
})(window);
