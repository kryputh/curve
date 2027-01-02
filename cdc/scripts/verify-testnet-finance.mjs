import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
if(process.env.CURVE_LOCAL==='1'||process.env.CURVE_ENABLE_MAINNET==='YES')throw Error('Finance verification requires public Testnet mode');
process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-testnet-finance-issuer-'));
const {default:CDC}=await import(process.env.CDC_TESTNET_ENTRY || '../index.mjs');
const base=CDC.assets.id('CDCDEBT'),quote=CDC.assets.id('CDCPLEDGE');
await CDC.wallet('issuer-funding');
function participant(){
 process.env.CURVE_HOME=mkdtempSync(join(tmpdir(),'cdc-testnet-finance-user-'));
 return CDC.usingAsset(base);
}
const lender=participant(),borrower=participant();
for(const person of [lender,borrower]){
 await person.assets.trust(base,'100');
 await person.assets.trust(quote,'100');
 await CDC.assets.issue('CDCDEBT','10',await person.account());
 await CDC.assets.issue('CDCPLEDGE','10',await person.account());
}
const loan=await lender.securedloan('testnet-loan',{
 beneficiary:await borrower.account(),quote,amount:'1',goal:'2',interest:100,duration:'1 day'
});
const debt=await borrower.join('testnet-debt',loan.id);
await loan.fund();await debt.borrow();await debt.repay();
assert.equal(await loan.status(),3);
assert.equal(await loan.collectable(),'1.0100000');
assert.equal(await borrower.assets.balance(quote),'10.0000000');
await loan.collect();
assert.equal(await loan.collected(),true);
assert.equal(await lender.assets.balance(base),'10.0100000');
assert.equal(await borrower.assets.balance(base),'9.9900000');
const pool=await lender.liquiditypool('testnet-pool',{quote,fee:30});
await pool.deposit('2','2','1.9');
const swapper=await borrower.join('testnet-swap',pool.id);
const swapped=await swapper.swap(true,'0.1','0.08');
assert(BigInt(swapped.replace('.',''))>800000n);
await pool.withdraw(await pool.balance(),'0.0000001','0.0000001');
const trade=await lender.atomictrade('testnet-trade',{
 beneficiary:await borrower.account(),quote,amount:'1',goal:'1',duration:'1 day'
});
const buyer=await borrower.join('testnet-buyer',trade.id);
await trade.fund();await buyer.accept();
assert.equal(await trade.status(),2);
assert.equal(await trade.balance(),'0.0000000');
const report={network:'Stellar Testnet',source:process.env.GITHUB_SHA??null,verifiedAt:new Date().toISOString(),base,quote,contracts:{securedloan:loan.id,liquiditypool:pool.id,atomictrade:trade.id},checks:['loan custody repayment, collateral release and lender collection','AMM deposit, protected swap and LP withdrawal','atomic two-asset settlement'],swapOutput:swapped,limits:['Smoke paths only; no public-network expiry/default/archival tests','No Mainnet deployment or independent audit']};
writeFileSync('testnet-finance-verification.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
