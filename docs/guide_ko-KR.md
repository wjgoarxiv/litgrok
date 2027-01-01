# LitGrok 안내서

[README](../README_ko-KR.md) · [English](./guide.md) · [전체 스킬](./skills_ko-KR.md) · [상세 안내](./reference_ko-KR.md)

[README](../README_ko-KR.md)가 짧게 적은 내용이 여기 모두 있습니다. LitGrok이 화면에 무엇을 출력하는지, 설치 방법은 무엇이 있는지, 명령마다 어떻게 움직이는지, 설정과 확장은 어떻게 다루는지 정리했습니다. 아직 설치하지 않았다면 README부터 보세요.

## 차례

- [다음 세션으로 불씨 건네기](#다음-세션으로-불씨-건네기)
- [왜 LitGrok인지, 누구에게 맞는지](#왜-litgrok인지-누구에게-맞는지)
- [첫 세션](#첫-세션)
- [요청이 시작되는 방식](#요청이-시작되는-방식)
- [자주 쓰는 명령](#자주-쓰는-명령)
- [화면에 나오는 모습](#화면에-나오는-모습)
- [더 많은 화면](#더-많은-화면)
- [움직임으로 보기](#움직임으로-보기)
- [설치 옵션](#설치-옵션)
- [LIT 상태 행](#lit-상태-행)
- [자동 핸드오프 자세히](#자동-핸드오프-자세히)
- [사용자 규칙에 들어가는 기본 약속](#사용자-규칙에-들어가는-기본-약속)
- [CLI 명령과 설정](#cli-명령과-설정)
- [확장 스킬](#확장-스킬)
- [화면, 슬라이드, 문서, 글](#화면-슬라이드-문서-글)
- [Grok Build와 Grok Bot 비교](#grok-build와-grok-bot-비교)
- [어떻게 동작하나요](#어떻게-동작하나요)
- [LitGrok이 상태를 두는 곳](#litgrok이-상태를-두는-곳)
- [점검, 업데이트, 제거](#점검-업데이트-제거)
- [잘 안 될 때](#잘-안-될-때)

## 다음 세션으로 불씨 건네기

> **불씨를 건네받았다. 이제, 당신의 작업에 옮길 차례다.**
>
> 고치고 싶은 버그 하나. 만들고 싶은 화면 하나. 끝내고 싶은 프로젝트 하나.
>
> 시작은 짧은 한 줄이면 됩니다. 세션이 바뀌면 어디까지 했는지 다시 짚기가 어렵습니다. LIT은 목표와 계획, 확인한 결과, 다음에 할 일을 프로젝트에 남기는 작업을 안내합니다.
>
> **대화가 끝난 자리에서, 다음 작업이 시작되도록.**

```text
계획하기 → 만들기 → 확인하기 → 다음 작업에 건네기
```

세션을 `/lit-handoff`로 마무리하면([빠른 시작](#첫-세션) 참고) 인수인계 문서를 어디에 저장했는지 알려 줍니다. 다음 세션에서는 그 경로를 Grok Build에 알려 주고, 문서를 읽은 뒤 현재 파일 상태부터 확인하라고 요청하세요. 인수인계 문서는 새 Git 프로젝트라면 `.handoff/HANDOFF.md`, Git이 없는 폴더라면 `HANDOFF.md`에 저장됩니다. 루트에 인수인계 문서가 이미 있으면 그 파일을 씁니다. [경로 선택과 인수인계 안내](../.grok/skills/lit-handoff/SKILL.md)

작업 중에 뭔가 깨지면 오류 메시지를 그대로 세션에 붙여 넣으세요.

이 과정은 모두 지금 세션 안에서 스킬의 안내를 따라 진행되고, LitGrok이 백그라운드에서 따로 돌리는 작업은 없습니다. 세션이 끝나면 작업도 그 자리에서 멈추고, 다음 세션이 인수인계 문서를 받아 다시 이어 갑니다.

## 왜 LitGrok인지, 누구에게 맞는지

Grok Build는 시작이 빠릅니다. 한 줄만 입력하면 바로 일을 시작합니다. 문제는 그다음입니다. 세션이 길어지면 컨텍스트가
차서 대화가 압축되고, 새 세션은 앞 세션이 알던 내용을 모른 채 시작하며, "다 됐다"는 말도 모델이 그렇게 말했다는
뜻일 때가 많아서 결국 어디까지 했는지 다시 설명하고 무엇이 실제로 되는지 손으로 확인하게 됩니다.

LitGrok은 세션마다 따라갈 순서를 줍니다. 큰 변경은 첫 수정 전에 계획부터 글로 남기고, 작업은 그 계획에 비추어
확인하며, 아무도 확인하지 못한 부분은 미확인으로 표시합니다. 멈추기 전에는 무엇을 만들었고, 무엇을 확인했고, 무엇이
남았는지 인수인계 문서에 적어 두어서 다음 세션이 그 문서를 읽고 이어 갈 수 있습니다.

한 자리에서 끝나지 않는 일을 Grok Build로 하는 분께 잘 맞습니다. 며칠에 걸쳐 만드는 기능, 테스트로 수정을 증명하고
싶은 버그, 합치기 전에 검토를 받고 싶은 리팩터링 같은 일입니다. 딱딱한 한국어나
영어 문장을 다듬는 일도 합니다. 발표자료, Word 보고서, 도면은 [확장 스킬](#확장-스킬)이 만듭니다. LitGrok 자체에는 계정도
로그인도 필요 없습니다.

[README](../README_ko-KR.md#이런-화면을-봅니다)의 영상은 요청 하나가 끝나기까지의 한 판입니다. 사용자가 한 줄을 입력하면 Grok이 일하고, 그동안
상태 행이 작업을 따라 바뀝니다. 세 줄로 줄이면 이렇습니다.

```text
입력      lit add a --shout flag that prints the greeting in capitals, with a test
한 일     테스트를 먼저 쓰고, greet.js를 고치고, 테스트와 CLI를 다시 돌림
끝        node greet.js --shout Ada가 HELLO, ADA!를 출력   litwork complete · 35s · 2 tools
```

## 첫 세션

1. 프로젝트의 Git 루트에서 Grok Build를 열거나 다시 시작합니다. 일반 폴더라면 먼저 직접
   `git init`을 실행하세요. Git 루트가 없으면 스킬과 규칙은 불러와도 훅은 꺼진 채로 남습니다.
   Grok은 신뢰한 Git 프로젝트 루트에서만 프로젝트 훅을 실행하니, `/hooks-trust`에서 훅을 살펴보고
   신뢰해 주세요. [다른 신뢰 방법과 훅이 보이지 않을 때 확인할 것](#훅이-보이지-않을-때)
2. `/skills`에 LitGrok 스킬이, `/hooks`에 훅 등록이 보이는지 확인합니다.
3. 외부 서비스가 필요 없는 작은 작업부터 보내 보세요.

```text
/litwork 외부 의존성 없이 index.html 하나로 할 일 목록을 만들어줘. 추가·완료·삭제 동작을 구현하고, 확인한 내용과 다음 할 일을 남겨줘. 브라우저를 자동으로 열지 말고 내가 확인할 순서를 알려줘.
```

4. `index.html`을 직접 열어 항목을 추가하고, 완료로 표시하고, 지워 보세요. 이렇게 직접 눌러 보는 것이 실제 확인이고,
   해 보지 못한 부분은 미확인으로 남습니다.

`/litwork`는 모델에게 답을 🔥 **LIT IGNITED · litwork** 🔥로 시작해 체크리스트를
따라가고, 확인한 내용과 다음 할 일로 끝내라고 요청합니다.
[LitGrok이 출력하는 화면 모음](#화면에-나오는-모습)

메시지를 그냥 `lit`으로 시작하고 할 일을 적어도 됩니다. 그러면 프로젝트 규칙이 Grok Build에 알맞은 스킬을 고르라고
안내하고, 어떤 스킬을 골랐는지는 세션에서 보입니다. 하루 작업을 멈추기 전에는 인수인계를 요청하세요.

```text
/lit-handoff 지금까지 만든 것, 확인한 것, 남은 일을 기록하고 저장 경로를 알려줘.
```

다음 세션에서는 돌려받은 경로를 Grok Build에 알려 주고, 그 문서를 읽은 뒤 현재 파일 상태부터 확인하라고 요청하세요.
새 Git 프로젝트라면 `.handoff/HANDOFF.md`에 저장됩니다.
[인수인계 문서가 저장되는 곳](../.grok/skills/lit-handoff/SKILL.md)

## 요청이 시작되는 방식

**간단하게.** 요청 맨 앞에 `lit`을 붙이고 나머지는 평소처럼 씁니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

Grok이 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 확인한 내용을 알려 줍니다. 대부분의
작업은 이것으로 충분합니다.

Grok Build에서는 시작하는 방식이 조금 다릅니다. Grok Build는 프롬프트 훅이 내놓은 답을 모델에게 넘기지 않아서, 훅이
`lit`을 대신 켜 줄 수 없습니다. 그 대신 Grok은 매 턴 LitGrok의 프로젝트 규칙을 읽습니다. 규칙은 프롬프트 맨 앞의
`lit`을 신호로 보고, 거기에 맞는 스킬은 Grok이 직접 고릅니다. 코드를 고치는 일이면 README의 영상처럼 대개 `litwork`가
뽑힙니다. 어떤 스킬이 돌지 확실히 정하고 싶다면 스킬 이름을 슬래시 명령으로 치면 됩니다.
`/litwork src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘`도 같은 일을 합니다.

`lit`을 문장 끝에 붙여도 됩니다. `로그인 버튼 고쳐줘 lit`이나 `fix the date parsing bug in src/dates.js lit`처럼
쓰면 LitGrok 훅은 맨 앞에 `lit`을 쓴 것과 똑같이 작업의 시작으로 받아들입니다. 테스트 명령이 있는 프로젝트라면 첫
턴에서 `Set goal for this lit-loop: /goal <condition>? (yes / no)`라는 목표 질문이 나오고, `lit` 앞에 쓴 말이
끝낼 기준이 됩니다. 끝에 붙인 `litwork`나 `lit-loop`도 같고, 맨 앞에 쓴 `lit-loop <작업>`도 작업으로 셉니다.
`lit`만 보내거나 `lit.`처럼 뒤에 문장부호만 붙이면 아무것도 묻지 않습니다. 스킬을 고를 때 프로젝트 규칙은 여전히
맨 앞의 `lit`을 봅니다. 어떤 스킬이 돌지 확실히 하고 싶다면 `lit`을 앞에 쓰거나 `/litwork`를 쓰세요.

`lit` 없이 보낸 프롬프트는 평소의 Grok Build 턴으로 흘러가고, LitGrok은 여기에 아무것도 붙이지 않습니다. 예외는
두 가지입니다. "현재 상황은?"처럼 지금 상태만 묻는 프롬프트에는 `lit now`와 같은 답이 나옵니다. 또 하나는 다이어그램,
데이터 그림, 장비 도면, 영상을 만들어 달라는 요청입니다. 이때는 그 턴의 첫 도구 호출이 해당 스킬을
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

`lit crucible`은 이미 있는 계획도 점검하며, 답변 첫 줄에 세 가지 모드 중 어느 쪽인지 밝힙니다. 계획이 없으면 예전처럼 계획 준비 자료를 만듭니다. 계획이 있고 체크한 행이 없으면 프리모템입니다. 실패할 만한 원인을 최대 다섯 가지, 각각 해당 계획 행과 작은 확인 하나와 함께 적고, 실행이 사람을 기다릴 지점과 멈춰야 할 신호도 알려 줍니다. 실행 중이거나 체크한 행이 있으면 `CONTINUE`, `FIX`(고칠 계획 줄만), `STOP`(사람이 정해야 할 한 가지, 해당 행 아래 `BLOCKED:` 줄로 기록) 중 하나로 답합니다. 판단은 세션 자신의 요약이 아니라 파일 경로와 `git` 원본 출력만 받은 읽기 전용 `explore` 도우미가 새로 맡습니다. `lit crucible plans/<이름>.md`로 계획을 지정하며, 열린 계획이 여럿인데 경로가 없으면 어느 것인지 묻습니다. Grok Build는 프롬프트 훅의 출력을 버리므로 모드는 스킬 문서가 정합니다. 훅이 하는 일은 하나, 진행이 없는 행에 대한 `Stop` 훅의 두 번째 재촉에서 이 점검을 그 행에 한 번만 알려 주는 것입니다. 훅이 볼 수 없는 두 경우, 되돌리기 어려운 단계 바로 전과 계획이 믿은 사실이 틀렸다고 드러났을 때는 `start-work` 문서에 적혀 있습니다. 행이 여덟 개 이상이거나 푸시, 배포, 마이그레이션, 삭제 행이 있는 계획이면 `lit-plan`이 승인 질문 바로 위, 마지막 줄 바로 위 줄에 프리모템을 권합니다.

## 자주 쓰는 명령

스킬 43개, 에이전트 11개, 프로젝트 규칙 하나, 훅 등록 열세 개가 들어 있고, 평소에는 아래 명령 몇 가지만 입력해도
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
| `lit now` | 이 세션이 어디까지 왔고 내가 무엇을 하면 되는지 알려 줍니다. 새 세션에서는 최근 세션들을 읽은 여섯 줄 카드가 나오고, `go`로 그 일을 진행합니다. `lit adhd`도 같은 말입니다. |
| `lit now 자세히` | 최근 세션, 계획, 나를 기다리는 질문을 한 보드로 보여 줍니다. |
| `lit team <목표>` | 이 세션이 지휘자가 되어 팀을 나누고, 띄우고, 지켜보고, 다시 확인합니다. |

[스킬 43개 전체와 스킬마다 얻는 결과 그림](./skills_ko-KR.md)

Grok Build에 하나를 붙여 넣어 명령을 써 보세요.

```text
/litwork src/dates.js의 날짜 파싱 버그를 고치고, 수정 전에는 실패하는 테스트를 하나 추가해줘.
/lit-plan 보고서 페이지에 CSV 내보내기를 테스트와 함께 추가해줘.
/start-work <출력된 계획 경로>
/review-work 이 브랜치의 변경 사항
/litresearch 작은 웹 앱에서 쓰기 속도에 가장 영향을 주는 SQLite 설정은 무엇인지 출처와 함께 알려줘.
lit hijack https://example.com/post 와 docs/paper.pdf 를 .grok/skills/lit-humanizer 로
/lit-humanizer docs/intro.md
lit now
lit now 자세히
go
```

### 명령마다 동작하는 방식

- **`/litwork`**는 세션이 체크리스트를 끝까지 따르게 하므로, 실제로 한 일과 짐작으로 넘어간 일을 구별할 수 있습니다.
- **`/lit-plan`과 `/start-work`**는 큰 변경에 맞습니다. 계획을 읽고 승인해야 `/start-work`가 실행합니다.
  그다음에는 자리를 비워도 됩니다. 턴이 끝날 때마다 LitGrok이 계획을 보고, 열린 행이 있으면 Grok이 계속 일하게 합니다.
  모든 행에 체크가 있고 계획의 `## Done when` 확인이 통과하면 실행이 스스로 닫히고, Grok이 한 줄로 알려 줍니다.
  기본 실행은 아무것도 묻지 않습니다. 스냅샷을 먼저 저장하고 로컬 호출을 모두 실행하며, [아래에 적은 몇 가지](#계획-실행-묻지-않는-실행과-묻는-실행)만 거절합니다.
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
- **`lit now`**는 화면으로 돌아왔을 때나 쉬었다 왔을 때 이것 하나만 기억하면 되는 말입니다. `lit adhd`도 같은 말이고, `lit 지금`,
  `lit 현황`, `lit 어디까지`, `lit rewind`도 같습니다. 이 세션에서 하던 일이 있으면 스물다섯 줄 안팎으로 답합니다. 어디까지 왔는지
  한 문장, 단계마다 한 줄(센 것이 있을 때만 막대), 지금 하고 있는 일, 그리고 내가 입력할 말이나 "없어요, 기다리면 됩니다"입니다. 남은
  시간은 실제로 잰 것이 있을 때만 적습니다. 새 세션이면 이 저장소의 최근 에이전트 세션을 모두 읽고 여섯 줄 안팎의 카드를 보여
  줍니다. 지난번에 본 뒤 무엇이 끝났고 무엇이 나를 기다리는지, 지금 할 일 하나와 정확히 입력할 말, 그 이유, 다음에 기다리는 일, 몇 개
  세션을 읽었는지가 담깁니다. 끝났다는 판단은 기록이 증명할 때만 합니다(체크된 계획, 커밋). 세션이 스스로 끝났다고 한 말은 세지
  않고, push나 배포는 나에게 묻는 질문으로만 나옵니다. 권하는 일이 마음에 들면 `go`를 입력하면 됩니다.
  `lit now`는 아무것도 바꾸지 않고, `yes`를 기다리는 질문에 대신 답하지 않으며, 하던 일은 답한 뒤 이어집니다. "현재 상황은?",
  "내가 뭐하면 돼?"처럼 그 질문만 보내도 됩니다. Grok Build에서는 프롬프트 훅이 모델에 글을 보탤 수 없어서 규칙 파일과 스킬 설명이 이
  역할을 하고, 판단은 Grok이 합니다. 알아듣지 못하면 `lit now`를 입력하세요. 뒤에 할 일을 적으면(`lit now 로그인 버그 고쳐줘`) 평소의
  `lit` 작업입니다.
- **보드**는 어느 세션에서든 한 마디면 열립니다. `lit now 자세히`라고 하면 끝남·진행 중·나를 기다림·남음 개수, 계획마다 진행 막대가
  붙은 마일스톤, 세션별 카드가 나옵니다. `--here`, `--since 7d`, `--max 5`를 붙이면 범위를 좁힌 카드가 나옵니다.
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

### 계획 실행: 묻지 않는 실행과 묻는 실행

계획 실행은 `lit-plan`의 승인 질문에 `yes`, `yes goal`, `go`라고 답하거나 `start-work`를 입력하면 시작됩니다. 실행 상태는 `.grok/litgrok/start-work/run.json`에 있습니다. 기본 실행은 아무것도 묻지 않습니다.

- **되돌릴 지점.** 첫 단계 전에 LitGrok이 프로젝트를 비공개 저장소 `.grok/litgrok/start-work/snapshots.git`에 기록합니다. 사용자의 Git은 건드리지 않습니다. `.env`와 키 파일, `node_modules`, 5MB가 넘는 파일, 자기 git 저장소를 가진 폴더는 뺍니다. 500MB 또는 파일 5만 개를 넘는 프로젝트에서는 나머지가 한도에 들어갈 때까지 가장 큰 폴더를 빼고(시작 안내와 마지막 보고에 이름을 적으며, 그 안의 변경이나 삭제는 되돌릴 수 없고 실행이 통째로 지우는 것도 거절합니다), 최근 다섯 번의 실행을 남깁니다. `litgrok start-work restore <run id>`는 파일을 그때 모습으로 되돌리되 아무것도 지우지 않으며, 덮어쓰거나 거두는 것은 먼저 `.grok/litgrok/restored-over/<run id>-<time>/`로 같은 이름으로 옮깁니다. `--exact`는 그 뒤에 생긴 파일도 그 폴더로 옮깁니다. 마지막 보고가 실행 id가 든 그 줄을 출력합니다.
- **실행하는 것과 거절하는 것.** 로컬 호출은 모두 실행합니다. 보류하지 않고 거절하는 것은 push, 태그, 배포, 버전 올리기, 릴리스, 계획의 `Run charter:` 줄에 없는 커밋, git 기록을 지우는 호출, 비밀과 설정과 실제 홈 폴더, `.git`이나 실행 상태나 프로젝트 밖에 쓰기(계획의 `Scope roots:` 줄은 이름을 댄 동작에 한해 폴더 하나를 엽니다), 내려받은 것을 바로 셸로 넘기기, `sudo`입니다. 자격 증명을 출력하는 명령은 두 모드 모두에서 거절합니다. 거절한 일은 `run.json`(`skippedSteps`)과 마지막 보고 한 번에 적힙니다. 이름을 댄 값들로 도는 루프나 작은 Python/sed/awk 편집은 데이터와 주석을 빼고 평범하게 읽은 뒤 판단합니다(루프 값마다 한 형태씩, 모든 형태가 통과해야 합니다). 읽기 전용 편집은 그 파일들을 읽는 형태로 판단합니다. 이번 실행이 쓴 스크립트는 그 스크립트가 시작하는 프로그램들로 판단합니다. 시작 하나하나를 셸 명령으로 읽어 직접 입력한 것처럼 판단하고, 정해진 한도 안에서 스크립트가 시작하는 스크립트까지 따라갑니다. 읽을 수 없는 시작은 그대로 거절합니다. ask 모드에서는 그런 스크립트도 여전히 `[X]`로 보류됩니다.
- **끝나는 방식.** 모든 행에 체크가 들어가고 계획의 `## Done when` 확인이 통과하면 실행이 스스로 닫히고 Grok이 한 줄로 알립니다. 사용자가 풀 수 있는 행에는 들여쓴 `BLOCKED:` 줄을, 아무도 할 수 없는 행에는 `IMPOSSIBLE:`을 답니다. LitGrok이 돌릴 수 없는 확인 명령은 모델에게 한 번 넘기고, 그다음에는 돌리지 않았다고 밝히며 실행을 닫습니다.
- **묻는 실행.** `litgrok start-work autonomy ask`(또는 `litgrok config autonomy ask`)는 그 단계들을 보류하고 턴이 끝날 때 목록 하나를 보여 줍니다. `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause`, `lit resume`을 입력해 답합니다. `zero-touch`로 바꾸면 기본으로 돌아갑니다. Git이 없는 폴더나 스냅샷을 만들 수 없는 경우도 ask 모드로 실행되며 한 번 알려 줍니다. `litgrok start-work autonomy`만 쓰면 현재 모드를 출력합니다.
- **멈추기, 취소하기, 지켜보기.** 프롬프트 전체가 `pause`, `stop here`, `잠깐`, `멈춰`이면 두 모드 모두에서 실행이 멈추고, `lit resume`이나 `start-work` 입력으로 이어 갑니다. `lit cancel`은 어느 세션에서든 프로젝트의 실행을 끝냅니다. 다른 세션은 실행 중인 실행을 읽을 수만 있고 바꿀 수는 없습니다. `lit check-back`은 모델 턴을 시작하지 않고 실행이 어디쯤인지 알려 줍니다.
- **압축 뒤.** Grok Build 훅은 `/compact`를 시작하거나 프롬프트를 대신 입력할 수 없습니다. 자동 핸드오프가 켜져 있으면 모델이 핸드오프와 현재 행을 저장하고, 압축 뒤 첫 턴 끝에서 실행이 이어집니다. idle 세션에서 `/compact`를 직접 실행했다면 `continue`를 입력하세요.

### `lit` 프롬프트의 스킬과 도우미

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

### 프로젝트 훅

훅 등록 열세 개는 [`hooks/hooks.json`](../hooks/hooks.json)에 있습니다. 선택 기능인 상태 행을 최신으로 유지하며, 결과물에 들어갈 문장은 쓰기 전에 미리 검사합니다. 이벤트가 일어난 순서도 함께 기록합니다. 다른 프로젝트 훅처럼 신뢰한 Git 루트에서만 동작합니다([빠른 시작](#첫-세션) 참고).

### 활성화된 응답의 첫 줄

`/litwork`를 비롯한 몇몇 LitGrok 스킬은 활성화된 응답은 다른 말보다 이 한 줄로 먼저 시작하라고 모델에 요청합니다. `/litwork`라면 이런 줄입니다.

🔥 **LIT IGNITED · litwork** 🔥

이 줄이 보이면 작업이 시작된 것입니다. 모델에게 건네는 요청이니, 결과를 믿기 전에 직접 확인해 보세요.

## 화면에 나오는 모습

아래 그림은 LitGrok이 터미널에 출력하는 내용입니다. 설치하기 전에 미리 볼 수 있도록 실었습니다. 그림마다 LitGrok의 설치 프로그램, SessionStart 훅, 프롬프트 훅, 상태 행 명령이 실제로 출력한 내용을 캡처했고, 빈 데모 프로젝트와 임시 홈 폴더에서 실행했습니다. 홈 폴더 경로만 `~`로 줄였습니다. 그림은 carbon.now.sh처럼 민트에서 하늘색으로 번지는 배경 위에 어두운 터미널 카드로 그렸고, 밝은 페이지와 어두운 페이지에서 똑같이 보입니다. 실제 터미널에서는 글꼴과 색이 다르게 보일 수 있습니다. 그림 속 버전 번호, 파일 개수, 걸린 시간은 캡처한 실행의 값입니다.

설치 프로그램은 LIT 마크와 패키지 버전을 먼저 보여 준 뒤, 파일이 들어갈 위치와 개수를 알려 줍니다. Scope는 파일이 들어갈 폴더입니다. 여기서는 데모 프로젝트의 `.grok` 폴더이고, `--user`를 붙이면 홈 폴더가 됩니다. Payload는 파일 개수이고, 모두 원본과 바이트가 같은 복사본입니다. MODEL ROUTE 카드는 모델을 계속 Grok Build가 고른다고 알려 줍니다. 그래서 설치 프로그램은 모델을 묻지 않고 모델 키도 쓰지 않습니다. 마크는 이제 LitGrok의 라일락에서 보라로 이어지는 색을 입힌 신스웨이브 LIT 장면이고, 터미널 폭에 맞춰 크기가 바뀝니다. `uninstall`과 `--help`도 이 마크로 시작합니다. 터미널이 좁거나 블록 글자를 그릴 수 없을 때, 출력이 파이프나 로그로 갈 때는 `LIT · grok build` 한 줄만 나옵니다.

<p align="center"><img src="./assets/screens/install-plan-dark.webp" width="960" alt="demo — litgrok install이라는 제목의 터미널 카드. ~/demo $ litgrok install --yes 다음에 신스웨이브 LIT 마크가 있습니다. 라일락에서 보라로 이어지는 글자 LIT 뒤로 반쯤 잠긴 주황·분홍 해와 분홍 격자, 그 밑에 litgrok · Grok Build skills, project rules, and hooks 줄이 있습니다. 이어서 INSTALL 아래에 01 · Scope project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope)와 02 · Payload 408 files · byte-identical copies only, whole packaged .grok tree, byte-identical copies only가 나옵니다. 그다음 MODEL ROUTE 아래에 Model selection: host-owned와 Grok Build owns model and effort; the installer writes no model keys가 있습니다." /></p>

*설치 프로그램에서 캡처*

`--dry-run`을 붙이면 같은 계획 뒤에 DRY RUN — no files written 줄이 나오고, 이어서 복사할 파일이 한 줄에 하나씩 나옵니다. 그림은 그중 처음 세 줄까지만 보여 주며, 전체 줄 수는 직접 실행했을 때 Payload 줄에 나옵니다. [안전하게 설치하고 지우기](#안전하게-설치하고-지우기)에 적힌 다른 미리보기 경우도 같은 형태로 출력하며, no files written 줄에 그 이유가 적힙니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-dry-run-dark.webp" /><img src="./assets/screens/install-dry-run-light.webp" width="960" alt="demo — litgrok install --dry-run이라는 제목의 터미널 카드. INSTALL 아래에 01 · Scope project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope), 02 · Payload 408 files · byte-identical copies only, whole packaged .grok tree, byte-identical copies only가 있고, MODEL ROUTE 아래에 Model selection: host-owned와 Grok Build owns model and effort; the installer writes no model keys가 있습니다. 이어서 DRY RUN — no files written 줄과 would install /private/tmp/lgpics-inst/home/demo/.grok/.cursor-plugin/plugin.json, would install /private/tmp/lgpics-inst/home/demo/.grok/agents/litgrok-executor.md, would install /private/tmp/lgpics-inst/home/demo/.grok/agents/litgrok-korean-prose-editor.md 세 줄이 나옵니다." /></picture></p>

*`--dry-run` 설치에서 캡처*

실제 설치는 네 단계를 차례로 거칩니다. Payload는 파일 수를 세고, Safety는 설치 경로가 비어 있는지 확인하고, Ownership은 파일마다 디스크에 이미 있는 것과 견주고(새 프로젝트에는 아무것도 없어서 충돌이 없습니다), Write는 파일을 복사합니다. 터미널에서는 네 단계가 카드 하나에 모여 있다가 끝나면 한 줄로 접히고, 마지막 카드가 LitGrok이 설치됐다고 알리며 사용자가 챙길 일을 적습니다. 프로젝트 훅은 신뢰한 Git 루트에서만 돌기 때문에 `/hooks-trust`를 안내하고, 설치 프로그램이 `git init`을 실행하거나 신뢰 설정을 바꾸지 않는다고 적습니다. 마지막 줄은 Grok Build를 다시 시작하라는 안내입니다. 거절한 파일이 있으면 단계 카드가 화면에 남고, 거절한 경로를 모두 그대로 출력한 뒤, 멈춘 단계와 이유를 적은 빨간 카드로 끝납니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-done-dark.webp" /><img src="./assets/screens/install-done-light.webp" width="960" alt="demo — litgrok install이라는 제목의 터미널 카드. 흐린 한 줄에 Installs into ~/demo/.grok, project scope (--user for user scope). 408 files, byte-identical copies.가 있습니다. 체크 줄은 Install steps 4 of 4 checked입니다. 그 아래 카드 제목은 LitGrok is installed입니다. Installed에는 Scope ~/demo/.grok (project scope; use --user for user scope)와 Files 408 written · 0 already-current · 0 owned, Settings에는 Model route host-owned; the installer writes no model keys와 host limit — Grok Build owns session selection; no model keys are written, Next에는 project hooks require trust from a Git project root, Installer never runs git init or changes trust, restart Grok Build가 있습니다." /></picture></p>

*설치 프로그램에서 캡처*

`--user` 설치는 먼저 한 가지를 묻습니다. LitGrok의 짧은 기본 약속을 사용자 규칙에 넣어도 되는지입니다. 질문은 카드로 나옵니다. `y`나 `n`을 누르면 바로 답이 되고, 화살표나 Tab으로 두 버튼 사이를 옮기며, Enter는 채워진 버튼을 고릅니다. 처음에는 No가 채워져 있습니다. Esc는 답이 되지 않고, Ctrl+C는 아무것도 쓰지 않고 끝냅니다. 답하면 카드는 한 줄로 접힙니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-card-dark.webp" /><img src="./assets/screens/install-card-light.webp" width="960" alt="demo — litgrok install --user라는 제목의 터미널 카드. 흐린 한 줄에 Installs into ~/.grok, user scope (--project for project scope). 408 files, byte-identical copies.가 있습니다. 그 아래 카드는 LIT 1/1 배지와 Ground rules [y/N] 제목이 있고, 본문은 Adds a short LitGrok section to your user rule, ~/.grok/rules/00-litgrok.md; No leaves it out, and later installs stop asking (litgrok ground on adds it). 입니다. 버튼은 Yes와 No (default)입니다. Agent? See npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --agent. 줄과 y / n answer, Enter = No, Ctrl+C stop 안내가 있습니다." /></picture></p>

*`--user` 설치에서 캡처*

카드는 터미널 앞에 사람이 있을 때만 나옵니다. `--yes`, `CI`, 미리 정한 `LITGROK_GROUND`, 파이프, `TERM=dumb`, 40열이나 12행보다 작은 창에서는 예전처럼 INSTALL STEPS와 INSTALL RECEIPT 줄을 출력하고 `Status: Ready`로 끝나므로, 스크립트와 에이전트가 읽는 내용은 그대로입니다. UTF-8이 아닌 터미널에는 같은 카드를 ASCII로 그립니다. 배지와 채워진 버튼의 끝은 상태 행과 [같은 규칙](#상태-행-켜기-선택)으로 둥글거나 네모입니다.

신뢰한 프로젝트에서 세션이 시작되면 SessionStart 훅이 LIT 마크와 페이로드가 있다는 한 줄을 출력합니다. Grok Build는 이 훅이 출력한 내용을 무시하므로 세션 화면에서 기다리지 마세요. 훅이 로드됐는지는 `/hooks`에서 확인하고, 보이지 않으면 [훅이 보이지 않을 때](#훅이-보이지-않을-때)를 보세요. 아래 그림은 훅이 직접 출력한 내용입니다. 이 훅은 일반 문자만 출력하므로 마크에 색이 없습니다. 색이 있는 마크는 위의 설치 프로그램 배너입니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/session-start-dark.webp" /><img src="./assets/screens/session-start-light.webp" width="960" alt="demo — SessionStart hook이라는 제목의 터미널 카드. 작은 신스웨이브 LIT 노을 마크와 그 아래의 LitGrok payload present: skills, project rules, hooks, and the npx installer. 줄입니다." /></picture></p>

*SessionStart 훅에서 캡처*

선택 기능인 [상태 행](#상태-행-켜기-선택)은 Grok이 화면 맨 아래에 계속 띄워 두는 카드입니다. 프롬프트가 LitGrok 스킬을 부르기 전에는 네 줄입니다. 윗변에 불꽃 알약 `🔥 LIT`과 상태가, 안쪽에 턴이 도는지와 작은 해, 그 아래 바다가, 아랫변에 컨텍스트 게이지, 추론 강도가 붙은 모델, 세션 비용, Git 브랜치가 있습니다. 프롬프트가 스킬을 시작하면(여기서는 `/litwork`) 다섯 줄로 커집니다. 윗변에는 스킬 이름과 턴이 돈 시간, 지금까지의 도구 호출 수, 아직 도는 하위 에이전트 수가 붙고 오른쪽 끝에 지금 단계가 상태로 나옵니다. 안쪽의 단계 지도는 plan을 지나 work가 진행 중이고 계획의 작업 일곱 개 중 세 개가 체크됐음을, 오른쪽은 12초째 돌고 있는 셸 명령을 보여 줍니다. 다음 줄에는 작업 게이지와 다음에 할 작업, 그다음 줄에는 알약 모양의 스킬 이름과 마지막 테스트 결과가 있습니다. 해와 별, 바다는 이 글자들이 쓰지 않는 칸에 있습니다. 창에는 두 상태가 모두 들어 있습니다. 프롬프트 훅에 평범한 질문을 먼저 보내고, 이어서 작업 일곱 개짜리 계획을 저장하고 끝난 `/lit-plan` 턴, 마지막으로 `/litwork` 프롬프트를 보냈습니다. LitGrok의 도구 훅과 하위 에이전트 훅이 도구 호출 세 번(그중 하나는 테스트 세 개가 통과한 실제 `node --test` 실행)과 하위 에이전트 둘(그중 하나는 끝남)을 기록했고, 셸 명령이 시작되고 12초 뒤에 상태 행 명령이 답한 결과입니다. 모델 이름, 추론 강도, 42%, 2m 창 크기, 비용, 브랜치, 1m42s 턴 시간은 입력으로 넣은 예시 값입니다. 실제 값은 Grok이 넘겨주기 때문입니다. Bash 앞의 스피너는 화면을 다시 그릴 때마다 돌아가고, 노을도 그때 한 단계씩 움직입니다. 훅을 설치된 사본으로 실행해서 마크에 버전이 보입니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/status-row-dark.webp" /><img src="./assets/screens/status-row-light.webp" width="960" alt="demo — grok status line이라는 제목의 터미널 카드. 위에는 작업 흐름 밖의 ready 카드가 네 줄로 있습니다. 윗변에 파랑에서 분홍으로 이어지는 Tokyo Night 그라디언트 알약 🔥 LIT · ready, 오른쪽 끝에 IDLE이 있고, 안쪽에는 ● ready, 아랫변에는 ctx 42%, 2m · Grok 4.5 [high] · git main이 있습니다. 아래에는 다섯 줄짜리 litwork 카드가 있습니다. 윗변은 같은 알약과 litwork 5s, 1 tool, WORK입니다. 단계 지도에는 work 1/3이 켜져 있고, task 1/3 옆에 next ▸ 2. Fix the misspelling in notes.txt.가 있으며 Bash · 0:05가 보입니다. 아랫변은 ctx 42%, 2m, Grok 4.5 [high], $0.42, git main입니다. 두 카드 모두 청록·파랑·보라로 반쯤 잠긴 해가 있습니다." /></picture></p>

*프롬프트 훅, 도구 훅, 하위 에이전트 훅과 상태 행 명령에서 캡처*

## 더 많은 화면

LitGrok만으로는 슬라이드, 보고서, 그림을 만들지 않습니다. LitGrok이 바꾸는 것은 작업이 이어지는 동안 Grok Build 세션이 보여 주는 화면과,
쉬다가 돌아왔을 때 마주하는 것입니다. 아래 그림은 모두 LitGrok 자체 코드(설치 프로그램, 상태줄, 훅, lit-adhd 수집기)가 실제로 낸
출력이며, 임시 프로젝트에서 캡처했습니다.

### 설치하고, 무엇을 했는지 보기

`litgrok install`은 노을빛 마크로 시작해 `--user` 설치일 때 질문 하나를 합니다. 사용자 규칙에 짧은 기본 약속 절을 넣을지 묻습니다.
프로젝트 설치는 이 질문을 건너뜁니다. 끝나면
단계가 한 줄로 접히고, 마무리 카드에 쓴 것, Grok Build가 맡는 설정(모델 경로, 모델 선택기, 출력 스타일), 사용자에게 남은 일(프로젝트 훅
신뢰와 재시작)이 나옵니다. 그 카드 뒤에는 아직 없는 [확장](#확장-스킬)을 설치할지 `[y/N]`으로 한 번 묻습니다.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/install-banner.webp" width="820" alt="터미널에서 실행한 litgrok install: 줄무늬 노을 위의 픽셀 LIT 마크, 현재 버전과 Grok Build skills, project rules, hooks가 적힌 litgrok 줄, Installs into ~/.grok, user scope, byte-identical copies 안내, 그리고 LIT 1/1 Ground rules 카드에 Yes 버튼과 No (default) 버튼, 키 안내 y / n answer, arrows switch, Enter = No." /><br /><b>litgrok install</b> · 첫 질문</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/install-done.webp" width="820" alt="마무리 카드: LitGrok 설치 완료. Installed: scope ~/.grok, files written, status line configured, ground rules in your user rule. Settings: model route host-owned, model picker and output styles left to Grok Build. Next: project hooks require trust from a Git project root; restart Grok Build." /><br /><b>litgrok install</b> · 설치 결과</td></tr>
</table>

### 일하는 모습 지켜보기

상태줄은 프롬프트 아래에 놓이는 테두리 카드입니다. 단계 지도(plan, work, review, done), 다음 작업 이름이 보이는 작업 게이지, 스킬과
테스트, 돌고 있는 에이전트 수, 지금 실행 중인 도구가 나오고, 아래 테두리에는 컨텍스트, 모델, 브랜치가 있습니다. 빈자리의 노을은
상태에 따라 바뀝니다. 사용자를 기다릴 때는 금색이고, 쉴 때는 어두워집니다.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-working.webp" width="820" alt="LitGrok 상태 카드. 윗변에 설치된 버전이 적힌 LIT 알약과 litwork 5s, 오른쪽에 WORK. 단계 지도에서 work 1/3이 켜져 있고, task 1/3 게이지 옆에 다음 작업 2. Fix the quoted-field reader, 그 아래 스킬 litwork, 5초째 실행 중인 Bash. 아랫변에는 context 42%, 2m, Grok 4.5 [high], $0.42, 브랜치 main. 오른쪽에는 별과 함께 반쯤 잠긴 줄무늬 해가 있다." /><br /><b>상태줄</b> · 작업이 진행 중일 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-your-turn.webp" width="820" alt="같은 카드의 윗변에 YOUR TURN과 question, 3초째 실행 중인 Ask, 단계 지도의 work 3/7, 다음 작업 4. Document the flag. 테두리와 해가 금색이다." /><br /><b>상태줄</b> · 질문이 사용자를 기다릴 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-handoff.webp" width="820" alt="같은 카드의 윗변과 스킬 줄에 경고 context 54% at or above 50%, 아랫변에 handoff@50%." /><br /><b>상태줄</b> · 컨텍스트가 핸드오프 지점을 넘었을 때</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-done.webp" width="820" alt="끝난 review-work의 카드. 단계 지도에서 review와 done에 체크가 있고, task 7/7 게이지가 가득 찼으며, 리뷰 레인 behavior, test, safety, integration, documentation, regression, 윗변에 별이 있는 DONE, 오른쪽 초록 테두리가 보인다." /><br /><b>상태줄</b> · 끝났을 때</td></tr>
</table>

### 목표로 시작해 목록으로 끝내기

`lit loop`와 할 일을 입력하세요. 테스트 명령이 있는 프로젝트라면 LitGrok이 목표 질문 하나를 기록합니다. 테스트가 통과하고 할 일이
끝났다는 목표입니다. Grok Build는 프롬프트 훅이 출력한 글을 버리므로, 질문은 첫 도구 호출에 실려 가고 Grok이 사용자에게 보여 줍니다.
`yes`라고 답하면 목표가 켜집니다.

계획한 실행(`lit plan` 다음 `yes`) 동안 Grok은 아무것도 묻지 않고 계속 일합니다. 첫 단계 전에 LitGrok이 프로젝트의 스냅샷을
`.grok/litgrok/` 아래 비공개 폴더에 저장합니다. 그다음에는 로컬 호출이 모두 실행됩니다. 거절하는 것은 몇 가지뿐입니다.
푸시, 태그, 배포, 버전 올리기, 계획에 이름이 없는 커밋, git 기록을 지우는 호출, 비밀과 설정, `.git`이나 프로젝트 밖에 쓰기,
내려받은 것을 바로 셸로 넘기기, `sudo`입니다. 거절한 일은 마지막 보고 한 번에 적히고, 실행을 되돌리는 줄도 함께 나옵니다.
`litgrok start-work restore <run id>`는 실행이 시작될 때의 모습으로 파일을 되돌리고 아무것도 지우지 않으며, 덮어쓰거나
거두는 것은 먼저 `.grok/litgrok/restored-over/<run id>-<time>/`로 옮깁니다. `--exact`를 붙이면 그 뒤에 생긴 파일도 그 폴더로
옮깁니다. 스냅샷에서는 `.env`와 키 파일, `node_modules`, 5MB가 넘는 파일, 자기 git 저장소를 가진 폴더가 빠지고, 한도를 넘는
프로젝트에서는 스냅샷을 건너뛰는 대신 가장 큰 폴더를 빼며 시작 안내와 마지막 보고에 그 이름을 적습니다. 최근 다섯 번의 실행을 남깁니다. 모든 행에 체크가 들어가고 계획의 자체 확인이 통과하면 실행이 스스로 닫힙니다.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/end-report.webp" width="820" alt="start-work 실행의 마지막 보고. plans/p.md가 스스로 끝났고 답을 기다리는 것은 없다. 네 줄 가운데 셋이 끝남: 실패하는 테스트 쓰기, 따옴표 필드 읽기 고치기, 전체 테스트 돌리기. 막힌 줄: 새 버전 배포는 사용자가 해야 한다. 건너뛴 명령: git push origin main, npm publish --access public. 마지막 줄은 프로젝트를 되돌리는 litgrok start-work restore 명령이고, --exact를 붙이면 그 뒤에 생긴 파일도 지운다." /><br /><b>start-work</b> · 묻지 않고 끝낸 실행의 보고</td></tr>
</table>

대신 묻는 실행을 쓰려면 `litgrok start-work autonomy ask`(또는 `litgrok config autonomy ask`)를 실행하세요. `zero-touch`로 바꾸면 기본으로
돌아갑니다. Git이 없는 폴더나 스냅샷을 만들 수 없는 경우도 ask 모드로 실행되고, 그렇다고 한 번 알려 줍니다. ask 모드에서는
이런 단계를 보류했다가, 단계를 하나씩 풀어 쓴 목록과 정리하는 데 필요한 몇 가지 답을 아래처럼 한 번에 보여 줍니다.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/goal-question.webp" width="820" alt="lit loop make the CSV parser keep commas inside quoted fields를 입력한 뒤: Set goal for this lit-loop: /goal npm test exits 0 and this is done: make the CSV parser keep commas inside quoted fields (yes / no). yes는 목표를 켜고 붙여 넣을 /goal 줄을 주며, no는 목표 없이 계속 일합니다." /><br /><b>lit loop</b> · 목표 질문<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/inbox.webp" width="820" alt="실행 끝 목록: 계획이 사용자를 기다립니다. 기다리는 행 4(Bump, tag and publish; BLOCKED: the bump, tag, publish and push wait for the user), 최신순 보류 단계 네 개 git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch. 답하면 보류된 순서대로 실행됩니다. 답은 lit approve x, lit deny, lit clear, lit skip-row, lit pause 중 하나입니다." /><br /><b>start-work</b> · ask 모드 실행의 목록</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/done.webp" width="820" alt="계획이 끝났습니다. 모든 행에 체크가 들어갔고 node ok.mjs가 통과했습니다. 사용자의 마지막 답 lit deny가 보류된 단계 4개를 정리했고, 아무것도 실행되지 않았으며 그 정확한 명령들은 이 실행에서 계속 거부됩니다." /><br /><b>start-work</b> · 실행이 스스로 닫힘</td></tr>
</table>

### 쉬었다 돌아온 뒤

`lit now`를 입력하세요. 새 세션에서는 세션, 계획, Git을 읽고 몇 줄로 답합니다. 마지막으로 본 뒤 달라진 것, 지금 할 한 가지, 입력할 것,
그 이유입니다. Grok이 나에게 답하는 언어로 나오고, `--en`이나 `in English`를 붙이면 영어로 답합니다.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/adhd-verdict-ko.webp" width="820" alt="lit adhd: 처음 봄, 비교할 기준 없음. 지금 할 일: proj에서 질문에 답하기, Which window should I start with? 입력: 없음, proj에서 직접 답하기. 이유: 그 세션이 네 답을 기다림. 안 하면: 그 세션이 계속 기다림. 읽음 2/2 세션." /><br /><b>lit now</b> · 판정 카드<br /><code>lit adhd</code>(<code>lit now</code>와 같은 말)</td></tr>
</table>

## 움직임으로 보기

이 영상은 22초 동안 불씨 하나를 따라갑니다. LIT 마크의 연두색 점이 한 줄을 입력하면 마크에 불을 붙이고, 계획·구현·검증·인계를 차례로 지나 상태 행을 밝힌 뒤, 인수인계 카드에 실려 새 터미널로 넘어가서 다시 마크에 불을 붙입니다.

<p align="center"><a href="./assets/promo/promo-ko.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/promo/promo-ko-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./assets/promo/promo-ko-preview.webp" /><img src="./assets/promo/promo-ko-preview.webp" width="880" alt="LitGrok 홍보 영상. 어둠 속에 숯색 블록 LIT 마크가 놓여 있고 연두색 점 하나만 빛납니다. litwork 명령 한 줄을 입력하면 마크에 불이 붙고 LIT IGNITED 줄이 나옵니다. 마크는 구석으로 작아지고, 그 점이 레일을 따라 계획, 구현, 검증, 인계라는 글자 위를 지나갑니다. 상태 행이 LIT에서 LIT IGNITED와 litwork로 바뀝니다. Built, Checked, Remains가 적힌 카드가 작업을 새 터미널로 넘기고, 새 터미널이 Pick up where we left off.를 입력합니다. 점은 돌아와 마크를 다시 밝히고, 옆에 Keep the work lit.와 Grok Build용, 설치 명령이 나옵니다." /></picture></a></p>

영상은 LitGrok의 모션 스킬로 만들고 글꼴은 Pretendard를 썼습니다. 터미널과 상태 행에 나오는 글자는 LitGrok이 실제로 출력하는 문자열입니다. 예시 프롬프트, 카드의 항목, 새 터미널의 문장은 보여 주기 위해 그린 것이고, 불꽃은 그려 넣은 도형입니다. 녹화한 Grok 세션은 들어 있지 않습니다. 시스템에서 동작 줄이기를 켜 두었다면 정지 프레임이 보입니다. 자동으로 만든 배경 음악까지 들으려면 [MP4로 보기](./assets/promo/promo-ko.mp4)를 누르세요.

커버는 LITFAMILY 글자 아래에 노을빛으로 그린 LitGrok의 상태줄을 보여 줍니다. 커버의 모션은 LitFamily 모션 스킬로 만든 브랜드 연출입니다. 그려서 움직인 그림이라 실제 Grok 세션을 녹화한 장면은 들어 있지 않습니다. 시스템에서 동작 줄이기를 켜 두었다면 정지 프레임이 대신 보입니다. README 위쪽의 영상은 상태줄이 일하는 모습을 보여 줍니다. 상태줄은 LitGrok이 직접 그린 출력이고 그 주변의 Grok Build 화면은 다시 그린 것입니다.

## 설치 옵션

대부분은 [README](../README_ko-KR.md#설치)의 기본 설치로 충분합니다. 이 절에서는 다른 설치 방법, 선택 기능인 상태 행, 그리고 설치 프로그램이 파일을 쓰거나 지우기 전에 무엇을 확인하는지 다룹니다.

### 옵션

전역 `npm install -g @litfamily/litgrok`은 패키지만 내려받고 아무것도 설치하지 않습니다. postinstall이 `litgrok install` 줄을 출력하지만 기본 npm 실행은 postinstall 출력을 숨기므로(`--foreground-scripts`를 붙이면 보입니다), 위 줄은 직접 실행해야 합니다.

`npx @litfamily/litgrok@latest install`과 `npm exec --yes --package @litfamily/litgrok@latest -- litgrok install`은 같은
설치 프로그램을 시작합니다. README에는 짧은 쪽을 썼습니다. 긴 쪽은 npm이 패키지를 내려받아도 되는지 묻지 않고 바로 시작합니다.

설치 프로그램은 LitGrok의 스킬, 에이전트, 프로젝트 규칙, 훅을 `<project>/.grok/`에 복사하고 다른 곳은 건드리지
않습니다. 마지막 카드에 `LitGrok <version> is installed`(`--yes`면 `Status: Ready`)가 있어야 하고, 사용자만 할 수 있는 두 단계([빠른 시작](#첫-세션) 1단계)도
함께 나옵니다. 나중에 같은 명령을 다시 실행하면 업데이트됩니다.

| 옵션 | 하는 일 | 쓰는 때 |
| --- | --- | --- |
| `--dry-run` | 파일이 들어갈 곳을 모두 보여 주고 아무것도 쓰지 않음 | 먼저 살펴보고 싶을 때 |
| `--user` | `~/.grok/`에 설치해 어느 프로젝트에서나 스킬과 규칙이 있게 함 | 모든 프로젝트에서 쓰고 싶을 때 |
| `--user`에 붙인 `--status-line` | LIT 상태 행을 켜고, 아이콘 글꼴이 없으면 둥근 끝을 위한 작은 글꼴을 추가함 | Grok은 상태 행을 사용자 설정에서만 읽음 |
| `@latest` 자리의 `--package @litfamily/litgrok@1.1.29` | 이 릴리스로 고정 | 팀 전체가 같은 파일을 쓰게 하고 싶을 때 |

<details>
<summary>같은 패키지를 두는 곳: 이 프로젝트, 사용자 계정, Grok Bot</summary>

| 두는 곳 | 추가하는 방법 | 파일이 있는 곳 |
| --- | --- | --- |
| Grok Build, 이 프로젝트 | [설치 한 줄](#설치-옵션) | `<project>/.grok/` |
| Grok Build, 사용자 계정 | `litgrok install --user`, 상태 행까지 원하면 `--status-line` | `~/.grok/` |
| Grok Bot, Cursor를 통해 | Add Marketplace, From GitHub Repository, 그다음 Connect apps | 이 저장소의 `.cursor-plugin/plugin.json` |

</details>

### 설치가 쓰는 것과 남겨 두는 것

설치 프로그램은 패키지에서 파일을 모은 뒤, `.grok/`까지 가는 경로의 폴더가 모두 실제 폴더인지 확인하고 파일마다
`.litgrok-install-manifest.json`(지난 설치 때 남긴 해시 목록)과 대조합니다. 아직 없는 파일은 새로 쓰고, 해시가 그대로인
파일은 LitGrok이 넣은 것이므로 교체하거나 이미 최신이면 그대로 둡니다. 직접 고친 파일이 하나라도 있으면 아무것도 쓰기
전에 멈추고 그 파일 이름을 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/installer.ko.dark.png" /><img src="./assets/readme/diagrams/installer.ko.light.png" width="960" alt="litgrok install이 쓰는 것과 남겨 두는 것을 그린 흐름도. litgrok install(--dry-run이면 쓰지 않고 보여 줌)은 PAYLOAD(패키지의 .grok/에서 스킬·에이전트·규칙·훅을 찾음), SAFETY(경로의 폴더가 모두 실제 폴더인지 확인, 심볼릭 링크면 거부), OWNERSHIP(파일마다 매니페스트와 대조) 순서로 진행한다. 아직 없음이면 새로 씀, LitGrok 파일이 그대로면 교체하거나 그대로 둠, 설치 뒤에 바뀌었으면 쓰기 전에 멈춤이며 Refusing to overwrite different existing file: path를 보여 준다. 새로 쓴 파일과 교체한 파일은 WRITE, 그리고 설치 결과로 가고, Status: Ready와 함께 .litgrok-install-manifest.json이 파일마다 해시를 기록한다. 옆 카드에는 기본 위치 project/.grok/, --user면 ~/.grok/이라고 적혀 있다. Next: restart Grok Build 다음은 설치 프로그램이 남겨 두는 두 단계로, Git 루트에서 Grok Build 열기(일반 폴더라면 git init은 직접 실행)와 /hooks-trust로 훅 신뢰하기(그 전까지 프로젝트 훅은 꺼져 있음)다. 설치 프로그램은 git init도, 신뢰 변경도 하지 않는다." /></picture></p>

많이들 걸리는 곳은 마지막 두 칸입니다. 설치 프로그램은 둘 다 사용자에게 남겨 두고, 둘 다 하기 전까지 스킬과 규칙은
동작하지만 훅은 기다립니다. 두 단계는 [빠른 시작](#첫-세션) 1단계에 있습니다.

### 로컬 패키지로 써 보기

npm 레지스트리 대신 패키지 파일로 설치하려면 실제 절대 경로를 변수에 넣고 두 줄을 따로 실행하세요.

```bash
LITGROK_PACK='/absolute/path/to/the-provided-package.tgz'
npm exec --yes --package "$LITGROK_PACK" -- litgrok install
```

### 상태 행 켜기 (선택)

원하면 Grok 화면에 LitGrok 상태 행을 띄워 둘 수 있습니다. 마지막 프롬프트로 어떤 LitGrok 스킬이 시작됐는지, 어떤 모델인지, 컨텍스트를 얼마나 썼는지가 한 줄에 보입니다. 사용자 설정에 들어가는 값이라, 사용자 범위로 설치할 때 켜야 합니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --user --status-line
```

이 명령은 `~/.grok/config.toml`에 `[ui.status_line]` 항목을 넣고, 상태 행은 2초마다 새로 고쳐집니다. 파일을 바꾸기 전에는 먼저 백업하고, 직접 설정한 상태 행이 이미 있으면 파일을 그대로 둡니다. 나중에 `--user`로 제거하면 LitGrok이 넣은 값만 지우고, 사용자가 직접 고친 값은 그대로 둡니다.

Grok은 이 설정을 사용자나 관리자 설정에서만 읽고, 프로젝트나 플러그인 설정은 보지 않습니다. 그래서 프로젝트 설치로는 켤 수 없습니다([상태 행 문서](https://docs.x.ai/build/features/status-line), [설정 참조](https://docs.x.ai/build/settings/reference)).

끝났을 때 알림을 받고 싶다면 같은 명령에 `--notify`를 붙이세요. `[ui.notifications]` 표를 추가해, 턴이 끝나거나 승인이 필요하거나 실패했을 때 Grok이 직접 터미널 알림을 띄우게 합니다. 터미널을 보고 있을 때도 알림이 옵니다. Grok 기본값은 다른 창을 보고 있을 때만 알립니다. 알림 설정이 이미 있으면 LitGrok은 손대지 않고, `--user`로 제거하면 LitGrok이 넣은 표가 그대로일 때만 지웁니다.

<details>
<summary>상태 행에 보이는 내용</summary>

어두운 배경의 truecolor나 256색 터미널에서 상태 행은 테두리가 있는 카드입니다. LitGrok 스킬이 동작하지 않을 때는 네 줄이고, 윗변에 `🔥 LIT · ready`, 안쪽에 상태와 두 줄짜리 해, 바다 한 줄, 아랫변에 게이지가 붙은 `ctx 42%`, 컨텍스트 창의 크기, 추론 강도가 붙은 모델(Grok이 알려 줄 때만), 지금까지 쓴 비용, Git 브랜치가 있습니다. 윗변의 알약에는 설치된 버전이 붙고(`🔥 LIT v<version>`), 행이 좁으면 버전부터 뺍니다. 컨텍스트 게이지는 70%까지 주황이고 70%에서 노랑, 90%에서 빨강으로 바뀝니다. Grok이 보내지 않은 값은 `?`로 표시하거나 빼 둡니다. 색이 16색 이하거나 배경이 밝거나 행이 35칸보다 좁으면 같은 내용을 `[🔥LIT vX.Y.Z] | Grok 4.5 [high] │ ctx █▎░ 42%/2m │ $0.42 │ git main` 같은 테두리 없는 한 줄로 보여 줍니다.

어떤 이름이 뜰지는 가장 최근 프롬프트가 정합니다. 프롬프트에서 `lit-scientific-visualization`, `lit-handoff`, `lit-brainstorm`, `lit-adhd`, `lit-rewind`, `autoconference`, `autoresearch`, `lit-plan`, `litwork`, `review-work` 가운데 가장 먼저 나오는 이름이 표시되고, `lit`만 쓰면 `litwork`로 보입니다. `lit-adhd` 스킬은 `lit-now`로 보입니다. 인라인 코드나 코드 블록 안에 든 이름은 세지 않으니, 코드 조각을 붙여 넣어도 표시는 바뀌지 않습니다.

프롬프트가 스킬을 시작하면 상태 행이 LIT 카드로 커집니다. 카드는 언제나 Grok이 보여 주는 다섯 줄을 다 쓰므로 작업 중에 높이가 들썩이지 않습니다. 윗변은 `🔥 LIT · litwork 1m42s`이고, 오른쪽에 도구 호출 수와 아직 도는 하위 에이전트 수, 상태가 옵니다. 턴이 도는 중이면 지금 단계(`WORK ●`), 끝나면 20초 동안 초록 `DONE ✓`, Grok이 사용자를 기다리면 이유가 붙은 `YOUR TURN`, 실패한 턴 뒤에는 `ERROR ✗`, 그 밖에는 `IDLE ○`입니다. 테두리 색도 같은 뜻입니다. 일할 때는 분홍에서 보라를 거쳐 LitGrok의 불꽃 주황(`#FF6337`)으로, 사용자 차례면 호박색, 오류면 빨강, 끝나면 초록이고, 쉴 때는 옅어집니다. 안쪽에는 실행 중인 도구가 붙은 단계 지도, 다음 작업이 붙은 작업 게이지, 알약 모양의 스킬 이름과 마지막 테스트 결과, 경고, 같은 작업 폴더의 다른 세션이 나옵니다. 색이 16색 이하거나 없으면 카드는 왼쪽에 막대가 붙은 테두리 없는 네 줄이고 칩은 저마다 한 가지 색입니다. 256색 터미널은 테두리 있는 카드를 그대로 씁니다. Grok Build 1.0.13의 상태 행에서 truecolor, 굵은 글씨, emoji가 모두 제대로 보였습니다.

끝 모양은 어디서나 하나입니다. 상태 행의 알약과 게이지, 설치 프로그램의 배지와 버튼이 모두 둥글거나 모두 네모이고, 섞이지 않습니다. 둥근 끝이 기본이며, 고르는 옵션은 없습니다. `LITGROK_HUD_GLYPHS=square`(또는 `basic`, `ascii`)는 그 환경에서만 네모로, `round`(작은 아이콘까지 더하려면 `nerd`)는 둥글게 정하고, `auto`는 터미널에 맡깁니다. 전에 `--glyphs`로 저장한 선택은 auto로 읽습니다. auto일 때는 둥근 끝을 스스로 그리는 Windows Terminal, VS Code 터미널, WezTerm, Ghostty, kitty에서는 둥글고, 이 컴퓨터의 글꼴이 화면의 글꼴이 아닌 SSH에서는 네모이며, 그 밖에는 이 컴퓨터에 Nerd Font 이름의 글꼴 파일이 있을 때 둥급니다. LitGrok은 파일 이름만 읽고, 그 답을 임시 폴더에 하루 동안 남겨 둡니다.

아이콘 글꼴을 설치하는 것만으로는 절반이고, 터미널도 그 글꼴을 써야 합니다. `litgrok install --user --status-line`은 아이콘 글꼴이 아직 없을 때 `SymbolsNerdFontMono-Regular.ttf`(기호만 담은 Nerd Font v3.5.1)와 라이선스 파일을 macOS에서는 `~/Library/Fonts`, Linux에서는 `${XDG_DATA_HOME:-~/.local/share}/fonts`에 추가합니다. SHA-256을 고정한 압축 파일 하나를 내려받거나 `LITGROK_ICON_FONT_ARCHIVE`에 적힌 사본을 읽습니다. 실패하거나 네트워크가 없어도 설치는 그대로 끝나고 나중에 `litgrok update`를 실행하라고 알려 주며, `uninstall`은 LitGrok이 추가했고 바뀌지 않은 파일만 지웁니다. 설치와 `litgrok doctor`는 `ROUND_ENDS:` 줄로 끝납니다. `shown`, `ready`, `check`, `square` 가운데 하나와 이유, 고치는 방법 하나가 나옵니다. `check`라면 `litgrok install --agent`가 보여 주는 알약을 보세요. 양쪽 끝이 둥글면 할 일이 없고, 네모 상자로 보이면 터미널 글꼴을 전체 Nerd Font로 바꾸거나 symbols 글꼴을 대체 글꼴로 정하세요. Terminal.app에는 대체 글꼴 설정이 없어서 전체 Nerd Font가 필요합니다.

높이가 낮은 터미널은 카드를 몇 줄만 보여 줍니다. Grok이 몇 줄인지 알려 주면 카드는 가운데 줄부터 빼고 테두리는 닫아 둡니다. 창이 커지면 다시 커집니다.

남는 자리는 노을이 채웁니다. 테두리 카드의 안쪽 세 줄에 반쯤 잠긴 해가 있고, 그 위로 별이, 그 마지막 줄을 따라 바깥으로 흐르는 바다가 있습니다. 모두 글자가 쓰지 않는 칸입니다. 작업 흐름 밖의 네 줄 카드에는 두 줄짜리 해가 나옵니다. Grok은 턴이 도는 동안 약 300ms마다 행을 다시 그리고, 그때마다 그 순간의 장면을 그립니다. 해 위로 빛이 일렁이고 별이 반짝이고 바다가 흐르는데, 색이나 ASCII 글자만 바뀝니다. 9초마다 별똥별도 하나 지나갑니다. 상태 행 명령은 Grok이 부를 때만 그릴 수 있어서, 매끄러운 영상이 아니라 한 단계씩 바뀌는 그림입니다. 턴 사이에는 멈춰 있고, 카드가 쉬는 상태가 되면 옅어집니다. 글자를 옮기거나 가리지 않고 카드 높이도 늘리지 않습니다. 줄이 길면 한 줄짜리 작은 해로 내려오고, 그럴 자리도 없으면 나오지 않습니다. `lit-adhd`에서는 해가 rewind 색을 띠고, `YOUR TURN`일 때는 호박색이 됩니다.

손을 봐야 할 일이 생기면 카드에 노란 경고가 붙습니다. 계획 게이트가 계획을 아직 저장하지 않은 계획 턴을 붙잡았을 때, 자동 핸드오프가 핸드오프를 요청했을 때, 컨텍스트가 핸드오프 퍼센트에 가까워졌을 때입니다. 윗변은 짧게, 스킬 줄은 `⚠ plan gate: save plans/<slug>.md`처럼 길게 알려 줍니다. 타이머는 Grok이 준 값을 쓰고, 수는 LitGrok의 세션 기록에서 셉니다. LitGrok이 읽을 수 없는 값은 짐작하지 않고 뺍니다. 화면이 좁으면 수부터 빠지고 스킬 이름, 지금 단계, 컨텍스트 게이지는 끝까지 남습니다.

그리는 방식을 바꾸는 스위치도 몇 가지 있습니다. 색을 전혀 쓰지 않으려면 Grok 실행 환경에 `NO_COLOR`(빈 값도 됩니다)나 `LITGROK_HUD_COLOR=0`을 설정하세요. 칩은 `(🔥 LIT)` 같은 괄호가 됩니다. 터미널이 색을 적게 보여 준다면 `LITGROK_HUD_COLOR=256`은 가장 가까운 256색과 네모 끝으로 같은 테두리 카드와 노을을 그리고, `LITGROK_HUD_COLOR=16`은 가장 가까운 16색을 골라 테두리 없는 줄을 그립니다. `LITGROK_HUD_MOTION=off`(또는 `subtle`)는 노을을 멈춰 세웁니다. 터미널이 `COLORFGBG`로 밝은 배경을 알려 주면 테두리 없는 줄이 나옵니다. Grok은 상태 행에 테마를 알려 주지 않으니, 밝은 테마를 쓰는데 터미널이 `COLORFGBG`를 설정하지 않으면 테두리 없는 줄을 위해 16을 고르세요. `LITGROK_HUD_GLYPHS=round`는 둥근 끝을 그리고 `LITGROK_HUD_GLYPHS=nerd`는 거기에 작은 아이콘을 더하는데 터미널에 Nerd Font가 있어야 합니다. `LITGROK_HUD_GLYPHS=basic`은 네모 끝을 쓰고, `LITGROK_HUD_GLYPHS=ascii`는 emoji나 상자 문자, 점자가 없는 글꼴을 위해 ASCII만 씁니다. `LITGROK_HUD_LINES=1`은 상태 행을 한 줄로 유지하고, 이때 활성 스킬은 `🔥 LIT IGNITED · litwork 🔥`로 보입니다.

프롬프트가 작업 흐름 스킬을 부르면 카드에 세션이 LIT 작업 흐름의 어디쯤인지 보여 주는 지도가 붙습니다. `plan ✓ ━━ work 3/7 ━━ review · ── done ·` 같은 모습에 오른쪽 끝은 `⠹ Bash · 0:31`이고, 그 아래 줄은 게이지가 붙은 `└ task 3/7`과 `next ▸ 4. README demo GIF`입니다. 테두리 없는 줄에서는 지금 단계가 `[work 3/7]`, 게이지가 `▮▮▮▯▯▯▯`이고 테스트 결과와 도구가 그 둘째 줄에 있습니다. `deep-interview`는 인터뷰 단계, `lit-plan`은 계획, `start-work`나 `litwork`, `lit`만 쓴 프롬프트는 작업, `review-work`(또는 `lit review`)는 검토 단계를 시작합니다. `lit brainstorm`, `lit ideation`, `lit idea`는 `lit-brainstorm`을 열며, 상태 줄에 이름이 나오고 단계는 그대로 둡니다. 인터뷰는 세션이 실제로 거쳤을 때만 보입니다. 이어지는 `lit`만 쓴 프롬프트는 지금 단계와 작업 수, 테스트 표시를 그대로 두고, 이름 붙은 스킬(맨 앞의 `lit plan` 포함)만 단계를 옮기며, 프롬프트 맨 앞의 `lit new`나 `lit restart`는 처음부터 다시 시작합니다. 지나온 단계는 회색에 체크 표시가 붙고, 지금 단계는 색이 찬 칸으로 보이며, 작업 단계에서는 `plans/`의 가장 최근 계획에서 체크한 작업 수를 세고, 아직 열린 첫 작업의 이름을 보여 줍니다. 열린 작업에 `BLOCKED`나 `IMPOSSIBLE` 표시가 있으면 테두리 카드에 자리가 있을 때 `18 blocked`처럼 그 수가 나옵니다. 검토 턴이 끝났을 때 그 계획의 작업이 모두 체크되어 있으면 done이 켜집니다. 턴이 도는 동안에는 지금 단계로 들어가는 레일 위를 분홍 칸 하나가 다시 그릴 때마다 한 칸씩 움직이고, 지금 실행 중인 도구와 걸린 시간이 나옵니다. 테스트 표시는 테스트 실행기를 부른 마지막 명령의 결과입니다. 통과했으면 통과한 수를, 실패했으면 실패한 수를 보여 줍니다. LitGrok은 단계 이름과 작업 수, 열린 작업의 이름, 이 결과만 남기고 프롬프트나 명령, 출력은 남기지 않습니다. 화면이 좁으면 레일부터 짧아지고, 이어서 단계 이름이 빠지며, 지금 단계는 끝까지 남습니다.

상태 행은 별도의 상태 명령으로 돌기 때문에 훅 등록은 그대로 열세 개입니다.

</details>

### Tern 사이드바에서 채팅 보기

탭마다 Grok 채팅을 하나씩 열어 두면, 멈춰서 답을 기다리는 채팅을 놓치기 쉽습니다. Tern 터미널을 쓴다면 LitGrok이 사이드바에 채팅 목록을 보여 줄 수 있습니다. 질문이 있는 채팅이 맨 위에 오고, 무엇을 묻는지와 얼마나 기다렸는지가 함께 나옵니다. 누르면 그 채팅으로 갑니다.

설치 프로그램은 이 컴퓨터에서 Tern을 찾으면 목록을 넣을지 한 번 묻습니다. Enter는 넣지 않는다는 뜻이고, LitGrok은 그 답을 기억합니다. 마음이 바뀌면 언제든 다음 명령을 쓰세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern on
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern off
```

질문이 있는 채팅 다음에는 오류로 끊긴 채팅과 끝난 채팅, 그다음에는 스킬과 단계와 계획 수가 붙은 작업 중인 채팅, 마지막에는 쉬는 채팅이 나옵니다. `91%` 같은 표시는 그 채팅의 컨텍스트가 거의 찼다는 경고입니다. LitGrok은 [상태 행](#상태-행-켜기-선택)과 [자동 핸드오프](#자동-핸드오프-자세히)가 둘 다 켜져 있을 때만 이 값을 압니다. 제목을 누르면 목록이 접힙니다. Tern 명령 팔레트의 **Next Grok chat that needs me**는 기다리는 채팅을 차례로 찾아갑니다.

목록은 LitGrok 훅이 쓰는 작은 파일로 채팅을 압니다. 그래서 훅을 [신뢰](#첫-세션)해야 합니다. tmux, screen, Zellij, herdr 안에서 연 채팅은 목록에 나오지 않습니다. 이 목록은 이 컴퓨터의 Tern에서만 나오고 휴대전화의 Tern에는 없습니다. WSL에서는 Windows용 Tern에도 목록을 넣으며, 그 뒤에 여는 WSL 탭부터 보입니다. 파일에 무엇이 들어 있고 언제 사라지는지는 [참고 문서](./reference_ko-KR.md#tern의-채팅-목록-선택)에 있습니다.

### 안전하게 설치하고 지우기

실제로 쓰기 전에 어느 경로에 파일이 들어가는지 보려면 `--dry-run`을 붙이세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run
```

설치 프로그램은 파일을 업데이트하거나 지우기 전에 자기가 설치한 파일인지부터 확인합니다. 직접 고친 파일, 다른 도구가 둔 파일, 심볼릭 링크처럼 안전하지 않은 경로가 하나라도 있으면 아무 파일도 쓰기 전에 작업 전체를 멈추고, 어떤 파일 때문인지 알려 줍니다.

어떤 때는 미리보기만 하고 끝납니다. 무엇을 할지 보여 준 뒤 `no files written`을 출력하고 멈추며, 마지막 줄은 아무것도 설치하지 않았다고 알려 줍니다. `--yes`를 붙여도 다음 경우에는 그렇습니다.

- `--dry-run`: 먼저 계획만 보겠다고 한 경우입니다.
- `--no-color`: 색 없이 미리보기만 합니다.
- 환경에 `CI`가 있는 경우입니다. CI 작업에서는 늘 미리보기로 끝납니다.

`--yes` 없이 스크립트나 파이프처럼 터미널이 연결되지 않은 곳에서 실행하거나 환경에 `NO_COLOR`(빈 값 포함)가 있으면 미리보기입니다. 스크립트에서 실제로 설치하려면 `--yes`를 붙이세요. 위 경우에 해당하지 않으면 터미널 없이도 설치가 진행되고, `NO_COLOR`는 색만 뺍니다.

제거는 설치한 방식 그대로 합니다. 프로젝트에 설치했다면 그대로, 사용자 범위에 설치했다면 `--user`를 붙여 실행하세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall --user
```

로컬 패키지로 설치했다면 같은 프로젝트에서 같은 패키지로 지웁니다.

```bash
npm exec --yes --package "$LITGROK_PACK" -- litgrok uninstall
```

사용자 범위에서 제거할 때는 먼저 `~/.grok/config.toml`을 백업한 뒤, LitGrok이 넣고 손대지 않은 상태 행 값만 지웁니다. 다른 설정은 건드리지 않습니다. 제거하면 [Tern의 채팅 목록](#tern-사이드바에서-채팅-보기)도 Tern에서 빼고 그 파일을 지웁니다. 프로젝트에서만 제거할 때 `~/.grok`에 LitGrok이 남아 있으면 목록은 그대로 둡니다. 업데이트는 `install`을 다시 실행하면 됩니다.

몇 가지는 사용자 몫으로 남겨 둡니다. 훅 신뢰, Git 루트 만들기, 로그인, 모델 선택은 모두 Grok Build에서 하는 일이라 설치 프로그램은 손대지 않고, API 키도 건드리지 않습니다. 훅 가운데 얼버무림 검사는 결과물에 모호하게 둘러대는 표현이 들어가기 전에 막아 줍니다. 다만 호스트 쪽에서 오류가 나면 막지 않고 그대로 통과시킵니다. 패키지 테스트는 배포하는 파일을 검사합니다. 지금 세션이 실제로 무엇을 불러왔는지는 저장소 루트에서 Grok Build를 열고 `/hooks`와 `grok inspect --json`으로 확인하세요. [호스트 경계와 검증](./reference_ko-KR.md#검증)

## LIT 상태 행

작업하는 동안 Grok 화면 맨 아래에 LitGrok 한 줄을 띄워 둘 수 있습니다. 대화를 거슬러 올라가지 않아도 세션이 어디까지
왔는지 보입니다. 선택 기능이고 사용자 설정에 들어가므로, 사용자 범위로 설치할 때 켭니다(`litgrok install --user --status-line`).

LitGrok 스킬을 부르는 프롬프트가 나오기 전까지는 컨텍스트 사용량, 모델과 추론 수준, 세션 비용, Git 브랜치를 담은
작고 조용한 카드로 있습니다. 프롬프트가 스킬을 시작하면(여기서는 `/litwork`) 다섯 줄짜리 LIT 카드로 커지고, 위에서
아래로 이렇게 읽습니다.

- **윗변:** 스킬 이름과 턴이 돈 시간, 지금까지의 도구 호출과 서브에이전트 수, 그리고 `WORK ●`, `DONE ✓`, `YOUR TURN`
  같은 턴 상태가 나옵니다. 아직 돌고 있는 서브에이전트는 턴이 끝난 뒤에도 수가 남습니다. 턴이 도는데 보여 줄 단계가
  없으면 `KINDLING ●` 같은 불꽃 말이 나오고 10초마다 바뀝니다. `litgrok config spinner off`로 끄면 `RUNNING ●`이 나옵니다.
- **지도:** 작업의 단계를 보여 줍니다. `plan ✓ ━━ work 3/7 ━━ review · ── done ·`처럼 지나온 단계에는 체크가, 지금
  단계에는 불이 들어오고 계획에서 체크한 작업 수가 붙습니다. 오른쪽에는 지금 돌고 있는 도구가 나옵니다.
- **작업:** 계획이 얼마나 왔는지 보여 주는 게이지와 다음에 할 작업입니다.
- **스킬:** 알약 모양의 스킬 이름, 마지막 테스트 결과, 경고가 나옵니다.
- **아랫변:** 컨텍스트 게이지, 모델, 비용, 브랜치가 남습니다. 게이지의 채워지는 칸은 1퍼센트마다 움직이고, 색이
  없거나 ASCII일 때는 옆에 찍힌 퍼센트가 정확한 값을 알려 줍니다.

어두운 배경의 truecolor 터미널에서 보이는 카드입니다. LIT 알약은 Tokyo Night 색을 지나고 설치된 버전을 담습니다. 행이 좁아지면 버전부터 뺍니다.
터미널이나 설치된 Nerd Font가 그릴 수 있으면 알약과 게이지의 끝이 모두 둥글고, 아니면 모두 네모입니다.
256색 터미널은 가장 가까운 색과 네모 끝으로 같은 카드를
받습니다. 16색이나 색이 없는 터미널, 밝은 배경, 좁은 화면에서는 같은 내용을 테두리 없는 줄로 보여 줍니다.

노을도 있습니다. truecolor 터미널에서는 카드에서 글자가 쓰지 않는 자리에 반쯤 잠긴 해와 별 몇 개, 해에서 바깥으로
반짝이며 흐르는 바다가 그려집니다. 턴이 도는 동안에는 Grok이 화면을 다시 그릴 때마다 한 단계씩 움직여서 일이 진행 중이라는
것을 한눈에 알 수 있고, 턴과 턴 사이에는 멈춰 있습니다. 글자를 가리거나 줄을 늘리는 일은 없고, 화면이 좁으면
작아지거나 나오지 않습니다. `LITGROK_HUD_MOTION=off`는 움직임을 멈추고, `litgrok config motion off`는 그 선택을 저장합니다.
밝은 테마에서 테두리 없는 줄을 보려면 `LITGROK_HUD_COLOR=16`을 설정하세요. 사진과 다른 스위치는 [가이드](#상태-행-켜기-선택)에 있습니다.

턴이 끝나면 카드는 `DONE ✓`을 보여 준 뒤 옅어지면서 `IDLE ○`이 되고, 작업이 어디까지 왔는지는 그대로 남습니다. 계획 턴이
계획을 아직 저장하지 않았을 때, 핸드오프를 요청했을 때, 컨텍스트가 정해 둔 핸드오프 퍼센트에 가까워졌을 때, 실행이 단계를
보류했거나(`YOUR TURN · 2 parked · lit approve`) 사용자를 기다리는 행만 남았을 때처럼 손봐야 할 일이 생기면 호박색으로
알려 줍니다. 카드는 아무것도 승인하지 않으니 답은 직접 입력합니다. 도우미가 10분 이상 말이 없으면 침묵한 분 수와 함께
`quiet for 12m`이 나오고, 설치된 LitGrok이 이 세션이 불러온 것보다 새 버전이면 `restart to <version>`이 나옵니다. 턴의 토큰
무게와 캐시 비율은 Grok이 토큰 수를 보낼 때만 카드에 나오는데, 지금은 보내지 않습니다.

턴이 끝날 때마다 Grok의 터미널 알림도 받고 싶다면 같은 설치 명령에 `--notify`를 붙이세요. 화면을 보고 있을 때도 알림이
오고, 두 기능 모두 직접 켜기 전에는 꺼져 있습니다. `litgrok config notify finish`는 3분 넘게 걸린 턴이 끝난 뒤 카드에
`finished` 표시를 붙입니다.
[가만히 있을 때와 일할 때의 모습, 색과 글리프를 바꾸는 설정](#화면에-나오는-모습)

## 자동 핸드오프 자세히

세션이 길어지면 Grok의 컨텍스트 창이 조금씩 찹니다. 거의 다 차면 Grok이 대화를 압축하고, 하던 일의 세부 내용이 그 과정에서 빠져나갑니다. 자동 핸드오프는 모델이 아직 모든 것을 기억할 때 인수인계 문서를 쓰게 해서, 압축이 끝난 뒤에도 하던 자리에서 바로 이어 가게 합니다.

- **짧은 저장은 이미 켜져 있음.** 세션에 남은 계획 행이나 진행 중인 워크플로 단계가 있으면, 압축할 때마다 `PreCompact` 훅이 `.grok/litgrok/handoff/<session key>.md`에 단계, 계획 위치, 지금 행, 마지막 테스트 결과를 씁니다. 압축 뒤 첫 도구 호출이 이 내용을 한 번 다시 받습니다. 끄려면 `LITGROK_COMPACT_HANDOFF=0`을 쓰세요.
- **자세한 핸드오프는 직접 켜기.** 아래에서 설명하는, 모델이 직접 쓰는 핸드오프는 직접 켜기 전까지 꺼져 있고, 퍼센트도 언제나 직접 정합니다.
- **내 기본값과 프로젝트별 설정.** 설치 때 다이얼로 고른 퍼센트는 `~/.grok/litgrok-auto-handoff.json`에 저장되고 모든 프로젝트가 따릅니다. 프로젝트에서 `auto-handoff on`이나 `off`로 따로 정하면 그 설정은 `.grok/litgrok/auto-handoff.json`에 저장되고, 그 프로젝트에서는 이 파일이 우선합니다. 단순한 `off`도 마찬가지입니다.
- **상태 행 먼저.** Grok이 컨텍스트가 얼마나 찼는지를 상태 행에만 알려 주고 훅에는 알려 주지 않으므로 [상태 행](#lit-상태-행)부터 켜 두세요. 사용자 설정에 들어가므로 한 번만 하면 됩니다.
- **신뢰한 훅.** 요청을 보내는 Stop 훅도 다른 프로젝트 훅과 같아서, 신뢰한 Git 루트(`/hooks-trust`)에서 동작합니다.

프로젝트 안에서 실행하세요. 하위 폴더에서 실행해도 Git 루트를 알아서 찾습니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

그다음 `auto-handoff status`를 실행하면 설정을 다시 읽어 보여 주고, 각 값이 어디서 왔는지와 동작을 막을 만한 문제가 있는지 알려 줍니다.

설치할 때 퍼센트를 고를 수도 있습니다. `litgrok install`은 ground rules 질문 다음에 다이얼을 보여 줍니다. 왼쪽·오른쪽 키는 5포인트씩, 위·아래 키는 1포인트씩 움직이고, 숫자를 입력하면 그 값이 되며, `o`는 끄기, Enter는 보이는 값을 그대로 씁니다. `--user` 설치는 고른 값을 모든 프로젝트의 기본값으로, 프로젝트 설치는 그 프로젝트에만 저장합니다. 스크립트와 에이전트는 카드 없이 `--auto-handoff <percent|off>`를 씁니다. `--yes`, `--dry-run`, CI, 파이프에서는 묻지 않고 설정도 바꾸지 않습니다. 나중에 바꾸려면 설치를 다시 실행하거나 프로젝트에서 `auto-handoff on <percent>`를 쓰세요.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-on-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-on-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. litgrok auto-handoff on 60 명령이 Automatic handoff is ON at 60 percent for this project., When a turn ends with the context at or above that percent, the model is asked to write a handoff and then to tell you to run /compact.; during a start-work run or lit-loop goal it writes the handoff and goes on., Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json.에 대한 Note: no Git root above /private/tmp/lgpics-auto/home/demo, so this setting belongs to that folder alone.를 출력합니다. 이어서 litgrok auto-handoff status가 Automatic handoff: ON at 60 percent, Set by: .grok/litgrok/auto-handoff.json, Percent: 60, from .grok/litgrok/auto-handoff.json, Grok's own auto-compact point: not reported yet (the status line reports it while automatic handoff is ON; Grok's documented default is 85 percent), It needs the LitGrok status line (litgrok install --user --status-line) to see how full the context is. Without it, nothing happens., Compaction and resume: a Grok Build hook cannot start a compaction or submit a prompt, Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

### 세션에서 보이는 것

컨텍스트가 정한 퍼센트의 10포인트 안으로 들어오면 상태 행에 노란 경고가 붙어 얼마나 가까운지 보여 줍니다. 턴이 끝났을 때 컨텍스트가 정한 퍼센트 이상이면 Stop 훅이 모델에게 한 단계 더 작업을 시키고 `lit-handoff` 절차대로 인수인계 문서를 쓰라고 한 번 요청하고, 카드에는 `⚠ handoff requested`가 뜹니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-session-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-session-light.webp" width="960" alt="demo — grok status line이라는 제목의 터미널 카드. /litwork 턴 동안의 상태 카드 세 장이 있습니다. 카드마다 테두리가 분홍에서 보라를 거쳐 주황으로 이어지고, 윗변에 파랑에서 분홍으로 이어지는 Tokyo Night 그라디언트 알약 🔥 LIT, · litwork 1m40s가, 오른쪽 끝에 1 tool와 WORK ●가 있습니다. 안에는 plan ✓, work, review, done 단계 지도에서 work가 켜져 있고, 스킬 litwork가 분홍에서 보라로 물든 알약으로 있으며, 아랫변은 게이지가 붙은 ctx 54% 또는 61%, 2m, Grok 4.5 [high], handoff@60%입니다. 오른쪽에는 청록, 파랑, 보라로 반쯤 잠긴 해와 별과 바다가 있습니다. 54%일 때 경고는 ctx 54% → handoff at 60%, 61%일 때는 ctx 61% ≥ handoff at 60%입니다. Stop 훅이 핸드오프를 요청한 뒤에는 handoff requested가 됩니다." /></picture></p>

문서가 저장되면 모델은 "Handoff saved. Run /compact now." 한 줄로 마무리합니다. 훅으로는 Grok의 압축을 시작할 수 없으니 이때 `/compact`를 직접 입력하세요. 그다음 턴이 끝날 때 LitGrok은 저장된 인수인계 문서를 모델에게 알려 주고, 현재 파일을 확인한 뒤 문서에 적힌 다음 단계부터 이어 가라고 요청합니다.

Grok도 설정을 바꾸지 않았다면 85퍼센트에서 스스로 압축하니, 그보다 낮은 퍼센트를 고르세요.

### 끄기, 셸마다 정하기

`auto-handoff off`는 프로젝트에서 기능을 끄고 퍼센트는 기억해 둡니다. 나중에 숫자 없이 `auto-handoff on`만 실행해도 같은 숫자로 다시 켜집니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-off-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-off-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. litgrok auto-handoff off 명령이 Automatic handoff is OFF for this project., 60 percent is remembered for the next &quot;on&quot;., Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

Grok Build를 시작하는 환경에서 정할 수도 있습니다. 셸 하나나 스크립트에서만 다르게 쓰고 싶을 때 편합니다.

- **`LITGROK_AUTO_HANDOFF=1`**은 그 환경에서 시작하는 모든 세션에서 기능을 켜고, `0`이면 그 환경에서는 꺼 둡니다.
- **`LITGROK_AUTO_HANDOFF_PERCENT`**는 퍼센트를 정하며 저장된 값보다 우선합니다.
- **`status`**는 환경 변수가 프로젝트 파일을 덮어쓰고 있으면 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-env-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-env-light.webp" width="960" alt="demo — zsh라는 제목의 터미널 카드. export LITGROK_AUTO_HANDOFF=1 LITGROK_AUTO_HANDOFF_PERCENT=50 다음에 litgrok auto-handoff status 명령이 Automatic handoff: ON at 50 percent, Set by: LITGROK_AUTO_HANDOFF, Percent: 50, from LITGROK_AUTO_HANDOFF_PERCENT, LITGROK_AUTO_HANDOFF in this environment overrides .grok/litgrok/auto-handoff.json., 그 뒤에 auto-compact와 상태줄, compaction 안내와 Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json을 출력합니다." /></picture></p>

### 모든 설정과 단계

프로젝트 루트에서 원하는 숫자로 켜세요.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

- `auto-handoff on <percent>`는 1부터 99 사이의 정수 퍼센트로 켭니다. 숫자 없이 `auto-handoff on`만 쓰면 마지막으로 쓴 퍼센트를 다시 쓰고, 한 번도 정한 적이 없으면 숫자를 물어봅니다.
- `auto-handoff off`는 끄고, 다음에 쓸 수 있게 퍼센트를 기억해 둡니다.
- `auto-handoff status`는 켜져 있는지, 각 설정이 어디서 왔는지, 경고가 있는지 보여 줍니다.
- `LITGROK_AUTO_HANDOFF=1`은 그 환경에서 시작하는 모든 세션에서 기능을 켜고, `0`이면 꺼 둡니다. `LITGROK_AUTO_HANDOFF_PERCENT=60`은 퍼센트를 정하며 저장된 값보다 우선합니다. 1~99 밖의 값이면 기능은 꺼진 채로 있고, `status`가 이유를 알려 줍니다.

프로젝트에서 정한 값은 `.grok/litgrok/auto-handoff.json`에, 설치 때 고른 기본값은 `~/.grok/litgrok-auto-handoff.json`(`GROK_HOME`을 설정했다면 그 폴더)에 저장됩니다. 우선순위는 환경 변수, 프로젝트 파일, 내 기본값, 꺼짐 순서입니다. `--user` 제거는 기본값 파일도 지웁니다. 켜고 나면 이렇게 흘러가며, Grok Build에서는 LitGrok이 맡는 단계와 그렇지 않은 단계가 나뉩니다.

| 단계 | Grok Build에서는 |
| --- | --- |
| 컨텍스트가 얼마나 찼는지 읽기 | 자동입니다. 다만 [상태 행 켜기](#상태-행-켜기-선택)의 상태 행을 통해서만 읽습니다. Grok이 훅에 퍼센트를 따로 알려 주지 않아서, 상태 행이 없으면 아무 일도 일어나지 않습니다. |
| 핸드오프 요청하기 | 자동입니다. 턴이 끝났을 때 컨텍스트가 정한 퍼센트 이상이면 Stop 훅이 모델을 계속 일하게 하고, `lit-handoff` 절차대로 핸드오프를 쓰라고 전합니다. 한 번 넘을 때마다 한 번만 요청하며, 요청을 따를지는 모델에게 달려 있습니다. `start-work` 실행이나 `lit` 목표가 진행 중이면 핸드오프에 이어 현재 행을 요청하고, 턴은 `/compact`를 위해 멈추지 않습니다. |
| 압축하기 | 직접 실행하거나 Grok이 합니다. Grok은 훅이 압축을 시작하게 해 주지 않으므로, 실행 밖에서는 모델이 "Handoff saved. Run /compact now." 한 줄로 마무리합니다. 실행 중에는 실행이 계속된다고 말하고, Grok이 자기 시점에 압축한 뒤 첫 턴 끝에서 실행이 이어집니다. idle 세션에서 `/compact`를 직접 실행했다면 `continue`를 입력하세요. Grok도 설정을 바꾸지 않았다면 85퍼센트에서 스스로 압축하니, 그보다 낮은 퍼센트를 고르세요. 그렇지 않으면 `status`가 경고합니다. |
| 핸드오프 다시 불러오기 | 알림 수준입니다. 계획 행이 열려 있거나 워크플로 단계가 돌고 있으면 `PreCompact` 훅이 압축마다 짧은 메모(단계, 계획 위치, 현재 행, 마지막 테스트 결과)를 먼저 저장하고, 압축 뒤 첫 도구 호출이 그것을 한 번 돌려줍니다. 압축이 끝난 뒤 다음 턴이 끝날 때, 모델에게 이 세션이 저장한 핸드오프를 읽으라고 알립니다. Grok은 프롬프트 훅이 출력한 내용을 버리기 때문에 이 알림을 더 일찍 보낼 수 없습니다. 요청보다 오래됐거나 다른 세션이 쓴 핸드오프는 건너뜁니다. |

압축한 뒤 컨텍스트가 다시 정한 퍼센트를 넘으면 같은 과정이 처음부터 반복됩니다. 다른 프로젝트 훅처럼 신뢰한 Git 루트(`/hooks-trust`, [빠른 시작](#첫-세션) 참고)에서만 동작합니다. 컨텍스트 수치는 [상세 안내](./reference_ko-KR.md#지속-상태-행-선택)에서 설명하는 상태 행용 임시 폴더에 두고, 각 단계는 세션 기록에 남깁니다.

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

## CLI 명령과 설정

LitGrok은 대부분 명령 없이 씁니다. `lit`을 치고 일하면 됩니다. 나머지를 돌보는 명령은 아래와 같습니다. 모두 프로젝트
폴더에서 `npm exec --yes --package @litfamily/litgrok@latest -- litgrok <명령>`으로 실행하고, 패키지를 전역으로 설치했다면
그냥 `litgrok <명령>`으로 실행합니다.

- `litgrok config [<key> [<value>]]` — LitGrok 전체 설정(`autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `spinner`, `look`, `club`, `band`, `autoUpdate`, `permissionMode`)을 조회하거나 변경합니다. 고를 수 있는 값과 기본값은 `autonomy` `zero-touch` 또는 `ask`, `receiptGate` `off`, `shadow`(기본), `enforce`, `verifyNudge` `on` 또는 `off`(기본), `notify` `off`(기본), `finish`, `finish+sound`, `glyphs` `auto`, `round`, `square`, `motion` `full`, `subtle`, `off`, `spinner` `on`(기본) 또는 `off`(상태 카드의 불꽃 말), `autoUpdate` `on` 또는 `off`, `permissionMode` `safe`, `balanced`, `yolo`입니다. `attribution`(`keep` 또는 `off`)은 아직 아무것도 읽지 않는 저장된 선호이며, Grok Build에는 이에 해당하는 문서화된 키가 없습니다. `mark`, `look`, `club`, `band`는 LitGrok 자신의 표시 선택을 저장하며 아직 어떤 카드도 읽지 않습니다. 모두 `~/.grok/` 아래 LitGrok이 소유한 파일에 저장되고, Grok Build 자신의 `config.toml`은 고치지 않습니다.
- `litgrok start-work autonomy [ask|zero-touch]` — 계획 실행 방식을 출력하거나 바꿉니다. `config autonomy`와 같은 스위치입니다. `litgrok start-work restore <run id> [--exact]`는 실행이 시작될 때의 모습으로 프로젝트를 되돌리고, `litgrok start-work lane-finalize [--session-id <id>]`는 정지 이벤트가 오지 않은 도우미 레인을 닫습니다. [계획 실행: 묻지 않는 실행과 묻는 실행](#계획-실행-묻지-않는-실행과-묻는-실행)
- `litgrok why "<프롬프트>"` — 프롬프트가 거치는 워크플로, 그것을 고른 규칙, 차점 후보, 단, 스킬 계획을 프롬프트 훅과 같은 코드로 출력합니다. 상태를 읽거나 쓰지 않습니다.
- `litgrok evidence` — 목표 기준의 문장과 근거, 세션 원장에서 읽은 도우미 레인, 그 원장에 이미 있는 품질 게이트 신호를 출력합니다. 파일은 바꾸지 않습니다. 비어 있으면 `empty`라고 적습니다.
- `litgrok style eli5|eli5-ko|off` — 쉬운 말 안내를 영어나 한국어로 출력하거나 지웁니다. Grok Build에는 출력 스타일 선택기가 없어서, 이 명령이 호스트의 문장을 바꾸지는 않습니다.
- `litgrok prune [--json] [--root <dir>]` — 항상 로드되는 파일(`AGENTS.md`, `.grok/rules/*.md`)의 추정 토큰과 저장소 중복·테스트 이관 후보를 보고합니다(읽기 전용).
- `litgrok sessions [--json]` — 현재 프로젝트에서 살아 있는 세션을 최신순으로 보여 줍니다(읽기 전용).
- `litgrok invite [@<github-id>] [--json]` — 초대자를 로컬에만 기록하고(네트워크 전송 없음) `club` 선택을 저장합니다(`litgrok config club off`). 아직 어떤 카드도 이 선택을 읽지 않습니다.
- `litgrok public-read <url> [--json]` — SSRF 안전 공개 문서 리더로 판정 결과(`strong`, `auth-required`, `not-found`, `rate-limited`, `blocked`, `fetch-error`)를 출력합니다.
- `litgrok wikify capture|save|review|query|config` — `.grok/litgrok/wikify/` 아래 프로젝트 로컬 지식 저장소를 관리합니다.
- `litgrok workflow-check [--json]`, `litgrok workflow-stage <family> <stage>` — 워크플로 준비 상태를 점검(읽기 전용)하거나 세션 단계를 갱신합니다.
- `litgrok start-work-next [--session-id <id>]` — 진행 중인 start-work의 다음 이어하기 지시를 출력합니다.
- `litgrok litgoal create-goals|status|criteria|record-evidence|checkpoint|steer|record-review-blockers|complete|unknown|native-worker` — 목표 기준, 증거, 체크포인트, 리뷰 차단 항목, 스티어링, 미확정 항목을 관리합니다.
- `litgrok update [--no-auto-update]` — 레지스트리의 최신 버전을 출력한 뒤 넘긴 플래그 그대로 설치를 다시 실행합니다. `--no-auto-update`는 `autoUpdate off`도 저장합니다. 사용자 설치는 하루에 한 번 스스로 업데이트되며, `LITGROK_NO_AUTO_UPDATE=1`이나 `litgrok config autoUpdate off`로 끕니다. `litgrok doctor`가 더 새 버전과 설치 명령을 알려 주고, 업데이트 영수증이 있으면 출력하며, 이름이 바뀐 사본이면 `OFFICIAL_BUILD:`와 경고를 출력합니다.
- `litgrok tern on|off|status` — Tern 터미널의 사이드바에 채팅 목록을 넣거나 빼고, 지금 상태를 알려 줍니다. [Tern 사이드바에서 채팅 보기](#tern-사이드바에서-채팅-보기)
- `litgrok path` — 설치된 `.grok` 폴더를 출력합니다(사용자 설치를 먼저, 그다음 이 프로젝트). 설치가 없으면 설치 명령을 알려 주고 멈춥니다.
- `litgrok run [--dry-run] -- <인자>` — 설치가 있을 때만 주어진 인자로 Grok Build를 시작합니다. `--dry-run`은 `grok` 명령만 출력하고 아무것도 시작하지 않습니다.
- `litgrok extensions prune-versions [--yes] [--dry-run]` — 오래된 확장 캐시 버전을 나열하고 `--yes`가 있을 때만 삭제합니다.
- `litgrok install --permission-mode safe|balanced|yolo`(또는 `--yolo`) — 선택한 권한 모드를 저장하고, 문서화되지 않은 호스트 설정 키를 건드리지 않은 채 Grok Build 실행 안내를 출력합니다.


세션 안에서는 프롬프트 전체로 치는 말도 있습니다. `go`는 계획 승인 질문에 두 시간 동안 `yes`와 똑같이 답합니다. `lit approve`,
`lit approve x`, `lit deny`, `lit clear`, `lit skip-row`는 ask 모드의 목록에 답합니다. `lit pause`와 `lit resume`(또는
`pause`, `stop here`, `잠깐`, `멈춰`)은 멈추고 다시 이어 갑니다. `lit cancel`은 어느 세션에서든 프로젝트의 실행을 끝내고,
`lit check-back`은 실행이 어디쯤인지 알려 줍니다. `lit-handoff auto on 60`은 자동 핸드오프를 켭니다.

## 확장 스킬

LitGrok의 코어는 그 자체로 완성되어 있고 혼자서도 동작합니다. 계획, 구현, 리뷰, 조사, 핸드오프 같은 lit 흐름에는 다른
것이 필요하지 않습니다. 덱, 문서, 스프레드시트, 그림, 디자인, 영상 커버, 3D 장면처럼 완성된 파일을 만드는 스킬 열일곱 개는 LitFamily 확장
선반인 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 LitFamily 확장으로 있습니다. 그중 열 개는 LitGrok에서 옮겨 갔고
여기에 안내가 남아 있습니다. 3D 장면 스킬 일곱 개(`3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant`)는
LitGrok에 있던 적이 없어서 안내가 없습니다. 쓰는 것만 골라 LitGrok 옆에 설치하면 LitFamily를 온전히 다 쓸 수 있고, 나머지는 설치하지 않아도 됩니다.
3D 장면의 렌더링에는 Blender가 필요하고, 확장은 Blender를 설치하지 않습니다.

`litgrok install`은 지금도 스킬 폴더 43개를 복사합니다. 33개는 코어 스킬이고, 열 개는 확장의 예전 이름으로 남겨 둔 짧은
안내입니다. 슬래시 이름이나 `lit`으로 시작하는 요청, 그 스킬을 미리 불러오는 에이전트가 확장을 찾으면 이 안내가 받아서
예/아니오 질문 하나를 하고, 예라고 하면 직접 설치합니다. 설치 명령을 손으로 칠 필요가 없습니다. 어떤 스킬이 어디에 있는지, `litgrok extensions install`이 확장 하나를 다시 들이는 네 단계가
무엇인지 그림으로 정리했습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/core-extensions.ko.dark.png" /><img src="./assets/readme/diagrams/core-extensions.ko.light.png" width="960" alt="LitGrok의 코어와 확장을 그린 도식. litgrok install은 .grok/skills에 스킬 폴더 43개를 복사한다. 왼쪽은 이것만으로 완결되는 코어 33개를 다섯 묶음으로 보여 준다. 계획·구현·리뷰: litwork, lit-plan, start-work, review-work, deep-interview, lit-brainstorm, lit-crucible, litgoal, lit-team, ultra-brainstorm. 리서치: litresearch, autoresearch, autoconference, lit-hijack, browser-drive, lit-comprehend. 코드: lit-code, lit-commit, debugging, refactor, structural-search, lsp, lsp-setup, comment-checker, lit-burnoff, lit-burnoff-file, lit-init, rules. 이어서 일하기: lit-handoff, lit-adhd, wikify. 문장과 호스트: lit-humanizer, litgrok. 가운데는 같은 이름의 안내 10개로, 각각 화살표로 wjgoarxiv-skills의 variants/litgrok/ 폴더를 가리킨다: lit-pptx, lit-docx, lit-diagram-drawer, lit-schematic, lit-scientific-visualization, frontend-ui-ux, visual-qa, lit-typographic-motion, readme-studio, lit-xlsx. 그 밑에는 안내가 없는 폴더 일곱 개(3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant)가 있고, extensions install --family 3dscenes로 더한다. 아래는 litgrok extensions install skill --yes가 확장 하나를 다시 들이는 네 단계다. 1, 확인: grok plugin list --json과 스킬 폴더 8곳을 보고, 개인 사본이 있으면 멈춘다. 2, 옮겨 두기: 저장소의 사본을 통째로 ~/.grok/extension-backups의 날짜 폴더에 둔다. 3, 복사: grok plugin uninstall 다음 grok plugin install folder --trust. 4, 설치 기록: Grok Build의 registry.json을 grok plugin list --json으로 읽으며, 소스와 저장소 경로와 시각이 남는다. 덧붙인 카드: 다른 동사는 litgrok extensions list, check, update, remove, prune-backups이고, 손으로 할 때는 각 안내에 git clone과 설치 줄이 그대로 있다." /></picture></p>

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
| `litgrok extensions list` | 확장 열일곱 개와 설치 여부, 어느 폴더에서 언제 설치했는지를 보여 줍니다. |
| `litgrok extensions check` | 중복, 같은 이름으로 겹치는 스킬, 소스 폴더가 사라진 사본, 백업과 그 크기를 고치는 줄과 함께 알려 주고, 손볼 것이 있는 동안에는 1로 끝납니다. |
| `litgrok extensions update` | 선반을 받아 온 뒤 선반과 달라진 확장만 다시 설치합니다. |
| `litgrok extensions remove lit-pptx` | 선반 폴더에서 온 사본을 백업하고 지우며, 다른 곳에서 온 같은 이름의 플러그인은 거절합니다. |
| `litgrok extensions prune-backups --older-than 30` | 백업과 크기를 보여 주고 `--yes`가 있을 때만 지웁니다. |

여러 개를 한 번에 고르려면 `--family decks|documents|sheets|figures|design|video-covers|3dscenes`나 `--all`을 씁니다. `litgrok doctor`는
확인 결과를 한 줄로 요약해 줍니다.

터미널에서 `litgrok install`과 `litgrok update`가 끝나면 아직 없는 확장 전체를 `[y/N]` 하나로 권합니다. 같은 이름의 내 스킬은
건드리지 않고 이름만 알려 줍니다. 처음 열 개를 이미 가진 사람에게는 빠진 3D 장면 스킬 일곱 개만 권합니다. Enter는 아니오이고, 아니오는 `~/.grok/litgrok-extensions-offer.json`에 기억해 다음
업데이트에서 다시 묻지 않습니다. LitGrok 자체의 `--yes`는 확장 설치에 대한 동의가 아닙니다. 터미널이 없으면 한 줄만
출력하고 묻지 않습니다. Grok Build 세션에서 안내가 있는 확장을 요청하면 같은 질문을 한 번 하고, 예라고 하면
`litgrok extensions install <skill> --yes`를 대신 실행합니다. 코딩 에이전트가 LitGrok을 대신 설치할 때(`litgrok install --agent`)는
묶음 전체를 기본값 아니요인 질문 하나로 묻고, 사용자가 분명히 예라고 한 뒤에만 `litgrok extensions install --all --yes`를 실행합니다.
LitGrok이 `~/.cache/litgrok/extensions-src`에 둔 선반 사본이 3D 에디션보다 오래됐으면 `--yes`가 먼저 받아 옵니다.

영상과 README 커버는 확장 가운데 두 가지가 만듭니다. `lit-typographic-motion`(연출안을 먼저 쓰고 QA 검사를 거친 짧은
영상, 또는 소리 없는 README 커버 루프)과 `readme-studio`입니다. 둘 다 자기 엔진을
직접 준비합니다.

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
미리 불러오는 에이전트는 그대로 동작하고, 안내가 이 스킬이 이제 LitFamily 확장이라고 알리고 설치할지
한 번 묻습니다. 설치 줄은 스킬 폴더 경로를 가리키므로 Grok Build는 그 폴더만 복사하고, 크기는 많아야 몇 MB입니다.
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
<summary>확장 열일곱 개의 설치 한 줄</summary>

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
| `3d-director` | `variants/litgrok/3d-director/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-director" --trust` |
| `3d-build` | `variants/litgrok/3d-build/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-build" --trust` |
| `3d-lookdev` | `variants/litgrok/3d-lookdev/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-lookdev" --trust` |
| `3d-assets` | `variants/litgrok/3d-assets/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-assets" --trust` |
| `3d-web` | `variants/litgrok/3d-web/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-web" --trust` |
| `3d-review` | `variants/litgrok/3d-review/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-review" --trust` |
| `3d-plant` | `variants/litgrok/3d-plant/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-plant" --trust` |

</details>

<details>
<summary>설치 프로그램이 확장에 대해 알려 주는 것</summary>

설치 프로그램은 설치하거나 업데이트할 때 이 내용을 알려 주고, 스킬 폴더에서 확장과 같은 이름의 사본을
찾으면 `litgrok extensions check`를 가리키는 한 줄을 덧붙입니다. 1.0.34 이하에서 업데이트하면 디스크에 남은
예전 엔진 캐시(`~/.cache/litgrok/`의 `office-docs`와 예전 영상 엔진 폴더, `$XDG_CACHE_HOME`을
정했다면 그 아래)도 알려 줍니다. 확장은 자기 캐시를 따로 쓰므로 이제 이 캐시를 읽는 것이 없고, 지워도
됩니다.

LIT 상태 행을 쓴다면 그다음 첫 세션 동안 한 줄짜리 안내가 더 나옵니다. Grok Build는 세션 시작
훅이 출력한 내용을 무시하므로, 상태 행을 쓰지 않으면 설치 출력에서만 이 안내를 봅니다.

</details>

이런 프롬프트가 마지막 줄의 확장 스킬에 닿습니다.

```text
/lit-pptx 월요일 팀 회의용으로 이번 분기 고객 문의 현황을 6장짜리 발표자료로 만들어줘.
lit 새 온보딩 흐름에 대한 두 쪽짜리 제안서를 Word 파일로 써줘
lit 상용·예비 펌프가 있는 차아염소산나트륨 도징 스키드 P&ID를 그려줘
lit 논문용 흡착 실험 장치 모식도 그려줘
```

## 화면, 슬라이드, 문서, 글

`/frontend-ui-ux <화면과 목표>`는 고쳐도 되는 화면을 만들고 렌더링을 확인합니다. 요구사항이 분명하면 바로 동작하는 코드로 가고, 중요한 방향이 모호할 때만 질문합니다. 검토나 계획만 요청하면 파일을 고치지 않습니다. frontend-ui-ux와 visual-qa는 이제 wjgoarxiv-skills에 있습니다. 설치하지 않았다면 `/frontend-ui-ux`는 예/아니오 질문 하나를 하고, 예라고 하면 직접 설치하며(`litgrok extensions install frontend-ui-ux --yes`가 `grok plugin install --trust`를 실행합니다), 아니오이면 아무것도 만들지 않습니다. 손 설치 줄은 `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/frontend-ui-ux" --trust`입니다.

개념도나 기술 다이어그램에는 `lit-diagram-drawer` 스킬을 씁니다. 슬래시 경로(`/lit-diagram-drawer`)는 아직 실제 Grok Build 세션에서 확인하지 못했으니 `/skills`에서 찾아 쓰세요. 일반 화면은 `/frontend-ui-ux`, 측정 데이터 그래프는 `/lit-scientific-visualization`이 맡습니다. 실제 설비 그림(P&ID, 설비 배치도, 논문용 장치도, 아이소메트릭 단면도)은 `lit-schematic` 스킬을 씁니다. 남의 글에 공개된 기법을 내 스킬이나 시스템으로 가져올 때는 `lit-hijack` 스킬을 씁니다. 출처를 기록하고 라이선스를 검사한 뒤 실제 화면에서 동등함을 증명합니다. 세 그림 스킬은 이제 wjgoarxiv-skills에 있고, LitGrok에서 각 이름은 플러그인을 설치하기 전까지 예/아니오 질문 하나를 하고, 예라고 하면 직접 설치합니다. 손 설치 줄은 `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`입니다.

발표자료는 `lit-pptx`, 보고서와 Word 문서는 `lit-docx`, Excel 통합 문서는 `lit-xlsx`를 씁니다. 세 스킬은 이제 wjgoarxiv-skills에 있고, LitGrok에서 각 이름은 예/아니오 질문 하나를 하고, 예라고 하면 직접 설치합니다. 예비용 손 설치 줄은 `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust` 같은 형태입니다. `lit`만 입력하고 원하는 것을 설명하면, 요청 문구를 보고 하나 이상을 고르라고 프로젝트 규칙이 Grok Build에 안내합니다. 어느 쪽을 골랐는지는 세션에서 보입니다. 
두 스킬 모두 정해진 한 가지 모양으로 시작하지 않습니다. 슬라이드나 페이지를 쓰기 전에 요청을 먼저 읽습니다. 누가 읽는지, 발표하는지 미리 돌려 읽는지, 표와 그림과 단계가 얼마나 되는지를 보고 그 일에 맞는 디자인 방향을 고릅니다. 답변에는 고른 방향과 이유 한 문장, 그리고 함께 어울리는 다른 두 방향이 나옵니다. 마음에 들지 않으면 그 이름만 말하면 바뀝니다. `lit`만 입력한 요청이라면 아무것도 묻지 않고 이 과정을 거칩니다.

발표자료에는 열세 가지 방향이 있고, 방향마다 색, 제목 위치, 슬라이드 배치가 다릅니다. 숫자 중심의 실적 보고, 슬라이드마다 한 가지만 말하는 피치, 사진 중심 발표, 강의, 연구 발표, 한국어 보고서형 덱, 잡지형 편집 배치, 어두운 배경의 기조연설, 엔지니어링 리뷰, 강렬한 출시 피치, 바우하우스풍 디자인 강의, 리소 인쇄풍 커뮤니티 프로그램, 뉴스룸식 데이터 이야기가 있습니다. 슬라이드 제목은 주제를 이름으로 붙이고, 주장은 수치의 근거와 출처와 함께 본문에 둡니다. 그래서 슬라이드 아래쪽이 비지 않습니다. 문서에는 절제된 여섯 가지 방향이 있습니다. 보고서, 개조식 보고, 매뉴얼, 제안서, 메모, 저널형입니다. 여섯 방향은 먹색 제목과 선만 쓰는 표로 된 차분한 인쇄 페이지를 함께 쓰고, 첫 페이지, 요약, 제목 번호, 쓸 수 있는 몇 가지 구성 요소, 머리글 같은 구조로 서로 구별됩니다. 한국어 문서는 날짜, 표 제목, 번호를 한국식으로 씁니다. 학술지 서식(Elsevier, ACS, IEEE, Nature, korean-generic)과 예전 AZURE·BOILERPLATE 덱 템플릿은 이름을 대면 그대로 씁니다. 글꼴은 처음부터 끝까지 Pretendard입니다.

두 스킬에는 엔진과 템플릿, 품질 검사 스크립트가 함께 들어 있습니다. 처음 쓸 때는 버전이 고정된 의존성을 전용 캐시에 설치합니다. 슬라이드에는 Node.js 20.9 이상이 필요하지만, Word 문서 작업과 기본 설치는 이 조건과 상관없습니다. 명령어와 선택적 렌더 도구는 각 스킬 문서에 있습니다.

`/readme-studio <저장소와 목표>`와 `/lit-typographic-motion`은 이제 wjgoarxiv-skills에 있습니다. LitGrok에서 두 이름은 예/아니오 질문 하나를 하고 예라고 하면 직접 설치합니다(손 설치 줄은 `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`). 플러그인을 설치하기 전에는 아무것도 만들지 않습니다. [readme-studio 안내](../.grok/skills/readme-studio/SKILL.md)

긴 글을 다듬거나 한국어를 꼼꼼히 교정할 때는 `lit-humanizer`를 쓰세요. 이와 별개로, Grok이 독자가 읽을 파일에 새 글을 쓰기 전에 검사 훅이 그 글을 먼저 읽습니다. 확실한 문제는 고쳐야 저장되고, 가벼운 문제는 제안으로만 돌아옵니다. Word와 PowerPoint 파일은 만들어진 직후에, PDF는 `pdftotext`가 설치되어 있을 때 검사합니다. 읽지 못한 파일은 그대로 두고, 무엇을 건너뛰었는지 알려 줍니다.

### 브라우저 자동화

`browser-drive` 스킬은 명령줄 브라우저 엔진인 [agent-browser](https://github.com/vercel-labs/agent-browser)로 페이지를 조작합니다. LitGrok이 대신 설치해 주지는 않으니 `npm run probe:browser-drive`로 먼저 확인하세요. 없다고 나오면 `npm install -g agent-browser`를 실행한 뒤 `agent-browser install`을 실행하세요.

### 과학 그림

`lit-scientific-visualization`과 그 스킬이 따르는 과학 시각화 자료는 wjgoarxiv-skills로 옮겼고, LitGrok은 더 이상 `.grok/vendor/`를 싣지 않습니다. 설치한 뒤에는 안내가 요청을 넘기고, `/lit-scientific-visualization:lit-scientific-visualization <요청>`으로 직접 시작할 수도 있습니다.

## Grok Build와 Grok Bot 비교

Grok Build를 따로 설치하지 않아도, Grok Bot 안에서 같은 계획과 검토 습관을 쓸 수 있습니다. Grok Bot과 Cursor가 함께
읽는 Cursor 형식 매니페스트 `.cursor-plugin/plugin.json`이 `.grok/skills`의 스킬 43개를 가리킵니다. "lit-plan으로 이
변경의 계획을 잡아 줘"나 "litwork로 할 일 목록을 만들어 줘"처럼 폴더 이름과 할 일을 같이 적으면, Bot은 그 스킬을 읽고
이미 가진 도구로 일을 진행합니다.

LitGrok에는 앱을 위한 별도의 작은 판이 없습니다. 이 스킬 전용 매니페스트가 앱으로 들어가는 유일한 다른 길입니다. 같은 스킬을
불러오고, 훅이 필요한 것은 아래 표처럼 Grok Build에만 남습니다.

추가하는 세 단계는 [README](../README_ko-KR.md#grok-bot과-cursor에서-litgrok-쓰기)에 있습니다. Grok Bot은 시작할 때 마켓플레이스를 읽고,
GitHub 연결을 요청할 수도 있습니다.

훅, 프로젝트 규칙, 상태 행, LIT 마크는 Grok Build 세션에서만 동작합니다. Grok Bot은 플러그인이 가져온 스킬과 커넥터만
보여 주고, 훅은 Grok Build가 직접 실행하기 때문입니다. lit-adhd처럼 함께 든 스크립트를 실행하는 스킬은
그 컴퓨터에 Node.js가 있어야 합니다. 슬라이드와 문서는 [확장](#확장-스킬)입니다. Grok Bot이나 Cursor에서는 wjgoarxiv-skills의 스킬
폴더를 그 앱의 방식대로 추가합니다.

<details>
<summary>Grok Build와 Grok Bot에서 각각 불러오는 것</summary>

| 구성 | Grok Build | Grok Bot |
| --- | --- | --- |
| 스킬 | 설치가 폴더 43개를 `.grok/skills`에 두고, 이름으로 부릅니다. | 플러그인이 그 폴더를 가리키고, 메시지에 폴더 이름을 적어 부릅니다. |
| 에이전트 | `.grok/agents`의 정의 열한 개가 계획이나 검토처럼 범위가 정해진 일을 맡습니다. | 에이전트 정의는 불러오지 않고, Bot이 이미 가진 도구로 일을 진행합니다. |
| 훅 | `/hooks-trust`로 프로젝트를 신뢰하면 등록 열세 개가 실행됩니다. | 실행되지 않습니다. 플러그인에는 스킬만 들어 있고, 훅 명령은 Grok Build가 시작합니다. |
| 프로젝트 규칙 | `.grok/rules/00-litgrok.md`가 세션이 읽는 지침입니다. | 작업 습관이 스킬 본문에 적혀 있어서, Bot은 거기서 읽습니다. |
| 상태 행과 LIT 마크 | 사용자 설치에 `--status-line`을 붙이면 상태 행이 생기고, 설치 프로그램은 LIT 마크를 그립니다. | 둘 다 나오지 않습니다. Connect apps에는 플러그인의 스킬이 나옵니다. |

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
| 훅 | 상태 행을 갱신하고, 결과물에 들어갈 문장을 쓰기 전에 검사하고, 이벤트 순서를 기록함 |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/route.ko.dark.png" /><img src="./assets/readme/diagrams/route.ko.light.png" width="960" alt="lit을 입력하면 일어나는 일을 그린 도식. lit task나 /litwork task를 입력하면 프롬프트가 프로젝트 규칙 .grok/rules/00-litgrok.md로 가고, 규칙은 요청에 맞는 스킬로 start-work를 고른다. start-work는 범위가 정해진 일을 에이전트(.grok/agents/litgrok-*.md, 정의 11개, 플래너·실행·검증·리뷰)에게 맡긴다. 워크플로 스킬은 단계마다 하나씩 deep-interview(interview), lit-plan(plan), start-work와 litwork(work), review-work(review), 완료(계획 항목 모두 체크) 순서로 늘어서 있다. 그 아래는 hooks/hooks.json의 신뢰한 훅이다. 계획 턴이 끝날 때 Stop의 계획 게이트가 plans/slug.md를 저장할 때까지 턴을 붙잡고, 프로젝트 파일 plans/slug.md와 .handoff/HANDOFF.md 저장을 요구한다. Edit, Write마다 PreToolUse의 deliverable-hedge-guard가 얼버무린 산출물 쓰기를 exit 2로 거부해, 산출물은 쓰기 전에 lit-humanizer 규칙으로 점검된다. UserPromptSubmit은 프롬프트가 가리키는 단계를 기록할 뿐 라우팅도 출력도 하지 않고, 세션 원장 .grok/litgrok/session-ledger/에 한 줄을 추가하며 LIT 상태 행이 이것을 읽는다." /></picture></p>

훅을 신뢰하면 이벤트 순서를 `.grok/litgrok/session-ledger/`에 기록합니다. 백그라운드에서 따로 도는 작업은 없습니다.
세션이 끝나면 작업은 인수인계 문서 안에서 기다리다가, 사용자나 다음 세션이 이어받습니다.
[LitGrok이 상태를 두는 곳](#litgrok이-상태를-두는-곳),
[네트워크로 나가는 것](./privacy.md)

### 같은 흐름을 공정도로 그리면

공정도가 더 익숙하다면, 같은 세션을 작은 플랜트로 그려 보았습니다. 프롬프트는 왼쪽으로 들어오고, 워크플로 스킬은 용기
하나씩이며, 훅은 그 사이 배관에 달린 계기입니다.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-plant.ko.dark.png" /><source media="(prefers-reduced-motion: reduce)" srcset="./assets/readme/schematic/lit-plant.ko.png" /><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-plant-loop.ko.dark.webp" /><img src="./assets/readme/schematic/lit-plant-loop.ko.webp" width="900" alt="Grok Build의 lit 워크플로를 공정도로 그린 반복 애니메이션. 배관을 따라 흐름이 움직인다. 프롬프트가 프로젝트 규칙 00-litgrok.md라고 적힌 헤더로 들어가고, UserPromptSubmit 계기 FQR-101이 이를 계량해 세션 원장으로 신호를 보낸다. 헤더는 직렬로 이어진 용기 네 개, deep-interview, lit-plan, start-work, review-work에 공급한다. lit-plan과 start-work 사이에서는 분석계 AIC-102(Stop 계획 게이트)가 조절 밸브를 움직이고, 계획 라인에서 plans/slug.md로 가는 곁가지가 갈라진다. start-work와 review-work 사이에서는 AIC-103(PreToolUse 얼버무림 검사)이 두 번째 밸브를 움직인다. review-work 뒤에서는 AIC-104(review-work 판정)가 삼방 밸브를 움직여, 확인된 작업은 오른쪽으로 나가고 빨간 지적 사항 라인(스트림 6)은 start-work로 돌아간다. 스트림 표에는 단계(interview, plan, work, review), 라인마다 싣는 것(답한 질문, 승인된 계획, 변경과 테스트, 판정받을 변경, 지적 사항)과 막는 것이 정리되어 있다. 범례는 프롬프트, 진행 중인 작업, 저장·확인됨, 지적 사항 작업으로, 훅 신호다." /></picture></p>

<details>
<summary>플랜트의 각 부분이 뜻하는 것</summary>

프로젝트 규칙은 요청이 가리킨 단계로 프롬프트를 보내 주는 헤더입니다. `UserPromptSubmit` 계량기는 프롬프트마다 세션
원장에 기록하고, `Stop` 계획 게이트는 `plans/<slug>.md`가 저장될 때까지 계획 라인을 잠가 두고, `PreToolUse` 검사는
얼버무린 결과물이 나오면 작업 라인을 닫습니다. 끝에 있는 `review-work`는 삼방 밸브입니다. 확인된 작업은 오른쪽으로
나가고, 지적 사항은 작업 용기로 돌아가 한 번 더 돕니다.

계기 태그와 스트림 번호는 그림을 위해 붙인 것입니다. 용기, 훅, 파일에 적힌 이름은 이 저장소에 있는
실제 이름입니다.

</details>

## LitGrok이 상태를 두는 곳

훅을 신뢰하면 `.grok/litgrok/session-ledger/`에 이벤트가 일어난 순서가 쌓입니다. 새 세션에서 이어 가려면 인수인계 경로를 직접 건네면 됩니다.

이 기록에는 세션 ID, 폴더, 도구 이름이 들어가므로, 기록과 자동 핸드오프 설정을 담는 `.grok/litgrok/` 폴더에는 LitGrok이 처음 쓸 때 `*` 한 줄짜리 `.gitignore`가 함께 생깁니다. 설치한 `.grok` 스킬·규칙·훅을 커밋해도 이 실행 상태는 따라가지 않습니다.

[Tern의 채팅 목록](#tern-사이드바에서-채팅-보기)을 넣은 경우에만 훅이 열린 채팅마다 작은 파일을 하나씩 `~/.grok/litgrok-tern/`에 둡니다. 채팅이 끝나면 그 파일은 사라집니다.

[체크리스트와 훅의 범위](../.grok/skills/litwork/SKILL.md) · [인수인계 경로](../.grok/skills/lit-handoff/SKILL.md) · [설치 상세](./reference_ko-KR.md#설치)

## 점검, 업데이트, 제거

Node.js와 Grok Build가 있으면 됩니다. 확장 가운데 슬라이드에는
Node.js 20.9 이상이 필요하고, 문서 스킬은 처음 쓸 때 버전이 고정된 도구를 전용 캐시에 설치합니다.

사용자 설치는 하루에 한 번 스스로 업데이트됩니다. 끄려면 `LITGROK_NO_AUTO_UPDATE=1`을 쓰거나 `litgrok config autoUpdate off`를 실행하세요.
직접 업데이트하려면 [설치 줄](#설치-옵션)을 다시 실행하면 됩니다. 설치를 돌보는 명령은 두 가지가 더 있습니다.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
```

- **`doctor`는 읽기만 합니다.** 설치된 버전과 `GROUND:` 줄을 보여 주고, npm에 새 버전이 있으면 설치 명령을 알려 주기만 합니다.
- **`uninstall`은 설치 프로그램이 넣은 파일만 지웁니다.** 설치한 범위 그대로 실행하고(사용자 설치였다면 `--user`를 붙임), 그중 직접 고친 파일이 있으면 아무것도 지우기 전에 멈추고 그 파일을 알려 줍니다.
- **사용자 범위로 제거하면** LitGrok이 써 넣은 상태 행 설정이 그대로일 때 그것도 함께 지웁니다.
- **LIT 마크:** `install`, `uninstall`, `--help`는 터미널 폭에 맞춘 신스웨이브 LIT 마크로 시작합니다. 터미널이 좁거나
  블록 글자를 그릴 수 없을 때, 출력이 파이프나 로그로 갈 때는 `LIT · grok build` 한 줄만 나옵니다. `--no-color`나
  `NO_COLOR`가 있으면 색 없이 마크를 그립니다.

설치 프로그램은 `git init`, 훅 신뢰, 로그인, 모델 선택을 대신하지 않습니다. 이런 일과 API 키는
Grok Build에서 사용자가 직접 다룹니다.

## 잘 안 될 때

### 훅이 보이지 않을 때

Grok Build는 신뢰한 Git 프로젝트 루트에서만 프로젝트 훅을 실행합니다. 일반 폴더에서는 설치된 스킬과 규칙은 불러와도 훅은 0개로 남을 수 있습니다.

새로 만든 연습용 프로젝트라면 신뢰하기 전에 직접 `git init`을 실행하세요. 기존 저장소라면 실제 루트에서 Grok Build를 여세요. 설치 프로그램은 `git init`을 실행하거나 신뢰 설정을 바꾸지 않습니다.

Grok Build 1.0.13에서는 `grok --help`에 `--trust`가 없는데도 `grok --trust inspect --json` 한 번으로 신뢰와 점검이 함께 됐습니다. 다른 버전에서는 다르게 동작할 수 있습니다.

### 설치가 미리보기로만 끝날 때

설치 메시지를 읽어 보세요. `no files written`이 보이면 같은 줄에 `DRY RUN`, `NO COLOR`, `NON-INTERACTIVE` 가운데 어떤 이유인지 함께 나옵니다. 각각 어떤 경우인지는 [안전하게 설치하고 지우기](#안전하게-설치하고-지우기)에 정리해 두었습니다. 원인을 고쳐 다시 실행하고, 파일이 실제로 쓰였는지 확인한 뒤 다음 단계로 넘어가세요.

### 상태 행이 보이지 않을 때

Grok은 상태 행을 프로젝트나 플러그인 설정이 아닌 사용자나 관리자 설정에서 읽으므로, 사용자 범위로 설치해야 합니다(`install --user --status-line`). [상태 행 안내](https://docs.x.ai/build/features/status-line)를 확인하세요.

호스트의 한계와 확인 절차는 [상세 안내](./reference_ko-KR.md#검증)에 있습니다.
