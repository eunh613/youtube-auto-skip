<p align="center">
  <img src="assets/promo-440x280.png" alt="YouTube Auto Skip v1.0.6" width="440">
</p>

<h1 align="center">YouTube Auto Skip</h1>

<p align="center">
  <b>유튜브 <u>동영상 창 안</u>에 재생되는 광고의 “건너뛰기” 버튼이 뜨는 순간, 자동으로 눌러 주는 무료 도구</b><br>
  PC Chrome 확장 프로그램(v1.0.6) · iPad / iPhone Safari 사용자 스크립트(v1.2.0)
</p>

<p align="center">
  <b>무료 (0원)</b> · <b>100% 내 브라우저 안에서만 동작</b> · <b>데이터 수집 0%</b> · <b>회원가입·결제 없음</b> · <b>마이크 미사용 (v1.0.6)</b>
</p>

<p align="center">
  <a href="#download"><b>⬇️ 다운로드</b></a> ·
  <a href="#install-chrome"><b>⚡ PC Chrome 설치 4단계</b></a> ·
  <a href="#install-safari"><b>📱 iPad·iPhone Safari 설치</b></a> ·
  <a href="#privacy"><b>🔒 개인정보·안전</b></a> ·
  <a href="#changelog"><b>📝 변경 기록</b></a> ·
  <a href="#honest"><b>💬 정직한 안내</b></a>
</p>

---

<a id="download"></a>
## ⬇️ 다운로드

| 쓰는 기기 | 받을 파일 | 크기 | 바로 받기 |
|---|---|---|---|
| 💻 **PC Chrome · Edge** (Windows / macOS) | `youtube-auto-skip-v1.0.6-free.zip` | 40,221 bytes (약 39 KB) | **[⬇️ 다운로드](https://github.com/eunh613/youtube-auto-skip/releases/download/v1.0.6/youtube-auto-skip-v1.0.6-free.zip)** |
| 📱 **iPad · iPhone Safari** (Userscripts 앱) | `youtube-auto-skip-safari.zip` (안에 `.user.js` 1개) | 12,432 bytes (약 12 KB) | **[⬇️ 다운로드](https://github.com/eunh613/youtube-auto-skip/releases/download/v1.0.6/youtube-auto-skip-safari.zip)** |
| 📦 전체 릴리스 목록 | 모든 버전과 파일 | — | **[Releases → v1.0.6](https://github.com/eunh613/youtube-auto-skip/releases/latest)** |

> 💡 PC Chrome용 zip 안에는 실행 파일 10개와 설치 안내서(`INSTALL_GUIDE.md`)가 들어 있어요. 받는 대로 압축만 풀면 끝!
> iPad·iPhone은 **공식 유튜브 앱**이 아니라 **Safari 웹 유튜브**에서 동작해요. (아래 [Safari 설치](#install-safari) 참고)

---

## ✨ 한눈에 보기

<img src="assets/overview-1280x800.png" alt="YouTube Auto Skip v1.0.6 기능 한눈에 보기 — 팝업 미리보기와 동작 3단계" width="880">

<p align="center"><sub>※ 위 그림은 기능을 소개하려고 만든 <b>디자인 그래픽(목업)</b>이며, 실제 화면 캡처가 아닙니다. 실제 팝업도 같은 구성(자동 스킵 스위치 · 상태 · 오늘/누적 스킵 · 초기화)이에요.</sub></p>

### 무엇을 해 주나요?

- ▶️ **동영상 창 안**의 프리롤·미드롤 광고에 **“건너뛰기(Skip)” 버튼이 실제로 누를 수 있게 뜨는 순간** 자동으로 눌러요.
- 🚫 **배너 광고·옆에 뜨는 광고·피드 광고는 전혀 건드리지 않아요.** 오직 동영상 플레이어 안의 스킵 버튼만 눌러요.
- 🔢 “눌렀다”는 이유만으로 횟수를 올리지 않고, **실제로 광고가 넘어갔는지 확인된 경우에만** `오늘 스킵`이 1 올라가요.
- ⏸️ 영상이 **일시정지 중일 때는 누르지 않아요.** “5초 후 건너뛰기”처럼 **카운트다운 중인 버튼은 절대 누르지 않아요.**
- 🔁 광고 하나마다 **최대 3번**까지 시도하고, 반응이 없으면 멈추고 직접 누르라고 알려 줘요.
- 🙈 화면에 덧씌우는 배지·팝업·토스트가 **없어요.** (v1.0.6에서 왼쪽 아래 상태 배지도 없앴어요 — 상태는 툴바 아이콘을 눌러 확인)

---

<a id="install-chrome"></a>
## ⚡ PC Chrome 설치 (4단계, 30초)

준비물: **Chrome(또는 Edge)** 브라우저 · `youtube-auto-skip-v1.0.6-free.zip` 파일 하나.

1️⃣ **압축 풀기** — `youtube-auto-skip-v1.0.6-free.zip` 우클릭 → “압축 풀기” → `youtube-auto-skip` 폴더가 생겨요.
   *(이 폴더는 나중에 옮기거나 지우지 마세요. 크롬이 이 폴더를 계속 읽어요!)*

2️⃣ **확장 페이지 열기** — 크롬 주소창에 `chrome://extensions` 입력 후 엔터. (엣지는 `edge://extensions`)

3️⃣ **불러오기** — 오른쪽 위 **개발자 모드** 켜기 → 왼쪽 위 **압축해제된 확장 프로그램을 로드합니다** → 압축 푼 `youtube-auto-skip` 폴더 선택.

4️⃣ **유튜브 새로고침** — 유튜브 탭에서 **F5** (맥: ⌘+R). 툴바의 퍼즐 아이콘 🧩 → 고정 📌 → **YouTube Auto Skip 아이콘**을 누르면
   스위치 **동영상 광고 스킵 버튼 뜨면 자동 클릭**이 켜짐(빨간색), 상태가 **자동 스킵 켜짐**인지 확인! 끝 🎉

> 📖 자세한 설명·자주 묻는 질문·영어 안내는 **[`INSTALL_GUIDE.md`](INSTALL_GUIDE.md)** 에 정리해 두었어요.

---

<a id="install-safari"></a>
## 📱 iPad · iPhone Safari 설치 (Userscripts 앱)

아이폰·아이패드의 **공식 유튜브 앱**은 보안 정책상 외부 스크립트가 화면의 버튼을 누를 수 없어요.
대신 **Safari로 여는 유튜브(`youtube.com` / `m.youtube.com`)** + 무료 앱 **Userscripts**로 쓸 수 있어요.

준비물: Safari · App Store에서 무료로 받는 **Userscripts**(Quoid) 앱 (iOS/iPadOS 15 이상) · `youtube-auto-skip-safari.user.js` 파일 하나.

1️⃣ **Userscripts 설치** — App Store에서 **Userscripts** 설치 → 한 번 열어 주세요. (폴더가 자동으로 만들어져요)
2️⃣ **Safari에서 확장 켜기** — `설정 → Safari → 확장 프로그램 → Userscripts` (iOS 18 이상은 `설정 → 앱 → Safari → 확장 프로그램 → Userscripts`)
   - **Allow Extension** 켜기
   - 권한에서 `youtube.com`(또는 모든 웹사이트)을 **Allow**로
3️⃣ **스크립트 넣기** — 두 가지 방법 중 편한 쪽으로:
   - **A. 파일로 넣기**: 다운로드한 `youtube-auto-skip-safari.zip` 압축을 풀어 `youtube-auto-skip-safari.user.js`를 **파일 앱 → Userscripts 폴더**에 옮기기
   - **B. Safari에서 바로 설치**: Safari 주소창에 아래 주소를 열고 → 주소창의 확장 아이콘(또는 `AA`) → **Userscripts** → **Install Userscript** 누르기
     `https://raw.githubusercontent.com/eunh613/youtube-auto-skip/main/safari/youtube-auto-skip-safari.user.js`
4️⃣ **Safari에서 유튜브 열기** — `https://www.youtube.com` 을 **Safari**로 열고(홈 화면 웹앱 아이콘 말고 Safari!) 새로고침.
5️⃣ **확인** — 주소창의 확장 아이콘 → **Userscripts** 를 열면 목록에 **YouTube Auto Skip (iPad Safari)** 가 보이고, 유튜브 영상의 광고가 시작되면 알아서 넘어가요.

> ℹ️ 스크립트는 `@version 1.2.0`이며, 화면에 덧씌우는 버튼·배지가 **전혀 없어요.** 진행 상황은 Safari 웹 인스펙터 콘솔에만 한 줄로 남아요.

---

<a id="privacy"></a>
## 🔒 개인정보와 안전 (정직한 안내)

- **데이터 수집 0%** — 외부 서버, 분석 도구, 추적, 광고 SDK가 **전혀 없어요.** 어디로도 정보를 보내지 않아요.
- **저장하는 것은 딱 두 가지**, 내 브라우저 안(`chrome.storage`)에만:
  ① 자동 스킵 켜기/끄기(와 확장 기본 동작값) ② 오늘/누적 스킵 횟수(날짜 포함)
- **마이크 미사용** — v1.0.6은 **자동 스킵만** 사용해요. 마이크 권한을 요청하지 않고, 로그인·회원가입도 없어요.
- **요청하는 권한은 3개뿐** — `storage`(설정·횟수 저장), `debugger`(진짜 마우스 클릭), `https://www.youtube.com/*`(유튜브에서만 동작)
- **`chrome.debugger`를 왜 쓰나요?** — 유튜브는 자바스크립트가 보내는 “가짜 클릭”을 무시해요. 그래서 스킵 버튼이 **화면에 보이는 아주 짧은 순간에만** 크롬 기본 디버거를 붙여, 스킵 버튼의 바로 그 좌표에 **진짜 마우스 클릭을 한 번** 보내고 **바로 떼어요.** (문제가 생겨도 최대 3초 안에 자동 해제)
  - 이때 확인하는 것은 **스킵 버튼의 위치뿐**이고, 페이지 내용·비밀번호·쿠키·방문 기록은 읽지 않아요.
  - 그 짧은 순간 크롬 맨 위에 **“⋯ started debugging this browser”** 안내 막대가 **약 0.4~0.6초** 나타났다가 사라져요. **정상 동작 표시**예요!
- **동작 범위** — 유튜브 **동영상 창 안에서 재생되는 광고의 스킵 버튼만** 눌러요. 배너·주변 광고는 건드리지 않아요.
- **Safari 스크립트(v1.2.0)** — 확장 API 없이 일반 웹 API만 써요(`@grant none`). 외부로 보내는 요청이 없고, 광고 중에만 배속·음소거를 잠깐 바꾸며 **광고가 끝나면 원래대로 되돌려요.**

---

## 🛠️ 어떻게 동작하나요? (PC Chrome v1.0.6)

1. **광고 감지** — 동영상 플레이어(`#movie_player`)에 광고 표시 상태(`.ad-showing`)가 붙으면 **그 창 안에서만** 스킵 버튼을 찾아요. (DOM 변경 감시 + 400ms 폴링)
2. **정말 누를 수 있는 버튼인지 확인** — 버튼과 그 조상 요소가 숨겨져 있지 않은지, 크기·`pointer-events`·카운트다운 표시·비활성(`disabled`) 여부를 확인해요. 영상이 일시정지 중이면 기다려요.
3. **먼저 붙이고 → 다시 재고 → 확인하고 → 누른다** — 디버거를 붙인 뒤(안내 막대가 자리를 잡도록 120ms + 화면 갱신 2번 기다림) 버튼 좌표를 **새로 재고**, `document.elementFromPoint`로 그 좌표가 **정말 스킵 버튼인지** 확인한 다음에만 클릭해요. 영상(`<video>`)은 어떤 경우에도 클릭하지 않아요.
4. **확인 후에만 카운트** — 클릭 후 250 / 600 / 1000ms 시점에 실제로 광고가 넘어갔는지 확인된 경우에만 `오늘 스킵`을 1 올려요.
5. **자가 복구** — 클릭 중에 영상이 멈추면 스스로 재생을 다시 켜요. 버튼이 가려져 있으면 일반 클릭 → 광고 끝으로 넘기기(보조) 순서로 시도하고, 광고당 3번까지 시도 후에는 멈추고 알려 줘요.
6. **팝업은 초깔끔 미니멀** — ① 자동 스킵 스위치 ② 상태(점·제목·설명) ③ 오늘 스킵 / 누적 스킵 ④ 작은 `초기화` 글자 버튼. 그게 다예요.

### Safari 사용자 스크립트 v1.2.0은 뭐가 다른가요?

- ⚡ **즉시 끝으로 점프 (v1.2.0)** — 광고가 재생 중이고 길이를 알 수 있으면 광고 끝 0.01초 전으로 `currentTime`을 옮겨 **약 0.1초 만에** 광고를 끝내요. (광고 하나당 최대 2회, 150ms 간격, 남은 시간이 0.25초보다 길 때만. 유튜브가 되돌리면 더 반복하지 않아요.)
- ⏩ **16배속 + 임시 음소거 백업 (v1.1.0)** — 점프가 안 되면 광고 동안만 16배속(거부되면 8 → 4배속)으로 돌리고 음소거해요. 광고가 끝나거나 페이지를 떠나면 **보고 있던 배속·음소거 상태를 원래대로** 되돌려요.
- 🖱️ **스킵 버튼 자동 클릭** — 필수 시청이 끝나 버튼이 누를 수 있는 상태가 되면 자동으로 눌러요. (카운트다운 중인 버튼은 누르지 않고, 일시정지 중에는 아무것도 하지 않아요.)
- 👀 **광고 로드 즉시 반응** — `<video>`의 `loadedmetadata`·`playing` 이벤트를 구독하고, 광고 중에만 150ms 간격으로 확인해요. (평소엔 1000ms — 배터리 절약)
- 🚫 **화면 덮개 없음** — 팝업·배지·토스트를 만들지 않아 영상 화면과 터치 영역을 가리지 않아요.

---

<a id="honest"></a>
## 💬 정직한 안내 (검증 범위와 한계)

- ✅ **PC Chrome v1.0.6**: 클릭·확인·자가 복구 엔진(v1.0.4)은 **실제 Chrome에서 동작이 확인**되었어요. v1.0.5는 팝업 정리, v1.0.6은 하단 상태 배지 제거만 바뀌었어요(동작 엔진 그대로). v1.0.6의 실행 파일은 매니페스트·문법 검사·패키지 무결성(`zipfile.testzip()`), 원본 소스와 바이트 단위 일치를 확인했어요.
- ⚠️ **Safari 사용자 스크립트 v1.2.0**: 문법 검사·금지 API 0건(`chrome.*` / `GM_*` / `browser.*` 없음)·모의 DOM 시뮬레이션 **184/184 통과**까지 확인했지만, **실제 iPad/iPhone Safari에서의 라이브 테스트는 이 제작 환경에서 하지 못했어요.** 기기에서 다르게 동작하면 이슈로 알려 주세요.
- ⚠️ **유튜브가 플레이어 구조를 크게 바꾸면** 잠시 동작하지 않을 수 있어요. 그때는 다음 업데이트를 기다려 주세요.
- ℹ️ **스킵 버튼이 없는(건너뛸 수 없는) 광고**는 어쩔 수 없이 끝까지 재생돼요.
- ℹ️ **크롬 웹스토어에 등록하지 않은(압축해제) 확장**이에요. 그래서 크롬을 새로 켤 때 “개발자 모드 확장 프로그램 사용 중지” 안내가 뜰 수 있는데, **“취소/유지”**를 누르면 그대로 쓸 수 있어요.
- ℹ️ **공식 유튜브 앱(iOS/Android)에서는 쓸 수 없어요.** 브라우저(PC Chrome/Edge, iOS·iPadOS Safari)에서만 동작해요.
- ℹ️ 이 프로젝트는 YouTube·Google과 아무런 관련이 없는 **비공식 도구**예요. YouTube는 Google LLC의 상표예요.
- 🔧 **도움 요청**: 동작이 이상하면 [Issues](https://github.com/eunh613/youtube-auto-skip/issues)에 기기·브라우저·상황을 적어 주세요.

---

<a id="changelog"></a>
## 📝 변경 기록

### PC Chrome 확장 — v1.0.6 (이번 배포본)

- **유튜브 왼쪽 아래 상태 배지(`자동 스킵 · 켜짐`) 제거** — 예전에 저장된 “배지 표시” 값이 남아 있어도 이제 표시되지 않아요.
- 팝업은 그대로 초깔끔 미니멀: ① 자동 스킵 스위치 ② 상태(점·제목·설명) ③ 오늘 스킵 / 누적 스킵 ④ 초기화.
- 자동 스킵 클릭·확인·자가 복구 로직은 v1.0.5와 동일해요.
- 바뀐 파일: `manifest.json`(version `1.0.6`), `content.js`, `popup.js`. 나머지(`background.js`, `content.css`, `popup.html`, `popup.css`, 아이콘 3개)는 v1.0.5와 바이트 단위로 같아요.

<details>
<summary>PC Chrome 이전 버전 요약 (v1.0.0 ~ v1.0.5)</summary>

- **v1.0.5** — 팝업을 미니멀 UI로 정리(자동 스킵 스위치 + 상태 + 스킵 횟수 + 초기화만). 나머지 옵션 값은 잘 동작하던 값으로 고정.
- **v1.0.4** — `chrome.debugger`로 클릭할 때 상단 안내 막대가 화면을 밀어내 영상이 일시정지되던 문제 수정: 디버거를 먼저 붙이고 → 버튼 위치를 다시 재고 → `elementFromPoint`로 정말 스킵 버튼인지 확인한 좌표만 클릭 → 바로 해제. 클릭 중 영상이 멈추면 스스로 재생을 재개해요.
- **v1.0.3** — 유튜브가 자바스크립트 합성 클릭(`isTrusted: false`)을 무시해서, `chrome.debugger`로 진짜 마우스 클릭(`isTrusted: true`)을 보내도록 변경.
- **v1.0.2** — 클릭 후 250/600/1000ms 시점에 실제로 광고가 넘어갔는지 확인된 경우에만 스킵 횟수 +1. 광고당 최대 3회 시도, 일시정지 중에는 자동 클릭 안 함.
- **v1.0.1** — 동영상 창 안에서 재생되는 광고의 스킵 버튼만 대상으로 한정. 작은 배너 광고 자동 닫기 제거.
- **v1.0.0** — 최초 버전.

</details>

### iPad · iPhone Safari 사용자 스크립트 — v1.2.0

- **v1.2.0** — 광고가 재생 중이고 길이를 알 수 있으면 **광고 끝 0.01초 전으로 즉시 점프**(`currentTime = duration - 0.01`)해 약 0.1초 만에 광고를 끝내요. 광고 세션(`currentSrc`)당 최대 2회, 최소 150ms 간격, 남은 시간 0.25초 초과일 때만 시도하고, 유튜브가 되돌리면 더 반복하지 않고 16배속·임시 음소거로 마무리해요. `<video>`의 `loadedmetadata`·`playing` 이벤트를 구독하고, 광고 재생 중에만 확인 간격을 150ms로 줄였어요. (평소 1000ms — 배터리 절약)
- **v1.1.0** — 광고 재생 중이면 임시로 **16배속(거부되면 8 → 4)** + **음소거**로 빠르게 넘기고, 광고 전 배속·음소거 상태는 광고가 끝나거나 페이지를 떠날 때 **원래대로 복원**. 스킵 버튼 자동 클릭, 카운트다운 버튼 무시, 일시정지 중 대기, 광고당 최대 3회 시도, 반영 확인 후에만 카운트.
- **v1.0.0** — 최초 버전 (아이패드 Safari용 Userscripts 단독 스크립트).

---

## 📁 저장소 구성

```text
youtube-auto-skip/
├── extension/                         # PC Chrome 확장 프로그램 v1.0.6 (Manifest V3) — 이 폴더를 그대로 불러오면 돼요
│   ├── manifest.json
│   ├── background.js                  # 서비스 워커 — chrome.debugger 진짜 클릭 (attach → click → detach)
│   ├── content.js                     # 광고 감지 · 스킵 버튼 확인 · 클릭 · 반영 확인 · 자가 복구
│   ├── content.css
│   ├── popup.html / popup.css / popup.js   # 초깔끔 팝업 (스위치 · 상태 · 오늘/누적 스킵 · 초기화)
│   └── icons/                         # icon16 · icon48 · icon128
├── safari/
│   └── youtube-auto-skip-safari.user.js    # iPad/iPhone Safari용 Userscripts 스크립트 v1.2.0 (단독 파일)
├── assets/
│   ├── promo-440x280.png              # 소개 카드 이미지 (440×280, 디자인 그래픽)
│   └── overview-1280x800.png          # 기능 소개 그래픽 (1280×800, 목업 — 실제 화면 캡처 아님)
├── INSTALL_GUIDE.md                   # 설치 안내서 + FAQ (한국어 / English)
└── README.md                          # 이 문서
```

> 📦 설치용 zip 파일은 **[Releases](https://github.com/eunh613/youtube-auto-skip/releases/latest)** 에 첨부되어 있어요.
> (소스 폴더 `extension/`를 그대로 `chrome://extensions`에서 불러와도 똑같이 동작해요.)

---

## 🇬🇧 English (short)

**YouTube Auto Skip** is a free, 100% local tool that clicks the **Skip** button the moment it appears on **in-player YouTube ads**. It never touches banner ads, uses no microphone in v1.0.6, requires no account, and sends **nothing** off your computer.

| Platform | File | How |
|---|---|---|
| PC Chrome / Edge | [`youtube-auto-skip-v1.0.6-free.zip`](https://github.com/eunh613/youtube-auto-skip/releases/download/v1.0.6/youtube-auto-skip-v1.0.6-free.zip) | Unzip → `chrome://extensions` → **Developer mode** ON → **Load unpacked** → select the `youtube-auto-skip` folder → press F5 on YouTube. |
| iPad / iPhone Safari | [`youtube-auto-skip-safari.zip`](https://github.com/eunh613/youtube-auto-skip/releases/download/v1.0.6/youtube-auto-skip-safari.zip) | Install the free **Userscripts** app → enable it in Safari settings → add `youtube-auto-skip-safari.user.js` → open Safari YouTube. |

- **Why `chrome.debugger`?** YouTube ignores synthetic JS clicks, so for a brief moment (≈0.4–0.6 s infobar, auto-detached within 3 s) the extension sends one trusted mouse click to the visible Skip button and reads nothing else.
- **Honest note:** the Safari userscript v1.2.0 (instant-end jump + 16x/mute backup) passed static checks and a mocked-DOM simulation (184/184), but was **not live-tested on a real iPad/iPhone** in the build environment.
- See [`INSTALL_GUIDE.md`](INSTALL_GUIDE.md) for the full 4-step guide and FAQ.

<p align="center"><sub>무료 배포 · 0원 · Made with ❤️ for a quieter YouTube</sub></p>
