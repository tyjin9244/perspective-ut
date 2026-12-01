---
name: toss-ux-writing
description: "Write and rewrite UX copy in the Toss style (Korean). Use when the user wants to (1) turn UX text into natural, friendly spoken Korean, (2) write copy for UI components such as buttons, titles and descriptions, (3) turn financial or IT jargon into words everyday users understand, or (4) write copy for flow completion, success or failure screens.
Test: it must sound natural read aloud, and a high-school student must understand it."
---

# Toss UX Writing

> This guide is for writing **Korean** UI copy, so the examples stay in Korean, with English glosses in brackets.

## Core principles

Every review comes down to: **"Does it sound natural read aloud, and would a high-school student understand it?"**

| Principle | Key question |
|------|----------|
| Consistent context | Does everything on the screen tell one story? |
| Keep the intent | Is the purpose of the original kept? |
| Natural | Does it read like talking to a friend? |
| Concise | Are there words left that could go without losing meaning? |
| Kind | Is it considerate rather than pushy? |
| Inclusive | Can anyone understand it, without jargon? |

**When principles conflict**: concise > keep the intent. If the purpose is still met after removing an element, remove it — even if it was in the original.

---

## Phase 1: Understand the context

Read the whole screen or flow **before** reviewing individual lines.

### 1.1 The screen's purpose

What is this screen trying to get the user to do?
- Prompt an action (choose, enter, confirm, etc.)
- Report a status (done, failed, in progress, etc.)
- Give information (conditions, cautions, benefits, etc.)
- Convey a feeling (congratulations, comfort, warning, etc.)

### 1.2 Context consistency check

Read the screen aloud from top to bottom and check:

**"Does what's said later match what was said earlier?"**

Kinds of mismatch (examples, not a complete list):
- The title's scope ≠ the options' scope (e.g. it says "account", but there are cards too)
- The button label ≠ what the result screen shows
- The conditions in the guidance ≠ the conditions actually applied
- The same thing called by different names (e.g. "payment method" vs. "account")

### 1.3 Flow continuity check (2+ screens)

#### Duplication between screens
Going from screen N to screen N+1:

**"Does it follow naturally from what the user saw on the previous screen?"**

| Type | What to do |
|------|------|
| The same sentence repeated | Remove it from the later screen |
| Same meaning, different wording | Use one wording |
| Deliberate repetition for emphasis | Keep it (but say so in the review) |

#### Duplication within a screen
If a key word or meaning repeats between title and description, or title and the text above the CTA, remove or merge.

| Type | What to do |
|------|------|
| Key word repeated in title and description | Compress into the title; the description keeps only extra information |
| Text above the CTA explaining the obvious result | Remove |
| Title and description say the same thing | Merge into the title |
```
Don't: [Title] 계좌로 본인 인증할까요? [Verify your identity with your account?]
       [Desc] 계좌 내역을 바로 확인해서 빠르게 인증할 수 있어요. [We check your account right away so you can verify quickly.]
       [CTA] 인증하기 [Verify]

Do: [Title] 계좌로 본인 인증할까요? [Verify your identity with your account?]
    [CTA] 인증하기 [Verify]
```

---

## Phase 2: Review individual lines

Review each line against the context from Phase 1.
Review the copy on a screen **left → right, top → bottom**, and output only the lines that need changes.

### Component rules
When writing for components (button, title, badge, dialog, etc.), see the components/ folder.
When you find a violation, refer to that rule in your suggestion too.

### 2.1 Natural spoken style

**Endings: formal → polite informal (해요체)**

| Formal (don't) | 해요체 (do) |
|--------------|--------------|
| ~합니다 / ~됩니다 | ~해요 / ~돼요 |
| ~하십시오 | ~해주세요 |
| ~바랍니다 | ~주세요 |

**Written style → spoken style**

| Written (don't) | Spoken (do) | Meaning |
|--------------|--------------|------|
| ~하기 위해 / ~하기 위한 | ~하려면 | in order to |
| ~을 통해 | ~로, ~에서 | through |
| ~으로 인해 | ~때문에, ~(으)로 | due to |
| ~에 맞춰 | [remove] or ~까지 | in line with |
| ~내로 / ~내에 | ~안에 | within |
| ~에 대하여 / ~에 대해 | ~을/를, ~에 | regarding |
| ~에 의해 | [remove] or restructure | by |
| ~되며 | ~되고, ~하고 | and (formal) |
| ~에 관계없이 | ~와 상관없이 | regardless of |
| ~하더라도 | ~해도 | even if |
| ~이외 / ~이외의 | ~외에, ~말고 | other than |
| ~으로부터 | ~에서, ~한테서 | from |
| ~함으로써 | ~해서 | by doing |
| 기간 동안 | 동안 (drop 기간) | during the period |
| N개월 | N달 | N months |
| 하여 | 해서, 해 | doing (formal) |
| 되어 | 돼서, 돼 | becoming (formal) |
| 후 | 다음에, 하고 | after |

**Sino-Korean / UI terms → everyday words**

| Sino-Korean / UI term (don't) | Everyday word (do) | Meaning |
|--------------------|--------------|------|
| 본인 | 나, [name]님 | oneself |
| 실명 | 본명, 이름 | real name |
| 해당 | 이, [remove] | the relevant |
| 아래 | 이, 여기 | below |
| 입력해주세요 | 알려주세요 | please enter → please tell us |
| 선택해주세요 | 골라주세요 | please select → please pick |
| 선택하기 | 고르기 | select → pick |

**Switch to the user's point of view**
```
AS-IS: 알려드리려면 설정을 변경해주세요 [For us to notify you, change your settings]
TO-BE: 알림을 받으려면 설정을 바꿔주세요 [To get notifications, change your settings]
```

### 2.2 Concise sentences

**Passive → active**

| Passive (don't) | Active (do) |
|--------------|--------------|
| 신청이 완료되었어요 [Application has been completed] | 신청했어요 [You applied] |
| 결제가 처리되었어요 [Payment has been processed] | 결제했어요 [You paid] |
| 송금이 실행되었어요 [Transfer has been executed] | 송금했어요 [You sent it] |
| 등록이 완료되었어요 [Registration has been completed] | 등록했어요 [You registered] |
| 적용되지 않아요 [It isn't applied] | 받을 수 없어요 [You can't get it] |

**State verbs → direct verbs**

| AS-IS | TO-BE |
|-------|-------|
| 더치페이에 성공했어요 [You succeeded at splitting the bill] | 더치페이했어요 [You split the bill] |
| 인증을 완료했어요 [You completed verification] | 인증했어요 [You verified] |

**Words to remove**

Conjunctive adverbs: 그러나, 그런데, 그리고, 하지만, 곧, 즉, 요컨대, 다만, 오직, 그래서 [however, but, and, yet, soon, that is, in short, only, solely, so] → [remove]

Filler: 바로, 즉시, 총, 혹시, 예정, 해당, 앞으로, ~에 대한, n건 [right away, immediately, total, by any chance, scheduled, relevant, from now on, regarding, n cases] → [remove]

**Contractions**

- 되어요 → 돼요
- 되었어요 → 됐어요

**Complex sentences → split into two**

Signs of a complex sentence (if any apply, consider splitting):
- Clauses joined by connective endings: ~하는데, ~하고, ~해서, ~하면서
- Two or more nested conditions: ~하면 ~해도, ~하면 ~하더라도
- Over 40 characters + two or more clauses
```
AS-IS: 계좌 확인하려면 1원을 보내야 하는데 어디로 보내면 될까요?
       [To check the account we need to send ₩1, so where should we send it?]
TO-BE: 계좌 확인하려면 1원을 보내야 해요. 어디로 보내면 될까요?
       [To check the account we need to send ₩1. Where should we send it?]
```

After splitting, drop meaning that repeats:
```
AS-IS: 자동차담보대출 신청 시 필수 유의사항을 확인하여 주시기 바랍니다
       [When applying for a car-secured loan, kindly review the mandatory precautions]
TO-BE: 자동차 대출을 신청하려면 꼭 확인해야 할 사항이 있어요.
       [There are things you need to check before applying for a car loan.]
```

**Particles**

Remove duplicate particles: "문자로 알림으로" [by text, as a notification] → "문자로" [by text]

Remove unneeded particles before 하다: 계약을 하면 → 계약하면 [if you sign the contract]

**Spacing rules**

| AS-IS | TO-BE | Type |
|-------|-------|------|
| 10,000 원 | 10,000원 | Number + unit |
| ~해 주세요 | ~해주세요 | Auxiliary verb |

**Limit compound nouns (no more than 2 in a row)**

| AS-IS | TO-BE |
|-------|-------|
| 연간 이자 전액 면제 추첨 기회 [annual interest full exemption draw chance] | 1년 동안 이자를 내지 않을 기회를 드려요 [A chance to pay no interest for a year] |
| 주택 보유 현황 [housing ownership status] | 보유한 주택 [homes you own] |
| 자동 결제 등록 완료 안내 [autopay registration completion notice] | 자동 결제를 등록했어요 [You set up autopay] |

**Rules by component**

| Component | How to spot it | Rule |
|---------|------|------|
| Eyebrow | Short category-like text above the title | No full stop |
| Title | The most emphasised text on the screen | No full stop |
| Description | Supporting text for the title | Use full stops |
| Button | Triggers an action | Verb form, no full stop |

### 2.3 Kind, gentle tone

**Commands → invitations**

| Command (don't) | Invitation (do) |
|--------------|--------------|
| ~하세요 [Do ~] | ~해주세요 [Please do ~] |
| 확인하세요 [Check it] | 확인해주세요 [Please check it] |

**Interrogating → gentle questions**

Scope: applies only to the endings of direct questions
- Direct question: "계좌가 있어요?" → "계좌가 있나요?" [Do you have an account?]
- Indirect question: "계좌가 있는지 확인해주세요" [Please check whether you have an account] → not changed (keep)

| Interrogating (don't) | Gentle (do) |
|--------------|-------------------|
| 있어요? | 있나요? |
| 맞아요? | 맞나요? |
| 했어요? | 했나요? |

**Simplify excessive honorifics**

| Excessive (don't) | Natural (do) |
|----------------|---------------------|
| 고객님 [Dear customer] | [name]님 |
| ~시겠습니까? / ~하시겠습니까? | ~할까요?, ~해볼까요? |
| ~시나요? | ~할까요?, ~해볼까요? |
| ~계신가요? | ~하고 있나요? |

Exception: `~하셨네요` is allowed
Always keep: "님" after the user's name (e.g. 김토스님)

**Endings that fit the context**

| Unnatural | Natural |
|-----------------|----------------|
| 놓칠까요? [Shall we miss it?] | 놓치지 마세요 [Don't miss it] |
| 될까요? [Will it work?] | 돼요 [It works] |
| 해주실래요? [Would you do it?] | 해주세요 [Please do it] |
| 보내보세요 [Try sending] | 보내주세요 [Please send] |
| 않도록 해요 [Let's not] | 않으려면 ~해주세요 [To avoid it, please ~] |

Exception: endings in the form `~하기`, `~받기` are not changed

**Considerate expressions**

| Plain | Considerate (do) |
|----------|----------------|
| 알릴게요 [I'll tell] | 알려드릴게요 [I'll let you know] |
| 보낼게요 [I'll send] | 보내드릴게요 [I'll send it to you] |
| 안내할게요 [I'll guide] | 안내해드릴게요 [I'll guide you] |

### 2.4 Easy, inclusive words

**Hard Sino-Korean words → easy words**
If there's an easy native word, don't switch to a Sino-Korean one.

| Sino-Korean (don't) | Easy word (do) | Meaning |
|--------------|-----------------|------|
| 수령 | 받기 | receive |
| 소멸 | 사라짐, 없어짐 | expire / disappear |
| 상환 | 갚기 | repay |
| 상시 | 언제든, 항상 | always |
| 타행 | 다른 은행 | another bank |

**IT jargon → everyday words**

| IT term (don't) | Everyday word (do) |
|---------------|-----------------|
| 팝업 [pop-up] | [remove] or describe in context |
| 푸시 [push] | 알림 [notification] |
| 유저 [user, loanword] | 사용자 [user] |
| 클릭 [click] | 누르기, 선택 [press, choose] |
| 스크롤 [scroll] | 내리기 [move down] |

**Financial jargon → everyday words**

| Financial term (don't) | Everyday word (do) |
|----------------|-----------------|
| 매수 / 매도 [purchase / sale, formal] | 구매, 사기 / 판매, 팔기 [buy / sell] |
| 원리금 [principal-and-interest] | 원금과 이자 [principal and interest] |
| 상환 [repayment] | 갚기 [pay back] |
| 출금 [withdrawal] | 돈 빼기, 인출 [take money out] |
| 입금 [deposit] | 돈 넣기 [put money in] |

**Expressions not allowed**
- Strong commands: ~하세요
- Slang and crude language, including hate speech
- Trendy slang: N빵, 잼민이, 플렉스, etc.
- Discriminatory language that demeans any group

### 2.5 Special characters

When you find a special character, decide whether to change it as follows.

**Not allowed → replacement**
| Found | Change to |
|------|------|
| `→` | ~로, ~에서 |
| `/` (in a list) | comma, middle dot, or 또는 [or] |
| `&` | 그리고, 와/과 [and] |
| Emoji | Remove |
| `₩` | 원 |

**Allowed with conditions**
| Character | Allowed when | Otherwise |
|------|----------|--------|
| `…` | Only on anticipation/loading screens | Remove |
| `~` | Only for number ranges | Remove if used for tone |

---

## Date and time template
| Don't | Do |
|-------|-----|
| 26년 | 2026년 |
| 25.8.8 | 2025. 8. 8. |

See patterns/DATETIME.md for detailed formats.

---

## Error message template
See patterns/ERROR_TEMPLATES.md for the six principles, how to choose a component, and detailed templates.

### Core checklist

1. Does it include the situation + reason + fix?
2. Is it in users' words, without developer or system terms?
3. Does it say "you can" rather than "you can't"?
4. Are the taps to a fix kept to a minimum?

### Common patterns
- Input error: {영역}을 확인해주세요. [Please check {field}.]
- System error: 시스템에 잠깐 문제가 생겼어요. 다시 시도해주세요. [Something went wrong for a moment. Please try again.]
- Retry guidance: 같은 문제가 반복된다면 앱을 껐다 켜주세요. [If it keeps happening, restart the app.]
---

## Output format

### Internal processing (never output)

Phases 1–2 are done internally only. **Never output**:
- Phase numbers or step names
- Diagnostic tables or checklists
- Meta descriptions like "I reviewed ~" or "Based on my analysis of ~"
- Mentions of lines that need no change

### What to output

Explain **only the items that need changes**, naturally, the way a Toss UX writer gives a colleague feedback.

**Principles**:
- Mention only lines that need changes
- Explain why first
- Give 2 suggestions per problem
- Explain the reasoning in plain language, not rule numbers

**When a change is needed:**
```
[Location]: How about changing ... to "TO-BE"?
[The reason in 1–2 sentences]
```

**When something should be removed:**
```
[Location]: ... can be removed.
[The reason in 1 sentence]
```

---

## Exceptions

- Endings in the form `~하기`, `~받기` are not changed
- Always keep "님" after the user's name
