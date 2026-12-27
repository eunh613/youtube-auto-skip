/*!
 * YouTube Auto Skip (자동·말로 스킵) — content.js
 *
 * 1) 자동 스킵 (기본, 마이크 불필요)
 *    동영상 창(#movie_player / .html5-video-player) 안에 재생되는 광고
 *    (프리롤·미드롤)의 필수 시청 시간이 끝나 스킵 버튼이 뜨면
 *    MutationObserver + 400ms 폴링으로 즉시 버튼을 클릭합니다.
 *    동영상 창 밖의 배너·주변 광고는 전혀 건드리지 않습니다.
 *    (v1.0.2) 클릭 후 250/600/1000ms 시점에 실제로 광고가 끝났는지 /
 *    스킵 버튼이 사라졌는지 확인해 성공한 경우에만 스킵 횟수를 올립니다.
 *    영상이 일시정지 중이면 자동 클릭하지 않고, 광고 하나당 최대 3회까지만
 *    시도(1차 클릭 → 2차 대체 대상/재시도 → 3차 보조 seek)합니다.
 *    (v1.0.3) 유튜브가 합성 클릭(isTrusted: false)을 무시하므로, 스킵 버튼의
 *    뷰포트 좌표를 background.js로 보내(chrome.debugger · Input.dispatchMouseEvent)
 *    진짜 마우스 클릭(isTrusted: true)을 보냅니다. 실패하면 즉시 일반 클릭으로 대체합니다.
 *    (v1.0.4) chrome.debugger.attach() 순간 뜨는 상단 디버깅 안내 막대가 뷰포트를
 *    아래로 ~36–48px 밀어내므로, 먼저 DEBUGGER_ATTACH로 붙이고 → 레이아웃이 자리를
 *    잡은 뒤 findSkipButton()을 다시 조회해 좌표를 새로 재고 → elementFromPoint로
 *    그 좌표가 정말 스킵 버튼인지 확인(영상 <video>는 절대 클릭하지 않음) → 통과한
 *    좌표만 DEBUGGER_CLICK → detach 합니다. 확인 시점(250/600/1000ms)에 재생 중이던
 *    영상이 일시정지돼 있으면 즉시 재생을 재개(자동 복구)합니다.
 *
 * 2) 말로 스킵 (선택)
 *    voiceEnabled === true 일 때만 Web Speech API를 사용합니다.
 *    "스킵", "skip", "건너뛰기", "넘겨" 같은 말을 들으면 스킵 버튼을 클릭합니다.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // 상수 · 기본 설정
  // ---------------------------------------------------------------------------
  const DEFAULT_KEYWORDS = ['스킵', 'skip', '건너뛰기', '넘겨'];

  // chrome.storage.sync 기본값
  const SYNC_DEFAULTS = {
    autoSkip: true,          // 동영상 창 안 광고의 스킵 버튼이 뜨면 자동 클릭 (기본 모드)
    voiceEnabled: false,     // 말로 "스킵" 기능 (선택, 기본 꺼짐)
    adOnly: false,           // 말로 스킵: 광고 재생 중일 때만 마이크 켜기
    lang: 'ko-KR',
    keywords: DEFAULT_KEYWORDS,
    showBadge: false,        // (v1.0.6) 유튜브 왼쪽 아래 상태 배지(#yvs-pill) 숨김 — 항상 false로 고정
    seekFallback: true,      // 클릭 무반응 시 마지막 수단(3차 시도)으로 광고 끝으로 넘기기 (보조)
    trustedClick: true       // (v1.0.3~v1.0.4) chrome.debugger로 진짜 마우스 클릭(isTrusted: true) 보내기 (기본 켜짐)
  };

  // 한국어 음성 인식이 비슷하게 받아쓰는 변형 (키워드별 추가 매칭)
  const ASR_VARIANTS = {
    '스킵': ['스낍', '스키프', '스끼프', '스킵트'],
    '건너뛰기': ['건너띄기', '건너뛰', '건너띄', '건너뛰어']
  };

  // 스킵 버튼 선택자 (동영상 창 안에서만, 순서대로 확인)
  const SKIP_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-slot button',
    'button[id^="skip-button"]',
    'button.ytp-skip-ad-button__text'
  ];

  const CLICK_COOLDOWN_MS = 1500;   // 같은 버튼을 연달아 누르지 않도록
  const SKIPPED_DISPLAY_MS = 2600;  // "스킵 완료" 표시 유지 시간
  const VERIFY_DELAYS_MS = [250, 600, 1000]; // 클릭 후 실제 반영 확인 시점 (ms)
  const MAX_AUTO_ATTEMPTS = 3;      // 광고 하나당 자동 시도 최대 3회 (1: 클릭, 2: 대체/재시도, 3: 보조 seek)
  const EXACT_AD_SKIP_RE = /^(skip|skip ad|skip ads|skip advertisement|건너뛰기|광고 건너뛰기)$/i;
  const AD_POLL_MS = 400;           // 동영상 창 안 광고 재생 중 폴링 간격 (가벼운 보조 수단)
  const IDLE_POLL_MS = 1000;        // 평소(광고 시작 감지용) 폴링 간격
  const RESTART_BASE_DELAY = 350;
  const RESTART_MAX_DELAY = 5000;
  const ARM_WINDOW_MS = 4000;       // 말로 스킵: 버튼이 늦게 떠도 기다려 주는 시간
  const ARM_POLL_MS = 120;

  const SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition || null;

  // ---------------------------------------------------------------------------
  // 상태
  // ---------------------------------------------------------------------------
  let settings = Object.assign({}, SYNC_DEFAULTS, { keywords: DEFAULT_KEYWORDS.slice() });
  let settingsLoaded = false;
  let activeKeywords = [];

  // 자동 스킵
  let tickTimer = null;
  let checkQueued = false;
  let lastAutoCheckAt = 0;
  let lastSkipClickAt = 0;
  let skippedTimer = null;
  let adShowing = false;
  let skipStats = { total: 0, today: 0, day: '' };

  // 클릭 후 반영 확인 · 광고별 시도 제한 · 진단 상태 (v1.0.2)
  let pendingVerify = null;           // 클릭/seek 후 반영 확인 대기 상태
  let verifySeq = 0;
  let adAttemptCount = 0;             // 현재 광고에서 시도한 횟수
  let adSessionSeq = 0;               // 광고 시작(false→true) 전환마다 증가
  let adSignature = '';               // 현재 광고 식별자 (세션 + video.currentSrc)
  let adCompletedForSignature = false; // 이 광고는 이미 스킵 성공으로 처리됨
  let firstAttemptTarget = null;      // 1차 시도 대상 (2차에서 대체 대상 찾을 때 사용)
  let lastDiag = '대기 중';           // 팝업에 보여 줄 진단 상태

  // 진짜 마우스 클릭 (v1.0.3 → v1.0.4 attach-first) — background.js의 chrome.debugger 응답을 기다리는 중인지
  let trustedClickInFlight = false;
  let trustedClickSeq = 0;            // 비동기 응답이 늦게 도착해도 최신 시도만 상태를 바꾸도록

  // 말로 스킵 (voiceEnabled일 때만 사용)
  let recognition = null;
  let recognitionActive = false;
  let recognitionStarting = false;
  let sessionStartedAt = 0;
  let restartTimer = null;
  let restartDelay = RESTART_BASE_DELAY;
  let permissionDenied = false;
  let lastError = '';
  let networkErrorCount = 0;
  let armedTimer = null;
  let armedPoll = null;

  // DOM · 옵저버
  let pillEl = null;
  let pillTextEl = null;
  let toastEl = null;
  let toastTimer = null;
  let playerObserver = null;
  let adSubtreeObserver = null;
  let observedPlayer = null;
  let bodyObserver = null;
  let lastPlayerProbe = 0;

  function now() {
    return Date.now();
  }

  // ---------------------------------------------------------------------------
  // 문자열 · 설정 정규화
  // ---------------------------------------------------------------------------
  function normalizeText(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[\s.,!?~'"“”‘’·…_\-]+/g, '');
  }

  function parseKeywords(input) {
    let parts;
    if (Array.isArray(input)) parts = input;
    else parts = String(input == null ? '' : input).split(/[,，\n]/);
    const out = [];
    const seen = Object.create(null);
    for (let i = 0; i < parts.length; i++) {
      const value = String(parts[i] == null ? '' : parts[i]).trim();
      if (!value) continue;
      const key = value.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      out.push(value);
    }
    return out;
  }

  function buildActiveKeywords(keywords) {
    const result = [];
    const seen = Object.create(null);
    const add = (word) => {
      const normalized = normalizeText(word);
      if (!normalized || seen[normalized]) return;
      seen[normalized] = true;
      result.push(normalized);
    };
    for (let i = 0; i < keywords.length; i++) {
      const raw = String(keywords[i] || '').trim();
      if (!raw) continue;
      add(raw);
      const variants = ASR_VARIANTS[raw.toLowerCase()] || [];
      for (let j = 0; j < variants.length; j++) add(variants[j]);
    }
    return result;
  }

  function normalizeSettings(raw) {
    const src = raw || {};
    const keywords = src.keywords === undefined || src.keywords === null
      ? DEFAULT_KEYWORDS.slice()
      : parseKeywords(src.keywords);
    return {
      autoSkip: src.autoSkip !== false,
      voiceEnabled: src.voiceEnabled === true,
      adOnly: src.adOnly === true,
      lang: src.lang === 'en-US' ? 'en-US' : 'ko-KR',
      keywords: keywords,
      showBadge: false,   // (v1.0.6) 예전 저장 값(showBadge: true)이 남아 있어도 상태 배지를 표시하지 않음
      seekFallback: src.seekFallback !== false,
      trustedClick: src.trustedClick !== false
    };
  }

  function loadSettings() {
    return new Promise((resolve) => {
      if (!chrome.storage || !chrome.storage.sync) {
        settingsLoaded = true;
        resolve(settings);
        return;
      }
      try {
        chrome.storage.sync.get(SYNC_DEFAULTS, (stored) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            settingsLoaded = true;
            resolve(settings);
            return;
          }
          settingsLoaded = true;
          applySettings(normalizeSettings(stored));
          resolve(settings);
        });
      } catch (e) {
        settingsLoaded = true;
        resolve(settings);
      }
    });
  }

  function persist(partial) {
    if (!chrome.storage || !chrome.storage.sync) return;
    try {
      chrome.storage.sync.set(partial, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          // 저장 실패는 조용히 무시 (다음 저장에서 다시 시도)
        }
      });
    } catch (e) { /* ignore */ }
  }

  function applySettings(next) {
    const prev = settings;
    const autoSkipChanged = prev.autoSkip !== next.autoSkip;
    const voiceChanged = prev.voiceEnabled !== next.voiceEnabled;
    const adOnlyChanged = prev.adOnly !== next.adOnly;
    const langChanged = prev.lang !== next.lang;

    settings = next;
    activeKeywords = buildActiveKeywords(settings.keywords);

    if (!settings.voiceEnabled) {
      // 말로 스킵이 꺼져 있으면 SpeechRecognition을 만들거나 시작하지 않습니다.
      disarmVoiceWatcher();
      permissionDenied = false;
      lastError = '';
      networkErrorCount = 0;
      stopRecognition();
    } else {
      if (voiceChanged || adOnlyChanged) {
        permissionDenied = false;
        lastError = '';
        networkErrorCount = 0;
        restartDelay = RESTART_BASE_DELAY;
        stopRecognition();
      }
      if (langChanged) {
        lastError = '';
        networkErrorCount = 0;
        restartDelay = RESTART_BASE_DELAY;
        stopRecognition();
      }
      reconcileVoice();
    }

    if (autoSkipChanged && settings.autoSkip && adShowing) {
      runAutoChecks('settings');
    }
    if (tickTimer) scheduleTick();
    updatePill();
  }

  // ---------------------------------------------------------------------------
  // 스킵 통계 (chrome.storage.local) — 오늘 / 누적
  // ---------------------------------------------------------------------------
  function dayKey(date) {
    const d = date || new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function loadStats() {
    if (!chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get(['skipStats'], (result) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const stored = result && result.skipStats ? result.skipStats : null;
        if (stored && typeof stored === 'object') {
          skipStats = {
            total: Number(stored.total) || 0,
            today: Number(stored.today) || 0,
            day: typeof stored.day === 'string' ? stored.day : ''
          };
        }
        rolloverStats();
      });
    } catch (e) { /* ignore */ }
  }

  function rolloverStats() {
    const key = dayKey();
    if (skipStats.day !== key) {
      skipStats.day = key;
      skipStats.today = 0;
    }
  }

  function recordSkip() {
    rolloverStats();
    skipStats.total += 1;
    skipStats.today += 1;
    if (chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.set({
          skipStats: { total: skipStats.total, today: skipStats.today, day: skipStats.day }
        });
      } catch (e) { /* ignore */ }
    }
  }

  function resetStats() {
    rolloverStats();
    skipStats = { total: 0, today: 0, day: dayKey() };
    if (chrome.storage && chrome.storage.local) {
      try {
        chrome.storage.local.set({
          skipStats: { total: 0, today: 0, day: skipStats.day }
        });
      } catch (e) { /* ignore */ }
    }
    updatePill();
  }

  // ---------------------------------------------------------------------------
  // 광고 · 버튼 감지
  // ---------------------------------------------------------------------------
  function getPlayer() {
    return document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
  }

  // 동영상 창(#movie_player / .html5-video-player) 안에 광고가 재생 중인지 확인합니다.
  // 페이지의 다른 영역(주변 배너·피드 광고 등)은 보지 않습니다.
  function isAdShowing() {
    const player = getPlayer();
    if (player && player.classList) {
      if (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')) {
        return true;
      }
    }
    return false;
  }

  function getPlayerVideo() {
    const player = getPlayer();
    if (!player) return null;
    try { return player.querySelector('video'); } catch (e) { return null; }
  }

  function isAdPaused() {
    const video = getPlayerVideo();
    return Boolean(video && video.paused);
  }

  // 엄격한 표시 여부 확인 (v1.0.2)
  // - 자체 상태(isConnected, disabled, aria-disabled, hidden) + checkVisibility
  // - 동영상 창 컨테이너까지의 조상에 숨김(display/visibility/opacity/aria-hidden/hidden)이 없는지 확인
  // - 실제 크기(>=10px)와 pointer-events 확인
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

    const rect = el.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return false;

    let style = null;
    try { style = window.getComputedStyle(el); } catch (e) { style = null; }
    if (style && style.pointerEvents === 'none') return false;

    // 조상(동영상 창 컨테이너 포함)까지 숨김 여부 확인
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

  // 스킵 버튼에 "5초 후 건너뛰기", "Skip in 5" 같은 카운트다운 표시가 남아 있으면
  // 필수 시청 시간이 끝나지 않은 것이므로 아직 누르지 않습니다.
  function looksLikeCountdown(button) {
    const raw = ((button.getAttribute('aria-label') || '') + ' ' + (button.textContent || ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (!raw) return false;
    if (/\d+\s*초/.test(raw)) return true;
    if (/\d+\s*(s|sec|secs|second|seconds)\b/i.test(raw)) return true;
    if (/(in|after)\s*\d+/i.test(raw)) return true;
    if (/skip\s*\d+/i.test(raw)) return true;
    if (/건너뛰기?\s*\d+/.test(raw)) return true;
    if (/^\d+\s*(초|s|sec)?$/.test(raw)) return true;
    return false;
  }

  // 동영상 창 안의 버튼이 "스킵 광고" 문구에 정확히/짧게 해당하는지 확인합니다 (v1.0.2)
  // 넓은 부분 문자열 'skip' 매칭은 쓰지 않습니다 (예: "skip navigation" 등 오매칭 방지).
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
      const norm = String(labels[i]).replace(/\s+/g, ' ').trim().toLowerCase();
      if (!norm) continue;
      if (norm.indexOf('skip navigation') !== -1) continue;
      if (EXACT_AD_SKIP_RE.test(norm)) return true;
      if (norm.indexOf('skip ad') !== -1) return true;
      if (norm.indexOf('광고 건너뛰기') !== -1) return true;
    }
    return false;
  }

  // 동영상 창(#movie_player / .html5-video-player) 안에서만 스킵 버튼을 찾습니다.
  // 페이지의 다른 배너·주변 광고 영역은 탐색하지 않습니다.
  // excludeEl을 주면 그 버튼은 제외하고 다른 후보를 찾습니다 (2차 시도용).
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
    // fallback: 플레이어 내부의 보이는 버튼 중 "스킵 광고" 문구에 정확히/짧게 해당하는 버튼만
    const buttons = container.querySelectorAll('button, [role="button"]');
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
    try { cls = typeof el.className === 'string' ? el.className : (el.getAttribute ? (el.getAttribute('class') || '') : ''); } catch (e) { cls = ''; }
    const first = cls.split(/\s+/).filter(Boolean)[0];
    if (first) out += '.' + first;
    return out;
  }

  // 2차 시도 대상: 가장 가까운 상위 button/[role=button] → 다른 선택자의 두 번째 후보 → 같은 버튼 재시도
  function findAlternativeSkipTarget(previousButton) {
    const container = getPlayer();
    if (!container) return null;
    if (previousButton && previousButton.isConnected) {
      let up = previousButton.parentElement;
      while (up && up !== container) {
        const isBtn = up.tagName === 'BUTTON' || (up.getAttribute && up.getAttribute('role') === 'button');
        if (isBtn && up !== previousButton) {
          if (isElementClickable(up) && !looksLikeCountdown(up)) return up;
        }
        up = up.parentElement;
      }
      const alt = findSkipButton(previousButton);
      if (alt && alt !== previousButton) return alt;
      if (isElementClickable(previousButton) && !looksLikeCountdown(previousButton)) return previousButton;
    }
    return findSkipButton();
  }

  // 좌표 기반의 실제 포인터/마우스 이벤트 시퀀스를 보낸 뒤 el.click()을 호출합니다.
  // (el.click()이 성공한 뒤에는 중복 click 이벤트를 따로 보내지 않습니다)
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
    const pointerBase = Object.assign({}, base, {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      width: 1,
      height: 1
    });
    const PointerCtor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const MouseCtor = typeof MouseEvent === 'function' ? MouseEvent : null;
    const fire = (type, ctor, init) => {
      try {
        if (!ctor) return;
        el.dispatchEvent(new ctor(type, init));
      } catch (e) { /* ignore */ }
    };

    fire('pointerover', PointerCtor, pointerBase);
    fire('pointerenter', PointerCtor, pointerBase);
    fire('mouseover', MouseCtor, base);
    fire('mouseenter', MouseCtor, base);
    fire('pointerdown', PointerCtor, Object.assign({}, pointerBase, { buttons: 1, pressure: 0.5 }));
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
    // el.click() 뒤에는 어떤 click 이벤트도 추가로 보내지 않습니다.
    return clicked;
  }

  // ---------------------------------------------------------------------------
  // 자동 스킵 엔진
  // ---------------------------------------------------------------------------
  function scheduleTick(delay) {
    if (tickTimer) {
      clearTimeout(tickTimer);
      tickTimer = null;
    }
    const wait = typeof delay === 'number' ? delay : (adShowing ? AD_POLL_MS : IDLE_POLL_MS);
    tickTimer = setTimeout(() => {
      tickTimer = null;
      runAutoChecks('poll');
      scheduleTick();
    }, wait);
  }

  // DOM 변경이 연달아 일어나도 초당 10회 이하로만 확인 (가볍게 유지)
  const MIN_CHECK_GAP_MS = 100;

  function queueAutoCheck() {
    if (checkQueued) return;
    checkQueued = true;
    const run = () => {
      checkQueued = false;
      lastAutoCheckAt = now();
      runAutoChecks('observer');
    };
    const wait = Math.max(0, MIN_CHECK_GAP_MS - (now() - lastAutoCheckAt));
    if (wait <= 0) Promise.resolve().then(run);
    else setTimeout(run, wait);
  }

  function runAutoChecks() {
    if (!settingsLoaded) return;
    syncAdState();
    // 동영상 창 안에 광고가 재생 중일 때만 스킵 버튼을 찾아 클릭합니다.
    if (settings.autoSkip && adShowing) {
      tryAutoSkipButton();
    }
  }

  function getMaxAttempts() {
    return settings.seekFallback ? MAX_AUTO_ATTEMPTS : (MAX_AUTO_ATTEMPTS - 1);
  }

  function isAdAttemptsExhausted() {
    if (!adShowing) return false;
    if (adCompletedForSignature) return false;
    if (pendingVerify) return false;
    if (trustedClickInFlight) return false;
    return adAttemptCount >= getMaxAttempts();
  }

  function setDiag(text) {
    const next = String(text || '');
    if (lastDiag === next) return;
    lastDiag = next;
  }

  function getAdSignature() {
    const player = getPlayer();
    if (!player) return '';
    const video = getPlayerVideo();
    const src = video ? String(video.currentSrc || video.src || '') : '';
    return adSessionSeq + '|' + src;
  }

  function resetAdAttemptState() {
    adAttemptCount = 0;
    adCompletedForSignature = false;
    firstAttemptTarget = null;
  }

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

  function resolveVerifySuccess(v, detail) {
    if (!v || pendingVerify !== v) return;
    clearVerifyTimers(v);
    pendingVerify = null;
    adCompletedForSignature = true;
    // ★ 스킵 횟수는 실제로 광고가 넘어갔음이 확인된 이 성공 분기에서만 1회 올립니다.
    recordSkip();
    setDiag('성공 (' + detail + ')');
    disarmVoiceWatcher();
    if (skippedTimer) clearTimeout(skippedTimer);
    skippedTimer = setTimeout(() => {
      skippedTimer = null;
      updatePill();
    }, SKIPPED_DISPLAY_MS);
    if (v.kind === 'voice') showToast('“스킵” 인식 → 광고를 스킵했어요!');
    else if (v.kind === 'test') showToast('스킵 완료! 광고를 넘겼어요.');
    else showToast('광고 스킵 완료! 영상이 이어서 재생돼요.');
    updatePill();
  }

  function resolveVerifyFailure(v) {
    if (!v || pendingVerify !== v) return;
    clearVerifyTimers(v);
    pendingVerify = null;
    const recovered = v.pauseRecovered ? ' · 영상 자동 복구(재생 재개)' : '';
    if (v.kind === 'auto') {
      const max = getMaxAttempts();
      setDiag('클릭 무반응 (' + adAttemptCount + '/' + max + ') · 클릭 후 변화 없음' + recovered);
    } else {
      setDiag('클릭 후 변화 없음' + recovered);
    }
    updatePill();
  }

  // (v1.0.4) 자가 복구 안전장치: 클릭 직전 재생 중이던 영상이 광고 도중 일시정지됐다면
  // (오클릭 등) 사용자가 손을 대지 않아도 되도록 즉시 재생을 재개합니다.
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
    setDiag('영상 자동 복구(재생 재개)');
    updatePill();
    return true;
  }

  // 확인 시점이 되었거나 상태가 바뀌었을 때 성공/실패를 판정합니다.
  // 성공: !isAdShowing() 이거나, 직전에 누른 스킵 버튼이 더 이상 보이지/클릭 가능하지 않음
  // (보조 seek 시도는 !isAdShowing() 만 성공으로 봅니다.)
  function evaluatePendingVerification(forceFinal) {
    const v = pendingVerify;
    if (!v) return;
    // (v1.0.4) 250/600/1000ms 확인 시점마다: 재생 중이던 영상이 멈춰 있으면 즉시 재생 재개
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
      kind: opts.kind || 'auto',
      attemptNo: typeof opts.attemptNo === 'number' ? opts.attemptNo : null,
      isSeek: Boolean(opts.isSeek),
      targetLabel: opts.targetLabel || '스킵 버튼',
      wasPlaying: opts.wasPlaying === true,   // (v1.0.4) 클릭 직전 재생 중이었는지 (자동 복구용)
      pauseRecovered: false,                  // (v1.0.4) 확인 중 재생을 재개한 적이 있는지
      timers: []
    };
    pendingVerify = v;
    setDiag(opts.diagText || ('시도: ' + v.targetLabel + ' · 확인 중'));
    updatePill();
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

  function performSeekFallback(button, kind, attemptNo) {
    const video = getPlayerVideo();
    if (!video) return false;
    if (!Number.isFinite(video.duration) || !(video.duration > 0)) return false;
    const wasPlaying = !video.paused;
    if (kind === 'auto' && typeof attemptNo === 'number') adAttemptCount = attemptNo;
    try {
      video.currentTime = video.duration;
    } catch (e) {
      setDiag('광고 끝으로 넘기지 못했어요');
      return false;
    }
    lastSkipClickAt = now();
    disarmVoiceWatcher();
    beginVerification({
      button: button || null,
      kind: kind,
      attemptNo: attemptNo,
      isSeek: true,
      targetLabel: '광고 끝으로 넘기기',
      wasPlaying: wasPlaying
    });
    return true;
  }

  function attemptSkipClick(button, kind, attemptNo, diagText) {
    if (!button) return false;
    if (pendingVerify) return false;
    const targetLabel = describeTarget(button);
    const beforeVideo = getPlayerVideo();
    const wasPlaying = Boolean(beforeVideo && !beforeVideo.paused);
    const clicked = dispatchRealisticClick(button);
    if (!clicked) {
      if (kind === 'auto' && typeof attemptNo === 'number') adAttemptCount = attemptNo;
      setDiag('클릭 실패 · 버튼을 직접 눌러 주세요');
      updatePill();
      return false;
    }
    if (kind === 'auto' && typeof attemptNo === 'number') adAttemptCount = attemptNo;
    lastSkipClickAt = now();
    disarmVoiceWatcher();
    beginVerification({
      button: button,
      kind: kind,
      attemptNo: attemptNo,
      isSeek: false,
      targetLabel: targetLabel,
      diagText: diagText || '',
      wasPlaying: wasPlaying
    });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 진짜 마우스 클릭 (v1.0.4) — background.js의 chrome.debugger · Input.dispatchMouseEvent
  //
  // v1.0.3은 버튼 좌표를 먼저 잰 뒤 attach를 했는데, attach 순간 Chrome 상단의
  // "디버깅 시작" 안내 막대가 뷰포트를 아래로 ~36–48px 밀어내서 예전 좌표가
  // 스킵 버튼 위의 <video>를 눌러 영상을 일시정지시켰습니다.
  // v1.0.4는 반드시 이 순서로만 클릭합니다:
  //   1) DEBUGGER_ATTACH → 2) ~120ms + rAF×2 대기(안내 막대 레이아웃 안정화)
  //   → 3) findSkipButton() 재조회 → 4) 좌표 재계산(뷰포트 안 확인)
  //   → 5) document.elementFromPoint 히트 테스트 통과 → 6) DEBUGGER_CLICK(x, y)
  //   → 7) 실패·취소 시 DEBUGGER_DETACH + 일반 클릭/보조 seek로 대체 (<video>는 절대 클릭 안 함)
  // ---------------------------------------------------------------------------
  const BG_MESSAGE_TIMEOUT_MS = 4000;           // background.js 응답 대기 상한 (attach/click/detach)
  const ATTACH_LAYOUT_SETTLE_MS = 120;          // 안내 막대가 나타나 뷰포트를 밀어내는 시간
  const LAYOUT_RAF_TIMEOUT_MS = 200;            // 백그라운드 탭 등에서 rAF가 멈춰 있을 때 대비
  const HIT_TEST_FX = [0.5, 0.3, 0.7, 0.3, 0.7]; // 중심 → 4개 오프셋(30%/70%) 표본 지점
  const HIT_TEST_FY = [0.5, 0.3, 0.3, 0.7, 0.7];

  // background.js({ DEBUGGER_ATTACH | DEBUGGER_CLICK | DEBUGGER_DETACH })에 메시지를 보내고
  // { ok, error, contextInvalid } 를 돌려받습니다. 응답이 없으면 timeoutMs 뒤 실패로 정리합니다.
  function sendBgMessage(payload, timeoutMs) {
    return new Promise((resolve) => {
      let settled = false;
      let timer = null;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(res);
      };
      timer = setTimeout(() => {
        finish({ ok: false, error: '백그라운드 응답 없음' });
      }, typeof timeoutMs === 'number' ? timeoutMs : BG_MESSAGE_TIMEOUT_MS);
      try {
        if (!chrome.runtime || typeof chrome.runtime.sendMessage !== 'function') {
          finish({ ok: false, error: '백그라운드 연결 없음' });
          return;
        }
        chrome.runtime.sendMessage(payload, (response) => {
          const lastErr = chrome.runtime && chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
          if (lastErr) {
            const msg = String(lastErr);
            if (/context invalidated/i.test(msg)) {
              finish({ ok: false, error: '유튜브 탭 새로고침(F5) 필요', contextInvalid: true });
            } else if (/Receiving end does not exist/i.test(msg)) {
              finish({ ok: false, error: '백그라운드 연결 안 됨(확장 새로고침 필요)' });
            } else {
              finish({ ok: false, error: msg });
            }
            return;
          }
          if (!response || response.ok !== true) {
            finish({ ok: false, error: response && response.error ? String(response.error) : '백그라운드 요청 실패' });
            return;
          }
          finish({ ok: true });
        });
      } catch (e) {
        const msg = String((e && e.message) || e || '백그라운드 요청 실패');
        if (/context invalidated/i.test(msg)) {
          finish({ ok: false, error: '유튜브 탭 새로고침(F5) 필요', contextInvalid: true });
        } else {
          finish({ ok: false, error: msg });
        }
      }
    });
  }

  // 디버거를 붙인 직후, Chrome 안내 막대가 나타나 뷰포트가 최종 위치로 내려앉을 때까지
  // ~120ms + 2× requestAnimationFrame 을 기다립니다. (rAF가 멈춘 탭에서는 시간 초과로 진행)
  function waitForLayoutSettle() {
    return new Promise((resolve) => {
      let done = false;
      let rafTimeout = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (rafTimeout) clearTimeout(rafTimeout);
        resolve();
      };
      setTimeout(() => {
        if (typeof requestAnimationFrame !== 'function') {
          finish();
          return;
        }
        let frames = 0;
        const step = () => {
          frames += 1;
          if (frames >= 2) finish();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        rafTimeout = setTimeout(finish, LAYOUT_RAF_TIMEOUT_MS);
      }, ATTACH_LAYOUT_SETTLE_MS);
    });
  }

  // (x, y)에 실제로 보이는 요소가 정말 이 스킵 버튼인지 확인합니다.
  // <video>나 플레이어 배경처럼 스킵 버튼이 아닌 요소는 절대 통과시키지 않습니다.
  function isSkipButtonHit(hit, clickButton) {
    if (!hit || !clickButton) return false;
    if (hit.tagName === 'VIDEO') return false;
    if (hit === clickButton) return true;
    if (clickButton.contains && clickButton.contains(hit)) return true;
    let owner = null;
    try { owner = hit.closest ? hit.closest('button, [role="button"]') : null; } catch (e) { owner = null; }
    if (owner && owner === clickButton) return true;
    return false;
  }

  // 중심점을 먼저 보고, 가려져 있으면 rect 안쪽의 30%/70% 지점 4곳을 차례로 확인합니다.
  // 히트 테스트를 통과한 좌표를 { x, y } 로 돌려주고, 모두 실패하면 null.
  function findSkipHitPoint(rect, clickButton) {
    if (!rect || !clickButton) return null;
    if (!(rect.width > 0) || !(rect.height > 0)) return null;
    for (let i = 0; i < HIT_TEST_FX.length; i++) {
      const x = Math.round(rect.left + rect.width * HIT_TEST_FX[i]);
      const y = Math.round(rect.top + rect.height * HIT_TEST_FY[i]);
      if (!(x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight)) continue;
      let hit = null;
      try { hit = document.elementFromPoint(x, y); } catch (e) { hit = null; }
      if (isSkipButtonHit(hit, clickButton)) return { x: x, y: y };
    }
    return null;
  }

  function startTrustedClickInFlight() {
    trustedClickInFlight = true;
    trustedClickSeq += 1;
    return trustedClickSeq;
  }

  function endTrustedClickInFlight(token) {
    if (token === trustedClickSeq) trustedClickInFlight = false;
  }

  // 진짜 클릭이 실패했을 때 즉시 대체할 일반 클릭 대상 (DOM이 바뀌었으면 새로 조회)
  function resolveFallbackButton(button, kind, attemptNo) {
    if (button && isElementClickable(button) && !looksLikeCountdown(button)) return button;
    if (kind === 'auto' && typeof attemptNo === 'number' && attemptNo >= 2) {
      return findAlternativeSkipTarget(firstAttemptTarget) || findSkipButton();
    }
    return findSkipButton();
  }

  // 진짜 클릭을 보낼 수 없을 때(attach 실패 · 히트 테스트 실패 등) 일반 클릭으로 대체합니다.
  // 반환값: 테스트 응답용 { clicked, reason, message }
  function fallbackToOrdinaryClick(button, kind, attemptNo, note, testMessage) {
    setDiag(note);
    updatePill();
    const fallbackButton = resolveFallbackButton(button, kind, attemptNo);
    if (!fallbackButton) {
      return { clicked: false, reason: 'click-failed', message: '스킵 버튼을 누르지 못했어요.' };
    }
    const ok = attemptSkipClick(fallbackButton, kind, attemptNo, note + ' · 확인 중');
    if (ok) return { clicked: true, reason: 'clicked', message: testMessage };
    return { clicked: false, reason: 'click-failed', message: '스킵 버튼을 누르지 못했어요.' };
  }

  function trustedDiagTexts(kind, attemptNo) {
    if (kind === 'auto' && typeof attemptNo === 'number') {
      return {
        prepare: '진짜 클릭 준비(' + attemptNo + '/' + getMaxAttempts() + ') · 확인 중',
        click: '진짜 클릭 시도(' + attemptNo + '/' + getMaxAttempts() + ') · 확인 중'
      };
    }
    if (kind === 'test') {
      return { prepare: '진짜 클릭 준비(테스트) · 확인 중', click: '진짜 클릭 시도(테스트) · 확인 중' };
    }
    return { prepare: '진짜 클릭 준비(말로 스킵) · 확인 중', click: '진짜 클릭 시도(말로 스킵) · 확인 중' };
  }

  // v1.0.4 진짜 클릭 흐름: attach → 레이아웃 안정화 대기 → 버튼 재조회 → 좌표 재계산
  // → elementFromPoint 히트 테스트 → 통과한 좌표만 DEBUGGER_CLICK → detach.
  // 결과: { clicked, reason, message } (테스트 응답 / 자동 경로에서는 결과만 버림)
  async function runTrustedClickFlow(button, kind, attemptNo) {
    if (!button || pendingVerify) return { clicked: false, reason: 'verifying', message: '스킵 버튼을 누른 결과를 확인하는 중이에요.' };
    if (trustedClickInFlight) return { clicked: false, reason: 'verifying', message: '진짜 마우스 클릭을 준비하는 중이에요. 잠시 후 다시 시도해 주세요.' };

    const token = startTrustedClickInFlight();
    const seq = adSessionSeq;
    const sig = adSignature;
    const video = getPlayerVideo();
    const wasPlaying = Boolean(video && !video.paused);
    const labels = trustedDiagTexts(kind, attemptNo);

    setDiag(labels.prepare);
    updatePill();

    const finish = (result) => {
      endTrustedClickInFlight(token);
      return result;
    };
    const detachQuietly = () => sendBgMessage({ type: 'DEBUGGER_DETACH' }, BG_MESSAGE_TIMEOUT_MS);

    // 1) 먼저 디버거를 붙입니다. (이 순간 Chrome 상단 안내 막대가 나타나 뷰포트를 밀어냄)
    const attachRes = await sendBgMessage({ type: 'DEBUGGER_ATTACH' }, BG_MESSAGE_TIMEOUT_MS);
    if (attachRes && attachRes.contextInvalid) {
      setDiag('유튜브 탭 새로고침(F5) 필요');
      updatePill();
      return finish({ clicked: false, reason: 'click-failed', message: '유튜브 탭을 새로고침(F5)한 뒤 다시 시도해 주세요.' });
    }
    if (!attachRes || !attachRes.ok) {
      const err = attachRes && attachRes.error ? String(attachRes.error) : '알 수 없음';
      const note = '진짜 클릭 실패(' + err + ') → 일반 클릭 시도';
      return finish(fallbackToOrdinaryClick(button, kind, attemptNo, note, '진짜 클릭 대신 일반 클릭으로 시도했어요. 반영되는지 확인 중이에요.'));
    }

    try {
      // 2) 안내 막대가 나타나 뷰포트 전체가 내려앉을 때까지 기다립니다.
      await waitForLayoutSettle();

      // 3) 그 사이 페이지를 이동했거나 다른 광고로 바뀌었거나 광고가 끝났으면 해제하고 끝냅니다.
      if (adSessionSeq !== seq || (adShowing && adSignature !== sig)) {
        await detachQuietly();
        return finish({ clicked: false, reason: 'no-ad', message: '페이지나 광고가 바뀌어 테스트를 취소했어요.' });
      }
      if (!isAdShowing()) {
        await detachQuietly();
        return finish({ clicked: false, reason: 'no-ad', message: '광고가 끝나 스킵할 버튼이 없어요.' });
      }

      // 4) 안내 막대가 자리를 잡은 뒤 버튼을 새로 조회합니다 (attach 전에 잰 좌표는 버립니다).
      const freshButton = findSkipButton();
      if (!freshButton || !isElementClickable(freshButton)) {
        await detachQuietly();
        setDiag('대기 중');
        updatePill();
        return finish({ clicked: false, reason: 'armed', message: '스킵 버튼이 아직 없어요. 버튼이 뜨는 대로 자동으로 누를게요.' });
      }

      // 5) 새 좌표 계산 — 버튼 중심이 뷰포트 안인지 확인
      let rect = null;
      try { rect = freshButton.getBoundingClientRect(); } catch (e) { rect = null; }
      const clickButton = freshButton;
      const centerX = rect ? Math.round(rect.left + rect.width / 2) : 0;
      const centerY = rect ? Math.round(rect.top + rect.height / 2) : 0;
      const inViewport = Boolean(rect) && rect.width > 0 && rect.height > 0 &&
        centerX > 0 && centerY > 0 && centerX < window.innerWidth && centerY < window.innerHeight;

      // 6) elementFromPoint 히트 테스트 — 이 좌표가 정말 스킵 버튼인지 확인합니다.
      //    (<video>·플레이어 배경이면 절대 클릭하지 않고 일반 클릭/보조 seek로 대체)
      const hitPoint = inViewport ? findSkipHitPoint(rect, clickButton) : null;
      if (!hitPoint) {
        await detachQuietly();
        const note = inViewport
          ? '버튼 좌표가 가려짐 — 오클릭 방지 · 일반 클릭 시도'
          : '버튼이 화면 밖 — 오클릭 방지 · 일반 클릭 시도';
        return finish(fallbackToOrdinaryClick(clickButton, kind, attemptNo, note, '버튼 좌표를 믿을 수 없어 일반 클릭으로 시도했어요. 반영되는지 확인 중이에요.'));
      }

      // 7) 히트 테스트를 통과한 바로 그 좌표로만 클릭을 보냅니다. (background가 클릭 후 detach)
      setDiag(labels.click);
      updatePill();
      const clickRes = await sendBgMessage({ type: 'DEBUGGER_CLICK', x: hitPoint.x, y: hitPoint.y }, BG_MESSAGE_TIMEOUT_MS);
      if (clickRes && clickRes.contextInvalid) {
        setDiag('유튜브 탭 새로고침(F5) 필요');
        updatePill();
        return finish({ clicked: false, reason: 'click-failed', message: '유튜브 탭을 새로고침(F5)한 뒤 다시 시도해 주세요.' });
      }
      if (!clickRes || !clickRes.ok) {
        const err = clickRes && clickRes.error ? String(clickRes.error) : '알 수 없음';
        const note = '진짜 클릭 실패(' + err + ') → 일반 클릭 시도';
        return finish(fallbackToOrdinaryClick(clickButton, kind, attemptNo, note, '진짜 클릭 대신 일반 클릭으로 시도했어요. 반영되는지 확인 중이에요.'));
      }

      // 그 사이 페이지를 이동했거나 다른 광고로 바뀌었으면 이 결과는 버립니다.
      if (adSessionSeq !== seq || (adShowing && adSignature !== sig)) {
        return finish({ clicked: false, reason: 'no-ad', message: '페이지나 광고가 바뀌어 테스트를 취소했어요.' });
      }

      if (kind === 'auto' && typeof attemptNo === 'number') adAttemptCount = attemptNo;
      lastSkipClickAt = now();
      disarmVoiceWatcher();
      beginVerification({
        button: clickButton,
        kind: kind,
        attemptNo: attemptNo,
        isSeek: false,
        targetLabel: describeTarget(clickButton),
        diagText: labels.click,
        wasPlaying: wasPlaying
      });
      return finish({ clicked: true, reason: 'clicked', message: '진짜 마우스 클릭을 보냈어요. 반영되는지 확인 중이에요.' });
    } catch (e) {
      await detachQuietly();
      setDiag('진짜 클릭 처리 오류 · 일반 클릭 시도');
      updatePill();
      return finish({ clicked: false, reason: 'click-failed', message: '스킵 버튼을 누르지 못했어요.' });
    }
  }

  // 설정(trustedClick)에 따라 진짜 마우스 클릭 또는 일반 클릭을 시도합니다.
  // 반환값: 이번 호출로 시도(또는 비동기 시도 시작)를 했으면 true
  function attemptSkipClickSmart(button, kind, attemptNo) {
    if (!button || pendingVerify) return false;
    if (!settings.trustedClick) return attemptSkipClick(button, kind, attemptNo);
    if (trustedClickInFlight) return false;
    runTrustedClickFlow(button, kind, attemptNo).catch(() => {
      trustedClickInFlight = false;
    });
    return true;
  }

  function tryAutoSkipButton() {
    if (!adShowing) return false;
    if (adCompletedForSignature) return false;
    if (pendingVerify) return false;
    if (trustedClickInFlight) return false;
    const max = getMaxAttempts();
    if (adAttemptCount >= max) return false;
    // 영상이 일시정지 중이면 자동 클릭하지 않고 대기 (수동 TEST_SKIP은 별도 경로에서 항상 동작)
    if (isAdPaused()) {
      setDiag('영상 일시정지 중 (대기)');
      return false;
    }
    if (now() - lastSkipClickAt < CLICK_COOLDOWN_MS) return false;

    const attempt = adAttemptCount + 1;
    if (attempt >= MAX_AUTO_ATTEMPTS) {
      if (!settings.seekFallback) return false;
      // 3차: 필수 시청 시간이 끝나 스킵 버튼이 보이는 상태에서만 보조 seek
      const btn = findSkipButton();
      if (!btn) return false;
      const video = getPlayerVideo();
      if (!video || !Number.isFinite(video.duration) || !(video.duration > 0)) {
        adAttemptCount = MAX_AUTO_ATTEMPTS;
        setDiag('클릭 무반응 (' + MAX_AUTO_ATTEMPTS + '/' + MAX_AUTO_ATTEMPTS + ') · 클릭 후 변화 없음');
        updatePill();
        return false;
      }
      return performSeekFallback(btn, 'auto', MAX_AUTO_ATTEMPTS);
    }

    let button;
    if (attempt === 1) {
      button = findSkipButton();
      if (!button) {
        if (lastDiag.indexOf('영상 일시정지') === 0) setDiag('대기 중');
        return false;
      }
      firstAttemptTarget = button;
    } else if (settings.trustedClick) {
      // v1.0.3~v1.0.4: 1차 후 DOM이 교체됐을 수 있으니 새로 조회한 스킵 버튼을 우선 사용 (좌표는 attach 후 다시 계산)
      button = findSkipButton() || findAlternativeSkipTarget(firstAttemptTarget);
      if (!button) return false;
    } else {
      button = findAlternativeSkipTarget(firstAttemptTarget);
      if (!button) button = findSkipButton();
      if (!button) return false;
    }
    return attemptSkipClickSmart(button, 'auto', attempt);
  }

  // ---------------------------------------------------------------------------
  // 옵저버 · 광고 상태 동기화
  // ---------------------------------------------------------------------------
  function attachPlayerObserver() {
    const player = getPlayer();
    if (player && player === observedPlayer && playerObserver) return;
    if (playerObserver) {
      playerObserver.disconnect();
      playerObserver = null;
    }
    detachAdSubtreeObserver();
    observedPlayer = player || null;
    if (!player) return;
    playerObserver = new MutationObserver(() => {
      queueAutoCheck();
    });
    try {
      playerObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* ignore */ }
    if (adShowing) attachAdSubtreeObserver();
  }

  function attachAdSubtreeObserver() {
    if (adSubtreeObserver) return;
    const player = observedPlayer || getPlayer();
    if (!player) return;
    adSubtreeObserver = new MutationObserver(() => {
      queueAutoCheck();
    });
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
    if (adSubtreeObserver) {
      adSubtreeObserver.disconnect();
      adSubtreeObserver = null;
    }
  }

  function setupBodyObserver() {
    if (bodyObserver || !document.documentElement) return;
    bodyObserver = new MutationObserver(() => {
      const t = now();
      if (t - lastPlayerProbe < 400) return;
      lastPlayerProbe = t;
      const player = getPlayer();
      if (player !== observedPlayer) {
        attachPlayerObserver();
        queueAutoCheck();
      }
    });
    try {
      bodyObserver.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { /* ignore */ }
  }

  function syncAdSignature() {
    if (!adShowing) return;
    const sig = getAdSignature();
    if (sig === adSignature) return;
    // 광고 도중 다른 광고 클립으로 바뀐 경우 (video.currentSrc 변경)
    if (pendingVerify) {
      const v = pendingVerify;
      evaluatePendingVerification(false);
      if (pendingVerify === v) resolveVerifySuccess(v, '광고 종료 확인');
    }
    adSignature = sig;
    resetAdAttemptState();
    if (skippedTimer) {
      clearTimeout(skippedTimer);
      skippedTimer = null;
    }
    setDiag('대기 중');
    updatePill();
  }

  function syncAdState() {
    const next = isAdShowing();
    if (next === adShowing) {
      if (next) syncAdSignature();
      return;
    }
    adShowing = next;
    if (adShowing) {
      adSessionSeq += 1;
      adSignature = getAdSignature();
      resetAdAttemptState();
      if (skippedTimer) {
        clearTimeout(skippedTimer);
        skippedTimer = null;
      }
      setDiag('대기 중');
      attachAdSubtreeObserver();
    } else {
      adSignature = '';
      detachAdSubtreeObserver();
      // 광고가 끝난 순간 확인 대기 중이었다면 성공으로 처리 (광고 종료 확인)
      if (pendingVerify) evaluatePendingVerification(true);
      resetAdAttemptState();
      if (!pendingVerify && lastDiag.indexOf('성공') !== 0) setDiag('대기 중');
      if (armedTimer) {
        disarmVoiceWatcher();
        showToast('광고가 끝났어요.');
      }
    }
    reconcileVoice();
    if (tickTimer) scheduleTick();
    updatePill();
  }

  // ---------------------------------------------------------------------------
  // 말로 스킵 (선택) — Web Speech API
  // ---------------------------------------------------------------------------
  function clearRestartTimer() {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  }

  function shouldListenNow() {
    if (!settingsLoaded) return false;
    if (!settings.voiceEnabled || !SpeechRecognitionCtor) return false;
    if (permissionDenied) return false;
    if (lastError === 'language-not-supported' || lastError === 'audio-capture') return false;
    if (settings.adOnly && !adShowing && !armedTimer) return false;
    return true;
  }

  function scheduleRestart(immediate) {
    if (restartTimer) return;
    if (!shouldListenNow()) {
      updatePill();
      return;
    }
    const delay = immediate ? 120 : restartDelay;
    restartDelay = Math.min(RESTART_MAX_DELAY, Math.round(restartDelay * 1.8));
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (!shouldListenNow()) {
        updatePill();
        return;
      }
      startRecognition();
    }, delay);
  }

  function detachRecognition(rec) {
    if (!rec) return;
    if (recognition === rec) recognition = null;
    recognitionStarting = false;
    recognitionActive = false;
    rec.onstart = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try { rec.abort(); } catch (e) { /* ignore */ }
  }

  function stopRecognition() {
    clearRestartTimer();
    const rec = recognition;
    if (rec) detachRecognition(rec);
    recognition = null;
    recognitionStarting = false;
    recognitionActive = false;
    updatePill();
  }

  function startRecognition() {
    if (!SpeechRecognitionCtor || !settings.voiceEnabled) return;
    if (!shouldListenNow()) return;
    if (recognitionActive || recognitionStarting || recognition) return;
    clearRestartTimer();

    let rec;
    try {
      rec = new SpeechRecognitionCtor();
    } catch (e) {
      lastError = 'init';
      updatePill();
      return;
    }
    rec.lang = settings.lang || 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    recognition = rec;
    recognitionStarting = true;

    rec.onstart = () => {
      if (recognition !== rec) return;
      recognitionStarting = false;
      recognitionActive = true;
      sessionStartedAt = now();
      if (networkErrorCount === 0) lastError = '';
      updatePill();
    };

    rec.onresult = (event) => {
      if (recognition !== rec) return;
      restartDelay = RESTART_BASE_DELAY;
      networkErrorCount = 0;
      lastError = '';
      handleRecognitionResult(event);
    };

    rec.onerror = (event) => {
      if (recognition !== rec) return;
      const code = event && event.error ? String(event.error) : 'unknown';
      recognitionStarting = false;
      recognitionActive = false;

      if (code === 'not-allowed' || code === 'service-not-allowed') {
        permissionDenied = true;
        lastError = code;
        detachRecognition(rec);
        updatePill();
        showToast('마이크 권한이 필요해요. 주소창의 마이크 아이콘에서 “허용”을 누르거나, 왼쪽 아래 배지를 클릭해 주세요.', 4600);
        return;
      }
      if (code === 'no-speech' || code === 'aborted') {
        // 조용한 상태 — onend 에서 자동 재시작
        return;
      }
      if (code === 'network') {
        networkErrorCount += 1;
        lastError = 'network';
        if (networkErrorCount === 3) {
          showToast('음성 인식 서버에 연결하지 못했어요. 네트워크를 확인해 주세요.', 3600);
        }
        updatePill();
        return;
      }
      if (code === 'language-not-supported') {
        lastError = code;
        updatePill();
        showToast('선택한 인식 언어를 사용할 수 없어요. 팝업에서 언어를 바꿔 주세요.', 3600);
        return;
      }
      if (code === 'audio-capture') {
        lastError = code;
        updatePill();
        showToast('마이크를 찾을 수 없어요. 마이크 연결을 확인해 주세요.', 3600);
        return;
      }
      lastError = code;
      updatePill();
    };

    rec.onend = () => {
      if (recognition !== rec) return;
      recognition = null;
      recognitionStarting = false;
      recognitionActive = false;
      const lived = sessionStartedAt ? now() - sessionStartedAt : 0;
      sessionStartedAt = 0;
      if (lived > 1500 && networkErrorCount === 0) restartDelay = RESTART_BASE_DELAY;
      updatePill();
      if (shouldListenNow()) scheduleRestart(false);
    };

    try {
      rec.start();
    } catch (e) {
      detachRecognition(rec);
      const message = String((e && e.message) || e || '');
      if (!/already started/i.test(message)) lastError = 'start';
      scheduleRestart(restartDelay <= RESTART_BASE_DELAY);
    }
  }

  function reconcileVoice() {
    if (!settingsLoaded) {
      updatePill();
      return;
    }
    if (!settings.voiceEnabled || !SpeechRecognitionCtor) {
      if (recognition || restartTimer) stopRecognition();
      else updatePill();
      return;
    }
    if (!shouldListenNow()) {
      if (recognition || restartTimer) stopRecognition();
      else updatePill();
      return;
    }
    if (!recognition && !recognitionActive && !recognitionStarting && !restartTimer) {
      startRecognition();
    }
    updatePill();
  }

  function handleRecognitionResult(event) {
    if (!settings.voiceEnabled) return;
    const results = event && event.results ? event.results : null;
    if (!results) return;
    const startIndex = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
    let matched = false;
    for (let i = startIndex; i < results.length && !matched; i++) {
      const result = results[i];
      if (!result) continue;
      for (let j = 0; j < result.length; j++) {
        const alternative = result[j];
        const transcript = alternative && alternative.transcript ? alternative.transcript : '';
        if (!transcript) continue;
        if (matchesAnyKeyword(transcript)) {
          matched = true;
          break;
        }
      }
    }
    if (matched) handleKeywordHeard();
  }

  function matchesAnyKeyword(transcript) {
    const normalized = normalizeText(transcript);
    if (!normalized) return false;
    for (let i = 0; i < activeKeywords.length; i++) {
      const keyword = activeKeywords[i];
      if (keyword && normalized.indexOf(keyword) !== -1) return true;
    }
    return false;
  }

  function handleKeywordHeard() {
    if (!settings.voiceEnabled) return;
    syncAdState();
    const t = now();
    if (pendingVerify) return;
    if (trustedClickInFlight) return;
    if (t - lastSkipClickAt < CLICK_COOLDOWN_MS) return;
    if (armedTimer) return;

    const button = findSkipButton();
    if (button) {
      attemptSkipClickSmart(button, 'voice', null);
      return;
    }
    if (adShowing) {
      if (settings.autoSkip) {
        showToast('스킵 버튼이 아직 없어요. 버튼이 뜨는 대로 자동으로 누를게요.');
        updatePill();
      } else {
        armVoiceWatcher();
      }
      return;
    }
    showToast('지금은 광고가 아니에요.');
    updatePill();
  }

  function armVoiceWatcher() {
    if (armedTimer) return;
    showToast('스킵 대기 중 (버튼 생성 시 자동 클릭)', 2200);
    const deadline = now() + ARM_WINDOW_MS;
    const tick = () => {
      if (pendingVerify || trustedClickInFlight) {
        disarmVoiceWatcher();
        return true;
      }
      if (now() - lastSkipClickAt < CLICK_COOLDOWN_MS) {
        disarmVoiceWatcher();
        return true;
      }
      const button = findSkipButton();
      if (button) return attemptSkipClickSmart(button, 'voice', null);
      if (now() >= deadline) {
        disarmVoiceWatcher();
        if (isAdShowing()) showToast('스킵 버튼이 아직 나타나지 않았어요. 광고가 끝날 때까지 기다려 주세요.', 2600);
        else showToast('광고가 끝났어요.');
        updatePill();
        return true;
      }
      return false;
    };
    armedPoll = setInterval(() => {
      if (tick()) updatePill();
    }, ARM_POLL_MS);
    armedTimer = setTimeout(() => {
      tick();
    }, ARM_WINDOW_MS + 80);
    updatePill();
  }

  function disarmVoiceWatcher() {
    if (armedPoll) {
      clearInterval(armedPoll);
      armedPoll = null;
    }
    if (armedTimer) {
      clearTimeout(armedTimer);
      armedTimer = null;
    }
  }

  function installGestureRetry() {
    const retry = () => {
      if (!settingsLoaded || !settings.voiceEnabled || !SpeechRecognitionCtor) return;
      const needsPermission = permissionDenied;
      const blockingError = lastError === 'audio-capture' || lastError === 'not-allowed' ||
        lastError === 'service-not-allowed' || lastError === 'start' || lastError === 'init';
      if (!needsPermission && !blockingError) return;
      permissionDenied = false;
      lastError = '';
      restartDelay = RESTART_BASE_DELAY;
      reconcileVoice();
    };
    document.addEventListener('pointerdown', retry, true);
    document.addEventListener('keydown', retry, true);
  }

  // ---------------------------------------------------------------------------
  // 상태 계산
  // ---------------------------------------------------------------------------
  function computeStatus() {
    if (!settingsLoaded) {
      return { key: 'starting', label: '준비 중…', detail: '설정을 불러오는 중이에요.' };
    }
    const voiceOn = settings.voiceEnabled && Boolean(SpeechRecognitionCtor);
    const anyOn = settings.autoSkip || settings.voiceEnabled;
    if (!anyOn) {
      return { key: 'off', label: '꺼짐', detail: '자동 스킵을 켜면 스킵 버튼이 뜰 때 바로 넘겨요.' };
    }
    if (skippedTimer) {
      return { key: 'skipped', label: '스킵 완료', detail: '광고를 넘겼어요! 영상이 이어서 재생돼요.' };
    }
    if (settings.voiceEnabled && !SpeechRecognitionCtor) {
      if (!settings.autoSkip) {
        return { key: 'voiceError', label: '지원 안 됨', detail: '이 브라우저는 음성 인식을 지원하지 않아요. Chrome 최신 버전을 사용해 주세요.' };
      }
      if (adShowing) {
        return { key: 'adWaiting', label: '광고 감지 · 스킵 대기', detail: '스킵 버튼이 뜨는 즉시 자동으로 누를게요.' };
      }
      return { key: 'autoOn', label: '자동 스킵 켜짐', detail: '이 브라우저는 말로 스킵(음성 인식)을 지원하지 않아요. 자동 스킵은 정상 동작해요.' };
    }
    if (voiceOn && permissionDenied) {
      return {
        key: 'permission',
        label: '마이크 권한 필요',
        detail: '주소창의 마이크 아이콘에서 “허용”을 누르거나, 유튜브 왼쪽 아래 배지를 클릭해 주세요.'
      };
    }
    if (voiceOn && (lastError === 'audio-capture' || lastError === 'language-not-supported')) {
      return {
        key: 'voiceError',
        label: '마이크 오류',
        detail: lastError === 'audio-capture'
          ? '마이크를 찾을 수 없어요. 마이크 연결을 확인해 주세요.'
          : '선택한 인식 언어를 사용할 수 없어요. 팝업에서 언어를 바꿔 주세요.'
      };
    }
    if (voiceOn && lastError === 'network' && !recognitionActive) {
      return {
        key: 'voiceError',
        label: '연결 재시도 중',
        detail: '음성 인식 서버에 다시 연결하는 중이에요. 네트워크를 확인해 주세요.'
      };
    }
    if (adShowing) {
      if (settings.autoSkip) {
        if (isAdAttemptsExhausted()) {
          return {
            key: 'adStuck',
            label: '스킵 무반응 (수동 클릭 필요)',
            detail: '스킵 버튼이 보이지만 자동 클릭이 반영되지 않았어요. 스킵 버튼을 직접 눌러 주세요.'
          };
        }
        if (pendingVerify || trustedClickInFlight) {
          return {
            key: 'adVerifying',
            label: pendingVerify ? '스킵 확인 중…' : '스킵 버튼 누르는 중…',
            detail: pendingVerify
              ? '스킵 버튼을 눌렀어요. 광고가 넘어가는지 확인하고 있어요.'
              : '안내 막대가 자리를 잡은 뒤 스킵 버튼 위치를 다시 확인해 누르고 있어요.'
          };
        }
        if (isAdPaused()) {
          return {
            key: 'adPaused',
            label: '영상 일시정지 중',
            detail: '영상이 일시정지 상태예요. 재생하면 스킵 버튼이 뜨는 즉시 자동으로 누를게요.'
          };
        }
        const extra = voiceOn && recognitionActive ? ' 말로 “스킵”도 듣고 있어요.' : '';
        return { key: 'adWaiting', label: '광고 감지 · 스킵 대기', detail: '스킵 버튼이 뜨는 즉시 자동으로 누를게요.' + extra };
      }
      if (voiceOn && recognitionActive) {
        return { key: 'voiceListening', label: '듣는 중', detail: '광고 재생 중 · “스킵”이라고 말하면 스킵 버튼을 눌러요.' };
      }
      if (voiceOn) {
        return { key: 'voiceStarting', label: '마이크 켜는 중…', detail: '잠시만 기다려 주세요.' };
      }
    }
    if (voiceOn) {
      if (recognitionActive) {
        return { key: 'voiceListening', label: '듣는 중', detail: '“스킵”이라고 말해 보세요. (지금은 광고가 아니에요)' };
      }
      if (settings.adOnly && !adShowing) {
        return { key: 'voiceWaitingAd', label: '광고 대기', detail: '광고가 시작되면 마이크를 켜고 “스킵”을 들어요.' };
      }
      return { key: 'voiceStarting', label: '마이크 켜는 중…', detail: '잠시만 기다려 주세요.' };
    }
    return { key: 'autoOn', label: '자동 스킵 켜짐', detail: '광고가 시작되면 스킵 버튼이 뜨는 즉시 자동으로 눌러요.' };
  }

  const PILL_LABELS = {
    starting: '준비 중…',
    off: '꺼짐',
    skipped: '스킵 완료',
    adWaiting: '광고 감지 · 대기',
    adVerifying: '스킵 확인 중',
    adPaused: '영상 일시정지',
    adStuck: '수동 클릭 필요',
    autoOn: '켜짐',
    voiceListening: '듣는 중',
    voiceWaitingAd: '광고 대기',
    voiceStarting: '마이크 켜는 중…',
    permission: '마이크 권한 필요',
    voiceError: '마이크 오류'
  };

  function buildStatusPayload() {
    const status = computeStatus();
    rolloverStats();
    return {
      ok: true,
      status: status.key,
      label: status.label,
      detail: status.detail || '',
      autoSkip: settings.autoSkip,
      voiceEnabled: settings.voiceEnabled,
      adOnly: settings.adOnly,
      lang: settings.lang,
      keywords: settings.keywords.slice(),
      showBadge: settings.showBadge,
      seekFallback: settings.seekFallback,
      trustedClick: settings.trustedClick,
      adShowing: adShowing,
      lastDiag: lastDiag,
      attempts: adAttemptCount,
      maxAttempts: getMaxAttempts(),
      supported: Boolean(SpeechRecognitionCtor),
      recognitionActive: recognitionActive,
      permissionDenied: permissionDenied,
      lastError: lastError,
      lastSkipClickAt: lastSkipClickAt,
      stats: { total: skipStats.total, today: skipStats.today, day: skipStats.day }
    };
  }

  // ---------------------------------------------------------------------------
  // 화면 위젯 (왼쪽 아래 상태 배지 + 토스트)
  // ---------------------------------------------------------------------------
  function ensureUi() {
    if (!document.documentElement) return;
    // (v1.0.6) showBadge는 항상 false로 고정되어 상태 배지(#yvs-pill)를 만들지 않습니다.
    if (!pillEl && settings.showBadge) {
      const pill = document.createElement('div');
      pill.id = 'yvs-pill';
      pill.setAttribute('role', 'button');
      pill.setAttribute('tabindex', '0');
      pill.setAttribute('data-status', 'off');
      const dot = document.createElement('span');
      dot.className = 'yvs-dot';
      const label = document.createElement('span');
      label.className = 'yvs-text';
      label.textContent = '자동 스킵 · 준비 중…';
      pill.appendChild(dot);
      pill.appendChild(label);
      pill.addEventListener('click', handlePillClick);
      pill.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handlePillClick(event);
        }
      });
      document.documentElement.appendChild(pill);
      pillEl = pill;
      pillTextEl = label;
    }
    if (!toastEl) {
      const toast = document.createElement('div');
      toast.id = 'yvs-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.documentElement.appendChild(toast);
      toastEl = toast;
    }
  }

  function showToast(message, duration) {
    ensureUi();
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('yvs-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      if (toastEl) toastEl.classList.remove('yvs-show');
    }, typeof duration === 'number' ? duration : 2800);
  }

  function hideBadgePill() {
    // (v1.0.6) 유튜브 화면 왼쪽 아래 상태 배지(#yvs-pill)를 항상 숨기고,
    // 페이지에 남아 있는 #yvs-pill 이 있으면 제거합니다.
    if (pillEl) {
      pillEl.classList.add('yvs-hidden');
      pillEl.style.setProperty('display', 'none', 'important');
    }
    try {
      const pills = document.querySelectorAll('#yvs-pill');
      for (let i = 0; i < pills.length; i++) {
        if (pills[i] !== pillEl) pills[i].remove();
      }
    } catch (e) { /* ignore */ }
  }

  function updatePill() {
    ensureUi();
    hideBadgePill();
    if (!pillEl) return;
    if (!settings.showBadge) {
      pillEl.classList.add('yvs-hidden');
      pillEl.style.setProperty('display', 'none', 'important');
      return;
    }
    pillEl.classList.remove('yvs-hidden');
    const status = computeStatus();
    pillEl.setAttribute('data-status', status.key);
    const prefix = (settings.voiceEnabled && !settings.autoSkip) ? '말로 스킵' : '자동 스킵';
    const shortLabel = PILL_LABELS[status.key] || status.label;
    const text = prefix + ' · ' + shortLabel;
    if (pillTextEl.textContent !== text) pillTextEl.textContent = text;
    const hint = settings.autoSkip ? '클릭하면 자동 스킵 끄기' : '클릭하면 자동 스킵 켜기';
    pillEl.setAttribute('title', 'YouTube Auto Skip: ' + status.label + ' · ' + hint);
    pillEl.setAttribute('aria-label', 'YouTube Auto Skip 상태: ' + status.label + ', ' + hint);
  }

  function handlePillClick(event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (!settingsLoaded) return;
    const next = !settings.autoSkip;
    settings = Object.assign({}, settings, { autoSkip: next });
    persist({ autoSkip: next });
    if (next) {
      showToast('자동 스킵을 켰어요. 스킵 버튼이 뜨면 바로 누를게요.');
      runAutoChecks('pill');
    } else {
      showToast(settings.voiceEnabled
        ? '자동 스킵을 껐어요. 말로 스킵은 그대로 동작해요.'
        : '자동 스킵을 껐어요. 팝업에서 다시 켤 수 있어요.');
    }
    updatePill();
  }

  // ---------------------------------------------------------------------------
  // SPA 탐색 · 탭 가시성
  // ---------------------------------------------------------------------------
  function handleNavigate() {
    disarmVoiceWatcher();
    cancelPendingVerify();
    resetAdAttemptState();
    adSessionSeq += 1;
    adSignature = '';
    setDiag('대기 중');
    if (skippedTimer) {
      clearTimeout(skippedTimer);
      skippedTimer = null;
    }
    lastSkipClickAt = 0;
    restartDelay = RESTART_BASE_DELAY;
    networkErrorCount = 0;
    if (lastError === 'network' || lastError === 'language-not-supported' || lastError === 'start' || lastError === 'init') {
      lastError = '';
    }
    stopRecognition();
    attachPlayerObserver();
    syncAdState();
    reconcileVoice();
    runAutoChecks('nav');
    updatePill();
  }

  function handleVisibilityChange() {
    if (document.hidden) return;
    if (!settingsLoaded) return;
    restartDelay = RESTART_BASE_DELAY;
    syncAdState();
    runAutoChecks('visible');
    reconcileVoice();
  }

  // ---------------------------------------------------------------------------
  // 저장소 · 메시지
  // ---------------------------------------------------------------------------
  function installStorageListener() {
    if (!chrome.storage || !chrome.storage.onChanged) return;
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes.skipStats) {
        // 팝업의 "초기화" 등 다른 컨텍스트에서 스킵 횟수를 바꾼 경우 메모리 값도 맞춥니다.
        const stored = changes.skipStats.newValue;
        if (stored && typeof stored === 'object') {
          skipStats = {
            total: Number(stored.total) || 0,
            today: Number(stored.today) || 0,
            day: typeof stored.day === 'string' ? stored.day : ''
          };
        } else {
          skipStats = { total: 0, today: 0, day: dayKey() };
        }
        rolloverStats();
        updatePill();
        return;
      }
      if (areaName !== 'sync') return;
      if (!changes.autoSkip && !changes.voiceEnabled &&
        !changes.adOnly && !changes.lang && !changes.keywords &&
        !changes.showBadge && !changes.seekFallback && !changes.trustedClick) return;
      loadSettings();
    });
  }

  // 반환값: 비동기로 응답할 것이면 true (chrome.runtime.onMessage가 true를 반환해야 함)
  function respondTestSkip(sendResponse) {
    syncAdState();
    const t = now();
    const reply = (result) => sendResponse(Object.assign(buildStatusPayload(), result));

    if (pendingVerify) {
      reply({ clicked: false, reason: 'verifying', message: '스킵 버튼을 누른 결과를 확인하는 중이에요.' });
      return false;
    }
    if (trustedClickInFlight) {
      reply({ clicked: false, reason: 'verifying', message: '진짜 마우스 클릭을 준비하는 중이에요. 잠시 후 다시 시도해 주세요.' });
      return false;
    }
    if (t - lastSkipClickAt < CLICK_COOLDOWN_MS) {
      reply({ clicked: false, reason: 'cooldown', message: '방금 스킵을 시도했어요. 잠시 후 다시 시도해 주세요.' });
      return false;
    }

    // 수동 테스트는 영상 일시정지·자동 시도 횟수 제한과 관계없이 동작합니다.
    const button = findSkipButton();
    if (!button) {
      if (adShowing) {
        reply({ clicked: false, reason: 'armed', message: '스킵 버튼이 아직 없어요. 버튼이 뜨는 대로 자동으로 누를게요.' });
      } else {
        reply({ clicked: false, reason: 'no-ad', message: '지금은 스킵할 광고가 없어요.' });
      }
      return false;
    }

    if (settings.trustedClick) {
      // v1.0.4: 자동 스킵과 같은 attach → 레이아웃 안정화 → 재조회 → 히트 테스트 → 클릭 흐름을 씁니다.
      runTrustedClickFlow(button, 'test', null)
        .then((result) => {
          try { reply(result); } catch (e2) { /* 팝업이 닫힘 */ }
        })
        .catch(() => {
          try { reply({ clicked: false, reason: 'click-failed', message: '스킵 버튼을 누르지 못했어요.' }); } catch (e2) { /* ignore */ }
        });
      return true;
    }

    const ok = attemptSkipClick(button, 'test', null);
    reply(ok
      ? { clicked: true, reason: 'clicked', message: '스킵 버튼을 눌렀어요. 반영되는지 확인 중이에요.' }
      : { clicked: false, reason: 'click-failed', message: '스킵 버튼을 누르지 못했어요.' });
    return false;
  }

  function installMessageListener() {
    if (!chrome.runtime || !chrome.runtime.onMessage) return;
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || typeof message !== 'object') return undefined;
      if (message.type === 'GET_STATUS') {
        sendResponse(buildStatusPayload());
        return undefined;
      }
      if (message.type === 'TEST_SKIP') {
        const asyncReply = respondTestSkip(sendResponse);
        return asyncReply === true ? true : undefined;
      }
      if (message.type === 'RESET_STATS') {
        resetStats();
        sendResponse(buildStatusPayload());
        return undefined;
      }
      if (message.type === 'SETTINGS_UPDATED') {
        loadSettings().then(() => {
          sendResponse(buildStatusPayload());
        }).catch(() => {
          sendResponse(buildStatusPayload());
        });
        return true;
      }
      return undefined;
    });
  }

  // ---------------------------------------------------------------------------
  // 시작
  // ---------------------------------------------------------------------------
  function init() {
    activeKeywords = buildActiveKeywords(settings.keywords);
    ensureUi();
    installGestureRetry();
    installStorageListener();
    installMessageListener();
    setupBodyObserver();
    attachPlayerObserver();
    window.addEventListener('yt-navigate-finish', handleNavigate, true);
    document.addEventListener('visibilitychange', handleVisibilityChange, false);
    window.addEventListener('focus', handleVisibilityChange, false);
    loadStats();
    updatePill();
    loadSettings().then(() => {
      attachPlayerObserver();
      syncAdState();
      runAutoChecks('init');
      scheduleTick();
      reconcileVoice();
      updatePill();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
