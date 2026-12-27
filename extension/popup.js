/* YouTube Auto Skip — popup.js (v1.0.6) */
(() => {
  'use strict';

  // 저장소 기본값. v1.0.5 팝업에는 autoSkip 스위치만 두고,
  // 나머지 동작 값은 v1.0.4에서 잘 동작하던 기본값으로 고정합니다.
  // (v1.0.6부터 showBadge는 false — 유튜브 화면 왼쪽 아래 상태 배지를 표시하지 않음)
  const SYNC_DEFAULTS = {
    autoSkip: true,
    voiceEnabled: false,
    adOnly: false,
    lang: 'ko-KR',
    keywords: ['스킵', 'skip', '건너뛰기', '넘겨'],
    showBadge: false,
    seekFallback: true,
    trustedClick: true
  };

  // 팝업에서 고를 수 없게 된 동작 값 — 언제나 고정값으로 맞춥니다.
  const FIXED_SETTINGS = {
    trustedClick: true,
    seekFallback: true,
    showBadge: false,
    voiceEnabled: false
  };

  // 상태 키 → 점 색상 클래스
  const STATUS_DOT = {
    starting: 'waiting',
    off: 'off',
    skipped: 'on',
    adWaiting: 'waiting',
    adVerifying: 'waiting',
    adPaused: 'waiting',
    adStuck: 'warn',
    autoOn: 'on',
    voiceListening: 'listening',
    voiceWaitingAd: 'waiting',
    voiceStarting: 'waiting',
    permission: 'warn',
    voiceError: 'warn'
  };

  const el = {};
  let settings = { autoSkip: true };
  let activeTabId = null;
  let activeTabUrl = '';
  let pollTimer = null;
  let refreshing = false;
  let lastLocalChangeAt = 0;
  let resetStatsTimer = null;

  // ---------------------------------------------------------------------------
  // 설정
  // ---------------------------------------------------------------------------
  function loadSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(SYNC_DEFAULTS, (stored) => {
          if (chrome.runtime.lastError) {
            resolve({ autoSkip: true });
            return;
          }
          const src = stored || {};

          // 예전 버전에서 꺼 두었거나 켜 두었던 고정 옵션이 남아 있으면
          // 고정값(v1.0.6: showBadge: false 포함)으로 되돌립니다.
          const patch = {};
          let needsFix = false;
          Object.keys(FIXED_SETTINGS).forEach((key) => {
            if (src[key] !== FIXED_SETTINGS[key]) {
              patch[key] = FIXED_SETTINGS[key];
              needsFix = true;
            }
          });
          if (needsFix) {
            try {
              chrome.storage.sync.set(patch, () => { void chrome.runtime.lastError; });
            } catch (e) { /* ignore */ }
          }

          resolve({ autoSkip: src.autoSkip !== false });
        });
      } catch (e) {
        resolve({ autoSkip: true });
      }
    });
  }

  function save(partial) {
    lastLocalChangeAt = Date.now();
    try {
      chrome.storage.sync.set(partial, () => { void chrome.runtime.lastError; });
    } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------------------
  // 화면 그리기
  // ---------------------------------------------------------------------------
  function renderAutoSkipToggle() {
    el.autoSkipToggle.checked = settings.autoSkip;
    el.autoSkipLabel.textContent = settings.autoSkip ? '켜짐' : '꺼짐';
    el.autoSkipLabel.classList.toggle('on', settings.autoSkip);
  }

  function renderNotYouTube() {
    el.statusDot.className = 'dot dot-off';
    if (isYouTubeUrl(activeTabUrl)) {
      el.statusLabel.textContent = '유튜브 페이지 준비 안 됨';
      el.statusDetail.textContent = '유튜브 페이지를 새로고침한 뒤 다시 열어 주세요.';
    } else {
      el.statusLabel.textContent = '유튜브 탭에서 사용하세요';
      el.statusDetail.textContent = '유튜브 영상을 연 탭에서 열면 상태가 여기에 표시돼요.';
    }
  }

  function renderStatus(status) {
    const dotClass = STATUS_DOT[status.status] || 'off';
    el.statusDot.className = 'dot dot-' + dotClass;
    el.statusLabel.textContent = status.label || status.status || '상태';
    el.statusDetail.textContent = status.detail || '';

    // 유튜브 화면의 상태 배지에서 자동 스킵을 껐다 켠 경우 팝업 토글도 맞춰 줌
    if (Date.now() - lastLocalChangeAt > 1000) {
      if (typeof status.autoSkip === 'boolean' && status.autoSkip !== settings.autoSkip) {
        settings.autoSkip = status.autoSkip;
        renderAutoSkipToggle();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 탭 연결
  // ---------------------------------------------------------------------------
  function findActiveTab() {
    return new Promise((resolve) => {
      try {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          const tab = tabs && tabs[0] ? tabs[0] : null;
          activeTabId = tab ? tab.id : null;
          activeTabUrl = tab && tab.url ? tab.url : '';
          resolve(tab);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function sendToTab(message) {
    return new Promise((resolve) => {
      if (activeTabId === null || activeTabId === undefined) {
        resolve(null);
        return;
      }
      try {
        chrome.tabs.sendMessage(activeTabId, message, (response) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(response || null);
        });
      } catch (e) {
        resolve(null);
      }
    });
  }

  function notifyTab() {
    if (activeTabId === null || activeTabId === undefined) return;
    try {
      chrome.tabs.sendMessage(activeTabId, { type: 'SETTINGS_UPDATED' }, () => {
        void chrome.runtime.lastError;
        refreshStatus();
      });
    } catch (e) { /* ignore */ }
  }

  function isYouTubeUrl(url) {
    return /^https:\/\/www\.youtube\.com\//.test(String(url || ''));
  }

  async function refreshStatus() {
    const status = await sendToTab({ type: 'GET_STATUS' });
    if (!status || !status.ok) {
      renderNotYouTube();
      return;
    }
    renderStatus(status);
  }

  // ---------------------------------------------------------------------------
  // 스킵 횟수 (chrome.storage.local)
  // ---------------------------------------------------------------------------
  function dayKey(date) {
    const d = date || new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function refreshStats() {
    if (!chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get(['skipStats'], (result) => {
        if (chrome.runtime.lastError) return;
        const stored = result && result.skipStats ? result.skipStats : {};
        const total = Number(stored.total) || 0;
        const today = stored.day === dayKey() ? (Number(stored.today) || 0) : 0;
        el.statToday.textContent = today.toLocaleString('ko-KR');
        el.statTotal.textContent = total.toLocaleString('ko-KR');
      });
    } catch (e) { /* ignore */ }
  }

  function resetStatsCounters() {
    const payload = { total: 0, today: 0, day: dayKey() };
    try {
      if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ skipStats: payload }, () => {
          void chrome.runtime.lastError;
          refreshStats();
        });
      }
    } catch (e) { /* ignore */ }
    // 열려 있는 유튜브 탭의 메모리 카운터도 함께 초기화
    sendToTab({ type: 'RESET_STATS' }).then(() => refreshStatus());
    el.statToday.textContent = '0';
    el.statTotal.textContent = '0';
    if (el.resetStatsBtn) {
      el.resetStatsBtn.textContent = '초기화됨';
      el.resetStatsBtn.classList.add('done');
      if (resetStatsTimer) clearTimeout(resetStatsTimer);
      resetStatsTimer = setTimeout(() => {
        resetStatsTimer = null;
        if (!el.resetStatsBtn) return;
        el.resetStatsBtn.textContent = '초기화';
        el.resetStatsBtn.classList.remove('done');
      }, 1300);
    }
  }

  // ---------------------------------------------------------------------------
  // 이벤트
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.autoSkipToggle.addEventListener('change', () => {
      settings.autoSkip = el.autoSkipToggle.checked;
      renderAutoSkipToggle();
      save({ autoSkip: settings.autoSkip });
      notifyTab();
    });

    el.resetStatsBtn.addEventListener('click', resetStatsCounters);
  }

  async function poll() {
    if (refreshing) return;
    refreshing = true;
    try {
      await refreshStatus();
      refreshStats();
    } finally {
      refreshing = false;
    }
  }

  async function init() {
    el.autoSkipToggle = document.getElementById('autoSkipToggle');
    el.autoSkipLabel = document.getElementById('autoSkipLabel');
    el.statusDot = document.getElementById('statusDot');
    el.statusLabel = document.getElementById('statusLabel');
    el.statusDetail = document.getElementById('statusDetail');
    el.statToday = document.getElementById('statToday');
    el.statTotal = document.getElementById('statTotal');
    el.resetStatsBtn = document.getElementById('resetStatsBtn');

    settings = await loadSettings();
    renderAutoSkipToggle();
    bindEvents();
    await findActiveTab();
    await refreshStatus();
    refreshStats();
    pollTimer = setInterval(poll, 800);
    window.addEventListener('unload', () => {
      if (pollTimer) clearInterval(pollTimer);
    });
  }

  init();
})();
