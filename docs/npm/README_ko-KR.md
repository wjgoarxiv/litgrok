<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp" /><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitGrok의 모서리가 둥근 상태 카드가 단계 지도, 작업 게이지, 스킬 줄, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며 여덟 제품 이름 줄에서 LITGROK가 켜지고, 아래에서는 Grok Build 프롬프트에 요청이 입력됩니다." /></picture></p>

<h1 align="center">LitGrok</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

LitGrok은 xAI의 코딩 에이전트 Grok Build에 붙이는 추가 기능으로, 요청 앞에 `lit`을 붙이면 Grok이 자기 작업을 확인한 뒤 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다.

LitGrok을 쓸 프로젝트 폴더에서 실행하세요.

```bash
npx @litfamily/litgrok@latest install
```

먼저 살펴보려면 끝에 `--dry-run`을 붙이세요. 아무것도 쓰지 않습니다. 다시 빼려면 `install` 자리에 `uninstall`을 쓰세요. 설치한 뒤에는 프로젝트의 Git 루트에서 Grok Build를 다시 열고, `/hooks-trust`를 입력해 LitGrok 훅을 허용합니다. 그 전에도 스킬은 동작하지만, 긴 실행 중에 push를 막아 주지는 못합니다.

**[GitHub에서 README 전체 보기](https://github.com/wjgoarxiv/litgrok/blob/main/README_ko-KR.md)** · [안내서](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide_ko-KR.md) · [전체 스킬](https://github.com/wjgoarxiv/litgrok/blob/main/docs/skills_ko-KR.md) · [English](https://github.com/wjgoarxiv/litgrok#readme) · [설치](#30초-설치) · [상세 안내](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference_ko-KR.md)

<p align="center">
<a href="#30초-설치"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/badge-version.svg" alt="1.1.29" /></a>
<a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/badge-license.svg" alt="MIT 라이선스" /></a>
</p>

<p align="center"><a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference_ko-KR.md"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 상세 안내</a> &nbsp; <a href="#30초-설치">설치</a> &nbsp; <a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-play.svg" width="16" alt="" /> 커버 모션</a> &nbsp; <a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> MIT</a></p>

Grok Build에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지 않았습니다. 새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

LitGrok을 쓰면 같은 요청 앞에 `lit`만 붙이면 됩니다. Grok은 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적고, 실패하는 테스트를 추가해 통과시킨 뒤, 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다. 작업을 멈출 때 `handoff`라고 치면 Grok이 한 일과 다음 할 일을 파일로 남깁니다. 다시 돌아오면 `lit now`로 지금 할 일을 보거나, 그 파일을 읽고 이어서 하라고 부탁하세요.

LitGrok에는 스킬 43개, 에이전트 11개, 프로젝트 규칙 하나, 세션의 열세 순간에 동작하는 훅이 들어 있고, 세션 실행과 모델 선택은 계속 Grok Build가 맡습니다.

## 두 가지 사용법

**간단하게.** 요청 맨 앞에 `lit`을 붙이고 나머지는 평소처럼 씁니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

Grok이 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 확인한 내용을 알려 줍니다. 대부분의 작업은 이것으로 충분합니다.

Grok Build에서는 시작하는 방식이 조금 다릅니다. Grok Build는 프롬프트 훅이 내놓은 답을 모델에게 넘기지 않아서, 훅이 `lit`을 대신 켜 줄 수 없습니다. 그 대신 Grok은 매 턴 LitGrok의 프로젝트 규칙을 읽습니다. 규칙은 프롬프트 맨 앞의 `lit`을 신호로 보고, 거기에 맞는 스킬은 Grok이 직접 고릅니다. 코드를 고치는 일이면 대개 `litwork`가 뽑힙니다. 스킬이 여럿 필요하면 답의 첫 줄에 스킬 계획을 적고, 턴이 끝날 때 불러오지도 건너뛰지도(`SKIP <id>: <이유>`) 않은 스킬이 있으면 한 번 막습니다. 어떤 스킬이 돌지 확실히 정하고 싶다면 스킬 이름을 슬래시 명령으로 치면 됩니다. `/litwork src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘`도 같은 일을 합니다.

`로그인 버튼 고쳐줘 lit`처럼 `lit`을 문장 끝에 붙여도 LitGrok 훅은 작업의 시작으로 받아들입니다. 테스트 명령이 있는 프로젝트라면 첫 턴에서 목표 질문이 나오고, `lit` 앞에 쓴 말이 끝낼 기준이 됩니다. 끝에 붙인 `litwork`나 `lit-loop`도 같습니다. 스킬을 고를 때 프로젝트 규칙은 여전히 맨 앞의 `lit`을 보므로, 확실히 하고 싶다면 `lit`을 앞에 쓰거나 `/litwork`를 쓰세요.

**본격적으로.** 큰 작업은 한 단계씩 나아갑니다. 각 단계의 결과를 다음 단계가 이어받고, 필요 없는 단계는 건너뛰면 됩니다. 단계마다 스킬 이름 앞에 슬래시를 붙여 부릅니다.

| 단계 | 입력 | 하는 일 |
| --- | --- | --- |
| 1. 넓게 보기 | `/lit-brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 고를 만한 몇 개로 추립니다 |
| 2. 구체화 | `/deep-interview <아이디어>` | 목표가 분명해질 때까지 Grok이 질문합니다 |
| 3. 계획 | `/lit-crucible <접근법>` 또는 `/lit-plan <작업>` | crucible은 접근법의 약점을 먼저 찌르고 살아남은 조건을 계획으로 넘깁니다. lit-plan은 단계를 `plans/`에 쓰고 승인을 기다립니다 |
| 4. 실행 | 계획에 `yes`, 또는 `/litwork <작업>` | 정확히 `yes`라고 답하면 그 계획으로 `/start-work`가 시작되고, `yes goal`이면 끝 지점도 목표로 걸립니다. 계획 없는 작업은 `/litwork`가 테스트와 확인을 거치며 진행합니다 |
| 5. 검토 | `/review-work` | 파일을 고치지 않는 여러 갈래로 검토하고, 발견한 문제부터 알려 줍니다 |
| 6. 넘겨주기 | `handoff` 또는 `/lit-handoff` | 만든 것, 확인한 것, 남은 것을 `.handoff/HANDOFF.md`에 남깁니다 |

## 30초 설치

Node.js 18 이상과 Grok Build가 있으면 됩니다. 아래는 맨 위 명령의 긴 형태입니다. 써 보고 싶은 프로젝트에서 대화형 터미널을 열고 실행하세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

파일은 `<project>/.grok/`에 들어갑니다. `~/.grok/`에 설치하려면 `--user`를, 이 릴리스로 고정하려면 `--package @litfamily/litgrok@1.1.29`를 쓰세요. `--dry-run`을 붙이면 파일을 쓰기 전에 들어갈 경로를 모두 보여 줍니다. 마지막에는 확장 스킬을 설치할지 `[y/N]`으로 한 번 묻고, Enter는 아니오입니다.

로컬 패키지로 써 보려면 실제 절대 경로를 변수에 넣고 두 줄을 따로 실행하세요.

```bash
LITGROK_PACK='/absolute/path/to/the-provided-package.tgz'
npm exec --yes --package "$LITGROK_PACK" -- litgrok install
```

## 처음 입력해 볼 것

프로젝트의 Git 루트에서 Grok Build를 열거나 다시 시작합니다. Grok은 신뢰한 프로젝트 훅만 실행하니, `/hooks-trust`에서 훅을 살펴보고 신뢰해 주세요. 예전 Grok Build 몇몇 버전에서는 `grok --trust inspect --json`으로도 같은 일을 할 수 있었습니다. Git이 없는 일반 폴더에서는 스킬과 규칙은 불러와도 훅은 꺼진 채로 남습니다. 그다음 이렇게 보내 보세요.

```text
/litwork 외부 의존성 없이 index.html 하나로 할 일 목록을 만들어줘. 추가·완료·삭제 동작을 구현하고, 확인한 내용과 다음 할 일을 남겨줘. 브라우저를 자동으로 열지 말고 내가 확인할 순서를 알려줘.
```

그다음 `index.html`을 직접 열어 항목을 추가하고, 완료로 표시하고, 지워 보세요. 이렇게 직접 눌러 보는 것이 진짜 확인이고, 해 보지 못한 검사는 미확인으로 남겨 둡니다.

## 다음 세션으로 이어 가기

큰 변경이라면 `/lit-plan`으로 계획을 만들고, 저장된 계획을 읽어 본 뒤 `yes`라고 답하세요. LitGrok이 프로젝트 파일의 사본을 저장하고, Grok은 아무것도 묻지 않고 계획을 끝까지 진행합니다. push, 배포, 태그, 버전 올리기, 프로젝트 밖에 쓰기는 건너뛰고, 파일을 되돌리는 명령과 함께 마지막 보고 하나에 적습니다. 묻는 실행을 쓰려면 `litgrok start-work autonomy ask`를 실행하세요. 멈추기 전에는 이렇게 요청합니다.

```text
/lit-handoff 지금까지 만든 것, 확인한 것, 남은 일을 기록하고 저장 경로를 알려줘.
```

다음 세션에서는 돌려받은 경로를 Grok Build에 알려 주고, 그 문서를 읽은 뒤 현재 파일 상태부터 확인하고 이어 가라고 요청하세요.

긴 세션은 인계 메모를 스스로 쓰게 할 수 있습니다. `litgrok auto-handoff on <percent>`를 쓰거나 `litgrok install`에서 비율을 고르는 화면이 나올 때 직접 정하면, 컨텍스트가 그 퍼센트에 닿을 때 LitGrok이 모델에게 자동 인계 메모를 요청합니다. 켜기 전까지는 꺼져 있고, 허용한 훅과 `install --user --status-line`으로 켠 상태 카드가 있어야 동작합니다. [자동으로 되는 일과 직접 할 일](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide_ko-KR.md#자동-핸드오프-자세히)

## 자주 쓰는 명령

| 이렇게 입력하면 | 일어나는 일 |
| --- | --- |
| `/litwork` | 범위가 정해진 작업에 쓸 체크리스트를 시작합니다. |
| `handoff` 또는 `/lit-handoff` | 확인한 결과와 다음 할 일을 다음 세션으로 건넵니다. |
| `/lit-brainstorm` | 열린 질문을 여러 선택지와 고를 수 있는 짧은 목록으로 펼칩니다. |
| `/lit-plan` | 확인 기준이 붙은 계획을 쓰고, `yes`라고 답하기 전에는 아무것도 고치지 않습니다. |
| `/start-work <승인된 계획>` | 승인한 계획을 묻지 않고 한 줄씩 실행한 뒤 보고 하나를 냅니다. |
| `lit now` | 지금 어디까지 왔고 내가 무엇을 하면 되는지 알려 줍니다. 새 세션에서는 최근 세션들을 읽은 카드를 보여 줍니다. `lit adhd`도 같은 말입니다(스킬 `lit-adhd`). |
| `lit now 자세히` | 최근 세션 전부를 한 보드로 보여 줍니다. |
| `lit crucible` | 계획을 돌리기 전에는 어디서 실패할 수 있고 어디서 내 답을 기다릴지 짚고, 실행 중에는 `CONTINUE`, `FIX`, `STOP` 가운데 하나로 답합니다. |
| `/review-work` | 작업 전에는 계획을, 작업 후에는 변경 사항을 근거와 함께 검토합니다. |
| `/litresearch` | 출처를 따라갈 수 있는 범위 안에서 조사하고, 근거가 있는 만큼만 말합니다. |

세션이 불러온 전체 목록은 `/skills`에서 보입니다. [GitHub의 스킬 갤러리](https://github.com/wjgoarxiv/litgrok/blob/main/docs/skills_ko-KR.md)에서는 43개 스킬을 결과 그림과 함께 볼 수 있습니다.

코드 밖의 일도 있습니다. 발표자료(`lit-pptx`), Word 문서(`lit-docx`), Excel 통합 문서(`lit-xlsx`), 웹 페이지(`/frontend-ui-ux`), README(`/readme-studio`), 설비 도면(`lit-schematic`), 다이어그램, 데이터 그래프, 짧은 영상, 3D 장면(`3d-director` 외 여섯 개, 렌더링에는 Blender가 필요하고 설치하지는 않습니다)은 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) 선반의 확장 스킬 열일곱 개가 만듭니다. 이런 것을 부탁하면 Grok이 설치할지 한 번 묻고, 예라고 답하면 직접 설치한 뒤 하던 일을 이어 갑니다. 3D 장면 스킬은 `litgrok install`이 끝날 때 권합니다. 코어에 든 스킬로는 딱딱한 한국어나 영어 문장을 다시 쓰는 `lit-humanizer`, 공개된 기법을 글은 베끼지 않고 내 스킬로 옮겨 오는 `lit-hijack`, 비용을 먼저 보여 준 뒤 값싼 아이디어 에이전트 백 개 이상을 워크플로 하나로 돌리는 `ultra-brainstorm`, 이 세션을 팀의 지휘자로 만드는 `lit team <목표>`가 있습니다.

## 설치하면 달라지는 것

설치 프로그램이 스킬, 에이전트, 프로젝트 규칙, 훅을 `.grok/`에 복사합니다. [`hooks/hooks.json`](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/hooks/hooks.json)에 있는 훅은 신뢰한 Git 루트에서만 동작하고, `.grok/litgrok/session-ledger/`에 이벤트 순서를 남깁니다. 모든 작업은 Grok 세션 안에서 돌고 백그라운드 작업은 없습니다. 세션이 끝나면 다음 세션이 이어받을 때까지 그 자리에 멈춰 있습니다.

지금 어떤 LitGrok 스킬이 동작 중인지, 어떤 모델을 쓰는지, 컨텍스트를 얼마나 썼는지 보고 싶으면 `install --user --status-line`으로 상태 행을 켜세요. `~/.grok/config.toml`에 `[ui.status_line]`을 넣고, 파일이 이미 있으면 먼저 백업합니다. 프롬프트가 작업 흐름 스킬을 시작하면 지금 단계, 돌고 있는 도구, 마지막 테스트 결과도 함께 보입니다. 턴이 끝날 때 Grok의 터미널 알림을 받으려면 `--notify`를 붙이세요. 어두운 배경의 truecolor나 256색 터미널에서는 상태 행이 테두리 하나로 묶인 카드가 되어 설치된 버전이 적힌 불꽃 알약, 단계 지도, 작업 게이지를 담고 아랫변에 컨텍스트 게이지를 둡니다. 게이지는 1퍼센트마다 움직입니다. 글자가 쓰지 않는 자리에는 노을이 그려지며, 턴이 도는 동안 화면을 다시 그릴 때마다 한 단계씩 움직이고 턴 사이에는 멈춰 있습니다. 끝은 기본으로 둥글고, 같은 설치가 아이콘 글꼴이 없을 때 작은 글꼴을 추가합니다. `LITGROK_HUD_GLYPHS=square`는 끝을 네모로 바꿉니다. `LITGROK_HUD_MOTION=off`는 움직임을 멈추고 `LITGROK_HUD_COLOR=16`은 테두리 없는 줄을 씁니다.

`install`, `uninstall`, `--help`는 터미널 폭에 맞춘 신스웨이브 LIT 마크로 시작합니다. 터미널이 좁거나 블록 글자를 그릴 수 없을 때, 출력이 파이프나 로그로 갈 때는 `LIT · grok build` 한 줄만 나옵니다.

## 안전과 제거

설치 프로그램은 파일을 업데이트하거나 지우기 전에 자기가 설치한 파일인지 확인합니다. 직접 고친 파일이나 다른 도구가 둔 파일, 안전하지 않은 경로가 하나라도 있으면 아무 파일도 쓰기 전에 멈추고 그 파일을 알려 줍니다.

어떤 때는 미리보기만 하고 끝납니다. 무엇을 할지 보여 준 뒤 `no files written`을 출력하고 멈추는데, `--yes`를 붙여도 다음 경우에는 그렇습니다.

- `--dry-run`: 먼저 계획만 보겠다고 한 경우
- `--no-color`를 붙인 경우(`--yes`를 붙이면 환경의 `NO_COLOR`는 색만 뺍니다).
- 환경에 `CI`가 있는 경우. CI 작업은 늘 미리보기로 끝납니다.

`--yes` 없이 스크립트처럼 터미널이 연결되지 않은 곳에서 실행해도 미리보기입니다.

설치할 때와 같은 범위로 제거하세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall --user
```

설치 프로그램은 `git init`을 실행하거나 훅을 대신 신뢰하지 않고, 로그인이나 모델 선택도 하지 않습니다. 이런 일과 API 키는 Grok Build에서 직접 다룹니다. 패키지 테스트는 배포하는 파일을 검사합니다. 지금 세션이 실제로 무엇을 불러왔는지는 저장소 루트에서 Grok Build를 열고 `/hooks`와 `grok inspect --json`으로 확인하세요.

## 잘 안 될 때

훅이 보이지 않으면 Grok Build를 어디서 열었는지부터 보세요. Grok은 신뢰한 Git 프로젝트 루트에서만 훅을 실행합니다. 새 프로젝트라면 직접 `git init`을 실행한 뒤 신뢰하고, 기존 저장소라면 실제 루트에서 Grok Build를 여세요.

아무 파일도 쓰이지 않았다면 출력에 `no files written`과 함께 `DRY RUN`, `NO COLOR`, `NON-INTERACTIVE` 가운데 하나가 이유로 나옵니다. 위 목록에서 해당하는 경우를 고치고 다시 설치하세요.

상태 행이 안 보이면 `install --user --status-line`으로 켜세요. Grok은 상태 행을 사용자나 관리자 설정에서만 읽기 때문에 프로젝트 설치로는 켤 수 없습니다.

---

**[GitHub에서 화면 캡처, 설치 옵션, 문제 해결 안내서 보기 →](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide_ko-KR.md)**

LitGrok 덕분에 같은 설명을 덜 반복하게 됐다면, [GitHub 스타](https://github.com/wjgoarxiv/litgrok) 하나가 다른 Grok Build 사용자에게 이 프로젝트를 알리는 데 도움이 됩니다.

[상세 안내](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference_ko-KR.md) · [변경 이력](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/CHANGELOG.md) · [개인정보](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/privacy.md) · [MIT 라이선스](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE) · [상표 정책](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/TRADEMARK.md)

커버의 모션은 LitFamily 모션 스킬로 만든 브랜드 연출입니다. 그려서 움직인 그림이라 실제 Grok 세션을 녹화한 장면은 들어 있지 않습니다.
