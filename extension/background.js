/*!
 * YouTube Auto Skip (자동·말로 스킵) — background.js (Manifest V3 service worker, v1.0.4)
 *
 * v1.0.3 라이브 문제(확정): content.js가 스킵 버튼 좌표를 먼저 잰 뒤 chrome.debugger.attach()를
 * 호출했는데, attach 순간 Chrome 상단에 "디버깅 시작" 안내 막대가 나타나며 뷰포트 전체가
 * 아래로 ~36–48px 내려앉았습니다. 그래서 예전 좌표(y)가 스킵 버튼이 아니라 그 위의 <video>를
 * 눌러, 스킵 대신 영상을 일시정지시켰습니다.
 *
 * v1.0.4는 순서를 바꿉니다:
 *   1) DEBUGGER_ATTACH — 디버거를 먼저 붙여 안내 막대를 나타나게 하고, 3초 안전 자동 해제 예약
 *   2) content.js가 안내 막대가 자리를 잡은 뒤(findSkipButton 재조회 + elementFromPoint 히트 테스트)
 *      "정말 스킵 버튼인" 좌표만 골라
 *   3) DEBUGGER_CLICK — 그 좌표만 mouseMoved → mousePressed → mouseReleased 후 해제
 *   4) 취소 시 DEBUGGER_DETACH — 안전 타이머를 취소하고 해제
 *
 * - 탭별 직렬 큐(tabQueues)로 같은 탭에 대한 attach/sendCommand/detach가 겹치지 않게 합니다.
 * - DEBUGGER_ATTACH 뒤 content.js가 후속 메시지를 보내지 않아도 탭이 붙은 채 남지 않도록
 *   3초 안전 자동 해제 타이머(safetyTimers)를 둡니다.
 * - attach가 "이미 붙어 있음"으로 실패하면 그대로 진행하고(already), detach의 "not attached"
 *   오류는 조용히 무시합니다(다른 디버거 세션은 끊지 않음).
 */
'use strict';

const VERSION = '1.0.4';
const PROTOCOL_VERSION = '1.3';

// 진짜 클릭 타이밍 (ms)
const MOVE_TO_PRESS_MS = 25;         // mouseMoved → mousePressed
const PRESS_TO_RELEASE_MS = 40;      // mousePressed → mouseReleased
const RELEASE_SETTLE_MS = 150;       // mouseReleased 후 detach까지
const SAFETY_AUTO_DETACH_MS = 3000;  // DEBUGGER_ATTACH 뒤 후속 메시지가 없을 때 강제 해제
const MAX_COORD = 100000;

// tabId → 직렬 큐의 꼬리 Promise
const tabQueues = new Map();
// tabId → 안전 자동 해제 타이머 id
const safetyTimers = new Map();
// tabId → attach 세대 번호 (오래된 안전 타이머가 새 세션을 해제하지 않도록)
const attachGenerations = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readLastError() {
  try {
    return chrome.runtime && chrome.runtime.lastError
      ? String(chrome.runtime.lastError.message || '')
      : '';
  } catch (e) {
    return '';
  }
}

function debuggerAttach(tabId) {
  return new Promise((resolve) => {
    try {
      chrome.debugger.attach({ tabId: tabId }, PROTOCOL_VERSION, () => {
        const err = readLastError();
        if (!err) {
          resolve({ ok: true, already: false });
          return;
        }
        if (/already attached/i.test(err)) {
          // DEBUGGER_ATTACH에서 이미 붙였거나 이미 이 확장이 붙어 있음 → 그대로 진행
          resolve({ ok: true, already: true });
          return;
        }
        resolve({ ok: false, error: err });
      });
    } catch (e) {
      resolve({ ok: false, error: String((e && e.message) || e || 'attach 실패') });
    }
  });
}

function debuggerDetach(tabId) {
  return new Promise((resolve) => {
    try {
      chrome.debugger.detach({ tabId: tabId }, () => {
        // "Debugger is not attached" 등은 조용히 무시 (다른 디버거 세션은 건드리지 않음)
        void readLastError();
        resolve();
      });
    } catch (e) {
      resolve();
    }
  });
}

function debuggerSend(tabId, method, params) {
  return new Promise((resolve, reject) => {
    try {
      chrome.debugger.sendCommand({ tabId: tabId }, method, params, (result) => {
        const err = readLastError();
        if (err) {
          reject(new Error(err));
          return;
        }
        resolve(result);
      });
    } catch (e) {
      reject(new Error(String((e && e.message) || e || 'sendCommand 실패')));
    }
  });
}

// 탭별 직렬 큐: 같은 탭에서 attach/sendCommand/detach가 동시에 겹치지 않게 합니다.
function enqueueForTab(tabId, task) {
  const prev = tabQueues.get(tabId) || Promise.resolve();
  const run = prev.then(() => task(), () => task());
  const tail = run.then(() => undefined, () => undefined);
  tabQueues.set(tabId, tail);
  tail.then(() => {
    if (tabQueues.get(tabId) === tail) tabQueues.delete(tabId);
  });
  return run;
}

function nextGeneration(tabId) {
  const next = (attachGenerations.get(tabId) || 0) + 1;
  attachGenerations.set(tabId, next);
  return next;
}

function clearSafetyTimer(tabId) {
  const timer = safetyTimers.get(tabId);
  if (timer) {
    clearTimeout(timer);
    safetyTimers.delete(tabId);
  }
}

// DEBUGGER_ATTACH 뒤 3초 안에 DEBUGGER_CLICK / DEBUGGER_DETACH가 오지 않으면
// 탭이 디버거에 붙은 채 남지 않도록 자동으로 해제합니다.
function scheduleSafetyDetach(tabId) {
  clearSafetyTimer(tabId);
  const gen = attachGenerations.get(tabId) || 0;
  const timer = setTimeout(() => {
    if (safetyTimers.get(tabId) === timer) safetyTimers.delete(tabId);
    if ((attachGenerations.get(tabId) || 0) !== gen) return;
    enqueueForTab(tabId, async () => {
      if ((attachGenerations.get(tabId) || 0) !== gen) return;
      nextGeneration(tabId);
      await debuggerDetach(tabId);
    }).catch(() => {});
  }, SAFETY_AUTO_DETACH_MS);
  safetyTimers.set(tabId, timer);
}

// 1) DEBUGGER_ATTACH — 디버거를 붙이고 3초 안전 자동 해제를 예약합니다.
async function performAttach(tabId) {
  const attach = await debuggerAttach(tabId);
  if (!attach.ok) {
    return { ok: false, error: attach.error || 'attach 실패' };
  }
  nextGeneration(tabId);
  scheduleSafetyDetach(tabId);
  return { ok: true, already: attach.already };
}

// 2) DEBUGGER_CLICK — 이미 붙어 있는 디버거로 (필요하면 다시 붙여)
//    mouseMoved → mousePressed → mouseReleased → ~150ms 대기 → 해제.
async function performClick(tabId, x, y) {
  clearSafetyTimer(tabId);
  nextGeneration(tabId);
  const attach = await debuggerAttach(tabId);
  if (!attach.ok) {
    return { ok: false, error: attach.error || 'attach 실패' };
  }
  // 클릭 도중 서비스 워커가 예기치 않게 멈춰도 탭이 붙은 채 남지 않도록 안전 타이머를 다시 겁니다.
  scheduleSafetyDetach(tabId);
  try {
    await debuggerSend(tabId, 'Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: x,
      y: y,
      button: 'none'
    });
    await sleep(MOVE_TO_PRESS_MS);
    await debuggerSend(tabId, 'Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: x,
      y: y,
      button: 'left',
      buttons: 1,
      clickCount: 1
    });
    await sleep(PRESS_TO_RELEASE_MS);
    await debuggerSend(tabId, 'Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: x,
      y: y,
      button: 'left',
      buttons: 0,
      clickCount: 1
    });
    await sleep(RELEASE_SETTLE_MS);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e || '마우스 이벤트 실패') };
  } finally {
    clearSafetyTimer(tabId);
    // 안내 막대가 오래 떠 있지 않도록 클릭 직후 바로 해제합니다.
    await debuggerDetach(tabId);
  }
}

// 3) DEBUGGER_DETACH — 히트 테스트 실패 등으로 클릭을 취소했을 때 안전 타이머를 취소하고 해제합니다.
async function performDetach(tabId) {
  clearSafetyTimer(tabId);
  nextGeneration(tabId);
  await debuggerDetach(tabId);
  return { ok: true };
}

function isValidCoord(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_COORD;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return undefined;

  if (message.type === 'PING_BG') {
    sendResponse({ ok: true, version: VERSION });
    return undefined;
  }

  const type = message.type;
  if (type !== 'DEBUGGER_ATTACH' && type !== 'DEBUGGER_CLICK' && type !== 'DEBUGGER_DETACH') {
    return undefined;
  }

  const tab = sender && sender.tab ? sender.tab : null;
  const tabId = tab && typeof tab.id === 'number' ? tab.id : null;

  if (tabId === null || tabId < 0) {
    sendResponse({ ok: false, error: '탭 정보를 찾을 수 없습니다' });
    return undefined;
  }

  let task;
  if (type === 'DEBUGGER_ATTACH') {
    task = () => performAttach(tabId);
  } else if (type === 'DEBUGGER_CLICK') {
    const x = message.x;
    const y = message.y;
    if (!isValidCoord(x) || !isValidCoord(y)) {
      sendResponse({ ok: false, error: '좌표가 올바르지 않습니다' });
      return undefined;
    }
    task = () => performClick(tabId, Math.round(x), Math.round(y));
  } else {
    task = () => performDetach(tabId);
  }

  enqueueForTab(tabId, task)
    .then((result) => {
      try { sendResponse(result); } catch (e) { /* 응답 채널이 이미 닫힘 */ }
    })
    .catch((err) => {
      const msg = String((err && err.message) || err || '알 수 없는 오류');
      try { sendResponse({ ok: false, error: msg }); } catch (e) { /* ignore */ }
    });
  return true; // 비동기 응답
});

// 사용자가 안내 막대에서 직접 해제하는 등 디버거가 떨어지면 안전 타이머를 정리합니다.
if (chrome.debugger && chrome.debugger.onDetach) {
  chrome.debugger.onDetach.addListener((source) => {
    const tabId = source && typeof source.tabId === 'number' ? source.tabId : null;
    if (tabId === null) return;
    clearSafetyTimer(tabId);
  });
}
