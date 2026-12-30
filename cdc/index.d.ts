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

export type Instance = Money | Poll | Passes | Workflow;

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

export interface AppBuilder {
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

export const CDC: {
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
