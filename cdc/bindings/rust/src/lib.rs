//! Typed synchronous bindings for the locally installed Curve CDC CLI.
use serde::{de::DeserializeOwned, Deserialize};
use serde_json::{json, Value};
use std::{
    env,
    io::{self, Write},
    process::{Command, Stdio},
};

pub type Result<T> = io::Result<T>;

/// Explicit Mainnet mappings; omitted XLM assets retain their existing identity.
#[derive(Clone, Copy, Debug, Default)]
pub struct PromotionOptions<'a> {
    pub asset: Option<&'a str>,
    pub quote: Option<&'a str>,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct Info {
    pub name: String,
    pub kind: String,
    pub id: String,
    #[serde(default)]
    pub network: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct Tally {
    pub option: String,
    pub votes: u32,
}

#[derive(Debug, Clone, Default)]
pub struct Cdc {
    mainnet: bool,
    asset: Option<String>,
}

impl Cdc {
    pub fn testnet() -> Self {
        Self::default()
    }
    pub fn mainnet() -> Self {
        Self { mainnet: true, asset: None }
    }

    pub fn using_asset(&self, asset: impl Into<String>) -> Self {
        let mut client=self.clone(); client.asset=Some(asset.into()); client
    }
    pub fn request<T: DeserializeOwned>(&self, mut req: Value) -> Result<T> {
        if req["op"] == "create" { if let Some(asset)=&self.asset { req["asset"]=json!(asset); } }
        if self.mainnet {
            req["network"] = json!("mainnet");
        }
        let bin = env::var_os("CURVE_CDC_BIN").unwrap_or_else(|| "curve-cdc".into());
        let mut child = Command::new(bin)
            .arg("bridge")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let sent = child
            .stdin
            .take()
            .unwrap()
            .write_all(req.to_string().as_bytes());
        let out = child.wait_with_output()?;
        sent?;
        let mut reply: Value = serde_json::from_slice(&out.stdout)?;
        if reply["ok"] != true || !out.status.success() {
            return Err(io::Error::other(
                reply["error"]
                    .as_str()
                    .unwrap_or("Curve CDC bridge failed")
                    .to_owned(),
            ));
        }
        Ok(serde_json::from_value(reply["result"].take())?)
    }

    pub fn account(&self) -> Result<String> {
        self.request(json!({"op":"account"}))
    }
    pub fn list(&self) -> Result<Vec<Info>> {
        self.request(json!({"op":"list"}))
    }

    pub fn open(&self, name: &str) -> Result<Module> {
        let info = self
            .list()?
            .into_iter()
            .find(|i| i.name == name)
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "Unknown app"))?;
        self.module(info)
    }

    fn module(&self, info: Info) -> Result<Module> {
        let client = self.clone();
        Ok(match info.kind.as_str() {
            "wallet" | "vault" => Module::Money(Money { client, info }),
            "passes" => Module::Passes(Passes { client, info }),
            "poll" => Module::Poll(Poll { client, info }),
            "workflow" => Module::Workflow(Workflow { client, info }),
// BEGIN CDC open
            "agenda"
            | "airdrop"
            | "allowancewallet"
            | "atomictrade"
            | "attendance"
            | "auction"
            | "authorship"
            | "batchcredit"
            | "bond"
            | "bonding"
            | "bookkeeping"
            | "bookloan"
            | "bounty"
            | "bundle"
            | "buyback"
            | "calibration"
            | "capped"
            | "changeorder"
            | "checkpoint"
            | "circle"
            | "circuit"
            | "classroom"
            | "clawback"
            | "cliffvesting"
            | "coldchain"
            | "collection"
            | "consent"
            | "cooldown"
            | "council"
            | "debate"
            | "delegation"
            | "directory"
            | "donationbox"
            | "duel"
            | "dutchsale"
            | "earnest"
            | "endorsements"
            | "envelope"
            | "equipment"
            | "exam"
            | "feed"
            | "finding"
            | "follows"
            | "forum"
            | "forwarding"
            | "fusion"
            | "goalvault"
            | "gradebook"
            | "groupbuy"
            | "groupentry"
            | "guardian"
            | "guestbook"
            | "handover"
            | "heartbeat"
            | "helpdesk"
            | "inheritance"
            | "inspection"
            | "inspectionpay"
            | "installment"
            | "journal"
            | "leaderboard"
            | "lease"
            | "leavebank"
            | "legalhold"
            | "limitbook"
            | "liquiditypool"
            | "loyalty"
            | "maintenance"
            | "mandate"
            | "manifest"
            | "matched"
            | "mediation"
            | "mentorship"
            | "metered"
            | "mileage"
            | "milestones"
            | "moderation"
            | "motion"
            | "netting"
            | "newsroom"
            | "officehours"
            | "payroll"
            | "petition"
            | "plusone"
            | "preorder"
            | "prerequisite"
            | "procurement"
            | "production"
            | "quest"
            | "quorum"
            | "quota"
            | "railpass"
            | "ratings"
            | "rebate"
            | "recall"
            | "receipt"
            | "recording"
            | "recusal"
            | "redemption"
            | "referendum"
            | "reimbursement"
            | "rental"
            | "reservation"
            | "reservevault"
            | "rewardpool"
            | "roomplan"
            | "rota"
            | "roundup"
            | "routing"
            | "royalty"
            | "safelist"
            | "salary"
            | "savingsclub"
            | "scholarship"
            | "seasonpass"
            | "seating"
            | "securedloan"
            | "shifts"
            | "shipment"
            | "showcase"
            | "sinkingfund"
            | "speakerqueue"
            | "sponsorship"
            | "stagecue"
            | "stamina"
            | "stockroom"
            | "subscription"
            | "sweep"
            | "syllabus"
            | "timebank"
            | "timedgate"
            | "timesheet"
            | "tipping"
            | "vaultshares"
            | "veto"
            | "voucherbook"
            | "waitlist"
            | "warranty"
            | "witness"
            | "workshop"
            | "wristband" => Module::Contract(Contract { client, info }),
// END CDC open
            "treasury" | "ballot" | "passbook" | "requests" | "escrow" | "vesting" | "crowdfund" | "split" | "budget" | "notice" | "joint" | "invoice" | "gift" | "store" | "roles" | "credentials" | "registry" => Module::Contract(Contract { client, info }),
            _ => {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "Unknown CDC module",
                ))
            }
        })
    }

    pub fn join(&self, name: &str, invite: &str) -> Result<Module> {
        self.module(self.request(json!({"op":"join","name":name,"invite":invite}))?)
    }

    /// Explicitly request deployment on Mainnet. Never invoked by other methods.
    pub fn promote_with_options(&self, name: &str, options: PromotionOptions<'_>) -> Result<Info> {
        let mut mappings = serde_json::Map::new();
        if let Some(asset) = options.asset { mappings.insert("asset".into(), json!(asset)); }
        if let Some(quote) = options.quote { mappings.insert("quote".into(), json!(quote)); }
        self.request(json!({"op":"promote","name":name,"options":mappings}))
    }
    pub fn promote_asset(&self, name: &str, mainnet_asset: &str) -> Result<Info> {
        self.request(json!({"op":"promote","name":name,"options":{"asset":mainnet_asset}}))
    }
    pub fn promote(&self, name: &str) -> Result<Info> {
        self.request(json!({"op":"promote","name":name}))
    }

    pub fn create(&self, kind: &str, name: &str, mut options: Value) -> Result<Info> {
        options.as_object_mut().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput,"Expected options object"))?.retain(|_, v| !v.is_null());
        self.request(json!({"op":"create","name":name,"kind":kind,"options":options}))
    }

// BEGIN CDC constructors
    pub fn agenda(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("agenda", name, json!({"capacity": capacity}))? })
    }
    pub fn airdrop(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("airdrop", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn allowancewallet(&self, name: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("allowancewallet", name, json!({"beneficiary": beneficiary, "amount": amount, "duration": duration}))? })
    }
    pub fn atomictrade(&self, name: &str, beneficiary: &str, quote: &str, amount: &str, goal: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("atomictrade", name, json!({"beneficiary": beneficiary, "quote": quote, "amount": amount, "goal": goal, "duration": duration}))? })
    }
    pub fn attendance(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("attendance", name, json!({"capacity": capacity}))? })
    }
    pub fn auction(&self, name: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("auction", name, json!({"amount": amount, "duration": duration}))? })
    }
    pub fn authorship(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("authorship", name, json!({}))? })
    }
    pub fn batchcredit(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("batchcredit", name, json!({"duration": duration}))? })
    }
    pub fn bond(&self, name: &str, seller: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bond", name, json!({"seller": seller, "beneficiary": beneficiary, "amount": amount, "duration": duration}))? })
    }
    pub fn bonding(&self, name: &str, amount: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bonding", name, json!({"amount": amount, "capacity": capacity}))? })
    }
    pub fn bookkeeping(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bookkeeping", name, json!({"capacity": capacity}))? })
    }
    pub fn bookloan(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bookloan", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn bounty(&self, name: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bounty", name, json!({"amount": amount, "duration": duration}))? })
    }
    pub fn bundle(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("bundle", name, json!({"capacity": capacity}))? })
    }
    pub fn buyback(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("buyback", name, json!({"amount": amount}))? })
    }
    pub fn calibration(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("calibration", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn capped(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("capped", name, json!({"capacity": capacity}))? })
    }
    pub fn changeorder(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("changeorder", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn checkpoint(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("checkpoint", name, json!({"capacity": capacity}))? })
    }
    pub fn circle(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("circle", name, json!({"capacity": capacity}))? })
    }
    pub fn circuit(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("circuit", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn classroom(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("classroom", name, json!({"capacity": capacity}))? })
    }
    pub fn clawback(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("clawback", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn cliffvesting(&self, name: &str, beneficiary: &str, amount: &str, duration: &str, cliff: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("cliffvesting", name, json!({"beneficiary": beneficiary, "amount": amount, "duration": duration, "cliff": cliff}))? })
    }
    pub fn coldchain(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("coldchain", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn collection(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("collection", name, json!({"capacity": capacity}))? })
    }
    pub fn consent(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("consent", name, json!({"duration": duration}))? })
    }
    pub fn cooldown(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("cooldown", name, json!({"duration": duration}))? })
    }
    pub fn council(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("council", name, json!({"capacity": capacity}))? })
    }
    pub fn debate(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("debate", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn delegation(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("delegation", name, json!({}))? })
    }
    pub fn directory(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("directory", name, json!({}))? })
    }
    pub fn donationbox(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("donationbox", name, json!({}))? })
    }
    pub fn duel(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("duel", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn dutchsale(&self, name: &str, goal: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("dutchsale", name, json!({"goal": goal, "amount": amount, "duration": duration}))? })
    }
    pub fn earnest(&self, name: &str, seller: &str, amount: &str, goal: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("earnest", name, json!({"seller": seller, "amount": amount, "goal": goal, "duration": duration}))? })
    }
    pub fn endorsements(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("endorsements", name, json!({"capacity": capacity}))? })
    }
    pub fn envelope(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("envelope", name, json!({"capacity": capacity}))? })
    }
    pub fn equipment(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("equipment", name, json!({"capacity": capacity}))? })
    }
    pub fn exam(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("exam", name, json!({"duration": duration}))? })
    }
    pub fn feed(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("feed", name, json!({"duration": duration}))? })
    }
    pub fn finding(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("finding", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn follows(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("follows", name, json!({}))? })
    }
    pub fn forum(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("forum", name, json!({}))? })
    }
    pub fn forwarding(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("forwarding", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn fusion(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("fusion", name, json!({"capacity": capacity}))? })
    }
    pub fn goalvault(&self, name: &str, goal: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("goalvault", name, json!({"goal": goal}))? })
    }
    pub fn gradebook(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("gradebook", name, json!({"capacity": capacity}))? })
    }
    pub fn groupbuy(&self, name: &str, amount: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("groupbuy", name, json!({"amount": amount, "capacity": capacity, "duration": duration}))? })
    }
    pub fn groupentry(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("groupentry", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn guardian(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("guardian", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn guestbook(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("guestbook", name, json!({}))? })
    }
    pub fn handover(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("handover", name, json!({"duration": duration}))? })
    }
    pub fn heartbeat(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("heartbeat", name, json!({"duration": duration}))? })
    }
    pub fn helpdesk(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("helpdesk", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn inheritance(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("inheritance", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn inspection(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("inspection", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn inspectionpay(&self, name: &str, seller: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("inspectionpay", name, json!({"seller": seller, "amount": amount, "duration": duration}))? })
    }
    pub fn installment(&self, name: &str, beneficiary: &str, amount: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("installment", name, json!({"beneficiary": beneficiary, "amount": amount, "capacity": capacity, "duration": duration}))? })
    }
    pub fn journal(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("journal", name, json!({}))? })
    }
    pub fn leaderboard(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("leaderboard", name, json!({"duration": duration}))? })
    }
    pub fn lease(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("lease", name, json!({"duration": duration}))? })
    }
    pub fn leavebank(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("leavebank", name, json!({}))? })
    }
    pub fn legalhold(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("legalhold", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn limitbook(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("limitbook", name, json!({"capacity": capacity}))? })
    }
    pub fn liquiditypool(&self, name: &str, quote: &str, fee: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("liquiditypool", name, json!({"quote": quote, "fee": fee}))? })
    }
    pub fn loyalty(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("loyalty", name, json!({"capacity": capacity}))? })
    }
    pub fn maintenance(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("maintenance", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn mandate(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("mandate", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn manifest(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("manifest", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn matched(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("matched", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn mediation(&self, name: &str, seller: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("mediation", name, json!({"seller": seller, "beneficiary": beneficiary, "amount": amount, "duration": duration}))? })
    }
    pub fn mentorship(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("mentorship", name, json!({"capacity": capacity}))? })
    }
    pub fn metered(&self, name: &str, beneficiary: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("metered", name, json!({"beneficiary": beneficiary, "amount": amount}))? })
    }
    pub fn mileage(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("mileage", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn milestones(&self, name: &str, seller: &str, amount: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("milestones", name, json!({"seller": seller, "amount": amount, "capacity": capacity, "duration": duration}))? })
    }
    pub fn moderation(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("moderation", name, json!({"capacity": capacity}))? })
    }
    pub fn motion(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("motion", name, json!({}))? })
    }
    pub fn netting(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("netting", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn newsroom(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("newsroom", name, json!({}))? })
    }
    pub fn officehours(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("officehours", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn payroll(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("payroll", name, json!({}))? })
    }
    pub fn petition(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("petition", name, json!({"capacity": capacity}))? })
    }
    pub fn plusone(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("plusone", name, json!({}))? })
    }
    pub fn preorder(&self, name: &str, amount: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("preorder", name, json!({"amount": amount, "capacity": capacity, "duration": duration}))? })
    }
    pub fn prerequisite(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("prerequisite", name, json!({}))? })
    }
    pub fn procurement(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("procurement", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn production(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("production", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn quest(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("quest", name, json!({"capacity": capacity}))? })
    }
    pub fn quorum(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("quorum", name, json!({"capacity": capacity}))? })
    }
    pub fn quota(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("quota", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn railpass(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("railpass", name, json!({"capacity": capacity}))? })
    }
    pub fn ratings(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("ratings", name, json!({}))? })
    }
    pub fn rebate(&self, name: &str, amount: &str, goal: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("rebate", name, json!({"amount": amount, "goal": goal}))? })
    }
    pub fn recall(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("recall", name, json!({"capacity": capacity}))? })
    }
    pub fn receipt(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("receipt", name, json!({"capacity": capacity}))? })
    }
    pub fn recording(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("recording", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn recusal(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("recusal", name, json!({}))? })
    }
    pub fn redemption(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("redemption", name, json!({}))? })
    }
    pub fn referendum(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("referendum", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn reimbursement(&self, name: &str, beneficiary: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("reimbursement", name, json!({"beneficiary": beneficiary, "amount": amount}))? })
    }
    pub fn rental(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("rental", name, json!({"duration": duration}))? })
    }
    pub fn reservation(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("reservation", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn reservevault(&self, name: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("reservevault", name, json!({"amount": amount, "duration": duration}))? })
    }
    pub fn rewardpool(&self, name: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("rewardpool", name, json!({"amount": amount, "duration": duration}))? })
    }
    pub fn roomplan(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("roomplan", name, json!({"capacity": capacity}))? })
    }
    pub fn rota(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("rota", name, json!({"capacity": capacity}))? })
    }
    pub fn roundup(&self, name: &str, amount: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("roundup", name, json!({"amount": amount, "beneficiary": beneficiary}))? })
    }
    pub fn routing(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("routing", name, json!({"capacity": capacity}))? })
    }
    pub fn royalty(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("royalty", name, json!({"amount": amount}))? })
    }
    pub fn safelist(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("safelist", name, json!({"duration": duration}))? })
    }
    pub fn salary(&self, name: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("salary", name, json!({"beneficiary": beneficiary, "amount": amount, "duration": duration}))? })
    }
    pub fn savingsclub(&self, name: &str, beneficiary: &str, amount: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("savingsclub", name, json!({"beneficiary": beneficiary, "amount": amount, "capacity": capacity, "duration": duration}))? })
    }
    pub fn scholarship(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("scholarship", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn seasonpass(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("seasonpass", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
    pub fn seating(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("seating", name, json!({"capacity": capacity}))? })
    }
    pub fn securedloan(&self, name: &str, beneficiary: &str, quote: &str, amount: &str, goal: &str, interest: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("securedloan", name, json!({"beneficiary": beneficiary, "quote": quote, "amount": amount, "goal": goal, "interest": interest, "duration": duration}))? })
    }
    pub fn shifts(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("shifts", name, json!({"capacity": capacity}))? })
    }
    pub fn shipment(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("shipment", name, json!({}))? })
    }
    pub fn showcase(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("showcase", name, json!({"capacity": capacity}))? })
    }
    pub fn sinkingfund(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("sinkingfund", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn speakerqueue(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("speakerqueue", name, json!({"capacity": capacity}))? })
    }
    pub fn sponsorship(&self, name: &str, seller: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("sponsorship", name, json!({"seller": seller, "beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn stagecue(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("stagecue", name, json!({}))? })
    }
    pub fn stamina(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("stamina", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn stockroom(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("stockroom", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn subscription(&self, name: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("subscription", name, json!({"beneficiary": beneficiary, "amount": amount, "duration": duration}))? })
    }
    pub fn sweep(&self, name: &str, beneficiary: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("sweep", name, json!({"beneficiary": beneficiary, "amount": amount}))? })
    }
    pub fn syllabus(&self, name: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("syllabus", name, json!({"capacity": capacity}))? })
    }
    pub fn timebank(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("timebank", name, json!({"duration": duration}))? })
    }
    pub fn timedgate(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("timedgate", name, json!({"duration": duration}))? })
    }
    pub fn timesheet(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("timesheet", name, json!({}))? })
    }
    pub fn tipping(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("tipping", name, json!({"amount": amount}))? })
    }
    pub fn vaultshares(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("vaultshares", name, json!({}))? })
    }
    pub fn veto(&self, name: &str, beneficiary: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("veto", name, json!({"beneficiary": beneficiary, "duration": duration}))? })
    }
    pub fn voucherbook(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("voucherbook", name, json!({}))? })
    }
    pub fn waitlist(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("waitlist", name, json!({}))? })
    }
    pub fn warranty(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("warranty", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn witness(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("witness", name, json!({"beneficiary": beneficiary}))? })
    }
    pub fn workshop(&self, name: &str, capacity: u32, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("workshop", name, json!({"capacity": capacity, "duration": duration}))? })
    }
    pub fn wristband(&self, name: &str, beneficiary: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("wristband", name, json!({"beneficiary": beneficiary, "capacity": capacity}))? })
    }
// END CDC constructors
    pub fn budget(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("budget", name, json!({"amount":amount}))? })
    }
    pub fn notice(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("notice", name, json!({"duration":duration}))? })
    }
    pub fn joint(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("joint", name, json!({"beneficiary":beneficiary}))? })
    }
    pub fn invoice(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("invoice", name, json!({"amount":amount}))? })
    }
    pub fn gift(&self, name: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("gift", name, json!({"beneficiary":beneficiary, "amount":amount, "duration":duration}))? })
    }
    pub fn store(&self, name: &str, amount: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("store", name, json!({"amount":amount, "capacity":capacity}))? })
    }
    pub fn roles(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("roles", name, json!({}))? })
    }
    pub fn credentials(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("credentials", name, json!({"duration":duration}))? })
    }
    pub fn registry(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: self.clone(), info: self.create("registry", name, json!({}))? })
    }
    pub fn claimable(&self, asset: &str, amount: &str, to: &str) -> Result<Value> {
        self.request(json!({"op":"claimables","action":"send","params":[asset,amount,to]}))
    }
    pub fn claim_balance(&self, id: &str) -> Result<Value> {
        self.request(json!({"op":"claimables","action":"claim","params":[id]}))
    }
    pub fn wallet(&self, name: &str, limit: Option<&str>) -> Result<Money> {
        Ok(Money {
            client: self.clone(),
            info: self.create("wallet", name, json!({"limit":limit}))?,
        })
    }
    pub fn vault(&self, name: &str, lock: Option<&str>, limit: Option<&str>) -> Result<Money> {
        Ok(Money {
            client: self.clone(),
            info: self.create("vault", name, json!({"limit":limit,"lock":lock}))?,
        })
    }
    pub fn passes(&self, name: &str, title: &str, capacity: u32) -> Result<Passes> {
        Ok(Passes {
            client: self.clone(),
            info: self.create("passes", name, json!({"title":title,"capacity":capacity}))?,
        })
    }
    pub fn poll(
        &self,
        name: &str,
        question: &str,
        options: &[&str],
        duration: &str,
    ) -> Result<Poll> {
        Ok(Poll {
            client: self.clone(),
            info: self.create(
                "poll",
                name,
                json!({"question":question,"options":options,"duration":duration}),
            )?,
        })
    }
    pub fn workflow(&self, name: &str, stages: &[&str], self_service: bool) -> Result<Workflow> {
        Ok(Workflow {
            client: self.clone(),
            info: self.create(
                "workflow",
                name,
                json!({"stages":stages,"selfService":self_service}),
            )?,
        })
    }

    pub fn call<T: DeserializeOwned>(
        &self,
        name: &str,
        action: &str,
        params: &[&str],
    ) -> Result<T> {
        self.request(json!({"op":"call","name":name,"action":action,"params":params}))
    }
}

#[derive(Debug)]
pub enum Module {
    Contract(Contract),
    Money(Money),
    Passes(Passes),
    Workflow(Workflow),
    Poll(Poll),
}

macro_rules! binding {
    ($name:ident) => {
        #[derive(Debug)]
        pub struct $name {
            client: Cdc,
            pub info: Info,
        }
        impl $name {
            pub fn call<T: DeserializeOwned>(&self, action: &str, params: &[&str]) -> Result<T> {
                self.client.call(&self.info.name, action, params)
            }
        }
    };
}
binding!(Contract);
binding!(Money);
binding!(Passes);
binding!(Poll);
binding!(Workflow);

impl Money {
    pub fn balance(&self) -> Result<String> {
        self.call("balance", &[])
    }
    pub fn unlock(&self) -> Result<String> {
        self.call("unlock", &[])
    }
    pub fn deposit(&self, amount: &str) -> Result<()> {
        self.call::<Value>("deposit", &[amount]).map(drop)
    }
    pub fn withdraw(&self, amount: &str) -> Result<()> {
        self.call::<Value>("withdraw", &[amount]).map(drop)
    }
    pub fn send(&self, amount: &str, address: &str) -> Result<()> {
        self.call::<Value>("send", &[amount, address]).map(drop)
    }
}
impl Passes {
    pub fn remaining(&self) -> Result<u32> {
        self.call("remaining", &[])
    }
    pub fn claim(&self) -> Result<u32> {
        self.call("claim", &[])
    }
}
impl Poll {
    pub fn closes(&self) -> Result<String> {
        self.call("closes", &[])
    }
    pub fn vote(&self, one_based: u32) -> Result<()> {
        self.call::<Value>("vote", &[&one_based.to_string()])
            .map(drop)
    }
    pub fn results(&self) -> Result<Vec<Tally>> {
        self.call("results", &[])
    }
}
impl Workflow {
    pub fn count(&self) -> Result<u32> {
        self.call("count", &[])
    }
    pub fn open(&self) -> Result<u32> {
        self.call("open", &[])
    }
    pub fn status(&self, id: u32) -> Result<String> {
        self.call("status", &[&id.to_string()])
    }
    pub fn advance(&self, id: u32) -> Result<String> {
        self.call("advance", &[&id.to_string()])
    }
}
