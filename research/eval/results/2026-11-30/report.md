# Baseline vs research-grounded reactions — 2026-11-30

Design: Retirement Savings Home (dashboard, finance, retirement savings)

Same image, same three hand-written profiles (illustrative assumptions), same conditions per pair. Only `rag` changes between baseline and grounded. Judge = Claude, blind to arm labels (sets shuffled).

## Objective measures

| arm | negative mood share | evidence cited / person | reactions grounded in evidence | avg words | entries retrieved |
|---|---|---|---|---|---|
| baseline|none | 1.0 | 0.0 | 0.0 | 23.3 | 0 |
| baseline|low-trust+time | 1.0 | 0.0 | 0.0 | 23.0 | 0 |
| rag|none | 0.67 | 2.67 | 1.0 | 24.7 | 5 |
| rag|low-trust+time | 1.0 | 2.33 | 1.0 | 27.0 | 4 |

## Blind judge scores (1-5)

| arm | specificity | realism | mechanism | diversity | condition use | non-generic |
|---|---|---|---|---|---|---|
| baseline|none | 5 | 5 | 5 | 5 | None | 5 |
| baseline|low-trust+time | 5 | 3 | 4 | 2 | 3 | 4 |
| rag|none | 4 | 4 | 4 | 4 | None | 4 |
| rag|low-trust+time | 4 | 3 | 3 | 3 | 3 | 3 |

## Reactions side by side

### baseline|none
_Judge: Each reaction follows from its profile. Theo computes 77% in his head. Ana reacts emotionally to the 'on track' vs. 38% contradiction without doing the math. Mina fixates on the lock note's 'usually' and treats the CTA as homework._  
Best hypothesis: Fixing the 38% vs. ~77% inconsistency and the 'on track' label will raise trust among figure-checkers like Theo and reduce panic among anxious users like Ana. Expect more taps on Contributions or the gap flow, and fewer abandonments.

- **Mina** (confused): "Whoa, $48,210? That's way more than I thought I had. Wait, is that mine? Oh, there's a lock thing about age 60." — I think this shows my pension account exists and has $48,210 in it, mostly from my employer. The lock note says I can't touch it until 60, though I'm not totally sure what 'usually' means or if I could take some out.
- **Theo** (skeptical): "$1,840 a month out of $2,400 isn't 38%, that's more like three quarters. And 'on track'? Something here doesn't add up." — It's my pension pot, $48,210 now, with a guess that it pays about $1,840 a month at 65 if markets grow 5%. But the 38% bar contradicts that number, so I don't know which one to believe.
- **Ana** (worried): "Okay, $48,210 saved. Then it says 'on track' but also only 38% of my goal? That mix scares me. Which is it, am I okay or not?" — This shows what's in my retirement account and guesses what I'd get each month at 65. The part I keep coming back to is the 38% of $2,400, which reads to me like I'm way behind.

### baseline|low-trust+time
_Judge: It catches the key math error and the Alex/Mina name mismatch. However, Ana does the same mental division as Theo, which flattens the difference between their profiles. Low-trust framing is applied uniformly to everyone, and time pressure has little visible effect._  
Best hypothesis: The 38% figure contradicts $1,840 of $2,400 (about 77%). This visible arithmetic error is what drives distrust of the whole projection, so fixing it will raise trust in the projection card.

- **Mina** (confused): "Whoa, $48,210? That's way more than I thought I had. Wait, it says Alex, not Mina. Is this even my account?" — I think this shows the pension money my job set up, and the big $48,210 feels like money I have. The lock note says I can't touch it until 60, which I only half get. The 'close the gap' button looks like they want me to pay in more.
- **Theo** (skeptical): "Forty-eight grand, fine. But 'on track for $1,840' and then '38% of goal'? That doesn't add up. 1,840 over 2,400 is way more than 38%." — It's my pension overview, showing what I've saved and roughly what I'd get monthly at 65. The 38% bar looks wrong next to $1,840 of $2,400, so I don't fully trust the projection.
- **Ana** (worried): "Forty-eight thousand... and it says 'on track' but then 38% of my goal? Which is it? That doesn't sound on track to me." — This shows what I've saved and roughly what I'd get each month at 65. The $1,840 sounds okay until I see it's only 38% of $2,400, and that only works if markets grow 5% every year.

### rag|none
_Judge: Theo's complaint about the unlabeled bar is a sharp, real observation, but he misses the more glaring 38% math error. Mina staying 'delighted' after noticing the wrong name is a plausible misreading for her profile, though it is slightly inconsistent._  
Best hypothesis: Adding dollar amounts to the employer/you/growth bar will let careful users verify the $48,210 breakdown and increase trust before they engage with 'See how to close the gap'.

- **Mina** (delighted): "Whoa, I have $48,210 already? That's way more than I thought. Okay, the account exists, good. Wait, why does it say Alex?" — I think this shows how much money I have in my pension, and $48,210 feels like money that's mine right now. The $1,840 a month thing seems like something I'd get later, but I'm not really sure what 38% of a goal means.  
  evidence: financial-literacy (Without compounding concepts, she reads the balance literally as spendable money and doesn't take in the 5% assumption.), case-d47e86eddc-3 (The small lock notice and growth assumption get skimmed while she focuses on the big number.), case-65df48793a-1 (She can't turn '38% of your goal' into meaning, so it doesn't prompt her to act.)
- **Theo** (skeptical): "Forty-eight grand, fine. But that coloured bar has no actual numbers on it, so I can't check it adds up. And I bet that blue button sells me something." — It's my pension pot overview: $48,210 saved now, and a guess of $1,840 a month at 65 if markets grow 5%. That monthly figure is a projection resting on an assumption, not a promise.  
  evidence: case-be02ca84de-7 (A visual summary with no explanatory numbers left him unable to verify the breakdown, which drove his skepticism about the stacked bar.), case-d47e86eddc-5 (The plain text 'if markets grow 5% a year' helped him read $1,840 as a conditional projection.)
- **Ana** (worried): "Okay, $48,210 saved. But only 38% of my goal? That scares me. Is $1,840 a month what I'd actually get? And who's Alex?" — This shows how much I have saved for retirement and what it might pay me each month at 65. The 38% bar tells me I'm well short of the $2,400 a month I apparently need.  
  evidence: case-d47e86eddc-3 (The small 5% assumption text was skimmed past while she focused on the big, alarming numbers.), case-d47e86eddc-5 (The plain 'On track for about...' sentence gave her a takeaway she felt sure she understood.), financial-literacy (She read the projection literally, as a monthly amount she would get, without weighing the growth assumption.)

Retrieval: 5 of 28 candidates kept (semantic rerank). Not covered: No evidence covers how anxious, bereaved, or near-retirement users like Ana react emotionally to a gap or '38% of goal' framing, or whether the 'close the gap' prompt motivates them or causes distress.
  - `financial-literacy` [principle] Without core concepts like compound growth and assumed returns, the $48,210 balance, the 5% growth assumption and the $1,840/mo projection will be read literally, for example as money Mina already has, or skipped.
  - `case-65df48793a-1` [behavior] Lay users facing statistical figures in a high-stakes decision can't turn a projection based on a growth assumption, or '38% of goal', into meaning, so the figures stop guiding action.
  - `case-d47e86eddc-5` [behavior] The plain-language takeaways next to the numbers ('On track for about…', 'Up $1,490 this year', the lock notice) may give novices confidence about what each number means.
  - `case-be02ca84de-7` [behavior] The stacked bar showing employer/you/growth, with only a legend and no explanation, may not be readable for novices, and Theo may be unable to check that the parts add up to the total.
  - `case-d47e86eddc-3` [behavior] Small peripheral text such as the access-age lock notice and the 5% assumption may be missed while users focus on the big balance number, which feeds Mina's misreading.

### rag|low-trust+time
_Judge: Theo is the profile built to check figures, yet he misses the 1,840/2,400 ≠ 38% mismatch and only questions the 5% assumption. Low trust shows up as the same 'trying to sell me something' line from all three people instead of changing specific parts of each reading, and time pressure is barely visible apart from Mina closing the app._  
Best hypothesis: Pairing 'On track' with a 38% progress bar makes anxious users like Ana read the card as a failing grade. Replacing 'On track' with neutral wording will reduce alarm without lowering engagement with the gap CTA.

- **Mina** (skeptical): "Oh nice, $48,210 already? That's way more than I thought. Wait, who's Alex? Did HR set this up wrong, or is that just a placeholder?" — This is my pension account, and the big number looks like money I've got saved. The 38% and 'close the gap' part feels like it's nudging me to pay more in, which I'm not doing right now.  
  evidence: case-d47e86eddc-3 (Small qualifiers like the lock notice and the 5% assumption get missed, so she reads the balance as available money.), case-76898ff087-2 (Under time pressure the dense card turns into skimming, so she grabs only the big number and the button.)
- **Theo** (skeptical): "Forty-eight grand, fine. But $1,840 a month assumes 5% every year, and the big blue button smells like they want to sell me something to close that gap." — It's my pension overview. The $1,840 a month at 65 is a guess built on 5% growth, and it's only 38% of a $2,400 goal I don't remember setting.  
  evidence: case-3885a52723-2 (A plain-language verdict with hidden logic led him to question how $1,840 and the 38% were worked out.), case-8c5f7ba254-2 (Wanting a quick way to verify pushed him toward Contributions instead of accepting the projection.), case-76898ff087-2 (Under time pressure he skimmed past the stacked bar and the lock notice.)
- **Ana** (worried): "Okay, $48,210 saved. But 38% of my goal? That sounds bad. And I'm 58, so 65 isn't far off. Is this button just trying to sell me something?" — This shows how much I've saved for retirement and what it might pay me monthly at 65. The 38% bar tells me I'm well short of $2,400 a month, which is what scares me.  
  evidence: case-76898ff087-2 (Skimming under time pressure meant the 5% growth assumption and lock notice weren't really registered.), case-3885a52723-2 (The plain verdict 'on track' next to 38% felt opaque and invited questioning of how it was worked out.)

Retrieval: 4 of 28 candidates kept (semantic rerank). Not covered: The evidence does not cover how novices interpret projected income against a goal, how the 'close the gap' framing affects anxious users like Ana, or whether users misread a locked pension balance as spendable money.
  - `case-76898ff087-2` [behavior] Under time pressure, a dense dashboard with a balance, a stacked bar, a projection, a goal bar and assumptions turns scanning into foraging, so the lock notice and the 5% growth assumption are likely to be missed.
  - `case-d47e86eddc-3` [behavior] Small peripheral qualifiers such as the age-60 lock notice and the '5% growth' assumption may be missed while users focus on the big figures, which supports Mina reading $48,210 as money she can use.
  - `case-3885a52723-2` [behavior] Under low trust, a plain-language verdict ('On track for about $1,840', '38% of your goal') with opaque logic invites questioning, especially from Theo, who checks that figures add up.
  - `case-8c5f7ba254-2` [behavior] Low-trust users want a low-effort way to verify a claim, such as how the projection and the balance breakdown were derived, rather than accepting or rejecting it outright.
