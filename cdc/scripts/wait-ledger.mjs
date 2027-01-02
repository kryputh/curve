import {localNetworkURL} from '../local-network.mjs';
import {Keypair, Networks, rpc} from '@stellar/stellar-sdk';
import {setTimeout as sleep} from 'node:timers/promises';
const server=new rpc.Server(localNetworkURL()+'/rpc',{allowHttp:true,timeout:5000});
const probe=Keypair.random().publicKey();
let error;
for(let attempt=0;attempt<90;attempt++){
 try{
  if((await server.getHealth()).status!=='healthy')throw Error('RPC not healthy');
  if((await server.getNetwork()).passphrase!==Networks.STANDALONE)throw Error('Unexpected network');
  let account;
  try{account=await server.getAccount(probe)}catch{}
  if(!account){
   const response=await fetch(localNetworkURL()+'/friendbot?addr='+probe,{signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('Friendbot HTTP '+response.status);
   account=await server.getAccount(probe);
  }
  if(account.accountId()!==probe)throw Error('Account lookup mismatch');
  console.log('Private ledger funding and RPC account lookup ready');
  process.exit(0);
 }catch(e){error=e;if(attempt%10===0)console.log('Waiting for private ledger:',e.message)}
 await sleep(2000);
}
throw Error('Private ledger funding was not ready: '+error?.message);
