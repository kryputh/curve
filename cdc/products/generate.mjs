// One source of truth for public calls. Read argument and result types directly
// from Soroban's compiled spec, never infer permissions from a method's name.
import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {inspect} from "../abi.mjs";
import assert from "node:assert/strict";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const check=process.argv.includes("--check");
const read=f=>readFileSync(f,"utf8");
function emit(file, content) {
  if (check) assert.equal(read(file)===content,true,"Stale bindings: "+file);
  else writeFileSync(file,content);
}
const records={}, sections={}, hashes=new Set();
const types={String:"string",Address:"string",u32:"number",bool:"boolean",i128:"string",u64:"Date",void:"void"};
const options={owner:"Address",asset:"Address",beneficiary:"Address",seller:"Address",amount:"i128",goal:"i128",duration:"u64",cliff:"u64",capacity:"u32",quote:"Address",fee:"u32",interest:"u32"};
const quote=JSON.stringify;
const cap=s=>s[0].toUpperCase()+s.slice(1);
const javaInstances=[];
const javaTypes={String:"String",Address:"String",u32:"long",bool:"boolean",i128:"String",u64:"Instant",void:"void"};
const javaReserved=new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record sealed permits yield var wait notify notifyAll getClass hashCode toString equals clone finalize invoke".split(" "));
const javaName=n=>javaReserved.has(n)?n+"_":n;
const pyInstances=[];
const pyTypes={String:"str",Address:"str",u32:"int",bool:"bool",i128:"str",u64:"datetime",void:"None"};
const pyKeywords=new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "));
const pyName=n=>pyKeywords.has(n)?n+"_":n;
const ts=[],py=[],java=[],rust=[],go=[],builders=[],docs=[],blueprints=[];
const unsafe=new Set(["then","constructor","kind","name","network","arity","id","prototype","__proto__"]);
const entries=readdirSync("products").filter(f=>f.endsWith(".json")).sort().flatMap(f=>Object.entries(JSON.parse(read("products/"+f))));
for (const [kind, spec] of entries.sort(([a],[b])=>a<b?-1:a>b?1:0)) {
  const {section,description,actors={},reads=[]}=spec;
  assert(/^[a-z][a-z0-9]*$/.test(kind) && !unsafe.has(kind) && !Object.hasOwn(records,kind),kind);
  assert(/^[a-z]+$/.test(section) && description?.length,kind);
  const wasm=readFileSync("products/"+kind+".wasm");
  assert(WebAssembly.validate(wasm),kind);
  const hash=createHash("sha256").update(wasm).digest("hex");
  assert(!hashes.has(hash),"Duplicate artifact "+kind);
  hashes.add(hash);
  const methods=inspect(wasm).methods;
  const ctor=methods.find(m=>m.name==="__constructor");
  assert(ctor,kind);
  for(const {name,type} of ctor.inputs) assert.equal(type,options[name],kind+"."+name);
  for(const key of [...reads,...Object.keys(actors)]) assert(methods.some(m=>m.name===key),kind+"."+key);
  const fields=ctor.inputs.map(i=>i.name).filter(n=>!["owner","asset"].includes(n));
  records[kind]={section,description,fields,asset:ctor.inputs.some(i=>i.name==="asset"),actors,reads,hash};
  (sections[section]??=[]).push(kind);
  const iface=cap(kind)+"Contract", methodsTS=[], methodsPy=[], methodsJava=[], help=[];
  for (const {name,inputs,outputs} of methods) {
    if(name.startsWith("__")) continue;
    assert(!unsafe.has(name),kind+"."+name);
    const actor=actors[name];
    if(actor) assert(inputs.some(f=>f.name===actor && f.type==="Address"),kind+"."+name+" signer");
    if(name==="send") inputs.reverse();
    const visible=inputs.filter(f=>f.name!==actor);
    const result=types[outputs[0]??"void"];
    assert(result && outputs.length<=1,kind+"."+name+" output "+outputs);
    const params=visible.map(f=>{
      assert(types[f.type] && f.type!=="u64",kind+"."+name);
      return (["from","new","default","class","function","public","private","in","ref","return","delete"].includes(f.name)?"_"+f.name:f.name)+": "+(f.type==="i128"?"Amount":types[f.type]);
    });
    methodsTS.push("  "+name+"("+params.join(", ")+"): Promise<"+result+">;");
    const javaArgs=visible.map(f=>javaTypes[f.type]+" "+javaName(f.name));
    const javaCall="invoke("+quote(name)+visible.map(f=>", "+(f.type==="u32"?"Long.toString("+javaName(f.name)+")":f.type==="bool"?"Boolean.toString("+javaName(f.name)+")":javaName(f.name))).join("")+")";
    const out=outputs[0]??"void";
    const javaResult=out==="void"?javaCall:out==="u64"?"Instant.parse("+javaCall+".getAsString())":javaCall+({u32:".getAsLong()",bool:".getAsBoolean()"}[out]??".getAsString()");
    methodsJava.push("        public "+javaTypes[out]+" "+javaName(name)+"("+javaArgs.join(", ")+") { "+(out==="void"?"":"return ")+javaResult+"; }");
    const pyArgs=visible.map(f=>pyName(f.name)+": "+(f.type==="i128"?"str | int":pyTypes[f.type]));
    const action="self._action("+quote(name)+visible.map(f=>", "+pyName(f.name)).join("")+")";
    const pyResult=outputs[0]==="u64"?"datetime.fromisoformat("+action+".replace(\"Z\", \"+00:00\"))":action;
    methodsPy.push("    def "+pyName(name)+"(self"+(pyArgs.length?", "+pyArgs.join(", "):"")+") -> "+pyTypes[outputs[0]??"void"]+":\n        return "+pyResult);
    help.push("`"+name+"("+visible.map(f=>f.name).join(", ")+")`");
  }
  const opts=fields.length?"{ "+fields.map(f=>f+": "+({i128:"Amount",u32:"number"}[options[f]]??"string")).join("; ")+" }":"Record<string, never>";
  const param="options"+(fields.length?"":"?")+": "+opts;
  ts.push("/** "+description+" */\nexport interface "+iface+" extends ContractInfo {\n"+methodsTS.join("\n")+"\n}\nexport function "+kind+"(name: string, "+param+"): Promise<"+iface+">;");
  builders.push("  "+kind+"("+param+"): Definition<"+iface+">;");
  blueprints.push('  | { kind: "' + kind + '"; options: '+opts+' }');
  const args=["name",...fields], q=quote(kind);
  const pair=fields.map(f=>quote(f)+", "+f).join(", ");
  pyInstances.push("class "+iface+"(Instance):\n"+methodsPy.join("\n\n"));
  py.push("    def "+kind+"(self, "+args.map(f=>f+(options[f]==="u32"?": int":": str")).join(", ")+") -> "+iface+":\n        return cast("+iface+", self._create("+q+", name"+fields.map(f=>", "+f+"="+f).join("")+"))");
  javaInstances.push("    public final class "+iface+" extends Contract {\n        private "+iface+"(Info info) { super(info); }\n"+methodsJava.join("\n")+"\n    }");
  java.push("    public "+iface+" "+kind+"("+args.map(f=>(options[f]==="u32"?"long ":"String ")+f).join(", ")+") {\n        return new "+iface+"(create("+q+", name, Map.of("+pair+")));\n    }");
  const map=fields.map(f=>quote(f)+": "+f).join(", ");
  rust.push("    pub fn "+kind+"(&self, "+args.map(f=>f+(options[f]==="u32"?": u32":": &str")).join(", ")+") -> Result<Contract> {\n        Ok(Contract { client: self.clone(), info: self.create("+q+", name, json!({"+map+"}))? })\n    }");
  go.push("func (c Client) "+cap(kind)+"(ctx context.Context, "+args.map(f=>f+(options[f]==="u32"?" uint32":" string")).join(", ")+") (Instance, error) {\n\treturn c.Create(ctx, "+q+", name, map[string]any{"+map+"})\n}");
  docs.push([section,"| [`"+kind+"(name"+(fields.length?", { "+fields.join(", ")+" }":"")+")`](products/"+kind+".rs) | "+description+" | "+help.join(", ")+" |"]);
}
// Validate the entire published surface, including identifiers from legacy modules.
const names=Object.keys(records);
const baseKinds=["budget","notice","joint","invoice","gift","store","roles","credentials","registry"];
const expected=[...baseKinds,...names].sort();
const files=readdirSync("products");
for (const ext of [".wasm",".rs"]) {
  const actual=files.filter(f=>f.endsWith(ext)&&!f.endsWith("_common.rs")).map(f=>f.slice(0,-ext.length)).sort();
  assert.deepEqual(actual,expected,"Unregistered or missing products "+ext);
}
const reserved = new Set([...baseKinds, "assets","exchange","payments","library","wallets","finance","dapps","app","define","create","contract","inspect","call","join","list","launch","account","promote","mainnet","catalog","sectors","vault","wallet","passes","poll","workflow","treasury","ballot","passbook","requests","escrow","vesting","crowdfund","split","html","test","mainnetRuntime"]);
for(const name of names) assert(!reserved.has(name) && !Object.hasOwn(sections,name), "Conflicting constructor "+name);

const groups=Object.keys(sections).sort();
const props=xs=>xs.map(k=>"  "+k+": typeof "+k+";").join("\n");
const other=groups.filter(g=>!["wallets","finance","dapps"].includes(g));
const generated={};
function insert(file,key,code) {
  const marker=file.endsWith(".py")?"#":"//";
  const start=marker+" BEGIN CDC "+key, stop=marker+" END CDC "+key;
  const source=generated[file]??read(file);
  const i=source.indexOf(start),j=source.indexOf(stop);
  assert(i>=0 && j>i,file+key);
  generated[file]=source.slice(0,i+start.length)+"\n"+code+"\n"+source.slice(j);
}
insert("index.mjs","exports","export const {\n  "+names.join(",\n  ")+",\n} = test;\n"+other.map(g=>"export const "+g+" = Object.freeze({ "+sections[g].join(", ")+" });").join("\n"));
insert("index.mjs","members","  "+[...names,...other].join(",\n  ")+",");
insert("index.d.ts","members",props([...names,...other]));
insert("index.d.ts","types",ts.join("\n\n")+"\n"+other.map(g=>"export const "+g+": {\n"+props(sections[g])+"\n};").join("\n"));
insert("index.d.ts","instances",names.map(k=>"  | "+cap(k)+"Contract").join("\n"));
insert("index.d.ts","builders",builders.join("\n"));
insert("index.d.ts","blueprints",blueprints.join("\n"));
for (const group of ["wallets","finance","dapps"]) {
  insert("index.mjs",group,(sections[group]??[]).map(k=>"  "+k+",").join("\n"));
  insert("index.d.ts",group,props(sections[group]??[]));
}
const j="bindings/java/src/main/java/curve/cdc/CDC.java",r="bindings/rust/src/lib.rs";
insert(j,"constructors",java.join("\n"));
insert(j,"open",names.map(k=>"            case "+quote(k)+" -> new "+cap(k)+"Contract(info);").join("\n"));
insert(j,"instances",javaInstances.join("\n\n"));
insert(r,"constructors",rust.join("\n"));
insert(r,"open","            "+names.map(k=>quote(k)).join("\n            | ")+" => Module::Contract(Contract { client, info }),");
insert("bindings/python/curve_cdc.py","constructors",py.join("\n\n"));
insert("bindings/python/curve_cdc.py","instances",pyInstances.join("\n\n")+"\n\n_CONTRACT_TYPES = {"+names.map(n=>quote(n)+": "+cap(n)+"Contract").join(", ")+"}\n");
for (const [f,content] of Object.entries(generated)) emit(f,content);
emit("bindings/go/products.go","// Code generated by products/generate.mjs. DO NOT EDIT.\npackage cdc\n\nimport \"context\"\n\n"+go.join("\n\n")+"\n");
emit("direct.mjs","// Generated from the compiled Soroban interfaces by products/generate.mjs.\nexport const direct = "+JSON.stringify(records,null,2)+";\n");
emit("DIRECT.md","# Direct contracts\n\nImport any function from `@curve/cdc`. Each row links to the Rust implementation. Amounts use seven decimal places of the selected Stellar asset (XLM by default), durations are strings such as `7 days`, and addresses are Stellar G accounts. The caller supplies the transaction signature. Use a separate signing profile and `CDC.join(name, id)` for other participants. This release has no independent security audit.\n\n"+groups.map(g=>"## "+cap(g)+"\n\n| Function | Behavior | Methods |\n|---|---|---|\n"+docs.filter(([s])=>s===g).map(([,row])=>row).join("\n")).join("\n\n")+"\n");
console.log("Verified "+names.length+" additional contract interfaces.");
