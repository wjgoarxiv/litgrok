<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/cover-motion.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitGrok의 모서리가 둥근 상태 카드가 단계 지도, 작업 게이지, 스킬 줄, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 일곱 제품 이름 줄에서 LITGROK가 켜지고, 아래에서는 Grok Build 프롬프트에 요청이 입력됩니다." /></picture></p>

<div align="center"><table>
<tr><th colspan="2">LitGrok Bot · Grok Bot 커버</th></tr>
<tr><td align="center" width="240"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/mascot-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/readme/mascot.webp" /><img src="./docs/assets/readme/mascot.webp" width="220" alt="LitGrok 마스코트 반복 영상: 기울어진 크림색 눈 두 개를 가진 둥근 자두색 캐릭터가 lit 흐름을 빠르게 따라가요. 쉴 때 눈을 깜빡이고, 계획할 때 위를 흘끗 보고, 작업할 때 눈을 좁히며 머리 위에 작은 주황 불꽃이 켜지고, 검토할 때 눈을 가늘게 뜨고, 끝나면 웃는 눈으로 폴짝 뛰며 불꽃이 커져요." /></picture></td><td>이 동그란 친구가 Grok Bot 커버입니다. lit 흐름을 빠르게 따라갑니다. 쉴 때 눈을 깜빡이고, 계획할 때 위를 흘끗 보고, 작업할 때 작은 불꽃을 켜고, 검토할 때 눈을 가늘게 뜨고, 끝나면 폴짝 뜁니다.<br /><br />같은 스킬을 Cursor를 거쳐 Grok Bot에서도 쓸 수 있습니다. <a href="#grok-bot과-cursor에서-litgrok-쓰기">Grok Bot에서 LitGrok 쓰기 →</a></td></tr>
</table></div>

<h1 align="center">LitGrok</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitGrok은 xAI Grok Build에 붙이는 추가 기능입니다. Grok이 "다 됐어요"라고 말하기 전에 자기 작업을 직접 확인하게 하고, 다음 세션이 이어서 시작할 수 있도록 기록을 남기게 합니다.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/v/@litfamily/litgrok?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/dm/@litfamily/litgrok?color=D7F75B" alt="월간 npm 다운로드" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litgrok/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litgrok?style=flat" alt="GitHub 스타" /></a>
</p>

Grok Build에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지 않았습니다.
새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

LitGrok을 쓰면 같은 요청 앞에 `lit`만 붙이면 됩니다. Grok은 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적고, 실패하는
테스트를 추가해 통과시킨 뒤, 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다. 작업을 멈출 때 `handoff`라고 치면
Grok이 기록을 남기고, 다음 세션은 그 기록부터 읽고 이어서 합니다.

세션을 돌리고 모델을 고르는 일은 여전히 Grok Build가 합니다. LitGrok은 일하는 방식을 프로젝트의 `.grok/` 폴더에 일반
파일로 더할 뿐입니다.

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#이런-화면을-봅니다">화면</a> &nbsp; <a href="./docs/guide_ko-KR.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 안내서</a> &nbsp; <a href="./docs/skills_ko-KR.md">스킬</a> &nbsp; <a href="./docs/guide_ko-KR.md#움직임으로-보기"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> 영상</a> &nbsp; <a href="./docs/guide_ko-KR.md#안전하게-설치하고-지우기"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> 안전</a> &nbsp; <a href="./docs/reference_ko-KR.md">상세 안내</a> &nbsp; <a href="./README.md">English</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="LitGrok을 쓰는 Grok Build 세션의 무음 반복 영상입니다. 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 상태줄 카드가 깨어납니다. 위 테두리에는 LIT pill과 litwork, 안에는 plan, work, review, done 단계 지도, 아래 테두리에는 컨텍스트, 모델, 비용, 브랜치가 있습니다. 훅이 목표 질문 하나를 yes와 no 안내와 함께 건넵니다. 새 테스트가 실패하면 카드에 tests ✗ 1이, 고친 뒤에는 tests ✓ 2가 나옵니다. node greet.js --shout Ada가 HELLO, ADA!를 출력하면 카드는 초록 테두리와 함께 DONE ✓로 바뀝니다." /></p>

<p align="center"><sub>상태줄은 LitGrok이 샘플 세션 기록으로 직접 그린 출력이고, 그 주변의 Grok Build 화면은 다시 그린 것입니다.</sub></p>

## 설치

Node.js와 Grok Build가 있으면 됩니다. 써 보고 싶은 프로젝트에서 실행하세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

LitGrok의 스킬, 에이전트, 프로젝트 규칙, 훅을 그 프로젝트의 `.grok/` 폴더에 복사하고 다른 곳은 건드리지 않습니다.
중간에 [자동 핸드오프](./docs/guide_ko-KR.md#자동-핸드오프-자세히) 다이얼이 나옵니다. 컨텍스트가 몇 퍼센트 찼을 때 Grok이
스스로 핸드오프 메모를 남길지 고르는 것인데, 숫자를 고르기 전까지는 꺼져 있습니다. 처음이라면 40에서 시작하면 좋습니다.
마지막에 [확장](#확장-스킬)을 설치할지 `[y/N]`으로 한 번 묻는데, Enter는 아니오입니다. `--dry-run`을 붙이면 아무것도 쓰지 않고 어떤
파일이 들어가는지 먼저 보여 줍니다.

직접 해야 하는 일이 두 가지 남습니다. 프로젝트의 Git 루트에서 Grok Build를 다시 열고, `/hooks-trust`에서 훅을 살펴본 뒤
신뢰해 주세요. 그 전에는 스킬만 동작하고 훅은 쉬고 있습니다.

모든 프로젝트에서 쓰고 화면 아래에 상태 카드도 두고 싶다면 같은 줄의 끝을 `litgrok install --user --status-line`으로 바꾸세요.
이때는 사용자 규칙에 짧은 기본 약속을 넣어도 되는지 먼저 묻습니다. [설치 옵션 전체](./docs/guide_ko-KR.md#설치-옵션),
[설치가 쓰는 파일](./docs/guide_ko-KR.md#설치가-쓰는-것과-남겨-두는-것)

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

## 빠른 시작

프로젝트에서 Grok Build를 열고, 평소처럼 요청을 쓰되 맨 앞에 `lit`을 붙입니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

Grok은 LitGrok의 프로젝트 규칙을 읽고 맞는 스킬을 고릅니다. 코드를 고치는 일이면 대개 `litwork`입니다. 프로젝트에 테스트 명령이
있으면 "테스트가 통과하고 이 일이 끝났다"를 목표로 삼을지 먼저 물을 수 있습니다. `yes`나 `no`로 답하면 됩니다. 그다음
실패하는 테스트를 쓰고, 버그를 고치고, 테스트를 다시 돌린 뒤, 확인한 것과 확인하지 못한 것을 알려 줍니다.

하루 일을 마칠 때는 `handoff`라고 치세요. 만든 것, 확인한 것, 남은 일을 파일로 남기고 어디에 저장했는지 알려 줍니다. 다음에는
`lit adhd`로 지금 할 일 한 가지를 보거나, 저장된 파일을 Grok에게 주고 이어서 하라고 하면 됩니다.

`lit` 없이 보낸 요청은 평소의 Grok Build 그대로입니다. [처음 해 보기 좋은 작업, 차례대로](./docs/guide_ko-KR.md#첫-세션)

## 이렇게 입력합니다

평소에는 `lit <작업>`이면 충분합니다. 일이 크면 한 단계씩 가세요. 단계마다 다음 단계가 읽을 결과가 남습니다.

| 이렇게 입력하면 | 이런 결과를 얻습니다 |
| --- | --- |
| `lit <작업>` | 실패하는 테스트, 수정, 확인, 짧은 보고 |
| `/lit-plan <작업>` | `plans/`에 쓴 계획. `yes`라고 답하기 전에는 아무것도 고치지 않습니다 |
| 그 계획에 `yes` | 계획을 끝까지 진행하고 보고 하나를 냅니다. `yes goal`이면 끝 지점도 목표로 겁니다 |
| `/deep-interview <아이디어>` | 막연한 생각이 분명한 목표가 될 때까지 질문합니다 |
| `/lit-brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 몇 개로 추립니다 |
| `lit crucible` | 계획을 돌리기 전에는 어디서 실패할 수 있고 어디서 내 답을 기다릴지 짚고, 실행 중에는 `CONTINUE`, `FIX`, `STOP` 가운데 하나로 답합니다 |
| `/review-work` | 파일을 고치지 않고 계획이나 변경을 검토해 문제부터 알려 줍니다 |
| `/litresearch` | 주장마다 출처가 붙은 답 |
| `handoff` | 한 일과 다음 할 일을 담은 파일 |
| `lit now` | 지금 어디까지 왔고 내가 무엇을 하면 되는지. "현재 상황은?"이나 "내가 뭐하면 돼?"라고만 물어도 됩니다 |
| `lit adhd`, `lit adhd recap` | 지금 할 일 한 가지, 또는 지나온 길 전체. 한국어로 답합니다 |

스킬 43개가 들어 있습니다. [그림과 함께 모두 보기](./docs/skills_ko-KR.md),
[명령마다 동작하는 방식](./docs/guide_ko-KR.md#명령마다-동작하는-방식), [명령과 설정](./docs/guide_ko-KR.md#cli-명령과-설정)

## 이런 화면을 봅니다

여기 있는 그림은 모두 지어낸 프로젝트를 두고 LitGrok 코드가 직접 그린 것입니다.

**일하는 동안에는** 상태 카드가 지금 단계, 다음 작업, 실행 중인 도구, 컨텍스트가 찬 정도를 보여 줍니다. 질문이 사용자를 기다리면
금색으로 바뀝니다. `--user --status-line`으로 설치했을 때만 Grok Build에 나옵니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="LitGrok 상태 카드. 윗변에 설치된 버전이 적힌 LIT 알약과 litwork 5s, 오른쪽에 WORK. 단계 지도에서 work 1/3이 켜져 있고, task 1/3 게이지 옆에 다음 작업 2. Fix the quoted-field reader, 그 아래 스킬 litwork, 5초째 실행 중인 Bash. 아랫변에는 context 42%, 2m, Grok 4.5 [high], $0.42, 브랜치 main. 오른쪽에는 별과 함께 반쯤 잠긴 줄무늬 해가 있다." /><br /><b>상태 카드</b> · 작업이 진행 중일 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="같은 카드의 윗변에 YOUR TURN과 question, 3초째 실행 중인 Ask, 단계 지도의 work 3/7, 다음 작업 4. Document the flag. 테두리와 해가 금색이다." /><br /><b>상태 카드</b> · 질문이 사용자를 기다릴 때</td></tr>
</table>

**긴 실행이 끝나면** 보고 하나가 나옵니다. 끝난 일, 막힌 일과 그 이유, 건너뛴 명령, 파일을 되돌리는 명령이 들어 있습니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="start-work 실행의 마지막 보고. plans/p.md가 스스로 끝났고 답을 기다리는 것은 없다. 네 줄 가운데 셋이 끝남: 실패하는 테스트 쓰기, 따옴표 필드 읽기 고치기, 전체 테스트 돌리기. 막힌 줄: 새 버전 배포는 사용자가 해야 한다. 건너뛴 명령: git push origin main, npm publish --access public. 마지막 줄은 프로젝트를 되돌리는 litgrok start-work restore 명령이고, --exact를 붙이면 그 뒤에 생긴 파일도 지운다." /><br /><b>start-work</b> · 묻지 않고 끝낸 실행의 보고</td></tr>
</table>

**다시 돌아왔을 때는** `lit adhd recap`이 여정 지도를 그려 줍니다. 끝낸 계획, 지금 돌아가는 것, 나를 기다리는 것, 목표까지 남은 거리,
다음 한 걸음이 나옵니다. 아래는 터미널에 그린 모습이고, 채팅에서는 같은 다섯 부분을 표와 목록으로 보여 줍니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/recap-ko.webp" width="820" alt="지어낸 csv-tools 프로젝트의 lit adhd recap 화면. 한 줄 요약, 끝난 계획 세 개와 다음 계획이 북극성까지 이어지는 길, 돌아가는 것 없음, 나를 기다리는 질문 하나, 게이지 두 개(기준 3개 중 2개 통과, 로드맵 7줄 중 4줄), 그리고 go로 1.0 준비를 시작하는 다음 한 걸음이 있다." /><br /><b>lit-adhd</b> · 여정 지도</td></tr>
</table>

[더 많은 화면: 설치, 목표 질문, 묻는 실행, 여섯 줄 카드](./docs/guide_ko-KR.md#더-많은-화면)

## 자리를 비워도 이어집니다

`/lit-plan <작업>`으로 계획을 쓰고 `yes`라고 답하세요. LitGrok이 먼저 프로젝트 파일의 사본을 저장하고, Grok은 아무것도 묻지 않고
계획을 끝까지 진행합니다. push, 배포, 태그, 버전 올리기, 비밀 정보 읽기, 프로젝트 밖에 쓰기는 하지 않습니다. 이런 단계는
건너뛰고 보고에 적어 두니, 필요하면 직접 실행하면 됩니다.

결과가 마음에 들지 않으면 보고 마지막 줄의 명령으로 저장해 둔 파일을 되돌릴 수 있습니다. 이 안전장치는 명령을 글자로 읽고
판단하므로 조심스러운 도우미로 생각해 주세요. 샌드박스는 아닙니다. 또 훅으로 동작하기 때문에 훅을 신뢰한 프로젝트에서만
작동합니다.

Grok Build에서는 훅이 `/compact`를 시작할 수 없습니다. Grok이 스스로 압축하면 실행은 그 뒤에 이어지고, 쉬고 있는 세션에서
`/compact`를 직접 실행했다면 `continue`라고 입력하면 됩니다.
[실행이 움직이는 방식과 묻는 실행](./docs/guide_ko-KR.md#계획-실행-묻지-않는-실행과-묻는-실행) ·
[컨텍스트가 차기 전에 핸드오프 남기기](./docs/guide_ko-KR.md#자동-핸드오프-자세히)

## 확장 스킬

슬라이드, Word 보고서, Excel 시트, 그림, 웹 페이지, 짧은 영상, 3D 장면은
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) 선반에 있는 스킬 열일곱 개가 만듭니다. 미리 준비할 것은 없습니다.
발표자료를 부탁하면 Grok이 그 스킬을 설치할지 한 번 묻고, 예라고 답하면 직접 설치한 뒤 발표자료를 만듭니다. 3D 장면 스킬 일곱 개는
LitGrok 안에 안내 파일이 없어서, `litgrok install`이 끝날 때의 `[y/N]`(Enter는 아니오)이나
`litgrok extensions install --family 3dscenes`로 설치합니다. 렌더링에는 Blender가 필요하고, 이 스킬들은 Blender를 설치하지 않습니다.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="190" alt="반응기 원료 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101이 실제 생김새로 그려져 있고, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 오른쪽 범례와 아래 표제란이 있다." /><br /><b>lit-schematic</b><br />P&amp;ID, 팩의 예시</td><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="190" alt="모바일 뱅킹 앱 3분기 데이터 리뷰 슬라이드 열 장의 모음. 짙은 남색 바탕에 호박색 강조, KPI 표지, 선과 막대 그래프, 리텐션 코호트 표, 구간 표지, 지표 정의, Android와 iOS 비교, 4분기 출시 일정." /><br /><b>lit-pptx</b><br />슬라이드 열 장</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="190" alt="옥상 태양광 설치 첫해를 다룬 한국어 Word 보고서의 앞 세 쪽. 굵은 제목 블록, 핵심 수치 띠, 절 제목, 괘선 데이터 표." /><br /><b>lit-docx</b><br />한국어 Word 보고서</td><td width="25%" valign="top"><img src="./docs/assets/showcase/page.webp" width="190" alt="frontend-ui-ux가 만든 랜딩 페이지: 설치 명령이 있는 히어로, 순서 안내, 요금제와 자주 묻는 질문. 휴대폰 너비에서 가로 스크롤 없이 보입니다." /><br /><b>frontend-ui-ux</b><br />랜딩 페이지</td></tr>
<tr><td colspan="4" valign="top"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="실험대 위 가스 하이드레이트 실험 장치의 실사 렌더. 빨간 가스 실린더, 시린지 펌프, 가스 크로마토그래프, 유리 항온수조 속 관찰 셀이 있고, 바닥의 냉각기가 검은 호스 두 개로 수조에 이어진다." /><br /><b>3d-plant</b> · 하이드레이트 실험 장치의 P&amp;ID를 3D로 만들어 렌더링한 그림, 팩의 예시</td></tr>
</table>

| 확장 | 만드는 것 |
| --- | --- |
| `lit-pptx` | PowerPoint 발표자료 |
| `lit-docx` | Word 보고서, 제안서, 원고 |
| `lit-xlsx` | 수식이 살아 있는 Excel 통합 문서 |
| `lit-diagram-drawer`, `lit-schematic`, `lit-scientific-visualization` | 다이어그램, P&ID와 단면도, 데이터 그래프 |
| `frontend-ui-ux`, `visual-qa` | 웹 페이지, 완성된 화면의 시각 검수 |
| `lit-typographic-motion`, `readme-studio` | 짧은 영상, README 커버 |
| `3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant` | 3D 장면: 계획, 모델, 재질과 조명, 에셋, 웹 장면, 검토, 설비 배치 |

[손으로 설치하기, 업데이트와 제거](./docs/guide_ko-KR.md#확장-스킬)

## Grok Bot과 Cursor에서 LitGrok 쓰기

Grok Build가 없어도 Grok Bot에서 같은 스킬 43개를 쓸 수 있습니다. Grok Bot과 Cursor는 이 저장소의 `.cursor-plugin/plugin.json`을
함께 읽고, Cursor에 추가한 것은 Grok Bot의 **Connect apps**에 나옵니다.

1. Cursor에서 **Customize**를 열고 **Add Marketplace**를 고릅니다. **From GitHub Repository**를 고른 뒤 `https://github.com/wjgoarxiv/litgrok`을 붙여 넣습니다.
2. Cursor에 생긴 LitGrok 마켓플레이스 항목에서 **Add**를 누릅니다.
3. Grok Bot에서 **Connect apps**를 열고 **Your plugins**에서 LitGrok을 찾아 추가합니다. 아직 보이지 않으면 Grok Bot을 다시 시작한 뒤 확인해 주세요.

그다음 "litwork로 할 일 목록을 만들어 줘"처럼 스킬 이름과 할 일을 같이 적으면 됩니다. 훅, 프로젝트 규칙, 상태 카드, 스스로 끝내는
실행은 Grok Build에서만 동작합니다.
[어디에서 무엇을 불러오는지, 스킬 이름 43개](./docs/guide_ko-KR.md#grok-build와-grok-bot-비교)

## 점검, 업데이트, 제거

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor      # 모두 제자리에 있는지 확인
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install     # 같은 줄을 다시 실행하면 업데이트
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall   # LitGrok이 넣은 것을 제거
```

`--user`로 설치했다면 뒤의 두 줄에도 `--user`를 붙이세요. 새 버전이 나오면 `doctor`가 알려 줍니다. 사용자 설치는 하루에 한 번 스스로
업데이트됩니다. 끄려면 `LITGROK_NO_AUTO_UPDATE=1`을 쓰거나 `litgrok config autoUpdate off`를 실행하세요. 직접 고친 파일은 덮어쓰거나 지우지 않고, 명령을 멈춘 뒤 그 파일 이름을 알려 줍니다.
[더 자세히](./docs/guide_ko-KR.md#점검-업데이트-제거)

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

LitFamily의 일곱 제품은 각자 자기 호스트에서 따로 동작하니, 쓰는 것 하나만 설치하면 됩니다.
[LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode), LitGrok,
[LitMuse](https://github.com/wjgoarxiv/litmuse), [LitGravity](https://github.com/wjgoarxiv/litgravity)가 있고,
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

기여하고 싶다면 작은 이슈나 풀 리퀘스트부터 시작하세요. 먼저 돌려 볼 검사는 [기여 안내](./CONTRIBUTING.md)에 있습니다. [보안](./SECURITY.md), [행동 규범](./CODE_OF_CONDUCT.md), [지원](./SUPPORT.md)도 함께 보세요. LitGrok은 [MIT 라이선스](./LICENSE)로 배포되며, 이름과 로고는 [상표 정책](./TRADEMARK.md)을 따릅니다.
