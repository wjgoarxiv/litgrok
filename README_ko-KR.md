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

<p align="center"><a href="#30초-설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#만들-수-있는-것">결과물</a> &nbsp; <a href="./docs/guide_ko-KR.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 안내서</a> &nbsp; <a href="./docs/skills_ko-KR.md">스킬</a> &nbsp; <a href="./docs/guide_ko-KR.md#움직임으로-보기"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> 영상</a> &nbsp; <a href="./docs/guide_ko-KR.md#안전하게-설치하고-지우기"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> 안전</a> &nbsp; <a href="./docs/reference_ko-KR.md">상세 안내</a> &nbsp; <a href="./README.md">English</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="LitGrok을 쓰는 Grok Build 세션의 무음 반복 영상입니다. 프롬프트 &quot;lit add a --shout flag that prints the greeting in capitals, with a test&quot;를 보내면 상태줄이 테두리 있는 카드로 자랍니다. 위 테두리에는 LIT pill과 litwork, 안에는 단계 지도와 다음 작업이 이름으로 보이는 0/3 작업 게이지, 아래 테두리에는 컨텍스트, 모델, 브랜치, 버전이 있습니다. 도구가 돌 때마다 위 테두리의 도구 수가 올라가고, node greet.js --shout Ada가 HELLO, ADA!를 출력하면 카드는 tests ✗ 1에서 tests ✓ 2로 바뀌며, 리뷰 레인 모양을 거쳐 초록 테두리의 DONE ★로 끝난 뒤 어두워진 노을 아래에서 쉽니다. 약 300 ms 단위로 다시 그립니다." /></p>

<p align="center"><sub>상태줄은 LitGrok이 샘플 세션 기록으로 직접 그린 출력이고, 그 주변의 Grok Build 화면은 다시 그린 것입니다.</sub></p>

<details>
<summary>왜 LitGrok인지, 누구에게 맞는지</summary>

Grok Build는 시작이 빠릅니다. 한 줄만 입력하면 바로 일을 시작합니다. 문제는 그다음입니다. 세션이 길어지면 컨텍스트가
차서 대화가 압축되고, 새 세션은 앞 세션이 알던 내용을 모른 채 시작하며, "다 됐다"는 말도 모델이 그렇게 말했다는
뜻일 때가 많아서 결국 어디까지 했는지 다시 설명하고 무엇이 실제로 되는지 손으로 확인하게 됩니다.

LitGrok은 세션마다 따라갈 순서를 줍니다. 큰 변경은 첫 수정 전에 계획부터 글로 남기고, 작업은 그 계획에 비추어
확인하며, 아무도 확인하지 못한 부분은 미확인으로 표시합니다. 멈추기 전에는 무엇을 만들었고, 무엇을 확인했고, 무엇이
남았는지 인수인계 문서에 적어 두어서 다음 세션이 그 문서를 읽고 이어 갈 수 있습니다.

한 자리에서 끝나지 않는 일을 Grok Build로 하는 분께 잘 맞습니다. 며칠에 걸쳐 만드는 기능, 테스트로 수정을 증명하고
싶은 버그, 합치기 전에 검토를 받고 싶은 리팩터링 같은 일입니다. 편집할 수 있는 발표자료와 Word 보고서를 만들고,
다이어그램과 장치 모식도를 그리고, 딱딱한 한국어나 영어 문장을 다듬는 일도 하며, LitGrok 자체에는 계정도 로그인도
필요 없습니다.

위 영상은 요청 하나가 끝나기까지의 한 판입니다. 첫 줄은 사용자가 입력하고, 둘째 줄은 훅이 답하고, 셋째 줄은 상태 행이 작업을
따라 바뀝니다. 세 줄로 줄이면 이렇습니다.

```text
입력      lit add a --shout flag that prints the greeting in capitals, with a test
한 일     테스트를 먼저 쓰고, greet.js를 고치고, 테스트와 CLI를 다시 돌림
끝        node greet.js --shout Ada가 HELLO, ADA!를 출력   litwork complete · 35s · 2 tools
```

</details>

## 두 가지 사용법

**간단하게.** 요청 맨 앞에 `lit`을 붙이고 나머지는 평소처럼 씁니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

Grok이 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 확인한 내용을 알려 줍니다. 대부분의
작업은 이것으로 충분합니다.

Grok Build에서는 시작하는 방식이 조금 다릅니다. Grok Build는 프롬프트 훅이 내놓은 답을 모델에게 넘기지 않아서, 훅이
`lit`을 대신 켜 줄 수 없습니다. 그 대신 Grok은 매 턴 LitGrok의 프로젝트 규칙을 읽습니다. 규칙은 프롬프트 맨 앞의
`lit`을 신호로 보고, 거기에 맞는 스킬은 Grok이 직접 고릅니다. 코드를 고치는 일이면 위 영상처럼 대개 `litwork`가
뽑힙니다. 어떤 스킬이 돌지 확실히 정하고 싶다면 스킬 이름을 슬래시 명령으로 치면 됩니다.
`/litwork src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘`도 같은 일을 합니다.

`lit`을 문장 끝에 붙여도 됩니다. `로그인 버튼 고쳐줘 lit`이나 `fix the date parsing bug in src/dates.js lit`처럼
쓰면 LitGrok 훅은 맨 앞에 `lit`을 쓴 것과 똑같이 작업의 시작으로 받아들입니다. 테스트 명령이 있는 프로젝트라면 첫
턴에서 `Set goal for this lit-loop: /goal <condition>? (yes / no)`라는 목표 질문이 나오고, `lit` 앞에 쓴 말이
끝낼 기준이 됩니다. 끝에 붙인 `litwork`나 `lit-loop`도 같고, 맨 앞에 쓴 `lit-loop <작업>`도 이제 작업으로 셉니다.
`lit`만 보내거나 `lit.`처럼 뒤에 문장부호만 붙이면 아무것도 묻지 않습니다. 스킬을 고를 때 프로젝트 규칙은 여전히
맨 앞의 `lit`을 봅니다. 어떤 스킬이 돌지 확실히 하고 싶다면 `lit`을 앞에 쓰거나 `/litwork`를 쓰세요.

`lit` 없이 보낸 프롬프트는 평소의 Grok Build 턴으로 흘러가고, LitGrok은 여기에 아무것도 붙이지 않습니다. 예외는
다이어그램, 데이터 그림, 장비 도면, 영상을 만들어 달라는 요청뿐입니다. 이때는 그 턴의 첫 도구 호출이 해당 스킬을
"none"과 함께 권하고, 직접 고르기 전에는 아무것도 불러오지 않습니다. 제안이 도구 호출을 기다리는 까닭은 Grok
Build가 프롬프트 훅의 출력을 버리기 때문입니다.

**본격적으로.** 큰 작업은 한 단계씩 나아갑니다. 각 단계의 결과를 다음 단계가 이어받고, 필요 없는 단계는 건너뛰면
됩니다. 단계마다 스킬 이름 앞에 슬래시를 붙여 부릅니다.

| 단계 | 입력 | 하는 일 |
| --- | --- | --- |
| 1. 넓게 보기 | `/lit-brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 고를 만한 몇 개로 추립니다 |
| 2. 구체화 | `/deep-interview <아이디어>` | 목표가 분명해질 때까지 Grok이 질문합니다 |
| 3. 계획 | `/lit-crucible <접근법>` 또는 `/lit-plan <작업>` | crucible은 접근법의 약점을 먼저 찌르고 살아남은 조건을 계획으로 넘깁니다. lit-plan은 단계를 `plans/`에 쓰고 승인을 기다립니다 |
| 4. 실행 | 계획에 `yes`, 또는 `/litwork <작업>` | 정확히 `yes`라고 답하면 그 계획으로 `/start-work`가 시작되고, `yes goal`이면 끝 지점도 목표로 걸립니다. 계획 없는 작업은 `/litwork`가 테스트와 확인을 거치며 진행합니다 |
| 5. 검토 | `/review-work` | 파일을 고치지 않는 여러 갈래로 검토하고, 발견한 문제부터 알려 줍니다 |
| 6. 넘겨주기 | `handoff` 또는 `/lit-handoff` | 만든 것, 확인한 것, 남은 것을 `.handoff/HANDOFF.md`에 남깁니다 |

설치는 프로젝트 폴더에서 한 줄입니다. 그다음 Git 루트에서 Grok Build를 다시 열고 `/hooks-trust`에서 훅을 신뢰해
주세요(처음 써 보는 전체 과정은 [빠른 시작](#빠른-시작)에 있습니다).

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

## 길 고르기

| 하고 싶은 일 | 할 일 | 가는 곳 |
| --- | --- | --- |
| 프로젝트 하나에서 써 보기 | 설치 한 줄 실행 | [30초 설치](#30초-설치) |
| 첫 작업 돌려 보기 | 다시 시작, 훅 신뢰, `/litwork` 보내기 | [빠른 시작](#빠른-시작) |
| 실제 결과물 보기 | 그림, 발표자료, 문서, 페이지 | [만들 수 있는 것](#만들-수-있는-것) |
| 알맞은 명령 고르기 | 계획, 구현, 검토, 조사, 브리프 | [무엇을 할 수 있나요](#무엇을-할-수-있나요) |
| 압축 뒤에도 이어서 일하기 | 자동 핸드오프 켜기 | [자동 핸드오프](#자동-핸드오프) |
| Grok Bot에서 쓰기 | Cursor 마켓플레이스 추가 | [Grok Bot과 Cursor에서 LitGrok 쓰기](#grok-bot과-cursor에서-litgrok-쓰기) |
| 발표자료, 문서, 그림 만들기 | 확장 설치 | [확장 스킬](#확장-스킬) |
| 설정 바꾸기, 실행 되돌리기 | `litgrok config`, `start-work restore` | [명령과 설정](#명령과-설정) |
| LitGrok 업데이트, 제거 | `doctor`, `install`, `uninstall` | [필요한 것, 업데이트, 제거](#필요한-것-업데이트-제거) |

## 30초 설치

Node.js와 Grok Build가 있으면 됩니다. 써 보고 싶은 프로젝트의 대화형 터미널에서 실행하세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

전역 `npm install -g @litfamily/litgrok`은 패키지만 내려받고 아무것도 설치하지 않습니다. postinstall이 `litgrok install` 줄을 출력하지만 기본 npm 실행은 postinstall 출력을 숨기므로(`--foreground-scripts`를 붙이면 보입니다), 위 줄은 직접 실행해야 합니다.

설치 프로그램은 LitGrok의 스킬, 에이전트, 프로젝트 규칙, 훅을 `<project>/.grok/`에 복사하고 다른 곳은 건드리지
않습니다. 마지막 카드에 `LitGrok … is ready`(`--yes`면 `Status: Ready`)가 있어야 하고, 사용자만 할 수 있는 두 단계([빠른 시작](#빠른-시작) 1단계)도
함께 나옵니다. 나중에 같은 명령을 다시 실행하면 업데이트됩니다.

| 옵션 | 하는 일 | 쓰는 때 |
| --- | --- | --- |
| `--dry-run` | 파일이 들어갈 곳을 모두 보여 주고 아무것도 쓰지 않음 | 먼저 살펴보고 싶을 때 |
| `--round` | 아이콘 글꼴이 없을 때 상태 행의 둥근 끝을 위한 작은 글꼴을 추가함 | 상태 행의 끝이 네모일 때 |
| `--user` | `~/.grok/`에 설치해 어느 프로젝트에서나 스킬과 규칙이 있게 함 | 모든 프로젝트에서 쓰고 싶을 때 |
| `--user`에 붙인 `--status-line` | LIT 상태 행을 켬 | Grok은 상태 행을 사용자 설정에서만 읽음 |
| `@latest` 자리의 `--package @litfamily/litgrok@1.1.4` | 이 릴리스로 고정 | 팀 전체가 같은 파일을 쓰게 하고 싶을 때 |

<details>
<summary>같은 패키지를 두는 곳: 이 프로젝트, 사용자 계정, Grok Bot</summary>

| 두는 곳 | 추가하는 방법 | 파일이 있는 곳 |
| --- | --- | --- |
| Grok Build, 이 프로젝트 | [설치 한 줄](#30초-설치) | `<project>/.grok/` |
| Grok Build, 사용자 계정 | `litgrok install --user`, 상태 행까지 원하면 `--status-line` | `~/.grok/` |
| Grok Bot, Cursor를 통해 | Add Marketplace, From GitHub Repository, 그다음 Connect apps | 이 저장소의 `.cursor-plugin/plugin.json` |

[다른 설치 방법, 로컬 패키지, 안전 장치](./docs/guide_ko-KR.md#설치-옵션)

</details>

### 설치가 쓰는 것과 남겨 두는 것

설치 프로그램은 패키지에서 파일을 모은 뒤, `.grok/`까지 가는 경로의 폴더가 모두 실제 폴더인지 확인하고 파일마다
`.litgrok-install-manifest.json`(지난 설치 때 남긴 해시 목록)과 대조합니다. 아직 없는 파일은 새로 쓰고, 해시가 그대로인
파일은 LitGrok이 넣은 것이므로 교체하거나 이미 최신이면 그대로 둡니다. 직접 고친 파일이 하나라도 있으면 아무것도 쓰기
전에 멈추고 그 파일 이름을 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/installer.ko.dark.png" /><img src="./docs/assets/readme/diagrams/installer.ko.light.png" width="960" alt="litgrok install이 쓰는 것과 남겨 두는 것을 그린 흐름도. litgrok install(--dry-run이면 쓰지 않고 보여 줌)은 PAYLOAD(패키지의 .grok/에서 스킬·에이전트·규칙·훅을 찾음), SAFETY(경로의 폴더가 모두 실제 폴더인지 확인, 심볼릭 링크면 거부), OWNERSHIP(파일마다 매니페스트와 대조) 순서로 진행한다. 아직 없음이면 새로 씀, LitGrok 파일이 그대로면 교체하거나 그대로 둠, 설치 뒤에 바뀌었으면 쓰기 전에 멈춤이며 Refusing to overwrite different existing file: path를 보여 준다. 새로 쓴 파일과 교체한 파일은 WRITE, 그리고 설치 결과로 가고, Status: Ready와 함께 .litgrok-install-manifest.json이 파일마다 해시를 기록한다. 옆 카드에는 기본 위치 project/.grok/, --user면 ~/.grok/이라고 적혀 있다. Next: restart Grok Build 다음은 설치 프로그램이 남겨 두는 두 단계로, Git 루트에서 Grok Build 열기(일반 폴더라면 git init은 직접 실행)와 /hooks-trust로 훅 신뢰하기(그 전까지 프로젝트 훅은 꺼져 있음)다. 설치 프로그램은 git init도, 신뢰 변경도 하지 않는다." /></picture></p>

많이들 걸리는 곳은 마지막 두 칸입니다. 설치 프로그램은 둘 다 사용자에게 남겨 두고, 둘 다 하기 전까지 스킬과 규칙은
동작하지만 훅은 기다립니다. 두 단계는 [빠른 시작](#빠른-시작) 1단계에 있습니다.

### 코딩 에이전트에게 설치 맡기기

프로젝트 폴더에서 에이전트를 열고 아래 프롬프트를 붙여 넣으세요. 이 프롬프트는 에이전트에게 계획을 먼저 보여 주고
승인을 기다리라고, 공식 npm 패키지만 쓰라고, 결과를 확인한 뒤에 보고하라고 지시합니다. LIT 상태 행과, 둥근 끝을 위한
작은 아이콘 글꼴도 원하는지 물어봅니다.

<details>
<summary>코딩 에이전트용 설치 프롬프트</summary>

에이전트의 셸에는 터미널이 연결되어 있지 않습니다. 그래서 설치 줄에 `--yes`를 붙이고, 설치를 미리보기로 바꾸는 `CI`를
지웁니다. `litgrok install --agent`도 같은 단계를 영어로 보여 줍니다.

```text
xAI Grok Build용 스킬 묶음인 LitGrok을 이 프로젝트에 설치해 줘.
공식 npm 패키지 @litfamily/litgrok만 써. 저장소를 클론하거나, 다른 설치 스크립트를 실행하거나, 다른 패키지를 쓰지 마.
먼저 Node.js와 Grok Build가 설치되어 있는지, 이 폴더가 프로젝트의 Git 루트인지 확인해. Git 저장소가 아니면 git init을 실행하기 전에 나에게 물어봐.

1. 미리 봐. 아무것도 쓰지 않아.
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run --round
   무엇이 바뀌는지 나에게 보여 줘.
2. 나에게 물어봐. 한 번에 대답할게.
   - 모두 기본값으로 할까? 그러면 4단계 명령을 그대로 써. 다른 대답이 있으면 그 옵션을 명령 끝에 붙여.
   - 어디에 설치할까? 기본값: 이 프로젝트의 .grok 폴더. --user: 모든 프로젝트에서 쓰도록 ~/.grok에 설치.
   - Grok Build 아래쪽에 LIT 상태 행을 보여 줄까? 기본값: 아니요. --user --status-line: 예. LitGrok을 ~/.grok에 복사하고, ~/.grok/config.toml을 백업한 뒤 상태 행을 추가해. 둥근 끝이 보이는 곳이 이 상태 행이야.
   - 턴이 끝나면 터미널 알림을 보낼까? 기본값: 아니요. --user --notify: 예.
   - LitGrok 규칙 파일에 짧은 기본 규칙(ground rules)을 넣을까? 기본값: 예. --no-ground: 아니요.
   - 상태 행의 끝을 어떻게 그릴까? 기본값: auto 또는 전에 저장한 선택. --glyphs: 옵션 뒤에 round, square, auto 가운데 하나.
   - 이 설치가 기록할 권한 모드는? 기본값: safe. --permission-mode --yolo: 첫 옵션 뒤에는 safe, balanced, yolo 가운데 하나, 두 번째 옵션만 쓰면 yolo.
   - 자동 핸드오프는 꺼진 채로 시작해. 나중에 내가 npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on <percent>로 켤 수 있어.
   - 아이콘 글꼴: --round는 이 컴퓨터에 아이콘 글꼴이 없을 때만 SymbolsNerdFontMono-Regular.ttf와 라이선스 파일을 ~/Library/Fonts(macOS)나 ${XDG_DATA_HOME:-~/.local/share}/fonts(Linux)에 추가해. Windows에서는 글꼴을 추가하지 않아.
3. 내가 예라고 할 때까지 기다려. 이 패키지만 쓰고 다른 소스를 추가하지 마. 훅 승인, 신뢰, 로그인은 나 대신 하지 마.
4. 설치해.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round
   상태 행까지 원하면 이 명령이야.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round --user --status-line
   Windows PowerShell나 cmd에서는 이 명령을 쓰고, 다른 옵션은 마지막 따옴표 앞에 붙여.
   cmd /c "set CI=&& npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round"
5. 나중에 업데이트할 때는 처음 설치한 옵션으로 같은 명령을 다시 실행해. 저장한 끝 모양은 그대로 남아.
6. 확인해. 설치 결과에 "Status: Ready"나 "Status: Already current"가 있고 ROUND_ENDS: 줄이 하나 나와. 그다음 실행해.
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
   종료 코드가 0이고 "litgrok"과 버전, ROUND_ENDS: 줄 하나가 나오면 통과야. 설치의 마지막 줄에 아무것도 설치하지 않았다고 나오거나(Nothing was installed) 어느 단계가 실패하면 그 줄을 나에게 보여 주고 멈춰.
7. 둥근 끝을 확인해. 이것을 보여 주고 양쪽 끝이 둥근지 나에게 물어봐:  LIT 
   - 둥글면: 설치 명령에 --glyphs round를 붙여 다시 실행해. 선택이 저장돼. 되돌리려면 --glyphs auto.
   - 네모 상자로 보이면: 설치 명령에 --glyphs square를 붙여 다시 실행해. 둥근 끝을 보려면 터미널 글꼴이 전체 Nerd Font이거나 symbols 글꼴이 대체 글꼴이어야 해(iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 전체 Nerd Font가 필요해.
   - SSH나 휴대폰이라 내가 알 수 없으면: 그대로 둬. 기본값은 --glyphs auto야.
8. 무엇을 어디에 썼는지, 설치 프로그램이 거부한 것, 확인하지 못한 것을 보고해. 그리고 나만 할 수 있는 일을 알려 줘: 프로젝트의 Git 루트에서 Grok Build 다시 시작하기, /hooks-trust로 프로젝트 훅을 살펴보고 신뢰하기, Grok Build에 로그인하기.
```

</details>

## 빠른 시작

1. 프로젝트의 Git 루트에서 Grok Build를 열거나 다시 시작합니다. 일반 폴더라면 먼저 직접
   `git init`을 실행하세요. Git 루트가 없으면 스킬과 규칙은 불러와도 훅은 꺼진 채로 남습니다.
   Grok은 신뢰한 Git 프로젝트 루트에서만 프로젝트 훅을 실행하니, `/hooks-trust`에서 훅을 살펴보고
   신뢰해 주세요. [다른 신뢰 방법과 훅이 보이지 않을 때 확인할 것](./docs/guide_ko-KR.md#훅이-보이지-않을-때)
2. `/skills`에 LitGrok 스킬이, `/hooks`에 훅 등록이 보이는지 확인합니다.
3. 외부 서비스가 필요 없는 작은 작업부터 보내 보세요.

```text
/litwork 외부 의존성 없이 index.html 하나로 할 일 목록을 만들어줘. 추가·완료·삭제 동작을 구현하고, 확인한 내용과 다음 할 일을 남겨줘. 브라우저를 자동으로 열지 말고 내가 확인할 순서를 알려줘.
```

4. `index.html`을 직접 열어 항목을 추가하고, 완료로 표시하고, 지워 보세요. 이렇게 직접 눌러 보는 것이 실제 확인이고,
   해 보지 못한 부분은 미확인으로 남습니다.

훅이 로드되면 새 세션이 작은 노을 LIT 마크(Grok이 훅 출력을 파이프로 읽으므로 색은 없습니다)와
`LitGrok payload present: skills, project rules, hooks, and the
npx installer.` 줄로 시작합니다. `/litwork`는 모델에게 답을 🔥 **LIT IGNITED · litwork** 🔥로 시작해 체크리스트를
따라가고, 확인한 내용과 다음 할 일로 끝내라고 요청합니다.
[LitGrok이 출력하는 화면 모음](./docs/guide_ko-KR.md#화면에-나오는-모습)

메시지를 그냥 `lit`으로 시작하고 할 일을 적어도 됩니다. 그러면 프로젝트 규칙이 Grok Build에 알맞은 스킬을 고르라고
안내하고, 어떤 스킬을 골랐는지는 세션에서 보입니다. 하루 작업을 멈추기 전에는 인수인계를 요청하세요.

```text
/lit-handoff 지금까지 만든 것, 확인한 것, 남은 일을 기록하고 저장 경로를 알려줘.
```

다음 세션에서는 돌려받은 경로를 Grok Build에 알려 주고, 그 문서를 읽은 뒤 현재 파일 상태부터 확인하라고 요청하세요.
새 Git 프로젝트라면 `.handoff/HANDOFF.md`에 저장됩니다.
[인수인계 문서가 저장되는 곳](./.grok/skills/lit-handoff/SKILL.md)

## 만들 수 있는 것

LitGrok만으로는 슬라이드, 보고서, 그림을 만들지 않습니다. LitGrok이 바꾸는 것은 작업이 이어지는 동안 Grok Build 세션이 보여 주는 화면과,
쉬다가 돌아왔을 때 마주하는 것입니다. 아래 그림은 모두 LitGrok 자체 코드(설치 프로그램, 상태줄, 훅, lit-adhd 수집기)가 실제로 낸
출력이며, 임시 프로젝트에서 캡처했습니다.

### 설치하고, 무엇을 했는지 보기

`litgrok install`은 노을빛 마크로 시작해 질문 하나를 합니다. 사용자 규칙에 짧은 기본 약속 절을 넣을지 묻습니다. 끝나면
단계가 한 줄로 접히고, 마무리 카드에 쓴 것, Grok Build가 맡는 설정(모델 경로, 모델 선택기, 출력 스타일), 사용자에게 남은 일(프로젝트 훅
신뢰와 재시작)이 나옵니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/install-banner.webp" width="820" alt="터미널에서 실행한 litgrok install: 줄무늬 노을 위의 픽셀 LIT 마크, 현재 버전과 Grok Build skills, project rules, hooks가 적힌 litgrok 줄, Installs into ~/.grok, user scope, 409 files, byte-identical copies 안내, 그리고 LIT 1/1 Ground rules 카드에 Yes 버튼과 No (default) 버튼, 키 안내 y / n answer, arrows switch, Enter = No." /><br /><b>litgrok install</b> · 첫 질문</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/install-done.webp" width="820" alt="마무리 카드: LitGrok 설치 완료. Installed: scope ~/.grok, files 408 written, status line configured, ground rules in your user rule. Settings: model route host-owned, model picker and output styles left to Grok Build. Next: project hooks require trust from a Git project root; restart Grok Build." /><br /><b>litgrok install</b> · 설치 결과</td></tr>
</table>

### 일하는 모습 지켜보기

상태줄은 프롬프트 아래에 놓이는 테두리 카드입니다. 단계 지도(plan, work, review, done), 다음 작업 이름이 보이는 작업 게이지, 스킬과
테스트, 돌고 있는 에이전트 수, 지금 실행 중인 도구가 나오고, 아래 테두리에는 컨텍스트, 모델, 브랜치가 있습니다. 빈자리의 노을은
상태에 따라 바뀝니다. 사용자를 기다릴 때는 금색이고, 쉴 때는 어두워집니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="Grok Build 세션의 LitGrok 상태 카드: 윗변에 파랑에서 분홍으로 이어지는 Tokyo Night 그라디언트 LIT 알약과 litwork 5s, 1 tool, WORK. 단계 지도에서 work 1/3이 켜져 있고, task 1/3 옆에 next, 2. Fix the misspelling in notes.txt. 스킬 litwork. Bash 0:05. context 42%, 2m, Grok 4.5 [high], $0.42, git main. 오른쪽에는 별과 함께 청록·파랑·보라로 반쯤 잠긴 해." /><br /><b>상태줄</b> · 작업이 진행 중일 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="같은 카드의 윗변에 YOUR TURN과 question, 실행 중인 도구로 Ask 0:03, 금색 해." /><br /><b>상태줄</b> · 질문이 사용자를 기다릴 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-handoff.webp" width="820" alt="같은 카드의 윗변과 스킬 줄에 경고 context 54% at or above 50%, 아랫변에 handoff@50%." /><br /><b>상태줄</b> · 컨텍스트가 핸드오프 지점을 넘었을 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-done.webp" width="820" alt="끝난 review-work의 카드: plan, work, review, done이 모두 체크, task 7/7, 리뷰 레인 behavior, test, safety, integration, documentation, regression, 윗변에 별이 있는 DONE, 초록 테두리." /><br /><b>상태줄</b> · 끝났을 때</td></tr>
</table>

### 목표로 시작해 목록으로 끝내기

`lit loop`와 할 일을 입력하세요. 테스트 명령이 있는 프로젝트라면 LitGrok이 목표 질문 하나를 기록합니다. 테스트가 통과하고 할 일이
끝났다는 목표입니다. Grok Build는 프롬프트 훅이 출력한 글을 버리므로, 질문은 첫 도구 호출에 실려 가고 Grok이 사용자에게 보여 줍니다.
`yes`라고 답하면 목표가 켜집니다.

계획한 실행(`lit plan` 다음 `yes`) 동안 Grok은 아무것도 묻지 않고 계속 일합니다. 첫 단계 전에 LitGrok이 프로젝트의 스냅샷을
`.grok/litgrok/` 아래 비공개 폴더에 저장합니다. 그다음에는 로컬 호출이 모두 실행됩니다. 거절하는 것은 몇 가지뿐입니다.
푸시, 태그, 배포, 버전 올리기, 계획에 이름이 없는 커밋, git 기록을 지우는 호출, 비밀과 설정, `.git`이나 프로젝트 밖에 쓰기,
내려받은 것을 바로 셸로 넘기기, `sudo`입니다. 거절한 일은 마지막 보고 한 번에 적히고, 실행을 되돌리는 줄도 함께 나옵니다.
`litgrok start-work restore <run id>`는 실행이 시작될 때의 모습으로 파일을 되돌리고, `--exact`를 붙이면 그 뒤에 생긴 파일도
지웁니다. 스냅샷에서는 `.env`와 키 파일, `node_modules`, 5MB가 넘는 파일, 자기 git 저장소를 가진 폴더가 빠지고, 최근 다섯 번의 실행을
남깁니다. 모든 행에 체크가 들어가고 계획의 자체 확인이 통과하면 실행이 스스로 닫힙니다.

대신 묻는 실행을 쓰려면 `litgrok start-work autonomy ask`(또는 `litgrok config autonomy ask`)를 실행하세요. `zero-touch`로 바꾸면 기본으로
돌아갑니다. Git이 없는 폴더나 500MB 또는 파일 5만 개를 넘는 프로젝트는 ask 모드로 실행되고, 그렇다고 한 번 알려 줍니다. ask 모드에서는
이런 단계를 보류했다가, 단계를 하나씩 풀어 쓴 목록과 정리하는 데 필요한 몇 가지 답을 아래처럼 한 번에 보여 줍니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/goal-question.webp" width="820" alt="lit loop make the CSV parser keep commas inside quoted fields를 입력한 뒤: Set goal for this lit-loop: /goal npm test exits 0 and this is done: make the CSV parser keep commas inside quoted fields (yes / no). yes는 목표를 켜고 붙여 넣을 /goal 줄을 주며, no는 목표 없이 계속 일합니다." /><br /><b>lit loop</b> · 목표 질문<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/inbox.webp" width="820" alt="실행 끝 목록: 계획이 사용자를 기다립니다. 기다리는 행 4(Bump, tag and publish; BLOCKED: the bump, tag, publish and push wait for the user), 최신순 보류 단계 네 개 git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch. 답하면 보류된 순서대로 실행됩니다. 답은 lit approve x, lit deny, lit clear, lit skip-row, lit pause 중 하나입니다." /><br /><b>start-work</b> · 실행 끝 목록</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/done.webp" width="820" alt="계획이 끝났습니다. 모든 행에 체크가 들어갔고 node ok.mjs가 통과했습니다. 사용자의 마지막 답 lit deny가 보류된 단계 4개를 정리했고, 아무것도 실행되지 않았으며 그 정확한 명령들은 이 실행에서 계속 거부됩니다." /><br /><b>start-work</b> · 실행이 스스로 닫힘</td></tr>
</table>

### 쉬었다 돌아온 뒤

`lit adhd`는 세션, 계획, Git을 읽고 몇 줄로 답합니다. 마지막으로 본 뒤 달라진 것, 지금 할 한 가지, 입력할 것, 그 이유입니다. 기본은
한국어로 답하고, `--en`이나 `in English`를 붙이면 영어로 답합니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/adhd-verdict-ko.webp" width="820" alt="lit adhd: 처음 봄 – 비교할 기준 없음. 지금 할 일: project에서 질문에 답하기, Should the reader pause when the consumer falls behind. 입력: 없음, project에서 직접 답하기. 이유: 그 세션이 네 답을 기다림. 안 하면: 그 세션이 계속 기다림. 읽음 2/2 세션." /><br /><b>lit-adhd</b> · 판정 카드<br /><code>lit adhd</code></td></tr>
</table>

### 확장 스킬로 만든 결과

LitGrok만으로는 아래 그림 네 장을 만들지 않습니다. 확장 스킬 모음 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)로
만든 것입니다. 추가하는 방법은 [확장 스킬](#확장-스킬)을 따르세요.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/pid.webp" width="190" alt="차아염소산나트륨 도징 스키드 A3 P&amp;ID: 탱크, 상용·예비 정량 펌프, 안전 밸브, 계기와 제어 루프, 아래쪽 타이틀 블록." /><br /><b>lit-schematic</b><br />P&amp;ID</td><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="190" alt="모바일 뱅킹 앱 3분기 데이터 리뷰 슬라이드 열 장의 모음. 짙은 남색 바탕에 호박색 강조, KPI 표지, 선과 막대 그래프, 리텐션 코호트 표, 구간 표지, 지표 정의, Android와 iOS 비교, 4분기 출시 일정." /><br /><b>lit-pptx</b><br />슬라이드 열 장</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="190" alt="옥상 태양광 설치 첫해를 다룬 한국어 Word 보고서의 앞 세 쪽. 굵은 제목 블록, 핵심 수치 띠, 절 제목, 괘선 데이터 표." /><br /><b>lit-docx</b><br />한국어 Word 보고서</td><td width="25%" valign="top"><img src="./docs/assets/showcase/page.webp" width="190" alt="frontend-ui-ux가 만든 랜딩 페이지: 설치 명령이 있는 히어로, 순서 안내, 요금제와 자주 묻는 질문. 휴대폰 너비에서 가로 스크롤 없이 보입니다." /><br /><b>frontend-ui-ux</b><br />랜딩 페이지</td></tr>
</table>

이런 프롬프트가 마지막 줄의 확장 스킬에 닿습니다.

```text
/lit-pptx 월요일 팀 회의용으로 이번 분기 고객 문의 현황을 6장짜리 발표자료로 만들어줘.
lit 새 온보딩 흐름에 대한 두 쪽짜리 제안서를 Word 파일로 써줘
lit 상용·예비 펌프가 있는 차아염소산나트륨 도징 스키드 P&ID를 그려줘
lit 논문용 흡착 실험 장치 모식도 그려줘
```

## 무엇을 할 수 있나요

스킬 43개, 에이전트 11개, 프로젝트 규칙 하나, 훅 등록 열두 개가 들어 있고, 평소에는 아래 명령 몇 가지만 입력해도
충분합니다.

| 이렇게 입력하면 | 일어나는 일 |
| --- | --- |
| `/litwork` | 범위가 정해진 작업을 체크리스트로 바꾸고, 확인한 것과 다음 할 일을 남깁니다. |
| `handoff` 또는 `/lit-handoff` | 확인한 결과와 다음 할 일을 다음 세션으로 건넵니다. |
| `/lit-brainstorm` | 열린 질문을 여러 선택지와 고를 수 있는 짧은 목록으로 펼칩니다. |
| `ultra-brainstorm <주제>` | 비용을 먼저 보여 준 뒤, 값싼 에이전트 백 개 이상으로 같은 아이디어 찾기를 돌립니다. |
| `/lit-plan` | 번호 붙은 행과 확인 기준을 담은 계획 파일을 쓰고, 아직 아무것도 고치지 않습니다. 끝 확인 명령은 `/goal`이 될 수 있습니다. |
| `/start-work <승인된 계획>` | 승인한 계획을 한 행씩 실행하고, 확인을 통과한 행에만 체크합니다. |
| `/review-work` | 작업 전에는 계획을, 작업 후에는 변경 사항을 검토하며 파일은 고치지 않습니다. |
| `/litresearch` | 범위를 정해 조사하고, 모든 주장을 출처와 연결합니다. |
| `lit hijack <자료> 를 <스킬> 로` | 읽은 기법을 글은 베끼지 않고 내 스킬로 옮겨 옵니다. |
| `/lit-humanizer <파일>` | 딱딱한 한국어나 영어 문장을 사실은 그대로 두고 자연스럽게 고칩니다. |
| `lit adhd` | 바뀐 것, 지금 할 일 하나, 입력할 말을 여섯 줄로 알려 주고, `go`로 그 일을 진행합니다. |
| `lit team <목표>` | 이 세션이 지휘자가 되어 팀을 나누고, 띄우고, 지켜보고, 다시 확인합니다. |

[스킬 43개 전체와 스킬마다 얻는 결과 그림](./docs/skills_ko-KR.md)

Grok Build에 하나를 붙여 넣어 명령을 써 보세요.

```text
/litwork src/dates.js의 날짜 파싱 버그를 고치고, 수정 전에는 실패하는 테스트를 하나 추가해줘.
/lit-plan 보고서 페이지에 CSV 내보내기를 테스트와 함께 추가해줘.
/start-work <출력된 계획 경로>
/review-work 이 브랜치의 변경 사항
/litresearch 작은 웹 앱에서 쓰기 속도에 가장 영향을 주는 SQLite 설정은 무엇인지 출처와 함께 알려줘.
lit hijack https://example.com/post 와 docs/paper.pdf 를 .grok/skills/lit-humanizer 로
/lit-humanizer docs/intro.md
lit adhd
go
```

<details>
<summary>명령마다 동작하는 방식</summary>

- **`/litwork`**는 세션이 체크리스트를 끝까지 따르게 하므로, 실제로 한 일과 짐작으로 넘어간 일을 구별할 수 있습니다.
- **`/lit-plan`과 `/start-work`**는 큰 변경에 맞습니다. 계획을 읽고 승인해야 `/start-work`가 실행합니다.
  그다음에는 자리를 비워도 됩니다. 턴이 끝날 때마다 LitGrok이 계획을 보고, 열린 행이 있으면 Grok이 계속 일하게 합니다.
  모든 행에 체크가 있고 계획의 `## Done when` 확인이 통과하면 실행이 스스로 닫히고, Grok이 한 줄로 알려 줍니다.
  기본 실행은 아무것도 묻지 않습니다. 스냅샷을 먼저 저장하고 로컬 호출을 모두 실행하며, 위에 적은 몇 가지만 거절합니다.
  push처럼 거절한 단계는 `litgrok start-work restore <run id>` 줄과 함께 마지막 보고에 적히고, 그 줄이 프로젝트를 되돌립니다.
  ask 모드(`litgrok start-work autonomy ask`)에서는 이런 단계를 미뤄 두고, 돌아오면 기다리는 일을 짧은 목록 하나로
  보여 줍니다. 로컬 단계는 `lit approve`, 바깥으로 나가는 단계는 `lit approve x`(이것만 정확히), 버리고 계속 거절하려면 `lit deny`,
  거절하지 않고 목록만 비우려면 `lit clear`(`lit 비우기`),
  할 수 없는 행은 `lit skip-row`, 멈추고 다시 시작하려면 `lit pause`와 `lit resume`으로 답합니다. 목록에는 답으로
  실행할 수 있는 단계만 번호를 달고 나오며, 로컬 `[B]`가 바깥 `[X]`보다 앞서고 번호가 곧 실행 순서입니다. 가드가 멈춘
  호출은 첫 줄에서 일부러 멈췄다고 밝히므로 고장처럼 읽히지 않습니다. `Run charter:` 줄에는 프로젝트 밖의 저장소도 적을
  수 있고, 실행은 그 저장소의 그 브랜치에 이름을 댄 파일을 커밋합니다. 프롬프트 전체가 `lit check-back`이면 모델 턴을 시작하지
  않고 실행이 어디쯤인지 알려 줍니다. 대화가 idle일 때 `/compact`를 실행한 뒤에는 `continue`를 입력하세요. Grok Build는 훅이
  압축을 시작하거나 프롬프트를 대신 입력하게 하지 않습니다.
- **`/review-work`**는 있는 것을 보고 대상을 고릅니다. 브랜치나 diff, 체크된 계획 항목이 있으면 변경을, 체크된 항목이
  없는 계획만 있으면 계획을 검토하고, `/review-work plan`과 `/review-work work`로 직접 정할 수도 있습니다.
  `review-plan <계획>`이나 `lit 계획 리뷰`로 시작해도 계획 검토가 열립니다. 변경 사항은 읽기 전용 검토 레인 여섯 개로
  살펴보고, 찾은 문제를 근거가 강한 순서로 정리하며, 고치는 일은 따로 합니다. 계획 검토는 행마다 누가 맡고 결과가
  어떻게 돌아오는지도 보고, 계획을 고쳐서 메울 수 있는 빈틈이면 채울 문장과 함께 `ITERATE`로 답합니다.
- **`/litresearch`**는 조사 범위를 지키고, 근거가 약하면 약하다고 말하며 근거보다 크게 말하지 않습니다.
- **`lit hijack`**은 내 스킬에는 없는 일을 해내는 글이나 기사, 저장소를 읽었을 때 씁니다. 자료마다 출처를 기록하고,
  라이선스가 무엇을 허락하는지 확인하고, 사양을 자기 말로 새로 쓴 뒤, 변경은 `lit-plan`과 `start-work`로 만들고 새
  작업을 보지 못한 기준선과 실제 화면에서 비교해 증명합니다. 보고서에는 가져온 것, 두고 온 것, 그 이유가 남습니다.
- **`lit adhd`**(또는 `lit rewind`)는 창 여러 개와 끊김이 이어진 하루 뒤에 씁니다. 이 저장소의 최근 에이전트 세션을 모두
  읽고 여섯 줄 안팎으로 답합니다. 지난번에 본 뒤 무엇이 끝났고 무엇이 나를 기다리는지, 지금 할 일 하나와 정확히 입력할
  말, 그 이유와 미루면 생기는 일, 다음에 기다리는 일, 몇 개 세션을 읽었는지가 담깁니다. 끝났다는 판단은 기록이 증명할
  때만 합니다(체크된 계획, 커밋). 세션이 스스로 끝났다고 한 말은 세지 않고, push나 배포는 나에게 묻는 질문으로만 나옵니다.
  권하는 일이 마음에 들면 `go`를 입력하면 됩니다. 아무것도 바꾸지 않습니다.
- **보드**는 한 마디면 열립니다. `lit adhd 자세히`라고 하면 끝남·진행 중·나를 기다림·남음 개수, 계획마다 진행 막대가 붙은
  마일스톤, 세션별 카드가 나옵니다. `lit adhd recap`은 끝낸 계획을 날짜순 한 길에 놓고, 지금
  돌아가는 것, 나를 기다리는 것(push 안 한 커밋, 멈춘 단계, 취소된 실행), 북극성까지의 거리, 다음 한 걸음을 여정 지도로
  보여 줍니다. `lit adhd recap [세션]`은 그 세션이 한 일을 다시 보여 줍니다. 따로 있던 lit-recap 스킬의 일을 이어받았고,
  `lit recap`이라고 해도 열립니다.
- **스킬이 여럿 필요한 `lit` 프롬프트**는 한 가지로 짐작하지 않고 짧은 계획을 받습니다. `lit`은 `litwork`를 바탕에 두고
  맞는 스킬을 모두 더하며(곁에 붙는 스킬은 여덟 개까지, 빠진 것은 이유와 함께 밝힙니다), 답의 첫 줄에 그 계획을 적습니다.
  Grok은 각 스킬을 그 부분을 시작할 때 불러오거나 `SKIP <id>: <이유>`를 씁니다. Grok Build는 프롬프트 훅이 출력한 내용을
  버리므로, 계획은 프로젝트 규칙과 첫 도구 호출, 그리고 턴 끝의 확인 한 번으로 Grok에 닿습니다. 이 확인은 불러오지도
  건너뛰지도 않은 스킬이 있으면 한 번 막습니다. 위험한 재설계라면 `lit-crucible`이 먼저 붙습니다.
  스킬을 직접 고르려면 이렇게 씁니다: `lit +viz +ui 이 실행 결과로 대시보드 만들어줘`.
- **`ultra-brainstorm <주제>`**는 한 맥락으로는 방향을 놓칠 만큼 넓은 질문에 씁니다. 먼저 하나만 묻습니다. 아이디어
  에이전트를 몇 개 돌릴지, 대략 토큰이 얼마나 드는지 보여 주고 나서입니다. 답하면 가장 싼 모델로 백그라운드 워크플로
  하나를 돌리고, 리듀서가 아이디어를 묶고 심사자가 계산식을 드러낸 채 점수를 매깁니다. 상위 목록에서 직접 고릅니다.
- **`lit team <목표>`**는 팀 운영을 이 세션에 통째로 맡깁니다. 일을 서브에이전트, 워크플로 하나, herdr 창, 별도 워크트리
  가운데 어디로 보낼지 정해 한 줄로 알리고, 팀원마다 지시서를 쓰고, 멈춘 팀원을 깨우고, 결과를 합쳐 다시 검증한 뒤 한 번에
  보고합니다.
- **`/lit-plan`은 질문 하나로 작업까지 시작합니다.** 계획 끝에 확인 명령을 적으면 승인 질문이
  `Approve plan and start work? (yes / yes goal / edit / no)`가 되고, 그 아래 줄에 `Goal: /goal <condition>`이 붙습니다.
  `go`만 입력해도 두 시간 동안은 `yes`와 똑같이 답합니다. 정확히 `yes`라고 하면 `start-work`가 목표 없이 그 계획으로 시작되고, `yes goal`이라고 하면 시작과 함께 끝 지점도
  목표로 걸립니다. 쓸 만한 확인 명령이 없으면
  `Approve plan and start work? (yes / no)`라고 묻고 목표가 없는 이유를 말합니다. Grok Build의 `/goal`은 사용자만 입력할
  수 있으므로, LitGrok은 붙여 넣을 줄을 건네고 턴이 끝날 때마다 같은 조건을 확인합니다. 질문 바로 위 줄에는 먼저 한 번
  더 볼 수 있도록 `review-plan plans/<slug>.md`가 붙습니다. 서브에이전트, 워크플로, `lit-team`, herdr 창에 행을 맡기는
  계획에는 의존 관계 표와 오케스트레이션 절이 들어가고, 계획 확인이 빠진 부분을 짚어 줍니다.

</details>

## LIT 상태 행

작업하는 동안 Grok 화면 맨 아래에 LitGrok 한 줄을 띄워 둘 수 있습니다. 대화를 거슬러 올라가지 않아도 세션이 어디까지
왔는지 보입니다. 선택 기능이고 사용자 설정에 들어가므로, 사용자 범위로 설치할 때 켭니다(`litgrok install --user --status-line`).

LitGrok 스킬을 부르는 프롬프트가 나오기 전까지는 컨텍스트 사용량, 모델과 추론 수준, 세션 비용, Git 브랜치를 담은
작고 조용한 카드로 있습니다. 프롬프트가 스킬을 시작하면(여기서는 `/litwork`) 다섯 줄짜리 LIT 카드로 커지고, 위에서
아래로 이렇게 읽습니다.

- **윗변:** 스킬 이름과 턴이 돈 시간, 지금까지의 도구 호출과 서브에이전트 수, 그리고 `WORK ●`, `DONE ✓`, `YOUR TURN`
  같은 턴 상태가 나옵니다. 아직 돌고 있는 서브에이전트는 턴이 끝난 뒤에도 수가 남습니다.
- **지도:** 작업의 단계를 보여 줍니다. `plan ✓ ━━ work 3/7 ━━ review · ── done ·`처럼 지나온 단계에는 체크가, 지금
  단계에는 불이 들어오고 계획에서 체크한 작업 수가 붙습니다. 오른쪽에는 지금 돌고 있는 도구가 나옵니다.
- **작업:** 계획이 얼마나 왔는지 보여 주는 게이지와 다음에 할 작업입니다.
- **스킬:** 알약 모양의 스킬 이름, 마지막 테스트 결과, 경고가 나옵니다.
- **아랫변:** 컨텍스트 게이지, 모델, 비용, 브랜치가 남습니다. 게이지의 채워지는 칸은 1퍼센트마다 움직이고, 색이
  없거나 ASCII일 때는 옆에 찍힌 퍼센트가 정확한 값을 알려 줍니다.

어두운 배경의 truecolor 터미널에서 보이는 카드입니다. LIT 알약은 Tokyo Night 색을 지나고, 카드에는 버전 번호가 없습니다.
터미널이나 설치된 Nerd Font가 그릴 수 있으면 알약과 게이지의 끝이 모두 둥글고, 아니면 모두 네모입니다.
`litgrok install --glyphs round`나 `square`로 선택을 저장할 수도 있습니다. 256색 터미널은 가장 가까운 색과 네모 끝으로 같은 카드를
받습니다. 16색이나 색이 없는 터미널, 밝은 배경, 좁은 화면에서는 같은 내용을 테두리 없는 줄로 보여 줍니다.

노을도 있습니다. truecolor 터미널에서는 카드에서 글자가 쓰지 않는 자리에 반쯤 잠긴 해와 별 몇 개, 해에서 바깥으로
반짝이며 흐르는 바다가 그려집니다. 턴이 도는 동안에는 Grok이 화면을 다시 그릴 때마다 한 단계씩 움직여서 일이 진행 중이라는
것을 한눈에 알 수 있고, 턴과 턴 사이에는 멈춰 있습니다. 글자를 가리거나 줄을 늘리는 일은 없고, 화면이 좁으면
작아지거나 나오지 않습니다. `LITGROK_HUD_MOTION=off`는 움직임을 멈추고, `litgrok config motion off`는 그 선택을 저장합니다.
밝은 테마에서 테두리 없는 줄을 보려면 `LITGROK_HUD_COLOR=16`을 설정하세요. 사진과 다른 스위치는 [가이드](./docs/guide_ko-KR.md#상태-행-켜기-선택)에 있습니다.

턴이 끝나면 카드는 `DONE ✓`을 보여 준 뒤 옅어지면서 `IDLE ○`이 되고, 작업이 어디까지 왔는지는 그대로 남습니다. 계획 턴이
계획을 아직 저장하지 않았을 때, 핸드오프를 요청했을 때, 컨텍스트가 정해 둔 핸드오프 퍼센트에 가까워졌을 때, 실행이 단계를
보류했거나(`YOUR TURN · 2 parked · lit approve`) 사용자를 기다리는 행만 남았을 때처럼 손봐야 할 일이 생기면 호박색으로
알려 줍니다. 카드는 아무것도 승인하지 않으니 답은 직접 입력합니다. 도우미가 10분 이상 말이 없으면 침묵한 분 수와 함께
`quiet for 12m`이 나오고, 설치된 LitGrok이 이 세션이 불러온 것보다 새 버전이면 `restart to <version>`이 나옵니다. 턴의 토큰
무게와 캐시 비율은 Grok이 토큰 수를 보낼 때만 카드에 나오는데, 지금은 보내지 않습니다.

턴이 끝날 때마다 Grok의 터미널 알림도 받고 싶다면 같은 설치 명령에 `--notify`를 붙이세요. 화면을 보고 있을 때도 알림이
오고, 두 기능 모두 직접 켜기 전에는 꺼져 있습니다. `litgrok config notify finish`는 3분 넘게 걸린 턴이 끝난 뒤 카드에
`finished` 표시를 붙입니다.
[가만히 있을 때와 일할 때의 모습, 색과 글리프를 바꾸는 설정](./docs/guide_ko-KR.md#화면에-나오는-모습)

## 자동 핸드오프

세션이 길어지면 Grok의 컨텍스트 창이 조금씩 찹니다. 거의 다 차면 Grok이 대화를 압축하고, 하던 일의 세부 내용이 그 과정에서 빠져나갑니다. 자동 핸드오프는 모델이 아직 모든 것을 기억할 때 인수인계 문서를 쓰게 해서, 압축이 끝난 뒤에도 하던 자리에서 바로 이어 가게 합니다.

- **짧은 저장은 이미 켜져 있음.** 세션에 남은 계획 행이나 진행 중인 워크플로 단계가 있으면, 압축할 때마다 `PreCompact` 훅이 `.grok/litgrok/handoff/<session key>.md`에 단계, 계획 위치, 지금 행, 마지막 테스트 결과를 씁니다. 압축 뒤 첫 도구 호출이 이 내용을 한 번 다시 받습니다. 끄려면 `LITGROK_COMPACT_HANDOFF=0`을 쓰세요.
- **자세한 핸드오프는 직접 켜기.** 아래에서 설명하는, 모델이 직접 쓰는 핸드오프는 직접 켜기 전까지 꺼져 있고, 퍼센트도 언제나 직접 정합니다.
- **프로젝트마다 따로.** 설정은 그 프로젝트의 `.grok/litgrok/auto-handoff.json`에 저장됩니다.
- **상태 행 먼저.** Grok이 컨텍스트가 얼마나 찼는지를 상태 행에만 알려 주고 훅에는 알려 주지 않으므로 [상태 행](#lit-상태-행)부터 켜 두세요. 사용자 설정에 들어가므로 한 번만 하면 됩니다.
- **신뢰한 훅.** 요청을 보내는 Stop 훅도 다른 프로젝트 훅과 같아서, 신뢰한 Git 루트(`/hooks-trust`)에서 동작합니다.

프로젝트 안에서 실행하세요. 하위 폴더에서 실행해도 Git 루트를 알아서 찾습니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

그다음 `auto-handoff status`를 실행하면 설정을 다시 읽어 보여 주고, 각 값이 어디서 왔는지와 동작을 막을 만한 문제가 있는지 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-on-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-on-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. litgrok auto-handoff on 60 명령이 Automatic handoff is ON at 60 percent for this project., When a turn ends with the context at or above that percent, the model is asked to write a handoff and then to tell you to run /compact.; during a start-work run or lit-loop goal it writes the handoff and goes on., Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json.에 대한 Note: no Git root above /private/tmp/lgpics-auto/home/demo, so this setting belongs to that folder alone.를 출력합니다. 이어서 litgrok auto-handoff status가 Automatic handoff: ON at 60 percent, Set by: .grok/litgrok/auto-handoff.json, Percent: 60, from .grok/litgrok/auto-handoff.json, Grok's own auto-compact point: not reported yet (the status line reports it while automatic handoff is ON; Grok's documented default is 85 percent), It needs the LitGrok status line (litgrok install --user --status-line) to see how full the context is. Without it, nothing happens., Compaction and resume: a Grok Build hook cannot start a compaction or submit a prompt, Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

### 세션에서 보이는 것

컨텍스트가 정한 퍼센트의 10포인트 안으로 들어오면 상태 행에 노란 경고가 붙어 얼마나 가까운지 보여 줍니다. 턴이 끝났을 때 컨텍스트가 정한 퍼센트 이상이면 Stop 훅이 모델에게 한 단계 더 작업을 시키고 `lit-handoff` 절차대로 인수인계 문서를 쓰라고 한 번 요청하고, 카드에는 `⚠ handoff requested`가 뜹니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-session-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-session-light.webp" width="960" alt="demo — grok status line이라는 제목의 터미널 카드. /litwork 턴 동안의 상태 카드 세 장이 있습니다. 카드마다 테두리가 분홍에서 보라를 거쳐 주황으로 이어지고, 윗변에 파랑에서 분홍으로 이어지는 Tokyo Night 그라디언트 알약 🔥 LIT, · litwork 1m40s가, 오른쪽 끝에 1 tool와 WORK ●가 있습니다. 안에는 plan ✓, work, review, done 단계 지도에서 work가 켜져 있고, 스킬 litwork가 분홍에서 보라로 물든 알약으로 있으며, 아랫변은 게이지가 붙은 ctx 54% 또는 61%, 2m, Grok 4.5 [high], handoff@60%입니다. 오른쪽에는 청록, 파랑, 보라로 반쯤 잠긴 해와 별과 바다가 있습니다. 54%일 때 경고는 ctx 54% → handoff at 60%, 61%일 때는 ctx 61% ≥ handoff at 60%입니다. Stop 훅이 핸드오프를 요청한 뒤에는 handoff requested가 됩니다." /></picture></p>

문서가 저장되면 모델은 "Handoff saved. Run /compact now." 한 줄로 마무리합니다. 훅으로는 Grok의 압축을 시작할 수 없으니 이때 `/compact`를 직접 입력하세요. 그다음 턴이 끝날 때 LitGrok은 저장된 인수인계 문서를 모델에게 알려 주고, 현재 파일을 확인한 뒤 문서에 적힌 다음 단계부터 이어 가라고 요청합니다.

Grok도 설정을 바꾸지 않았다면 85퍼센트에서 스스로 압축하니, 그보다 낮은 퍼센트를 고르세요.

### 끄기, 셸마다 정하기

`auto-handoff off`는 프로젝트에서 기능을 끄고 퍼센트는 기억해 둡니다. 나중에 숫자 없이 `auto-handoff on`만 실행해도 같은 숫자로 다시 켜집니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-off-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-off-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. litgrok auto-handoff off 명령이 Automatic handoff is OFF for this project., 60 percent is remembered for the next &quot;on&quot;., Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

Grok Build를 시작하는 환경에서 정할 수도 있습니다. 셸 하나나 스크립트에서만 다르게 쓰고 싶을 때 편합니다.

- **`LITGROK_AUTO_HANDOFF=1`**은 그 환경에서 시작하는 모든 세션에서 기능을 켜고, `0`이면 그 환경에서는 꺼 둡니다.
- **`LITGROK_AUTO_HANDOFF_PERCENT`**는 퍼센트를 정하며 저장된 값보다 우선합니다.
- **`status`**는 환경 변수가 프로젝트 파일을 덮어쓰고 있으면 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-env-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-env-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. export LITGROK_AUTO_HANDOFF=1 LITGROK_AUTO_HANDOFF_PERCENT=50 다음에 litgrok auto-handoff status 명령이 Automatic handoff: ON at 50 percent, Set by: LITGROK_AUTO_HANDOFF, Percent: 50, from LITGROK_AUTO_HANDOFF_PERCENT, LITGROK_AUTO_HANDOFF in this environment overrides .grok/litgrok/auto-handoff.json., 그 뒤에 auto-compact와 상태줄, compaction 안내와 Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

[단계별 동작 전체, 오래됐거나 다른 세션이 쓴 인수인계 문서를 어떻게 다루는지까지](./docs/guide_ko-KR.md#자동-핸드오프-자세히)

## 사용자 규칙에 들어가는 기본 약속

사용자 범위로 설치하면 `~/.grok/rules/00-litgrok.md` 끝에 짧은 기본 약속도 붙어서, 이 컴퓨터의 모든 Grok Build 세션이
스킬을 읽기 전부터 기본을 압니다. `lit`으로 시작하는 프롬프트가 LitGrok을 부르는 말이라는 것, 계획은 `plans/`에,
인수인계는 `.handoff/HANDOFF.md`에 둔다는 것, 그리고 push, 배포, 태그, 버전 올리기는 사용자가 분명히 허락하기 전에는
하지 않는다는 것입니다.

이 기본 약속 부분은 LitGrok이 관리하고, 남겨 둘지는 사용자가 정합니다. `litgrok doctor`와 `litgrok ground status`가
구간이 있는지와 버전을 `GROUND:` 줄로 보여 주고, `ground off`는 빼고 계속 빼 두며, `ground on`은 다시 넣습니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground status
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground off
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground on
```

`install --no-ground`는 그 한 번만 건너뜁니다. 저장소 하나에만 두고 싶다면, 승인한 lit-init이 `litgrok ground project`로
같은 약속을 프로젝트 파일 `.grok/rules/10-litgrok-ground.md`에 둘 수 있습니다.

## 알아서 쓰는 스킬과 helper

프롬프트를 `lit`으로 시작하면 LitGrok이 맞는 스킬을 고르고, 각 스킬의 핵심 단계를 Grok에게 줍니다. 그래서 모델이 스킬 파일을
하나하나 열어 보지 않아도 됩니다. 이렇게 핵심 단계가 함께 가는 스킬은 일곱 개입니다. `debugging`, `refactor`,
`structural-search`, `litresearch`, `lit-humanizer`, `lit-crucible`, `review-work`입니다. Grok은 첫 파일을 고치기 전에
`Skills: debugging use`처럼 선택을 한 줄로 밝히거나 `<skill> skip: <이유>`를 쓰고, 그 단계를 따릅니다. "근본 원인을 찾아 줘",
"동작은 그대로 두고 리팩터링해 줘" 같은 평범한 말이면 충분합니다. 직접 고르려면 `lit` 뒤에 스킬을 적으세요. `lit +debug 로그인
충돌`, `lit +refactor src/dates.js`, `lit +viz +ui 대시보드 만들어줘`처럼 쓰며, 이름 하나만 적어도 됩니다. 계획에는 리드 곁에
스킬이 여덟 개까지 붙습니다.

일이 크거나 위험하면 helper도 부릅니다. 어떤 helper를 쓸지는 프롬프트의 말만 보고 정하며, 다섯 단의 사다리 위에 있습니다.

- `single`: 작은 수정은 한 번에 끝냅니다.
- `explore`: 저장소 전체를 살피는 일은 읽기만 하는 탐색 helper가 먼저 봅니다.
- `parallel`: 이름을 댄 여러 패키지에 걸친 일은 패키지마다 helper를 하나씩 두고, 파일을 쓰는 helper는 각자 worktree에서 일합니다.
- `fan-out`: 비슷한 항목이 수십 개면 먼저 크기와 비용을 알려 주고 한 번 묻습니다.
- `review`: 마이그레이션, 로그인·토큰 코드, 릴리스 같은 위험한 변경은 끝내기 전에 새 검토 helper가 봅니다. 검토 helper의 지시서에는
  5분 안팎의 제한이 들어가고, 가장 있을 법한 실패부터 보게 합니다.

`litgrok why "<프롬프트>"`는 어떤 프롬프트든 그 단, 스킬 계획, 그것을 고른 규칙을 보여 주고 아무것도 바꾸지 않습니다.
`lit` 없는 프롬프트에는 아무것도 붙지 않습니다. Grok Build는 이 안내를 그 차례의 첫 도구
호출 때 건네므로, 도구를 쓰지 않는 답에는 붙지 않습니다.

## 명령과 설정

LitGrok은 대부분 명령 없이 씁니다. `lit`을 치고 일하면 됩니다. 나머지를 돌보는 명령은 아래와 같습니다. 모두 프로젝트
폴더에서 `npm exec --yes --package @litfamily/litgrok@latest -- litgrok <명령>`으로 실행하고, 패키지를 전역으로 설치했다면
그냥 `litgrok <명령>`으로 실행합니다.

| 명령 | 하는 일 |
| --- | --- |
| `litgrok config` | 모든 설정의 값과 고를 수 있는 값을 보여 줍니다. `litgrok config <키> <값>`은 설정 하나를 바꾸고, 다음 턴이나 다음 명령부터 적용됩니다. 키는 `autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `look`, `club`, `band`, `autoUpdate`, `permissionMode`입니다. 지금은 `autonomy`, `receiptGate`, `verifyNudge`, `notify`, `glyphs`, `motion`, `agentFile`이 LitGrok의 동작을 바꾸고, 나머지는 아직 아무것도 읽지 않는 저장된 선택입니다. 설정은 `~/.grok/` 아래 LitGrok 자신의 파일에 저장되고, Grok Build의 설정은 바꾸지 않습니다. |
| `litgrok start-work autonomy [ask or zero-touch]` | 계획 실행 방식을 보거나 바꿉니다. 기본은 묻지 않고 끝까지 가는 실행이고, 다른 하나는 묻는 실행입니다. `config autonomy`와 같은 스위치입니다. |
| `litgrok start-work restore <run id> [--exact]` | 그 실행이 시작될 때의 모습으로 프로젝트를 되돌립니다. `--exact`를 붙이면 그 뒤에 생긴 파일도 지웁니다. |
| `litgrok start-work lane-finalize [--session-id <id>]` | 정지 이벤트가 오지 않아 실행을 붙잡고 있는 도우미 레인을 닫습니다. |
| `litgrok why "<프롬프트>"` | 프롬프트가 어느 워크플로, 규칙, 단계, 스킬 계획으로 가는지 보여 줍니다. 아무것도 바꾸지 않습니다. |
| `litgrok sessions` | 이 프로젝트에서 살아 있는 LitGrok 세션을 최신순으로 보여 줍니다. |
| `litgrok evidence` | 세션 기록에 있는 목표 기준, 도우미 레인, 품질 게이트 신호를 보여 줍니다. 아무것도 바꾸지 않습니다. |
| `litgrok prune` | `AGENTS.md`와 `.grok/rules/*.md`에서 토큰을 쓰지만 줄여도 되는 줄을 알려 줍니다. 파일은 고치지 않습니다. |
| `litgrok litgoal create-goals`, `status`, `criteria`, `record-evidence`, `checkpoint`, `steer`, `complete` 등 | 프로젝트마다 목표 하나와 그 기준, 근거, 열린 질문을 기록합니다. 동사는 `litgoal` 스킬에 있습니다. |
| `litgrok wikify capture`, `save`, `review`, `query`, `config` | `.grok/litgrok/wikify/` 아래 프로젝트 안에서만 쓰는 지식 저장소입니다. |
| `litgrok public-read <url>` | 공개 페이지를 SSRF 검사와 함께 읽고, 가져온 결과가 얼마나 믿을 만한지(`strong`, `auth-required`, `not-found`, `rate-limited`, `blocked`, `fetch-error`) 알려 줍니다. |
| `litgrok workflow-check`, `litgrok workflow-stage <family> <stage>` | 훅, 규칙, 스킬이 제자리에 있는지 확인하고 세션의 단계를 옮깁니다. |
| `litgrok update` | 레지스트리의 최신 버전을 출력한 뒤, 넘긴 플래그 그대로 설치를 다시 실행합니다. LitGrok은 스스로 업데이트를 시작하지 않으며, `litgrok doctor`가 더 새 버전과 설치 명령을 알려 줍니다. |
| `litgrok path`, `litgrok run -- <grok 인자>` | 설치된 `.grok` 폴더를 출력하거나, 설치가 있을 때 Grok Build를 시작합니다(`--dry-run`은 명령만 출력합니다). |
| `litgrok style eli5`, `eli5-ko`, `off` | 쉬운 말로 설명하라는 짧은 안내를 출력합니다. Grok Build에는 출력 스타일 스위치가 없어서 호스트에서는 아무것도 바뀌지 않습니다. |
| `litgrok invite [@<github-id>]` | 초대한 사람을 내 컴퓨터에만 기록합니다. 밖으로 보내지 않습니다. |
| `litgrok extensions prune-versions` | 오래된 확장 버전 캐시를 보여 주고, `--yes`를 붙일 때만 지웁니다. |

세션 안에서는 프롬프트 전체로 치는 말도 있습니다. `go`는 계획 승인 질문에 두 시간 동안 `yes`와 똑같이 답합니다. `lit approve`,
`lit approve x`, `lit deny`, `lit clear`, `lit skip-row`는 ask 모드의 목록에 답합니다. `lit pause`와 `lit resume`(또는
`pause`, `stop here`, `잠깐`, `멈춰`)은 멈추고 다시 이어 갑니다. `lit cancel`은 어느 세션에서든 프로젝트의 실행을 끝내고,
`lit check-back`은 실행이 어디쯤인지 알려 줍니다. `lit-handoff auto on 60`은 자동 핸드오프를 켭니다.
[동사와 플래그, 결과를 모두 보려면](./docs/guide_ko-KR.md#cli-명령과-설정)

## Grok Bot과 Cursor에서 LitGrok 쓰기

Grok Build를 따로 설치하지 않아도, Grok Bot 안에서 같은 계획과 검토 습관을 쓸 수 있습니다. Grok Bot과 Cursor가 함께
읽는 Cursor 형식 매니페스트 `.cursor-plugin/plugin.json`이 `.grok/skills`의 스킬 43개를 가리킵니다. "lit-plan으로 이
변경의 계획을 잡아 줘"나 "litwork로 할 일 목록을 만들어 줘"처럼 폴더 이름과 할 일을 같이 적으면, Bot은 그 스킬을 읽고
이미 가진 도구로 일을 진행합니다.

LitGrok에는 앱을 위한 별도의 작은 판이 없습니다. 이 스킬 전용 매니페스트가 앱으로 들어가는 유일한 다른 길입니다. 같은 스킬을
불러오고, 훅이 필요한 것은 아래 표처럼 Grok Build에만 남습니다.

Grok Bot의 **Connect apps**는 Cursor Marketplace를 읽으므로, 이 저장소에서 LitGrok을 그곳에 추가합니다.

1. Cursor에서 **Customize**를 열고 **Add Marketplace**를 고릅니다. **From GitHub Repository**를 고른 뒤 `https://github.com/wjgoarxiv/litgrok`을 붙여 넣습니다.
2. Cursor에 생긴 LitGrok 마켓플레이스 항목에서 **Add**를 누릅니다.
3. Grok Bot에서 **Connect apps**를 열고 **Your plugins**에서 LitGrok을 찾아 추가합니다. GitHub 연결을 요청하면 연결해 주세요.

Grok Bot은 시작할 때 마켓플레이스를 읽으므로, LitGrok이 아직 보이지 않으면 Grok Bot을 다시 시작한 뒤 확인해 주세요.

훅, 프로젝트 규칙, 상태 행, LIT 마크는 Grok Build 세션에서만 동작합니다. Grok Bot은 플러그인이 가져온 스킬과 커넥터만
보여 주고, 훅은 Grok Build가 직접 실행하기 때문입니다. 슬라이드나 문서 스킬처럼 함께 든 스크립트를 실행하는 스킬은,
그 스킬이 도는 컴퓨터에 Node.js나 Python이 있어야 합니다.

<details>
<summary>Grok Build와 Grok Bot에서 각각 불러오는 것</summary>

| 구성 | Grok Build | Grok Bot |
| --- | --- | --- |
| 스킬 | 설치가 폴더 43개를 `.grok/skills`에 두고, 이름으로 부릅니다. | 플러그인이 그 폴더를 가리키고, 메시지에 폴더 이름을 적어 부릅니다. |
| 에이전트 | `.grok/agents`의 정의 열한 개가 계획이나 검토처럼 범위가 정해진 일을 맡습니다. | 에이전트 정의는 불러오지 않고, Bot이 이미 가진 도구로 일을 진행합니다. |
| 훅 | `/hooks-trust`로 프로젝트를 신뢰하면 등록 열두 개가 실행됩니다. | 실행되지 않습니다. 플러그인에는 스킬만 들어 있고, 훅 명령은 Grok Build가 시작합니다. |
| 프로젝트 규칙 | `.grok/rules/00-litgrok.md`가 세션이 읽는 지침입니다. | 작업 습관이 스킬 본문에 적혀 있어서, Bot은 거기서 읽습니다. |
| 상태 행과 LIT 마크 | 사용자 설치에 `--status-line`을 붙이면 상태 행이 생기고, 신뢰한 세션은 LIT 마크로 시작합니다. | 둘 다 나오지 않습니다. Connect apps에는 플러그인의 스킬이 나옵니다. |

</details>

<details>
<summary>부를 수 있는 스킬 이름 43개</summary>

`autoconference`, `autoresearch`, `browser-drive`, `comment-checker`, `debugging`, `deep-interview`, `frontend-ui-ux`, `lit-brainstorm`, `lit-burnoff`, `lit-burnoff-file`, `lit-code`, `lit-commit`, `lit-comprehend`, `lit-crucible`, `lit-diagram-drawer`, `lit-docx`, `lit-adhd`, `lit-handoff`, `lit-hijack`, `lit-humanizer`, `lit-init`, `lit-plan`, `lit-pptx`, `lit-schematic`, `lit-scientific-visualization`, `lit-team`, `lit-typographic-motion`, `lit-xlsx`, `litgoal`, `litgrok`, `litresearch`, `litwork`, `lsp`, `lsp-setup`, `readme-studio`, `refactor`, `review-work`, `rules`, `start-work`, `structural-search`, `ultra-brainstorm`, `visual-qa`, `wikify`.

</details>

## 어떻게 동작하나요

`lit`으로 시작한 프롬프트는 세 층을 지나갑니다. 프로젝트 규칙이 요청을 읽고 스킬을 고르면, 워크플로 스킬이 질문, 계획,
작업, 리뷰, 완료 순서로 단계를 하나씩 밟습니다. 그 아래에서는
신뢰한 훅이 기록을 남기고 검사에 걸린 턴을 붙잡아 둡니다. 계획 턴은 계획을 저장해야 끝나고, 얼버무리는 말로 가득한
결과물은 파일에 쓰이기 전에 거절됩니다.

| 구성 | 하는 일 |
| --- | --- |
| 스킬 | 이름으로 부르거나 프롬프트를 `lit`으로 시작할 때 세션이 읽는 지침 |
| `.grok/agents`의 에이전트 | 워크플로 스킬에게서 계획, 검토, 문장 다듬기처럼 범위가 정해진 일을 넘겨받음 |
| 프로젝트 규칙 `.grok/rules/00-litgrok.md` | 요청에 맞는 스킬이 무엇인지 Grok Build에 알려 줌 |
| 훅 | LIT 마크를 띄우고, 상태 행을 갱신하고, 결과물에 들어갈 문장을 쓰기 전에 검사하고, 이벤트 순서를 기록함 |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/route.ko.dark.png" /><img src="./docs/assets/readme/diagrams/route.ko.light.png" width="960" alt="lit을 입력하면 일어나는 일을 그린 도식. lit task나 /litwork task를 입력하면 프롬프트가 프로젝트 규칙 .grok/rules/00-litgrok.md로 가고, 규칙은 요청에 맞는 스킬로 start-work를 고른다. start-work는 범위가 정해진 일을 에이전트(.grok/agents/litgrok-*.md, 정의 11개, 플래너·실행·검증·리뷰)에게 맡긴다. 워크플로 스킬은 단계마다 하나씩 deep-interview(interview), lit-plan(plan), start-work와 litwork(work), review-work(review), 완료(계획 항목 모두 체크) 순서로 늘어서 있다. 그 아래는 hooks/hooks.json의 신뢰한 훅이다. 계획 턴이 끝날 때 Stop의 계획 게이트가 plans/slug.md를 저장할 때까지 턴을 붙잡고, 프로젝트 파일 plans/slug.md와 .handoff/HANDOFF.md 저장을 요구한다. Edit, Write마다 PreToolUse의 deliverable-hedge-guard가 얼버무린 산출물 쓰기를 exit 2로 거부해, 산출물은 쓰기 전에 lit-humanizer 규칙으로 점검된다. UserPromptSubmit은 프롬프트가 가리키는 단계를 기록할 뿐 라우팅도 출력도 하지 않고, 세션 원장 .grok/litgrok/session-ledger/에 한 줄을 추가하며 LIT 상태 행이 이것을 읽는다." /></picture></p>

훅을 신뢰하면 이벤트 순서를 `.grok/litgrok/session-ledger/`에 기록합니다. 백그라운드에서 따로 도는 작업은 없습니다.
세션이 끝나면 작업은 인수인계 문서 안에서 기다리다가, 사용자나 다음 세션이 이어받습니다.
[LitGrok이 상태를 두는 곳](./docs/guide_ko-KR.md#litgrok이-상태를-두는-곳),
[네트워크로 나가는 것](./docs/privacy.md)

### 같은 흐름을 공정도로 그리면

공정도가 더 익숙하다면, 같은 세션을 작은 플랜트로 그려 보았습니다. 프롬프트는 왼쪽으로 들어오고, 워크플로 스킬은 용기
하나씩이며, 훅은 그 사이 배관에 달린 계기입니다.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-plant.ko.dark.png" /><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/schematic/lit-plant.ko.png" /><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-plant-loop.ko.dark.webp" /><img src="./docs/assets/readme/schematic/lit-plant-loop.ko.webp" width="900" alt="Grok Build의 lit 워크플로를 공정도로 그린 반복 애니메이션. 배관을 따라 흐름이 움직인다. 프롬프트가 프로젝트 규칙 00-litgrok.md라고 적힌 헤더로 들어가고, UserPromptSubmit 계기 FQR-101이 이를 계량해 세션 원장으로 신호를 보낸다. 헤더는 직렬로 이어진 용기 네 개, deep-interview, lit-plan, start-work, review-work에 공급한다. lit-plan과 start-work 사이에서는 분석계 AIC-102(Stop 계획 게이트)가 조절 밸브를 움직이고, 계획 라인에서 plans/slug.md로 가는 곁가지가 갈라진다. start-work와 review-work 사이에서는 AIC-103(PreToolUse 얼버무림 검사)이 두 번째 밸브를 움직인다. review-work 뒤에서는 AIC-104(review-work 판정)가 삼방 밸브를 움직여, 확인된 작업은 오른쪽으로 나가고 빨간 지적 사항 라인(스트림 6)은 start-work로 돌아간다. 스트림 표에는 단계(interview, plan, work, review), 라인마다 싣는 것(답한 질문, 승인된 계획, 변경과 테스트, 판정받을 변경, 지적 사항)과 막는 것이 정리되어 있다. 범례는 프롬프트, 진행 중인 작업, 저장·확인됨, 지적 사항 작업으로, 훅 신호다." /></picture></p>

<details>
<summary>플랜트의 각 부분이 뜻하는 것</summary>

프로젝트 규칙은 요청이 가리킨 단계로 프롬프트를 보내 주는 헤더입니다. `UserPromptSubmit` 계량기는 프롬프트마다 세션
원장에 기록하고, `Stop` 계획 게이트는 `plans/<slug>.md`가 저장될 때까지 계획 라인을 잠가 두고, `PreToolUse` 검사는
얼버무린 결과물이 나오면 작업 라인을 닫습니다. 끝에 있는 `review-work`는 삼방 밸브입니다. 확인된 작업은 오른쪽으로
나가고, 지적 사항은 작업 용기로 돌아가 한 번 더 돕니다.

계기 태그와 스트림 번호는 그림을 위해 붙인 것입니다. 용기, 훅, 파일에 적힌 이름은 이 저장소에 있는
실제 이름입니다.

</details>

## 확장 스킬

LitGrok의 코어는 그 자체로 완성되어 있고 혼자서도 동작합니다. 계획, 구현, 리뷰, 조사, 핸드오프 같은 lit 흐름에는 다른
것이 필요하지 않습니다. 덱, 문서, 스프레드시트, 그림, 디자인, 영상 커버처럼 완성된 파일을 만드는 스킬 열 개는 이제 LitFamily 확장
선반인 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 LitFamily 확장으로 있습니다. 쓰는 것만 골라
LitGrok 옆에 설치하면 LitFamily를 온전히 다 쓸 수 있고, 나머지는 설치하지 않아도 됩니다.

`litgrok install`은 지금도 스킬 폴더 43개를 복사합니다. 33개는 코어 스킬이고, 열 개는 확장의 예전 이름으로 남겨 둔 짧은
안내입니다. 슬래시 이름이나 `lit`으로 시작하는 요청, 그 스킬을 미리 불러오는 에이전트가 확장을 찾으면 이 안내가 받아서
예/아니오 질문 하나를 하고, 예라고 하면 직접 설치합니다. 설치 명령을 손으로 칠 필요가 없습니다. 어떤 스킬이 어디에 있는지, `litgrok extensions install`이 확장 하나를 다시 들이는 네 단계가
무엇인지 그림으로 정리했습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/core-extensions.ko.dark.png" /><img src="./docs/assets/readme/diagrams/core-extensions.ko.light.png" width="960" alt="LitGrok의 코어와 확장을 그린 도식. litgrok install은 .grok/skills에 스킬 폴더 43개를 복사한다. 왼쪽은 이것만으로 완결되는 코어 33개를 다섯 묶음으로 보여 준다. 계획·구현·리뷰: litwork, lit-plan, start-work, review-work, deep-interview, lit-brainstorm, lit-crucible, litgoal, lit-team, ultra-brainstorm. 리서치: litresearch, autoresearch, autoconference, lit-hijack, browser-drive, lit-comprehend. 코드: lit-code, lit-commit, debugging, refactor, structural-search, lsp, lsp-setup, comment-checker, lit-burnoff, lit-burnoff-file, lit-init, rules. 이어서 일하기: lit-handoff, lit-adhd, wikify. 문장과 호스트: lit-humanizer, litgrok. 가운데는 같은 이름의 안내 10개로, 각각 화살표로 wjgoarxiv-skills의 variants/litgrok/ 폴더를 가리킨다: lit-pptx, lit-docx, lit-diagram-drawer, lit-schematic, lit-scientific-visualization, frontend-ui-ux, visual-qa, lit-typographic-motion, readme-studio, lit-xlsx. 아래는 litgrok extensions install skill --yes가 확장 하나를 다시 들이는 네 단계다. 1, 확인: grok plugin list --json과 스킬 폴더 8곳을 보고, 개인 사본이 있으면 멈춘다. 2, 옮겨 두기: 저장소의 사본을 통째로 ~/.grok/extension-backups의 날짜 폴더에 둔다. 3, 복사: grok plugin uninstall 다음 grok plugin install folder --trust. 4, 설치 기록: Grok Build의 registry.json을 grok plugin list --json으로 읽으며, 소스와 저장소 경로와 시각이 남는다. 덧붙인 카드: 다른 동사는 litgrok extensions list, check, update, remove, prune-backups이고, 손으로 할 때는 각 안내에 git clone과 설치 줄이 그대로 있다." /></picture></p>

Grok Build용 확장은 스킬마다 `variants/litgrok/` 아래 자기 폴더가 있고, 그 폴더 하나가 필요한 파일을 모두 담은 스킬
하나짜리 플러그인입니다. 프로젝트 루트에서 실행하세요. 터미널에서는 계획을 보여 주고 `Install now? [y/N]`을 묻습니다(Enter는 아니오). `y`
하나로 설치가 끝납니다. `--yes`는 질문을 건너뛰고, `--dry-run`, CI, 파이프에서는 계획만 보여 주고 멈춥니다.

```bash
litgrok extensions install lit-pptx
litgrok extensions install lit-pptx --yes
```

<details>
<summary><code>--yes</code>가 하는 일, 단계별로</summary>

`--yes`를 붙이면 선반을 LitGrok 자기 캐시 폴더(`~/.cache/litgrok/extensions-src`,
`variants/litgrok/`만 얕게 받은 사본)로 가져오고, 이미 클론이 있다면 `--from "<path to your
wjgoarxiv-skills clone>"`으로 그 클론을 씁니다. 그다음 아래 손 설치와 같은 확인 두 가지를 하고, Grok이 읽는
폴더에 같은 이름의 개인 사본이 있으면 멈춥니다. 그 폴더와 옮기는 줄을 알려 줄 뿐 직접 옮기지는 않으며,
`--allow-shadow`를 붙이면 경고만 하고 그 옆에 설치합니다. 선반과 다른 사본이나 다른 클론에서 들인 두 번째
사본은 먼저 `~/.grok/extension-backups/` 아래 날짜 폴더로 통째로 복사해 둔 뒤 지우므로, 살아 있는 사본은
꼭 하나만 남습니다. 설치 자체는 `grok plugin install "<folder>" --trust`이고, 설치 기록은 Grok Build의
플러그인 목록입니다. LitGrok은 따로 기록을 쓰지 않습니다.

</details>

`update`와 `remove`도 같은 방식으로 `Update now? [y/N]`, `Remove now? [y/N]`을 묻습니다. 설치하는 질문에는 `--trust`가
들어 있다고 분명히 적습니다. Grok Build가 확장의 코드를 신뢰하게 되기 때문입니다. `prune-backups`는 `--yes`가 있을 때만
지웁니다.

| 동사 | 하는 일 |
| --- | --- |
| `litgrok extensions list` | 확장 열 개와 설치 여부, 어느 폴더에서 언제 설치했는지를 보여 줍니다. |
| `litgrok extensions check` | 중복, 같은 이름으로 겹치는 스킬, 소스 폴더가 사라진 사본, 백업과 그 크기를 고치는 줄과 함께 알려 주고, 손볼 것이 있는 동안에는 1로 끝납니다. |
| `litgrok extensions update` | 선반을 받아 온 뒤 선반과 달라진 확장만 다시 설치합니다. |
| `litgrok extensions remove lit-pptx` | 선반 폴더에서 온 사본을 백업하고 지우며, 다른 곳에서 온 같은 이름의 플러그인은 거절합니다. |
| `litgrok extensions prune-backups --older-than 30` | 백업과 크기를 보여 주고 `--yes`가 있을 때만 지웁니다. |

여러 개를 한 번에 고르려면 `--family decks|documents|figures|design|video-covers`나 `--all`을 씁니다. `litgrok doctor`는
확인 결과를 한 줄로 요약해 줍니다.

터미널에서 `litgrok install`과 `litgrok update`가 끝나면 아직 없는 확장 전체를 `[y/N]` 하나로 권합니다. 같은 이름의 내 스킬은
건드리지 않고 이름만 알려 줍니다. Enter는 아니오이고, 아니오는 `~/.grok/litgrok-extensions-offer.json`에 기억해 다음
업데이트에서 다시 묻지 않습니다. LitGrok 자체의 `--yes`는 확장 설치에 대한 동의가 아닙니다. 터미널이 없으면 한 줄만
출력하고 묻지 않습니다. Grok Build 세션에서 없는 확장을 요청하면 같은 질문을 한 번 하고, 예라고 하면
`litgrok extensions install <skill> --yes`를 대신 실행합니다.

영상과 README 커버는 확장 가운데 두 가지가 만듭니다. `lit-typographic-motion`(연출안을 먼저 쓰고 QA 검사를 거친 짧은
영상, 또는 소리 없는 README 커버 루프)과 `readme-studio`입니다. `litgrok motion-runtime` 명령은 스킬과 함께 빠졌고,
플러그인이 자기 엔진을 직접 준비합니다.

<details>
<summary>확장을 손으로 설치하기</summary>

선반을 한 번 클론한 뒤, 프로젝트 루트에서 읽기만 하는 확인
두 줄과 설치 한 줄을 스킬마다 실행합니다(아래는 `lit-pptx`).

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
grok plugin list --json | grep -cF '"name": "lit-pptx"'
grep -L '^description: "Moved: lit-pptx ' {.grok,.agents,.claude,.cursor,~/.grok,~/.agents,~/.claude,~/.cursor}/skills/lit-pptx/SKILL.md 2>/dev/null
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust
```

LitGrok은 예전 이름마다 짧은 안내를 남겨 둡니다. 그래서 `/lit-pptx`, `lit`으로 시작하는 요청, 이 스킬을
미리 불러오는 에이전트는 그대로 동작하고, 안내가 이 스킬이 이제 LitFamily 확장이라는 것과 설치 한 줄을
알려 줍니다. 이 줄은 스킬 폴더 경로를 가리키므로 Grok Build는 그 폴더만 복사하고, 크기는 많아야 몇 MB입니다.
`#` 하위 폴더 소스(`<clone>#<folder>`나 `owner/repo#<folder>`)를 쓰면 `.git`까지 저장소 전체를 스킬마다
복사해서 200 MB가 넘습니다.

플러그인은 LitGrok 설치기가 안내를 두는 `.grok/skills/`가 아니라 Grok Build의
플러그인 저장소에 들어가므로 `litgrok install`은 계속 깔끔하게 업데이트됩니다. 설치하면 스킬은 안내 옆에
`<스킬>:<스킬>` 이름으로 불리고, `grok plugin uninstall <스킬>`로 지웁니다.

확인을 먼저 하는 까닭은 Grok Build가 이름마다 한 벌만 쓰고 합치지 않기 때문입니다. 첫 줄은 이미 설치된
플러그인 사본 수를 셉니다. 0보다 크면 설치는 건너뜁니다. 같은 폴더를 다시 설치하면 `already installed`로
멈추고 아무것도 바뀌지 않습니다. 둘째 줄은 Grok이 읽는 스킬 폴더(프로젝트의 `.grok`, `.agents`, `.claude`,
`.cursor`와 홈의 같은 네 곳)에 같은 이름의 개인 `SKILL.md`가 있으면 그 경로를 보여 주고, LitGrok의 안내는
빼고 보여 줍니다.

그런 사본은 안내보다 먼저 `/lit-pptx` 이름을 가져가므로, 설치하기 전에 그 폴더(출력된
경로에서 `/SKILL.md`를 뺀 곳)를 통째로 옮깁니다. 옮긴 폴더는 Grok이 읽지 않는 날짜 폴더에 남고, 지우는
것은 없습니다.

```bash
mkdir -p ~/.grok/extension-backups && mv "<that folder>" "$(mktemp -d ~/.grok/extension-backups/$(date +%Y%m%d-%H%M%S)-XXXXXX)/"
```

</details>

<details>
<summary>확장을 손으로 업데이트하거나 제거하기</summary>

확장을 업데이트할 때 `grok plugin update`는 쓸모가 없습니다. 로컬 폴더로 설치한 플러그인은 이미 최신이라고만
하고 아무것도 복사하지 않습니다. 클론을 받아 온 뒤 지웠다가 다시 설치합니다.

```bash
git -C "<path to your wjgoarxiv-skills clone>" pull
grok plugin uninstall lit-pptx
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust
```

첫 줄이 사본을 둘 이상 셌다면(같은 스킬을 클론 두 곳에서 설치한 경우) 제거 줄을 그 수만큼 실행합니다.
확장을 빼기만 할 때는 `grok plugin uninstall <스킬>` 한 줄이면 되고, 원본은 클론에 남습니다. `litgrok install`과
그 업데이트는 Grok Build의 플러그인 저장소를 건드리지 않습니다.

</details>

<details>
<summary>확장 열 개의 설치 한 줄</summary>

| 스킬 | wjgoarxiv-skills 안의 폴더 | 설치 한 줄 |
| --- | --- | --- |
| `frontend-ui-ux` | `variants/litgrok/frontend-ui-ux/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/frontend-ui-ux" --trust` |
| `visual-qa` | `variants/litgrok/visual-qa/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/visual-qa" --trust` |
| `lit-typographic-motion` | `variants/litgrok/lit-typographic-motion/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-typographic-motion" --trust` |
| `readme-studio` | `variants/litgrok/readme-studio/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/readme-studio" --trust` |
| `lit-diagram-drawer` | `variants/litgrok/lit-diagram-drawer/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-diagram-drawer" --trust` |
| `lit-schematic` | `variants/litgrok/lit-schematic/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-schematic" --trust` |
| `lit-scientific-visualization` | `variants/litgrok/lit-scientific-visualization/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-scientific-visualization" --trust` |
| `lit-docx` | `variants/litgrok/lit-docx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-docx" --trust` |
| `lit-pptx` | `variants/litgrok/lit-pptx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust` |
| `lit-xlsx` | `variants/litgrok/lit-xlsx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-xlsx" --trust` |

</details>

<details>
<summary>설치 프로그램이 확장에 대해 알려 주는 것</summary>

설치 프로그램은 설치하거나 업데이트할 때 이 내용을 알려 주고, 스킬 폴더에서 확장과 같은 이름의 사본을
찾으면 `litgrok extensions check`를 가리키는 한 줄을 덧붙입니다. 1.0.34 이하에서 업데이트하면 디스크에 남은
예전 엔진 캐시(`~/.cache/litgrok/office-docs`, `~/.cache/litgrok/motion-runtime`, `$XDG_CACHE_HOME`을
정했다면 그 아래)도 알려 줍니다. 확장은 자기 캐시를 따로 쓰므로 이제 이 캐시를 읽는 것이 없고, 지워도
됩니다.

LIT 상태 행을 쓴다면 그다음 첫 세션 동안 한 줄짜리 안내가 더 나옵니다. Grok Build는 세션 시작
훅이 출력한 내용을 무시하므로, 상태 행을 쓰지 않으면 설치 출력에서만 이 안내를 봅니다.

</details>

## 필요한 것, 업데이트, 제거

Node.js와 Grok Build가 있으면 됩니다. 슬라이드 작업에는
Node.js 20.9 이상이 필요하고, 문서 스킬은 처음 쓸 때 버전이 고정된 도구를 전용 캐시에 설치합니다.

업데이트는 [설치 줄](#30초-설치)을 다시 실행하면 됩니다. 설치를 돌보는 명령은 두 가지가 더 있습니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
```

- **`doctor`는 읽기만 합니다.** 설치된 버전과 `GROUND:` 줄을 보여 주고, npm에 새 버전이 있으면 설치 명령을 알려 주기만 합니다.
- **`uninstall`은 설치 프로그램이 넣은 파일만 지웁니다.** 설치한 범위 그대로 실행하고(사용자 설치였다면 `--user`를 붙임), 그중 직접 고친 파일이 있으면 아무것도 지우기 전에 멈추고 그 파일을 알려 줍니다.
- **사용자 범위로 제거하면** LitGrok이 써 넣은 상태 행 설정이 그대로일 때 그것도 함께 지웁니다.
- **LIT 마크:** `install`, `uninstall`, `--help`는 터미널 폭에 맞춘 신스웨이브 LIT 마크로 시작합니다. 터미널이 좁거나
  블록 글자를 그릴 수 없을 때, 출력이 파이프나 로그로 갈 때는 `LIT · grok build` 한 줄만 나옵니다. `--no-color`나
  `NO_COLOR`가 있으면 색 없이 마크를 그립니다. 새 세션도 같은 마크를 작은 크기로 띄우는데, 훅 출력은 파이프로 나가므로
  색이 없습니다.

설치 프로그램은 `git init`, 훅 신뢰, 로그인, 모델 선택을 대신하지 않습니다. 이런 일과 API 키는
Grok Build에서 사용자가 직접 다룹니다.

## 더 알아보기

- [안내서](./docs/guide_ko-KR.md): LitGrok이 출력하는 화면, 홍보 영상, 설치 옵션과 상태 행, 안전
  장치, 자동 핸드오프 세부 동작, 슬라이드와 문서, 자주 겪는 문제 해결.
- [전체 스킬](./docs/skills_ko-KR.md): 스킬 43개를 그림과 함께 한 줄씩 정리했습니다.
- [상세 안내](./docs/reference_ko-KR.md): 설치, 훅, 터미널 출력, 패키지 검증, 출처.
- [프로젝트 규칙](./.grok/rules/00-litgrok.md), [스킬 폴더](./.grok/skills),
  [변경 이력](./CHANGELOG.md), [개인정보와 로컬 데이터](./docs/privacy.md),
  [기존 npm 이름에서 옮겨 오기](./docs/reference_ko-KR.md#npm-package-migration).
- [LitFamily](https://github.com/wjgoarxiv/litfamily): 다른 코딩 에이전트에서도 같은 방식으로 일할 수 있습니다.

## LITFAMILY

커버는 LITFAMILY 글자 아래에 노을빛으로 그린 LitGrok의 상태줄을 보여 주고, LitFamily의 일곱 제품은 각자 자기 호스트에서 따로 동작하니, 쓰는 것 하나만 설치하면 되고 다른 제품은 필요 없습니다.

커버의 모션은 LitFamily 모션 스킬로 만든 브랜드 연출입니다. 그려서 움직인 그림이라 실제 Grok 세션을 녹화한 장면은 들어 있지 않습니다. 시스템에서 동작 줄이기를 켜 두었다면 정지 프레임이 대신 보입니다. 이 페이지 위쪽의 영상은 상태줄이 일하는 모습을 보여 줍니다. 상태줄은 LitGrok이 직접 그린 출력이고 그 주변의 Grok Build 화면은 다시 그린 것입니다.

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
