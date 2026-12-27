// ==UserScript==
// @name         YouTube Auto Skip (iPad Safari)
// @namespace    pickle.youtube.auto-skip
// @version      1.2.0
// @description  동영상 창 안의 광고가 시작되면 즉시 끝으로 점프(안 되면 16배속·임시 음소거)로 0.1초 만에 넘기고, 스킵 버튼이 뜨면 자동으로 눌러 이어 보는 아이패드 Safari용 스크립트
// @match        https://www.youtube.com/*
// @match        https://m.youtube.com/*
// @run-at       document-idle
// @grant        none
// @noframes
// ==/UserScript==

/*!
 * YouTube Auto Skip (iPad Safari) — youtube-auto-skip-safari.user.js  v1.2.0
 *
 * 아이패드 Safari의 무료 'Userscripts' 앱에서 실행하는 단독 사용자 스크립트입니다.
 * (브라우저 확장 프로그램 전용 API 없이 일반 웹 API만 사용합니다.)
 *
 * - 동영상 창(#movie_player / .html5-video-player) 안에 재생되는 프리롤·미드롤 광고만 다룹니다.
 *   동영상 창 밖의 페이지 광고·주변 영역은 절대 건드리지 않습니다.
 * - [v1.2.0] 광고가 재생 중이고 길이를 알 수 있으면(duration > 0.2초) 곧바로 광고 끝 0.01초 전으로
 *   점프(video.currentTime = duration - 0.01)를 시도해 약 0.1초 만에 광고를 끝냅니다.
 *   점프는 광고 세션(currentSrc)당 최대 2회, 최소 150ms 간격, 남은 시간이 0.25초보다 클 때만 시도하고,
 *   YouTube가 되돌리면 더 반복하지 않고 16배속·임시 음소거로 마무리합니다.
 * - [v1.2.0] <video>의 loadedmetadata · playing 이벤트를 구독해 광고가 로드되는 즉시 확인하고,
 *   광고 재생 중 폴링 간격을 150ms로 줄였습니다. (평소 폴링은 1000ms 유지 — 배터리 절약)
 * - [v1.1.0] 광고가 재생 중(!video.paused)이면 video.muted = true, video.playbackRate = 16
 *   (WebKit이 거부하면 8 → 4)으로 광고를 빠르게 넘깁니다.
 *   광고 도중 YouTube가 배속·음소거를 되돌려도 매 확인(MutationObserver + 150ms 폴링)마다 다시 고정합니다.
 *   사용자가 광고 전에 보고 있던 배속·음소거 상태는 광고 세션당 한 번만 저장하고,
 *   광고가 끝나거나 페이지를 떠나면(SPA 이동 · pagehide · beforeunload) 즉시 복원합니다.
 *   (저장해 둔 사용자 상태를 우리가 건 16 / true 로 덮어쓰지 않습니다.)
 * - 필수 시청 시간이 끝나 '건너뛰기' 버튼이 실제로 누를 수 있는 상태가 되면
 *   (MutationObserver + 150ms 폴링) 자동으로 누릅니다.
 *   "5초 후 건너뛰기", "Skip in 5" 같은 카운트다운 표시가 남아 있는 버튼은 절대 누르지 않습니다.
 * - 영상이 일시정지 중(video.paused)일 때는 자동으로 누르지 않고, 배속·음소거도 건드리지 않습니다.
 * - 광고 하나당 최대 3회까지만 시도합니다.
 *     1차: 스킵 버튼에 focus → 포인터/마우스/터치 이벤트 → click()
 *     2차: 버튼을 다시 찾아 같은 sequence 재시도 (또는 구분되는 가까운 상위 <button>)
 *     3차: (카운트다운이 아닌) 스킵 버튼이 보이는 = 필수 시청이 끝난 상태에서만
 *          video.currentTime = video.duration 으로 광고 끝까지 넘기기
 * - 시도 후 250 / 600 / 1000ms 시점에 실제로 광고가 끝났는지(!isAdShowing()) 또는
 *   스킵 버튼이 사라졌는지 확인하고, '확인된 경우에만' 스킵 횟수와 콘솔 한 줄을 남깁니다.
 * - 시도 도중 재생 중이던 광고가 실수로 일시정지되면 즉시 video.play()로 재생을 되돌립니다.
 * - 화면에 덮는 팝업·배지·토스트는 만들지 않습니다. (아이패드 영상 화면과 터치 영역을 가리지 않음)
 * - SPA 이동(yt-navigate-finish / popstate / hashchange / 주소 변경)과 광고 currentSrc 변경 시
 *   시도 횟수를 깨끗하게 초기화합니다.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 설정 상수
  // ---------------------------------------------------------------------------
  const DEBUG = false;                       // true로 바꾸면 Safari 웹 인스펙터 콘솔에 자세한 진행 로그

  // 스킵 버튼 선택자 — 반드시 동영상 창 안에서만 찾습니다.
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-slot button',
    'button[id^="skip-button"]',
    'button.ytp-skip-ad-button__text'
  ];

  // 보조 fallback: 버튼 문구가 아래의 짧은 '스킵' 문구와 '정확히' 같을 때만 인정합니다.
  // ('skip' 부분 문자열 검색이 아니므로 'skip navigation' 같은 버튼은 절대 잡지 않습니다.)
  const EXACT_SKIP_PHRASES = Object.create(null);
  ['skip', 'skip ad', 'skip ads', 'skip advertisement', '건너뛰기', '광고 건너뛰기'].forEach((phrase) => {
    EXACT_SKIP_PHRASES[phrase] = true;
  });

  const VERIFY_DELAYS_MS = [250, 600, 1000]; // 시도 후 실제 반영을 확인하는 시점
  const CLICK_COOLDOWN_MS = 1500;            // 시도와 시도 사이 최소 간격
  const MAX_ATTEMPTS = 3;                    // 광고 하나당 최대 시도 횟수
  const MIN_CHECK_GAP_MS = 100;              // DOM 변화가 몰려도 최대 10회/초만 확인
  const AD_POLL_MS = 150;                    // 광고 재생 중 폴링 간격
  const IDLE_POLL_MS = 1000;                 // 평소 폴링 간격 (광고가 없을 때는 배터리를 아낌)
  const PLAYER_PROBE_MS = 400;               // 페이지 변화 중 플레이어 교체를 살피는 간격

  // 광고 빠른 넘기기: 광고 재생 중에는 16배속으로 돌리고(WebKit이 거부하면 8 → 4) 임시 음소거합니다.
  const AD_FAST_FORWARD_RATES = [16, 8, 4];
  const USER_RATE_MAX = 8;                   // 사용자 배속으로 인정하는 범위: 0 < playbackRate < 8

  // 광고 즉시 넘기기: 광고 끝 0.01초 전으로 currentTime을 옮겨 광고를 곧바로 끝냅니다.
  const INSTANT_JUMP_MAX = 2;                // 광고 세션(currentSrc)당 최대 점프 시도 횟수
  const INSTANT_JUMP_SPACING_MS = 150;       // 점프 시도 사이 최소 간격
  const INSTANT_JUMP_END_GUARD_S = 0.01;     // 광고 끝에서 떨어뜨리는 거리(초)
  const INSTANT_JUMP_MIN_REMAIN_S = 0.25;    // 남은 시간이 이보다 짧으면 이미 끝에 가까워 점프하지 않음
  const INSTANT_JUMP_MIN_DURATION_S = 0.2;   // 이보다 짧은 duration은 광고 길이로 보지 않음

  // ---------------------------------------------------------------------------
  // 상태
  // ---------------------------------------------------------------------------
  // 광고 · 시도 상태
  let adShowing = false;
  let adSessionSeq = 0;               // 광고 시작(false→true)마다 증가
  let adSignature = '';               // 현재 광고 식별자 (세션 + video.currentSrc)
  let adAttemptCount = 0;             // 현재 광고에서 시도한 횟수
  let adCompletedForSignature = false; // 이 광고는 이미 스킵 성공으로 확인됨
  let firstAttemptTarget = null;      // 1차 시도 대상
  let lastAttemptAt = 0;
  let instantJumpAttempts = 0;        // 현재 광고에서 시도한 즉시 점프 횟수 (최대 INSTANT_JUMP_MAX)
  let lastInstantJumpAt = 0;          // 마지막 즉시 점프 시각 (최소 간격 확인용)

  // 광고 빠른 넘기기(16배속 + 임시 음소거) 상태
  // savedUserPlayback: { playbackRate, muted, fastRate } — 광고 세션당 한 번만 저장하고, 광고가 끝나면 복원한 뒤 비웁니다.
  // fastRate는 실제로 적용된 배속(16 → 8 → 4 순 fallback).
  let savedUserPlayback = null;
  // lastUserPlayback: { playbackRate } — 광고가 아닐 때 마지막으로 본 사용자 배속.
  // (광고가 시작되자마자 YouTube가 1배속으로 되돌려도 광고 전 배속을 지키기 위한 보조 기억)
  let lastUserPlayback = null;

  // 반영 확인 대기
  let pendingVerify = null;           // { token, button, attemptNo, isSeek, wasPlaying, pauseRecovered, timers }
  let verifySeq = 0;

  // 타이머 · 옵저버
  let tickTimer = null;
  let checkQueued = false;
  let lastCheckAt = 0;
  let lastHref = '';
  let lastPlayerProbe = 0;
  let playerObserver = null;
  let adSubtreeObserver = null;
  let observedPlayer = null;
  let observedVideo = null;           // loadedmetadata · playing 이벤트를 붙인 <video>
  let videoEventsBound = false;
  let bodyObserver = null;
  let started = false;

  // 실제로 스킵이 확인된 경우에만 올라가는 누적 횟수 (화면 표시 없이 콘솔 한 줄)
  const stats = { total: 0, lastAt: 0 };

  function now() {
    return Date.now();
  }

  function debugLog(message) {
    if (!DEBUG) return;
    try { console.info('[YouTube Auto Skip] ' + message); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------------------
  // 플레이어 · 광고 감지
  // ---------------------------------------------------------------------------
  // 동영상 창 요소를 찾습니다.
  //   PC(youtube.com):      #movie_player.html5-video-player
  //   모바일(m.youtube.com): ytm-watch > #player-container-id > ... > #movie_player.html5-video-player
  // 모바일에서는 플레이어가 ytm-watch / #player-container-id 래퍼 안에 들어 있으므로
  // 래퍼 안쪽의 실제 플레이어 요소를 찾고, #movie_player 가 아직 없을 때만
  // 래퍼 안의 .html5-video-player 로 대체합니다.
  function getPlayer() {
    const movie = document.querySelector('#movie_player');
    if (movie) return movie;
    const wrapped = document.querySelector('ytm-watch #player-container-id .html5-video-player') ||
      document.querySelector('#player-container-id .html5-video-player') ||
      document.querySelector('ytm-watch .html5-video-player');
    if (wrapped) return wrapped;
    return document.querySelector('.html5-video-player');
  }

  // 동영상 창(#movie_player / .html5-video-player) 안에 광고가 재생 중인지 확인합니다.
  // 플레이어 컨테이너의 ad-showing / ad-interrupting 클래스만 봅니다.
  function isAdShowing() {
    const player = getPlayer();
    if (!player || !player.classList) return false;
    return player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');
  }

  function getPlayerVideo() {
    const player = getPlayer();
    if (!player) return null;
    try { return player.querySelector('video'); } catch (e) { return null; }
  }

  function getAdSignature() {
    const video = getPlayerVideo();
    const src = video ? String(video.currentSrc || video.src || '') : '';
    return adSessionSeq + '|' + src;
  }

  // ---------------------------------------------------------------------------
  // 버튼 감지 (표시 여부 · 카운트다운 · 문구)
  // ---------------------------------------------------------------------------
  // 엄격한 표시 여부 확인:
  // - 자체 상태(isConnected, disabled, aria-disabled, hidden) + checkVisibility(지원 시)
  // - 실제 크기(>= 10px)와 pointer-events
  // - 동영상 창 컨테이너까지의 조상에 숨김(display/visibility/opacity/aria-hidden/hidden)이 없는지
  function isElementClickable(el) {
    if (!el || !el.isConnected) return false;
    if (el.disabled) return false;
    if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return false;
    if (el.hidden) return false;

    if (typeof el.checkVisibility === 'function') {
      let visible = true;
      try {
        visible = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      } catch (e) {
        try { visible = el.checkVisibility(); } catch (e2) { visible = true; }
      }
      if (visible === false) return false;
    }

    let rect = null;
    try { rect = el.getBoundingClientRect(); } catch (e) { rect = null; }
    if (!rect || rect.width < 10 || rect.height < 10) return false;

    let style = null;
    try { style = window.getComputedStyle(el); } catch (e) { style = null; }
    if (style && style.pointerEvents === 'none') return false;

    // 조상(동영상 창 컨테이너 포함)까지 숨김 여부를 확인합니다.
    const container = (el.closest && el.closest('#movie_player, .html5-video-player')) || getPlayer();
    let cur = el;
    let guard = 0;
    while (cur && cur.nodeType === 1 && guard < 200) {
      guard += 1;
      if (cur.hidden) return false;
      if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') return false;
      let cs = null;
      try { cs = window.getComputedStyle(cur); } catch (e) { cs = null; }
      if (cs) {
        if (cs.display === 'none') return false;
        if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
        const opacity = parseFloat(cs.opacity);
        if (!isNaN(opacity) && opacity === 0) return false;
      }
      if (cur === container) break;
      cur = cur.parentElement;
    }
    return true;
  }

  // "5초 후 건너뛰기", "Skip in 5" 같은 카운트다운 표시가 남아 있으면
  // 아직 필수 시청 시간이 끝나지 않은 것이므로 절대 누르지 않습니다.
  function looksLikeCountdown(button) {
    if (!button) return true;
    let raw = '';
    try {
      raw = ((button.getAttribute && button.getAttribute('aria-label')) || '') + ' ' + (button.textContent || '');
    } catch (e) {
      return true;
    }
    raw = String(raw).replace(/\s+/g, ' ').trim();
    if (!raw) return false;
    if (/\d+\s*초/.test(raw)) return true;
    if (/\d+\s*(s|sec|secs|second|seconds)\b/i.test(raw)) return true;
    if (/(in|after)\s*\d+/i.test(raw)) return true;
    if (/skip\s*\d+/i.test(raw)) return true;
    if (/건너뛰기?\s*\d+/.test(raw)) return true;
    if (/^\d+\s*(초|s|sec)?$/.test(raw)) return true;
    return false;
  }

  // 버튼 문구를 정규화합니다. (공백 정리 + 소문자 + 끝 문장부호 제거)
  function normalizeLabel(value) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
      .replace(/[\s.!?…·,:;'"“”‘’]+$/g, '');
  }

  // 동영상 창 안의 버튼이 짧은 '스킵' 문구와 '정확히' 일치하는지 확인합니다.
  // 넓은 부분 문자열 'skip' 매칭은 쓰지 않습니다. (예: "skip navigation" 오매칭 방지)
  function isAdSkipPhrase(button) {
    if (!button || !button.getAttribute) return false;
    const labels = [];
    const aria = button.getAttribute('aria-label');
    if (aria) labels.push(aria);
    const title = button.getAttribute('title');
    if (title) labels.push(title);
    const text = button.textContent;
    if (text) labels.push(text);
    for (let i = 0; i < labels.length; i++) {
      const norm = normalizeLabel(labels[i]);
      if (!norm) continue;
      if (EXACT_SKIP_PHRASES[norm] === true) return true;
    }
    return false;
  }

  // 동영상 창(#movie_player / .html5-video-player) 안에서만 스킵 버튼을 찾습니다.
  // 페이지의 다른 영역은 탐색하지 않습니다.
  // excludeEl을 주면 그 버튼은 제외하고 다른 후보를 찾습니다.
  function findSkipButton(excludeEl) {
    const container = getPlayer();
    if (!container) return null;

    for (let i = 0; i < SKIP_SELECTORS.length; i++) {
      let nodes;
      try { nodes = container.querySelectorAll(SKIP_SELECTORS[i]); } catch (e) { continue; }
      for (let j = 0; j < nodes.length; j++) {
        const node = nodes[j];
        const button = (node.closest && node.closest('button')) || node;
        if (button === excludeEl) continue;
        if (isElementClickable(button) && !looksLikeCountdown(button)) return button;
      }
    }

    // 엄격한 fallback: 플레이어 내부의 보이는 button/[role=button] 중
    // 짧은 '스킵' 문구와 정확히 일치하는 버튼만.
    let buttons;
    try { buttons = container.querySelectorAll('button, [role="button"]'); } catch (e) { buttons = []; }
    for (let i = 0; i < buttons.length; i++) {
      const button = buttons[i];
      if (button === excludeEl) continue;
      if (!isAdSkipPhrase(button)) continue;
      if (isElementClickable(button) && !looksLikeCountdown(button)) return button;
    }
    return null;
  }

  function describeTarget(el) {
    if (!el) return '알 수 없음';
    let out = String(el.tagName || 'element').toLowerCase();
    if (el.id) out += '#' + el.id;
    let cls = '';
    try {
      cls = typeof el.className === 'string' ? el.className : (el.getAttribute ? (el.getAttribute('class') || '') : '');
    } catch (e) { cls = ''; }
    const first = String(cls).split(/\s+/).filter(Boolean)[0];
    if (first) out += '.' + first;
    return out;
  }

  // ---------------------------------------------------------------------------
  // 클릭 · 터치 이벤트 시퀀스 (좌표 기반)
  // ---------------------------------------------------------------------------
  // 아이패드처럼 터치 중심 기기인지 판별합니다. (PointerEvent의 pointerType 선택용)
  function prefersTouchPointer() {
    try {
      if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) return true;
      return (navigator.maxTouchPoints || 0) > 0;
    } catch (e) {
      return false;
    }
  }

  // touchstart/touchend용 Touch 객체 (생성자를 지원하지 않으면 null)
  function createTouchPoint(x, y, target) {
    try {
      if (typeof Touch === 'function') {
        return new Touch({
          identifier: 1,
          target: target,
          clientX: x,
          clientY: y,
          screenX: x,
          screenY: y,
          pageX: x + (window.scrollX || 0),
          pageY: y + (window.scrollY || 0),
          radiusX: 12,
          radiusY: 12,
          rotationAngle: 0,
          force: 1
        });
      }
    } catch (e) { /* 지원하지 않는 브라우저는 건너뜀 */ }
    return null;
  }

  // touchstart -> touchend 를 try/catch 로 감싸 안전하게 보냅니다.
  function dispatchTouchPair(el, x, y) {
    try {
      if (typeof TouchEvent !== 'function' || typeof Touch !== 'function') return;
      const touchStart = createTouchPoint(x, y, el);
      const touchEnd = createTouchPoint(x, y, el);
      if (!touchStart || !touchEnd) return;
      try {
        el.dispatchEvent(new TouchEvent('touchstart', {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          touches: [touchStart],
          targetTouches: [touchStart],
          changedTouches: [touchStart]
        }));
      } catch (e) { /* ignore */ }
      try {
        el.dispatchEvent(new TouchEvent('touchend', {
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
          touches: [],
          targetTouches: [],
          changedTouches: [touchEnd]
        }));
      } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  // focus → pointerover/enter → mouseover/enter → (touch) → pointerdown/up → mousedown/up → click()
  function dispatchRealisticClick(el) {
    if (!el) return false;

    let rect = null;
    try { rect = el.getBoundingClientRect(); } catch (e) { rect = null; }
    const x = rect ? Math.round(rect.left + rect.width / 2) : 0;
    const y = rect ? Math.round(rect.top + rect.height / 2) : 0;

    try {
      if (typeof el.focus === 'function') el.focus({ preventScroll: true });
    } catch (e) { /* ignore */ }

    const base = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      button: 0
    };
    const pointerType = prefersTouchPointer() ? 'touch' : 'mouse';
    const pointerBase = Object.assign({}, base, {
      pointerId: 1,
      pointerType: pointerType,
      isPrimary: true,
      width: 1,
      height: 1
    });
    const PointerCtor = typeof PointerEvent === 'function' ? PointerEvent : (typeof MouseEvent === 'function' ? MouseEvent : null);
    const MouseCtor = typeof MouseEvent === 'function' ? MouseEvent : null;

    const fire = (type, ctor, init) => {
      try {
        if (ctor) el.dispatchEvent(new ctor(type, init));
      } catch (e) { /* ignore */ }
    };

    fire('pointerover', PointerCtor, pointerBase);
    fire('pointerenter', PointerCtor, pointerBase);
    fire('mouseover', MouseCtor, base);
    fire('mouseenter', MouseCtor, base);

    fire('pointerdown', PointerCtor, Object.assign({}, pointerBase, { buttons: 1, pressure: 0.5 }));
    dispatchTouchPair(el, x, y); // touchstart / touchend (내부에서 try/catch)
    fire('mousedown', MouseCtor, Object.assign({}, base, { buttons: 1, detail: 1 }));

    fire('pointerup', PointerCtor, Object.assign({}, pointerBase, { buttons: 0, pressure: 0 }));
    fire('mouseup', MouseCtor, Object.assign({}, base, { buttons: 0, detail: 1 }));

    let clicked = false;
    try {
      el.click();
      clicked = true;
    } catch (e) {
      clicked = false;
    }
    // el.click() 뒤에는 click 이벤트를 중복으로 보내지 않습니다.
    return clicked;
  }

  // ---------------------------------------------------------------------------
  // 반영 확인 · 성공/실패 판정
  // ---------------------------------------------------------------------------
  function clearVerifyTimers(v) {
    if (!v || !v.timers) return;
    for (let i = 0; i < v.timers.length; i++) {
      clearTimeout(v.timers[i]);
    }
    v.timers = [];
  }

  function cancelPendingVerify() {
    if (!pendingVerify) return;
    clearVerifyTimers(pendingVerify);
    pendingVerify = null;
  }

  // ★ 스킵 횟수 · 콘솔 한 줄은 실제로 광고가 넘어갔음이 확인된 바로 이 성공 분기에서만 남깁니다.
  function resolveVerifySuccess(v, detail) {
    if (!v || pendingVerify !== v) return;
    clearVerifyTimers(v);
    pendingVerify = null;
    adCompletedForSignature = true;
    stats.total += 1;
    stats.lastAt = now();
    try {
      console.info('[YouTube Auto Skip] 광고 스킵 확인됨 (' + detail + ') · 누적 ' + stats.total + '회');
    } catch (e) { /* ignore */ }
    debugLog('시도 ' + v.attemptNo + '/' + MAX_ATTEMPTS + ' 성공 · ' + detail);
  }

  function resolveVerifyFailure(v) {
    if (!v || pendingVerify !== v) return;
    clearVerifyTimers(v);
    pendingVerify = null;
    debugLog('시도 ' + v.attemptNo + '/' + MAX_ATTEMPTS + ' 반영 안 됨' +
      (v.pauseRecovered ? ' · 영상 재생을 다시 시작함' : ''));
  }

  // 자가 복구: 시도 직전 재생 중이던 광고가 실수로 일시정지됐다면 즉시 재생을 재개합니다.
  function recoverPausedVideo(v) {
    if (!v || !v.wasPlaying) return false;
    if (!isAdShowing()) return false;
    const video = getPlayerVideo();
    if (!video || !video.paused) return false;
    try {
      const playing = video.play();
      if (playing && typeof playing.catch === 'function') playing.catch(() => {});
    } catch (e) { /* ignore */ }
    v.pauseRecovered = true;
    debugLog('일시정지된 영상 재생을 다시 시작');
    return true;
  }

  // 확인 시점(250/600/1000ms)마다 호출됩니다.
  // 성공: !isAdShowing() 이거나, 직전에 누른 스킵 버튼이 더 이상 보이지/클릭 가능하지 않음.
  // (보조 seek 시도는 !isAdShowing() 만 성공으로 봅니다.)
  function evaluatePendingVerification(forceFinal) {
    const v = pendingVerify;
    if (!v) return;
    recoverPausedVideo(v);
    const adOn = isAdShowing();
    const buttonGone = v.isSeek ? false : !isElementClickable(v.button);
    if (!adOn) {
      resolveVerifySuccess(v, '광고 종료 확인');
      return;
    }
    if (buttonGone) {
      resolveVerifySuccess(v, '스킵 버튼 사라짐');
      return;
    }
    if (forceFinal) resolveVerifyFailure(v);
  }

  function beginVerification(opts) {
    cancelPendingVerify();
    const token = ++verifySeq;
    const v = {
      token: token,
      button: opts.button || null,
      attemptNo: opts.attemptNo,
      isSeek: opts.isSeek === true,
      wasPlaying: opts.wasPlaying === true,
      pauseRecovered: false,
      timers: []
    };
    pendingVerify = v;
    for (let i = 0; i < VERIFY_DELAYS_MS.length; i++) {
      const delay = VERIFY_DELAYS_MS[i];
      const isFinal = i === VERIFY_DELAYS_MS.length - 1;
      const timer = setTimeout(() => {
        if (!pendingVerify || pendingVerify.token !== token) return;
        evaluatePendingVerification(isFinal);
      }, delay);
      v.timers.push(timer);
    }
  }

  // ---------------------------------------------------------------------------
  // 자동 스킵 시도 (1차 클릭 → 2차 재시도 → 3차 보조 seek)
  // ---------------------------------------------------------------------------
  function resetAdAttemptState() {
    adAttemptCount = 0;
    adCompletedForSignature = false;
    firstAttemptTarget = null;
    lastAttemptAt = 0;
    instantJumpAttempts = 0;
    lastInstantJumpAt = 0;
  }

  function attemptClick(button, attemptNo) {
    if (!button) return false;
    const video = getPlayerVideo();
    const wasPlaying = Boolean(video && !video.paused);
    const targetLabel = describeTarget(button);

    let clicked = false;
    try {
      clicked = dispatchRealisticClick(button);
    } catch (e) {
      clicked = false;
    }

    adAttemptCount = attemptNo;
    lastAttemptAt = now();

    if (!clicked) {
      debugLog('시도 ' + attemptNo + '/' + MAX_ATTEMPTS + ' · 클릭 실행 실패 (' + targetLabel + ')');
      return false;
    }

    debugLog('시도 ' + attemptNo + '/' + MAX_ATTEMPTS + ' · 클릭 (' + targetLabel + ')');
    beginVerification({
      button: button,
      attemptNo: attemptNo,
      isSeek: false,
      wasPlaying: wasPlaying
    });
    return true;
  }

  function performSeekFallback(video, button, attemptNo) {
    if (!video) return false;
    let wasPlaying = false;
    try { wasPlaying = !video.paused; } catch (e) { wasPlaying = false; }
    try {
      video.currentTime = video.duration;
    } catch (e) {
      adAttemptCount = attemptNo;
      lastAttemptAt = now();
      debugLog('시도 ' + attemptNo + '/' + MAX_ATTEMPTS + ' · 광고 끝으로 넘기기 실패');
      return false;
    }
    adAttemptCount = attemptNo;
    lastAttemptAt = now();
    debugLog('시도 ' + attemptNo + '/' + MAX_ATTEMPTS + ' · 광고 끝으로 넘기기(보조 seek)');
    beginVerification({
      button: button || null,
      attemptNo: attemptNo,
      isSeek: true,
      wasPlaying: wasPlaying
    });
    return true;
  }

  // 2차 시도 대상: 다시 찾은 스킵 버튼(1차 대상과 다르면) → 구분되는 가까운 상위 <button> →
  //               다시 찾은 버튼(같아도 재시도) → 1차 대상(아직 보이면)
  function pickSecondAttemptTarget(firstTarget) {
    const container = getPlayer();
    if (!container) return null;

    let fresh = null;
    try { fresh = findSkipButton(); } catch (e) { fresh = null; }
    if (fresh && fresh !== firstTarget) return fresh;

    if (firstTarget && firstTarget.isConnected) {
      let up = firstTarget.parentElement;
      while (up && up !== container) {
        if (up.tagName === 'BUTTON' && up !== firstTarget) {
          if (isElementClickable(up) && !looksLikeCountdown(up)) return up;
          break;
        }
        up = up.parentElement;
      }
    }

    if (fresh) return fresh;
    if (firstTarget && firstTarget.isConnected && isElementClickable(firstTarget) && !looksLikeCountdown(firstTarget)) {
      return firstTarget;
    }
    return null;
  }

  function tryAutoSkip() {
    if (!adShowing) return;
    if (adCompletedForSignature) return;
    if (pendingVerify) return;
    if (adAttemptCount >= MAX_ATTEMPTS) return;

    const video = getPlayerVideo();
    if (!video) return;
    // 영상이 일시정지 중이면 자동으로 누르지 않습니다.
    if (video.paused) return;
    if (now() - lastAttemptAt < CLICK_COOLDOWN_MS) return;

    const attemptNo = adAttemptCount + 1;

    if (attemptNo >= MAX_ATTEMPTS) {
      // 3차: 필수 시청 시간이 끝나 (카운트다운이 아닌) 스킵 버튼이 보이는 상태에서만 보조 seek
      const button = findSkipButton();
      if (!button) return;
      if (!Number.isFinite(video.duration) || !(video.duration > 0)) {
        adAttemptCount = MAX_ATTEMPTS;
        debugLog('3차 보조 넘기기를 건너뜀 · 광고 길이를 알 수 없음');
        return;
      }
      performSeekFallback(video, button, attemptNo);
      return;
    }

    let target = null;
    if (attemptNo === 1) {
      target = findSkipButton();
      if (!target) return;
      firstAttemptTarget = target;
    } else {
      target = pickSecondAttemptTarget(firstAttemptTarget);
      if (!target) return;
    }
    attemptClick(target, attemptNo);
  }

  // ---------------------------------------------------------------------------
  // 광고 빠른 넘기기 (16배속 + 임시 음소거)
  // ---------------------------------------------------------------------------
  function readPlaybackRate(video, fallback) {
    try {
      const r = Number(video.playbackRate);
      if (isFinite(r) && r > 0) return r;
    } catch (e) { /* ignore */ }
    return fallback;
  }

  function readMuted(video, fallback) {
    try { return Boolean(video.muted); } catch (e) { return fallback; }
  }

  // 광고가 아닐 때의 사용자 배속을 기억해 둡니다. (일반 배속 범위 0 < r < 8 만 신뢰)
  function rememberUserPlayback() {
    if (adShowing || savedUserPlayback) return;
    const video = getPlayerVideo();
    if (!video) return;
    const rate = readPlaybackRate(video, 0);
    if (!(rate > 0 && rate < USER_RATE_MAX)) return;
    lastUserPlayback = { playbackRate: rate };
  }

  // 광고 세션당 딱 한 번만 사용자 상태를 저장합니다.
  // 이미 저장돼 있으면 절대 덮어쓰지 않으므로(우리가 건 16 / true 가 저장 값을 오염시키지 않음),
  // 광고가 연달아 와도 원래 사용자 값이 유지됩니다.
  function captureUserPlayback(video) {
    if (savedUserPlayback) return;
    const liveRate = readPlaybackRate(video, 1);
    const liveMuted = readMuted(video, false);
    let rate = liveRate;
    // 광고가 시작되자마자 YouTube가 배속을 1로 되돌린 경우에는 광고 직전에 보던 사용자 배속을 지킵니다.
    if (lastUserPlayback && liveRate === 1 && lastUserPlayback.playbackRate !== 1) {
      rate = lastUserPlayback.playbackRate;
    }
    savedUserPlayback = { playbackRate: rate, muted: liveMuted, fastRate: null };
    debugLog('광고 전 사용자 재생 상태 저장 · playbackRate=' + rate + ' muted=' + liveMuted);
  }

  // 16 → 8 → 4 순서로 시도해서 실제로 적용되는 배속을 찾습니다.
  // (WebKit이 범위 밖 배속에 throw 하는 경우 대비 — try/catch로 감쌉니다.)
  function selectFastRate(video) {
    for (let i = 0; i < AD_FAST_FORWARD_RATES.length; i++) {
      const rate = AD_FAST_FORWARD_RATES[i];
      try {
        video.playbackRate = rate;
        const applied = readPlaybackRate(video, 0);
        if (applied > 1) return applied;
      } catch (e) { /* 지원하지 않는 배속이면 다음 후보로 */ }
    }
    return null;
  }

  // 광고를 곧바로 끝으로 점프합니다. (v1.2.0)
  // - 광고 세션(currentSrc)당 최대 INSTANT_JUMP_MAX(2)회, 최소 150ms 간격으로만 시도합니다.
  // - 이미 끝에 충분히 가까우면(남은 시간 <= 0.25초) 점프하지 않습니다.
  // - YouTube가 currentTime을 되돌리면 더 반복하지 않고 16배속·임시 음소거로 마무리합니다.
  function tryInstantAdJump(video) {
    if (!adShowing || !video) return false;
    if (video.paused) return false;
    if (instantJumpAttempts >= INSTANT_JUMP_MAX) return false;

    let duration = NaN;
    let currentTime = NaN;
    try {
      duration = Number(video.duration);
      currentTime = Number(video.currentTime);
    } catch (e) {
      return false;
    }
    if (!Number.isFinite(duration) || !(duration > INSTANT_JUMP_MIN_DURATION_S)) return false;
    if (!Number.isFinite(currentTime)) return false;
    if (currentTime >= duration - INSTANT_JUMP_MIN_REMAIN_S) return false;

    const t = now();
    if (lastInstantJumpAt && t - lastInstantJumpAt < INSTANT_JUMP_SPACING_MS) return false;

    instantJumpAttempts += 1;
    lastInstantJumpAt = t;
    const target = Math.max(0, duration - INSTANT_JUMP_END_GUARD_S);
    try {
      video.currentTime = target;
      debugLog('광고 즉시 넘기기 시도 ' + instantJumpAttempts + '/' + INSTANT_JUMP_MAX +
        ' · currentTime=' + target);
      return true;
    } catch (e) {
      debugLog('광고 즉시 넘기기 실패 · 16배속·임시 음소거로 마무리');
      return false;
    }
  }

  // 광고가 재생 중(!video.paused)일 때만 호출됩니다.
  // 16배속 + 임시 음소거를 적용하고, 매 확인마다(setTimeout 150ms 폴링 · MutationObserver) 다시 고정합니다.
  // 그다음 광고 끝으로 즉시 점프를 시도합니다. (v1.2.0)
  function maintainAdFastForward() {
    if (!adShowing) return;
    const video = getPlayerVideo();
    if (!video) return;
    if (video.paused) return; // 일시정지 중에는 배속·음소거를 건드리지 않음

    captureUserPlayback(video);

    // 음소거: 광고 재생 중에만 true, 광고가 끝나면 저장해 둔 사용자 값으로 복원합니다.
    try {
      if (!video.muted) video.muted = true;
    } catch (e) { /* ignore */ }

    const saved = savedUserPlayback;
    if (!saved) return;

    if (saved.fastRate == null) {
      const applied = selectFastRate(video);
      if (applied != null) {
        saved.fastRate = applied;
        debugLog('광고 빠른 넘기기 시작 · playbackRate=' + applied + ' · muted=true');
      } else {
        debugLog('이 브라우저에서 빠른 배속을 적용할 수 없음 · 음소거만 유지');
      }
      tryInstantAdJump(video);
      return;
    }

    // YouTube가 광고 도중 배속을 되돌리면(예: 1) 다시 고정합니다.
    const cur = readPlaybackRate(video, 0);
    if (Math.abs(cur - saved.fastRate) > 0.001) {
      try {
        video.playbackRate = saved.fastRate;
        debugLog('배속이 되돌려져 다시 고정 · playbackRate=' + saved.fastRate);
      } catch (e) {
        const applied = selectFastRate(video);
        if (applied != null) saved.fastRate = applied;
      }
    }

    tryInstantAdJump(video);
  }

  // 광고가 끝나거나 페이지를 떠날 때 사용자 배속·음소거를 즉시 복원하고 저장 상태를 비웁니다.
  function restoreAdPlayback(reason) {
    const saved = savedUserPlayback;
    if (!saved) return false;
    savedUserPlayback = null;
    const video = getPlayerVideo();
    if (!video) {
      debugLog('광고 종료 · 플레이어 영상이 없어 저장 상태를 비움' + (reason ? ' (' + reason + ')' : ''));
      return false;
    }
    let rateRestored = false;
    try {
      if (Math.abs(readPlaybackRate(video, saved.playbackRate) - saved.playbackRate) > 0.001) {
        video.playbackRate = saved.playbackRate;
      }
      rateRestored = true;
    } catch (e) {
      debugLog('복원 실패 · playbackRate=' + saved.playbackRate);
    }
    try {
      if (readMuted(video, saved.muted) !== saved.muted) video.muted = saved.muted;
    } catch (e) {
      debugLog('복원 실패 · muted=' + saved.muted);
    }
    if (rateRestored) lastUserPlayback = { playbackRate: saved.playbackRate };
    debugLog('광고 종료 · 사용자 재생 상태 복원 · playbackRate=' + saved.playbackRate + ' muted=' + saved.muted +
      (reason ? ' (' + reason + ')' : ''));
    return true;
  }

  // ---------------------------------------------------------------------------
  // 광고 상태 동기화
  // ---------------------------------------------------------------------------
  function syncAdSignature() {
    if (!adShowing) return;
    const sig = getAdSignature();
    if (sig === adSignature) return;

    // 광고 도중 다른 광고 클립으로 바뀐 경우 (video.currentSrc 변경)
    if (pendingVerify) {
      const v = pendingVerify;
      evaluatePendingVerification(false); // 광고가 끝났거나 버튼이 사라졌다면 성공 처리
      if (pendingVerify === v) cancelPendingVerify(); // 그 외에는 이전 광고의 확인만 중단 (성공으로 치지 않음)
    }
    adSignature = sig;
    resetAdAttemptState();
    debugLog('광고 신호(currentSrc)가 바뀌어 시도 횟수를 초기화');
  }

  function syncAdState() {
    const next = isAdShowing();
    if (next === adShowing) {
      if (next) syncAdSignature();
      return;
    }

    adShowing = next;
    if (adShowing) {
      // 새 광고 시작
      adSessionSeq += 1;
      adSignature = getAdSignature();
      cancelPendingVerify();
      resetAdAttemptState();
      attachAdSubtreeObserver();
    } else {
      // 광고 종료 — 사용자 배속·음소거를 먼저 즉시 복원합니다.
      restoreAdPlayback('광고 종료');
      // 확인 대기 중이었다면 '광고 종료 확인'으로 성공 처리
      adSignature = '';
      if (pendingVerify) evaluatePendingVerification(true);
      resetAdAttemptState();
      detachAdSubtreeObserver();
    }
    scheduleTick();
  }

  // ---------------------------------------------------------------------------
  // DOM 옵저버 · 폴링
  // ---------------------------------------------------------------------------
  function scheduleTick(delay) {
    if (tickTimer) {
      clearTimeout(tickTimer);
      tickTimer = null;
    }
    const wait = typeof delay === 'number' ? delay : (adShowing ? AD_POLL_MS : IDLE_POLL_MS);
    tickTimer = setTimeout(() => {
      tickTimer = null;
      try {
        runChecks();
      } catch (e) {
        debugLog('확인 중 오류: ' + (e && e.message ? e.message : e));
      }
      scheduleTick();
    }, wait);
  }

  // DOM 변경이 연달아 일어나도 초당 10회 이하로만 확인합니다.
  function queueCheck() {
    if (checkQueued) return;
    checkQueued = true;
    const wait = Math.max(0, MIN_CHECK_GAP_MS - (now() - lastCheckAt));
    setTimeout(() => {
      checkQueued = false;
      lastCheckAt = now();
      try {
        runChecks();
      } catch (e) {
        debugLog('확인 중 오류: ' + (e && e.message ? e.message : e));
      }
    }, wait);
  }

  function attachPlayerObserver() {
    if (!observedPlayer) return;
    playerObserver = new MutationObserver(queueCheck);
    try {
      playerObserver.observe(observedPlayer, { attributes: true, attributeFilter: ['class'] });
    } catch (e) {
      playerObserver = null;
    }
  }

  function ensurePlayerObservers() {
    const player = getPlayer();
    if (player !== observedPlayer || (player && !playerObserver)) {
      if (playerObserver) {
        try { playerObserver.disconnect(); } catch (e) { /* ignore */ }
        playerObserver = null;
      }
      detachAdSubtreeObserver();
      detachVideoListeners(); // 플레이어가 바뀌면 예전 <video>에 붙인 이벤트를 정리합니다.
      observedPlayer = player || null;
      if (player) attachPlayerObserver();
    }
    if (adShowing && !adSubtreeObserver) attachAdSubtreeObserver();
    else if (!adShowing && adSubtreeObserver) detachAdSubtreeObserver();
  }

  // ---------------------------------------------------------------------------
  // <video> 미디어 이벤트 — 광고가 로드되는 즉시 확인 (v1.2.0)
  // ---------------------------------------------------------------------------
  function onVideoMediaEvent() {
    queueCheck();
  }

  function detachVideoListeners() {
    const video = observedVideo;
    const bound = videoEventsBound;
    observedVideo = null;
    videoEventsBound = false;
    if (!video || !bound) return;
    try { video.removeEventListener('loadedmetadata', onVideoMediaEvent, true); } catch (e) { /* ignore */ }
    try { video.removeEventListener('playing', onVideoMediaEvent, true); } catch (e) { /* ignore */ }
  }

  function attachVideoListeners(video) {
    if (observedVideo === video && videoEventsBound) return;
    detachVideoListeners();
    observedVideo = video || null;
    if (!video || typeof video.addEventListener !== 'function') return;
    try {
      video.addEventListener('loadedmetadata', onVideoMediaEvent, true);
      video.addEventListener('playing', onVideoMediaEvent, true);
      videoEventsBound = true;
    } catch (e) {
      videoEventsBound = false;
    }
  }

  // 활성 <video>가 바뀌면 예전 이벤트를 정리하고 새 <video>에 다시 붙입니다.
  function ensureVideoListeners() {
    const video = getPlayerVideo();
    if (video === observedVideo && (videoEventsBound || !video)) return;
    attachVideoListeners(video);
  }

  function attachAdSubtreeObserver() {
    if (adSubtreeObserver) return;
    const player = observedPlayer || getPlayer();
    if (!player) return;
    adSubtreeObserver = new MutationObserver(queueCheck);
    try {
      adSubtreeObserver.observe(player, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'disabled', 'aria-disabled', 'hidden']
      });
    } catch (e) {
      adSubtreeObserver = null;
    }
  }

  function detachAdSubtreeObserver() {
    if (!adSubtreeObserver) return;
    try { adSubtreeObserver.disconnect(); } catch (e) { /* ignore */ }
    adSubtreeObserver = null;
  }

  // 플레이어 요소가 통째로 교체됐을 때(새 동영상 화면 등)를 잡기 위한 가벼운 페이지 옵저버.
  function installBodyObserver() {
    if (bodyObserver || !document.documentElement) return;
    bodyObserver = new MutationObserver(() => {
      const t = now();
      if (t - lastPlayerProbe < PLAYER_PROBE_MS) return;
      lastPlayerProbe = t;
      const player = getPlayer();
      if (player !== observedPlayer) queueCheck();
    });
    try {
      bodyObserver.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      bodyObserver = null;
    }
  }

  // ---------------------------------------------------------------------------
  // 메인 확인 루틴 · SPA 이동
  // ---------------------------------------------------------------------------
  function runChecks() {
    const href = String(location.href || '');
    if (href !== lastHref) {
      lastHref = href;
      handleNavigationReset();
    }
    syncAdState();
    ensurePlayerObservers();
    ensureVideoListeners();
    if (adShowing) {
      maintainAdFastForward();
      tryAutoSkip();
    } else {
      // 안전망: 광고 표시가 사라졌는데 저장 상태가 남아 있으면 즉시 복원
      if (savedUserPlayback) restoreAdPlayback('광고 종료');
      rememberUserPlayback();
    }
  }

  function handleNavigationReset() {
    // 광고 도중 페이지를 이동하면 사용자 배속·음소거를 먼저 복원합니다.
    restoreAdPlayback('페이지 이동');
    cancelPendingVerify();
    resetAdAttemptState();
    adSessionSeq += 1;
    adSignature = '';
    adShowing = false;
    detachAdSubtreeObserver();
    debugLog('페이지 이동 감지 · 상태 초기화');
  }

  // yt-navigate-finish / popstate / hashchange 공통 처리
  function onNavigationEvent() {
    lastHref = String(location.href || '');
    handleNavigationReset();
    runChecks();
    scheduleTick();
  }

  function onVisibilityChange() {
    if (document.hidden) return;
    runChecks();
    scheduleTick();
  }

  // 페이지를 떠날 때(탭 닫기·다른 페이지로 이동) 광고 중이었다면 사용자 상태를 복원합니다.
  function onPageLeave() {
    restoreAdPlayback('페이지 이탈');
  }

  // ---------------------------------------------------------------------------
  // 시작
  // ---------------------------------------------------------------------------
  function init() {
    if (started) return;
    started = true;
    lastHref = String(location.href || '');
    installBodyObserver();
    window.addEventListener('yt-navigate-finish', onNavigationEvent, true);
    window.addEventListener('popstate', onNavigationEvent, false);
    window.addEventListener('hashchange', onNavigationEvent, false);
    window.addEventListener('focus', onVisibilityChange, false);
    window.addEventListener('pageshow', onVisibilityChange, false);
    window.addEventListener('pagehide', onPageLeave, true);
    window.addEventListener('beforeunload', onPageLeave, true);
    document.addEventListener('visibilitychange', onVisibilityChange, false);
    runChecks();
    scheduleTick();
    debugLog('시작 · ' + lastHref);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
