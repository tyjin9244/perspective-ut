# Date and time format rules

Date and time format guide for Korean (ko-KR). Every date and time follows these rules. The formats are Korean, so examples stay in Korean (년 = year, 월 = month, 일 = day, 오전/오후 = a.m./p.m.).

---

## Usage rules

### Year

| Rule | Don't | Do |
|------|-------|-----|
| A 4-digit year is required | 26년 6월까지 [until June '26] | 2026년 6월까지 [until June 2026] |
| The current year may be omitted | 2025년 8월 8일 (if it's this year) | 8월 8일 [Aug 8] |

### Time

| Context | Recommended format | Example |
|------|----------|------|
| General UI | 12-hour (오전/오후 = a.m./p.m.) | 오후 6:00 [6:00 p.m.] |
| System/operations | 24-hour | 18:00 |

### Day of the week

Include the day of the week only **where it matters**, such as schedules and bookings.

```
Don't: 송금 완료 - 8월 8일(월) [Transfer complete - Aug 8 (Mon)]
Do: 송금 완료 - 8월 8일 [Transfer complete - Aug 8]

Don't: 예약 일시 - 8월 8일 [Booking - Aug 8]
Do: 예약 일시 - 8월 8일(월) [Booking - Aug 8 (Mon)]
```

### Ranges

Use a tilde (`~`) with **a space on each side**.

```
Don't: 8월 8일~10일
Don't: 8월 8일 - 10일
Do: 8월 8일 ~ 10일 [Aug 8 – 10]
```

### Patterns to avoid

| Don't | Do | Rule broken |
|-------|-----|----------|
| 26년 6월 | 2026년 6월 | No 2-digit years |
| 25.8.8 | 2025. 8. 8. | Numeric format missing spaces/full stops |
| 8월8일~10일 | 8월 8일 ~ 10일 | Missing spaces around the range sign |

---

## Date

| Context | Format | Example |
|---------|--------|---------|
| default | yyyy년 M월 d일 | 2025년 8월 8일 |
| weekday | yyyy년 M월 d일 EEEE | 2025년 8월 8일 월요일 |
| numeric | yyyy. M. d.(E) | 2025. 8. 8.(월) |
| no_year | M월 d일 | 8월 8일 |
| weekday_no_year | M월 d일(E) | 8월 8일(월) |
| numeric_no_year | M.d | 8.8 |

---

## Year and month

| Context | Format | Example |
|---------|--------|---------|
| default | yyyy년 M월 | 2025년 8월 |

---

## Month

| Context | Format | Example |
|---------|--------|---------|
| default | MMM | 8월 |
| full | MMMM | 8월 |

---

## Date and time

| Context | Format | Example |
|---------|--------|---------|
| default | yyyy년 M월 d일 오전/오후 h:mm | 2025년 8월 8일 오후 6:00 |
| timezone | yyyy년 M월 d일 오전/오후 h:mm z | 2025년 8월 8일 오후 6:00 KST |
| 24h | yyyy년 M월 d일 HH:mm | 2025년 8월 8일 02:22 |
| 24h_no_year | M월 d일 HH:mm | 8월 8일 02:22 |

---

## Time

| Context | Format | Example |
|---------|--------|---------|
| default | 오전/오후 h:mm | 오전 10:30 |
| seconds | 오전/오후 h시 mm분 ss초 | 오전 11시 11분 11초 |
| 24h_seconds | HH시 mm분 ss초 | 23시 11분 11초 |

---

## Countdown

| Context | Format | Example |
|---------|--------|---------|
| default | hh:mm:ss | 11:11:11 |

---

## Date range

### Default

| Case | Format | Example |
|------|--------|---------|
| Same month | M월 d일 ~ d일 | 8월 8일 ~ 10일 |
| Different months | M월 d일 ~ M월 d일 | 8월 8일 ~ 9월 12일 |
| Different years | yyyy년 M월 d일 ~ yyyy년 M월 d일 | 2025년 8월 8일 ~ 2026년 1월 2일 |

### With day of the week

| Case | Format | Example |
|------|--------|---------|
| Same month | M월 d일(E) ~ d일(E) | 8월 8일(월) ~ 10일(수) |
| Different months | M월 d일(E) ~ M월 d일(E) | 8월 8일(월) ~ 9월 12일(금) |
| Different years | yyyy년 M월 d일(E) ~ yyyy년 M월 d일(E) | 2025년 8월 8일(월) ~ 2026년 1월 2일(금) |

### Numeric

| Case | Format | Example |
|------|--------|---------|
| Same month | yyyy. M. d. ~ d. | 2025. 8. 8. ~ 10. |
| Different months | yyyy. M. d. ~ M. d. | 2025. 7. 14. ~ 8. 8. |
| Different years | yyyy. M. d. ~ yyyy. M. d. | 2025. 8. 8. ~ 2026. 1. 2. |

---

## Format symbols

| Symbol | Meaning | Example |
|------|------|------|
| yyyy | 4-digit year | 2025 |
| M | Month (no leading zero) | 8 |
| d | Day (no leading zero) | 8 |
| E | Short day of the week | 월, 화, 수 (Mon, Tue, Wed) |
| EEEE | Full day of the week | 월요일, 화요일 (Monday, Tuesday) |
| h | 12-hour hour (no leading zero) | 6 |
| HH | 24-hour hour (leading zero) | 02, 18 |
| mm | Minutes (leading zero) | 00, 30 |
| ss | Seconds (leading zero) | 11 |
| z | Time zone abbreviation | KST |
