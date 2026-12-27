# YouTube Auto Skip v1.0.6 — 설치 안내 (초간단 4단계)

> 유튜브 **동영상 안에 나오는 광고**의 "건너뛰기" 버튼이 화면에 뜨는 순간, 자동으로 그 버튼을 눌러 주는 무료 크롬 확장 프로그램이에요.
> 마이크도, 회원가입도, 결제도 필요 없어요. 기능 소개 그림은 저장소의 `assets/overview-1280x800.png`를 봐 주세요.
>
> 이 안내서는 **PC Chrome 확장 프로그램(v1.0.6)** 전용이에요.

**준비물**: 크롬(Chrome) 브라우저 · `youtube-auto-skip-v1.0.6-free.zip` 파일 하나면 끝!

---

## 1️⃣ 예전 버전이 있다면 먼저 지워요

- 크롬 주소창에 `chrome://extensions` 를 입력하고 엔터를 누르세요. (엣지는 `edge://extensions`)
- 목록에 **YouTube Auto Skip** 카드가 보이면, 카드 아래 **[삭제]**를 누르세요.
  - 처음 설치라면 이 단계는 그냥 넘어가세요.
- 예전에 압축을 풀어 둔 `youtube-auto-skip` 폴더가 있으면 그 폴더도 지워 주세요. (헷갈리지 않게요.)

## 2️⃣ 압축을 풀어요

- 받은 `youtube-auto-skip-v1.0.6-free.zip` 파일을 우클릭 → **"압축 풀기"**
  - Windows 11: 마우스 오른쪽 → "모두 압축 풀기" / macOS: 파일 더블클릭
- `youtube-auto-skip` 폴더가 하나 생겨요. 안에는 `manifest.json`, 이 안내서(`INSTALL_GUIDE.md`) 같은 파일들이 들어 있어요.
- ⚠️ **압축을 푼 `youtube-auto-skip` 폴더는 나중에 옮기거나 지우지 마세요.** 크롬이 이 폴더를 계속 읽어서 확장을 켜 두거든요. 바탕화면이나 문서 폴더처럼 고정된 곳에 두는 걸 추천해요.

## 3️⃣ 크롬에 올려요

1. `chrome://extensions` 페이지 **오른쪽 위의 "개발자 모드" 스위치를 켜세요.**
2. 왼쪽 위에 새로 생기는 **"압축해제된 확장 프로그램을 로드합니다"** 버튼을 누르세요.
3. 2단계에서 압축을 푼 **`youtube-auto-skip` 폴더**를 선택하고 **[폴더 선택]**을 누르세요.
4. 목록에 **YouTube Auto Skip (자동·말로 스킵)** 카드가 나타나면 성공! 🎉
   - 툴바의 퍼즐 조각 아이콘(🧩) → **고정(📌)**을 누르면 툴바에 아이콘이 항상 보여요.

## 4️⃣ 유튜브를 새로고침해요

- 이미 열려 있던 유튜브 탭은 **F5**(맥: ⌘+R)로 새로고침하세요. (새로 연 탭은 그대로 두면 돼요.)
- 유튜브 영상을 재생하고 툴바의 **YouTube Auto Skip 아이콘**을 누르면 팝업이 열려요.
  - 스위치: **동영상 광고 스킵 버튼 뜨면 자동 클릭** → 켜짐(빨간색)
  - 상태: **자동 스킵 켜짐**
  - 아래: **오늘 스킵 / 누적 스킵** 횟수
- 이제 유튜브 **동영상 창 안**에 광고가 재생되고 스킵 버튼이 뜨면 자동으로 눌러요. 끝!

---

## 잘 되고 있는지 확인하는 법

- 광고에 "건너뛰기" 버튼이 나타나는 순간, 크롬 맨 위에
  **"YouTube Auto Skip (자동·말로 스킵) started debugging this browser"** 안내 막대가
  **아주 잠깐(약 0.4~0.6초)** 나타났다가 사라지고 광고가 넘어가요. **정상 동작 표시**예요!
- 팝업의 상태가 **광고 감지 · 스킵 대기 → 스킵 확인 중… → 스킵 완료** 순서로 바뀌고,
  **오늘 스킵** 숫자가 1 올라가요.
- 스킵 버튼이 없는(건너뛸 수 없는) 광고는 어쩔 수 없이 끝까지 재생돼요.
- 유튜브 왼쪽 아래에 떠 있던 상태 배지는 v1.0.6에서 없앴어요. 상태는 툴바 아이콘을 눌러서 확인해요.

---

## 자주 묻는 질문 (FAQ)

**Q1. 위에 뜨는 "started debugging this browser" 안내 막대, 위험한가요?**
아니요, 안전해요. 유튜브는 자바스크립트가 보내는 "가짜 클릭"을 무시해요. 그래서 크롬에 기본으로 있는 디버거 기능(`chrome.debugger`)을 **스킵 버튼이 화면에 보이는 아주 짧은 순간에만** 켜서, 스킵 버튼이 있는 바로 그 위치를 "진짜 마우스 클릭"으로 **한 번** 누르고 **바로 끄게** 해요. (혹시 문제가 생겨도 최대 3초 안에 자동으로 꺼져요.)
이때 확인하는 건 **스킵 버튼의 위치뿐**이고, 페이지 내용·비밀번호·쿠키·방문 기록은 읽지 않으며, **이 컴퓨터 밖으로 보내는 정보는 하나도 없어요.** 전부 내 브라우저 안에서만 동작해요.

**Q2. 마이크나 개인정보를 요구하나요?**
아니요. v1.0.6은 **자동 스킵만** 사용해요. 마이크 권한을 요청하지 않고, 로그인·회원가입도 필요 없어요.
저장하는 건 딱 두 가지뿐이에요 — ① 자동 스킵 켜기/끄기(와 확장 기본 동작값) ② 오늘/누적 스킵 횟수 — 그리고 모두 내 브라우저 안(`chrome.storage`)에만 저장돼요. **서버·분석 도구·광고 추적은 전혀 없어요 (데이터 수집 0%).**

**Q3. 배너 광고나 옆에 뜨는 광고도 닫아 주나요?**
아니요. **동영상 창 안에서 재생되는 광고의 스킵 버튼만** 눌러요. 페이지 옆 배너·피드 광고·오버레이 배너는 전혀 건드리지 않아요.

**Q4. 팝업에 "유튜브 탭에서 사용하세요" 또는 "유튜브 페이지 준비 안 됨"이 떠요.**
→ 유튜브 **영상 탭**을 연 상태에서 툴바 아이콘을 눌러 팝업을 여세요. 그래도 안 되면 그 유튜브 탭을 **F5**로 새로고침하세요. (확장을 새로 올린 뒤 예전부터 열려 있던 탭은 연결이 끊겨 있어요.)

**Q5. "영상 일시정지 중"이라고 떠요.**
→ 영상이 멈춰 있을 때는 자동으로 누르지 않아요. 영상의 **재생 버튼**을 한 번 눌러 주면 다시 시도해요. 실수로 멈추게 된 경우에는 확장이 스스로 재생을 다시 켜요.

**Q6. 스킵이 안 눌러요 / "스킵 무반응 (수동 클릭 필요)"이 보여요.**
→ 광고 하나마다 최대 3번까지 시도하고, 그래도 반응이 없으면 멈추고 직접 누르라고 알려 줘요. 이때는 스킵 버튼을 직접 눌러 주세요. 아래를 확인해 보세요.
1. 팝업 스위치가 켜짐(빨간색)인지
2. 같은 탭에 개발자 도구(F12)가 열려 있다면 **닫고** 유튜브를 새로고침 (디버거 기능이 겹치면 실패해요)
3. 유튜브 탭을 **F5**로 새로고침

**Q7. 크롬을 다시 켰더니 "개발자 모드 확장 프로그램 사용 중지" 같은 안내가 떠요.**
→ 스토어를 거치지 않고 직접 올린(압축해제) 확장에 크롬이 띄우는 일반 안내예요. **"취소"**(또는 "유지")를 누르면 계속 쓸 수 있어요. 이 확장은 크롬 웹스토어 등록 없이 무료로 나눠 쓰는 방식이라 그대로 나와요.

**Q8. 쓰지 않게 되면 어떻게 지우나요?**
→ `chrome://extensions`에서 YouTube Auto Skip 카드의 **[삭제]**를 누르면 끝. 저장된 설정·스킵 횟수도 같이 지워져요. 압축을 풀어 둔 `youtube-auto-skip` 폴더도 함께 지우면 돼요.

**Q9. 새 버전이 나오면 어떻게 바꾸나요?**
→ 새 `youtube-auto-skip-vX.X.X-free.zip`을 받아 예전 `youtube-auto-skip` 폴더 자리에 덮어써서 압축을 풀고(또는 새 폴더로 풀어 교체), `chrome://extensions`에서 카드의 **새로고침(↻)** → 유튜브 탭 **F5**.

**Q10. 엣지(Edge)에서도 쓸 수 있나요?**
→ 크롬과 같은 방식의 브라우저(Edge 등)에서도 `edge://extensions` → 개발자 모드 → 압축 해제된 확장 로드로 같은 방법이 있어요. (이 배포본은 크롬 기준으로 안내해요.)

**Q11. 유튜브가 화면을 바꾸면요?**
→ 이 확장은 유튜브 동영상 플레이어의 스킵 버튼 모양을 보고 찾아요. 유튜브가 플레이어를 크게 바꾸면 잠시 동작하지 않을 수 있어요. 그때는 다음 업데이트를 기다려 주세요.

---

# English — Quick Install (4 steps)

Works in Chrome (and Edge: `edge://extensions`, same steps). **PC only** (Windows / macOS).

1. **Remove the old version (if any):** Open `chrome://extensions`. If an older "YouTube Auto Skip" card is there, click **Remove**.
2. **Unzip** `youtube-auto-skip-v1.0.6-free.zip` → you get a `youtube-auto-skip/` folder. Keep this folder where it is — don't move or delete it later; Chrome loads the extension from it.
3. **Load it in Chrome:** On `chrome://extensions`, turn on **Developer mode** (top right) → click **Load unpacked** (top left) → select the `youtube-auto-skip` folder. Pin the icon from the puzzle-piece menu if you like.
4. **Refresh YouTube (F5)** on any open YouTube tab. Open a YouTube video, click the toolbar icon: the switch **동영상 광고 스킵 버튼 뜨면 자동 클릭** should be ON (red) and the status should read **자동 스킵 켜짐**. Done!

**What to expect:** When a skippable in-player YouTube ad shows the Skip button, Chrome briefly shows the "… started debugging this browser" infobar for about 0.4–0.6 s, the ad is skipped, and the bar disappears.

**FAQ (short)**
- *Is the debugger infobar safe?* Yes. YouTube ignores synthetic JavaScript clicks, so the extension uses Chrome's built-in `chrome.debugger` for a single trusted mouse click on the visible Skip button, then detaches immediately (auto-detaches within 3 s at most). It reads no page content, cookies or history, and sends **nothing** off your computer.
- *Mic / accounts?* Not used at all. No microphone permission, no sign-in. Only your ON/OFF toggle (plus fixed defaults) and skip counters are stored locally in `chrome.storage`.
- *Banner ads?* Never touched. Only the Skip button inside the video player is clicked.
- *Popup says "유튜브 탭에서 사용하세요" / "유튜브 페이지 준비 안 됨"* → open the popup on a YouTube video tab, then press F5 on the tab.
- *"스킵 무반응 (수동 클릭 필요)"* → the extension tried 3 times and stopped; click Skip yourself. Make sure Developer Tools (F12) is not open on that tab, and the switch is ON.
- *Chrome says "Disable developer mode extensions" on startup* → choose Cancel / Keep. This is Chrome's standard notice for unpacked (non-store) extensions.
- *Uninstall:* Remove it from `chrome://extensions` (its local settings and counters are deleted too) and delete the unzipped folder.
- *Update:* unzip the new version over the `youtube-auto-skip` folder → click the reload (↻) icon on `chrome://extensions` → F5 YouTube.
