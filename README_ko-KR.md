<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/cover-motion.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitGrok의 모서리가 둥근 상태 카드가 단계 지도, 작업 게이지, 스킬 줄, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 여덟 제품 이름 줄에서 LITGROK가 켜지고, 아래에서는 Grok Build 프롬프트에 요청이 입력됩니다." /></picture></p>

<h1 align="center">LitGrok</h1>
<p align="center">LitGrok은 xAI의 코딩 에이전트 Grok Build에 붙이는 추가 기능으로, 요청 앞에 <code>lit</code>을 붙이면 Grok이 자기 작업을 확인한 뒤 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다. <a href="./README.md">English</a></p>

## 설치

LitGrok을 쓸 프로젝트 폴더에서 실행하세요.

```bash
npx @litfamily/litgrok@latest install
```

**먼저 살펴보기:** 끝에 `--dry-run`을 붙이세요. 들어갈 파일을 모두 보여 주고 아무것도 쓰지 않습니다.
**다시 빼기:** `install` 자리에 `uninstall`을 쓰세요.

Node.js 18 이상과 Grok Build가 있어야 합니다. npm이 계속할지 물으면 Enter를 누르세요. 파일은 모두 프로젝트의 `.grok/` 폴더에 들어가고, 열어서 읽을 수 있는 일반
파일입니다. 설치하는 동안 두 가지를 더 쓸지 묻습니다. 하나는 저절로 저장되는 자동 인계 메모이고, 하나는 추가 스킬입니다. 둘 다
Enter를 누르면 꺼진 채로 넘어갑니다.

### 그다음 할 일

1. Grok Build를 끝내고, 프로젝트의 Git 루트(`.git`이 있는 폴더)에서 다시 엽니다.
2. `/hooks-trust`를 입력하고, LitGrok 훅을 살펴본 뒤 허용합니다. 훅은 명령을 실행하기 직전처럼 정해진 순간에 Grok Build가
   돌리는 작은 스크립트입니다.

Grok Build를 다시 열면 `lit`과 모든 스킬을 바로 쓸 수 있습니다. Grok은 자리를 비운 사이에 글로 쓴 계획을
차례대로 해 나갈 수도 있습니다. 이때 쓰는 세 가지는 훅을 허용해야 켜집니다. push를 막는 기능, 시작하기 전에 프로젝트 파일의
사본을 저장하는 기능, 다음 세션을 위한 자동 메모입니다. 그러니 계획을 맡기고
자리를 비우기 전에 훅을 먼저 허용해 주세요. Git이 없는 폴더에서는 훅이 켜지지 않습니다. 훅까지 쓰려면 그 폴더에서 `git init`을
먼저 실행하세요.

### 모든 프로젝트에서, 상태 카드와 함께 쓰기

아래 그림에 나오는 카드는 Grok Build 화면 아래쪽에 놓입니다. Grok Build는 이 카드를 사용자 설정에서만 읽기 때문에 위의 기본
설치에는 들어 있지 않습니다. 다음 명령은 카드를 켜고, LitGrok을 `~/.grok/`에 넣어 모든 프로젝트에서 쓰게 합니다.

```bash
npx @litfamily/litgrok@latest install --user --status-line
```

이때는 사용자 규칙에 짧은 기본 약속을 넣어도 되는지도 묻습니다. Enter는 아니오입니다.
[설치 옵션 전체](./docs/guide_ko-KR.md#설치-옵션) · [설치가 쓰는 파일](./docs/guide_ko-KR.md#설치가-쓰는-것과-남겨-두는-것)

코딩 에이전트에게 맡기고 싶다면 아래 프롬프트를 붙여 넣으세요. 무엇이 바뀌는지 먼저 보여 주고 승인을 기다립니다.

<details>
<summary>코딩 에이전트용 설치 프롬프트</summary>

에이전트의 셸에는 터미널이 연결되어 있지 않습니다. 그래서 설치 줄에 `--yes`를 붙이고, 설치를 미리보기로 바꾸는 `CI`를
지웁니다. `litgrok install --agent`도 같은 단계를 영어로 보여 줍니다.

```text
xAI Grok Build용 스킬 묶음인 LitGrok을 이 프로젝트에 설치해 줘.
공식 npm 패키지 @litfamily/litgrok만 써. 저장소를 클론하거나, 다른 설치 스크립트를 실행하거나, 다른 패키지를 쓰지 마. 아래 확장 묶음만 예외이고, 내가 예라고 한 뒤에만 써.
먼저 Node.js와 Grok Build가 설치되어 있는지, 이 폴더가 프로젝트의 Git 루트인지 확인해. Git 저장소가 아니면 git init을 실행하기 전에 나에게 물어봐.

1. 미리 봐. 아무것도 쓰지 않아.
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run
   무엇이 바뀌는지 나에게 보여 줘.
2. 나에게 물어봐. 한 번에 대답할게.
   - 모두 기본값으로 할까? 그러면 4단계 명령을 그대로 써. 다른 대답이 있으면 그 옵션을 명령 끝에 붙여.
   - 어디에 설치할까? 기본값: 이 프로젝트의 .grok 폴더. --user: 모든 프로젝트에서 쓰도록 ~/.grok에 설치.
   - Grok Build 아래쪽에 LIT 상태 행을 보여 줄까? 기본값: 아니요. --user --status-line: 예. LitGrok을 ~/.grok에 복사하고, ~/.grok/config.toml을 백업한 뒤 상태 행을 추가해. 둥근 끝이 보이는 곳이 이 상태 행이야.
   - 턴이 끝나면 터미널 알림을 보낼까? 기본값: 아니요. --user --notify: 예.
   - LitGrok 규칙 파일에 짧은 기본 규칙(ground rules)을 넣을까? 기본값: 예. --no-ground: 아니요.
   - 컨텍스트가 몇 퍼센트에 차면 자동 핸드오프를 할까? 기본값: 꺼짐 또는 전에 저장한 선택. --auto-handoff: 옵션 뒤에 1에서 99 사이의 정수나 off. 40이 무난한 시작점이야. --user와 함께 쓰면 모든 프로젝트에, 없으면 이 프로젝트에만 적용돼.
   - 이 설치가 기록할 권한 모드는? 기본값: safe. --permission-mode --yolo: 첫 옵션 뒤에는 safe, balanced, yolo 가운데 하나, 두 번째 옵션만 쓰면 yolo.
   - 확장 묶음을 추가할까? 덱, 문서, 통합 문서, 그림, 웹 화면, 커버, 영상, 3D 장면을 만드는 17개의 스킬이야(렌더링에는 Blender가 필요하고, 묶음은 Blender를 설치하지 않아). 기본값: 아니요. 예: github.com/wjgoarxiv/wjgoarxiv-skills에서 오고, 각각 grok plugin install --trust로 설치되어 Grok Build가 그 코드를 신뢰하게 돼. 대답이 없거나 모두 기본값이면 아니요야. 아무것도 설치하지 말고 더 말하지 마. 설치의 --yes는 묶음에 대한 예가 아니야.
   - 아이콘 글꼴: 상태 행까지 설치하면 이 컴퓨터에 아이콘 글꼴이 없을 때만 SymbolsNerdFontMono-Regular.ttf와 라이선스 파일을 ~/Library/Fonts(macOS)나 ${XDG_DATA_HOME:-~/.local/share}/fonts(Linux)에 추가해. Windows에서는 글꼴을 추가하지 않아.
3. 내가 예라고 할 때까지 기다려. 이 패키지만 쓰고, 4단계의 확장 묶음만 그 묶음에 예라고 한 뒤에 예외로 두고 다른 소스를 추가하지 마. 훅 승인, 신뢰, 로그인은 나 대신 하지 마.
4. 설치해.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes
   상태 행까지 원하면 이 명령이야.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --user --status-line
   Windows PowerShell나 cmd에서는 이 명령을 쓰고, 다른 옵션은 마지막 따옴표 앞에 붙여.
   cmd /c "set CI=&& npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes"
   확장 묶음에 내가 예라고 했을 때만, 위 설치가 끝난 뒤에, 어느 셸에서든 이 한 줄을 실행해.
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok extensions install --all --yes
   grok이 PATH에 있어야 해. 내 같은 이름 스킬을 말하며 멈추면 그 줄을 나에게 보여 주고 멈춰. 그 스킬을 옮기거나 --allow-shadow를 붙이지 마.
5. 나중에 업데이트할 때: 사용자 설치는 하루에 한 번 스스로 업데이트돼. 직접 하려면 처음 설치한 옵션으로 같은 명령을 다시 실행해.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes
6. 확인해. 설치 결과에 "Status: Ready"나 "Status: Already current"가 있고 ROUND_ENDS: 줄이 하나 나와. 그다음 실행해.
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
   종료 코드가 0이고 "litgrok"과 버전, ROUND_ENDS: 줄 하나가 나오면 통과야. 설치의 마지막 줄에 아무것도 설치하지 않았다고 나오거나(Nothing was installed) 어느 단계가 실패하면 그 줄을 나에게 보여 주고 멈춰.
7. 둥근 끝을 확인해. 이것을 보여 주고 양쪽 끝이 둥근지 나에게 물어봐:  LIT 
   - 둥글면: 할 일이 없어. Round ends are the default and follow the terminal by themselves.
   - 네모 상자로 보이면: 터미널이 아이콘 글꼴을 쓰지 않는 거야. 터미널 글꼴이 전체 Nerd Font이거나 symbols 글꼴이 대체 글꼴이어야 해(iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 전체 Nerd Font가 필요해.
   - SSH나 휴대폰이라 내가 알 수 없으면: 그대로 둬.
8. 무엇을 어디에 썼는지, 설치 프로그램이 거부한 것, 확인하지 못한 것을 보고해. 그리고 나만 할 수 있는 일을 알려 줘: 프로젝트의 Git 루트에서 Grok Build 다시 시작하기, /hooks-trust로 프로젝트 훅을 살펴보고 신뢰하기, Grok Build에 로그인하기.
```

</details>

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/mascot-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/readme/mascot.webp" /><img src="./docs/assets/readme/mascot.webp" width="200" alt="LitGrok 마스코트 반복 영상: 기울어진 크림색 눈 두 개를 가진 둥근 자두색 캐릭터가 lit 흐름을 빠르게 따라갑니다. 쉴 때 눈을 깜빡이고, 계획할 때 위를 흘끗 보고, 작업할 때 눈을 좁히며 머리 위에 작은 주황 불꽃이 켜지고, 검토할 때 눈을 가늘게 뜨고, 끝나면 웃는 눈으로 폴짝 뛰며 불꽃이 커집니다." /></picture></p>
<p align="center">LitGrok의 마스코트, LitGrok Bot입니다. 계획하고, 일하고, 검토하다가 일이 끝나면 폴짝 뜁니다.<br /><strong>Keep the work lit.</strong></p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/v/@litfamily/litgrok?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/dm/@litfamily/litgrok?color=D7F75B" alt="월간 npm 다운로드" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litgrok/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litgrok?style=flat" alt="GitHub 스타" /></a>
</p>

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#이런-화면을-봅니다">화면</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#한계">한계</a> &nbsp; <a href="./docs/guide_ko-KR.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 안내서</a> &nbsp; <a href="./docs/skills_ko-KR.md">스킬</a> &nbsp; <a href="./docs/guide_ko-KR.md#움직임으로-보기"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> 짧은 영상</a> &nbsp; <a href="./docs/guide_ko-KR.md#안전하게-설치하고-지우기"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> 안전</a> &nbsp; <a href="./docs/reference_ko-KR.md">상세 안내</a></p>

## 무엇이 달라지나요

**쓰기 전.** Grok Build에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지
않았습니다. 새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

**쓴 뒤.** 같은 요청 앞에 `lit`을 붙입니다. Grok은 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적습니다. 실패하는 테스트를 추가하고,
통과시킨 다음, 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다. 계획 하나를 통째로 맡기면 마지막에 이런 보고가 한 번
나옵니다.

<p align="center"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="start-work 실행의 마지막 보고. plans/p.md가 스스로 끝났고 답을 기다리는 것은 없다. 네 줄 가운데 셋이 끝남: 실패하는 테스트 쓰기, 따옴표 필드 읽기 고치기, 전체 테스트 돌리기. 막힌 줄: 새 버전 배포는 사용자가 해야 한다. 건너뛴 명령: git push origin main, npm publish --access public. 마지막 줄은 프로젝트를 되돌리는 litgrok start-work restore 명령이고, --exact를 붙이면 그 뒤에 생긴 파일도 지운다." /></p>

네 단계 가운데 셋이 끝났습니다. 배포는 사용자 몫으로 남겼고, push도 하지 않고 적어 두었습니다. 마지막 줄은 프로젝트 파일을 실행
전으로 되돌리는 명령입니다.

## 이런 화면을 봅니다

작은 수정 하나를 부탁해서 테스트가 통과하기까지의 모습입니다.

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="LitGrok을 쓰는 Grok Build 세션의 무음 반복 영상입니다. 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 상태줄 카드가 깨어납니다. 위 테두리에는 LIT pill과 litwork, 안에는 plan, work, review, done 단계 지도, 아래 테두리에는 컨텍스트, 모델, 비용, 브랜치가 있습니다. 훅이 목표 질문 하나를 yes와 no 안내와 함께 건넵니다. 새 테스트가 실패하면 카드에 tests ✗ 1이, 고친 뒤에는 tests ✓ 2가 나옵니다. node greet.js --shout Ada가 HELLO, ADA!를 출력하면 카드는 초록 테두리와 함께 DONE ✓로 바뀝니다." /></p>

<p align="center"><sub>카드는 LitGrok이 샘플 세션 기록으로 직접 그린 출력이고, 그 주변의 Grok Build 화면은 다시 그린 것입니다. 카드는 <code>--user --status-line</code>으로 설치했을 때 나옵니다.</sub></p>

**일하는 동안** 카드는 지금 단계, 다음 작업, 실행 중인 도구, 대화가 얼마나 찼는지(`ctx`)를 보여 줍니다. 그림은 예시 프로젝트로 찍은
것입니다.

<p align="center"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="LitGrok 상태 카드. 윗변에 설치된 버전이 적힌 LIT 알약과 litwork 5s, 오른쪽에 WORK. 단계 지도에서 work 1/3이 켜져 있고, task 1/3 게이지 옆에 다음 작업 2. Fix the quoted-field reader, 그 아래 스킬 litwork, 5초째 실행 중인 Bash. 아랫변에는 context 42%, 2m, Grok 4.5 [high], $0.42, 브랜치 main. 오른쪽에는 별과 함께 반쯤 잠긴 줄무늬 해가 있다." /></p>

**내 답을 기다릴 때는** 카드가 금색으로 바뀝니다.

<p align="center"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="같은 카드의 윗변에 YOUR TURN과 question, 3초째 실행 중인 Ask, 단계 지도의 work 3/7, 다음 작업 4. Document the flag. 테두리와 해가 금색이다." /></p>

[더 많은 화면: 설치, 목표 질문, 쉬었다 돌아왔을 때 나오는 카드](./docs/guide_ko-KR.md#더-많은-화면)

## 빠른 시작

프로젝트에서 Grok Build를 열고, 평소처럼 요청을 쓰되 맨 앞에 `lit`을 붙입니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

프로젝트에 테스트 명령이 있으면 Grok이 테스트 통과를 목표로 삼을지 먼저 물을 수 있습니다. `yes`나 `no`로 답하세요. 어느 쪽이든
작업은 이어집니다. `yes`라고 하면 `/goal`로 시작하는 줄을 건네주는데, Grok Build는 이 명령을 사용자가 직접 입력할 때만 받기 때문에
그 줄을 붙여 넣어야 합니다.

평소에는 이 네 가지면 충분합니다.

| 이렇게 입력하면 | 이런 결과를 얻습니다 |
| --- | --- |
| `lit <작업>` | 먼저 실패하는 테스트, 수정, 확인, 짧은 보고 |
| `lit plan <작업>` | `plans/`에 쓴 계획. `yes`라고 답하면 작업을 시작합니다 |
| `handoff` | 오늘은 여기까지. 한 일과 다음 할 일을 파일로 남깁니다 |
| `lit now` | 다시 돌아왔을 때. 어디까지 왔고 무엇을 하면 되는지 알려 줍니다 |

`lit` 없이 보낸 요청은 평소의 Grok Build 그대로입니다. 예외는 두 가지입니다. "현재 상황은?"처럼 지금 상태만 물으면 `lit now`와 같은
답이 나옵니다. 다이어그램, 데이터 그래프, 장비 도면, 영상을 만들어 달라고 하면 Grok이 알맞은 스킬을 권할 수 있습니다.
[처음 해 보기 좋은 작업, 차례대로](./docs/guide_ko-KR.md#첫-세션)

## 무엇이 좋은가요

### 무엇을 확인했는지 알 수 있습니다

마지막 보고에는 어떤 검사를 돌렸는지가 나오고, 확인하지 못한 것은 확인하지 못했다고 적힙니다. 그래도 결과물은 직접 한 번 열어
보세요. 확인은 Grok이 하는 일이고, LitGrok은 그 순서를 정해 줍니다.

### 자리를 비운 사이에도 계획이 진행됩니다

`lit plan <작업>`으로 계획을 쓰고 `yes`라고 답하세요. 그때부터 Grok은 묻지 않고 계획을 진행합니다. push, 배포, 태그, 버전 올리기는
사용자 몫으로 남기고, 계획에 미리 적지 않은 커밋도 하지 않습니다. 비밀 정보 읽기와 프로젝트 밖에 쓰기도 막습니다. 막은 단계는
보고에 적어 두니, 필요하면 직접 실행하면 됩니다. 이 모든 것은 `/hooks-trust`로 훅을 허용했을 때 동작합니다.
[실행이 움직이는 방식과 묻는 실행](./docs/guide_ko-KR.md#계획-실행-묻지-않는-실행과-묻는-실행)

### 파일을 되돌릴 수 있습니다

실행이 첫 단계를 밟기 전에 LitGrok이 프로젝트 파일의 사본을 저장합니다. 결과가 마음에 들지 않으면 보고 마지막 줄로 되돌리세요. 그 줄은
`litgrok`으로 시작합니다. 터미널이 이 명령을 모른다고 하면 나머지를 이렇게 입력합니다.

```bash
npx @litfamily/litgrok@latest start-work restore <run id>
```

되돌리면서 바뀐 파일은 `.grok/litgrok/restored-over/`에 남겨 둡니다. `.env`와 키 파일, `node_modules`, 5MB가 넘는 파일은 사본에 들어가지
않으니 Git은 지금처럼 계속 쓰세요.

### 처음부터 다시 설명하지 않아도 됩니다

멈추기 전에 `handoff`라고 입력하세요. Grok이 만든 것, 확인한 것, 남은 일을 적고 파일이 어디 있는지 알려 줍니다. 다음에는 `lit now`로
지금 할 일 하나를 보거나, 그 파일을 읽고 이어서 하라고 부탁하면 됩니다.

대화가 길어지면 이 메모를 저절로 남기게 할 수도 있습니다. 이것이 자동 인계 메모입니다. 대화가 몇 퍼센트 찼을 때 남길지는 직접
고르고, 처음이라면 40이 무난합니다. 고르기 전까지는 꺼져 있으며, 상태 카드와 허용한 훅이 있어야 동작합니다.
[자동 인계 메모가 동작하는 방식](./docs/guide_ko-KR.md#자동-핸드오프-자세히)

## 이런 것도 합니다

| 이렇게 입력하면 | 이런 결과를 얻습니다 |
| --- | --- |
| 계획에 `yes goal` | 똑같이 실행하면서 계획의 끝 지점을 목표로도 겁니다 |
| `/deep-interview <아이디어>` | 막연한 생각이 분명한 목표가 될 때까지 질문합니다 |
| `/lit-brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 몇 개로 추립니다 |
| `lit crucible` | 계획을 돌리기 전에 어디서 실패할 수 있는지 짚습니다. 실행 중에는 `CONTINUE`, `FIX`, `STOP` 가운데 하나로 답합니다 |
| `/review-work` | 계획이나 변경을 검토해 문제부터 알려 줍니다. 파일은 고치지 않습니다 |
| `/litresearch` | 질문에 대한 답과 그 출처 |
| `lit now 자세히` | 최근 세션 전부를 한 보드로 |

`lit adhd`는 `lit now`의 다른 이름입니다. 스킬 43개가 들어 있습니다. [그림과 함께 모두 보기](./docs/skills_ko-KR.md) ·
[명령마다 동작하는 방식](./docs/guide_ko-KR.md#명령마다-동작하는-방식) · [명령과 설정](./docs/guide_ko-KR.md#cli-명령과-설정)

## Tern 터미널을 쓴다면

[Tern](https://docs.stencil.so/tern/)은 사이드바가 있는 터미널이고, LitGrok은 그곳에 Grok 채팅 목록을 보여 줄 수 있습니다. 질문이 있는 채팅이 질문과 함께 맨 위에 오고, 누르면 그 채팅으로 갑니다. 나머지는 스킬과 단계와 계획 수가 붙어 그 뒤에 나옵니다.

<p align="center"><img src="./docs/assets/showcase/tern-list.webp" width="820" alt="탭 세 개(bakery, travel-blog, recipe-api)가 있는 Tern 창과 그 아래 LitGrok 목록: 1 for you. Add a photo to the Jeju post가 Which one should come first?라고 묻습니다. Add a search by ingredient에는 초록 체크가 있습니다. What is left?는 litwork로 작업 중이고 3/6입니다. 열린 bakery 탭에는 프롬프트 lit start work plans/order-page.md, Create message.test.js, Ran the new test, Created message.js가 보이고, LitGrok 카드에 litwork, work 3/6, 다음 작업 4. Send the baker a message, 체크 표시가 붙은 tests, ctx 19%, local-lab, git order-page가 나옵니다." /></p>

<p align="center"><sub>Tern에서 연 Grok 채팅 세 개입니다. 답은 같은 컴퓨터의 대역 모델이 합니다.</sub></p>

설치할 때 목록을 넣을지 한 번 묻습니다. 나중에 넣으려면 다음 명령을 쓰세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern on
```

[목록이 동작하는 방식](./docs/guide_ko-KR.md#tern-사이드바에서-채팅-보기)

## 확장 스킬

슬라이드, Word 보고서, Excel 시트, 그림, 웹 페이지, 짧은 영상, 3D 장면은
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 있는 추가 스킬 17개가 만듭니다. 발표자료를 부탁하면 Grok이 그 스킬을
설치할지 한 번 묻고, 예라고 답하면 설치한 뒤 발표자료를 만듭니다.

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="390" alt="반응기 원료 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101이 실제 생김새로 그려져 있고, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 오른쪽 범례와 아래 표제란이 있다." /><br />장비 도면, 확장 스킬의 예시</td><td width="50%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="390" alt="모바일 뱅킹 앱 3분기 데이터 리뷰 슬라이드 열 장의 모음. 짙은 남색 바탕에 호박색 강조, KPI 표지, 선과 막대 그래프, 리텐션 코호트 표, 구간 표지, 지표 정의, Android와 iOS 비교, 4분기 출시 일정." /><br />슬라이드 열 장</td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="390" alt="옥상 태양광 설치 첫해를 다룬 한국어 Word 보고서의 앞 세 쪽. 굵은 제목 블록, 핵심 수치 띠, 절 제목, 괘선 데이터 표." /><br />한국어 Word 보고서</td><td width="50%" valign="top"><img src="./docs/assets/showcase/page.webp" width="390" alt="frontend-ui-ux가 만든 랜딩 페이지: 설치 명령이 있는 히어로, 순서 안내, 요금제와 자주 묻는 질문. 휴대폰 너비에서 가로 스크롤 없이 보입니다." /><br />랜딩 페이지</td></tr>
</table>

<p align="center"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="실험대 위 가스 하이드레이트 실험 장치의 실사 렌더. 빨간 가스 실린더, 시린지 펌프, 가스 크로마토그래프, 유리 항온수조 속 관찰 셀이 있고, 바닥의 냉각기가 검은 호스 두 개로 수조에 이어진다." /><br />실험 장치의 도면을 바탕으로 만든 3D 그림, 확장 스킬의 예시</p>

- **슬라이드, 문서, 시트:** `lit-pptx`, `lit-docx`, `lit-xlsx`
- **그림:** `lit-diagram-drawer`, `lit-schematic`, `lit-scientific-visualization`
- **웹 페이지와 완성된 화면 점검:** `frontend-ui-ux`, `visual-qa`
- **짧은 영상과 README 커버:** `lit-typographic-motion`, `readme-studio`
- **3D 장면:** 스킬 일곱 개입니다. 부탁한다고 Grok이 먼저 권하지는 않으니, 설치가 끝날 때 추가 스킬을 묻는 질문에 예라고 답하거나 나중에
  [안내서](./docs/guide_ko-KR.md#확장-스킬)를 보고 추가하세요. 렌더링에는 Blender가 필요하고, Blender는 직접 설치해야 합니다.

[손으로 설치하기, 업데이트와 제거](./docs/guide_ko-KR.md#확장-스킬)

## Grok Bot과 Cursor에서 LitGrok 쓰기

Grok Bot은 Grok Build와 다른 프로그램입니다. Grok Build가 없어도 Grok Bot에서 같은 스킬을 쓸 수 있습니다. Grok Bot과 Cursor는 이 저장소의 `.cursor-plugin/plugin.json`을
함께 읽고, Cursor에 추가한 것은 Grok Bot의 **Connect apps**에 나옵니다.

1. Cursor에서 **Customize**를 열고 **Add Marketplace**를 고릅니다. **From GitHub Repository**를 고른 뒤 `https://github.com/wjgoarxiv/litgrok`을 붙여 넣습니다.
2. Cursor에 생긴 LitGrok 마켓플레이스 항목에서 **Add**를 누릅니다.
3. Grok Bot에서 **Connect apps**를 열고 **Your plugins**에서 LitGrok을 찾아 추가합니다. 아직 보이지 않으면 Grok Bot을 다시 시작한 뒤 확인해 주세요.

그다음 "litwork로 할 일 목록을 만들어 줘"처럼 스킬 이름과 할 일을 같이 적으면 됩니다. 훅, 프로젝트 규칙, 상태 카드, 스스로 끝내는
실행은 Grok Build에서만 동작합니다. [어디에서 무엇을 불러오는지](./docs/guide_ko-KR.md#grok-build와-grok-bot-비교)

## 한계

이 가운데 몇 가지는 Grok Build 자체의 한계입니다.

- **`lit`은 Grok에게 하는 부탁이라서 Grok이 놓칠 수도 있습니다.** Grok이 매번 LitGrok의 규칙 파일을 읽고 스킬을 직접 고르며,
  Grok Build에는 훅이 이를 대신할 방법이 없습니다. 확실히 하고 싶다면 `/litwork <작업>`이라고 입력하세요.
- **push를 막는 기능은 명령어의 글자만 보고 판단합니다.** 실행 중에 조심해 주는 장치이고, 샌드박스는 아닙니다. 훅을 허용한
  곳에서만 동작합니다.
- **`/compact`는 직접 입력해야 합니다.** 훅은 이 명령을 시작하거나 대신 입력할 수 없습니다. Grok이 긴 대화를 스스로 줄이면 실행은 그
  뒤에 이어집니다. 쉬고 있는 세션에서 `/compact`를 직접 실행했다면 `continue`라고 입력하세요.
- **백그라운드에서 도는 것은 없습니다.** 세션을 닫으면 작업도 멈추고 다음 세션을 기다립니다.

LitGrok 자체에는 계정이 필요 없습니다. 세션을 돌리고, 모델을 고르고, 로그인을 맡는 것은 그대로 Grok Build입니다.

## 점검, 업데이트, 제거

`npx @litfamily/litgrok@latest` 뒤에 아래 단어를 붙여 실행합니다.

| 단어 | 하는 일 |
| --- | --- |
| `doctor` | 설치를 점검하고, 새 버전이 나왔으면 알려 줍니다 |
| `install` | 업데이트합니다. 새 버전에서 훅이 바뀌었으면 훅을 다시 허용해 주세요 |
| `uninstall` | LitGrok이 넣은 것을 뺍니다 |

`--user`로 설치했다면 아래 두 단어 뒤에도 `--user`를 붙이세요. 이 설치는 하루에 한 번 스스로 업데이트되고,
`litgrok config autoUpdate off`로 끌 수 있습니다. 직접 고친 파일은 덮어쓰거나 지우지 않고, 명령을 멈춘 뒤 그 파일 이름을 알려 줍니다.
[더 자세히](./docs/guide_ko-KR.md#점검-업데이트-제거) · [잘 안 될 때](./docs/guide_ko-KR.md#잘-안-될-때)

## 더 알아보기

| 페이지 | 내용 |
| --- | --- |
| [안내서](./docs/guide_ko-KR.md) | 설치 옵션, 더 많은 화면, 명령마다 동작하는 방식, 설정, 확장, 자주 겪는 문제 |
| [전체 스킬](./docs/skills_ko-KR.md) | 스킬마다 한 줄과 그림 하나 |
| [상세 안내](./docs/reference_ko-KR.md) | 훅, 터미널 출력, 패키지 검증, 출처 |
| [개인정보](./docs/privacy.md) | 내 컴퓨터에 남는 것과 네트워크로 나가는 것 |
| [프로젝트 규칙](./.grok/rules/00-litgrok.md), [스킬 폴더](./.grok/skills) | Grok이 읽는 파일 |
| [변경 이력](./CHANGELOG.md), [예전 npm 이름](./docs/reference_ko-KR.md#npm-package-migration) | 버전마다 바뀐 것, `litgrok-ai`에서 옮겨 오기 |

## LITFAMILY

LitFamily의 여덟 제품은 각자 자기 호스트에서 따로 동작하니, 쓰는 것 하나만 설치하면 됩니다.
[LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode), LitGrok,
[LitMuse](https://github.com/wjgoarxiv/litmuse), [LitGravity](https://github.com/wjgoarxiv/litgravity),
[LitPi](https://github.com/wjgoarxiv/litpi)(pi와 oh-my-pi용)가 있고,
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 나란히 볼 수 있습니다.

<p align="center"><img src="./docs/assets/readme/ascii-readme.svg" width="480" alt="LIT ASCII B 마크 — Grok" /></p>

<details>
<summary>ASCII 로고 복사</summary>

```text
                             ▄▄▄▄
                   ▗███▌   ▗██████▖
 ▗▄▄▄▄▄          ▗▟████▌   ▝██████▘
 ▐█████        ▗▟██████▌    ▝▀▜█▀▘
 ▐█████      ▗▟███████▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄
 ▐█████    ▗▟█████████████████████████ ▐█▀
 ▐█████    ████████████████████████████▀
 ▐█████    ██▛▘   ▄ ▄▄▄▄▖▄▄▄▄▄▄▄▄▄▄▄▄▄▖
 ▐█████    ▀    ▄██ ████▌█████████████▌
 ▐█████       ▄████ ████▌█████████████▌
 ▐█████     ▄█████▛
 ▐█████  ▗▟█████▀▘       ▄▄▄▄▄     ▗▖
 ▐█████ ▐█████▀          █████     ▐▛▀
 ▐█████ ▐███▀            █████
 ▐█████ ▐█▀              █████
 ▐█████ ▝                █████
 ▐█████▄▄▄▄▄▄▄▖          █████
 ▐███████████▛           █████
 ▐██████████▀            █████


grok
```

</details>

LitGrok 덕분에 같은 설명을 덜 반복하게 됐다면, GitHub 스타 하나가 다른 Grok Build 사용자에게 이 프로젝트를 알리는 데 도움이 됩니다.

기여하고 싶다면 작은 이슈나 풀 리퀘스트부터 시작하세요. 먼저 돌려 볼 검사는 [기여 안내](./CONTRIBUTING.md)에 있습니다. [보안](./SECURITY.md), [행동 규범](./CODE_OF_CONDUCT.md), [지원](./SUPPORT.md)도 함께 보세요. LitGrok은 xAI가 만들거나 xAI와 제휴한 것이 아닌 독립 프로젝트입니다. [MIT 라이선스](./LICENSE)로 배포되며, 이름과 로고는 [상표 정책](./TRADEMARK.md)을 따릅니다.
