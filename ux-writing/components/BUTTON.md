# Button

> This guide is for writing **Korean** UI copy, so the examples stay in Korean, with English glosses in brackets.

A button is the verb of the screen. Write it so people can predict what pressing it does, or where it takes them.

---

## Basic form

**Use the gerund form `-하기` ("do ~").**

| Button type | Form | Length |
|----------|------|--------|
| Large button (no space limit) | `-하기` | Up to 10 characters (within 2 lines in large-text mode) |
| Small button (limited space) | A noun is allowed (송금 [transfer], 이동 [go], 공유 [share]) | Up to 5 characters recommended |

---

## Patterns to avoid

### 1. A button whose result you can't predict

```
Don't: 확인 [OK]
Do: 알아보기 [Find out], 한도 확인하기 [Check my limit]
```
`확인` [OK] is used out of habit. Rewrite it with the user as the subject and the thing they act on as the object. Exception: `확인` is fine as a dialog's primary button.

### 2. Putting a status on a button

```
Don't: [Button] 기회 3회 [3 chances]
Do: [Badge] 기회 3회 [3 chances]
```
Results and conditions rather than actions (an amount you can get, a benefit, attempts left) go in a badge. Don't use a button and a badge for the same thing.

### 3. Mixing forms on one screen

```
Don't: 할인 받기 [Get discount] / 쿠폰 받기 [Get coupon] / 점수 확인 [Score check]
Do: 할인 받기 [Get discount] / 쿠폰 받기 [Get coupon] / 순위 보기 [See ranking]
```
Mixing gerund and noun forms breaks consistency. Pick one.

### 4. Repeating button copy

```
Don't: [Title] 최저가 찾고 사료 받기 [Find the lowest price and get pet food]
       [List] 사료 1개 / 사료 1개 / 사료 1개 [1 pet food / 1 pet food / 1 pet food]

Do: [Title] 최저가 찾고 사료 1개 받기 [Find the lowest price and get 1 pet food]
    [List] > / > / >
```
Move repeated copy up to the title. Exception: sensitive actions such as cancelling or sending money may repeat, for clarity.

### 5. Continuing the sentence before the button

```
Don't: [Text] 대출 홈 방문하고 [Visit the loan home and] [Button] 퍼즐 받기 [get a puzzle piece]
       [Text] 대출 혜택 알림받고 [Get loan benefit alerts and] [Button] 퍼즐 받기 [get a puzzle piece]

Do: [Text] 대출 홈 구경하기 [Look around the loan home] [Arrow] >
    [Text] 대출 혜택 알림 받기 [Get loan benefit alerts] [Arrow] >
```
The text must be a complete sentence without the button. Otherwise the sentence can break when translated into other languages.

### 6. Spacing errors

```
Don't: 자세히보기
Do: 자세히 보기 [See details]
```

---

## Dialog secondary button

**Always use `닫기` [Close].**

```
Don't: 취소 [Cancel]
Do: 닫기 [Close]
```
`취소` [Cancel] can suggest cancelling something rather than closing.

---

## Sentence-style buttons

Use sentence-style buttons (`확인했어요` [I've checked], `알겠어요` [Got it]) only at the end of a flow, or when the branding effect is clear.

**Caution**: sentence-style buttons can feel like the provider is putting feelings in the user's mouth. Don't hijack people's emotions with copy that hasn't been properly tested.

---

## Review checklist

1. Can people predict what happens when they press it?
2. Is the form (gerund/noun) consistent on the screen?
3. Are statuses in a badge, not a button?
4. Is there no unnecessary repetition?
5. Is the text before the button complete without it?
