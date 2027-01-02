// Generated from the compiled Soroban interfaces by products/generate.mjs.
export const direct = {
  "agenda": {
    "section": "events",
    "description": "Publish a fixed agenda after invited speakers confirm their titles.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "confirmed",
      "speaker",
      "title",
      "published"
    ],
    "hash": "a7b6a28945deffd433c3333bef42989db2683192323735ba9c346793c58b4afc"
  },
  "airdrop": {
    "section": "tokens",
    "description": "Allocate integer points to a list of recipients. Seal the list before claims. Unclaimed allocations expire at a common deadline.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "claim": "user"
    },
    "reads": [
      "sealed",
      "claimed",
      "allocation"
    ],
    "hash": "5c656a338e29a809b19bf6db7e4f00252d605e99bbd92158bd62c04c32e9e0e9"
  },
  "allowancewallet": {
    "section": "wallets",
    "description": "A delegate can draw a periodic allowance to their own address until the owner revokes access or withdraws funds.",
    "fields": [
      "beneficiary",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "remaining",
      "revoked"
    ],
    "hash": "80e030bda19d29a64fc7a260e9c36be6d322f1d94be2fed1a50d6d04bc8bce40"
  },
  "atomictrade": {
    "section": "settlement",
    "description": "Exchange fixed amounts of two distinct seven-decimal assets between named parties, atomically. The owner escrows the base asset; only the counterparty can pay the full quote amount directly to the owner and receive the escrow. Funding and acceptance stop at expiry. Only the owner can cancel at or after expiry, refunding a funded offer. Status: 0 offered, 1 funded, 2 exchanged, 3 cancelled. No partial fill or administrator withdrawal; unsolicited transfers do not change the terms and cannot be reclaimed.",
    "fields": [
      "beneficiary",
      "quote",
      "amount",
      "goal",
      "duration"
    ],
    "asset": true,
    "actors": {
      "fund": "caller",
      "accept": "caller",
      "cancel": "caller"
    },
    "reads": [
      "owner",
      "counterparty",
      "asset",
      "quote_asset",
      "amount",
      "price",
      "balance",
      "quote_balance",
      "status",
      "expires"
    ],
    "hash": "fcc5a459e1420fcaabb07da5582b4404562304f44d3fa7a80b7d4bb7c065ec5e"
  },
  "attendance": {
    "section": "community",
    "description": "The organizer attests attendance at scheduled numbered events. Each participant earns at most one credit per event. Capacity sets the event count.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "attended",
      "credits",
      "complete"
    ],
    "hash": "0fd716dea503c040fa951ee0f38df8e9ca37f280278ce29f814d86316cbc8d6f"
  },
  "auction": {
    "section": "finance",
    "description": "An ascending auction sells one winner record. Outbid participants can withdraw their full losing bids. Settlement pays the creator after the deadline.",
    "fields": [
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "bid": "bidder",
      "refund": "bidder"
    },
    "reads": [
      "balance",
      "highest",
      "leader",
      "credit",
      "ends",
      "settled"
    ],
    "hash": "dd03e9f48316583fbe83a9a949621d8efc2f1e8ccbe9b7f6bbbd2913f16b8de7"
  },
  "authorship": {
    "section": "social",
    "description": "Two collaborators attest to the same public work reference. A proposer may retract a pending proposal. Confirmed pairs persist without implying legal ownership.",
    "fields": [],
    "asset": false,
    "actors": {
      "propose": "user",
      "confirm": "user",
      "retract": "user"
    },
    "reads": [
      "proposer",
      "collaborator",
      "confirmed"
    ],
    "hash": "3566f54c3149d89222c0cb069d5a9f6c660cb5492182109c5f38dbcf2fc14f59"
  },
  "batchcredit": {
    "section": "tokens",
    "description": "Issue independent expiring credit lots. Each lot can be spent in parts by its assigned holder until expiry.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {
      "consume": "user"
    },
    "reads": [
      "remaining",
      "expires"
    ],
    "hash": "9b986d12556ee03b3548277fc7c4a3996ff44eda4fffff1e52222c6b6927d46f"
  },
  "bond": {
    "section": "finance",
    "description": "The principal posts a performance bond. An independent arbitrator can award a partial penalty to the beneficiary during the dispute window. Remaining funds return to the principal. Set seller to the arbitrator address.",
    "fields": [
      "seller",
      "beneficiary",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "ends",
      "penalty",
      "closed"
    ],
    "hash": "9aa11557573429b03a2db3ec237c8c011bdaa1688007608f9e323a58acef7984"
  },
  "bonding": {
    "section": "markets",
    "description": "Issue integer units on a linear bonding curve with exact reverse pricing. Users choose slippage limits on purchases and sales.",
    "fields": [
      "amount",
      "capacity"
    ],
    "asset": true,
    "actors": {
      "buy": "user",
      "sell": "user"
    },
    "reads": [
      "supply",
      "balance",
      "units",
      "ask",
      "bid"
    ],
    "hash": "47839e4ed12e627707054ca9a18fe35ed104585728bcd33073f55ac1abc7bb5e"
  },
  "bookkeeping": {
    "section": "business",
    "description": "Record balanced debit and credit entries with irreversible reversal records.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "debits",
      "credits",
      "reversed",
      "posted"
    ],
    "hash": "4887f9c093d3cc42a3a67c8d40bed2bdca7147f6f8ea9ca338caf381c4291b08"
  },
  "bookloan": {
    "section": "education",
    "description": "Track numbered physical copies up to capacity. A librarian issues and checks in loans with due dates and grants one renewal per loan.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "borrower",
      "due",
      "overdue",
      "borrowed"
    ],
    "hash": "7819b6fd7de1db3479fc319cf075458bb97601c6c3ab0a44423e79355f47db0f"
  },
  "bounty": {
    "section": "finance",
    "description": "The sponsor funds one reward. Entrants submit one unique public reference per address. The sponsor selects a winner before the deadline or reclaims the reward afterward.",
    "fields": [
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "submit": "user"
    },
    "reads": [
      "balance",
      "deadline",
      "closed",
      "entry",
      "winner"
    ],
    "hash": "810eaaec42ffed6f8c7ccc005a356be88805cd5d9e74165193562b94ba042f3d"
  },
  "bundle": {
    "section": "inventory",
    "description": "Define a fixed bill of materials with up to sixteen components. Packing and unpacking consume and restore components atomically.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "remaining",
      "packed",
      "required"
    ],
    "hash": "926b1995aadcfdb32adc71eb224a07049839fc1449e65564f3d4029d4d33734a"
  },
  "buyback": {
    "section": "markets",
    "description": "An issuer assigns limited units before funding a fixed-price buyback. Sellers redeem their own remaining units. Only excess backing can be withdrawn.",
    "fields": [
      "amount"
    ],
    "asset": true,
    "actors": {
      "redeem": "user"
    },
    "reads": [
      "units",
      "reserved",
      "balance"
    ],
    "hash": "58a2e252e95908015ba7f2a0dddfa7bb6087107b05600744e20f2101447e3c0a"
  },
  "calibration": {
    "section": "manufacturing",
    "description": "A lab certifies instrument readings against a reference and maximum absolute error. Failed recalibration immediately invalidates previous coverage. Each attempt records an immutable error.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "attempts",
      "error",
      "valid",
      "expires"
    ],
    "hash": "72afeac4c7c5855e845e1f8aa85c46adc9e54264da129594efadeda43df41ff6"
  },
  "capped": {
    "section": "tokens",
    "description": "Issue and transfer integer units with a hard lifetime issuance cap. Burning does not restore issuance capacity.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "transfer": "user",
      "burn": "user"
    },
    "reads": [
      "supply",
      "issued",
      "balance"
    ],
    "hash": "70fa841d24688cbcdc09896f074ffd4528225eded5c3c9aaa904183cdec288a7"
  },
  "changeorder": {
    "section": "business",
    "description": "Require a counterparty to approve proposed changes within a total budget.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "remaining",
      "status",
      "units"
    ],
    "hash": "7599bbd28f66440eb1e01341db499fa692395224693e3e85d03fb8de5d33099d"
  },
  "checkpoint": {
    "section": "logistics",
    "description": "Configure a route of named signers who must attest in sequence. Record a public receipt reference and ledger time at each stop.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "progress",
      "receipt",
      "timestamp"
    ],
    "hash": "e9228597fd1413f4f238245235a2811130f09f4dd05873cbc36495e6f5304b76"
  },
  "circle": {
    "section": "social",
    "description": "A founder starts a circle. Members can sponsor new members until capacity is reached. Sponsors cannot leave until their dependents leave. Outstanding invitations lapse when their sponsor leaves.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "invite": "user",
      "join": "user",
      "leave": "user",
      "cancel": "user"
    },
    "reads": [
      "members",
      "sponsor",
      "dependents",
      "member",
      "generation"
    ],
    "hash": "acab5fa8637084add9da032691da7be24a97bd92f4661b9ba209827e2f341801"
  },
  "circuit": {
    "section": "security",
    "description": "A guardian can trip an emergency stop. Only the operator can reset it after a minimum pause. Consumers check the open flag.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "open",
      "resets"
    ],
    "hash": "375b3861792fc442c1e321063f811e935bbe0951289ff3e08c202c5e60ab1b8d"
  },
  "classroom": {
    "section": "education",
    "description": "The teacher offers seats and students accept or drop them. Offers do not reserve capacity. Closing enrollment prevents new offers and enrollments.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "enroll": "student",
      "drop": "student"
    },
    "reads": [
      "enrolled",
      "remaining",
      "invited"
    ],
    "hash": "aff5e38711a420660e22f3868e849285f543c16e5fa575a8229e69e74fb5c097"
  },
  "clawback": {
    "section": "wallets",
    "description": "A sponsor can cancel a grant during its review period. The beneficiary can accept early only after the sponsor waives cancellation.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "release_at"
    ],
    "hash": "eb1a9908b27da67014a9ad48f770abca7f4ca05f716afc9d7e53ece3938f51cd"
  },
  "cliffvesting": {
    "section": "schedules",
    "description": "One irrevocable fixed grant to a named beneficiary. Owner funding starts the linear schedule atomically and can occur only once. Cliff is a duration such as 90 days, no greater than the full duration. Nothing is claimable before the cliff; at the cliff the beneficiary can claim cumulative vesting since funding. Entitlement rounds down to raw asset units and reaches the exact grant at maturity. Status: 0 unfunded, 1 active, 2 fully claimed. There is no revocation or owner reclaim. Donations do not increase the grant and cannot be recovered. Issuers and holders with the SAC issuer sentinel balance of i64::MAX are conservatively rejected.",
    "fields": [
      "beneficiary",
      "amount",
      "duration",
      "cliff"
    ],
    "asset": true,
    "actors": {
      "fund": "caller",
      "claim": "caller"
    },
    "reads": [
      "owner",
      "asset",
      "recipient",
      "start",
      "cliff",
      "end",
      "cliff_seconds",
      "total",
      "claimed",
      "available",
      "balance",
      "remaining",
      "status"
    ],
    "hash": "e066e9edde5c6899ee5c85d5886381992d93642ff322391d176732e609ea843e"
  },
  "coldchain": {
    "section": "logistics",
    "description": "Set a maximum temperature in tenths of a Kelvin and bind a reporting address. Retain peak temperature and the first breach after finalization.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "peak",
      "breached",
      "samples",
      "sealed",
      "firstbreach"
    ],
    "hash": "6e3e6063be07131b4d1b58bb58eca7d9ee167d8876a5d167e0cbc9ec74e3b7eb"
  },
  "collection": {
    "section": "collectibles",
    "description": "Mint capped, numbered collectibles with public metadata. Only the current holder can transfer or burn a serial. Burns never replenish issuance.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "minted",
      "holder",
      "metadata",
      "burned"
    ],
    "hash": "78b5ebf47da019e02c4df70eab3f06f75e0068656d1128d6f6b01c2cce2caa51"
  },
  "consent": {
    "section": "security",
    "description": "Each user grants a recipient access for a specific purpose until expiry. Either party can terminate the grant. Records are public.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {
      "permit": "user",
      "revoke": "user",
      "decline": "user"
    },
    "reads": [
      "allowed"
    ],
    "hash": "a3b8e056a071e32b5ff94e43bd065c0c1d5e2e844994957d30a35752ae10ed15"
  },
  "cooldown": {
    "section": "wallets",
    "description": "The first transfer is immediate. Each successful transfer starts a mandatory waiting period before the next one.",
    "fields": [
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "ready"
    ],
    "hash": "b789feb2e09679f95f806b8aee4bf223d7b994d3f6bf0c1118dc91e0f5d0c770"
  },
  "council": {
    "section": "governance",
    "description": "Run a fixed-size council with chair nominations, nominee acceptance, resignation and vacant seat tracking.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "accept": "user",
      "resign": "user"
    },
    "reads": [
      "seats",
      "member",
      "nominee"
    ],
    "hash": "7edb40f0dff8049401b2a0473e9d7cb7f02082207ada20721ab563d818a121d7"
  },
  "debate": {
    "section": "social",
    "description": "The organizer and named beneficiary alternate speaking turns, starting with the organizer. Capacity fixes the total number of public arguments.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {
      "argue": "user"
    },
    "reads": [
      "next",
      "speaker",
      "argument",
      "finished"
    ],
    "hash": "b25663443755becf280e41e5a6268de430334180bd151dfc4ca7f3218fecb2c4"
  },
  "delegation": {
    "section": "governance",
    "description": "Assign one unit of representation to another address. Prevent chains and cycles, allow recall, and track each representative’s backing.",
    "fields": [],
    "asset": false,
    "actors": {
      "delegate": "user",
      "recall": "user"
    },
    "reads": [
      "representative",
      "backing"
    ],
    "hash": "618336e2e7ea8ba5198191981320de7bdc6acbb857e07778ca9c6393a07ff50e"
  },
  "directory": {
    "section": "community",
    "description": "Publish public directory references. Each change invalidates the curator’s verification, which must match the exact current revision.",
    "fields": [],
    "asset": false,
    "actors": {
      "update": "user"
    },
    "reads": [
      "revision",
      "verified",
      "reference"
    ],
    "hash": "edd0302c92ceaaff263a9ec908fb91d2e7d894ca2e73ff7fbcfed9b0838a970b"
  },
  "donationbox": {
    "section": "wallets",
    "description": "Donations are forwarded immediately to the creator with public cumulative donor totals and a unique donor count.",
    "fields": [],
    "asset": true,
    "actors": {
      "donate": "donor"
    },
    "reads": [
      "balance",
      "donors",
      "total",
      "donated"
    ],
    "hash": "b89a3f1822cad1abe6da9e92b1cb53a53985a1de0bbd1587cad9f6ea628a3fe3"
  },
  "duel": {
    "section": "gaming",
    "description": "Two opponents take one to three stones per turn. The player taking the final stone wins.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "remaining",
      "turn",
      "winner"
    ],
    "hash": "69ed6fd8a496c729c38fb0b14153e30be26599ed7ab34c7145901899517b4c53"
  },
  "dutchsale": {
    "section": "finance",
    "description": "One sale record is awarded to the first buyer accepting a falling price. The price descends from goal to amount over duration and remains at the floor.",
    "fields": [
      "goal",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "buy": "buyer"
    },
    "reads": [
      "balance",
      "price",
      "sold",
      "buyer"
    ],
    "hash": "98344f9adc3d24b6ab14fc706e4f9237547df9f3a72f046030a412a3807a7daf"
  },
  "earnest": {
    "section": "finance",
    "description": "A buyer reserves with a deposit of amount. Paying the remainder of goal closes the sale. The merchant may cancel and refund, otherwise a missed deadline forfeits the deposit.",
    "fields": [
      "seller",
      "amount",
      "goal",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "deadline",
      "status"
    ],
    "hash": "6d21cded58f0fc105192c949bd05f1715572cea0bb1dfd349bc5a97c2144af29"
  },
  "endorsements": {
    "section": "social",
    "description": "Users allocate a limited personal supply of endorsements to other addresses by skill. Retracting one restores a slot.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "endorse": "user",
      "retract": "user"
    },
    "reads": [
      "support",
      "available",
      "endorsed"
    ],
    "hash": "1162c85b14b06c870c4863f5addd988417e331294a31fbedce026e7236586c2f"
  },
  "envelope": {
    "section": "wallets",
    "description": "The owner assigns deposits to numbered envelopes and can reallocate between envelopes without creating funds.",
    "fields": [
      "capacity"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "allocated"
    ],
    "hash": "2cb60aae7db0d78bdd8f252fa20e63173309b0dfb6f76b40f9154f55af2e164f"
  },
  "equipment": {
    "section": "inventory",
    "description": "Authorize a borrower for a numbered asset. Track acceptance, return and inspection before reissuing or retiring it.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "status",
      "borrower"
    ],
    "hash": "92461cdc36b73f326260184c820065fd9e44ac87346ff6dba9561c26e5a7ca30"
  },
  "exam": {
    "section": "education",
    "description": "Each invited student starts a separate timed attempt. The first submission before that student’s deadline locks the public answer reference.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {
      "start": "student",
      "submit": "student"
    },
    "reads": [
      "expires",
      "submitted",
      "answer"
    ],
    "hash": "4da347f75d1093c4b4fecb6b17504d70a8ef0b2bc9e70ba1d9079e194a3779eb"
  },
  "feed": {
    "section": "infrastructure",
    "description": "A trusted publisher posts ordered unsigned readings. A consumer can reject stale values automatically.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "latest",
      "fresh",
      "sequence"
    ],
    "hash": "03df41534a6010a781cfa6b4c5346b538d2fd2c3b6cc82c25be09539a65f3a0e"
  },
  "finding": {
    "section": "business",
    "description": "Track audit findings, remediation revisions and independent acceptance.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "status",
      "outstanding",
      "revisions",
      "evidence"
    ],
    "hash": "b597f75c3010ae73145762501d6bcf2335a0ecfc91cd33182be60ce344b7c484"
  },
  "follows": {
    "section": "social",
    "description": "Maintain directed follows. A target can block a follower, remove the relationship and prevent new follows until unblocked.",
    "fields": [],
    "asset": false,
    "actors": {
      "follow": "user",
      "unfollow": "user",
      "block": "user",
      "unblock": "user"
    },
    "reads": [
      "following",
      "followers",
      "blocked"
    ],
    "hash": "774b641dbe7a782d364332a68c7b676c0ebe509188ad9565602c9399bd2fcb3c"
  },
  "forum": {
    "section": "social",
    "description": "Open a public question, append answers and let the question author select a single answer. Accepted questions close to further replies.",
    "fields": [],
    "asset": false,
    "actors": {
      "ask": "user",
      "reply": "user",
      "accept": "user"
    },
    "reads": [
      "question",
      "answer",
      "accepted",
      "replies"
    ],
    "hash": "9ff1c212d10350b2364a4606fafcef881c06020de1c93cc8d5167cd7c0c2d413"
  },
  "forwarding": {
    "section": "finance",
    "description": "A merchant collects payments under unique per-payer order references. The current payout recipient can nominate a successor who must accept before funds redirect.",
    "fields": [
      "beneficiary"
    ],
    "asset": true,
    "actors": {
      "pay": "payer"
    },
    "reads": [
      "balance",
      "recipient",
      "paid"
    ],
    "hash": "b9713b2797410501ef2d2d8f00c62b3910de154bf1020b23141f8de0053daa1e"
  },
  "fusion": {
    "section": "collectibles",
    "description": "Distribute base items. Players consume two items of equal tier to craft one higher-tier item, or salvage it back to one lower-tier item.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "craft": "player",
      "salvage": "player"
    },
    "reads": [
      "balance"
    ],
    "hash": "3a384e8d187957c3b8e47c50d5e5e990e8324a74ef5cb50d7bec540431b9c6eb"
  },
  "goalvault": {
    "section": "wallets",
    "description": "Contributions unlock one complete withdrawal to the owner each time the savings goal is reached.",
    "fields": [
      "goal"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "missing"
    ],
    "hash": "f59a905e53e631a131309a0cf632bcf86d6947646e9b50c1c2688717d24c4768"
  },
  "gradebook": {
    "section": "education",
    "description": "Publish public scores from 0 to 100 for numbered assignments. Scores are immutable. The integer average becomes available when all assignments are graded.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "score",
      "graded",
      "average"
    ],
    "hash": "47a0a3b5258a06a98ebcf929d4b17c2246bae8dc1c63c0e7659c10910d6cd311"
  },
  "groupbuy": {
    "section": "finance",
    "description": "Customers reserve a fixed-price unit each. The merchant receives the pool immediately at full capacity. An incomplete order can be refunded at expiry. Delivery remains external.",
    "fields": [
      "amount",
      "capacity",
      "duration"
    ],
    "asset": true,
    "actors": {
      "reserve": "buyer",
      "refund": "buyer"
    },
    "reads": [
      "balance",
      "quantity",
      "expires",
      "complete",
      "reserved"
    ],
    "hash": "3d1d83436e6a39463837bcd16b31c75754d3f9819e75289c3a9cd07ccf2cc7a0"
  },
  "groupentry": {
    "section": "events",
    "description": "Allocate group admission quotas and account for admission and released places.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "free",
      "admitted",
      "remaining"
    ],
    "hash": "02f633a9eb24230eacef492bd56c62f841cf3cdbd5cbd1380f482c5e9c368c43"
  },
  "guardian": {
    "section": "wallets",
    "description": "A guardian can suspend spending once per owner authorization. The owner can rearm after the suspension ends.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "frozen",
      "armed"
    ],
    "hash": "1f8e0ce2d411950b7f02f18a42386fc70ee836b58255cf689b2844e280eb9844"
  },
  "guestbook": {
    "section": "social",
    "description": "Submit one guest entry per address. The host can accept it into a permanent numbered guestbook or decline so the author can try again. All submissions are public.",
    "fields": [],
    "asset": false,
    "actors": {
      "write": "user",
      "withdraw": "user"
    },
    "reads": [
      "published",
      "author",
      "entries",
      "pending"
    ],
    "hash": "dc3b0b15985f81526d98cafd3789dbee936232bf3b43148ac0d031e654be9c62"
  },
  "handover": {
    "section": "security",
    "description": "Two-step control transfer. The nominated operator must accept before the nomination expires.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "controller",
      "nominated"
    ],
    "hash": "19068db268bc09ec11769c977bb4718a16d1729a8e6b9faaa0d407a8a4816a43"
  },
  "heartbeat": {
    "section": "infrastructure",
    "description": "An operator reports liveness. Anyone may record one outage per missed heartbeat window.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "alive",
      "outages"
    ],
    "hash": "b726e7905201c562274e4de037f350d997eb927f27d9bdd7d30e039eaac7ab40"
  },
  "helpdesk": {
    "section": "business",
    "description": "Accept public tickets with operator responses and response deadlines.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": false,
    "actors": {
      "file": "user"
    },
    "reads": [
      "file",
      "ticket",
      "response",
      "deadline_at",
      "late"
    ],
    "hash": "a2435c0e7de03b02d1c983e98ade877050197df52f1abc07143d435ef5b9dbbc"
  },
  "inheritance": {
    "section": "wallets",
    "description": "The owner renews an inactivity deadline by checking in. At expiry only the named heir can withdraw.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "deadline"
    ],
    "hash": "45e7a138d6e27d5ac4114658a7f1f3d0680b76d0659abca9931ca323b5cc2f0e"
  },
  "inspection": {
    "section": "manufacturing",
    "description": "The issuer fixes an acceptance threshold before inspection begins. An independent inspector records unique sample IDs. The batch passes only after the full sample count.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "passed",
      "faults",
      "inspected",
      "tested",
      "outcome"
    ],
    "hash": "f79e590f6215770c1cd25a64b5d81fe87181d9a9794e462b3455dc17b520676f"
  },
  "inspectionpay": {
    "section": "finance",
    "description": "A buyer prepays a seller for an inspection period. The buyer can return the payment during that window. Approval or expiry pays the seller.",
    "fields": [
      "seller",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "deadline",
      "closed"
    ],
    "hash": "b39413f78b176056d5dbea0f31066473836273f7d54c25c6927b7f8824464928"
  },
  "installment": {
    "section": "wallets",
    "description": "A fixed prepaid grant is released in equal installments after each period. The last installment absorbs rounding.",
    "fields": [
      "beneficiary",
      "amount",
      "capacity",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "available",
      "paid"
    ],
    "hash": "ce53f8f722e693f64f956bcadb4ef0d10da6df8c0ccfb10dd35217b5b076f815"
  },
  "journal": {
    "section": "infrastructure",
    "description": "The operator appends immutable public entries and can permanently seal the log.",
    "fields": [],
    "asset": false,
    "actors": {},
    "reads": [
      "entry",
      "size",
      "sealed"
    ],
    "hash": "e9822d87aa6ca4e4f46e4225ae8d8a7bb588827557c0a5a41a436e6327724f3e"
  },
  "leaderboard": {
    "section": "gaming",
    "description": "A referee submits personal bests until a season closes. The first player to achieve the highest score wins.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "best",
      "leader",
      "highscore",
      "closes"
    ],
    "hash": "1073afd0fb7ee456fd26898e8b15e5dd36518a554a38c71bc4cd3087e1e10f22"
  },
  "lease": {
    "section": "infrastructure",
    "description": "A caller holds a resource for a bounded interval. A monotonically increasing ticket prevents stale releases.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {
      "acquire": "user",
      "release": "user"
    },
    "reads": [
      "active",
      "ticket"
    ],
    "hash": "a1e75074d29b7de22cfededbaf0cae8263c326b5b0505d5f6c0858809324c069"
  },
  "leavebank": {
    "section": "employment",
    "description": "A manager credits leave days. A worker requests days and a manager settles the reservation by confirming or restoring days.",
    "fields": [],
    "asset": false,
    "actors": {
      "request": "user",
      "cancel": "user"
    },
    "reads": [
      "available",
      "pending"
    ],
    "hash": "e21ef281abf52e3f6f33f8cee1e14e148a061f30635f76bf3421600200be4a0a"
  },
  "legalhold": {
    "section": "business",
    "description": "Prevent document retirement while any legal hold remains active.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "holds",
      "held",
      "retired"
    ],
    "hash": "89d3657b42ce4a62ff222f562a4fbab1e7fa5805c205da6d1b91082f9caf8f70"
  },
  "limitbook": {
    "section": "markets",
    "description": "An issuer creates a capped supply of integer units. A seller can list units at a fixed price and another account can atomically fill part of that listing.",
    "fields": [
      "capacity"
    ],
    "asset": true,
    "actors": {
      "list_units": "user",
      "cancel": "user",
      "fill": "user"
    },
    "reads": [
      "units",
      "listed",
      "price"
    ],
    "hash": "efec1843cde414ecb3d458c74b4e5632002ab794d17a8dc3e0cba09d842353f0"
  },
  "liquiditypool": {
    "section": "liquidity",
    "description": "A two-asset constant-product AMM with immutable fees of at most 100 basis points. Deposits cap both spends and protect minimum LP shares; swaps and proportional withdrawals protect minimum outputs. Seven-decimal shares round down, deposit spends round up, swap fees round up, and 0.0001000 shares remain permanently locked. Each amount and reserve is bounded to 1e19 raw units. Unsolicited transfers remain unallocated surplus; there is no administrator withdrawal.",
    "fields": [
      "quote",
      "fee"
    ],
    "asset": true,
    "actors": {
      "deposit": "holder",
      "swap": "holder",
      "withdraw": "holder",
      "balance": "holder"
    },
    "reads": [
      "asset",
      "quote_asset",
      "reserve",
      "quote_reserve",
      "supply",
      "balance",
      "fee"
    ],
    "hash": "9594324f5ae40b5236f025f55e2c72c537a4e0732719605e69aee013cbd30763"
  },
  "loyalty": {
    "section": "tokens",
    "description": "A merchant records purchases once. Each threshold of accumulated stamps can be exchanged for a recorded reward.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "redeem": "user"
    },
    "reads": [
      "stamps",
      "rewards"
    ],
    "hash": "ae4291bfbd96d50005219ff9d5fc1c5cad438b01229d3aa57709af86f04b4b1f"
  },
  "maintenance": {
    "section": "manufacturing",
    "description": "A technician logs service intervals. A machine operator records run hours up to the maintenance limit. A service record must provide the latest meter reading.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "hours",
      "intervalleft",
      "services",
      "record"
    ],
    "hash": "382aaaadc9dede322c4931f1ba8b42716c70fa1579c75799bcbbe65d2d13010c"
  },
  "mandate": {
    "section": "business",
    "description": "Delegate a bounded number of actions under a specified scope.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "scope",
      "remaining",
      "recorded",
      "revoked"
    ],
    "hash": "b8545550eb35ec91d89096cbe0a02437a552c967342dac1ad9902545697bdf2e"
  },
  "manifest": {
    "section": "logistics",
    "description": "A shipper seals a list of distinct freight references. Only the consignee can reconcile unloaded references. Completion requires every listed item.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "loaded",
      "unloaded",
      "sealed",
      "complete",
      "status"
    ],
    "hash": "ab4a36df4f2439000c46f40dbfdfff143432c210816e9694e208bb8cb8c0af5f"
  },
  "matched": {
    "section": "wallets",
    "description": "The sponsor prepays a matching pool. Each donation pays twice its value to the beneficiary before expiry. Unmatched funds return to the sponsor on request after expiry.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {
      "donate": "donor"
    },
    "reads": [
      "balance",
      "deadline",
      "matched"
    ],
    "hash": "0b9d576912a68abd0e52c0f2598069acb250daa68fcd4e4ebf732a72fa393737"
  },
  "mediation": {
    "section": "finance",
    "description": "Buyer and seller can settle by release or refund. Either may escalate to the named beneficiary as mediator before expiry. An unresolved case refunds the buyer at expiry.",
    "fields": [
      "seller",
      "beneficiary",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "escalate": "party"
    },
    "reads": [
      "balance",
      "deadline",
      "disputed",
      "closed"
    ],
    "hash": "be987c83cc743b98816c47cdb720784af3046e9033dfcf1b0ec4e41d7341fcbd"
  },
  "mentorship": {
    "section": "education",
    "description": "Learners request one mentor at a time. Mentors accept up to capacity each. Either party can terminate an active match.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "request": "student",
      "accept": "user",
      "withdraw": "student",
      "dismiss": "user"
    },
    "reads": [
      "mentor",
      "active_match",
      "available"
    ],
    "hash": "d2a93e12e237244644f29e69e2e0eaf1a69e21d03c93d9902e2ff425179b8e75"
  },
  "metered": {
    "section": "wallets",
    "description": "The payer authorizes prepaid units at a fixed price. The provider collects against an increasing cumulative meter reading up to the authorized unit count.",
    "fields": [
      "beneficiary",
      "amount"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "consumed",
      "authorized"
    ],
    "hash": "6b497d5de8a1428f1700be05c52ce786e07d6180407906f289fb30bf3ea289f3"
  },
  "mileage": {
    "section": "rentals",
    "description": "A renter accepts an opening odometer reading and reports a closing reading. The owner confirms the exact report to finalize distance and excess mileage.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "opening",
      "closing",
      "distance",
      "excess",
      "finalized"
    ],
    "hash": "bd6a46e5d0e1df50f77319e6aee220387659f4972ef168c1b878e7ca143bc76d"
  },
  "milestones": {
    "section": "finance",
    "description": "A client locks equal payments for several milestones. The contractor submits each in sequence. The client may accept, reject for rework or refund unfinished work at expiry.",
    "fields": [
      "seller",
      "amount",
      "capacity",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "approved",
      "pending",
      "expires",
      "closed"
    ],
    "hash": "9ed4468e3b3c9efd2d3d734ef8e1187c26497435c9b4c844f6ea8725287f125b"
  },
  "moderation": {
    "section": "social",
    "description": "Each address can flag a public reference once. A threshold hides it until a moderator issues a binding decision.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "flag": "user"
    },
    "reads": [
      "reports",
      "hidden",
      "decided"
    ],
    "hash": "d3b9a647bebcf23a260f8f53776d4703393f1e37aea541311a99814422e105d4"
  },
  "motion": {
    "section": "governance",
    "description": "Anyone except the chair may propose a motion. A separate seconder is required before the chair can publish a decision. States are proposed, seconded, adopted, rejected (1–4).",
    "fields": [],
    "asset": false,
    "actors": {
      "propose": "user",
      "support": "user"
    },
    "reads": [
      "status",
      "reference",
      "sponsor"
    ],
    "hash": "80bb1d146face9ac56f34785f02bddd1dea823238430fe063656490a90b3fe65"
  },
  "netting": {
    "section": "finance",
    "description": "Two parties record reciprocal liabilities against prepaid collateral. At expiry each withdraws its unused collateral plus its counterparty’s obligations.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {
      "post": "user",
      "commit": "user",
      "settle": "user"
    },
    "reads": [
      "balance",
      "expires",
      "collateral",
      "committed",
      "due",
      "withdrawn"
    ],
    "hash": "7477967fe67785a20d09b189418ba82596c7b734407dd984d37c088cd1839303"
  },
  "newsroom": {
    "section": "social",
    "description": "Publish reports with a public revision history. The publisher can append corrections against an exact previous revision or permanently retract a report.",
    "fields": [],
    "asset": false,
    "actors": {},
    "reads": [
      "revision",
      "edition",
      "retracted"
    ],
    "hash": "8336eae73b258c5b6208cace283b083973571ceb5dc5f285a6086a2f666aec63"
  },
  "officehours": {
    "section": "education",
    "description": "Book one numbered appointment per address before the booking deadline. Students may change slots and the instructor can mark completed appointments once bookings close.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "book": "student",
      "cancel": "student"
    },
    "reads": [
      "reserved",
      "appointment",
      "attended",
      "closes"
    ],
    "hash": "e9b697a790e67f1137d9e6df6600800fa51c89c6e4f720a35f75daafc1be3b85"
  },
  "payroll": {
    "section": "finance",
    "description": "An employer irrevocably funds individual payslips with one payroll number per employee. Employees withdraw their accumulated credit.",
    "fields": [],
    "asset": true,
    "actors": {
      "collect": "employee"
    },
    "reads": [
      "balance",
      "owed",
      "slip"
    ],
    "hash": "c92ed86c066239744d8afc1d5a7bd990d2f084f26b9192c6f448ccb8750d2e99"
  },
  "petition": {
    "section": "governance",
    "description": "Publish a single immutable petition reference. Supporters can withdraw until the signature target is met, which seals the petition.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "sign": "user",
      "unsign": "user"
    },
    "reads": [
      "reference",
      "signatures",
      "reached",
      "signed"
    ],
    "hash": "b9e69ba45654792c192ecad6ac12f9e4fcc9ca53a2aff6061e2b3e2b76a42509"
  },
  "plusone": {
    "section": "events",
    "description": "Allow an invited attendee to nominate one companion before admission.",
    "fields": [],
    "asset": false,
    "actors": {
      "nominate": "user",
      "clear": "user"
    },
    "reads": [
      "invited",
      "admitted",
      "companion"
    ],
    "hash": "4a10600f611d8d8f51ea795c2026057ca6152cd308a4c5f5974b2a97f7f0c59b"
  },
  "preorder": {
    "section": "markets",
    "description": "Buyers reserve a fixed-price product before launch. The seller can confirm fulfillment once to collect or each buyer may cancel before confirmation. An expired order book cannot be confirmed.",
    "fields": [
      "amount",
      "capacity",
      "duration"
    ],
    "asset": true,
    "actors": {
      "reserve": "user",
      "cancel": "user"
    },
    "reads": [
      "orders",
      "confirmed",
      "balance"
    ],
    "hash": "1f650757283d092368ba3fe18bdf2fe182ce777a282af8912fc5158c5db7c72f"
  },
  "prerequisite": {
    "section": "education",
    "description": "Define an immutable course hierarchy. Each course requires one earlier course or zero for a root. The registrar awards completion only when the prerequisite is met.",
    "fields": [],
    "asset": false,
    "actors": {},
    "reads": [
      "required",
      "completed",
      "eligible"
    ],
    "hash": "2ae336bf83b74344974fe394022e214c960acee8814c8de21be62e083773479f"
  },
  "procurement": {
    "section": "logistics",
    "description": "Public supplier quotes in whole units against a ceiling and closing time. Suppliers can undercut the current best quote. The lowest bidder wins at close. Settlement is external.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "quote": "bidder"
    },
    "reads": [
      "price",
      "supplier",
      "closes",
      "awarded"
    ],
    "hash": "7bd03e17a5381a03b475893e3c891f2c94eeb340a935fc1840536d725083abf9"
  },
  "production": {
    "section": "manufacturing",
    "description": "Report processed and usable units to an independent reviewer. Accepted batches debit raw stock and record finished output and waste. Rejected batches can be resubmitted.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "unprocessed",
      "proposed",
      "approved",
      "waste",
      "pending"
    ],
    "hash": "c5b3505923620ff889c84155a28896911033bf1c0902cfe82a9ad2364a636adf"
  },
  "quest": {
    "section": "gaming",
    "description": "An organizer attests unique objectives in any order per player. A player can claim completion once after all objectives are met.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "claim": "player"
    },
    "reads": [
      "completed",
      "progress",
      "claimed"
    ],
    "hash": "6e74f6cb15cc34f3400d98c1cae2a25140d0e6d9446e6cb6b9a854d6fdfa4b41"
  },
  "quorum": {
    "section": "governance",
    "description": "Track live meeting quorum across sessions. The chair opens and closes sessions and each participant checks in or out once at a time.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "enter": "user",
      "leave": "user"
    },
    "reads": [
      "session",
      "present",
      "count_here",
      "met"
    ],
    "hash": "6d5385899361da98ef3c25bd8f8be78185a6fd575954fce8ff6d8b25b00d1689"
  },
  "quota": {
    "section": "security",
    "description": "An administrator meters consumption per address in fixed time windows. Unused credits expire.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "left"
    ],
    "hash": "ea2ca70dd95b9b909f3110cc96a0570d4d14bd965bf332879f365c0aec860d60"
  },
  "railpass": {
    "section": "logistics",
    "description": "Assign one trip per rider between stops 1 through 17. Every traversed segment consumes capacity. Closing the train locks all trips.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "book": "rider",
      "cancel": "rider"
    },
    "reads": [
      "seats",
      "booked",
      "closed"
    ],
    "hash": "d6541e5de2352dd8571eb47d3263cef9b87c31f935691d9b1493e8484dd6e3c0"
  },
  "ratings": {
    "section": "social",
    "description": "The merchant issues one rating entitlement per reviewer per item. Reviewers can edit their own 1–5 star score without increasing the review count.",
    "fields": [],
    "asset": false,
    "actors": {
      "rate": "user"
    },
    "reads": [
      "score",
      "reviews",
      "average"
    ],
    "hash": "9935a57e2b70f151240bca7df3a03b34d058b403e8c228b9ac3a5010ff143243"
  },
  "rebate": {
    "section": "finance",
    "description": "A merchant rebates a fixed amount to each buyer on the first payment reaching the cumulative purchase threshold. The triggering payment must cover the rebate.",
    "fields": [
      "amount",
      "goal"
    ],
    "asset": true,
    "actors": {
      "pay": "buyer"
    },
    "reads": [
      "balance",
      "spent",
      "rewarded"
    ],
    "hash": "752c103841aec739ac51ed8c7a3562fbc97d47d2b9bb878726d8d87ea1ec0381"
  },
  "recall": {
    "section": "logistics",
    "description": "Publish an irreversible lot recall and track signed return acknowledgements against its original quantity.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "acknowledge": "user"
    },
    "reads": [
      "remaining",
      "recalled",
      "reason",
      "returned",
      "reserved"
    ],
    "hash": "03e0a712c8006a666cc0768f24fe3fc42f4feef16b70af1e9ddcffd2315b6665"
  },
  "receipt": {
    "section": "logistics",
    "description": "Issue transferable claims on a fixed warehouse lot. Holders can request partial delivery and reclaim pending units before the warehouse confirms delivery.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "request": "holder",
      "transfer": "holder",
      "cancel": "holder"
    },
    "reads": [
      "balance",
      "pending",
      "released",
      "unissued",
      "ticket"
    ],
    "hash": "ab111e4df912ff1a5051063ad56d9f50ad3d9028b4e6c1326bdddfa786cfc937"
  },
  "recording": {
    "section": "events",
    "description": "Require speaker consent for each version of a recording before publication.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "version",
      "reference",
      "approved",
      "released"
    ],
    "hash": "7628b6d65681d9f8ec633c6fdccf5d3d075cef71c842c0101cd2629390932b90"
  },
  "recusal": {
    "section": "business",
    "description": "Assign reviewers to matters and track recusals and submitted opinions.",
    "fields": [],
    "asset": false,
    "actors": {
      "recuse": "user",
      "submit": "user"
    },
    "reads": [
      "status",
      "received",
      "opinion"
    ],
    "hash": "2d3449aad681ee687ef416449b7f9cee8d2f6fa0dcaa3342d9e7f14dbdcf217a"
  },
  "redemption": {
    "section": "security",
    "description": "An issuer assigns single-use public voucher serials to recipients. Revoked or spent serials cannot be reissued.",
    "fields": [],
    "asset": false,
    "actors": {
      "redeem": "user"
    },
    "reads": [
      "status"
    ],
    "hash": "aa163d63ca0399fa9dca398e2e3b9858e7c22d5ae3a8a155f029ee51775575d6"
  },
  "referendum": {
    "section": "governance",
    "description": "The organizer enrolls voters until the first vote freezes the roll. After the deadline, passage requires quorum (capacity) and a strict majority.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "vote": "voter"
    },
    "reads": [
      "yes",
      "no",
      "eligible",
      "passed",
      "closes"
    ],
    "hash": "92add34c7b994bb380ed8a0de27f1e44480eb5291b6bbd1b781e24bff6ccc519"
  },
  "reimbursement": {
    "section": "finance",
    "description": "The employee files numbered claims below a per-claim cap. An employer approval pays the employee atomically. Rejected or settled identifiers cannot be reused.",
    "fields": [
      "beneficiary",
      "amount"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "status",
      "cost"
    ],
    "hash": "10e19c5d325800b21eda34edb6b178c55525bfee382f8ab3e98b4a53da4f5ee1"
  },
  "rental": {
    "section": "collectibles",
    "description": "Temporarily assign use rights to a single digital item. Title cannot transfer during the rental and the borrower may release early.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "title",
      "active",
      "expires",
      "user"
    ],
    "hash": "c09d9a2ba8f8efb236c48096469ebfdbbc946654dc530a6b97771e1bc13f1c5a"
  },
  "reservation": {
    "section": "inventory",
    "description": "Hold numbered slots for a fixed duration. The owner can confirm only the designated active customer. Unconfirmed slots automatically reopen.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "hold": "user",
      "cancel": "user"
    },
    "reads": [
      "available",
      "confirmed",
      "expires",
      "holder"
    ],
    "hash": "e206f89b6c90529604d902bffa600becff1987c5312f926c4ca61efb8cb26c6f"
  },
  "reservevault": {
    "section": "wallets",
    "description": "A fixed emergency reserve is protected until maturity. The owner can spend the excess immediately.",
    "fields": [
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "maturity",
      "available"
    ],
    "hash": "c1274b96a097fc75f8164fd6a0805c8ec4c3595170545403f15413735653ba60"
  },
  "rewardpool": {
    "section": "finance",
    "description": "A sponsor funds a fixed reward per eligible address. One claim per address is allowed before expiry. Unused credit can be recovered after expiry.",
    "fields": [
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {
      "claim": "user"
    },
    "reads": [
      "balance",
      "eligible",
      "claimed",
      "expires"
    ],
    "hash": "d50b77d4344dcf6b381da83779d0d013eb1b2d3cb74f2904d7eeea4d71a9a5ef"
  },
  "roomplan": {
    "section": "events",
    "description": "Assign presenters to rooms and time slots, with relocation and cancellation.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "occupied",
      "presenter",
      "room"
    ],
    "hash": "d161de0dd942e6d0fa037c594b9c2ce1a6a3d300ef7a13cb81bf7f6f6645ef17"
  },
  "rota": {
    "section": "community",
    "description": "Fill an ordered roster with distinct addresses. Only the current participant can hand the turn to the next person in rotation.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "finish": "user"
    },
    "reads": [
      "current",
      "turn",
      "completed"
    ],
    "hash": "84192a04c236e0b375ed007fdb9332a70e9012a62bf3b515261c2cfea96b1395"
  },
  "roundup": {
    "section": "finance",
    "description": "A buyer pays a merchant and sends the difference to the next configured price multiple to a designated savings address. The buyer sets the maximum total.",
    "fields": [
      "amount",
      "beneficiary"
    ],
    "asset": true,
    "actors": {
      "pay": "user"
    },
    "reads": [
      "saved",
      "spent"
    ],
    "hash": "b5eac54e67ebce3b8ba2f0c6105f5a90c5ce75881d589e896128459083860363"
  },
  "routing": {
    "section": "infrastructure",
    "description": "The operator cycles through a fixed set of distinct destinations to assign jobs in round-robin order.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "cursor",
      "destination"
    ],
    "hash": "fdd4297889cae66e2d8c977f2cdfb4b2f9f49c145e4c89a794c97a069358e142"
  },
  "royalty": {
    "section": "finance",
    "description": "A creator earns a fixed royalty on each paid resale of a single ownership record. The current owner posts or cancels a listing.",
    "fields": [
      "amount"
    ],
    "asset": true,
    "actors": {
      "buy": "buyer"
    },
    "reads": [
      "balance",
      "holder",
      "price",
      "sales"
    ],
    "hash": "98506ea917c85334ca4bcac369a8c959d587379b2d760d1ea762b526d436635c"
  },
  "safelist": {
    "section": "wallets",
    "description": "New payees must wait through the security delay. Removal is immediate and re-adding starts a fresh delay.",
    "fields": [
      "duration"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "allowed"
    ],
    "hash": "138c1d73506f6b78a3ea48f4cf1de8448b3970d3f9825b9731fd25e672fc5084"
  },
  "salary": {
    "section": "finance",
    "description": "An employer prepays a linear salary stream. Cancellation refunds unearned wages while leaving accrued wages available to the employee.",
    "fields": [
      "beneficiary",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "earned",
      "available",
      "paid",
      "stopped"
    ],
    "hash": "0550736a201810963bb96dd522b9e0091a70e64d597b3b48b1cee2f73870f4d7"
  },
  "savingsclub": {
    "section": "finance",
    "description": "The owner admits members. Equal stakes are released to the chosen beneficiary only after all seats fill and every member votes yes. Otherwise each member can recover their stake at expiry.",
    "fields": [
      "beneficiary",
      "amount",
      "capacity",
      "duration"
    ],
    "asset": true,
    "actors": {
      "join": "user",
      "approve": "user",
      "refund": "user"
    },
    "reads": [
      "balance",
      "members",
      "approvals",
      "expires",
      "released"
    ],
    "hash": "764b69e423c5f3b20d6935a1e87a5b2e7e2f7a63889d039693540a589aa5f42d"
  },
  "scholarship": {
    "section": "education",
    "description": "Record public scholarship applications with a deadline and a limited number of offers. Applicants can decline to return a seat. This records awards only and transfers no funds.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "apply": "student",
      "respond": "student"
    },
    "reads": [
      "status",
      "reference",
      "remaining",
      "closes"
    ],
    "hash": "48dd28bdf1b5643e6dc6ce1b3ac1096426f063b91d13df8108fcff6612828641"
  },
  "seasonpass": {
    "section": "events",
    "description": "Issue transferable season tickets with one admission per fixture.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "holder",
      "used",
      "entered"
    ],
    "hash": "1f1422efb0f7af5d8e97d4da9461a93a5d5f7ccc3a9abf6ec425777e63825254"
  },
  "seating": {
    "section": "events",
    "description": "Assign numbered seats and require both holders to consent to swaps.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "offer": "user",
      "cancel": "user",
      "accept": "user"
    },
    "reads": [
      "seat",
      "holder",
      "frozen"
    ],
    "hash": "549c624aff123ab34775f605e7ab33327db228a7fd80529d85dcb022c5601c2a"
  },
  "securedloan": {
    "section": "lending",
    "description": "A lender funds a fixed-term loan to a named borrower against an exact amount of a different Stellar asset (quote). Amount is principal, goal is collateral, interest is fixed interest in basis points (0–10000, rounded down to one stroop), and duration is both the offer window and the term from borrowing. Repayment into custody returns collateral; the lender collects repayment separately. After the deadline the lender may seize unpaid collateral. Expired unused offers can be cancelled. Asset issuers and parties at the classic maximum balance are excluded. Collateral terms are contractual, with no oracle or market-value liquidation.",
    "fields": [
      "beneficiary",
      "quote",
      "amount",
      "goal",
      "interest",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "owner",
      "asset",
      "borrower",
      "collateral_asset",
      "principal",
      "collateral",
      "repayment",
      "interest_bps",
      "status",
      "expires",
      "due",
      "balance",
      "collateral_balance",
      "collected",
      "collectable"
    ],
    "hash": "34580452a5a82f837ac6322aa1e605194fabd5d3c6ced2350f3444dc04b55f42"
  },
  "shifts": {
    "section": "employment",
    "description": "An employer opens named shifts with limited seats. Workers can leave before the shift roster is locked.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "join_shift": "user",
      "leave": "user"
    },
    "reads": [
      "filled",
      "booked"
    ],
    "hash": "8f6aae3550354c8d74966673fea093c5f0840edc94e0a670d00a2d9d649dd79c"
  },
  "shipment": {
    "section": "logistics",
    "description": "Create waybills with a carrier and recipient. The carrier accepts custody before the recipient confirms delivery.",
    "fields": [],
    "asset": false,
    "actors": {},
    "reads": [
      "status",
      "carrier",
      "recipient"
    ],
    "hash": "829a1da767cdc6089da3fe7467c118c0e8deb61e958c8794d7291c692b73186e"
  },
  "showcase": {
    "section": "collectibles",
    "description": "Artists submit a public reference for curation. Publish only the exact submission reviewed. Either party can take it down.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "submit": "artist",
      "withdraw": "artist"
    },
    "reads": [
      "featured",
      "reference",
      "exhibits"
    ],
    "hash": "25ad4680934c0e7356fdd85814618fe9dc0df1dbe77113a633df1d78faa18148"
  },
  "sinkingfund": {
    "section": "finance",
    "description": "The owner partitions a long-term savings balance into individual two-party projects. Both the owner and the beneficiary have separate steps before the beneficiary receives the money.",
    "fields": [
      "beneficiary"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "allocated",
      "approved"
    ],
    "hash": "feceacb0379c131f9e315050f5578199e4ed53465a0a151a102963ce81f7289b"
  },
  "speakerqueue": {
    "section": "events",
    "description": "Accept audience questions, collect endorsements and select one speaker at a time.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "ask": "user",
      "endorse": "user"
    },
    "reads": [
      "question",
      "speaker",
      "votes",
      "answered",
      "current"
    ],
    "hash": "bcaa240e3604dc131ac163025cf3bfb50754e961e5785a911ce41262364ed113"
  },
  "sponsorship": {
    "section": "finance",
    "description": "A sponsor funds a service allowance. Only the beneficiary can authorize numbered payments to the specified provider. Unspent credit returns to the sponsor after expiry.",
    "fields": [
      "seller",
      "beneficiary",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "expires",
      "payment"
    ],
    "hash": "7e0908f31753bb4bb0384758b59232edb1b8ba80093da7271992c3a8989fc22d"
  },
  "stagecue": {
    "section": "events",
    "description": "Queue performers and record sequential performance start and end times.",
    "fields": [],
    "asset": false,
    "actors": {},
    "reads": [
      "current",
      "performer",
      "status",
      "started",
      "ended"
    ],
    "hash": "4365f4cd45aa2860616d10b5b79cf3b2d15e7c3a29687f7bf5b2d9251220464c"
  },
  "stamina": {
    "section": "gaming",
    "description": "Give each enrolled player a capped energy meter. Spending starts recharge at one unit per duration without losing partial progress.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "spend": "player"
    },
    "reads": [
      "energy"
    ],
    "hash": "0fc89031e56098466c643602592d7091b1bed00395cd90afdad7b65a35cf5eae"
  },
  "stockroom": {
    "section": "inventory",
    "description": "Record stock by SKU and bin. A delegated operator can move units between bins. Only the owner adjusts arrivals and departures.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "quantity",
      "total"
    ],
    "hash": "4de009e7db595a71f4dc382e189d28fc869cb62bd4404b867297d330057811b2"
  },
  "subscription": {
    "section": "wallets",
    "description": "A subscriber prepays renewals. The provider may collect once when the current term ends. Cancellation returns unused credit and preserves already paid access.",
    "fields": [
      "beneficiary",
      "amount",
      "duration"
    ],
    "asset": true,
    "actors": {},
    "reads": [
      "balance",
      "active",
      "expires",
      "canceled"
    ],
    "hash": "14362dec0e1e8daa5d0ff8b45928b1048673f5cec350c8fd54cb99a6750a4efa"
  },
  "sweep": {
    "section": "wallets",
    "description": "Any caller can forward excess funds to a fixed beneficiary. The owner can withdraw only the retained float.",
    "fields": [
      "beneficiary",
      "amount"
    ],
    "asset": true,
    "actors": {
      "deposit": "from"
    },
    "reads": [
      "balance",
      "excess"
    ],
    "hash": "d360dfeb23b6bc18e8e8c2fdf129d7f00d0257d7897be29f3eead61fdcf4e671"
  },
  "syllabus": {
    "section": "education",
    "description": "Publish lessons in sequence. Learners submit one public work reference at a time. Instructor acceptance unlocks the next lesson, rejection allows resubmission.",
    "fields": [
      "capacity"
    ],
    "asset": false,
    "actors": {
      "submit": "user"
    },
    "reads": [
      "lesson",
      "progress",
      "submission"
    ],
    "hash": "568b1a0d121ce7a167ff7504b068f8912c243231b38010a049e241d136b4f796"
  },
  "timebank": {
    "section": "finance",
    "description": "Every deposit receives an independent maturity and receipt number. The receipt owner can assign a pending deposit to a new recipient or redeem it at maturity.",
    "fields": [
      "duration"
    ],
    "asset": true,
    "actors": {
      "open": "from"
    },
    "reads": [
      "balance",
      "holder",
      "value",
      "maturity"
    ],
    "hash": "cb1af12f961ad121f7400bd4756b0b1e070b6f8486c98ded328748f0868cf001"
  },
  "timedgate": {
    "section": "events",
    "description": "Admit invited guests during an operator controlled time window.",
    "fields": [
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "closes",
      "active",
      "arrived",
      "checkin"
    ],
    "hash": "8cce5d56b2b42d5512c1c4e26eb4ad6d81db23354030e3e0296eb1fb32ecdbc2"
  },
  "timesheet": {
    "section": "employment",
    "description": "An employee submits minutes by date reference. The manager approves or rejects each entry once. Rejected minutes can be corrected.",
    "fields": [],
    "asset": false,
    "actors": {
      "submit": "user"
    },
    "reads": [
      "approved",
      "status",
      "minutes"
    ],
    "hash": "7069763be11e1cb9566e63210b87c6be47f708bbe73b4efe615edd4d19c3cd71"
  },
  "tipping": {
    "section": "finance",
    "description": "The creator sets a minimum tip. Each tip is paid immediately to a chosen creator account and the highest single tip determines the public leader.",
    "fields": [
      "amount"
    ],
    "asset": true,
    "actors": {
      "tip": "payer"
    },
    "reads": [
      "balance",
      "leader",
      "best",
      "tipped"
    ],
    "hash": "4b723e25655bf40dfb134eaa9a3bf7f3da2557ebba6a2c36a80ee7f9a471ebeb"
  },
  "vaultshares": {
    "section": "wallets",
    "description": "Each deposit mints transferable internal shares backed one for one by XLM. Holders redeem by burning their own shares.",
    "fields": [],
    "asset": true,
    "actors": {
      "mint": "holder",
      "transfer": "holder",
      "redeem": "holder"
    },
    "reads": [
      "balance",
      "shares",
      "supply"
    ],
    "hash": "cc46569ada2462444f39f016de05b1a821a499da71a7512658c7caffd462c143"
  },
  "veto": {
    "section": "governance",
    "description": "Publish one resolution with a cooling-off period. The designated beneficiary can veto it before it automatically takes effect.",
    "fields": [
      "beneficiary",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "effective",
      "blocked",
      "expires",
      "reference"
    ],
    "hash": "0a801cc9e5c539846393bb49529c09781db505ce5c2afb5e0d5e7926e638f52f"
  },
  "voucherbook": {
    "section": "tokens",
    "description": "An issuer creates prepaid service units. Only the holder can authorize a redemption against an unused receipt.",
    "fields": [],
    "asset": false,
    "actors": {
      "spend": "user"
    },
    "reads": [
      "balance",
      "redeemed"
    ],
    "hash": "58c58b94ec5247f4552ba2d3728b3dfab8145c8dc36ed1d457cb2ea6a4103d6b"
  },
  "waitlist": {
    "section": "community",
    "description": "Join a first-in first-out queue. The organizer serves the oldest entry and cannot skip anyone. A served user can rejoin.",
    "fields": [],
    "asset": false,
    "actors": {
      "enqueue": "user"
    },
    "reads": [
      "front",
      "waiting",
      "queued"
    ],
    "hash": "75eb3589acf2805300fc5a102f13019f5cafcc5874a72bb60bf16565b4b0d13c"
  },
  "warranty": {
    "section": "manufacturing",
    "description": "Register covered serials per holder with a repair allowance and deadline. Holders open claims during coverage. Accepted claims consume one repair and claims filed before expiry remain reviewable.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "expires",
      "remaining",
      "pending",
      "covered",
      "reference"
    ],
    "hash": "58923bec68798927f8125db48ba6ecf7c9c75c66039c2433fbffaa54ef8bf00f"
  },
  "witness": {
    "section": "business",
    "description": "Require a second party to attest to a statement before confirmation.",
    "fields": [
      "beneficiary"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "statement",
      "witnessed",
      "confirmed"
    ],
    "hash": "06629cb4616aa53f329aeb5a490bf561656f3f173c54f5a593e5db2971013b07"
  },
  "workshop": {
    "section": "events",
    "description": "Run invited enrollment with capacity limits and an enrollment window.",
    "fields": [
      "capacity",
      "duration"
    ],
    "asset": false,
    "actors": {
      "join": "user",
      "leave": "user"
    },
    "reads": [
      "countdown",
      "registered",
      "enrolled",
      "confirmed"
    ],
    "hash": "8d308da7ba3cae9c7f5de4b0af9e20261dfc61341ebe6ce0ff183f509ab6d40d"
  },
  "wristband": {
    "section": "events",
    "description": "Issue wristbands and track entry, exit, occupancy and permanent retirement.",
    "fields": [
      "beneficiary",
      "capacity"
    ],
    "asset": false,
    "actors": {},
    "reads": [
      "visits",
      "occupancy",
      "inside",
      "retired"
    ],
    "hash": "16049c1d606c6d0899243041fceaf0f4a4cb86a5d7d1f551b8a44e4456acba8b"
  }
};
