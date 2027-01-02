import {Asset,StrKey} from '@stellar/stellar-sdk';
export function parseAsset(id){
 if(id==='XLM')return Asset.native();
 if(typeof id!=='string'||!/^[a-zA-Z0-9]{1,12}:G[A-Z2-7]{55}$/.test(id))throw Error('Use XLM or CODE:ISSUER.');
 const [code,issuer]=id.split(':');
 if(!StrKey.isValidEd25519PublicKey(issuer))throw Error('Invalid issuer.');
 return new Asset(code,issuer);
}
