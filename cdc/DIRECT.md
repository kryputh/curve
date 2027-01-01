# Direct contracts

Import any function from `@curve/cdc`. Each row links to the Rust implementation. Amounts are decimal XLM, durations are strings such as `7 days`, and addresses are Stellar G accounts. The caller supplies the transaction signature. Use a separate signing profile and `CDC.join(name, id)` for other participants. This release has no independent security audit.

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

## Finance

| Function | Behavior | Methods |
|---|---|---|
| [`auction(name, { amount, duration })`](products/auction.rs) | An ascending auction sells one winner record. Outbid participants can withdraw their full losing bids. Settlement pays the creator after the deadline. | `bid(amount)`, `ends()`, `credit(user)`, `leader()`, `refund()`, `settle()`, `balance()`, `highest()`, `settled()` |
| [`bond(name, { seller, beneficiary, amount, duration })`](products/bond.rs) | The principal posts a performance bond. An independent arbitrator can award a partial penalty to the beneficiary during the dispute window. Remaining funds return to the principal. Set seller to the arbitrator address. | `ends()`, `post()`, `award(amount)`, `closed()`, `balance()`, `penalty()`, `recover()` |
| [`forwarding(name, { beneficiary })`](products/forwarding.rs) | A merchant collects payments under unique per-payer order references. The current payout recipient can nominate a successor who must accept before funds redirect. | `pay(order, expected, amount)`, `paid(payer, order)`, `accept()`, `balance()`, `nominate(next)`, `recipient()` |
| [`payroll(name)`](products/payroll.rs) | An employer irrevocably funds individual payslips with one payroll number per employee. Employees withdraw their accumulated credit. | `owed(employee)`, `slip(employee, cycle)`, `credit(employee, cycle, amount)`, `balance()`, `collect()` |
| [`rebate(name, { amount, goal })`](products/rebate.rs) | A merchant rebates a fixed amount to each buyer on the first payment reaching the cumulative purchase threshold. The triggering payment must cover the rebate. | `pay(amount)`, `spent(user)`, `balance()`, `rewarded(user)` |
| [`rewardpool(name, { amount, duration })`](products/rewardpool.rs) | A sponsor funds a fixed reward per eligible address. One claim per address is allowed before expiry. Unused credit can be recovered after expiry. | `claim()`, `enroll(user)`, `balance()`, `claimed(user)`, `expires()`, `reclaim()`, `eligible(user)` |
| [`royalty(name, { amount })`](products/royalty.rs) | A creator earns a fixed royalty on each paid resale of a single ownership record. The current owner posts or cancels a listing. | `buy(seller, amount)`, `list(amount)`, `price()`, `sales()`, `cancel()`, `holder()`, `balance()` |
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

## Rentals

| Function | Behavior | Methods |
|---|---|---|
| [`mileage(name, { beneficiary, capacity })`](products/mileage.rs) | A renter accepts an opening odometer reading and reports a closing reading. The owner confirms the exact report to finalize distance and excess mileage. | `offer(meter)`, `accept(meter)`, `excess()`, `report(meter)`, `closing()`, `confirm(meter)`, `opening()`, `distance()`, `finalized()` |

## Security

| Function | Behavior | Methods |
|---|---|---|
| [`circuit(name, { beneficiary, duration })`](products/circuit.rs) | A guardian can trip an emergency stop. Only the operator can reset it after a minimum pause. Consumers check the open flag. | `open()`, `trip()`, `reset()`, `resets()` |
| [`consent(name, { duration })`](products/consent.rs) | Each user grants a recipient access for a specific purpose until expiry. Either party can terminate the grant. Records are public. | `permit(to, purpose)`, `revoke(to, purpose)`, `allowed(subject, to, purpose)`, `decline(subject, purpose)` |
| [`handover(name, { duration })`](products/handover.rs) | Two-step control transfer. The nominated operator must accept before the nomination expires. | `accept()`, `cancel()`, `nominate(to)`, `nominated()`, `controller()` |
| [`quota(name, { capacity, duration })`](products/quota.rs) | An administrator meters consumption per address in fixed time windows. Unused credits expire. | `left(user)`, `charge(user, units)` |
| [`redemption(name)`](products/redemption.rs) | An issuer assigns single-use public voucher serials to recipients. Revoked or spent serials cannot be reissued. | `void(serial)`, `issue(serial, to)`, `redeem(serial)`, `status(serial)` |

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
