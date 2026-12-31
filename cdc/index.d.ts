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

export type Instance =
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
  budget: typeof budget;
  notice: typeof notice;
  joint: typeof joint;
  treasury: typeof treasury;
  wallet: typeof wallet;
  vault: typeof vault;
};
export const dapps: {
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
export function promote<T extends Instance>(
  source: T | Promise<T> | (() => T | Promise<T>),
): Promise<T>;
export function promote(name: string): Promise<Instance>;
export function mainnet(): {
  assets: typeof assets;
  exchange: typeof exchange;
  payments: typeof payments;
  call: typeof call;
  list: typeof list;
  account: typeof account;
  join: typeof join;
};
export const CDC: {
  budget: typeof budget;
  notice: typeof notice;
  joint: typeof joint;
  invoice: typeof invoice;
  gift: typeof gift;
  store: typeof store;
  roles: typeof roles;
  credentials: typeof credentials;
  registry: typeof registry;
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
