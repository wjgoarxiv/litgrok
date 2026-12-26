# `lit now` (`lit adhd` is the same): where things stand and what the user has to do

The user looked away and wants to know within ten seconds where things are and whether anything waits for them. This
file is all the answer needs; leave the long `SKILL.md` closed.

## Pick the range yourself, never ask which

- **A detail word** (`detail`, `자세히`, `상세`, `세션별`) after `lit now`, `lit adhd` or another status word: run
  `node <SKILL_ROOT>/scripts/rewind.mjs --brief --detail --lang <ko|en>` once, in any session, and print it as drawn.
- **`--here`, `--since 7d` or `--max 5`** after the word: the card below with those options, in any session.
- **This session has done, or been asked, real work**, also before a compaction or a resume: answer about this session
  in the five parts below.
- **The question is all there is** (at most with other status questions): run
  `node <SKILL_ROOT>/scripts/rewind.mjs --verdict --lang <ko|en>` once and print the card exactly as drawn. `SKILL_ROOT`
  is the folder above this `references/`. A bare `go` afterwards takes the step the card offers. If the script fails,
  say `BLOCKED:` and why.

Language: the one the prompt names (`--en`, 영어로) or is written in; a bare `lit now` or `lit adhd` names none, so take
the one you answer this user in. Anything but Korean gets `en`.

Any typed status word opens with the line `✺ **LIT IGNITED · lit-now** ✺`. A plain question gets no banner.

## Rules

- Read-only. Start, write, approve, push, pause and end nothing. The question answers no approval that is still open.
- It stops nothing either: after the answer, go on with the work that was running, in the same turn.
- Take the facts from this conversation, the plan file that is running (its ticked rows), helpers and background
  commands still running, and steps that wait for an approval. Check what is cheap to check instead of remembering it,
  with at most two quick read-only checks.

## The answer: five parts, at most about 25 lines, in the user's language

1. One bold sentence: where it stands.
2. A plain-text block with one line per stage: name, a bar of ten cells, state (done, now, waits for you, not started),
   and `<<<` at the current one. A bar shows something counted, such as ticked rows or passed checks. Without a count,
   write the state and leave the bar out.
3. What is happening now, in one to three short sentences. Trouble comes first and is said plainly.
4. **What you do now**: the exact words to type or the one decision, or "nothing, you can wait". Never leave this part
   out. At most two choices, with the one you would pick.
5. Time left, only when it was measured or a tool reports it. Otherwise say what it waits for.

Use short everyday words. No file paths, commit ids, test counts or internal names unless the user has to type them.
Asked only one thing ("내가 뭐하면 돼?", "ETA?"), lead with that part; with a single stage, part 2 may go.

## Examples

**검색 기능은 다 만들었고, 지금 마지막 점검을 하고 있어요.**

```
화면 만들기   ██████████  끝
검색 연결     ██████████  끝
점검          ████████░░  지금 (5개 중 4개 통과)  <<<
배포                      당신을 기다림
```

느린 검색어 하나가 처음에 실패해서 고쳤고, 지금은 통과합니다.

**지금 할 일:** 없어요, 기다리면 됩니다. 점검이 끝나면 배포해도 되는지 물어볼게요.

남은 시간은 재지 않았어요. 마지막 점검 하나를 기다리는 중입니다.

---

**The price table is ready, but I need one decision before I can finish.**

```
Read the old prices   ██████████  done
Build the new table   ██████████  done
Rounding                          waits for you  <<<
Send                              not started
```

Two prices end in half a cent, so the total depends on how they are rounded.

**What you do now:** type `round up` or `round down`. I would round up; last year's table did.

Nothing is running. It waits for your answer.

## Traps

- A percent or a time that nobody measured.
- Treating the question as a new task and leaving the running work behind.
- Calling something done because someone said so. Say what was checked and what was not.
