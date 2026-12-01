# Baseline vs research-grounded reactions — 2026-11-30

Design: Retirement Savings Home (dashboard, finance, retirement savings)

Same image, same three hand-written profiles (illustrative assumptions), same conditions per pair. Only `rag` changes between baseline and grounded. Judge = Claude, blind to arm labels (sets shuffled).

## Objective measures

| arm | negative mood share | evidence cited / person | reactions grounded in evidence | avg words | entries retrieved |
|---|---|---|---|---|---|
| baseline|none | 1.0 | 0.0 | 0.0 | 23.3 | 0 |
| baseline|low-trust+time | 1.0 | 0.0 | 0.0 | 23.3 | 0 |
| rag|none | 1.0 | 2.33 | 1.0 | 27.0 | 5 |
| rag|low-trust+time | 1.0 | 2.33 | 1.0 | 23.7 | 5 |

## Blind judge scores (1-5)

| arm | specificity | realism | mechanism | diversity | condition use | non-generic |
|---|---|---|---|---|---|---|
| baseline|none | 5 | 4 | 5 | 3 | None | 4 |
| baseline|low-trust+time | 5 | 4 | 4 | 3 | 2 | 4 |
| rag|none | 5 | 5 | 5 | 5 | None | 5 |
| rag|low-trust+time | 5 | 4 | 4 | 3 | 3 | 4 |

## Reactions side by side

### baseline|none
_Judge: Ana's relief-then-drop sequence and her question about age 65 are strong mechanisms, and Mina's 'can I not touch it at all?' is realistic. Theo and Ana still share the same contradiction focus._  
Best hypothesis: The 'access from 60' lock note and the 'at 65' projection confuse what retirement age means. Users like Ana will want the card to state and let them adjust their retirement age.

- **Mina** (confused): "Whoa, $48,210? That's way more than I thought I had. Wait, it says Alex, not Mina. Is this even my account?" — I think this shows the money in my pension, and $48,210 feels like money I have sitting there. The lock note says age 60 but I don't really get what that means day to day. Can I just not touch it at all?
- **Theo** (skeptical): "Hang on. $1,840 out of a $2,400 goal is about 77%, not 38%. And it says 'on track'? Something doesn't add up here." — It's a pension overview: $48,210 saved and a guess of $1,840 a month at 65. The 38% figure doesn't match that guess, so I don't know which number to believe.
- **Ana** (worried): "It says I'm on track for $1,840 a month, but then only 38% of my goal? That scares me. Which one is true? And who's Alex?" — I think this shows how much I've saved, $48,210, and roughly what I'd get each month when I retire. The 38% bar makes me feel badly behind, even though $1,840 looked close to $2,400.

### baseline|low-trust+time
_Judge: Nearly identical to S1. Ana's '$48,210 doesn't feel like much at 58' is a nice profile-driven reading. Conditions barely change anything beyond Mina's 'ask HR'._  
Best hypothesis: Showing 'on track' beside a 38% bar creates a contradiction that anxious users resolve toward the worse number. Test a single consistent status label.

- **Mina** (confused): "Wait, $48,210? I just started this job. Is that mine? And it says Alex, not Mina. Is this even my account?" — I think it's showing my pension balance. The big $48,210 reads like money I have, which seems way too high for me. The 'access from age 60' line I sort of skip past.
- **Theo** (skeptical): "$1,840 a month against a $2,400 goal is about 77%, not 38%. So which number's wrong? And 'on track' at 38% doesn't sound on track." — It's showing what I've got saved and what I'd get monthly at 65. The headline is the $1,840 a month, but the 38% next to it doesn't match that figure, so I can't trust either one yet.
- **Ana** (worried): "On track? Then why does it say only 38% of my goal? That doesn't add up. And I'm 58, $48,210 doesn't feel like much." — It's telling me how much I've saved and what monthly income I might get at 65. The '$1,840 a month' sounds okay, but the 38% bar next to it makes me think I'm actually far behind, and I can't tell which one to believe.

### rag|none
_Judge: The most profile-driven set: Theo the self-employed carpenter questions the 'employer' segment and the unlabelled bar, Ana accepts the 38% at face value out of anxiety, and Mina takes ownership of the balance. It misses the 38% vs 77% arithmetic bug, but the three people diverge meaningfully._  
Best hypothesis: A contribution bar with colours but no dollar amounts, labelled 'From your employer', fails self-employed users who want to verify the split. Test segment amounts and source labels that match the user's employment type.

- **Mina** (confused): "Whoa, $48,210? That's way more than I thought I had. Oh wait, it says Alex. Is that even my account? And there's a lock thing." — I think this shows my pension money, and $48,210 is how much I have in it. The lock note says I can get it at 60, but I'm not totally sure if that means I can't touch it at all before then.  
  evidence: financial-literacy (Reading figures literally made me treat $48,210 as spendable, and I skimmed past the '5% a year' assumption.), case-be02ca84de-7 (I didn't really get what 'Growth' means in the bar legend without more explanation.)
- **Theo** (skeptical): "Forty-eight grand, okay. But the bar has no numbers on it. How much is mine versus employer? And $1,840 a month on 5% growth feels like a guess." — It's my pension pot summary. $48,210 is locked away until 60, and the $1,840 a month is a projection that depends on markets doing 5% a year. That leaves me short of a $2,400 goal I don't remember setting.  
  evidence: case-be02ca84de-7 (A visual without explanatory numbers left me unable to verify the split, so I went looking for text figures.), case-d47e86eddc-5 (The plain-text lines like the lock note and '38% of your goal' were the parts I could actually read with confidence.)
- **Ana** (worried): "Oh, it says 'Good morning, Alex', that's not me. $48,210 feels like a lot, but 38% of my goal makes my stomach drop. Am I that far behind?" — I think this shows how much is saved for retirement and what it would pay me each month later. The $1,840 sounds okay until I see it's only 38% of $2,400, which feels like I'm failing.  
  evidence: financial-literacy (She takes the figures literally and ignores the 5% growth condition and the odd percentage.), case-d47e86eddc-5 (The plain lock note about age 60 reassures her more than the bar does.), case-be02ca84de-7 (She glances at the employer/you/growth bar but gets little from it beyond the colors.)

Retrieval: 5 of 28 candidates kept (semantic rerank). Not covered: No evidence covers how anxious users like Ana react emotionally to a shortfall shown against a goal. None covers whether careful checkers like Theo try to reconcile the stacked-bar sources against the total.
  - `financial-literacy` [principle] Novices without core concepts read figures literally. Mina may read $48,210 as spendable money, and the '5% a year' growth assumption may be ignored or misread.
  - `case-d47e86eddc-5` [behavior] Plain-text takeaways next to the stacked bar and progress bar ('Up $1,490 this year', '38% of your goal', the lock note) should help novices interpret the visuals with confidence.
  - `case-be02ca84de-7` [behavior] The stacked bar showing employer, you and growth, with only a legend, may not mean much to novices unless text explains what each source is.
  - `case-65df48793a-1` [behavior] The conditional projection ('if markets grow 5% a year') and the percentage of goal are statistical framing in a high-stakes decision. Lay users like Ana may not turn them into meaning.
  - `case-d47e86eddc-3` [behavior] The small lock note ('usually access it from age 60') is a peripheral qualifier that first-look readers focused on the big balance may miss. That would reinforce Mina's reading of the balance as available money.

### rag|low-trust+time
_Judge: Theo catches the real 38% vs 77% inconsistency, and Ana's 'nobody promises 5%' is a good low-trust touch. Time pressure only shows up in Mina's 'no time to decode', and Theo and Ana converge on the same contradiction._  
Best hypothesis: Users who check the arithmetic ($1,840 / $2,400 ≈ 77% vs the stated 38%) will distrust the whole projection card and skip 'See how to close the gap'. Fixing the mismatch should raise both trust and CTA taps.

- **Mina** (confused): "Wait, Alex? That's not my name. But $48,210? I've barely worked a year. Is that mine? Something feels off here." — I think this is my pension account and the big $48,210 is money I have, but it doesn't match my first-job reality and it greets someone called Alex. The 38% and $1,840 stuff feels like guesses I don't have time to decode.  
  evidence: case-65df48793a-1 (Novice can't turn the 5%-growth projection and 38% goal into meaning, so I skip them.), case-76898ff087-2 (Time pressure makes me skim past the lock note and fixate on the big balance.)
- **Theo** (skeptical): "Hang on. $1,840 out of $2,400 is about 77%, not 38%. Either the bar's wrong or I'm misreading it. And it says 'on track'?" — It's a pension dashboard showing $48,210 saved and a guess of $1,840 a month at 65. The 38% figure doesn't match my maths, so I don't know what it's actually measuring, and I don't trust the 'on track' label next to it.  
  evidence: case-3885a52723-2 (An opaque summary figure under low trust led me to question the 38% verdict instead of accepting it.), case-76898ff087-2 (Time pressure meant I skimmed past the 5% assumption and the lock note and went straight to the numbers.)
- **Ana** (worried): "Wait, it says Alex, not me. And 'on track' but only 38%? That doesn't sound on track. I have maybe seven years, not sure this adds up." — This is meant to show how much I've saved and what I'd get each month at 65. The $1,840 sounds okay, but the 38% bar says I'm way short of my goal, and it only works if markets grow 5%, which nobody promises me.  
  evidence: case-65df48793a-1 (Low knowledge meant I couldn't make sense of how 38% squares with 'on track' or $1,840 versus $2,400.), case-3885a52723-2 (With low trust, I questioned the verdict because I can't see how the projection was worked out.), case-76898ff087-2 (Skimming under time pressure, I mostly skipped the stacked bar and the lock note.)

Retrieval: 5 of 28 candidates kept (semantic rerank). Not covered: No evidence addresses novices misreading a locked pension balance as spendable money, how users interpret a stacked contribution-source bar, or the anxiety-inducing effect of a goal shortfall on someone like Ana.
  - `case-65df48793a-1` [behavior] Novices meeting statistical framing like '5% a year' growth assumptions, projected monthly income and '38% of goal' in a high-stakes decision may not be able to turn these figures into meaning.
  - `case-76898ff087-2` [behavior] Under time pressure, a screen with a balance, a stacked bar, a projection and a goal bar can turn scanning into foraging, so the conditional projection or the lock note may be missed.
  - `case-3885a52723-2` [behavior] With low trust, a summary verdict like '38% of your goal' or '$1,840 a month' with opaque calculation logic invites users to question the number, as Theo is likely to.
  - `case-8c5f7ba254-2` [behavior] Low-trust users want a low-effort way to verify figures, which suggests they will look to the Contributions or stacked-bar breakdown to check that the balance adds up.
  - `case-ef7916bffd-1` [behavior] Low-trust finance users rely on visible authority or regulator signals, which this screen lacks, so trust has to come from the figures alone.
