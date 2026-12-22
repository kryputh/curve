// Run after npm run build with node scripts/check-workspace-navigation.cjs.
// Pass deployed to exercise Firebase Hosting. Auth and API responses are fixtures.
const {playwright}=require('../social-media/scripts/export.cjs')
const assert=require('node:assert/strict')
const fs=require('fs')
const http=require('http')
;(async()=>{
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost')
 const path=require('path'),root=path.resolve('dist')
 let file=path.resolve(root,'.'+url.pathname)
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=root+'/index.html'
 const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream')
 fs.createReadStream(file).pipe(res)
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const b=await playwright().chromium.launch({channel:'chrome',headless:true})
try{
const base=process.argv.includes('deployed')?'https://curvein.web.app':'http://127.0.0.1:'+server.address().port
const p=await b.newPage({viewport:{width:1300,height:780},deviceScaleFactor:.58})
p.setDefaultTimeout(15000)
p.on('pageerror',e=>console.log('error',e.message.slice(0,100)))
await p.goto(base+'/',{waitUntil:'domcontentloaded'})
await p.locator('#traffic-hero h1').waitFor()
console.log('Signed out landing OK')
await p.goto(base+'/login',{waitUntil:'domcontentloaded'});await p.setViewportSize({width:1366,height:800})
const {apiKey,appId}=require('../src/connected/firebase-web.json')
const user={localId:'test-only',providerUserInfo:[{providerId:'github.com',rawId:'test',photoUrl:base+'/avatars/kryputh.png'}],photoUrl:base+'/avatars/kryputh.png'}
await p.route('https://identitytoolkit.googleapis.com/**',r=>r.fulfill({json:{users:[user]}}))
let photo, project=false, registered=false, count=0, views=0
const owner={id:'1',role:'tenant',name:'test'}
const item={id:'p1',name:'Test project',domain:'example.org',accessRole:'owner',enrollment:'approved',createdAt:'2026-01-01',permissions:{manageMembers:true,configure:true}}
const script='<script defer src="https://example.org/tracker.js" data-website-id="site"></script>'
await p.route('https://curvein-api.onrender.com/**',async r=>{
 const path=new URL(r.request().url()).pathname
 if(path==='/api/auth/profile/photo')photo=r.request().postDataJSON().photo
 if(path==='/api/auth/me')throw Error('Duplicate profile lookup')
 if(path==='/api/projects'&&r.request().method()==='POST'){
   project=true
   return r.fulfill({json:{project:item,apiKey:'fixture-only'}})
 }
 if(path==='/api/projects')await new Promise(r=>setTimeout(r,1200))
 let json={user:owner,projects:project?[item]:[],photo}
 if(path.endsWith('/members'))json={members:[{id:'1',name:'test',role:'owner'}]}
 if(path.endsWith('/invitations'))json={invitations:[]}
 if(path.endsWith('/integration'))json={script:registered?script:null,canProvision:!registered}
 if(path.endsWith('/web')){assert.equal(r.request().method(),'POST');count++;registered=true}
 if(path.endsWith('/overview'))json={metrics:{pageviews:views},sourceStatus:{web:'connected',api:'awaiting-data'},series:[],pages:[]}
 await r.fulfill({json})
})
await p.evaluate(({apiKey,appId,url})=>{
 const key='firebase:authUser:'+apiKey+':[DEFAULT]'
 localStorage.setItem(key,JSON.stringify({uid:'test-only',photoURL:url,providerData:[],emailVerified:true,isAnonymous:false,stsTokenManager:{accessToken:'fixture',refreshToken:'fixture',expirationTime:Date.now()+600000},apiKey,appName:'[DEFAULT]'}))
},{apiKey,appId,url:user.photoUrl})
await p.addInitScript(()=>{window.flashes=false;new MutationObserver(()=>{if(document.querySelector('#traffic-hero'))window.flashes=true}).observe(document,{childList:true,subtree:true})})
await p.goto(base+'/',{waitUntil:'domcontentloaded'})
await p.waitForSelector('[aria-label="Loading workspace"]')
await p.waitForSelector('[aria-label="Change profile picture"]')
assert.equal(await p.evaluate(()=>location.pathname+location.hash),'/app#overview')
assert.equal(await p.evaluate(()=>window.flashes),false)
assert.equal(await p.locator('.session-subtitle').textContent(),'Account owner')
await p.getByRole('button',{name:'Session options'}).click()
await p.getByText('test · Account owner',{exact:true}).waitFor()
await p.keyboard.press('Escape')
console.log('Root to workspace and account menu OK')

console.log('label',await p.locator('.session-subtitle').textContent())
await p.evaluate(()=>{
 window.nav=[]
 window.side=document.querySelector('.curve-sidebar')
 document.addEventListener('click',e=>{window.t=performance.now()},true)
 new MutationObserver(()=>{
 if(document.querySelector('[aria-label="Loading workspace"]'))window.nav.push('workspace loader')
 const title=document.title
 if(window.titleLast!==title){
 window.titleLast=title
 const start=window.t
 if(start)requestAnimationFrame(()=>requestAnimationFrame(()=>window.nav.push([title,Math.round(performance.now()-start),window.side===document.querySelector('.curve-sidebar')])))
 }
 }).observe(document.body,{childList:true,subtree:true})
})
p.on('request',r=>{if(r.url().includes('/api/')||r.isNavigationRequest())console.log('req',new URL(r.url()).pathname)})
await p.waitForTimeout(1000)
for(const name of ['Create project','Web analytics','API analytics','Projects','Overview','Create project']){
 const btn=name==='Create project'?p.locator('main .wu-button').filter({hasText:'Create project'}):p.locator('.sidebar-navigation-body button').filter({hasText:name})
 await btn.first().click({timeout:20000})
 await p.waitForFunction(()=>window.nav.some(Array.isArray))
 assert.equal(await p.evaluate(()=>window.side===document.querySelector('.curve-sidebar')&&!window.nav.includes('workspace loader')),true);console.log(name,await p.evaluate(()=>[location.hash,document.title,document.querySelector('.curve-scroll-content')?.innerText.slice(0,46),window.nav.splice(0)]))
}

const go=async name=>p.locator('.sidebar-navigation-body button').filter({hasText:name}).first().click()
const website=async()=>p.locator('button[aria-label^="Website tracking"]').first().click()
await go('Team & access')
await p.locator('.team-member-name').filter({hasText:'test'}).first().waitFor()
console.log('Personal owner visible')
await go('Integrations');await website()
await p.getByText('Create a project first',{exact:true}).waitFor()
assert.equal(count,0)
console.log('Missing domain gate OK')
await p.locator('main .wu-button').filter({hasText:'Create project'}).first().click()
const submit=()=>p.locator('main form button[type=submit]').click()
await p.getByPlaceholder('Orbit Payments').fill('Test project')
await submit()
await p.getByPlaceholder('app.example.org').fill('example.org')
for(let i=0;i<4;i++)await submit()
await p.getByText('Save your project key',{exact:true}).waitFor()
await p.waitForTimeout(1550)
await p.locator('.cs-key input[type=checkbox]').check()
await p.locator('.cs-key button.action.primary').click()
console.log('First project key retained and setup opened')
await p.getByLabel('Copy tracking script').first().waitFor()
assert.equal(count,1)
await p.getByRole('button',{name:'Codex'}).click()
assert.ok((await p.locator('.iflow-install-bar').innerText()).includes('example.org'))
await p.locator('.iflow-btn.is-primary').click()
await p.getByText('Check for data',{exact:true}).click()
await p.getByText(/Check again/).waitFor()
views=3
await p.getByText(/Check again/).click()
await p.getByText('Website tracking connected',{exact:true}).waitFor()
await go('Team & access')
await p.locator('.team-member-name').filter({hasText:'test'}).first().waitFor()
await p.waitForTimeout(600)
assert.equal(await p.locator('.team-member-name').count(),1)
await go('Integrations');await website()
await p.getByLabel('Copy tracking script').first().waitFor()
assert.equal(count,1)
console.log('Owner dedup, automatic website provisioning, prompt, zero/positive data, reuse OK')
}finally{await b.close();server.close()}
})()
