export interface ContractInfo {
  id: string;
  name: string;
  kind: string;
}

export type Amount = string | number;
export interface WalletOptions {
  limit?: Amount;
}
export interface VaultOptions extends WalletOptions {
  lock?: string;
}
export interface PollOptions {
  question: string;
  options: string[];
  duration: string;
}
export interface PassesOptions {
  title: string;
  capacity: number;
}
export interface WorkflowOptions {
  stages: string[];
  selfService?: boolean;
}

export interface Money extends ContractInfo {
  deposit(amount: Amount): Promise<void>;
  withdraw(amount: Amount): Promise<void>;
  send(amount: Amount, address: string): Promise<void>;
  balance(): Promise<string>;
  unlock(): Promise<Date>;
}

export interface Poll extends ContractInfo {
  /** Options are numbered starting at 1. */
  vote(oneBased: number): Promise<void>;
  results(): Promise<Array<{ option: string; votes: number }>>;
  closes(): Promise<Date>;
}

export interface Passes extends ContractInfo {
  claim(): Promise<number>;
  remaining(): Promise<number>;
}

export interface Workflow extends ContractInfo {
  open(): Promise<number>;
  count(): Promise<number>;
  status(id: number): Promise<string>;
  advance(id: number): Promise<string>;
}

// BEGIN CDC types
/** Publish a fixed agenda after invited speakers confirm their titles. */
export interface AgendaContract extends ContractInfo {
  title(slot: number): Promise<string>;
  accept(slot: number, title: string): Promise<void>;
  publish(): Promise<void>;
  speaker(slot: number): Promise<string>;
  schedule(slot: number, speaker: string, title: string): Promise<void>;
  confirmed(slot: number): Promise<boolean>;
  published(): Promise<boolean>;
}
export function agenda(name: string, options: { capacity: number }): Promise<AgendaContract>;

/** Allocate integer points to a list of recipients. Seal the list before claims. Unclaimed allocations expire at a common deadline. */
export interface AirdropContract extends ContractInfo {
  seal(): Promise<void>;
  claim(): Promise<number>;
  assign(to: string, units: number): Promise<void>;
  sealed(): Promise<boolean>;
  claimed(to: string): Promise<boolean>;
  allocation(to: string): Promise<number>;
}
export function airdrop(name: string, options: { capacity: number; duration: string }): Promise<AirdropContract>;

/** A delegate can draw a periodic allowance to their own address until the owner revokes access or withdraws funds. */
export interface AllowancewalletContract extends ContractInfo {
  draw(amount: Amount): Promise<void>;
  revoke(): Promise<void>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
  revoked(): Promise<boolean>;
  withdraw(amount: Amount): Promise<void>;
  remaining(): Promise<string>;
}
export function allowancewallet(name: string, options: { beneficiary: string; amount: Amount; duration: string }): Promise<AllowancewalletContract>;

/** Exchange fixed amounts of two distinct seven-decimal assets between named parties, atomically. The owner escrows the base asset; only the counterparty can pay the full quote amount directly to the owner and receive the escrow. Funding and acceptance stop at expiry. Only the owner can cancel at or after expiry, refunding a funded offer. Status: 0 offered, 1 funded, 2 exchanged, 3 cancelled. No partial fill or administrator withdrawal; unsolicited transfers do not change the terms and cannot be reclaimed. */
export interface AtomictradeContract extends ContractInfo {
  fund(): Promise<void>;
  asset(): Promise<string>;
  owner(): Promise<string>;
  price(): Promise<string>;
  accept(): Promise<void>;
  amount(): Promise<string>;
  cancel(): Promise<void>;
  status(): Promise<number>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  quote_asset(): Promise<string>;
  counterparty(): Promise<string>;
  quote_balance(): Promise<string>;
}
export function atomictrade(name: string, options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; duration: string }): Promise<AtomictradeContract>;

/** The organizer attests attendance at scheduled numbered events. Each participant earns at most one credit per event. Capacity sets the event count. */
export interface AttendanceContract extends ContractInfo {
  mark(participant: string, event: number): Promise<void>;
  credits(participant: string): Promise<number>;
  attended(participant: string, event: number): Promise<boolean>;
  complete(participant: string): Promise<boolean>;
}
export function attendance(name: string, options: { capacity: number }): Promise<AttendanceContract>;

/** An ascending auction sells one winner record. Outbid participants can withdraw their full losing bids. Settlement pays the creator after the deadline. */
export interface AuctionContract extends ContractInfo {
  bid(amount: Amount): Promise<void>;
  ends(): Promise<Date>;
  credit(user: string): Promise<string>;
  leader(): Promise<string>;
  refund(): Promise<void>;
  settle(): Promise<void>;
  balance(): Promise<string>;
  highest(): Promise<string>;
  settled(): Promise<boolean>;
}
export function auction(name: string, options: { amount: Amount; duration: string }): Promise<AuctionContract>;

/** Two collaborators attest to the same public work reference. A proposer may retract a pending proposal. Confirmed pairs persist without implying legal ownership. */
export interface AuthorshipContract extends ContractInfo {
  confirm(reference: string, proposer: string): Promise<void>;
  propose(colleague: string, reference: string): Promise<void>;
  retract(reference: string): Promise<void>;
  proposer(reference: string): Promise<string>;
  confirmed(reference: string): Promise<boolean>;
  collaborator(reference: string): Promise<string>;
}
export function authorship(name: string, options?: Record<string, never>): Promise<AuthorshipContract>;

/** Issue independent expiring credit lots. Each lot can be spent in parts by its assigned holder until expiry. */
export interface BatchcreditContract extends ContractInfo {
  issue(to: string, units: number): Promise<number>;
  consume(id: number, units: number): Promise<void>;
  expires(id: number): Promise<Date>;
  remaining(id: number): Promise<number>;
}
export function batchcredit(name: string, options: { duration: string }): Promise<BatchcreditContract>;

/** The principal posts a performance bond. An independent arbitrator can award a partial penalty to the beneficiary during the dispute window. Remaining funds return to the principal. Set seller to the arbitrator address. */
export interface BondContract extends ContractInfo {
  ends(): Promise<Date>;
  post(): Promise<void>;
  award(amount: Amount): Promise<void>;
  closed(): Promise<boolean>;
  balance(): Promise<string>;
  penalty(): Promise<string>;
  recover(): Promise<void>;
}
export function bond(name: string, options: { seller: string; beneficiary: string; amount: Amount; duration: string }): Promise<BondContract>;

/** Issue integer units on a linear bonding curve with exact reverse pricing. Users choose slippage limits on purchases and sales. */
export interface BondingContract extends ContractInfo {
  ask(): Promise<string>;
  bid(): Promise<string>;
  buy(maximum: Amount): Promise<void>;
  sell(minimum: Amount): Promise<void>;
  units(holder: string): Promise<number>;
  supply(): Promise<number>;
  balance(): Promise<string>;
}
export function bonding(name: string, options: { amount: Amount; capacity: number }): Promise<BondingContract>;

/** Record balanced debit and credit entries with irreversible reversal records. */
export interface BookkeepingContract extends ContractInfo {
  post(reference: string, debit: number, credit: number, units: number): Promise<void>;
  debits(account: number): Promise<number>;
  posted(reference: string): Promise<boolean>;
  credits(account: number): Promise<number>;
  reverse(reference: string): Promise<void>;
  reversed(reference: string): Promise<boolean>;
}
export function bookkeeping(name: string, options: { capacity: number }): Promise<BookkeepingContract>;

/** Track numbered physical copies up to capacity. A librarian issues and checks in loans with due dates and grants one renewal per loan. */
export interface BookloanContract extends ContractInfo {
  due(copy: number): Promise<Date>;
  renew(copy: number): Promise<void>;
  checkin(copy: number): Promise<void>;
  overdue(copy: number): Promise<boolean>;
  borrowed(copy: number): Promise<boolean>;
  borrower(copy: number): Promise<string>;
  checkout(copy: number, reader: string): Promise<void>;
}
export function bookloan(name: string, options: { capacity: number; duration: string }): Promise<BookloanContract>;

/** The sponsor funds one reward. Entrants submit one unique public reference per address. The sponsor selects a winner before the deadline or reclaims the reward afterward. */
export interface BountyContract extends ContractInfo {
  fund(): Promise<void>;
  award(user: string): Promise<void>;
  entry(user: string): Promise<string>;
  closed(): Promise<boolean>;
  submit(reference: string): Promise<void>;
  winner(): Promise<string>;
  balance(): Promise<string>;
  reclaim(): Promise<void>;
  deadline(): Promise<Date>;
}
export function bounty(name: string, options: { amount: Amount; duration: string }): Promise<BountyContract>;

/** Define a fixed bill of materials with up to sixteen components. Packing and unpacking consume and restore components atomically. */
export interface BundleContract extends ContractInfo {
  define(part: number, quantity: number): Promise<void>;
  packed(): Promise<number>;
  unpack(quantity: number): Promise<void>;
  restock(part: number, quantity: number): Promise<void>;
  assemble(quantity: number): Promise<void>;
  required(part: number): Promise<number>;
  remaining(part: number): Promise<number>;
}
export function bundle(name: string, options: { capacity: number }): Promise<BundleContract>;

/** An issuer assigns limited units before funding a fixed-price buyback. Sellers redeem their own remaining units. Only excess backing can be withdrawn. */
export interface BuybackContract extends ContractInfo {
  units(holder: string): Promise<number>;
  assign(holder: string, units: number): Promise<void>;
  excess(): Promise<void>;
  redeem(units: number): Promise<void>;
  balance(): Promise<string>;
  activate(): Promise<void>;
  reserved(): Promise<string>;
}
export function buyback(name: string, options: { amount: Amount }): Promise<BuybackContract>;

/** A lab certifies instrument readings against a reference and maximum absolute error. Failed recalibration immediately invalidates previous coverage. Each attempt records an immutable error. */
export interface CalibrationContract extends ContractInfo {
  error(serial: string, attempt: number): Promise<number>;
  valid(serial: string): Promise<boolean>;
  expires(serial: string): Promise<Date>;
  attempts(serial: string): Promise<number>;
  calibrate(serial: string, expected: number, measured: number): Promise<boolean>;
}
export function calibration(name: string, options: { capacity: number; duration: string }): Promise<CalibrationContract>;

/** Issue and transfer integer units with a hard lifetime issuance cap. Burning does not restore issuance capacity. */
export interface CappedContract extends ContractInfo {
  burn(units: number): Promise<void>;
  mint(to: string, units: number): Promise<void>;
  issued(): Promise<number>;
  supply(): Promise<number>;
  balance(holder: string): Promise<number>;
  transfer(to: string, units: number): Promise<void>;
}
export function capped(name: string, options: { capacity: number }): Promise<CappedContract>;

/** Require a counterparty to approve proposed changes within a total budget. */
export interface ChangeorderContract extends ContractInfo {
  units(reference: string): Promise<number>;
  decide(reference: string, approve: boolean): Promise<void>;
  status(reference: string): Promise<number>;
  propose(reference: string, units: number): Promise<void>;
  remaining(): Promise<number>;
}
export function changeorder(name: string, options: { beneficiary: string; capacity: number }): Promise<ChangeorderContract>;

/** Configure a route of named signers who must attest in sequence. Record a public receipt reference and ledger time at each stop. */
export interface CheckpointContract extends ContractInfo {
  stamp(position: number, reference: string): Promise<void>;
  assign(position: number, signer: string): Promise<void>;
  receipt(position: number): Promise<string>;
  progress(): Promise<number>;
  timestamp(position: number): Promise<Date>;
}
export function checkpoint(name: string, options: { capacity: number }): Promise<CheckpointContract>;

/** A founder starts a circle. Members can sponsor new members until capacity is reached. Sponsors cannot leave until their dependents leave. Outstanding invitations lapse when their sponsor leaves. */
export interface CircleContract extends ContractInfo {
  join(sponsor: string): Promise<void>;
  leave(): Promise<void>;
  cancel(guest: string): Promise<void>;
  invite(guest: string): Promise<void>;
  member(user: string): Promise<boolean>;
  members(): Promise<number>;
  sponsor(user: string): Promise<string>;
  dependents(user: string): Promise<number>;
  generation(user: string): Promise<number>;
}
export function circle(name: string, options: { capacity: number }): Promise<CircleContract>;

/** A guardian can trip an emergency stop. Only the operator can reset it after a minimum pause. Consumers check the open flag. */
export interface CircuitContract extends ContractInfo {
  open(): Promise<boolean>;
  trip(): Promise<void>;
  reset(): Promise<void>;
  resets(): Promise<Date>;
}
export function circuit(name: string, options: { beneficiary: string; duration: string }): Promise<CircuitContract>;

/** The teacher offers seats and students accept or drop them. Offers do not reserve capacity. Closing enrollment prevents new offers and enrollments. */
export interface ClassroomContract extends ContractInfo {
  drop(): Promise<void>;
  close(): Promise<void>;
  enroll(): Promise<void>;
  invite(student: string): Promise<void>;
  invited(student: string): Promise<boolean>;
  enrolled(student: string): Promise<boolean>;
  remaining(): Promise<number>;
}
export function classroom(name: string, options: { capacity: number }): Promise<ClassroomContract>;

/** A sponsor can cancel a grant during its review period. The beneficiary can accept early only after the sponsor waives cancellation. */
export interface ClawbackContract extends ContractInfo {
  claim(): Promise<void>;
  grant(amount: Amount): Promise<void>;
  waive(): Promise<void>;
  revoke(): Promise<void>;
  balance(): Promise<string>;
  release_at(): Promise<Date>;
}
export function clawback(name: string, options: { beneficiary: string; duration: string }): Promise<ClawbackContract>;

/** One irrevocable fixed grant to a named beneficiary. Owner funding starts the linear schedule atomically and can occur only once. Cliff is a duration such as 90 days, no greater than the full duration. Nothing is claimable before the cliff; at the cliff the beneficiary can claim cumulative vesting since funding. Entitlement rounds down to raw asset units and reaches the exact grant at maturity. Status: 0 unfunded, 1 active, 2 fully claimed. There is no revocation or owner reclaim. Donations do not increase the grant and cannot be recovered. Issuers and holders with the SAC issuer sentinel balance of i64::MAX are conservatively rejected. */
export interface CliffvestingContract extends ContractInfo {
  end(): Promise<Date>;
  fund(): Promise<void>;
  asset(): Promise<string>;
  claim(): Promise<string>;
  cliff(): Promise<Date>;
  owner(): Promise<string>;
  start(): Promise<Date>;
  total(): Promise<string>;
  status(): Promise<number>;
  balance(): Promise<string>;
  claimed(): Promise<string>;
  available(): Promise<string>;
  recipient(): Promise<string>;
  remaining(): Promise<string>;
  cliff_seconds(): Promise<number>;
}
export function cliffvesting(name: string, options: { beneficiary: string; amount: Amount; duration: string; cliff: string }): Promise<CliffvestingContract>;

/** Set a maximum temperature in tenths of a Kelvin and bind a reporting address. Retain peak temperature and the first breach after finalization. */
export interface ColdchainContract extends ContractInfo {
  peak(): Promise<number>;
  finish(): Promise<void>;
  report(reading: number): Promise<void>;
  sealed(): Promise<boolean>;
  samples(): Promise<number>;
  breached(): Promise<boolean>;
  firstbreach(): Promise<Date>;
}
export function coldchain(name: string, options: { beneficiary: string; capacity: number }): Promise<ColdchainContract>;

/** Mint capped, numbered collectibles with public metadata. Only the current holder can transfer or burn a serial. Burns never replenish issuance. */
export interface CollectionContract extends ContractInfo {
  burn(id: number): Promise<void>;
  mint(to: string, reference: string): Promise<number>;
  burned(id: number): Promise<boolean>;
  holder(id: number): Promise<string>;
  minted(): Promise<number>;
  metadata(id: number): Promise<string>;
  transfer(id: number, to: string): Promise<void>;
}
export function collection(name: string, options: { capacity: number }): Promise<CollectionContract>;

/** Each user grants a recipient access for a specific purpose until expiry. Either party can terminate the grant. Records are public. */
export interface ConsentContract extends ContractInfo {
  permit(to: string, purpose: string): Promise<void>;
  revoke(to: string, purpose: string): Promise<void>;
  allowed(subject: string, to: string, purpose: string): Promise<boolean>;
  decline(subject: string, purpose: string): Promise<void>;
}
export function consent(name: string, options: { duration: string }): Promise<ConsentContract>;

/** The first transfer is immediate. Each successful transfer starts a mandatory waiting period before the next one. */
export interface CooldownContract extends ContractInfo {
  send(amount: Amount, to: string): Promise<void>;
  ready(): Promise<Date>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
}
export function cooldown(name: string, options: { duration: string }): Promise<CooldownContract>;

/** Run a fixed-size council with chair nominations, nominee acceptance, resignation and vacant seat tracking. */
export interface CouncilContract extends ContractInfo {
  seats(): Promise<number>;
  accept(seat: number): Promise<void>;
  member(seat: number): Promise<string>;
  resign(): Promise<void>;
  nominee(seat: number): Promise<string>;
  nominate(seat: number, user: string): Promise<void>;
}
export function council(name: string, options: { capacity: number }): Promise<CouncilContract>;

/** The organizer and named beneficiary alternate speaking turns, starting with the organizer. Capacity fixes the total number of public arguments. */
export interface DebateContract extends ContractInfo {
  next(): Promise<string>;
  argue(reference: string): Promise<number>;
  speaker(id: number): Promise<string>;
  argument(id: number): Promise<string>;
  finished(): Promise<boolean>;
}
export function debate(name: string, options: { beneficiary: string; capacity: number }): Promise<DebateContract>;

/** Assign one unit of representation to another address. Prevent chains and cycles, allow recall, and track each representative’s backing. */
export interface DelegationContract extends ContractInfo {
  recall(): Promise<void>;
  backing(user: string): Promise<number>;
  delegate(to: string): Promise<void>;
  representative(user: string): Promise<string>;
}
export function delegation(name: string, options?: Record<string, never>): Promise<DelegationContract>;

/** Publish public directory references. Each change invalidates the curator’s verification, which must match the exact current revision. */
export interface DirectoryContract extends ContractInfo {
  update(reference: string): Promise<number>;
  verify(user: string, revision: number): Promise<void>;
  revision(user: string): Promise<number>;
  verified(user: string): Promise<boolean>;
  reference(user: string): Promise<string>;
}
export function directory(name: string, options?: Record<string, never>): Promise<DirectoryContract>;

/** Donations are forwarded immediately to the creator with public cumulative donor totals and a unique donor count. */
export interface DonationboxContract extends ContractInfo {
  total(): Promise<string>;
  donate(amount: Amount): Promise<void>;
  donors(): Promise<number>;
  balance(): Promise<string>;
  donated(donor: string): Promise<string>;
}
export function donationbox(name: string, options?: Record<string, never>): Promise<DonationboxContract>;

/** Two opponents take one to three stones per turn. The player taking the final stone wins. */
export interface DuelContract extends ContractInfo {
  take(count: number): Promise<void>;
  turn(): Promise<string>;
  winner(): Promise<string>;
  remaining(): Promise<number>;
}
export function duel(name: string, options: { beneficiary: string; capacity: number }): Promise<DuelContract>;

/** One sale record is awarded to the first buyer accepting a falling price. The price descends from goal to amount over duration and remains at the floor. */
export interface DutchsaleContract extends ContractInfo {
  buy(maximum: Amount): Promise<string>;
  sold(): Promise<boolean>;
  buyer(): Promise<string>;
  price(): Promise<string>;
  balance(): Promise<string>;
}
export function dutchsale(name: string, options: { goal: Amount; amount: Amount; duration: string }): Promise<DutchsaleContract>;

/** A buyer reserves with a deposit of amount. Paying the remainder of goal closes the sale. The merchant may cancel and refund, otherwise a missed deadline forfeits the deposit. */
export interface EarnestContract extends ContractInfo {
  cancel(): Promise<void>;
  status(): Promise<number>;
  balance(): Promise<string>;
  forfeit(): Promise<void>;
  reserve(): Promise<void>;
  complete(): Promise<void>;
  deadline(): Promise<Date>;
}
export function earnest(name: string, options: { seller: string; amount: Amount; goal: Amount; duration: string }): Promise<EarnestContract>;

/** Users allocate a limited personal supply of endorsements to other addresses by skill. Retracting one restores a slot. */
export interface EndorsementsContract extends ContractInfo {
  endorse(target: string, skill: string): Promise<void>;
  retract(target: string, skill: string): Promise<void>;
  support(target: string, skill: string): Promise<number>;
  endorsed(user: string, target: string, skill: string): Promise<boolean>;
  available(user: string): Promise<number>;
}
export function endorsements(name: string, options: { capacity: number }): Promise<EndorsementsContract>;

/** The owner assigns deposits to numbered envelopes and can reallocate between envelopes without creating funds. */
export interface EnvelopeContract extends ContractInfo {
  spend(bucket: number, to: string, amount: Amount): Promise<void>;
  balance(): Promise<string>;
  allocate(bucket: number, amount: Amount): Promise<void>;
  allocated(bucket: number): Promise<string>;
  move_funds(source: number, target: number, amount: Amount): Promise<void>;
}
export function envelope(name: string, options: { capacity: number }): Promise<EnvelopeContract>;

/** Authorize a borrower for a numbered asset. Track acceptance, return and inspection before reissuing or retiring it. */
export interface EquipmentContract extends ContractInfo {
  offer(id: number, borrower: string): Promise<void>;
  accept(id: number): Promise<void>;
  cancel(id: number): Promise<void>;
  status(id: number): Promise<number>;
  inspect(id: number, retire: boolean): Promise<void>;
  borrower(id: number): Promise<string>;
  handback(id: number): Promise<void>;
}
export function equipment(name: string, options: { capacity: number }): Promise<EquipmentContract>;

/** Each invited student starts a separate timed attempt. The first submission before that student’s deadline locks the public answer reference. */
export interface ExamContract extends ContractInfo {
  start(): Promise<void>;
  answer(student: string): Promise<string>;
  invite(student: string): Promise<void>;
  submit(reference: string): Promise<void>;
  expires(student: string): Promise<Date>;
  submitted(student: string): Promise<boolean>;
}
export function exam(name: string, options: { duration: string }): Promise<ExamContract>;

/** A trusted publisher posts ordered unsigned readings. A consumer can reject stale values automatically. */
export interface FeedContract extends ContractInfo {
  fresh(): Promise<boolean>;
  latest(): Promise<number>;
  publish(sequence: number, value: number): Promise<void>;
  sequence(): Promise<number>;
}
export function feed(name: string, options: { duration: string }): Promise<FeedContract>;

/** Track audit findings, remediation revisions and independent acceptance. */
export interface FindingContract extends ContractInfo {
  remedy(issue: string, evidence: string): Promise<number>;
  report(issue: string): Promise<void>;
  review(issue: string, revision: number, close: boolean): Promise<void>;
  status(issue: string): Promise<number>;
  evidence(issue: string, revision: number): Promise<string>;
  revisions(issue: string): Promise<number>;
  outstanding(): Promise<number>;
}
export function finding(name: string, options: { beneficiary: string }): Promise<FindingContract>;

/** Maintain directed follows. A target can block a follower, remove the relationship and prevent new follows until unblocked. */
export interface FollowsContract extends ContractInfo {
  block(follower: string): Promise<void>;
  follow(target: string): Promise<void>;
  blocked(user: string, follower: string): Promise<boolean>;
  unblock(follower: string): Promise<void>;
  unfollow(target: string): Promise<void>;
  followers(target: string): Promise<number>;
  following(user: string, target: string): Promise<boolean>;
}
export function follows(name: string, options?: Record<string, never>): Promise<FollowsContract>;

/** Open a public question, append answers and let the question author select a single answer. Accepted questions close to further replies. */
export interface ForumContract extends ContractInfo {
  ask(reference: string): Promise<number>;
  reply(id: number, reference: string): Promise<number>;
  accept(id: number, index: number): Promise<void>;
  answer(id: number, index: number): Promise<string>;
  replies(id: number): Promise<number>;
  accepted(id: number): Promise<number>;
  question(id: number): Promise<string>;
}
export function forum(name: string, options?: Record<string, never>): Promise<ForumContract>;

/** A merchant collects payments under unique per-payer order references. The current payout recipient can nominate a successor who must accept before funds redirect. */
export interface ForwardingContract extends ContractInfo {
  pay(order: number, expected: string, amount: Amount): Promise<void>;
  paid(payer: string, order: number): Promise<string>;
  accept(): Promise<void>;
  balance(): Promise<string>;
  nominate(next: string): Promise<void>;
  recipient(): Promise<string>;
}
export function forwarding(name: string, options: { beneficiary: string }): Promise<ForwardingContract>;

/** Distribute base items. Players consume two items of equal tier to craft one higher-tier item, or salvage it back to one lower-tier item. */
export interface FusionContract extends ContractInfo {
  craft(tier: number): Promise<void>;
  grant(player: string, quantity: number): Promise<void>;
  balance(player: string, tier: number): Promise<number>;
  salvage(tier: number): Promise<void>;
}
export function fusion(name: string, options: { capacity: number }): Promise<FusionContract>;

/** Contributions unlock one complete withdrawal to the owner each time the savings goal is reached. */
export interface GoalvaultContract extends ContractInfo {
  balance(): Promise<string>;
  collect(): Promise<void>;
  deposit(amount: Amount): Promise<void>;
  missing(): Promise<string>;
}
export function goalvault(name: string, options: { goal: Amount }): Promise<GoalvaultContract>;

/** Publish public scores from 0 to 100 for numbered assignments. Scores are immutable. The integer average becomes available when all assignments are graded. */
export interface GradebookContract extends ContractInfo {
  grade(student: string, task: number, points: number): Promise<void>;
  score(student: string, task: number): Promise<number>;
  graded(student: string): Promise<number>;
  average(student: string): Promise<number>;
}
export function gradebook(name: string, options: { capacity: number }): Promise<GradebookContract>;

/** Customers reserve a fixed-price unit each. The merchant receives the pool immediately at full capacity. An incomplete order can be refunded at expiry. Delivery remains external. */
export interface GroupbuyContract extends ContractInfo {
  refund(): Promise<void>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  reserve(): Promise<void>;
  complete(): Promise<boolean>;
  quantity(): Promise<number>;
  reserved(user: string): Promise<boolean>;
}
export function groupbuy(name: string, options: { amount: Amount; capacity: number; duration: string }): Promise<GroupbuyContract>;

/** Allocate group admission quotas and account for admission and released places. */
export interface GroupentryContract extends ContractInfo {
  free(): Promise<number>;
  admit(leader: string, places: number): Promise<void>;
  issue(leader: string, places: number): Promise<void>;
  release(leader: string, places: number): Promise<void>;
  admitted(): Promise<number>;
  remaining(leader: string): Promise<number>;
}
export function groupentry(name: string, options: { beneficiary: string; capacity: number }): Promise<GroupentryContract>;

/** A guardian can suspend spending once per owner authorization. The owner can rearm after the suspension ends. */
export interface GuardianContract extends ContractInfo {
  send(amount: Amount, to: string): Promise<void>;
  armed(): Promise<boolean>;
  rearm(): Promise<void>;
  freeze(): Promise<void>;
  frozen(): Promise<boolean>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
}
export function guardian(name: string, options: { beneficiary: string; duration: string }): Promise<GuardianContract>;

/** Submit one guest entry per address. The host can accept it into a permanent numbered guestbook or decline so the author can try again. All submissions are public. */
export interface GuestbookContract extends ContractInfo {
  write(reference: string): Promise<void>;
  author(id: number): Promise<string>;
  review(user: string, reference: string, accept: boolean): Promise<void>;
  entries(): Promise<number>;
  pending(user: string): Promise<boolean>;
  withdraw(): Promise<void>;
  published(id: number): Promise<string>;
}
export function guestbook(name: string, options?: Record<string, never>): Promise<GuestbookContract>;

/** Two-step control transfer. The nominated operator must accept before the nomination expires. */
export interface HandoverContract extends ContractInfo {
  accept(): Promise<void>;
  cancel(): Promise<void>;
  nominate(to: string): Promise<void>;
  nominated(): Promise<string>;
  controller(): Promise<string>;
}
export function handover(name: string, options: { duration: string }): Promise<HandoverContract>;

/** An operator reports liveness. Anyone may record one outage per missed heartbeat window. */
export interface HeartbeatContract extends ContractInfo {
  ping(): Promise<void>;
  alive(): Promise<boolean>;
  report(): Promise<void>;
  outages(): Promise<number>;
}
export function heartbeat(name: string, options: { duration: string }): Promise<HeartbeatContract>;

/** Accept public tickets with operator responses and response deadlines. */
export interface HelpdeskContract extends ContractInfo {
  file(reference: string): Promise<number>;
  late(id: number): Promise<boolean>;
  answer(id: number, response: string): Promise<void>;
  ticket(id: number): Promise<string>;
  response(id: number): Promise<string>;
  deadline_at(id: number): Promise<Date>;
}
export function helpdesk(name: string, options: { beneficiary: string; duration: string }): Promise<HelpdeskContract>;

/** The owner renews an inactivity deadline by checking in. At expiry only the named heir can withdraw. */
export interface InheritanceContract extends ContractInfo {
  send(amount: Amount, to: string): Promise<void>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
  inherit(): Promise<void>;
  deadline(): Promise<Date>;
  heartbeat(): Promise<void>;
}
export function inheritance(name: string, options: { beneficiary: string; duration: string }): Promise<InheritanceContract>;

/** The issuer fixes an acceptance threshold before inspection begins. An independent inspector records unique sample IDs. The batch passes only after the full sample count. */
export interface InspectionContract extends ContractInfo {
  faults(): Promise<number>;
  passed(): Promise<boolean>;
  tested(serial: string): Promise<boolean>;
  inspect(serial: string, good: boolean): Promise<void>;
  outcome(serial: string): Promise<boolean>;
  configure(tolerated: number): Promise<void>;
  inspected(): Promise<number>;
}
export function inspection(name: string, options: { beneficiary: string; capacity: number }): Promise<InspectionContract>;

/** A buyer prepays a seller for an inspection period. The buyer can return the payment during that window. Approval or expiry pays the seller. */
export interface InspectionpayContract extends ContractInfo {
  fund(): Promise<void>;
  closed(): Promise<boolean>;
  balance(): Promise<string>;
  decline(): Promise<void>;
  release(): Promise<void>;
  deadline(): Promise<Date>;
}
export function inspectionpay(name: string, options: { seller: string; amount: Amount; duration: string }): Promise<InspectionpayContract>;

/** A fixed prepaid grant is released in equal installments after each period. The last installment absorbs rounding. */
export interface InstallmentContract extends ContractInfo {
  fund(): Promise<void>;
  paid(): Promise<string>;
  claim(): Promise<string>;
  balance(): Promise<string>;
  available(): Promise<string>;
}
export function installment(name: string, options: { beneficiary: string; amount: Amount; capacity: number; duration: string }): Promise<InstallmentContract>;

/** The operator appends immutable public entries and can permanently seal the log. */
export interface JournalContract extends ContractInfo {
  seal(): Promise<void>;
  size(): Promise<number>;
  entry(id: number): Promise<string>;
  append(value: string): Promise<number>;
  sealed(): Promise<boolean>;
}
export function journal(name: string, options?: Record<string, never>): Promise<JournalContract>;

/** A referee submits personal bests until a season closes. The first player to achieve the highest score wins. */
export interface LeaderboardContract extends ContractInfo {
  best(player: string): Promise<number>;
  closes(): Promise<Date>;
  leader(): Promise<string>;
  submit(player: string, points: number): Promise<void>;
  highscore(): Promise<number>;
}
export function leaderboard(name: string, options: { duration: string }): Promise<LeaderboardContract>;

/** A caller holds a resource for a bounded interval. A monotonically increasing ticket prevents stale releases. */
export interface LeaseContract extends ContractInfo {
  active(): Promise<boolean>;
  ticket(): Promise<number>;
  acquire(): Promise<number>;
  release(ticket: number): Promise<void>;
}
export function lease(name: string, options: { duration: string }): Promise<LeaseContract>;

/** A manager credits leave days. A worker requests days and a manager settles the reservation by confirming or restoring days. */
export interface LeavebankContract extends ContractInfo {
  cancel(): Promise<void>;
  credit(worker: string, days: number): Promise<void>;
  decide(worker: string, approve: boolean): Promise<void>;
  pending(worker: string): Promise<number>;
  request(days: number): Promise<void>;
  available(worker: string): Promise<number>;
}
export function leavebank(name: string, options?: Record<string, never>): Promise<LeavebankContract>;

/** Prevent document retirement while any legal hold remains active. */
export interface LegalholdContract extends ContractInfo {
  held(document: string, case_id: string): Promise<boolean>;
  hold(document: string, case_id: string): Promise<void>;
  holds(document: string): Promise<number>;
  retire(document: string): Promise<void>;
  release(document: string, case_id: string): Promise<void>;
  retired(document: string): Promise<boolean>;
  register(document: string): Promise<void>;
}
export function legalhold(name: string, options: { beneficiary: string }): Promise<LegalholdContract>;

/** An issuer creates a capped supply of integer units. A seller can list units at a fixed price and another account can atomically fill part of that listing. */
export interface LimitbookContract extends ContractInfo {
  fill(seller: string, quantity: number, price: Amount): Promise<void>;
  issue(to: string, units: number): Promise<void>;
  price(seller: string): Promise<string>;
  units(holder: string): Promise<number>;
  cancel(): Promise<void>;
  listed(seller: string): Promise<number>;
  list_units(units: number, price: Amount): Promise<void>;
}
export function limitbook(name: string, options: { capacity: number }): Promise<LimitbookContract>;

/** A two-asset constant-product AMM with immutable fees of at most 100 basis points. Deposits cap both spends and protect minimum LP shares; swaps and proportional withdrawals protect minimum outputs. Seven-decimal shares round down, deposit spends round up, swap fees round up, and 0.0001000 shares remain permanently locked. Each amount and reserve is bounded to 1e19 raw units. Unsolicited transfers remain unallocated surplus; there is no administrator withdrawal. */
export interface LiquiditypoolContract extends ContractInfo {
  fee(): Promise<number>;
  swap(base_in: boolean, amount: Amount, min_output: Amount): Promise<string>;
  asset(): Promise<string>;
  supply(): Promise<string>;
  balance(): Promise<string>;
  deposit(max_base: Amount, max_quote: Amount, min_shares: Amount): Promise<string>;
  reserve(): Promise<string>;
  withdraw(shares: Amount, min_base: Amount, min_quote: Amount): Promise<string>;
  quote_asset(): Promise<string>;
  quote_reserve(): Promise<string>;
}
export function liquiditypool(name: string, options: { quote: string; fee: number }): Promise<LiquiditypoolContract>;

/** A merchant records purchases once. Each threshold of accumulated stamps can be exchanged for a recorded reward. */
export interface LoyaltyContract extends ContractInfo {
  stamp(to: string, order: string): Promise<void>;
  redeem(): Promise<number>;
  stamps(customer: string): Promise<number>;
  rewards(customer: string): Promise<number>;
}
export function loyalty(name: string, options: { capacity: number }): Promise<LoyaltyContract>;

/** A technician logs service intervals. A machine operator records run hours up to the maintenance limit. A service record must provide the latest meter reading. */
export interface MaintenanceContract extends ContractInfo {
  hours(): Promise<number>;
  record(id: number): Promise<string>;
  operate(hours: number): Promise<void>;
  service(meter: number, reference: string): Promise<number>;
  services(): Promise<number>;
  intervalleft(): Promise<number>;
}
export function maintenance(name: string, options: { beneficiary: string; capacity: number }): Promise<MaintenanceContract>;

/** Delegate a bounded number of actions under a specified scope. */
export interface MandateContract extends ContractInfo {
  scope(): Promise<string>;
  record(scope: string, reference: string): Promise<void>;
  revoke(): Promise<void>;
  revoked(): Promise<boolean>;
  recorded(reference: string): Promise<boolean>;
  authorize(scope: string): Promise<void>;
  remaining(): Promise<number>;
}
export function mandate(name: string, options: { beneficiary: string; capacity: number }): Promise<MandateContract>;

/** A shipper seals a list of distinct freight references. Only the consignee can reconcile unloaded references. Completion requires every listed item. */
export interface ManifestContract extends ContractInfo {
  load(reference: string): Promise<void>;
  seal(): Promise<void>;
  loaded(): Promise<number>;
  sealed(): Promise<boolean>;
  status(reference: string): Promise<number>;
  unload(reference: string): Promise<void>;
  complete(): Promise<boolean>;
  unloaded(): Promise<number>;
}
export function manifest(name: string, options: { beneficiary: string }): Promise<ManifestContract>;

/** The sponsor prepays a matching pool. Each donation pays twice its value to the beneficiary before expiry. Unmatched funds return to the sponsor on request after expiry. */
export interface MatchedContract extends ContractInfo {
  donate(amount: Amount): Promise<void>;
  balance(): Promise<string>;
  matched(): Promise<string>;
  reclaim(): Promise<void>;
  sponsor(amount: Amount): Promise<void>;
  deadline(): Promise<Date>;
}
export function matched(name: string, options: { beneficiary: string; duration: string }): Promise<MatchedContract>;

/** Buyer and seller can settle by release or refund. Either may escalate to the named beneficiary as mediator before expiry. An unresolved case refunds the buyer at expiry. */
export interface MediationContract extends ContractInfo {
  fund(): Promise<void>;
  closed(): Promise<boolean>;
  settle(release: boolean): Promise<void>;
  balance(): Promise<string>;
  deadline(): Promise<Date>;
  disputed(): Promise<boolean>;
  escalate(): Promise<void>;
}
export function mediation(name: string, options: { seller: string; beneficiary: string; amount: Amount; duration: string }): Promise<MediationContract>;

/** Learners request one mentor at a time. Mentors accept up to capacity each. Either party can terminate an active match. */
export interface MentorshipContract extends ContractInfo {
  accept(student: string): Promise<void>;
  mentor(student: string): Promise<string>;
  dismiss(student: string): Promise<void>;
  request(mentor: string): Promise<void>;
  withdraw(): Promise<void>;
  available(user: string): Promise<number>;
  active_match(student: string): Promise<boolean>;
}
export function mentorship(name: string, options: { capacity: number }): Promise<MentorshipContract>;

/** The payer authorizes prepaid units at a fixed price. The provider collects against an increasing cumulative meter reading up to the authorized unit count. */
export interface MeteredContract extends ContractInfo {
  buy(quantity: number): Promise<void>;
  charge(reading: number): Promise<void>;
  refund(): Promise<void>;
  balance(): Promise<string>;
  consumed(): Promise<number>;
  authorized(): Promise<number>;
}
export function metered(name: string, options: { beneficiary: string; amount: Amount }): Promise<MeteredContract>;

/** A renter accepts an opening odometer reading and reports a closing reading. The owner confirms the exact report to finalize distance and excess mileage. */
export interface MileageContract extends ContractInfo {
  offer(meter: number): Promise<void>;
  accept(meter: number): Promise<void>;
  excess(): Promise<number>;
  report(meter: number): Promise<void>;
  closing(): Promise<number>;
  confirm(meter: number): Promise<void>;
  opening(): Promise<number>;
  distance(): Promise<number>;
  finalized(): Promise<boolean>;
}
export function mileage(name: string, options: { beneficiary: string; capacity: number }): Promise<MileageContract>;

/** A client locks equal payments for several milestones. The contractor submits each in sequence. The client may accept, reject for rework or refund unfinished work at expiry. */
export interface MilestonesContract extends ContractInfo {
  fund(): Promise<void>;
  closed(): Promise<boolean>;
  refund(): Promise<void>;
  review(step: number, accept: boolean): Promise<void>;
  submit(step: number): Promise<void>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  pending(): Promise<boolean>;
  approved(): Promise<number>;
}
export function milestones(name: string, options: { seller: string; amount: Amount; capacity: number; duration: string }): Promise<MilestonesContract>;

/** Each address can flag a public reference once. A threshold hides it until a moderator issues a binding decision. */
export interface ModerationContract extends ContractInfo {
  flag(reference: string): Promise<void>;
  rule(reference: string, hide: boolean): Promise<void>;
  hidden(reference: string): Promise<boolean>;
  decided(reference: string): Promise<boolean>;
  reports(reference: string): Promise<number>;
}
export function moderation(name: string, options: { capacity: number }): Promise<ModerationContract>;

/** Anyone except the chair may propose a motion. A separate seconder is required before the chair can publish a decision. States are proposed, seconded, adopted, rejected (1–4). */
export interface MotionContract extends ContractInfo {
  decide(id: number, adopt: boolean): Promise<void>;
  status(id: number): Promise<number>;
  propose(reference: string): Promise<number>;
  sponsor(id: number): Promise<string>;
  support(id: number): Promise<void>;
  reference(id: number): Promise<string>;
}
export function motion(name: string, options?: Record<string, never>): Promise<MotionContract>;

/** Two parties record reciprocal liabilities against prepaid collateral. At expiry each withdraws its unused collateral plus its counterparty’s obligations. */
export interface NettingContract extends ContractInfo {
  due(user: string): Promise<string>;
  post(amount: Amount): Promise<void>;
  commit(amount: Amount): Promise<void>;
  settle(): Promise<string>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  committed(user: string): Promise<string>;
  withdrawn(user: string): Promise<boolean>;
  collateral(user: string): Promise<string>;
}
export function netting(name: string, options: { beneficiary: string; duration: string }): Promise<NettingContract>;

/** Publish reports with a public revision history. The publisher can append corrections against an exact previous revision or permanently retract a report. */
export interface NewsroomContract extends ContractInfo {
  correct(id: number, previous: number, reference: string): Promise<number>;
  edition(id: number, revision: number): Promise<string>;
  publish(reference: string): Promise<number>;
  retract(id: number): Promise<void>;
  revision(id: number): Promise<number>;
  retracted(id: number): Promise<boolean>;
}
export function newsroom(name: string, options?: Record<string, never>): Promise<NewsroomContract>;

/** Book one numbered appointment per address before the booking deadline. Students may change slots and the instructor can mark completed appointments once bookings close. */
export interface OfficehoursContract extends ContractInfo {
  book(slot: number): Promise<void>;
  cancel(): Promise<void>;
  closes(): Promise<Date>;
  attended(student: string): Promise<boolean>;
  complete(slot: number): Promise<void>;
  reserved(slot: number): Promise<boolean>;
  appointment(student: string): Promise<number>;
}
export function officehours(name: string, options: { capacity: number; duration: string }): Promise<OfficehoursContract>;

/** An employer irrevocably funds individual payslips with one payroll number per employee. Employees withdraw their accumulated credit. */
export interface PayrollContract extends ContractInfo {
  owed(employee: string): Promise<string>;
  slip(employee: string, cycle: number): Promise<string>;
  credit(employee: string, cycle: number, amount: Amount): Promise<void>;
  balance(): Promise<string>;
  collect(): Promise<string>;
}
export function payroll(name: string, options?: Record<string, never>): Promise<PayrollContract>;

/** Publish a single immutable petition reference. Supporters can withdraw until the signature target is met, which seals the petition. */
export interface PetitionContract extends ContractInfo {
  sign(): Promise<void>;
  signed(user: string): Promise<boolean>;
  unsign(): Promise<void>;
  publish(reference: string): Promise<void>;
  reached(): Promise<boolean>;
  reference(): Promise<string>;
  signatures(): Promise<number>;
}
export function petition(name: string, options: { capacity: number }): Promise<PetitionContract>;

/** Allow an invited attendee to nominate one companion before admission. */
export interface PlusoneContract extends ContractInfo {
  solo(user: string): Promise<void>;
  admit(user: string, guest: string): Promise<void>;
  clear(): Promise<void>;
  invite(user: string): Promise<void>;
  invited(user: string): Promise<boolean>;
  admitted(user: string): Promise<boolean>;
  nominate(guest: string): Promise<void>;
  companion(user: string): Promise<string>;
}
export function plusone(name: string, options?: Record<string, never>): Promise<PlusoneContract>;

/** Buyers reserve a fixed-price product before launch. The seller can confirm fulfillment once to collect or each buyer may cancel before confirmation. An expired order book cannot be confirmed. */
export interface PreorderContract extends ContractInfo {
  open(): Promise<void>;
  cancel(): Promise<void>;
  orders(): Promise<number>;
  balance(): Promise<string>;
  confirm(): Promise<void>;
  reserve(): Promise<void>;
  confirmed(): Promise<boolean>;
}
export function preorder(name: string, options: { amount: Amount; capacity: number; duration: string }): Promise<PreorderContract>;

/** Define an immutable course hierarchy. Each course requires one earlier course or zero for a root. The registrar awards completion only when the prerequisite is met. */
export interface PrerequisiteContract extends ContractInfo {
  course(prerequisite: number): Promise<number>;
  complete(student: string, id: number): Promise<void>;
  eligible(student: string, id: number): Promise<boolean>;
  required(id: number): Promise<number>;
  completed(student: string, id: number): Promise<boolean>;
}
export function prerequisite(name: string, options?: Record<string, never>): Promise<PrerequisiteContract>;

/** Public supplier quotes in whole units against a ceiling and closing time. Suppliers can undercut the current best quote. The lowest bidder wins at close. Settlement is external. */
export interface ProcurementContract extends ContractInfo {
  price(): Promise<number>;
  quote(price: number): Promise<void>;
  closes(): Promise<Date>;
  awarded(): Promise<boolean>;
  supplier(): Promise<string>;
}
export function procurement(name: string, options: { capacity: number; duration: string }): Promise<ProcurementContract>;

/** Report processed and usable units to an independent reviewer. Accepted batches debit raw stock and record finished output and waste. Rejected batches can be resubmitted. */
export interface ProductionContract extends ContractInfo {
  waste(): Promise<number>;
  report(units: number, usable: number): Promise<void>;
  review(units: number, usable: number, accept: boolean): Promise<void>;
  pending(): Promise<number>;
  approved(): Promise<number>;
  proposed(): Promise<number>;
  unprocessed(): Promise<number>;
}
export function production(name: string, options: { beneficiary: string; capacity: number }): Promise<ProductionContract>;

/** An organizer attests unique objectives in any order per player. A player can claim completion once after all objectives are met. */
export interface QuestContract extends ContractInfo {
  claim(): Promise<void>;
  attest(player: string, objective: number): Promise<void>;
  claimed(player: string): Promise<boolean>;
  progress(player: string): Promise<number>;
  completed(player: string, objective: number): Promise<boolean>;
}
export function quest(name: string, options: { capacity: number }): Promise<QuestContract>;

/** Track live meeting quorum across sessions. The chair opens and closes sessions and each participant checks in or out once at a time. */
export interface QuorumContract extends ContractInfo {
  met(): Promise<boolean>;
  close(): Promise<void>;
  enter(): Promise<void>;
  leave(): Promise<void>;
  start(): Promise<number>;
  present(user: string): Promise<boolean>;
  session(): Promise<number>;
  count_here(): Promise<number>;
}
export function quorum(name: string, options: { capacity: number }): Promise<QuorumContract>;

/** An administrator meters consumption per address in fixed time windows. Unused credits expire. */
export interface QuotaContract extends ContractInfo {
  left(user: string): Promise<number>;
  charge(user: string, units: number): Promise<void>;
}
export function quota(name: string, options: { capacity: number; duration: string }): Promise<QuotaContract>;

/** Assign one trip per rider between stops 1 through 17. Every traversed segment consumes capacity. Closing the train locks all trips. */
export interface RailpassContract extends ContractInfo {
  book(start: number, end: number): Promise<void>;
  close(): Promise<void>;
  seats(segment: number): Promise<number>;
  booked(rider: string): Promise<boolean>;
  cancel(): Promise<void>;
  closed(): Promise<boolean>;
}
export function railpass(name: string, options: { capacity: number }): Promise<RailpassContract>;

/** The merchant issues one rating entitlement per reviewer per item. Reviewers can edit their own 1–5 star score without increasing the review count. */
export interface RatingsContract extends ContractInfo {
  rate(item: string, stars: number): Promise<void>;
  score(user: string, item: string): Promise<number>;
  permit(user: string, item: string): Promise<void>;
  average(item: string): Promise<number>;
  reviews(item: string): Promise<number>;
}
export function ratings(name: string, options?: Record<string, never>): Promise<RatingsContract>;

/** A merchant rebates a fixed amount to each buyer on the first payment reaching the cumulative purchase threshold. The triggering payment must cover the rebate. */
export interface RebateContract extends ContractInfo {
  pay(amount: Amount): Promise<string>;
  spent(user: string): Promise<string>;
  balance(): Promise<string>;
  rewarded(user: string): Promise<boolean>;
}
export function rebate(name: string, options: { amount: Amount; goal: Amount }): Promise<RebateContract>;

/** Publish an irreversible lot recall and track signed return acknowledgements against its original quantity. */
export interface RecallContract extends ContractInfo {
  reason(): Promise<string>;
  dismiss(user: string): Promise<void>;
  inspect(user: string, quantity: number): Promise<void>;
  announce(reason: string): Promise<void>;
  recalled(): Promise<boolean>;
  reserved(): Promise<number>;
  returned(user: string): Promise<number>;
  remaining(): Promise<number>;
  acknowledge(quantity: number): Promise<void>;
}
export function recall(name: string, options: { capacity: number }): Promise<RecallContract>;

/** Issue transferable claims on a fixed warehouse lot. Holders can request partial delivery and reclaim pending units before the warehouse confirms delivery. */
export interface ReceiptContract extends ContractInfo {
  issue(holder: string, units: number): Promise<void>;
  cancel(ticket: number): Promise<void>;
  ticket(holder: string): Promise<number>;
  balance(holder: string): Promise<number>;
  confirm(holder: string, ticket: number, units: number): Promise<void>;
  pending(holder: string): Promise<number>;
  request(units: number): Promise<number>;
  released(): Promise<number>;
  transfer(to: string, units: number): Promise<void>;
  unissued(): Promise<number>;
}
export function receipt(name: string, options: { capacity: number }): Promise<ReceiptContract>;

/** Require speaker consent for each version of a recording before publication. */
export interface RecordingContract extends ContractInfo {
  approve(version: number, reference: string): Promise<void>;
  propose(reference: string): Promise<number>;
  publish(version: number): Promise<void>;
  version(): Promise<number>;
  approved(): Promise<boolean>;
  released(): Promise<boolean>;
  withdraw(version: number, speaker: boolean): Promise<void>;
  reference(): Promise<string>;
}
export function recording(name: string, options: { beneficiary: string }): Promise<RecordingContract>;

/** Assign reviewers to matters and track recusals and submitted opinions. */
export interface RecusalContract extends ContractInfo {
  assign(matter: string, reviewer: string): Promise<void>;
  recuse(matter: string): Promise<void>;
  status(matter: string, reviewer: string): Promise<number>;
  submit(matter: string, opinion: string): Promise<void>;
  opinion(matter: string, reviewer: string): Promise<string>;
  received(matter: string): Promise<number>;
}
export function recusal(name: string, options?: Record<string, never>): Promise<RecusalContract>;

/** An issuer assigns single-use public voucher serials to recipients. Revoked or spent serials cannot be reissued. */
export interface RedemptionContract extends ContractInfo {
  void(serial: string): Promise<void>;
  issue(serial: string, to: string): Promise<void>;
  redeem(serial: string): Promise<void>;
  status(serial: string): Promise<number>;
}
export function redemption(name: string, options?: Record<string, never>): Promise<RedemptionContract>;

/** The organizer enrolls voters until the first vote freezes the roll. After the deadline, passage requires quorum (capacity) and a strict majority. */
export interface ReferendumContract extends ContractInfo {
  no(): Promise<number>;
  yes(): Promise<number>;
  vote(support: boolean): Promise<void>;
  closes(): Promise<Date>;
  enroll(user: string): Promise<void>;
  passed(): Promise<boolean>;
  eligible(user: string): Promise<boolean>;
}
export function referendum(name: string, options: { capacity: number; duration: string }): Promise<ReferendumContract>;

/** The employee files numbered claims below a per-claim cap. An employer approval pays the employee atomically. Rejected or settled identifiers cannot be reused. */
export interface ReimbursementContract extends ContractInfo {
  cost(receipt: number): Promise<string>;
  file(receipt: number, amount: Amount): Promise<void>;
  reject(receipt: number): Promise<void>;
  status(receipt: number): Promise<number>;
  approve(receipt: number): Promise<void>;
  balance(): Promise<string>;
}
export function reimbursement(name: string, options: { beneficiary: string; amount: Amount }): Promise<ReimbursementContract>;

/** Temporarily assign use rights to a single digital item. Title cannot transfer during the rental and the borrower may release early. */
export interface RentalContract extends ContractInfo {
  lend(to: string): Promise<void>;
  user(): Promise<string>;
  title(): Promise<string>;
  active(): Promise<boolean>;
  expires(): Promise<Date>;
  transfer(to: string): Promise<void>;
  surrender(): Promise<void>;
}
export function rental(name: string, options: { duration: string }): Promise<RentalContract>;

/** Hold numbered slots for a fixed duration. The owner can confirm only the designated active customer. Unconfirmed slots automatically reopen. */
export interface ReservationContract extends ContractInfo {
  hold(slot: number): Promise<void>;
  cancel(slot: number): Promise<void>;
  holder(slot: number): Promise<string>;
  confirm(slot: number, user: string): Promise<void>;
  expires(slot: number): Promise<Date>;
  available(slot: number): Promise<boolean>;
  confirmed(slot: number): Promise<boolean>;
}
export function reservation(name: string, options: { capacity: number; duration: string }): Promise<ReservationContract>;

/** A fixed emergency reserve is protected until maturity. The owner can spend the excess immediately. */
export interface ReservevaultContract extends ContractInfo {
  send(amount: Amount, to: string): Promise<void>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
  maturity(): Promise<Date>;
  available(): Promise<string>;
}
export function reservevault(name: string, options: { amount: Amount; duration: string }): Promise<ReservevaultContract>;

/** A sponsor funds a fixed reward per eligible address. One claim per address is allowed before expiry. Unused credit can be recovered after expiry. */
export interface RewardpoolContract extends ContractInfo {
  claim(): Promise<void>;
  enroll(user: string): Promise<void>;
  balance(): Promise<string>;
  claimed(user: string): Promise<boolean>;
  expires(): Promise<Date>;
  reclaim(): Promise<void>;
  eligible(user: string): Promise<boolean>;
}
export function rewardpool(name: string, options: { amount: Amount; duration: string }): Promise<RewardpoolContract>;

/** Assign presenters to rooms and time slots, with relocation and cancellation. */
export interface RoomplanContract extends ContractInfo {
  book(room: number, slot: number, user: string): Promise<void>;
  room(user: string, slot: number): Promise<number>;
  cancel(room: number, slot: number): Promise<void>;
  occupied(room: number, slot: number): Promise<boolean>;
  relocate(room: number, slot: number, destination: number): Promise<void>;
  presenter(room: number, slot: number): Promise<string>;
}
export function roomplan(name: string, options: { capacity: number }): Promise<RoomplanContract>;

/** Fill an ordered roster with distinct addresses. Only the current participant can hand the turn to the next person in rotation. */
export interface RotaContract extends ContractInfo {
  turn(): Promise<number>;
  assign(user: string): Promise<void>;
  finish(): Promise<void>;
  current(): Promise<string>;
  completed(user: string): Promise<number>;
}
export function rota(name: string, options: { capacity: number }): Promise<RotaContract>;

/** A buyer pays a merchant and sends the difference to the next configured price multiple to a designated savings address. The buyer sets the maximum total. */
export interface RoundupContract extends ContractInfo {
  pay(amount: Amount, maximum: Amount): Promise<void>;
  saved(buyer: string): Promise<string>;
  spent(buyer: string): Promise<string>;
}
export function roundup(name: string, options: { amount: Amount; beneficiary: string }): Promise<RoundupContract>;

/** The operator cycles through a fixed set of distinct destinations to assign jobs in round-robin order. */
export interface RoutingContract extends ContractInfo {
  add(to: string): Promise<void>;
  assign(job: string): Promise<string>;
  cursor(): Promise<number>;
  destination(job: string): Promise<string>;
}
export function routing(name: string, options: { capacity: number }): Promise<RoutingContract>;

/** A creator earns a fixed royalty on each paid resale of a single ownership record. The current owner posts or cancels a listing. */
export interface RoyaltyContract extends ContractInfo {
  buy(seller: string, amount: Amount): Promise<void>;
  list(amount: Amount): Promise<void>;
  price(): Promise<string>;
  sales(): Promise<number>;
  cancel(): Promise<void>;
  holder(): Promise<string>;
  balance(): Promise<string>;
}
export function royalty(name: string, options: { amount: Amount }): Promise<RoyaltyContract>;

/** New payees must wait through the security delay. Removal is immediate and re-adding starts a fresh delay. */
export interface SafelistContract extends ContractInfo {
  send(amount: Amount, to: string): Promise<void>;
  allow(to: string): Promise<void>;
  remove(to: string): Promise<void>;
  allowed(to: string): Promise<boolean>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
}
export function safelist(name: string, options: { duration: string }): Promise<SafelistContract>;

/** An employer prepays a linear salary stream. Cancellation refunds unearned wages while leaving accrued wages available to the employee. */
export interface SalaryContract extends ContractInfo {
  paid(): Promise<string>;
  stop(): Promise<void>;
  claim(): Promise<string>;
  start(): Promise<void>;
  earned(): Promise<string>;
  balance(): Promise<string>;
  stopped(): Promise<boolean>;
  available(): Promise<string>;
}
export function salary(name: string, options: { beneficiary: string; amount: Amount; duration: string }): Promise<SalaryContract>;

/** The owner admits members. Equal stakes are released to the chosen beneficiary only after all seats fill and every member votes yes. Otherwise each member can recover their stake at expiry. */
export interface SavingsclubContract extends ContractInfo {
  join(): Promise<void>;
  invite(user: string): Promise<void>;
  refund(): Promise<void>;
  approve(): Promise<void>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  members(): Promise<number>;
  released(): Promise<boolean>;
  approvals(): Promise<number>;
}
export function savingsclub(name: string, options: { beneficiary: string; amount: Amount; capacity: number; duration: string }): Promise<SavingsclubContract>;

/** Record public scholarship applications with a deadline and a limited number of offers. Applicants can decline to return a seat. This records awards only and transfers no funds. */
export interface ScholarshipContract extends ContractInfo {
  apply(reference: string): Promise<void>;
  offer(student: string): Promise<void>;
  closes(): Promise<Date>;
  status(student: string): Promise<number>;
  respond(accept: boolean): Promise<void>;
  reference(student: string): Promise<string>;
  remaining(): Promise<number>;
}
export function scholarship(name: string, options: { capacity: number; duration: string }): Promise<ScholarshipContract>;

/** Issue transferable season tickets with one admission per fixture. */
export interface SeasonpassContract extends ContractInfo {
  scan(id: number, user: string, fixture: number): Promise<void>;
  used(id: number, fixture: number): Promise<boolean>;
  issue(user: string): Promise<number>;
  holder(id: number): Promise<string>;
  entered(id: number, fixture: number): Promise<string>;
  transfer(id: number, to: string): Promise<void>;
}
export function seasonpass(name: string, options: { beneficiary: string; capacity: number }): Promise<SeasonpassContract>;

/** Assign numbered seats and require both holders to consent to swaps. */
export interface SeatingContract extends ContractInfo {
  seat(user: string): Promise<number>;
  offer(to: string): Promise<void>;
  accept(_from: string, wanted: number): Promise<void>;
  assign(user: string, seat: number): Promise<void>;
  cancel(): Promise<void>;
  freeze(): Promise<void>;
  frozen(): Promise<boolean>;
  holder(seat: number): Promise<string>;
}
export function seating(name: string, options: { capacity: number }): Promise<SeatingContract>;

/** A lender funds a fixed-term loan to a named borrower against an exact amount of a different Stellar asset (quote). Amount is principal, goal is collateral, interest is fixed interest in basis points (0–10000, rounded down to one stroop), and duration is both the offer window and the term from borrowing. Repayment into custody returns collateral; the lender collects repayment separately. After the deadline the lender may seize unpaid collateral. Expired unused offers can be cancelled. Asset issuers and parties at the classic maximum balance are excluded. Collateral terms are contractual, with no oracle or market-value liquidation. */
export interface SecuredloanContract extends ContractInfo {
  due(): Promise<Date>;
  fund(): Promise<void>;
  asset(): Promise<string>;
  owner(): Promise<string>;
  repay(): Promise<void>;
  seize(): Promise<void>;
  borrow(): Promise<void>;
  cancel(): Promise<void>;
  status(): Promise<number>;
  balance(): Promise<string>;
  collect(): Promise<void>;
  expires(): Promise<Date>;
  borrower(): Promise<string>;
  collected(): Promise<boolean>;
  principal(): Promise<string>;
  repayment(): Promise<string>;
  collateral(): Promise<string>;
  collectable(): Promise<string>;
  interest_bps(): Promise<number>;
  collateral_asset(): Promise<string>;
  collateral_balance(): Promise<string>;
}
export function securedloan(name: string, options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; interest: number; duration: string }): Promise<SecuredloanContract>;

/** An employer opens named shifts with limited seats. Workers can leave before the shift roster is locked. */
export interface ShiftsContract extends ContractInfo {
  lock(shift: string): Promise<void>;
  post(shift: string): Promise<void>;
  leave(shift: string): Promise<void>;
  booked(shift: string, worker: string): Promise<boolean>;
  filled(shift: string): Promise<number>;
  join_shift(shift: string): Promise<void>;
}
export function shifts(name: string, options: { capacity: number }): Promise<ShiftsContract>;

/** Create waybills with a carrier and recipient. The carrier accepts custody before the recipient confirms delivery. */
export interface ShipmentContract extends ContractInfo {
  cancel(id: number): Promise<void>;
  pickup(id: number): Promise<void>;
  status(id: number): Promise<number>;
  carrier(id: number): Promise<string>;
  receive(id: number): Promise<void>;
  dispatch(carrier: string, recipient: string): Promise<number>;
  recipient(id: number): Promise<string>;
}
export function shipment(name: string, options?: Record<string, never>): Promise<ShipmentContract>;

/** Artists submit a public reference for curation. Publish only the exact submission reviewed. Either party can take it down. */
export interface ShowcaseContract extends ContractInfo {
  hide(artist: string): Promise<void>;
  submit(reference: string): Promise<void>;
  publish(artist: string, reference: string): Promise<void>;
  exhibits(): Promise<number>;
  featured(artist: string): Promise<boolean>;
  withdraw(): Promise<void>;
  reference(artist: string): Promise<string>;
}
export function showcase(name: string, options: { capacity: number }): Promise<ShowcaseContract>;

/** The owner partitions a long-term savings balance into individual two-party projects. Both the owner and the beneficiary have separate steps before the beneficiary receives the money. */
export interface SinkingfundContract extends ContractInfo {
  cancel(project: string): Promise<void>;
  approve(project: string): Promise<void>;
  balance(): Promise<string>;
  collect(project: string): Promise<void>;
  earmark(project: string, amount: Amount): Promise<void>;
  approved(project: string): Promise<boolean>;
  allocated(project: string): Promise<string>;
}
export function sinkingfund(name: string, options: { beneficiary: string }): Promise<SinkingfundContract>;

/** Accept audience questions, collect endorsements and select one speaker at a time. */
export interface SpeakerqueueContract extends ContractInfo {
  ask(question: string): Promise<number>;
  votes(id: number): Promise<number>;
  finish(id: number): Promise<void>;
  select(id: number): Promise<void>;
  current(): Promise<number>;
  endorse(id: number): Promise<void>;
  speaker(id: number): Promise<string>;
  answered(id: number): Promise<boolean>;
  question(id: number): Promise<string>;
}
export function speakerqueue(name: string, options: { capacity: number }): Promise<SpeakerqueueContract>;

/** A sponsor funds a service allowance. Only the beneficiary can authorize numbered payments to the specified provider. Unspent credit returns to the sponsor after expiry. */
export interface SponsorshipContract extends ContractInfo {
  fund(amount: Amount): Promise<void>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  payment(order: number): Promise<string>;
  recover(): Promise<void>;
  authorize(order: number, amount: Amount): Promise<void>;
}
export function sponsorship(name: string, options: { seller: string; beneficiary: string; duration: string }): Promise<SponsorshipContract>;

/** Queue performers and record sequential performance start and end times. */
export interface StagecueContract extends ContractInfo {
  cue(performer: string): Promise<number>;
  ended(id: number): Promise<Date>;
  start(id: number): Promise<void>;
  finish(id: number, forced: boolean): Promise<void>;
  status(id: number): Promise<number>;
  current(): Promise<number>;
  started(id: number): Promise<Date>;
  performer(id: number): Promise<string>;
}
export function stagecue(name: string, options?: Record<string, never>): Promise<StagecueContract>;

/** Give each enrolled player a capped energy meter. Spending starts recharge at one unit per duration without losing partial progress. */
export interface StaminaContract extends ContractInfo {
  spend(units: number): Promise<void>;
  energy(player: string): Promise<number>;
  enroll(player: string): Promise<void>;
}
export function stamina(name: string, options: { capacity: number; duration: string }): Promise<StaminaContract>;

/** Record stock by SKU and bin. A delegated operator can move units between bins. Only the owner adjusts arrivals and departures. */
export interface StockroomContract extends ContractInfo {
  total(sku: string): Promise<number>;
  quantity(sku: string, bin: number): Promise<number>;
  relocate(sku: string, source: number, destination: number, units: number): Promise<void>;
  reconcile(sku: string, bin: number, arrival: boolean, units: number): Promise<void>;
}
export function stockroom(name: string, options: { beneficiary: string }): Promise<StockroomContract>;

/** A subscriber prepays renewals. The provider may collect once when the current term ends. Cancellation returns unused credit and preserves already paid access. */
export interface SubscriptionContract extends ContractInfo {
  renew(): Promise<void>;
  topup(amount: Amount): Promise<void>;
  active(): Promise<boolean>;
  cancel(): Promise<void>;
  balance(): Promise<string>;
  expires(): Promise<Date>;
  canceled(): Promise<boolean>;
}
export function subscription(name: string, options: { beneficiary: string; amount: Amount; duration: string }): Promise<SubscriptionContract>;

/** Any caller can forward excess funds to a fixed beneficiary. The owner can withdraw only the retained float. */
export interface SweepContract extends ContractInfo {
  excess(): Promise<string>;
  balance(): Promise<string>;
  deposit(amount: Amount): Promise<void>;
  forward(): Promise<string>;
  withdraw(amount: Amount): Promise<void>;
}
export function sweep(name: string, options: { beneficiary: string; amount: Amount }): Promise<SweepContract>;

/** Publish lessons in sequence. Learners submit one public work reference at a time. Instructor acceptance unlocks the next lesson, rejection allows resubmission. */
export interface SyllabusContract extends ContractInfo {
  lesson(id: number): Promise<string>;
  review(student: string, id: number, passed: boolean): Promise<void>;
  submit(id: number, reference: string): Promise<void>;
  publish(reference: string): Promise<number>;
  progress(student: string): Promise<number>;
  submission(student: string): Promise<string>;
}
export function syllabus(name: string, options: { capacity: number }): Promise<SyllabusContract>;

/** Every deposit receives an independent maturity and receipt number. The receipt owner can assign a pending deposit to a new recipient or redeem it at maturity. */
export interface TimebankContract extends ContractInfo {
  open(amount: Amount): Promise<number>;
  value(ticket: number): Promise<string>;
  assign(ticket: number, to: string): Promise<void>;
  holder(ticket: number): Promise<string>;
  redeem(ticket: number): Promise<void>;
  balance(): Promise<string>;
  maturity(ticket: number): Promise<Date>;
}
export function timebank(name: string, options: { duration: string }): Promise<TimebankContract>;

/** Admit invited guests during an operator controlled time window. */
export interface TimedgateContract extends ContractInfo {
  open(): Promise<void>;
  close(): Promise<void>;
  enter(guest: string): Promise<void>;
  active(): Promise<boolean>;
  closes(): Promise<Date>;
  invite(guest: string): Promise<void>;
  arrived(): Promise<number>;
  checkin(guest: string): Promise<Date>;
}
export function timedgate(name: string, options: { duration: string }): Promise<TimedgateContract>;

/** An employee submits minutes by date reference. The manager approves or rejects each entry once. Rejected minutes can be corrected. */
export interface TimesheetContract extends ContractInfo {
  review(worker: string, day: string, accept: boolean): Promise<void>;
  status(worker: string, day: string): Promise<number>;
  submit(day: string, minutes: number): Promise<void>;
  minutes(worker: string, day: string): Promise<number>;
  approved(worker: string): Promise<number>;
}
export function timesheet(name: string, options?: Record<string, never>): Promise<TimesheetContract>;

/** The creator sets a minimum tip. Each tip is paid immediately to a chosen creator account and the highest single tip determines the public leader. */
export interface TippingContract extends ContractInfo {
  tip(creator: string, amount: Amount): Promise<void>;
  best(creator: string): Promise<string>;
  leader(creator: string): Promise<string>;
  tipped(creator: string): Promise<string>;
  balance(): Promise<string>;
}
export function tipping(name: string, options: { amount: Amount }): Promise<TippingContract>;

/** Each deposit mints transferable internal shares backed one for one by XLM. Holders redeem by burning their own shares. */
export interface VaultsharesContract extends ContractInfo {
  mint(amount: Amount): Promise<void>;
  redeem(amount: Amount): Promise<void>;
  shares(user: string): Promise<string>;
  supply(): Promise<string>;
  balance(): Promise<string>;
  transfer(to: string, amount: Amount): Promise<void>;
}
export function vaultshares(name: string, options?: Record<string, never>): Promise<VaultsharesContract>;

/** Publish one resolution with a cooling-off period. The designated beneficiary can veto it before it automatically takes effect. */
export interface VetoContract extends ContractInfo {
  block(): Promise<void>;
  blocked(): Promise<boolean>;
  expires(): Promise<Date>;
  publish(reference: string): Promise<void>;
  effective(): Promise<boolean>;
  reference(): Promise<string>;
}
export function veto(name: string, options: { beneficiary: string; duration: string }): Promise<VetoContract>;

/** An issuer creates prepaid service units. Only the holder can authorize a redemption against an unused receipt. */
export interface VoucherbookContract extends ContractInfo {
  issue(to: string, units: number): Promise<void>;
  spend(receipt: string, units: number): Promise<void>;
  balance(holder: string): Promise<number>;
  redeemed(holder: string, receipt: string): Promise<number>;
}
export function voucherbook(name: string, options?: Record<string, never>): Promise<VoucherbookContract>;

/** Join a first-in first-out queue. The organizer serves the oldest entry and cannot skip anyone. A served user can rejoin. */
export interface WaitlistContract extends ContractInfo {
  front(): Promise<string>;
  serve(): Promise<string>;
  queued(user: string): Promise<boolean>;
  enqueue(): Promise<number>;
  waiting(): Promise<number>;
}
export function waitlist(name: string, options?: Record<string, never>): Promise<WaitlistContract>;

/** Register covered serials per holder with a repair allowance and deadline. Holders open claims during coverage. Accepted claims consume one repair and claims filed before expiry remain reviewable. */
export interface WarrantyContract extends ContractInfo {
  file(serial: string, reference: string): Promise<void>;
  covered(serial: string): Promise<boolean>;
  expires(serial: string): Promise<Date>;
  pending(serial: string): Promise<boolean>;
  resolve(serial: string, reference: string, repaired: boolean): Promise<void>;
  register(serial: string, holder: string): Promise<void>;
  reference(serial: string): Promise<string>;
  remaining(serial: string): Promise<number>;
}
export function warranty(name: string, options: { capacity: number; duration: string }): Promise<WarrantyContract>;

/** Require a second party to attest to a statement before confirmation. */
export interface WitnessContract extends ContractInfo {
  attest(id: number, reference: string): Promise<void>;
  confirm(id: number): Promise<void>;
  declare(reference: string): Promise<number>;
  confirmed(id: number): Promise<boolean>;
  statement(id: number): Promise<string>;
  witnessed(id: number): Promise<boolean>;
}
export function witness(name: string, options: { beneficiary: string }): Promise<WitnessContract>;

/** Run invited enrollment with capacity limits and an enrollment window. */
export interface WorkshopContract extends ContractInfo {
  join(): Promise<void>;
  open(): Promise<void>;
  leave(): Promise<void>;
  invite(user: string): Promise<void>;
  enrolled(): Promise<number>;
  confirmed(): Promise<boolean>;
  countdown(): Promise<Date>;
  registered(user: string): Promise<boolean>;
}
export function workshop(name: string, options: { capacity: number; duration: string }): Promise<WorkshopContract>;

/** Issue wristbands and track entry, exit, occupancy and permanent retirement. */
export interface WristbandContract extends ContractInfo {
  scan(user: string, entering: boolean): Promise<void>;
  issue(user: string): Promise<void>;
  inside(user: string): Promise<boolean>;
  retire(user: string): Promise<void>;
  visits(user: string): Promise<number>;
  retired(user: string): Promise<boolean>;
  occupancy(): Promise<number>;
}
export function wristband(name: string, options: { beneficiary: string; capacity: number }): Promise<WristbandContract>;
export const business: {
  bookkeeping: typeof bookkeeping;
  changeorder: typeof changeorder;
  finding: typeof finding;
  helpdesk: typeof helpdesk;
  legalhold: typeof legalhold;
  mandate: typeof mandate;
  recusal: typeof recusal;
  witness: typeof witness;
};
export const collectibles: {
  collection: typeof collection;
  fusion: typeof fusion;
  rental: typeof rental;
  showcase: typeof showcase;
};
export const community: {
  attendance: typeof attendance;
  directory: typeof directory;
  rota: typeof rota;
  waitlist: typeof waitlist;
};
export const education: {
  bookloan: typeof bookloan;
  classroom: typeof classroom;
  exam: typeof exam;
  gradebook: typeof gradebook;
  mentorship: typeof mentorship;
  officehours: typeof officehours;
  prerequisite: typeof prerequisite;
  scholarship: typeof scholarship;
  syllabus: typeof syllabus;
};
export const employment: {
  leavebank: typeof leavebank;
  shifts: typeof shifts;
  timesheet: typeof timesheet;
};
export const events: {
  agenda: typeof agenda;
  groupentry: typeof groupentry;
  plusone: typeof plusone;
  recording: typeof recording;
  roomplan: typeof roomplan;
  seasonpass: typeof seasonpass;
  seating: typeof seating;
  speakerqueue: typeof speakerqueue;
  stagecue: typeof stagecue;
  timedgate: typeof timedgate;
  workshop: typeof workshop;
  wristband: typeof wristband;
};
export const gaming: {
  duel: typeof duel;
  leaderboard: typeof leaderboard;
  quest: typeof quest;
  stamina: typeof stamina;
};
export const governance: {
  council: typeof council;
  delegation: typeof delegation;
  motion: typeof motion;
  petition: typeof petition;
  quorum: typeof quorum;
  referendum: typeof referendum;
  veto: typeof veto;
};
export const infrastructure: {
  feed: typeof feed;
  heartbeat: typeof heartbeat;
  journal: typeof journal;
  lease: typeof lease;
  routing: typeof routing;
};
export const inventory: {
  bundle: typeof bundle;
  equipment: typeof equipment;
  reservation: typeof reservation;
  stockroom: typeof stockroom;
};
export const lending: {
  securedloan: typeof securedloan;
};
export const liquidity: {
  liquiditypool: typeof liquiditypool;
};
export const logistics: {
  checkpoint: typeof checkpoint;
  coldchain: typeof coldchain;
  manifest: typeof manifest;
  procurement: typeof procurement;
  railpass: typeof railpass;
  recall: typeof recall;
  receipt: typeof receipt;
  shipment: typeof shipment;
};
export const manufacturing: {
  calibration: typeof calibration;
  inspection: typeof inspection;
  maintenance: typeof maintenance;
  production: typeof production;
  warranty: typeof warranty;
};
export const markets: {
  bonding: typeof bonding;
  buyback: typeof buyback;
  limitbook: typeof limitbook;
  preorder: typeof preorder;
};
export const rentals: {
  mileage: typeof mileage;
};
export const schedules: {
  cliffvesting: typeof cliffvesting;
};
export const security: {
  circuit: typeof circuit;
  consent: typeof consent;
  handover: typeof handover;
  quota: typeof quota;
  redemption: typeof redemption;
};
export const settlement: {
  atomictrade: typeof atomictrade;
};
export const social: {
  authorship: typeof authorship;
  circle: typeof circle;
  debate: typeof debate;
  endorsements: typeof endorsements;
  follows: typeof follows;
  forum: typeof forum;
  guestbook: typeof guestbook;
  moderation: typeof moderation;
  newsroom: typeof newsroom;
  ratings: typeof ratings;
};
export const tokens: {
  airdrop: typeof airdrop;
  batchcredit: typeof batchcredit;
  capped: typeof capped;
  loyalty: typeof loyalty;
  voucherbook: typeof voucherbook;
};
// END CDC types
export type Instance =
// BEGIN CDC instances
  | AgendaContract
  | AirdropContract
  | AllowancewalletContract
  | AtomictradeContract
  | AttendanceContract
  | AuctionContract
  | AuthorshipContract
  | BatchcreditContract
  | BondContract
  | BondingContract
  | BookkeepingContract
  | BookloanContract
  | BountyContract
  | BundleContract
  | BuybackContract
  | CalibrationContract
  | CappedContract
  | ChangeorderContract
  | CheckpointContract
  | CircleContract
  | CircuitContract
  | ClassroomContract
  | ClawbackContract
  | CliffvestingContract
  | ColdchainContract
  | CollectionContract
  | ConsentContract
  | CooldownContract
  | CouncilContract
  | DebateContract
  | DelegationContract
  | DirectoryContract
  | DonationboxContract
  | DuelContract
  | DutchsaleContract
  | EarnestContract
  | EndorsementsContract
  | EnvelopeContract
  | EquipmentContract
  | ExamContract
  | FeedContract
  | FindingContract
  | FollowsContract
  | ForumContract
  | ForwardingContract
  | FusionContract
  | GoalvaultContract
  | GradebookContract
  | GroupbuyContract
  | GroupentryContract
  | GuardianContract
  | GuestbookContract
  | HandoverContract
  | HeartbeatContract
  | HelpdeskContract
  | InheritanceContract
  | InspectionContract
  | InspectionpayContract
  | InstallmentContract
  | JournalContract
  | LeaderboardContract
  | LeaseContract
  | LeavebankContract
  | LegalholdContract
  | LimitbookContract
  | LiquiditypoolContract
  | LoyaltyContract
  | MaintenanceContract
  | MandateContract
  | ManifestContract
  | MatchedContract
  | MediationContract
  | MentorshipContract
  | MeteredContract
  | MileageContract
  | MilestonesContract
  | ModerationContract
  | MotionContract
  | NettingContract
  | NewsroomContract
  | OfficehoursContract
  | PayrollContract
  | PetitionContract
  | PlusoneContract
  | PreorderContract
  | PrerequisiteContract
  | ProcurementContract
  | ProductionContract
  | QuestContract
  | QuorumContract
  | QuotaContract
  | RailpassContract
  | RatingsContract
  | RebateContract
  | RecallContract
  | ReceiptContract
  | RecordingContract
  | RecusalContract
  | RedemptionContract
  | ReferendumContract
  | ReimbursementContract
  | RentalContract
  | ReservationContract
  | ReservevaultContract
  | RewardpoolContract
  | RoomplanContract
  | RotaContract
  | RoundupContract
  | RoutingContract
  | RoyaltyContract
  | SafelistContract
  | SalaryContract
  | SavingsclubContract
  | ScholarshipContract
  | SeasonpassContract
  | SeatingContract
  | SecuredloanContract
  | ShiftsContract
  | ShipmentContract
  | ShowcaseContract
  | SinkingfundContract
  | SpeakerqueueContract
  | SponsorshipContract
  | StagecueContract
  | StaminaContract
  | StockroomContract
  | SubscriptionContract
  | SweepContract
  | SyllabusContract
  | TimebankContract
  | TimedgateContract
  | TimesheetContract
  | TippingContract
  | VaultsharesContract
  | VetoContract
  | VoucherbookContract
  | WaitlistContract
  | WarrantyContract
  | WitnessContract
  | WorkshopContract
  | WristbandContract
// END CDC instances
  | Registry
  | Credentials
  | Roles
  | Store
  | Gift
  | Invoice
  | Joint
  | Notice
  | Budget
  | Escrow
  | Vesting
  | Campaign
  | Split
  | Treasury
  | Ballot
  | Passbook
  | Requests
  | Money
  | Poll
  | Passes
  | Workflow;

export function vault(name: string, opts?: VaultOptions): Promise<Money>;
export function wallet(name: string, opts?: WalletOptions): Promise<Money>;
export function poll(name: string, opts: PollOptions): Promise<Poll>;
export function passes(name: string, opts: PassesOptions): Promise<Passes>;
export function workflow(
  name: string,
  opts: WorkflowOptions,
): Promise<Workflow>;

declare const instanceType: unique symbol;
type Definition<T extends Instance> = { readonly [instanceType]: T };

export function budget(
  name: string,
  options: { amount: Amount },
): Promise<Budget>;
export function notice(
  name: string,
  options: { duration: string },
): Promise<Notice>;
export function joint(
  name: string,
  options: { beneficiary: string },
): Promise<Joint>;
export function invoice(
  name: string,
  options: { amount: Amount },
): Promise<Invoice>;
export function gift(
  name: string,
  options: { beneficiary: string; amount: Amount; duration: string },
): Promise<Gift>;
export function store(
  name: string,
  options: { amount: Amount; capacity: number },
): Promise<Store>;
export function roles(
  name: string,
  options?: Record<string, never>,
): Promise<Roles>;
export function credentials(
  name: string,
  options: { duration: string },
): Promise<Credentials>;
export function registry(
  name: string,
  options?: Record<string, never>,
): Promise<Registry>;
export interface AppBuilder {
// BEGIN CDC builders
  agenda(options: { capacity: number }): Definition<AgendaContract>;
  airdrop(options: { capacity: number; duration: string }): Definition<AirdropContract>;
  allowancewallet(options: { beneficiary: string; amount: Amount; duration: string }): Definition<AllowancewalletContract>;
  atomictrade(options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; duration: string }): Definition<AtomictradeContract>;
  attendance(options: { capacity: number }): Definition<AttendanceContract>;
  auction(options: { amount: Amount; duration: string }): Definition<AuctionContract>;
  authorship(options?: Record<string, never>): Definition<AuthorshipContract>;
  batchcredit(options: { duration: string }): Definition<BatchcreditContract>;
  bond(options: { seller: string; beneficiary: string; amount: Amount; duration: string }): Definition<BondContract>;
  bonding(options: { amount: Amount; capacity: number }): Definition<BondingContract>;
  bookkeeping(options: { capacity: number }): Definition<BookkeepingContract>;
  bookloan(options: { capacity: number; duration: string }): Definition<BookloanContract>;
  bounty(options: { amount: Amount; duration: string }): Definition<BountyContract>;
  bundle(options: { capacity: number }): Definition<BundleContract>;
  buyback(options: { amount: Amount }): Definition<BuybackContract>;
  calibration(options: { capacity: number; duration: string }): Definition<CalibrationContract>;
  capped(options: { capacity: number }): Definition<CappedContract>;
  changeorder(options: { beneficiary: string; capacity: number }): Definition<ChangeorderContract>;
  checkpoint(options: { capacity: number }): Definition<CheckpointContract>;
  circle(options: { capacity: number }): Definition<CircleContract>;
  circuit(options: { beneficiary: string; duration: string }): Definition<CircuitContract>;
  classroom(options: { capacity: number }): Definition<ClassroomContract>;
  clawback(options: { beneficiary: string; duration: string }): Definition<ClawbackContract>;
  cliffvesting(options: { beneficiary: string; amount: Amount; duration: string; cliff: string }): Definition<CliffvestingContract>;
  coldchain(options: { beneficiary: string; capacity: number }): Definition<ColdchainContract>;
  collection(options: { capacity: number }): Definition<CollectionContract>;
  consent(options: { duration: string }): Definition<ConsentContract>;
  cooldown(options: { duration: string }): Definition<CooldownContract>;
  council(options: { capacity: number }): Definition<CouncilContract>;
  debate(options: { beneficiary: string; capacity: number }): Definition<DebateContract>;
  delegation(options?: Record<string, never>): Definition<DelegationContract>;
  directory(options?: Record<string, never>): Definition<DirectoryContract>;
  donationbox(options?: Record<string, never>): Definition<DonationboxContract>;
  duel(options: { beneficiary: string; capacity: number }): Definition<DuelContract>;
  dutchsale(options: { goal: Amount; amount: Amount; duration: string }): Definition<DutchsaleContract>;
  earnest(options: { seller: string; amount: Amount; goal: Amount; duration: string }): Definition<EarnestContract>;
  endorsements(options: { capacity: number }): Definition<EndorsementsContract>;
  envelope(options: { capacity: number }): Definition<EnvelopeContract>;
  equipment(options: { capacity: number }): Definition<EquipmentContract>;
  exam(options: { duration: string }): Definition<ExamContract>;
  feed(options: { duration: string }): Definition<FeedContract>;
  finding(options: { beneficiary: string }): Definition<FindingContract>;
  follows(options?: Record<string, never>): Definition<FollowsContract>;
  forum(options?: Record<string, never>): Definition<ForumContract>;
  forwarding(options: { beneficiary: string }): Definition<ForwardingContract>;
  fusion(options: { capacity: number }): Definition<FusionContract>;
  goalvault(options: { goal: Amount }): Definition<GoalvaultContract>;
  gradebook(options: { capacity: number }): Definition<GradebookContract>;
  groupbuy(options: { amount: Amount; capacity: number; duration: string }): Definition<GroupbuyContract>;
  groupentry(options: { beneficiary: string; capacity: number }): Definition<GroupentryContract>;
  guardian(options: { beneficiary: string; duration: string }): Definition<GuardianContract>;
  guestbook(options?: Record<string, never>): Definition<GuestbookContract>;
  handover(options: { duration: string }): Definition<HandoverContract>;
  heartbeat(options: { duration: string }): Definition<HeartbeatContract>;
  helpdesk(options: { beneficiary: string; duration: string }): Definition<HelpdeskContract>;
  inheritance(options: { beneficiary: string; duration: string }): Definition<InheritanceContract>;
  inspection(options: { beneficiary: string; capacity: number }): Definition<InspectionContract>;
  inspectionpay(options: { seller: string; amount: Amount; duration: string }): Definition<InspectionpayContract>;
  installment(options: { beneficiary: string; amount: Amount; capacity: number; duration: string }): Definition<InstallmentContract>;
  journal(options?: Record<string, never>): Definition<JournalContract>;
  leaderboard(options: { duration: string }): Definition<LeaderboardContract>;
  lease(options: { duration: string }): Definition<LeaseContract>;
  leavebank(options?: Record<string, never>): Definition<LeavebankContract>;
  legalhold(options: { beneficiary: string }): Definition<LegalholdContract>;
  limitbook(options: { capacity: number }): Definition<LimitbookContract>;
  liquiditypool(options: { quote: string; fee: number }): Definition<LiquiditypoolContract>;
  loyalty(options: { capacity: number }): Definition<LoyaltyContract>;
  maintenance(options: { beneficiary: string; capacity: number }): Definition<MaintenanceContract>;
  mandate(options: { beneficiary: string; capacity: number }): Definition<MandateContract>;
  manifest(options: { beneficiary: string }): Definition<ManifestContract>;
  matched(options: { beneficiary: string; duration: string }): Definition<MatchedContract>;
  mediation(options: { seller: string; beneficiary: string; amount: Amount; duration: string }): Definition<MediationContract>;
  mentorship(options: { capacity: number }): Definition<MentorshipContract>;
  metered(options: { beneficiary: string; amount: Amount }): Definition<MeteredContract>;
  mileage(options: { beneficiary: string; capacity: number }): Definition<MileageContract>;
  milestones(options: { seller: string; amount: Amount; capacity: number; duration: string }): Definition<MilestonesContract>;
  moderation(options: { capacity: number }): Definition<ModerationContract>;
  motion(options?: Record<string, never>): Definition<MotionContract>;
  netting(options: { beneficiary: string; duration: string }): Definition<NettingContract>;
  newsroom(options?: Record<string, never>): Definition<NewsroomContract>;
  officehours(options: { capacity: number; duration: string }): Definition<OfficehoursContract>;
  payroll(options?: Record<string, never>): Definition<PayrollContract>;
  petition(options: { capacity: number }): Definition<PetitionContract>;
  plusone(options?: Record<string, never>): Definition<PlusoneContract>;
  preorder(options: { amount: Amount; capacity: number; duration: string }): Definition<PreorderContract>;
  prerequisite(options?: Record<string, never>): Definition<PrerequisiteContract>;
  procurement(options: { capacity: number; duration: string }): Definition<ProcurementContract>;
  production(options: { beneficiary: string; capacity: number }): Definition<ProductionContract>;
  quest(options: { capacity: number }): Definition<QuestContract>;
  quorum(options: { capacity: number }): Definition<QuorumContract>;
  quota(options: { capacity: number; duration: string }): Definition<QuotaContract>;
  railpass(options: { capacity: number }): Definition<RailpassContract>;
  ratings(options?: Record<string, never>): Definition<RatingsContract>;
  rebate(options: { amount: Amount; goal: Amount }): Definition<RebateContract>;
  recall(options: { capacity: number }): Definition<RecallContract>;
  receipt(options: { capacity: number }): Definition<ReceiptContract>;
  recording(options: { beneficiary: string }): Definition<RecordingContract>;
  recusal(options?: Record<string, never>): Definition<RecusalContract>;
  redemption(options?: Record<string, never>): Definition<RedemptionContract>;
  referendum(options: { capacity: number; duration: string }): Definition<ReferendumContract>;
  reimbursement(options: { beneficiary: string; amount: Amount }): Definition<ReimbursementContract>;
  rental(options: { duration: string }): Definition<RentalContract>;
  reservation(options: { capacity: number; duration: string }): Definition<ReservationContract>;
  reservevault(options: { amount: Amount; duration: string }): Definition<ReservevaultContract>;
  rewardpool(options: { amount: Amount; duration: string }): Definition<RewardpoolContract>;
  roomplan(options: { capacity: number }): Definition<RoomplanContract>;
  rota(options: { capacity: number }): Definition<RotaContract>;
  roundup(options: { amount: Amount; beneficiary: string }): Definition<RoundupContract>;
  routing(options: { capacity: number }): Definition<RoutingContract>;
  royalty(options: { amount: Amount }): Definition<RoyaltyContract>;
  safelist(options: { duration: string }): Definition<SafelistContract>;
  salary(options: { beneficiary: string; amount: Amount; duration: string }): Definition<SalaryContract>;
  savingsclub(options: { beneficiary: string; amount: Amount; capacity: number; duration: string }): Definition<SavingsclubContract>;
  scholarship(options: { capacity: number; duration: string }): Definition<ScholarshipContract>;
  seasonpass(options: { beneficiary: string; capacity: number }): Definition<SeasonpassContract>;
  seating(options: { capacity: number }): Definition<SeatingContract>;
  securedloan(options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; interest: number; duration: string }): Definition<SecuredloanContract>;
  shifts(options: { capacity: number }): Definition<ShiftsContract>;
  shipment(options?: Record<string, never>): Definition<ShipmentContract>;
  showcase(options: { capacity: number }): Definition<ShowcaseContract>;
  sinkingfund(options: { beneficiary: string }): Definition<SinkingfundContract>;
  speakerqueue(options: { capacity: number }): Definition<SpeakerqueueContract>;
  sponsorship(options: { seller: string; beneficiary: string; duration: string }): Definition<SponsorshipContract>;
  stagecue(options?: Record<string, never>): Definition<StagecueContract>;
  stamina(options: { capacity: number; duration: string }): Definition<StaminaContract>;
  stockroom(options: { beneficiary: string }): Definition<StockroomContract>;
  subscription(options: { beneficiary: string; amount: Amount; duration: string }): Definition<SubscriptionContract>;
  sweep(options: { beneficiary: string; amount: Amount }): Definition<SweepContract>;
  syllabus(options: { capacity: number }): Definition<SyllabusContract>;
  timebank(options: { duration: string }): Definition<TimebankContract>;
  timedgate(options: { duration: string }): Definition<TimedgateContract>;
  timesheet(options?: Record<string, never>): Definition<TimesheetContract>;
  tipping(options: { amount: Amount }): Definition<TippingContract>;
  vaultshares(options?: Record<string, never>): Definition<VaultsharesContract>;
  veto(options: { beneficiary: string; duration: string }): Definition<VetoContract>;
  voucherbook(options?: Record<string, never>): Definition<VoucherbookContract>;
  waitlist(options?: Record<string, never>): Definition<WaitlistContract>;
  warranty(options: { capacity: number; duration: string }): Definition<WarrantyContract>;
  witness(options: { beneficiary: string }): Definition<WitnessContract>;
  workshop(options: { capacity: number; duration: string }): Definition<WorkshopContract>;
  wristband(options: { beneficiary: string; capacity: number }): Definition<WristbandContract>;
// END CDC builders
  registry(options?: Record<string, never>): Definition<Registry>;
  credentials(options: { duration: string }): Definition<Credentials>;
  roles(options?: Record<string, never>): Definition<Roles>;
  store(options: { amount: Amount; capacity: number }): Definition<Store>;
  gift(options: {
    beneficiary: string;
    amount: Amount;
    duration: string;
  }): Definition<Gift>;
  invoice(options: { amount: Amount }): Definition<Invoice>;
  joint(options: { beneficiary: string }): Definition<Joint>;
  notice(options: { duration: string }): Definition<Notice>;
  budget(options: { amount: Amount }): Definition<Budget>;
  escrow(options: EscrowOptions): Definition<Escrow>;
  vesting(options: VestingOptions): Definition<Vesting>;
  crowdfund(options: CrowdfundOptions): Definition<Campaign>;
  split(options: SplitOptions): Definition<Split>;
  treasury<K extends keyof Controls = never>(
    options?: Rules<K>,
  ): Definition<Treasury<K>>;
  ballot<K extends keyof Voting = never>(
    options: Rules<K> & { options: string[]; duration: string },
  ): Definition<Ballot<K>>;
  passbook<K extends keyof PassControl = never>(
    options: Rules<K> & { capacity: number },
  ): Definition<Passbook<K>>;
  requests<K extends keyof Review = never>(
    options?: Rules<K>,
  ): Definition<Requests<K>>;

  vault(opts?: VaultOptions): Definition<Money>;
  wallet(opts?: WalletOptions): Definition<Money>;
  poll(opts: PollOptions): Definition<Poll>;
  passes(opts: PassesOptions): Definition<Passes>;
  workflow(opts: WorkflowOptions): Definition<Workflow>;
}

export function app<T extends Record<string, Definition<Instance>>>(
  name: string,
  factory: (builder: AppBuilder) => T,
): Promise<{ [K in keyof T]: T[K][typeof instanceType] }>;

export function account(): Promise<string>;
export function create(name: string, description: string): Promise<Instance>;
export function list(): Promise<ContractInfo[]>;
export function join(name: string, invite: string): Promise<Instance>;
export function call(
  name: string,
  action: string,
  params?: string[],
): Promise<unknown>;
export function define(description: string): object;

export interface PaymentReceipt {
  hash: string;
  ledger: number;
}
export const payments: {
  send(amount: Amount, to: string, memo?: string): Promise<PaymentReceipt>;
  split(
    lines: { amount: Amount; to: string }[],
    memo?: string,
  ): Promise<PaymentReceipt>;
};
export const wallets: {
// BEGIN CDC wallets
  allowancewallet: typeof allowancewallet;
  clawback: typeof clawback;
  cooldown: typeof cooldown;
  donationbox: typeof donationbox;
  envelope: typeof envelope;
  goalvault: typeof goalvault;
  guardian: typeof guardian;
  inheritance: typeof inheritance;
  installment: typeof installment;
  matched: typeof matched;
  metered: typeof metered;
  reservevault: typeof reservevault;
  safelist: typeof safelist;
  subscription: typeof subscription;
  sweep: typeof sweep;
  vaultshares: typeof vaultshares;
// END CDC wallets
  budget: typeof budget;
  notice: typeof notice;
  joint: typeof joint;
  treasury: typeof treasury;
  wallet: typeof wallet;
  vault: typeof vault;
};
export const dapps: {
// BEGIN CDC dapps

// END CDC dapps
  roles: typeof roles;
  credentials: typeof credentials;
  registry: typeof registry;
  passbook: typeof passbook;
  ballot: typeof ballot;
  requests: typeof requests;
  poll: typeof poll;
  passes: typeof passes;
  workflow: typeof workflow;
};
export function parseHTML(
  markup: string,
): { kind: string; name: string; options: object }[];
export function html(markup: string): Promise<Record<string, Instance>>;
export interface PromotionOptions {
  asset?: string;
  quote?: string;
}
export function promote<T extends Instance>(
  source: T | Promise<T> | (() => T | Promise<T>),
  options?: PromotionOptions,
): Promise<T>;
export function promote(name: string, options?: PromotionOptions): Promise<Instance>;
export function mainnet(): AssetContext & Pick<typeof CDC,"exchange"|"accounts"|"claimables"|"payments"> & {usingAsset(id:string):AssetContext};
export const CDC: {
  usingAsset: typeof usingAsset;
// BEGIN CDC members
  agenda: typeof agenda;
  airdrop: typeof airdrop;
  allowancewallet: typeof allowancewallet;
  atomictrade: typeof atomictrade;
  attendance: typeof attendance;
  auction: typeof auction;
  authorship: typeof authorship;
  batchcredit: typeof batchcredit;
  bond: typeof bond;
  bonding: typeof bonding;
  bookkeeping: typeof bookkeeping;
  bookloan: typeof bookloan;
  bounty: typeof bounty;
  bundle: typeof bundle;
  buyback: typeof buyback;
  calibration: typeof calibration;
  capped: typeof capped;
  changeorder: typeof changeorder;
  checkpoint: typeof checkpoint;
  circle: typeof circle;
  circuit: typeof circuit;
  classroom: typeof classroom;
  clawback: typeof clawback;
  cliffvesting: typeof cliffvesting;
  coldchain: typeof coldchain;
  collection: typeof collection;
  consent: typeof consent;
  cooldown: typeof cooldown;
  council: typeof council;
  debate: typeof debate;
  delegation: typeof delegation;
  directory: typeof directory;
  donationbox: typeof donationbox;
  duel: typeof duel;
  dutchsale: typeof dutchsale;
  earnest: typeof earnest;
  endorsements: typeof endorsements;
  envelope: typeof envelope;
  equipment: typeof equipment;
  exam: typeof exam;
  feed: typeof feed;
  finding: typeof finding;
  follows: typeof follows;
  forum: typeof forum;
  forwarding: typeof forwarding;
  fusion: typeof fusion;
  goalvault: typeof goalvault;
  gradebook: typeof gradebook;
  groupbuy: typeof groupbuy;
  groupentry: typeof groupentry;
  guardian: typeof guardian;
  guestbook: typeof guestbook;
  handover: typeof handover;
  heartbeat: typeof heartbeat;
  helpdesk: typeof helpdesk;
  inheritance: typeof inheritance;
  inspection: typeof inspection;
  inspectionpay: typeof inspectionpay;
  installment: typeof installment;
  journal: typeof journal;
  leaderboard: typeof leaderboard;
  lease: typeof lease;
  leavebank: typeof leavebank;
  legalhold: typeof legalhold;
  limitbook: typeof limitbook;
  liquiditypool: typeof liquiditypool;
  loyalty: typeof loyalty;
  maintenance: typeof maintenance;
  mandate: typeof mandate;
  manifest: typeof manifest;
  matched: typeof matched;
  mediation: typeof mediation;
  mentorship: typeof mentorship;
  metered: typeof metered;
  mileage: typeof mileage;
  milestones: typeof milestones;
  moderation: typeof moderation;
  motion: typeof motion;
  netting: typeof netting;
  newsroom: typeof newsroom;
  officehours: typeof officehours;
  payroll: typeof payroll;
  petition: typeof petition;
  plusone: typeof plusone;
  preorder: typeof preorder;
  prerequisite: typeof prerequisite;
  procurement: typeof procurement;
  production: typeof production;
  quest: typeof quest;
  quorum: typeof quorum;
  quota: typeof quota;
  railpass: typeof railpass;
  ratings: typeof ratings;
  rebate: typeof rebate;
  recall: typeof recall;
  receipt: typeof receipt;
  recording: typeof recording;
  recusal: typeof recusal;
  redemption: typeof redemption;
  referendum: typeof referendum;
  reimbursement: typeof reimbursement;
  rental: typeof rental;
  reservation: typeof reservation;
  reservevault: typeof reservevault;
  rewardpool: typeof rewardpool;
  roomplan: typeof roomplan;
  rota: typeof rota;
  roundup: typeof roundup;
  routing: typeof routing;
  royalty: typeof royalty;
  safelist: typeof safelist;
  salary: typeof salary;
  savingsclub: typeof savingsclub;
  scholarship: typeof scholarship;
  seasonpass: typeof seasonpass;
  seating: typeof seating;
  securedloan: typeof securedloan;
  shifts: typeof shifts;
  shipment: typeof shipment;
  showcase: typeof showcase;
  sinkingfund: typeof sinkingfund;
  speakerqueue: typeof speakerqueue;
  sponsorship: typeof sponsorship;
  stagecue: typeof stagecue;
  stamina: typeof stamina;
  stockroom: typeof stockroom;
  subscription: typeof subscription;
  sweep: typeof sweep;
  syllabus: typeof syllabus;
  timebank: typeof timebank;
  timedgate: typeof timedgate;
  timesheet: typeof timesheet;
  tipping: typeof tipping;
  vaultshares: typeof vaultshares;
  veto: typeof veto;
  voucherbook: typeof voucherbook;
  waitlist: typeof waitlist;
  warranty: typeof warranty;
  witness: typeof witness;
  workshop: typeof workshop;
  wristband: typeof wristband;
  business: typeof business;
  collectibles: typeof collectibles;
  community: typeof community;
  education: typeof education;
  employment: typeof employment;
  events: typeof events;
  gaming: typeof gaming;
  governance: typeof governance;
  infrastructure: typeof infrastructure;
  inventory: typeof inventory;
  lending: typeof lending;
  liquidity: typeof liquidity;
  logistics: typeof logistics;
  manufacturing: typeof manufacturing;
  markets: typeof markets;
  rentals: typeof rentals;
  schedules: typeof schedules;
  security: typeof security;
  settlement: typeof settlement;
  social: typeof social;
  tokens: typeof tokens;
// END CDC members
  budget: typeof budget;
  notice: typeof notice;
  joint: typeof joint;
  invoice: typeof invoice;
  gift: typeof gift;
  store: typeof store;
  roles: typeof roles;
  credentials: typeof credentials;
  registry: typeof registry;
  accounts: typeof accounts;
  claimables: typeof claimables;
  assets: typeof assets;
  exchange: typeof exchange;
  finance: typeof finance;
  treasury: typeof treasury;
  ballot: typeof ballot;
  passbook: typeof passbook;
  requests: typeof requests;
  escrow: typeof escrow;
  vesting: typeof vesting;
  crowdfund: typeof crowdfund;
  split: typeof split;
  library: typeof library;
  contract: typeof contract;
  openContract: typeof openContract;
  inspect: typeof inspect;
  sectors: SectorCatalog;

  catalog: Catalog;
  createCatalog: typeof createCatalog;
  launch: typeof launch;
  payments: typeof payments;
  wallets: typeof wallets;
  dapps: typeof dapps;
  promote: typeof promote;
  mainnet: typeof mainnet;
  html: typeof html;
  parseHTML: typeof parseHTML;

  vault: typeof vault;
  wallet: typeof wallet;
  poll: typeof poll;
  passes: typeof passes;
  workflow: typeof workflow;
  app: typeof app;
  account: typeof account;
  create: typeof create;
  list: typeof list;
  join: typeof join;
  call: typeof call;
  define: typeof define;
};

export default CDC;

export type Blueprint = {
  slug: string;
  name: string;
  category: string;
  section: string;
} & (
  | { kind: "budget"; options: { amount: Amount } }
  | { kind: "notice"; options: { duration: string } }
  | { kind: "joint"; options: { beneficiary: string } }
  | { kind: "invoice"; options: { amount: Amount } }
  | {
      kind: "gift";
      options: { beneficiary: string; amount: Amount; duration: string };
    }
  | { kind: "store"; options: { amount: Amount; capacity: number } }
  | { kind: "roles"; options: Record<string, never> }
  | { kind: "credentials"; options: { duration: string } }
  | { kind: "registry"; options: Record<string, never> }
// BEGIN CDC blueprints
  | { kind: "agenda"; options: { capacity: number } }
  | { kind: "airdrop"; options: { capacity: number; duration: string } }
  | { kind: "allowancewallet"; options: { beneficiary: string; amount: Amount; duration: string } }
  | { kind: "atomictrade"; options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; duration: string } }
  | { kind: "attendance"; options: { capacity: number } }
  | { kind: "auction"; options: { amount: Amount; duration: string } }
  | { kind: "authorship"; options: Record<string, never> }
  | { kind: "batchcredit"; options: { duration: string } }
  | { kind: "bond"; options: { seller: string; beneficiary: string; amount: Amount; duration: string } }
  | { kind: "bonding"; options: { amount: Amount; capacity: number } }
  | { kind: "bookkeeping"; options: { capacity: number } }
  | { kind: "bookloan"; options: { capacity: number; duration: string } }
  | { kind: "bounty"; options: { amount: Amount; duration: string } }
  | { kind: "bundle"; options: { capacity: number } }
  | { kind: "buyback"; options: { amount: Amount } }
  | { kind: "calibration"; options: { capacity: number; duration: string } }
  | { kind: "capped"; options: { capacity: number } }
  | { kind: "changeorder"; options: { beneficiary: string; capacity: number } }
  | { kind: "checkpoint"; options: { capacity: number } }
  | { kind: "circle"; options: { capacity: number } }
  | { kind: "circuit"; options: { beneficiary: string; duration: string } }
  | { kind: "classroom"; options: { capacity: number } }
  | { kind: "clawback"; options: { beneficiary: string; duration: string } }
  | { kind: "cliffvesting"; options: { beneficiary: string; amount: Amount; duration: string; cliff: string } }
  | { kind: "coldchain"; options: { beneficiary: string; capacity: number } }
  | { kind: "collection"; options: { capacity: number } }
  | { kind: "consent"; options: { duration: string } }
  | { kind: "cooldown"; options: { duration: string } }
  | { kind: "council"; options: { capacity: number } }
  | { kind: "debate"; options: { beneficiary: string; capacity: number } }
  | { kind: "delegation"; options: Record<string, never> }
  | { kind: "directory"; options: Record<string, never> }
  | { kind: "donationbox"; options: Record<string, never> }
  | { kind: "duel"; options: { beneficiary: string; capacity: number } }
  | { kind: "dutchsale"; options: { goal: Amount; amount: Amount; duration: string } }
  | { kind: "earnest"; options: { seller: string; amount: Amount; goal: Amount; duration: string } }
  | { kind: "endorsements"; options: { capacity: number } }
  | { kind: "envelope"; options: { capacity: number } }
  | { kind: "equipment"; options: { capacity: number } }
  | { kind: "exam"; options: { duration: string } }
  | { kind: "feed"; options: { duration: string } }
  | { kind: "finding"; options: { beneficiary: string } }
  | { kind: "follows"; options: Record<string, never> }
  | { kind: "forum"; options: Record<string, never> }
  | { kind: "forwarding"; options: { beneficiary: string } }
  | { kind: "fusion"; options: { capacity: number } }
  | { kind: "goalvault"; options: { goal: Amount } }
  | { kind: "gradebook"; options: { capacity: number } }
  | { kind: "groupbuy"; options: { amount: Amount; capacity: number; duration: string } }
  | { kind: "groupentry"; options: { beneficiary: string; capacity: number } }
  | { kind: "guardian"; options: { beneficiary: string; duration: string } }
  | { kind: "guestbook"; options: Record<string, never> }
  | { kind: "handover"; options: { duration: string } }
  | { kind: "heartbeat"; options: { duration: string } }
  | { kind: "helpdesk"; options: { beneficiary: string; duration: string } }
  | { kind: "inheritance"; options: { beneficiary: string; duration: string } }
  | { kind: "inspection"; options: { beneficiary: string; capacity: number } }
  | { kind: "inspectionpay"; options: { seller: string; amount: Amount; duration: string } }
  | { kind: "installment"; options: { beneficiary: string; amount: Amount; capacity: number; duration: string } }
  | { kind: "journal"; options: Record<string, never> }
  | { kind: "leaderboard"; options: { duration: string } }
  | { kind: "lease"; options: { duration: string } }
  | { kind: "leavebank"; options: Record<string, never> }
  | { kind: "legalhold"; options: { beneficiary: string } }
  | { kind: "limitbook"; options: { capacity: number } }
  | { kind: "liquiditypool"; options: { quote: string; fee: number } }
  | { kind: "loyalty"; options: { capacity: number } }
  | { kind: "maintenance"; options: { beneficiary: string; capacity: number } }
  | { kind: "mandate"; options: { beneficiary: string; capacity: number } }
  | { kind: "manifest"; options: { beneficiary: string } }
  | { kind: "matched"; options: { beneficiary: string; duration: string } }
  | { kind: "mediation"; options: { seller: string; beneficiary: string; amount: Amount; duration: string } }
  | { kind: "mentorship"; options: { capacity: number } }
  | { kind: "metered"; options: { beneficiary: string; amount: Amount } }
  | { kind: "mileage"; options: { beneficiary: string; capacity: number } }
  | { kind: "milestones"; options: { seller: string; amount: Amount; capacity: number; duration: string } }
  | { kind: "moderation"; options: { capacity: number } }
  | { kind: "motion"; options: Record<string, never> }
  | { kind: "netting"; options: { beneficiary: string; duration: string } }
  | { kind: "newsroom"; options: Record<string, never> }
  | { kind: "officehours"; options: { capacity: number; duration: string } }
  | { kind: "payroll"; options: Record<string, never> }
  | { kind: "petition"; options: { capacity: number } }
  | { kind: "plusone"; options: Record<string, never> }
  | { kind: "preorder"; options: { amount: Amount; capacity: number; duration: string } }
  | { kind: "prerequisite"; options: Record<string, never> }
  | { kind: "procurement"; options: { capacity: number; duration: string } }
  | { kind: "production"; options: { beneficiary: string; capacity: number } }
  | { kind: "quest"; options: { capacity: number } }
  | { kind: "quorum"; options: { capacity: number } }
  | { kind: "quota"; options: { capacity: number; duration: string } }
  | { kind: "railpass"; options: { capacity: number } }
  | { kind: "ratings"; options: Record<string, never> }
  | { kind: "rebate"; options: { amount: Amount; goal: Amount } }
  | { kind: "recall"; options: { capacity: number } }
  | { kind: "receipt"; options: { capacity: number } }
  | { kind: "recording"; options: { beneficiary: string } }
  | { kind: "recusal"; options: Record<string, never> }
  | { kind: "redemption"; options: Record<string, never> }
  | { kind: "referendum"; options: { capacity: number; duration: string } }
  | { kind: "reimbursement"; options: { beneficiary: string; amount: Amount } }
  | { kind: "rental"; options: { duration: string } }
  | { kind: "reservation"; options: { capacity: number; duration: string } }
  | { kind: "reservevault"; options: { amount: Amount; duration: string } }
  | { kind: "rewardpool"; options: { amount: Amount; duration: string } }
  | { kind: "roomplan"; options: { capacity: number } }
  | { kind: "rota"; options: { capacity: number } }
  | { kind: "roundup"; options: { amount: Amount; beneficiary: string } }
  | { kind: "routing"; options: { capacity: number } }
  | { kind: "royalty"; options: { amount: Amount } }
  | { kind: "safelist"; options: { duration: string } }
  | { kind: "salary"; options: { beneficiary: string; amount: Amount; duration: string } }
  | { kind: "savingsclub"; options: { beneficiary: string; amount: Amount; capacity: number; duration: string } }
  | { kind: "scholarship"; options: { capacity: number; duration: string } }
  | { kind: "seasonpass"; options: { beneficiary: string; capacity: number } }
  | { kind: "seating"; options: { capacity: number } }
  | { kind: "securedloan"; options: { beneficiary: string; quote: string; amount: Amount; goal: Amount; interest: number; duration: string } }
  | { kind: "shifts"; options: { capacity: number } }
  | { kind: "shipment"; options: Record<string, never> }
  | { kind: "showcase"; options: { capacity: number } }
  | { kind: "sinkingfund"; options: { beneficiary: string } }
  | { kind: "speakerqueue"; options: { capacity: number } }
  | { kind: "sponsorship"; options: { seller: string; beneficiary: string; duration: string } }
  | { kind: "stagecue"; options: Record<string, never> }
  | { kind: "stamina"; options: { capacity: number; duration: string } }
  | { kind: "stockroom"; options: { beneficiary: string } }
  | { kind: "subscription"; options: { beneficiary: string; amount: Amount; duration: string } }
  | { kind: "sweep"; options: { beneficiary: string; amount: Amount } }
  | { kind: "syllabus"; options: { capacity: number } }
  | { kind: "timebank"; options: { duration: string } }
  | { kind: "timedgate"; options: { duration: string } }
  | { kind: "timesheet"; options: Record<string, never> }
  | { kind: "tipping"; options: { amount: Amount } }
  | { kind: "vaultshares"; options: Record<string, never> }
  | { kind: "veto"; options: { beneficiary: string; duration: string } }
  | { kind: "voucherbook"; options: Record<string, never> }
  | { kind: "waitlist"; options: Record<string, never> }
  | { kind: "warranty"; options: { capacity: number; duration: string } }
  | { kind: "witness"; options: { beneficiary: string } }
  | { kind: "workshop"; options: { capacity: number; duration: string } }
  | { kind: "wristband"; options: { beneficiary: string; capacity: number } }
// END CDC blueprints
  | { kind: "poll"; options: PollOptions }
  | { kind: "workflow"; options: WorkflowOptions }
  | { kind: "passes"; options: PassesOptions }
  | { kind: "vault"; options: VaultOptions }
  | { kind: "escrow"; options: EscrowOptions }
  | { kind: "vesting"; options: VestingOptions }
  | { kind: "crowdfund"; options: CrowdfundOptions }
  | { kind: "split"; options: SplitOptions }
  | {
      kind: Family;
      options: Rules<string> & {
        duration?: string;
        capacity?: number;
        options?: string[];
      };
    }
  | { kind: "wallet"; options: WalletOptions }
);
type Overrides = Partial<Blueprint["options"]>;
export interface Catalog {
  readonly size: number;
  declare(item: Blueprint): Blueprint;
  declareAll(items: readonly Blueprint[]): Blueprint[];
  find(key: string): Blueprint | undefined;
  filter(criteria?: {
    category?: string;
    section?: string;
    kind?: string;
    query?: string;
  }): Blueprint[];
  categories(): string[];
  sections(category: string): string[];
  use(key: string, overrides?: Overrides): Blueprint;
  deploy(
    key: string,
    name: string,
    cdc: typeof CDC,
    overrides?: Overrides,
  ): Promise<Instance>;
}
export const starters: readonly Blueprint[];
export function createCatalog(entries?: readonly Blueprint[]): Catalog;
export const catalog: Catalog;
export function launch(
  key: string,
  name: string,
  overrides?: Overrides,
): Promise<Instance>;
export interface EscrowOptions {
  seller: string;
  amount: Amount;
  duration: string;
}
export interface VestingOptions {
  beneficiary: string;
  duration: string;
}
export interface CrowdfundOptions {
  goal: Amount;
  duration: string;
}
export interface SplitOptions {
  recipients: string[];
  shares: number[];
}
type Done = Promise<void>;
export interface Escrow extends ContractInfo {
  fund(): Done;
  release(): Done;
  refund(): Done;
  expires(): Promise<Date>;
  status(): Promise<0 | 1 | 2 | 3>;
}
export interface Vesting extends ContractInfo {
  fund(amount: Amount): Done;
  claim(): Promise<string>;
  available(): Promise<string>;
  claimed(): Promise<string>;
  end(): Promise<Date>;
}
export interface Campaign extends ContractInfo {
  contribute(amount: Amount): Done;
  collect(): Done;
  refund(): Done;
  pledged(): Promise<string>;
  deadline(): Promise<Date>;
  total(): Promise<string>;
  collected(): Promise<boolean>;
}
export interface Split extends ContractInfo {
  pay(amount: Amount): Promise<string[]>;
  recipients(): Promise<string[]>;
  shares(): Promise<number[]>;
}
type Common = {
  pause(paused: boolean): Done;
  block(user: string, blocked: boolean): Done;
  invite(user: string, allowed: boolean): Done;
  schedule(opens: number): Done;
  nominate(successor: string): Done;
};
interface Admin extends ContractInfo {
  administrator(): Promise<string>;
}
interface Controls extends Common {
  cap(amount: Amount): Done;
  reserve(amount: Amount): Done;
  lock(until: number): Done;
  payee(to: string, allowed: boolean): Done;
  allowance(delegate: string, amount: Amount): Done;
}
interface Voting extends Common {
  revise(choice: number): Done;
  withdraw(): Done;
  close(): Done;
  extend(seconds: number): Done;
  add_option(label: string): Done;
}
interface PassControl extends Common {
  transfer(to: string): Done;
  revoke(holder: string): Done;
  surrender(): Done;
  redeem(holder: string): Promise<number>;
  expand(extra: number): Done;
}
interface Review extends Common {
  cancel(id: number): Done;
  appeal(id: number): Done;
  amend(id: number, reference: string): Done;
  complete(id: number): Done;
  rescind(id: number): Done;
}
type Capabilities<T, K extends keyof T> = Pick<T, K> &
  ("nominate" extends K ? { accept(): Done } : {}) &
  ("redeem" extends K ? { redeemed(id: number): Promise<boolean> } : {}) &
  ("allowance" extends K ? { draw(amount: Amount): Done } : {});
type Rules<K> = { features?: readonly K[] };
export type Treasury<K extends keyof Controls = never> = Admin &
  Capabilities<Controls, K> & {
    deposit(amount: Amount): Done;
    balance(): Promise<string>;
    send(amount: Amount, to: string): Done;
  };
export type Ballot<K extends keyof Voting = never> = Admin &
  Capabilities<Voting, K> & {
    vote(choice: number): Done;
    options(): Promise<string[]>;
    results(): Promise<number[]>;
    closes(): Promise<Date>;
  };
export type Passbook<K extends keyof PassControl = never> = Admin &
  Capabilities<PassControl, K> & {
    claim(): Promise<number>;
    pass(holder: string): Promise<number>;
    remaining(): Promise<number>;
  };
export type Requests<K extends keyof Review = never> = Admin &
  Capabilities<Review, K> & {
    submit(reference: string): Promise<number>;
    reference(id: number): Promise<string>;
    status(id: number): Promise<number>;
    approve(id: number): Done;
    reject(id: number): Done;
  };
export function escrow(name: string, options: EscrowOptions): Promise<Escrow>;
export function vesting(
  name: string,
  options: VestingOptions,
): Promise<Vesting>;
export function crowdfund(
  name: string,
  options: CrowdfundOptions,
): Promise<Campaign>;
export function split(name: string, options: SplitOptions): Promise<Split>;
export function treasury<K extends keyof Controls = never>(
  name: string,
  options?: Rules<K>,
): Promise<Treasury<K>>;
export function ballot<K extends keyof Voting = never>(
  name: string,
  options: Rules<K> & { options: string[]; duration: string },
): Promise<Ballot<K>>;
export function passbook<K extends keyof PassControl = never>(
  name: string,
  options: Rules<K> & { capacity: number },
): Promise<Passbook<K>>;
export function requests<K extends keyof Review = never>(
  name: string,
  options?: Rules<K>,
): Promise<Requests<K>>;
type Family = "treasury" | "ballot" | "passbook" | "requests";
interface Variant {
  family: Family;
  features: string[];
  category: string;
  id: string;
}
export const library: {
  readonly size: number;
  sections(): Omit<Variant, "id">[];
  features(family: Family): string[];
  select(family: Family, features?: string[]): string;
  has(id: string): boolean;
  describe(id: string): Variant;
  code(id: string): Uint8Array;
  find(filter?: {
    family?: Family;
    category?: string;
    include?: string[];
    exclude?: string[];
  }): Variant[];
};
export const finance: {
// BEGIN CDC finance
  auction: typeof auction;
  bond: typeof bond;
  bounty: typeof bounty;
  dutchsale: typeof dutchsale;
  earnest: typeof earnest;
  forwarding: typeof forwarding;
  groupbuy: typeof groupbuy;
  inspectionpay: typeof inspectionpay;
  mediation: typeof mediation;
  milestones: typeof milestones;
  netting: typeof netting;
  payroll: typeof payroll;
  rebate: typeof rebate;
  reimbursement: typeof reimbursement;
  rewardpool: typeof rewardpool;
  roundup: typeof roundup;
  royalty: typeof royalty;
  salary: typeof salary;
  savingsclub: typeof savingsclub;
  sinkingfund: typeof sinkingfund;
  sponsorship: typeof sponsorship;
  timebank: typeof timebank;
  tipping: typeof tipping;
// END CDC finance
  invoice: typeof invoice;
  gift: typeof gift;
  store: typeof store;
  escrow: typeof escrow;
  vesting: typeof vesting;
  crowdfund: typeof crowdfund;
  split: typeof split;
};
export interface Interface {
  methods: {
    name: string;
    inputs: { name: string; type: string }[];
    outputs: string[];
  }[];
}
export interface Imported extends ContractInfo, Interface {
  query(method: string, args?: Record<string, unknown>): Promise<unknown>;
  invoke(method: string, args?: Record<string, unknown>): Promise<unknown>;
}
export function inspect(wasm: Uint8Array): Interface;
export function contract(
  name: string,
  wasm: Uint8Array,
  args?: Record<string, unknown>,
): Promise<Imported>;
export function openContract(name: string): Imported;
export const assets: {
  id(code: string): string;
  trust(id: string, limit?: Amount): Promise<PaymentReceipt>;
  issue(code: string, value: Amount, to: string): Promise<PaymentReceipt>;
  send(id: string, value: Amount, to: string): Promise<PaymentReceipt>;
  burn(id: string, value: Amount): Promise<PaymentReceipt>;
  balance(id: string): Promise<string>;
};
export const exchange: {
  sell(
    sell: string,
    buy: string,
    value: Amount,
    priceNumerator: number,
    priceDenominator: number,
  ): Promise<PaymentReceipt & { offerId?: string }>;
  cancel(sell: string, buy: string, offerId: string): Promise<PaymentReceipt>;
  swap(
    sell: string,
    buy: string,
    value: Amount,
    minimum: Amount,
    path?: string[],
  ): Promise<PaymentReceipt>;
};

interface DepositAccount extends ContractInfo {
  deposit(amount: Amount): Done;
  balance(): Promise<string>;
}
export interface Budget extends DepositAccount {
  remaining(): Promise<string>;
  send(amount: Amount, to: string): Done;
}
export interface Notice extends DepositAccount {
  pending(): Promise<string>;
  ready(): Promise<Date>;
  request(amount: Amount): Done;
  cancel(): Done;
  collect(): Done;
}
export interface Joint extends DepositAccount {
  pending(): Promise<string>;
  proposal(): Promise<number>;
  recipient(): Promise<string>;
  propose(to: string, amount: Amount): Promise<number>;
  approve(id: number): Done;
  cancel(id: number): Done;
}
export interface Invoice extends ContractInfo {
  remaining(): Promise<string>;
  collected(): Promise<string>;
  pay(amount: Amount): Done;
}
export interface Gift extends ContractInfo {
  fund(): Done;
  claim(): Done;
  reclaim(): Done;
  status(): Promise<0 | 1 | 2 | 3>;
  expires(): Promise<Date>;
}
export interface Store extends ContractInfo {
  price(): Promise<string>;
  remaining(): Promise<number>;
  purchased(): Promise<number>;
  buy(quantity: number): Done;
}
export interface Roles extends ContractInfo {
  grant(user: string, role: string): Done;
  revoke(user: string, role: string): Done;
  has(user: string, role: string): Promise<boolean>;
}
export interface Credentials extends ContractInfo {
  issue(user: string, reference: string): Promise<number>;
  revoke(id: number): Done;
  valid(id: number): Promise<boolean>;
  holder(id: number): Promise<string>;
  reference(id: number): Promise<string>;
  expires(id: number): Promise<Date>;
}
export interface Registry extends ContractInfo {
  register(name: string): Done;
  release(name: string): Done;
  transfer(name: string, to: string): Done;
  taken(name: string): Promise<boolean>;
  resolve(name: string): Promise<string>;
}

export const accounts: {
  create(to: string, startingBalance: Amount): Promise<PaymentReceipt>;
  data(name: string, value: string | null): Promise<PaymentReceipt>;
  read(name: string): Promise<string | null>;
};
export const claimables: {
  send(asset: string, amount: Amount, to: string, until?: string): Promise<PaymentReceipt & {balanceId: string}>;
  claim(balanceId: string): Promise<PaymentReceipt>;
};

export type AssetContext = Pick<typeof CDC, keyof AppBuilder | "assets" | "app" | "account" | "list" | "join" | "call" | "sectors">;
export function usingAsset(id: string): AssetContext;

export type CoverageStatus = "implemented" | "partial" | "gap" | "native" | "external";
export interface SectorUseCase {
  readonly id: string;
  readonly name: string;
  readonly behavior: string;
  readonly priority: "P0" | "P1" | "P2";
  readonly coverage: CoverageStatus;
  readonly implementations: readonly string[];
  readonly limitations?: string;
  readonly verification: Readonly<{level: string; evidence: readonly string[]}>;
}
export interface Sector {
  readonly id: string;
  readonly name: string;
  readonly assessment: string;
  readonly scope: string;
  readonly subsectors: readonly Readonly<{id: string; name: string; usecases: readonly SectorUseCase[]}>[];
}
export interface SectorCatalog {
  list(): readonly Sector[];
  get(id: string): Sector;
  find(filters?: {sector?: string; coverage?: CoverageStatus; priority?: "P0" | "P1" | "P2"}): readonly (SectorUseCase & {readonly sector: string; readonly subsector: string})[];
  contracts(id: string): Readonly<{[K in keyof AppBuilder]?: K extends keyof typeof CDC ? (typeof CDC)[K] : never}>;
}
export const sectors: SectorCatalog;
