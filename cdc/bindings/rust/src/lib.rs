//! Typed synchronous bindings for the locally installed Curve CDC CLI.
use serde::{de::DeserializeOwned, Deserialize};
use serde_json::{json, Value};
use std::{
    env,
    io::{self, Write},
    process::{Command, Stdio},
};

pub type Result<T> = io::Result<T>;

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

#[derive(Debug, Clone, Copy, Default)]
pub struct Cdc {
    mainnet: bool,
}

impl Cdc {
    pub fn testnet() -> Self {
        Self::default()
    }
    pub fn mainnet() -> Self {
        Self { mainnet: true }
    }

    pub fn request<T: DeserializeOwned>(&self, mut req: Value) -> Result<T> {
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
        let client = *self;
        Ok(match info.kind.as_str() {
            "wallet" | "vault" => Module::Money(Money { client, info }),
            "passes" => Module::Passes(Passes { client, info }),
            "poll" => Module::Poll(Poll { client, info }),
            "workflow" => Module::Workflow(Workflow { client, info }),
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
    pub fn promote(&self, name: &str) -> Result<Info> {
        self.request(json!({"op":"promote","name":name}))
    }

    pub fn create(&self, kind: &str, name: &str, mut options: Value) -> Result<Info> {
        options.as_object_mut().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput,"Expected options object"))?.retain(|_, v| !v.is_null());
        self.request(json!({"op":"create","name":name,"kind":kind,"options":options}))
    }

    pub fn budget(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("budget", name, json!({"amount":amount}))? })
    }
    pub fn notice(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("notice", name, json!({"duration":duration}))? })
    }
    pub fn joint(&self, name: &str, beneficiary: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("joint", name, json!({"beneficiary":beneficiary}))? })
    }
    pub fn invoice(&self, name: &str, amount: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("invoice", name, json!({"amount":amount}))? })
    }
    pub fn gift(&self, name: &str, beneficiary: &str, amount: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("gift", name, json!({"beneficiary":beneficiary, "amount":amount, "duration":duration}))? })
    }
    pub fn store(&self, name: &str, amount: &str, capacity: u32) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("store", name, json!({"amount":amount, "capacity":capacity}))? })
    }
    pub fn roles(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("roles", name, json!({}))? })
    }
    pub fn credentials(&self, name: &str, duration: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("credentials", name, json!({"duration":duration}))? })
    }
    pub fn registry(&self, name: &str) -> Result<Contract> {
        Ok(Contract { client: *self, info: self.create("registry", name, json!({}))? })
    }
    pub fn wallet(&self, name: &str, limit: Option<&str>) -> Result<Money> {
        Ok(Money {
            client: *self,
            info: self.create("wallet", name, json!({"limit":limit}))?,
        })
    }
    pub fn vault(&self, name: &str, lock: Option<&str>, limit: Option<&str>) -> Result<Money> {
        Ok(Money {
            client: *self,
            info: self.create("vault", name, json!({"limit":limit,"lock":lock}))?,
        })
    }
    pub fn passes(&self, name: &str, title: &str, capacity: u32) -> Result<Passes> {
        Ok(Passes {
            client: *self,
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
            client: *self,
            info: self.create(
                "poll",
                name,
                json!({"question":question,"options":options,"duration":duration}),
            )?,
        })
    }
    pub fn workflow(&self, name: &str, stages: &[&str], self_service: bool) -> Result<Workflow> {
        Ok(Workflow {
            client: *self,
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
