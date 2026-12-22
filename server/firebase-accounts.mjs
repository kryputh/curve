import {randomUUID,createHash} from 'node:crypto';
import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';

const frontend = 'https://curvein.web.app';
// Pin provider IDs, never mutable usernames, email addresses or project roles.
const ownerIds = new Set([
  'e6734857b1724655413b95962199c56d64a72dcfc6af9c936232f5d6bab05a71',
  'c18fa7b863a5b329c619a45ec1bfe73442b7d2d4f9054cbfc139151465720c8d',
]);
export function isActivityOwner(identity,allowed=ownerIds){
  const provider=identity?.firebase?.sign_in_provider;
  const ids=identity?.firebase?.identities?.[provider];
  return ['google.com','github.com'].includes(provider) && Array.isArray(ids) &&
    ids.some(id=>allowed.has(createHash('sha256').update(provider+':'+id).digest('hex')));
}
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
    req.activityOwner=isActivityOwner(identity);
    const {rows:[account]}=await db.query(
      'SELECT a.id,a.username AS name,a.role FROM account_profiles p JOIN accounts a ON p.account_id=a.id WHERE p.firebase_uid=$1',
      [identity.uid]);
    req.user=account;
    next();
  });
  app.get('/api/owner/activity',async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    if(!req.firebaseUid)return res.sendStatus(401);
    if(!req.activityOwner)return res.sendStatus(403);
    const {rows:accounts}=await db.query(`SELECT a.username FROM account_profiles f
      JOIN accounts a ON a.id=f.account_id ORDER BY lower(a.username),a.username`);
    const {rows:projects}=await db.query(`SELECT p.name,p.domain,p.created_at AS created,a.username AS owner
      FROM projects p LEFT JOIN accounts a ON a.id=p.owner_id
      WHERE NOT p.is_demo ORDER BY p.created_at DESC`);
    res.json({signups:accounts.length,usernames:accounts.map(a=>a.username),projects});
  });
  app.get('/api/auth/profile',async(req,res)=>{
    if(!req.firebaseUid)return res.status(401).json({error:'Sign in first.'});
    const profile=req.user && (await db.query('SELECT photo FROM account_profiles WHERE account_id=$1',[req.user.id])).rows[0];
    res.json({user:req.user??null,photo:profile?.photo??null});
  });
  app.put('/api/auth/profile/photo',async(req,res)=>{
    if(!req.firebaseUid||!req.user)return res.status(401).json({error:'Sign in first.'});
    const photo=req.body?.photo;
    if(photo!==null && (typeof photo!=='string'||photo.length>160000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo))){
      return res.status(400).json({error:'Choose a smaller photo in a supported format.'});
    }
    await db.query('UPDATE account_profiles SET photo=$1 WHERE account_id=$2 AND firebase_uid=$3',[photo,req.user.id,req.firebaseUid]);
    res.json({ok:true});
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
