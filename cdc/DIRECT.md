# Direct contracts

Import any function from `@curve/cdc`. Each row links to the Rust implementation. Amounts use seven decimal places of the selected Stellar asset (XLM by default), durations are strings such as `7 days`, and addresses are Stellar G accounts. The caller supplies the transaction signature. Use a separate signing profile and `CDC.join(name, id)` for other participants. This release has no independent security audit.

## Business

| Function | Behavior | Methods |
|---|---|---|
| [`bookkeeping(name, { capacity })`](products/bookkeeping.rs) | Record balanced debit and credit entries with irreversible reversal records. | `post(reference, debit, credit, units)`, `debits(account)`, `posted(reference)`, `credits(account)`, `reverse(reference)`, `reversed(reference)` |
| [`changeorder(name, { beneficiary, capacity })`](products/changeorder.rs) | Require a counterparty to approve proposed changes within a total budget. | `units(reference)`, `decide(reference, approve)`, `status(reference)`, `propose(reference, units)`, `remaining()` |
| [`finding(name, { beneficiary })`](products/finding.rs) | Track audit findings, remediation revisions and independent acceptance. | `remedy(issue, evidence)`, `report(issue)`, `review(issue, revision, close)`, `status(issue)`, `evidence(issue, revision)`, `revisions(issue)`, `outstanding()` |
| [`helpdesk(name, { beneficiary, duration })`](products/helpdesk.rs) | Accept public tickets with operator responses and response deadlines. | `file(reference)`, `late(id)`, `answer(id, response)`, `ticket(id)`, `response(id)`, `deadline_at(id)` |
| [`legalhold(name, { beneficiary })`](products/legalhold.rs) | Prevent document retirement while any legal hold remains active. | `held(document, case_id)`, `hold(document, case_id)`, `holds(document)`, `retire(document)`, `release(document, case_id)`, `retired(document)`, `register(document)` |
| [`mandate(name, { beneficiary, capacity })`](products/mandate.rs) | Delegate a bounded number of actions under a specified scope. | `scope()`, `record(scope, reference)`, `revoke()`, `revoked()`, `recorded(reference)`, `authorize(scope)`, `remaining()` |
| [`recusal(name)`](products/recusal.rs) | Assign reviewers to matters and track recusals and submitted opinions. | `assign(matter, reviewer)`, `recuse(matter)`, `status(matter, reviewer)`, `submit(matter, opinion)`, `opinion(matter, reviewer)`, `received(matter)` |
| [`witness(name, { beneficiary })`](products/witness.rs) | Require a second party to attest to a statement before confirmation. | `attest(id, reference)`, `confirm(id)`, `declare(reference)`, `confirmed(id)`, `statement(id)`, `witnessed(id)` |

## Collectibles

| Function | Behavior | Methods |
|---|---|---|
| [`collection(name, { capacity })`](products/collection.rs) | Mint capped, numbered collectibles with public metadata. Only the current holder can transfer or burn a serial. Burns never replenish issuance. | `burn(id)`, `mint(to, reference)`, `burned(id)`, `holder(id)`, `minted()`, `metadata(id)`, `transfer(id, to)` |
| [`fusion(name, { capacity })`](products/fusion.rs) | Distribute base items. Players consume two items of equal tier to craft one higher-tier item, or salvage it back to one lower-tier item. | `craft(tier)`, `grant(player, quantity)`, `balance(player, tier)`, `salvage(tier)` |
| [`rental(name, { duration })`](products/rental.rs) | Temporarily assign use rights to a single digital item. Title cannot transfer during the rental and the borrower may release early. | `lend(to)`, `user()`, `title()`, `active()`, `expires()`, `transfer(to)`, `surrender()` |
| [`showcase(name, { capacity })`](products/showcase.rs) | Artists submit a public reference for curation. Publish only the exact submission reviewed. Either party can take it down. | `hide(artist)`, `submit(reference)`, `publish(artist, reference)`, `exhibits()`, `featured(artist)`, `withdraw()`, `reference(artist)` |

## Community

| Function | Behavior | Methods |
|---|---|---|
| [`attendance(name, { capacity })`](products/attendance.rs) | The organizer attests attendance at scheduled numbered events. Each participant earns at most one credit per event. Capacity sets the event count. | `mark(participant, event)`, `credits(participant)`, `attended(participant, event)`, `complete(participant)` |
| [`directory(name)`](products/directory.rs) | Publish public directory references. Each change invalidates the curator’s verification, which must match the exact current revision. | `update(reference)`, `verify(user, revision)`, `revision(user)`, `verified(user)`, `reference(user)` |
| [`rota(name, { capacity })`](products/rota.rs) | Fill an ordered roster with distinct addresses. Only the current participant can hand the turn to the next person in rotation. | `turn()`, `assign(user)`, `finish()`, `current()`, `completed(user)` |
| [`waitlist(name)`](products/waitlist.rs) | Join a first-in first-out queue. The organizer serves the oldest entry and cannot skip anyone. A served user can rejoin. | `front()`, `serve()`, `queued(user)`, `enqueue()`, `waiting()` |

## Education

| Function | Behavior | Methods |
|---|---|---|
| [`bookloan(name, { capacity, duration })`](products/bookloan.rs) | Track numbered physical copies up to capacity. A librarian issues and checks in loans with due dates and grants one renewal per loan. | `due(copy)`, `renew(copy)`, `checkin(copy)`, `overdue(copy)`, `borrowed(copy)`, `borrower(copy)`, `checkout(copy, reader)` |
| [`classroom(name, { capacity })`](products/classroom.rs) | The teacher offers seats and students accept or drop them. Offers do not reserve capacity. Closing enrollment prevents new offers and enrollments. | `drop()`, `close()`, `enroll()`, `invite(student)`, `invited(student)`, `enrolled(student)`, `remaining()` |
| [`exam(name, { duration })`](products/exam.rs) | Each invited student starts a separate timed attempt. The first submission before that student’s deadline locks the public answer reference. | `start()`, `answer(student)`, `invite(student)`, `submit(reference)`, `expires(student)`, `submitted(student)` |
| [`gradebook(name, { capacity })`](products/gradebook.rs) | Publish public scores from 0 to 100 for numbered assignments. Scores are immutable. The integer average becomes available when all assignments are graded. | `grade(student, task, points)`, `score(student, task)`, `graded(student)`, `average(student)` |
| [`mentorship(name, { capacity })`](products/mentorship.rs) | Learners request one mentor at a time. Mentors accept up to capacity each. Either party can terminate an active match. | `accept(student)`, `mentor(student)`, `dismiss(student)`, `request(mentor)`, `withdraw()`, `available(user)`, `active_match(student)` |
| [`officehours(name, { capacity, duration })`](products/officehours.rs) | Book one numbered appointment per address before the booking deadline. Students may change slots and the instructor can mark completed appointments once bookings close. | `book(slot)`, `cancel()`, `closes()`, `attended(student)`, `complete(slot)`, `reserved(slot)`, `appointment(student)` |
| [`prerequisite(name)`](products/prerequisite.rs) | Define an immutable course hierarchy. Each course requires one earlier course or zero for a root. The registrar awards completion only when the prerequisite is met. | `course(prerequisite)`, `complete(student, id)`, `eligible(student, id)`, `required(id)`, `completed(student, id)` |
| [`scholarship(name, { capacity, duration })`](products/scholarship.rs) | Record public scholarship applications with a deadline and a limited number of offers. Applicants can decline to return a seat. This records awards only and transfers no funds. | `apply(reference)`, `offer(student)`, `closes()`, `status(student)`, `respond(accept)`, `reference(student)`, `remaining()` |
| [`syllabus(name, { capacity })`](products/syllabus.rs) | Publish lessons in sequence. Learners submit one public work reference at a time. Instructor acceptance unlocks the next lesson, rejection allows resubmission. | `lesson(id)`, `review(student, id, passed)`, `submit(id, reference)`, `publish(reference)`, `progress(student)`, `submission(student)` |

## Employment

| Function | Behavior | Methods |
|---|---|---|
| [`leavebank(name)`](products/leavebank.rs) | A manager credits leave days. A worker requests days and a manager settles the reservation by confirming or restoring days. | `cancel()`, `credit(worker, days)`, `decide(worker, approve)`, `pending(worker)`, `request(days)`, `available(worker)` |
| [`shifts(name, { capacity })`](products/shifts.rs) | An employer opens named shifts with limited seats. Workers can leave before the shift roster is locked. | `lock(shift)`, `post(shift)`, `leave(shift)`, `booked(shift, worker)`, `filled(shift)`, `join_shift(shift)` |
| [`timesheet(name)`](products/timesheet.rs) | An employee submits minutes by date reference. The manager approves or rejects each entry once. Rejected minutes can be corrected. | `review(worker, day, accept)`, `status(worker, day)`, `submit(day, minutes)`, `minutes(worker, day)`, `approved(worker)` |

## Events

| Function | Behavior | Methods |
|---|---|---|
| [`agenda(name, { capacity })`](products/agenda.rs) | Publish a fixed agenda after invited speakers confirm their titles. | `title(slot)`, `accept(slot, title)`, `publish()`, `speaker(slot)`, `schedule(slot, speaker, title)`, `confirmed(slot)`, `published()` |
| [`groupentry(name, { beneficiary, capacity })`](products/groupentry.rs) | Allocate group admission quotas and account for admission and released places. | `free()`, `admit(leader, places)`, `issue(leader, places)`, `release(leader, places)`, `admitted()`, `remaining(leader)` |
| [`plusone(name)`](products/plusone.rs) | Allow an invited attendee to nominate one companion before admission. | `solo(user)`, `admit(user, guest)`, `clear()`, `invite(user)`, `invited(user)`, `admitted(user)`, `nominate(guest)`, `companion(user)` |
| [`recording(name, { beneficiary })`](products/recording.rs) | Require speaker consent for each version of a recording before publication. | `approve(version, reference)`, `propose(reference)`, `publish(version)`, `version()`, `approved()`, `released()`, `withdraw(version, speaker)`, `reference()` |
| [`roomplan(name, { capacity })`](products/roomplan.rs) | Assign presenters to rooms and time slots, with relocation and cancellation. | `book(room, slot, user)`, `room(user, slot)`, `cancel(room, slot)`, `occupied(room, slot)`, `relocate(room, slot, destination)`, `presenter(room, slot)` |
| [`seasonpass(name, { beneficiary, capacity })`](products/seasonpass.rs) | Issue transferable season tickets with one admission per fixture. | `scan(id, user, fixture)`, `used(id, fixture)`, `issue(user)`, `holder(id)`, `entered(id, fixture)`, `transfer(id, to)` |
| [`seating(name, { capacity })`](products/seating.rs) | Assign numbered seats and require both holders to consent to swaps. | `seat(user)`, `offer(to)`, `accept(from, wanted)`, `assign(user, seat)`, `cancel()`, `freeze()`, `frozen()`, `holder(seat)` |
| [`speakerqueue(name, { capacity })`](products/speakerqueue.rs) | Accept audience questions, collect endorsements and select one speaker at a time. | `ask(question)`, `votes(id)`, `finish(id)`, `select(id)`, `current()`, `endorse(id)`, `speaker(id)`, `answered(id)`, `question(id)` |
| [`stagecue(name)`](products/stagecue.rs) | Queue performers and record sequential performance start and end times. | `cue(performer)`, `ended(id)`, `start(id)`, `finish(id, forced)`, `status(id)`, `current()`, `started(id)`, `performer(id)` |
| [`timedgate(name, { duration })`](products/timedgate.rs) | Admit invited guests during an operator controlled time window. | `open()`, `close()`, `enter(guest)`, `active()`, `closes()`, `invite(guest)`, `arrived()`, `checkin(guest)` |
| [`workshop(name, { capacity, duration })`](products/workshop.rs) | Run invited enrollment with capacity limits and an enrollment window. | `join()`, `open()`, `leave()`, `invite(user)`, `enrolled()`, `confirmed()`, `countdown()`, `registered(user)` |
| [`wristband(name, { beneficiary, capacity })`](products/wristband.rs) | Issue wristbands and track entry, exit, occupancy and permanent retirement. | `scan(user, entering)`, `issue(user)`, `inside(user)`, `retire(user)`, `visits(user)`, `retired(user)`, `occupancy()` |

## Finance

| Function | Behavior | Methods |
|---|---|---|
| [`auction(name, { amount, duration })`](products/auction.rs) | An ascending auction sells one winner record. Outbid participants can withdraw their full losing bids. Settlement pays the creator after the deadline. | `bid(amount)`, `ends()`, `credit(user)`, `leader()`, `refund()`, `settle()`, `balance()`, `highest()`, `settled()` |
| [`bond(name, { seller, beneficiary, amount, duration })`](products/bond.rs) | The principal posts a performance bond. An independent arbitrator can award a partial penalty to the beneficiary during the dispute window. Remaining funds return to the principal. Set seller to the arbitrator address. | `ends()`, `post()`, `award(amount)`, `closed()`, `balance()`, `penalty()`, `recover()` |
| [`bounty(name, { amount, duration })`](products/bounty.rs) | The sponsor funds one reward. Entrants submit one unique public reference per address. The sponsor selects a winner before the deadline or reclaims the reward afterward. | `fund()`, `award(user)`, `entry(user)`, `closed()`, `submit(reference)`, `winner()`, `balance()`, `reclaim()`, `deadline()` |
| [`dutchsale(name, { goal, amount, duration })`](products/dutchsale.rs) | One sale record is awarded to the first buyer accepting a falling price. The price descends from goal to amount over duration and remains at the floor. | `buy(maximum)`, `sold()`, `buyer()`, `price()`, `balance()` |
| [`earnest(name, { seller, amount, goal, duration })`](products/earnest.rs) | A buyer reserves with a deposit of amount. Paying the remainder of goal closes the sale. The merchant may cancel and refund, otherwise a missed deadline forfeits the deposit. | `cancel()`, `status()`, `balance()`, `forfeit()`, `reserve()`, `complete()`, `deadline()` |
| [`forwarding(name, { beneficiary })`](products/forwarding.rs) | A merchant collects payments under unique per-payer order references. The current payout recipient can nominate a successor who must accept before funds redirect. | `pay(order, expected, amount)`, `paid(payer, order)`, `accept()`, `balance()`, `nominate(next)`, `recipient()` |
| [`groupbuy(name, { amount, capacity, duration })`](products/groupbuy.rs) | Customers reserve a fixed-price unit each. The merchant receives the pool immediately at full capacity. An incomplete order can be refunded at expiry. Delivery remains external. | `refund()`, `balance()`, `expires()`, `reserve()`, `complete()`, `quantity()`, `reserved(user)` |
| [`inspectionpay(name, { seller, amount, duration })`](products/inspectionpay.rs) | A buyer prepays a seller for an inspection period. The buyer can return the payment during that window. Approval or expiry pays the seller. | `fund()`, `closed()`, `balance()`, `decline()`, `release()`, `deadline()` |
| [`mediation(name, { seller, beneficiary, amount, duration })`](products/mediation.rs) | Buyer and seller can settle by release or refund. Either may escalate to the named beneficiary as mediator before expiry. An unresolved case refunds the buyer at expiry. | `fund()`, `closed()`, `settle(release)`, `balance()`, `deadline()`, `disputed()`, `escalate()` |
| [`milestones(name, { seller, amount, capacity, duration })`](products/milestones.rs) | A client locks equal payments for several milestones. The contractor submits each in sequence. The client may accept, reject for rework or refund unfinished work at expiry. | `fund()`, `closed()`, `refund()`, `review(step, accept)`, `submit(step)`, `balance()`, `expires()`, `pending()`, `approved()` |
| [`netting(name, { beneficiary, duration })`](products/netting.rs) | Two parties record reciprocal liabilities against prepaid collateral. At expiry each withdraws its unused collateral plus its counterparty’s obligations. | `due(user)`, `post(amount)`, `commit(amount)`, `settle()`, `balance()`, `expires()`, `committed(user)`, `withdrawn(user)`, `collateral(user)` |
| [`payroll(name)`](products/payroll.rs) | An employer irrevocably funds individual payslips with one payroll number per employee. Employees withdraw their accumulated credit. | `owed(employee)`, `slip(employee, cycle)`, `credit(employee, cycle, amount)`, `balance()`, `collect()` |
| [`rebate(name, { amount, goal })`](products/rebate.rs) | A merchant rebates a fixed amount to each buyer on the first payment reaching the cumulative purchase threshold. The triggering payment must cover the rebate. | `pay(amount)`, `spent(user)`, `balance()`, `rewarded(user)` |
| [`reimbursement(name, { beneficiary, amount })`](products/reimbursement.rs) | The employee files numbered claims below a per-claim cap. An employer approval pays the employee atomically. Rejected or settled identifiers cannot be reused. | `cost(receipt)`, `file(receipt, amount)`, `reject(receipt)`, `status(receipt)`, `approve(receipt)`, `balance()` |
| [`rewardpool(name, { amount, duration })`](products/rewardpool.rs) | A sponsor funds a fixed reward per eligible address. One claim per address is allowed before expiry. Unused credit can be recovered after expiry. | `claim()`, `enroll(user)`, `balance()`, `claimed(user)`, `expires()`, `reclaim()`, `eligible(user)` |
| [`roundup(name, { amount, beneficiary })`](products/roundup.rs) | A buyer pays a merchant and sends the difference to the next configured price multiple to a designated savings address. The buyer sets the maximum total. | `pay(amount, maximum)`, `saved(buyer)`, `spent(buyer)` |
| [`royalty(name, { amount })`](products/royalty.rs) | A creator earns a fixed royalty on each paid resale of a single ownership record. The current owner posts or cancels a listing. | `buy(seller, amount)`, `list(amount)`, `price()`, `sales()`, `cancel()`, `holder()`, `balance()` |
| [`salary(name, { beneficiary, amount, duration })`](products/salary.rs) | An employer prepays a linear salary stream. Cancellation refunds unearned wages while leaving accrued wages available to the employee. | `paid()`, `stop()`, `claim()`, `start()`, `earned()`, `balance()`, `stopped()`, `available()` |
| [`savingsclub(name, { beneficiary, amount, capacity, duration })`](products/savingsclub.rs) | The owner admits members. Equal stakes are released to the chosen beneficiary only after all seats fill and every member votes yes. Otherwise each member can recover their stake at expiry. | `join()`, `invite(user)`, `refund()`, `approve()`, `balance()`, `expires()`, `members()`, `released()`, `approvals()` |
| [`sinkingfund(name, { beneficiary })`](products/sinkingfund.rs) | The owner partitions a long-term savings balance into individual two-party projects. Both the owner and the beneficiary have separate steps before the beneficiary receives the money. | `cancel(project)`, `approve(project)`, `balance()`, `collect(project)`, `earmark(project, amount)`, `approved(project)`, `allocated(project)` |
| [`sponsorship(name, { seller, beneficiary, duration })`](products/sponsorship.rs) | A sponsor funds a service allowance. Only the beneficiary can authorize numbered payments to the specified provider. Unspent credit returns to the sponsor after expiry. | `fund(amount)`, `balance()`, `expires()`, `payment(order)`, `recover()`, `authorize(order, amount)` |
| [`timebank(name, { duration })`](products/timebank.rs) | Every deposit receives an independent maturity and receipt number. The receipt owner can assign a pending deposit to a new recipient or redeem it at maturity. | `open(amount)`, `value(ticket)`, `assign(ticket, to)`, `holder(ticket)`, `redeem(ticket)`, `balance()`, `maturity(ticket)` |
| [`tipping(name, { amount })`](products/tipping.rs) | The creator sets a minimum tip. Each tip is paid immediately to a chosen creator account and the highest single tip determines the public leader. | `tip(creator, amount)`, `best(creator)`, `leader(creator)`, `tipped(creator)`, `balance()` |

## Gaming

| Function | Behavior | Methods |
|---|---|---|
| [`duel(name, { beneficiary, capacity })`](products/duel.rs) | Two opponents take one to three stones per turn. The player taking the final stone wins. | `take(count)`, `turn()`, `winner()`, `remaining()` |
| [`leaderboard(name, { duration })`](products/leaderboard.rs) | A referee submits personal bests until a season closes. The first player to achieve the highest score wins. | `best(player)`, `closes()`, `leader()`, `submit(player, points)`, `highscore()` |
| [`quest(name, { capacity })`](products/quest.rs) | An organizer attests unique objectives in any order per player. A player can claim completion once after all objectives are met. | `claim()`, `attest(player, objective)`, `claimed(player)`, `progress(player)`, `completed(player, objective)` |
| [`stamina(name, { capacity, duration })`](products/stamina.rs) | Give each enrolled player a capped energy meter. Spending starts recharge at one unit per duration without losing partial progress. | `spend(units)`, `energy(player)`, `enroll(player)` |

## Governance

| Function | Behavior | Methods |
|---|---|---|
| [`council(name, { capacity })`](products/council.rs) | Run a fixed-size council with chair nominations, nominee acceptance, resignation and vacant seat tracking. | `seats()`, `accept(seat)`, `member(seat)`, `resign()`, `nominee(seat)`, `nominate(seat, user)` |
| [`delegation(name)`](products/delegation.rs) | Assign one unit of representation to another address. Prevent chains and cycles, allow recall, and track each representative’s backing. | `recall()`, `backing(user)`, `delegate(to)`, `representative(user)` |
| [`motion(name)`](products/motion.rs) | Anyone except the chair may propose a motion. A separate seconder is required before the chair can publish a decision. States are proposed, seconded, adopted, rejected (1–4). | `decide(id, adopt)`, `status(id)`, `propose(reference)`, `sponsor(id)`, `support(id)`, `reference(id)` |
| [`petition(name, { capacity })`](products/petition.rs) | Publish a single immutable petition reference. Supporters can withdraw until the signature target is met, which seals the petition. | `sign()`, `signed(user)`, `unsign()`, `publish(reference)`, `reached()`, `reference()`, `signatures()` |
| [`quorum(name, { capacity })`](products/quorum.rs) | Track live meeting quorum across sessions. The chair opens and closes sessions and each participant checks in or out once at a time. | `met()`, `close()`, `enter()`, `leave()`, `start()`, `present(user)`, `session()`, `count_here()` |
| [`referendum(name, { capacity, duration })`](products/referendum.rs) | The organizer enrolls voters until the first vote freezes the roll. After the deadline, passage requires quorum (capacity) and a strict majority. | `no()`, `yes()`, `vote(support)`, `closes()`, `enroll(user)`, `passed()`, `eligible(user)` |
| [`veto(name, { beneficiary, duration })`](products/veto.rs) | Publish one resolution with a cooling-off period. The designated beneficiary can veto it before it automatically takes effect. | `block()`, `blocked()`, `expires()`, `publish(reference)`, `effective()`, `reference()` |

## Infrastructure

| Function | Behavior | Methods |
|---|---|---|
| [`feed(name, { duration })`](products/feed.rs) | A trusted publisher posts ordered unsigned readings. A consumer can reject stale values automatically. | `fresh()`, `latest()`, `publish(sequence, value)`, `sequence()` |
| [`heartbeat(name, { duration })`](products/heartbeat.rs) | An operator reports liveness. Anyone may record one outage per missed heartbeat window. | `ping()`, `alive()`, `report()`, `outages()` |
| [`journal(name)`](products/journal.rs) | The operator appends immutable public entries and can permanently seal the log. | `seal()`, `size()`, `entry(id)`, `append(value)`, `sealed()` |
| [`lease(name, { duration })`](products/lease.rs) | A caller holds a resource for a bounded interval. A monotonically increasing ticket prevents stale releases. | `active()`, `ticket()`, `acquire()`, `release(ticket)` |
| [`routing(name, { capacity })`](products/routing.rs) | The operator cycles through a fixed set of distinct destinations to assign jobs in round-robin order. | `add(to)`, `assign(job)`, `cursor()`, `destination(job)` |

## Inventory

| Function | Behavior | Methods |
|---|---|---|
| [`bundle(name, { capacity })`](products/bundle.rs) | Define a fixed bill of materials with up to sixteen components. Packing and unpacking consume and restore components atomically. | `define(part, quantity)`, `packed()`, `unpack(quantity)`, `restock(part, quantity)`, `assemble(quantity)`, `required(part)`, `remaining(part)` |
| [`equipment(name, { capacity })`](products/equipment.rs) | Authorize a borrower for a numbered asset. Track acceptance, return and inspection before reissuing or retiring it. | `offer(id, borrower)`, `accept(id)`, `cancel(id)`, `status(id)`, `inspect(id, retire)`, `borrower(id)`, `handback(id)` |
| [`reservation(name, { capacity, duration })`](products/reservation.rs) | Hold numbered slots for a fixed duration. The owner can confirm only the designated active customer. Unconfirmed slots automatically reopen. | `hold(slot)`, `cancel(slot)`, `holder(slot)`, `confirm(slot, user)`, `expires(slot)`, `available(slot)`, `confirmed(slot)` |
| [`stockroom(name, { beneficiary })`](products/stockroom.rs) | Record stock by SKU and bin. A delegated operator can move units between bins. Only the owner adjusts arrivals and departures. | `total(sku)`, `quantity(sku, bin)`, `relocate(sku, source, destination, units)`, `reconcile(sku, bin, arrival, units)` |

## Lending

| Function | Behavior | Methods |
|---|---|---|
| [`securedloan(name, { beneficiary, quote, amount, goal, interest, duration })`](products/securedloan.rs) | A lender funds a fixed-term loan to a named borrower against an exact amount of a different Stellar asset (quote). Amount is principal, goal is collateral, interest is fixed interest in basis points (0–10000, rounded down to one stroop), and duration is both the offer window and the term from borrowing. Repayment into custody returns collateral; the lender collects repayment separately. After the deadline the lender may seize unpaid collateral. Expired unused offers can be cancelled. Asset issuers and parties at the classic maximum balance are excluded. Collateral terms are contractual, with no oracle or market-value liquidation. | `due()`, `fund()`, `asset()`, `owner()`, `repay()`, `seize()`, `borrow()`, `cancel()`, `status()`, `balance()`, `collect()`, `expires()`, `borrower()`, `collected()`, `principal()`, `repayment()`, `collateral()`, `collectable()`, `interest_bps()`, `collateral_asset()`, `collateral_balance()` |

## Liquidity

| Function | Behavior | Methods |
|---|---|---|
| [`liquiditypool(name, { quote, fee })`](products/liquiditypool.rs) | A two-asset constant-product AMM with immutable fees of at most 100 basis points. Deposits cap both spends and protect minimum LP shares; swaps and proportional withdrawals protect minimum outputs. Seven-decimal shares round down, deposit spends round up, swap fees round up, and 0.0001000 shares remain permanently locked. Each amount and reserve is bounded to 1e19 raw units. Unsolicited transfers remain unallocated surplus; there is no administrator withdrawal. | `fee()`, `swap(base_in, amount, min_output)`, `asset()`, `supply()`, `balance()`, `deposit(max_base, max_quote, min_shares)`, `reserve()`, `withdraw(shares, min_base, min_quote)`, `quote_asset()`, `quote_reserve()` |

## Logistics

| Function | Behavior | Methods |
|---|---|---|
| [`checkpoint(name, { capacity })`](products/checkpoint.rs) | Configure a route of named signers who must attest in sequence. Record a public receipt reference and ledger time at each stop. | `stamp(position, reference)`, `assign(position, signer)`, `receipt(position)`, `progress()`, `timestamp(position)` |
| [`coldchain(name, { beneficiary, capacity })`](products/coldchain.rs) | Set a maximum temperature in tenths of a Kelvin and bind a reporting address. Retain peak temperature and the first breach after finalization. | `peak()`, `finish()`, `report(reading)`, `sealed()`, `samples()`, `breached()`, `firstbreach()` |
| [`manifest(name, { beneficiary })`](products/manifest.rs) | A shipper seals a list of distinct freight references. Only the consignee can reconcile unloaded references. Completion requires every listed item. | `load(reference)`, `seal()`, `loaded()`, `sealed()`, `status(reference)`, `unload(reference)`, `complete()`, `unloaded()` |
| [`procurement(name, { capacity, duration })`](products/procurement.rs) | Public supplier quotes in whole units against a ceiling and closing time. Suppliers can undercut the current best quote. The lowest bidder wins at close. Settlement is external. | `price()`, `quote(price)`, `closes()`, `awarded()`, `supplier()` |
| [`railpass(name, { capacity })`](products/railpass.rs) | Assign one trip per rider between stops 1 through 17. Every traversed segment consumes capacity. Closing the train locks all trips. | `book(start, end)`, `close()`, `seats(segment)`, `booked(rider)`, `cancel()`, `closed()` |
| [`recall(name, { capacity })`](products/recall.rs) | Publish an irreversible lot recall and track signed return acknowledgements against its original quantity. | `reason()`, `dismiss(user)`, `inspect(user, quantity)`, `announce(reason)`, `recalled()`, `reserved()`, `returned(user)`, `remaining()`, `acknowledge(quantity)` |
| [`receipt(name, { capacity })`](products/receipt.rs) | Issue transferable claims on a fixed warehouse lot. Holders can request partial delivery and reclaim pending units before the warehouse confirms delivery. | `issue(holder, units)`, `cancel(ticket)`, `ticket(holder)`, `balance(holder)`, `confirm(holder, ticket, units)`, `pending(holder)`, `request(units)`, `released()`, `transfer(to, units)`, `unissued()` |
| [`shipment(name)`](products/shipment.rs) | Create waybills with a carrier and recipient. The carrier accepts custody before the recipient confirms delivery. | `cancel(id)`, `pickup(id)`, `status(id)`, `carrier(id)`, `receive(id)`, `dispatch(carrier, recipient)`, `recipient(id)` |

## Manufacturing

| Function | Behavior | Methods |
|---|---|---|
| [`calibration(name, { capacity, duration })`](products/calibration.rs) | A lab certifies instrument readings against a reference and maximum absolute error. Failed recalibration immediately invalidates previous coverage. Each attempt records an immutable error. | `error(serial, attempt)`, `valid(serial)`, `expires(serial)`, `attempts(serial)`, `calibrate(serial, expected, measured)` |
| [`inspection(name, { beneficiary, capacity })`](products/inspection.rs) | The issuer fixes an acceptance threshold before inspection begins. An independent inspector records unique sample IDs. The batch passes only after the full sample count. | `faults()`, `passed()`, `tested(serial)`, `inspect(serial, good)`, `outcome(serial)`, `configure(tolerated)`, `inspected()` |
| [`maintenance(name, { beneficiary, capacity })`](products/maintenance.rs) | A technician logs service intervals. A machine operator records run hours up to the maintenance limit. A service record must provide the latest meter reading. | `hours()`, `record(id)`, `operate(hours)`, `service(meter, reference)`, `services()`, `intervalleft()` |
| [`production(name, { beneficiary, capacity })`](products/production.rs) | Report processed and usable units to an independent reviewer. Accepted batches debit raw stock and record finished output and waste. Rejected batches can be resubmitted. | `waste()`, `report(units, usable)`, `review(units, usable, accept)`, `pending()`, `approved()`, `proposed()`, `unprocessed()` |
| [`warranty(name, { capacity, duration })`](products/warranty.rs) | Register covered serials per holder with a repair allowance and deadline. Holders open claims during coverage. Accepted claims consume one repair and claims filed before expiry remain reviewable. | `file(serial, reference)`, `covered(serial)`, `expires(serial)`, `pending(serial)`, `resolve(serial, reference, repaired)`, `register(serial, holder)`, `reference(serial)`, `remaining(serial)` |

## Markets

| Function | Behavior | Methods |
|---|---|---|
| [`bonding(name, { amount, capacity })`](products/bonding.rs) | Issue integer units on a linear bonding curve with exact reverse pricing. Users choose slippage limits on purchases and sales. | `ask()`, `bid()`, `buy(maximum)`, `sell(minimum)`, `units(holder)`, `supply()`, `balance()` |
| [`buyback(name, { amount })`](products/buyback.rs) | An issuer assigns limited units before funding a fixed-price buyback. Sellers redeem their own remaining units. Only excess backing can be withdrawn. | `units(holder)`, `assign(holder, units)`, `excess()`, `redeem(units)`, `balance()`, `activate()`, `reserved()` |
| [`limitbook(name, { capacity })`](products/limitbook.rs) | An issuer creates a capped supply of integer units. A seller can list units at a fixed price and another account can atomically fill part of that listing. | `fill(seller, quantity, price)`, `issue(to, units)`, `price(seller)`, `units(holder)`, `cancel()`, `listed(seller)`, `list_units(units, price)` |
| [`preorder(name, { amount, capacity, duration })`](products/preorder.rs) | Buyers reserve a fixed-price product before launch. The seller can confirm fulfillment once to collect or each buyer may cancel before confirmation. An expired order book cannot be confirmed. | `open()`, `cancel()`, `orders()`, `balance()`, `confirm()`, `reserve()`, `confirmed()` |

## Rentals

| Function | Behavior | Methods |
|---|---|---|
| [`mileage(name, { beneficiary, capacity })`](products/mileage.rs) | A renter accepts an opening odometer reading and reports a closing reading. The owner confirms the exact report to finalize distance and excess mileage. | `offer(meter)`, `accept(meter)`, `excess()`, `report(meter)`, `closing()`, `confirm(meter)`, `opening()`, `distance()`, `finalized()` |

## Schedules

| Function | Behavior | Methods |
|---|---|---|
| [`cliffvesting(name, { beneficiary, amount, duration, cliff })`](products/cliffvesting.rs) | One irrevocable fixed grant to a named beneficiary. Owner funding starts the linear schedule atomically and can occur only once. Cliff is a duration such as 90 days, no greater than the full duration. Nothing is claimable before the cliff; at the cliff the beneficiary can claim cumulative vesting since funding. Entitlement rounds down to raw asset units and reaches the exact grant at maturity. Status: 0 unfunded, 1 active, 2 fully claimed. There is no revocation or owner reclaim. Donations do not increase the grant and cannot be recovered. Issuers and holders with the SAC issuer sentinel balance of i64::MAX are conservatively rejected. | `end()`, `fund()`, `asset()`, `claim()`, `cliff()`, `owner()`, `start()`, `total()`, `status()`, `balance()`, `claimed()`, `available()`, `recipient()`, `remaining()`, `cliff_seconds()` |

## Security

| Function | Behavior | Methods |
|---|---|---|
| [`circuit(name, { beneficiary, duration })`](products/circuit.rs) | A guardian can trip an emergency stop. Only the operator can reset it after a minimum pause. Consumers check the open flag. | `open()`, `trip()`, `reset()`, `resets()` |
| [`consent(name, { duration })`](products/consent.rs) | Each user grants a recipient access for a specific purpose until expiry. Either party can terminate the grant. Records are public. | `permit(to, purpose)`, `revoke(to, purpose)`, `allowed(subject, to, purpose)`, `decline(subject, purpose)` |
| [`handover(name, { duration })`](products/handover.rs) | Two-step control transfer. The nominated operator must accept before the nomination expires. | `accept()`, `cancel()`, `nominate(to)`, `nominated()`, `controller()` |
| [`quota(name, { capacity, duration })`](products/quota.rs) | An administrator meters consumption per address in fixed time windows. Unused credits expire. | `left(user)`, `charge(user, units)` |
| [`redemption(name)`](products/redemption.rs) | An issuer assigns single-use public voucher serials to recipients. Revoked or spent serials cannot be reissued. | `void(serial)`, `issue(serial, to)`, `redeem(serial)`, `status(serial)` |

## Settlement

| Function | Behavior | Methods |
|---|---|---|
| [`atomictrade(name, { beneficiary, quote, amount, goal, duration })`](products/atomictrade.rs) | Exchange fixed amounts of two distinct seven-decimal assets between named parties, atomically. The owner escrows the base asset; only the counterparty can pay the full quote amount directly to the owner and receive the escrow. Funding and acceptance stop at expiry. Only the owner can cancel at or after expiry, refunding a funded offer. Status: 0 offered, 1 funded, 2 exchanged, 3 cancelled. No partial fill or administrator withdrawal; unsolicited transfers do not change the terms and cannot be reclaimed. | `fund()`, `asset()`, `owner()`, `price()`, `accept()`, `amount()`, `cancel()`, `status()`, `balance()`, `expires()`, `quote_asset()`, `counterparty()`, `quote_balance()` |

## Social

| Function | Behavior | Methods |
|---|---|---|
| [`authorship(name)`](products/authorship.rs) | Two collaborators attest to the same public work reference. A proposer may retract a pending proposal. Confirmed pairs persist without implying legal ownership. | `confirm(reference, proposer)`, `propose(colleague, reference)`, `retract(reference)`, `proposer(reference)`, `confirmed(reference)`, `collaborator(reference)` |
| [`circle(name, { capacity })`](products/circle.rs) | A founder starts a circle. Members can sponsor new members until capacity is reached. Sponsors cannot leave until their dependents leave. Outstanding invitations lapse when their sponsor leaves. | `join(sponsor)`, `leave()`, `cancel(guest)`, `invite(guest)`, `member(user)`, `members()`, `sponsor(user)`, `dependents(user)`, `generation(user)` |
| [`debate(name, { beneficiary, capacity })`](products/debate.rs) | The organizer and named beneficiary alternate speaking turns, starting with the organizer. Capacity fixes the total number of public arguments. | `next()`, `argue(reference)`, `speaker(id)`, `argument(id)`, `finished()` |
| [`endorsements(name, { capacity })`](products/endorsements.rs) | Users allocate a limited personal supply of endorsements to other addresses by skill. Retracting one restores a slot. | `endorse(target, skill)`, `retract(target, skill)`, `support(target, skill)`, `endorsed(user, target, skill)`, `available(user)` |
| [`follows(name)`](products/follows.rs) | Maintain directed follows. A target can block a follower, remove the relationship and prevent new follows until unblocked. | `block(follower)`, `follow(target)`, `blocked(user, follower)`, `unblock(follower)`, `unfollow(target)`, `followers(target)`, `following(user, target)` |
| [`forum(name)`](products/forum.rs) | Open a public question, append answers and let the question author select a single answer. Accepted questions close to further replies. | `ask(reference)`, `reply(id, reference)`, `accept(id, index)`, `answer(id, index)`, `replies(id)`, `accepted(id)`, `question(id)` |
| [`guestbook(name)`](products/guestbook.rs) | Submit one guest entry per address. The host can accept it into a permanent numbered guestbook or decline so the author can try again. All submissions are public. | `write(reference)`, `author(id)`, `review(user, reference, accept)`, `entries()`, `pending(user)`, `withdraw()`, `published(id)` |
| [`moderation(name, { capacity })`](products/moderation.rs) | Each address can flag a public reference once. A threshold hides it until a moderator issues a binding decision. | `flag(reference)`, `rule(reference, hide)`, `hidden(reference)`, `decided(reference)`, `reports(reference)` |
| [`newsroom(name)`](products/newsroom.rs) | Publish reports with a public revision history. The publisher can append corrections against an exact previous revision or permanently retract a report. | `correct(id, previous, reference)`, `edition(id, revision)`, `publish(reference)`, `retract(id)`, `revision(id)`, `retracted(id)` |
| [`ratings(name)`](products/ratings.rs) | The merchant issues one rating entitlement per reviewer per item. Reviewers can edit their own 1–5 star score without increasing the review count. | `rate(item, stars)`, `score(user, item)`, `permit(user, item)`, `average(item)`, `reviews(item)` |

## Tokens

| Function | Behavior | Methods |
|---|---|---|
| [`airdrop(name, { capacity, duration })`](products/airdrop.rs) | Allocate integer points to a list of recipients. Seal the list before claims. Unclaimed allocations expire at a common deadline. | `seal()`, `claim()`, `assign(to, units)`, `sealed()`, `claimed(to)`, `allocation(to)` |
| [`batchcredit(name, { duration })`](products/batchcredit.rs) | Issue independent expiring credit lots. Each lot can be spent in parts by its assigned holder until expiry. | `issue(to, units)`, `consume(id, units)`, `expires(id)`, `remaining(id)` |
| [`capped(name, { capacity })`](products/capped.rs) | Issue and transfer integer units with a hard lifetime issuance cap. Burning does not restore issuance capacity. | `burn(units)`, `mint(to, units)`, `issued()`, `supply()`, `balance(holder)`, `transfer(to, units)` |
| [`loyalty(name, { capacity })`](products/loyalty.rs) | A merchant records purchases once. Each threshold of accumulated stamps can be exchanged for a recorded reward. | `stamp(to, order)`, `redeem()`, `stamps(customer)`, `rewards(customer)` |
| [`voucherbook(name)`](products/voucherbook.rs) | An issuer creates prepaid service units. Only the holder can authorize a redemption against an unused receipt. | `issue(to, units)`, `spend(receipt, units)`, `balance(holder)`, `redeemed(holder, receipt)` |

## Wallets

| Function | Behavior | Methods |
|---|---|---|
| [`allowancewallet(name, { beneficiary, amount, duration })`](products/allowancewallet.rs) | A delegate can draw a periodic allowance to their own address until the owner revokes access or withdraws funds. | `draw(amount)`, `revoke()`, `balance()`, `deposit(amount)`, `revoked()`, `withdraw(amount)`, `remaining()` |
| [`clawback(name, { beneficiary, duration })`](products/clawback.rs) | A sponsor can cancel a grant during its review period. The beneficiary can accept early only after the sponsor waives cancellation. | `claim()`, `grant(amount)`, `waive()`, `revoke()`, `balance()`, `release_at()` |
| [`cooldown(name, { duration })`](products/cooldown.rs) | The first transfer is immediate. Each successful transfer starts a mandatory waiting period before the next one. | `send(amount, to)`, `ready()`, `balance()`, `deposit(amount)` |
| [`donationbox(name)`](products/donationbox.rs) | Donations are forwarded immediately to the creator with public cumulative donor totals and a unique donor count. | `total()`, `donate(amount)`, `donors()`, `balance()`, `donated(donor)` |
| [`envelope(name, { capacity })`](products/envelope.rs) | The owner assigns deposits to numbered envelopes and can reallocate between envelopes without creating funds. | `spend(bucket, to, amount)`, `balance()`, `allocate(bucket, amount)`, `allocated(bucket)`, `move_funds(source, target, amount)` |
| [`goalvault(name, { goal })`](products/goalvault.rs) | Contributions unlock one complete withdrawal to the owner each time the savings goal is reached. | `balance()`, `collect()`, `deposit(amount)`, `missing()` |
| [`guardian(name, { beneficiary, duration })`](products/guardian.rs) | A guardian can suspend spending once per owner authorization. The owner can rearm after the suspension ends. | `send(amount, to)`, `armed()`, `rearm()`, `freeze()`, `frozen()`, `balance()`, `deposit(amount)` |
| [`inheritance(name, { beneficiary, duration })`](products/inheritance.rs) | The owner renews an inactivity deadline by checking in. At expiry only the named heir can withdraw. | `send(amount, to)`, `balance()`, `deposit(amount)`, `inherit()`, `deadline()`, `heartbeat()` |
| [`installment(name, { beneficiary, amount, capacity, duration })`](products/installment.rs) | A fixed prepaid grant is released in equal installments after each period. The last installment absorbs rounding. | `fund()`, `paid()`, `claim()`, `balance()`, `available()` |
| [`matched(name, { beneficiary, duration })`](products/matched.rs) | The sponsor prepays a matching pool. Each donation pays twice its value to the beneficiary before expiry. Unmatched funds return to the sponsor on request after expiry. | `donate(amount)`, `balance()`, `matched()`, `reclaim()`, `sponsor(amount)`, `deadline()` |
| [`metered(name, { beneficiary, amount })`](products/metered.rs) | The payer authorizes prepaid units at a fixed price. The provider collects against an increasing cumulative meter reading up to the authorized unit count. | `buy(quantity)`, `charge(reading)`, `refund()`, `balance()`, `consumed()`, `authorized()` |
| [`reservevault(name, { amount, duration })`](products/reservevault.rs) | A fixed emergency reserve is protected until maturity. The owner can spend the excess immediately. | `send(amount, to)`, `balance()`, `deposit(amount)`, `maturity()`, `available()` |
| [`safelist(name, { duration })`](products/safelist.rs) | New payees must wait through the security delay. Removal is immediate and re-adding starts a fresh delay. | `send(amount, to)`, `allow(to)`, `remove(to)`, `allowed(to)`, `balance()`, `deposit(amount)` |
| [`subscription(name, { beneficiary, amount, duration })`](products/subscription.rs) | A subscriber prepays renewals. The provider may collect once when the current term ends. Cancellation returns unused credit and preserves already paid access. | `renew()`, `topup(amount)`, `active()`, `cancel()`, `balance()`, `expires()`, `canceled()` |
| [`sweep(name, { beneficiary, amount })`](products/sweep.rs) | Any caller can forward excess funds to a fixed beneficiary. The owner can withdraw only the retained float. | `excess()`, `balance()`, `deposit(amount)`, `forward()`, `withdraw(amount)` |
| [`vaultshares(name)`](products/vaultshares.rs) | Each deposit mints transferable internal shares backed one for one by XLM. Holders redeem by burning their own shares. | `mint(amount)`, `redeem(amount)`, `shares(user)`, `supply()`, `balance()`, `transfer(to, amount)` |
