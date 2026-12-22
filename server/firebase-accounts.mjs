import {randomUUID} from 'node:crypto';
import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';

const frontend = 'https://curvein.web.app';
let verifier;
async function verify(token) {
  verifier ??= getAuth(initializeApp({projectId:'curvedapp'},'curve-web'));
  return verifier.verifyIdToken(token);
}

export function browserOrigin(req,res,next) {
  if (req.headers.origin !== frontend || !req.path.startsWith('/api/')) return false;
  res.vary('Origin');
  res.set('Access-Control-Allow-Origin',frontend);
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE');
    res.set('Access-Control-Allow-Headers','Content-Type,X-Curve-Identity');
    res.sendStatus(204);
  } else if (!req.get('X-Curve-Identity') || req.headers.cookie) {
    res.status(401).json({error:'Sign in to continue.'});
  } else next();
  return true;
}

export function mountFirebaseAccounts(app,db,verifyIdentity=verify) {
  app.use('/api',async(req,res,next)=>{
    const token=req.get('X-Curve-Identity');
    if(!token)return next();
    let identity;
    try {
      identity=await verifyIdentity(token);
    } catch(error) {
      if(error.code==='app/network-error')return res.status(503).json({error:'Sign-in temporarily unavailable.'});
      return res.status(401).json({error:'Sign in again to continue.'});
    }
    if(!identity.uid || !['google.com','github.com'].includes(identity.firebase?.sign_in_provider)){
      return res.status(403).json({error:'Choose Google or GitHub.'});
    }
    req.firebaseUid=identity.uid;
    const {rows:[account]}=await db.query(
      'SELECT a.id,a.username AS name,a.role FROM account_profiles p JOIN accounts a ON p.account_id=a.id WHERE p.firebase_uid=$1',
      [identity.uid]);
    req.user=account;
    next();
  });
  app.get('/api/auth/profile',(req,res)=>{
    if(!req.firebaseUid)return res.status(401).json({error:'Sign in first.'});
    res.json({user:req.user??null});
  });
  app.post('/api/auth/profile',async(req,res)=>{
    if(!req.firebaseUid)return res.status(401).json({error:'Sign in first.'});
    if(req.user)return res.json({user:req.user});
    const {username,goal,referral}=req.body??{};
    const name=typeof username==='string'?username.trim().toLowerCase():'';
    if(!/^[a-z0-9][a-z0-9_.-]{2,47}$/.test(name))
      return res.status(400).json({error:'Use 3–48 letters, numbers, dots, underscores or hyphens. Start with a letter or number.'});
    if(!['web','api','both'].includes(goal)||!['stellar','friend','social','search','other','skip'].includes(referral))
      return res.status(400).json({error:'Select a goal and a referral option.'});
    const id=randomUUID();
    try{
      await db.transaction(async tx=>{
        // No password credential is issued to a provider account.
        await tx.query("INSERT INTO accounts(id,username,role,salt,password_hash) VALUES($1,$2,'tenant','','')",[id,name]);
        await tx.query('INSERT INTO account_profiles(account_id,firebase_uid,goal,referral) VALUES($1,$2,$3,$4)',[id,req.firebaseUid,goal,referral]);
      });
    }catch(error){
      if(error.code==='23505')return res.status(409).json({error:'Username unavailable. Choose another or refresh if you already finished setup.'});
      throw error;
    }
    res.status(201).json({user:{id,name,role:'tenant'}});
  });
}
