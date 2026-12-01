# Error message guide

> This guide is for writing **Korean** UI copy, so the templates stay in Korean, with English glosses in brackets.

What an error message is for: **telling people what to do next**.

Every error message must include **the situation + the reason + the fix**. If there's no fix, explain the cause well enough.

---

## Six principles

| Order | Principle | Key question |
|-----|------|----------|
| 1 | The best error is one that never happens | Can we change the flow so this error doesn't exist? |
| 2 | Use the right component | Toast, dialog or full page — which fits? |
| 3 | Tell people how to fix it themselves | Can people solve the problem from this message alone? |
| 4 | Write in words people understand | Is it free of developer and system terms? |
| 5 | Make it easy to fix | Are the steps to a fix as few as possible (e.g. add a button)? |
| 6 | Keep negative feelings to a minimum | Does it say "you can" rather than "you can't"? |

---

## Examples by principle

### Principle 1: The best error is one that never happens

Before showing an error, check whether the flow itself can be improved.

```
Case: a loan application can't be cancelled midway
Before: an error message says "You can't cancel"
After: show the cancel button only while cancelling is possible, then hide the button
```

### Principle 2: Use the right component

| Component | When | Traits |
|---------|----------|------|
| Toast | A simple status that fits in 3–5 seconds | Disappears on its own; at most 1 action button |
| Dialog | Needs the situation + reason + fix | Needs a user action; at most 2 buttons |
| Full page | Serious errors, complex guidance | Takes the whole screen |

```
Don't (long text in a toast):
"대출 심사 진행 중으로 KB저축은행 고객센터(0000-0000)로 취소 신청해주세요."
[The loan is under review, so request cancellation from KB Savings Bank customer service (0000-0000).]

Do (moved to a dialog):
Title: 전화로만 취소할 수 있어요 [You can only cancel by phone]
Body: 이미 심사를 시작했어요. 대출 신청을 취소하려면 KB저축은행 고객센터(0000-0000)로 문의해주세요.
      [The review has already started. To cancel your loan application, contact KB Savings Bank customer service (0000-0000).]
Buttons: [닫기 Close] [전화하기 Call]
```

### Principle 3: Tell people how to fix it themselves

Don't just state the situation; give the fix too.

```
Don't: 생체 인증에 실패했어요. [Biometric authentication failed.]
Do:
Title: 생체 인증 정보에 문제가 생겼어요 [There's a problem with your biometric data]
Body: 같은 문제가 반복된다면 앱을 껐다 켜거나 삭제하고 다시 설치해주세요.
      [If it keeps happening, restart the app, or delete and reinstall it.]
```

```
Don't: 계좌를 연결할 수 없어요. [You can't link the account.]
Do:
Title: 계좌를 연결할 수 없어요 [You can't link the account]
Body: 은행 앱에서 출금 동의를 먼저 해주세요. [First allow withdrawals in your bank app.]
Buttons: [취소 Cancel] [은행 앱 열기 Open bank app]
```

### Principle 4: Write in words people understand

Replace developer and system terms with users' words.

| Don't | Do |
|-------|-----|
| 알 수 없는 종류의 신분증입니다. [Unknown ID type.] | 이 신분증은 쓸 수 없어요. [You can't use this ID.] |
| Request failed with status code 500 | 시스템에 잠깐 문제가 생겼어요. [Something went wrong on our side for a moment.] |
| 세션이 만료되었습니다. [Session expired.] | 안전을 위해 다시 로그인해주세요. [For your security, please log in again.] |
| 유효하지 않은 값입니다. [Invalid value.] | {영역}을 다시 확인해주세요. [Please check {field} again.] |
| 네트워크 오류가 발생했습니다. [A network error occurred.] | 인터넷 연결에 문제가 있어요. [There's a problem with your internet connection.] |

### Principle 5: Make it easy to fix

Keep the taps to a fix to a minimum.

```
Don't:
"고객센터(1599-4905)로 문의해주세요." [Contact customer service (1599-4905).] + only an [OK] button

Do:
"고객센터(1599-4905)로 문의해주세요." + [닫기 Close] [문의하기 Contact]
→ one tap on [Contact] places the call
```

```
Don't:
"설정에서 알림을 켜주세요." [Turn on notifications in Settings.] + [OK]

Do:
"알림을 켜면 소식을 바로 받을 수 있어요." [Turn on notifications to get news right away.] + [취소 Cancel] [설정으로 이동 Go to Settings]
→ one tap on [Go to Settings] opens Settings
```

### Principle 6: Keep negative feelings to a minimum

Write "you can" rather than "you can't / there isn't".

| Don't | Do |
|-------|-----|
| 신용 관리 서비스를 이용할 수 없는 연령입니다. [You're not old enough for the credit service.] | 신용점수는 만 19세 이상부터 확인할 수 있어요. [You can check your credit score from age 19.] |
| 잔액이 부족합니다. [Insufficient balance.] | 계좌에 {금액} 이상 있어야 보낼 수 있어요. [You can send once your account has at least {amount}.] |
| 이 카드는 등록할 수 없습니다. [This card can't be registered.] | 본인 명의 카드만 등록할 수 있어요. [You can register cards in your own name.] |
| 송금에 실패했습니다. [Transfer failed.] | 잠시 후 다시 보내주세요. [Please try sending again in a moment.] |

---

## Templates

### Input errors

**Nothing entered**
- {잘못 쓴 영역}을 확인해주세요. [Please check {field}.]

**Wrong information or a typo**
- {잘못 쓴 영역}을 다시 확인해주세요. [Please check {field} again.]

**Wrong format**
- {condition} + 할 수 있어요. [You can ~.] (e.g. 시간은 숫자로만 쓸 수 있어요. [You can only use numbers for the time.])

**Something left out**
- 빠뜨린 정보가 없는지 다시 확인해주세요. [Please check you haven't missed anything.]
- {항목}을 선택해주세요. [Please choose {item}.]

---

### Password rules

- 휴대폰 번호는 쓸 수 없어요. [You can't use your phone number.]
- 생년월일은 쓸 수 없어요. [You can't use your date of birth.]
- 같은 숫자를 3번 이상 반복해서 쓸 수 없어요. [You can't repeat the same digit 3 or more times.]
- '123'처럼 연속된 숫자를 쓸 수 없어요. [You can't use consecutive digits like '123'.]
- 다른 사람이 추측하기 쉬운 비밀번호는 쓸 수 없어요. [You can't use a password others could easily guess.]

---

### Expired

**A deadline has passed**
- {마감} {기간}이 지났어요. [The {deadline} period has passed.] (e.g. 신청 기간이 지났어요. [The application period has passed.])

---

### App update

**Recommended update (new feature launch)**
- If you can name the feature: 새로워진 {더치페이}를 써볼까요? / 앱을 업데이트하면 쓸 수 있어요. [Try the new {Split the bill}? / Update the app to use it.]
- If you can't name a feature: 최신 버전 앱을 써볼까요? / 앱을 업데이트하고 달라진 토스를 써보세요. [Try the latest app? / Update and try the new Toss.]

**Optional update (only some features unavailable)**
- 앱을 업데이트해주세요 / {이 기능을} 쓰려면 최신 버전이 필요해요. [Please update the app / You need the latest version to use {this feature}.]

**Forced update (the whole app unavailable)**
- 앱을 업데이트해주세요 / 앱을 계속 쓰려면 최신 버전이 필요해요. [Please update the app / You need the latest version to keep using the app.]

**OS update**
- 최신 버전 {안드로이드}가 필요해요 / 앱을 계속 쓰려면 최신 버전 {안드로이드}로 업데이트해주세요. [You need the latest {Android} / Update to the latest {Android} to keep using the app.]

---

### Network

- 인터넷 연결에 문제가 있어요. [There's a problem with your internet connection.]

---

### Permission request

- {전화 걸기 및 접근} 권한이 필요해요 / {토스를 시작}하려면 설정에서 권한을 허용해주세요. [We need {phone} permission / Allow it in Settings to {start Toss}.]

---

### Leaving a funnel midway

**Entered information is saved**
- 다음에 이어서 할까요? / 여기서 나가도 다음에 이어서 할 수 있어요. [Continue later? / You can pick up where you left off.]

**Entered information is not saved**
- 다음에 할까요? / 여기서 나가면 처음부터 다시 해야 해요. [Do it later? / If you leave now, you'll have to start over.]

---

### Under maintenance

**No set end time**
- Toast: 지금은 {신한은행} 점검 시간이에요. [{Shinhan Bank} is under maintenance right now.]
- Dialog: 지금은 점검 시간이에요 / {신한은행} 점검이 끝나는 대로 다시 쓸 수 있어요. 조금만 기다려주세요. [It's maintenance time / You can use it again as soon as {Shinhan Bank} maintenance ends. Please wait a little.]

**Set end time**
- Toast: 지금은 {국민은행} 점검 시간이에요. (00:00-00:20) [{KB Kookmin Bank} is under maintenance right now.]
- Dialog: 지금은 점검 시간이에요 / {농협은행} 점검이 끝나면 다시 시도해주세요. (00:00-00:20) [It's maintenance time / Please try again after {NongHyup Bank} maintenance ends.]

---

### Terms consent

- {이 기능을 쓰려면} 약관 동의가 필요해요. [You need to agree to the terms {to use this feature}.]

---

### System errors

**Trying again will work**
- Toast: 시스템에 잠깐 문제가 생겼어요. 다시 시도해주세요. [Something went wrong for a moment. Please try again.]
- Dialog: 잠시 후 다시 시도해주세요 / 시스템에 잠깐 문제가 생겨서 {~하지 못했어요.} [Please try again in a moment / Something went wrong for a moment, so we couldn't {~}.]

**Must wait for developers to fix a bug**
- Dialog: 시스템에 잠깐 문제가 생겼어요 / 문제를 고치고 있어요. 최대한 빨리 해결할게요. [Something went wrong / We're fixing it and will sort it out as soon as we can.]
- Dialog (chat support landing): 시스템에 문제가 생겼어요 / 문제가 반복된다면 고객센터로 문의해주세요. [Something went wrong / If it keeps happening, contact customer service.]
- Full page: 시스템에 문제가 생겼어요 / 문제를 고치고 있으니 조금만 기다려주세요. 문제가 반복된다면 고객센터로 문의해주세요. [Something went wrong / We're fixing it, so please wait a little. If it keeps happening, contact customer service.]

**Another company's error**
- Dialog: 시스템에 문제가 생겼어요 / {신용정보원 홈페이지에} 문제가 생겨 지금은 {기능을 할}수 없어요. 다음에 다시 시도해주세요. [Something went wrong / {The Credit Information Service website} has a problem, so you can't {do this} right now. Please try again later.]

---

### Retry / restart / reinstall

- Retry: 다시 시도해주세요. [Please try again.]
- Retry + restart: 같은 문제가 반복된다면 앱을 껐다 켜주세요. [If it keeps happening, restart the app.]
- Retry + restart + reinstall: 같은 문제가 반복된다면 앱을 껐다 켜거나 삭제하고 다시 설치해주세요. [If it keeps happening, restart the app, or delete and reinstall it.]
- Retry + reinstall: 같은 문제가 반복된다면 앱을 삭제하고 다시 설치해주세요. [If it keeps happening, delete and reinstall the app.]
- Restart: 앱을 껐다 켜주세요. [Please restart the app.]
- Restart + reinstall: 앱을 껐다 켜거나 다시 설치해주세요. [Please restart or reinstall the app.]
- Reinstall: 앱을 삭제하고 다시 설치해주세요. [Please delete and reinstall the app.]
- Give a path: 이 방법을 시도해도 같은 문제가 반복된다면 앱을 삭제하고 다시 설치해주세요. {토스 설정 > 인증 및 보안 > Face ID/Touch ID 껐다 켜기} [If it still happens after trying this, delete and reinstall the app. {Toss Settings > Authentication & security > turn Face ID/Touch ID off and on}]

---

### Access not allowed

**Only certain people can open the link**
- Toast: 열 수 없는 링크예요. [You can't open this link.]
- Dialog: 열 수 없는 링크예요 / 정해진 사람만 열 수 있어요. [You can't open this link / Only certain people can open it.]

**A condition must be met to see the screen**
- Toast: 아직 볼 수 없는 화면이에요. [You can't see this screen yet.]
- Dialog: 아직 볼 수 없는 화면이에요 / {유심을 주문}해야 볼 수 있어요. [You can't see this screen yet / You can see it after you {order a SIM}.]

**Entering an event that has ended**
- Toast: 이벤트가 끝났어요. [The event has ended.]
- Dialog: 이벤트가 끝났어요 / 다음에 더 좋은 이벤트로 찾아올게요. [The event has ended / We'll be back with a better one.]

---

### ID verification

- Toast: 정보가 맞게 인식됐는지 보고 다시 촬영해주세요. [Check the details were read correctly and take the photo again.]
- 다시 촬영해주세요 / 최신 운전면허증이 필요해요. [Please retake the photo / We need your latest driver's licence.]
- 다시 촬영해주세요 / 운전면허번호가 잘못 인식됐어요. [Please retake the photo / The licence number was read incorrectly.]
- 다시 촬영해주세요 / 정보가 맞게 인식됐는지 다시 확인해주세요. [Please retake the photo / Check the details were read correctly.]
- 쓸 수 없는 신분증이에요 / 면허 상태를 다시 확인해주세요. [You can't use this ID / Please check your licence status.]
- 분실 신고한 운전면허증이에요 / 분실 중인 신분증은 쓸 수 없어요. [This licence was reported lost / You can't use an ID reported lost.]
- 재발급 신청한 운전면허증이에요 / 운전면허증을 받은 후에 다시 시도해주세요. [A reissue was requested for this licence / Try again after you receive it.]
- 기간이 만료된 운전면허증이에요 / 재발급받은 후에 다시 시도해주세요. [This licence has expired / Try again after it's reissued.]
- 신분증 사진이 일치하지 않아요 / 다른 신분증으로 다시 시도해주세요. [The ID photo doesn't match / Try again with a different ID.]
- 다시 촬영해주세요 / 발급일자가 잘못 인식됐어요. [Please retake the photo / The issue date was read incorrectly.]
- 다시 촬영해주세요 / 주민등록번호가 잘못 인식됐어요. [Please retake the photo / The resident registration number was read incorrectly.]
- 발급일자를 5번 잘못 입력했어요 / 운전면허증으로 다시 시도하거나, 가까운 읍면동 사무소나 minwon.go.kr에서 잠금을 풀어주세요. [You entered the issue date wrong 5 times / Try again with a driver's licence, or unlock it at a local community centre or minwon.go.kr.]
- 분실 신고한 주민등록증이에요 / 분실 중인 신분증은 쓸 수 없어요. [This resident registration card was reported lost / You can't use an ID reported lost.]
- 쓸 수 없는 주민등록증이에요 / 가까운 읍면동 사무소에 문의해주세요. [You can't use this resident registration card / Please contact a local community centre.]
- 기간이 만료된 외국인등록증이에요 / 체류 기간이 만료된 외국인등록증이에요. [This alien registration card has expired / The stay period on this card has ended.]
- 쓸 수 없는 외국인등록증이에요 / 분실 신고하거나 발급 취소한 신분증은 쓸 수 없어요. [You can't use this alien registration card / You can't use an ID reported lost or cancelled.]
- 정보가 잘못 인식됐어요 / 정보가 맞게 인식됐는지 다시 확인해주세요. [The details were read incorrectly / Check they were read correctly.]
- 정보를 확인할 수 없어요 / 관할 출입국·외국인 관서로 문의해주세요. [We can't verify the details / Please contact your local immigration office.]

---

### Authentication system errors

- 인증 과정에서 문제가 생겼어요. 다시 시도해주세요. [Something went wrong during authentication. Please try again.]
- 생체 인증 정보에 문제가 생겼어요 / 같은 문제가 반복된다면 앱을 껐다 켜거나 삭제하고 다시 설치해주세요. [There's a problem with your biometric data / If it keeps happening, restart the app, or delete and reinstall it.]
- 토스인증서 정보에 문제가 생겼어요 / 같은 문제가 반복된다면 앱을 껐다 켜거나 삭제하고 다시 설치해주세요. [There's a problem with your Toss certificate / If it keeps happening, restart the app, or delete and reinstall it.]
- 쓸 수 없는 토스인증서예요 / 이 방법을 시도해도 같은 문제가 반복된다면 앱을 삭제하고 다시 설치해주세요. (토스 설정 > 인증 및 보안 > Face ID/Touch ID 껐다 켜기) [You can't use this Toss certificate / If it still happens after trying this, delete and reinstall the app. (Toss Settings > Authentication & security > turn Face ID/Touch ID off and on)]
- 생체 인증 설정이 필요해요 / 휴대폰 설정에서 {touch id or face id}를 등록해주세요. (휴대폰 설정 > 토스 > Face ID) [You need to set up biometrics / Register {Touch ID or Face ID} in your phone settings. (Phone settings > Toss > Face ID)]
- 인증서를 찾을 수 없어요. 같은 문제가 반복된다면 앱을 삭제하고 다시 설치해주세요. [We can't find your certificate. If it keeps happening, delete and reinstall the app.]

---

### Account problems

- 계좌 잔액이 부족해요. [Your account balance is too low.]
- 토스에 연결할 수 없는 계좌예요. [This account can't be linked to Toss.]
- 이 계좌는 {한 달/하루}에 {1,000,000원}까지 보낼 수 있어요. [This account can send up to {₩1,000,000} a {month/day}.]
- {입금/출금}할 수 없는 계좌예요. 은행에서 계좌 상태를 확인해주세요. [This account can't {receive/withdraw}. Please check its status with your bank.]
- 이미 연결한 계좌예요. [This account is already linked.]
- 한 번 더 보낼까요? / 1분 전에 같은 금액을 보냈어요. [Send it again? / You sent the same amount a minute ago.]
- 출금 동의를 하지 않은 계좌예요. 계좌를 다시 연결해주세요. [Withdrawals aren't allowed for this account. Please link it again.]

---

### FDS (transaction blocked)

- 낯선 거래 패턴이 발견돼 거래가 차단됐어요. {사용자명}님이 거래하신 것이 맞다면 차단을 해제할 수 있어요. 궁금한 점이 있다면 고객센터로 문의해주세요. (전화번호) [We blocked a transaction because of an unusual pattern. If it was you, {name}, you can unblock it. Contact customer service with any questions. (phone number)]

---

### Delays

- 송금 지연 / {은행명} 오류로 시간이 걸리고 있어요. 송금 결과가 나오는 대로 알려드릴게요. [Transfer delayed / It's taking longer because of an error at {bank}. We'll let you know as soon as there's a result.]

---

### Heavy traffic

- 잠시만 기다려주세요 / 한꺼번에 신청이 몰려 시간이 걸리고 있어요. 다시 신청할 수 있을 때 알려드릴게요. [Please wait a moment / Lots of applications came in at once, so it's taking time. We'll let you know when you can apply again.]
- 잠시만 기다려주세요 / 문의가 많아 기다리는 시간이 길어졌어요. [채팅 상담]을 쓰시면 빨리 상담받을 수 있어요. [Please wait a moment / Wait times are longer because of many enquiries. Use [Chat support] for a faster answer.]

---

### Contact customer service

- 문제가 계속되면 고객센터(1557-4905)로 문의해주세요. [If the problem continues, contact customer service (1557-4905).]

---

### Cancelling a service

- {서비스 value}를 그만 {쓸까요?} [Stop {using} {service}?]
