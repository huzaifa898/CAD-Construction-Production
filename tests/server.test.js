'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const net=require('node:net');
const {setTimeout:pause}=require('node:timers/promises');
const ROOT=path.join(__dirname,'..');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cad-website-test-'));
let server,origin='',csrf='',cookie='';
async function call(p,{method='GET',json=null,body,headers={}}={}){
  const h={...headers};
  if(json!==null){body=JSON.stringify(json);h['content-type']='application/json';}
  if(cookie)h.cookie=cookie;
  if(csrf&&method!=='GET'&&!Object.keys(h).some(k=>k.toLowerCase()==='x-csrf-token'))h['X-CSRF-Token']=csrf;
  const res=await fetch(origin+p,{method,body,headers:h});
  const ct=res.headers.get('content-type')||'';
  const val=ct.includes('application/json')?await res.json():await res.text();
  return {status:res.status,value:val,headers:res.headers};
}
function form(fields,files=[]){
  const f=new FormData();for(const [k,v]of Object.entries(fields))f.set(k,v);
  for(const [field,name,bytes,type]of files)f.append(field,new Blob([bytes],{type}),name);
  return f;
}
test.before(async()=>{
  const probe=net.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  origin=`http://127.0.0.1:${port}`;
  const env={...process.env,PORT:String(port),HOST:'127.0.0.1',SITE_URL:origin,DATA_DIR:dir,SITE_LIVE:'false',COOKIE_SECURE:'false',LEGAL_APPROVED:'false'};
  const creator=spawn(process.execPath,['scripts/create-admin.js'],{cwd:ROOT,env:{...env,CAD_ADMIN_EMAIL:'qa@example.test',CAD_ADMIN_PASSWORD:'Test-Password-Strong-2026!'},stdio:'pipe'});
  const code=await new Promise(r=>creator.on('exit',r));assert.equal(code,0);
  server=spawn(process.execPath,['server.js'],{cwd:ROOT,env,stdio:'pipe'});
  let ok=false;
  for(let i=0;i<50;i++){await pause(100);try{const r=await fetch(origin+'/api/health');if(r.status===200){ok=true;break;}}catch(_){}}
  assert.equal(ok,true,'backend did not start');
});
test.after(()=>{if(server)server.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});});

test('Public pages use clean routes and safe pre-launch indexing',async()=>{
  for(const p of ['/','/about','/services','/projects','/contact','/careers','/privacy-policy','/admin','/projects/courtyard-residences']){
    const r=await call(p);assert.equal(r.status,200,p);assert.match(r.value,/CAD Construction/);assert.match(r.value,/noindex,nofollow/);
    assert.ok(r.headers.get('content-security-policy'));assert.ok(r.value.includes('<link rel="canonical"'));
  }
  const robots=await call('/robots.txt');assert.match(robots.value,/Disallow: \/|Disallow:\s*\//);
  const sitemap=await call('/sitemap.xml');assert.equal(sitemap.status,200);
  assert.ok(!sitemap.value.includes('courtyard-residences'),'unverified sample must not appear in sitemap');
  assert.equal((await call('/does-not-exist')).status,404);
});
test('Public API, content are accessible but admin content requires login',async()=>{
  assert.equal((await call('/api/health')).value.ok,true);
  assert.equal((await call('/api/content')).value.brand,'CAD Construction');
  assert.equal((await call('/api/config')).value.emailNotificationsConnected,false);
  assert.equal((await call('/api/admin/draft')).status,401);
  assert.equal((await call('/api/admin/overview')).status,401);
});
test('Invalid and cross-origin requests rejected',async()=>{
  assert.equal((await call('/api/newsletter',{method:'POST',json:{email:'notmail',consent:true}})).status,400);
  assert.equal((await call('/api/newsletter',{method:'POST',json:{email:'abc@example.com',consent:true},headers:{Origin:'https://other.example.com'}})).status,403);
  const f=form({name:'A',email:'bad',message:'Hi',consent:'yes'});
  assert.equal((await call('/api/contact',{method:'POST',body:f})).status,400);
});
test('Newsletter stores subscriber, consent and prevents duplicate rows',async()=>{
  let r=await call('/api/newsletter',{method:'POST',json:{email:'Subscriber@Example.com',consent:true}});
  assert.equal(r.status,201);assert.equal(r.value.ok,true);
  r=await call('/api/newsletter',{method:'POST',json:{email:'subscriber@example.com',consent:true}});
  assert.equal(r.status,201);
});
test('Contact enquiry with attachment is stored and validated',async()=>{
  const f=form({name:'Sample Partner',email:'partner@example.com',phone:'+923001234567',company:'A Company',projectType:'Commercial',requirement:'General Construction',location:'Islamabad',message:'Please contact me about a commercial building.',consent:'yes'},[['attachments','brief.pdf',Buffer.from('%PDF-1.4\nvalid sample PDF\n'),'application/pdf']]);
  const r=await call('/api/contact',{method:'POST',body:f});assert.equal(r.status,201,JSON.stringify(r.value));assert.match(r.value.id,/^[a-f0-9-]{36}$/);
  const fake=form({name:'Client',email:'c@example.com',projectType:'Residential',requirement:'Design & Build',message:'A project',consent:'yes'},[['attachments','bad.pdf',Buffer.from('not a PDF'),'application/pdf']]);
  assert.equal((await call('/api/contact',{method:'POST',body:fake})).status,400);
});
test('Career application stores DOCX and requires valid consent',async()=>{
  const f=form({name:'Candidate',email:'person@example.com',phone:'+923001234567',role:'General application',linkedin:'',note:'Experienced engineer',consent:'yes'},[['cv','resume.docx',fs.readFileSync(path.join(__dirname,'fixtures','sample-cv.docx')),'application/vnd.openxmlformats-officedocument.wordprocessingml.document']]);
  const r=await call('/api/careers',{method:'POST',body:f});assert.equal(r.status,201,JSON.stringify(r.value));
  assert.equal((await call('/api/careers',{method:'POST',body:form({name:'Candidate',email:'person@example.com',phone:'1234',role:'General application',consent:'yes'})})).status,400);
});
test('Session login, CSRF and published drafts',async()=>{
  const bad=await call('/api/admin/login',{method:'POST',json:{email:'qa@example.test',password:'wrong-password'}});assert.equal(bad.status,401);
  const login=await call('/api/admin/login',{method:'POST',json:{email:'qa@example.test',password:'Test-Password-Strong-2026!'}});
  assert.equal(login.status,200,JSON.stringify(login.value));
  cookie=login.headers.get('set-cookie').split(';')[0];csrf=login.value.csrf;
  assert.match(login.headers.get('set-cookie'),/HttpOnly/);
  const me=await call('/api/admin/me');assert.equal(me.value.authenticated,true);
  const old=await call('/api/content');
  const draft=await call('/api/admin/draft');draft.value.heroTitle='QA Publishing Workflow';
  let r=await call('/api/admin/draft',{method:'PUT',json:draft.value,headers:{'X-CSRF-Token':'wrong'}});assert.equal(r.status,403);
  r=await call('/api/admin/draft',{method:'PUT',json:draft.value});assert.equal(r.status,200,JSON.stringify(r.value));
  assert.equal((await call('/api/content')).value.heroTitle,old.value.heroTitle,'draft leaked publicly');
  r=await call('/api/admin/publish',{method:'POST',json:{}});assert.equal(r.status,200,JSON.stringify(r.value));
  assert.ok(r.value.launchIssues.length>0);
  assert.equal((await call('/api/content')).value.heroTitle,'QA Publishing Workflow');
});
test('Private dashboard includes real records, attachments are authorized',async()=>{
  const overview=await call('/api/admin/overview');assert.equal(overview.status,200);
  assert.equal(overview.value.counts.enquiries,1);
  assert.equal(overview.value.counts.applications,1);
  assert.equal(overview.value.counts.subscribers,1);
  const att=overview.value.enquiries[0].attachments[0].id;
  const file=await call(`/api/admin/attachments/${att}`);assert.equal(file.status,200);
  assert.equal(file.headers.get('content-type'),'application/pdf');
  const id=overview.value.enquiries[0].id;
  assert.equal((await call(`/api/admin/enquiries/${id}/status`,{method:'PATCH',json:{status:'in_progress'}})).status,200);
  assert.equal((await call('/api/admin/overview')).value.enquiries[0].status,'in_progress');
  const csv=await call('/api/admin/subscribers.csv');assert.equal(csv.status,200);assert.match(csv.value,/subscriber@example.com/);
  assert.equal((await call('/api/admin/preflight')).value.siteLive,false);
});
test('Editorial uploads limited to vetted formats and accessible as public media',async()=>{
  const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const r=await call('/api/admin/media',{method:'POST',body:form({alt:'Image description'},[['image','image.png',png,'image/png']])});
  assert.equal(r.status,201,JSON.stringify(r.value));
  assert.ok(r.value.url.startsWith('/media/'));
  const img=await call(r.value.url);assert.equal(img.status,200);
  assert.equal(img.headers.get('content-type'),'image/png');
  assert.equal((await call('/api/admin/media',{method:'POST',body:form({},[['image','wrong.svg',Buffer.from('<svg/>'),'image/svg+xml']])})).status,400);
});
test('Administrator can create editor; editor cannot create accounts',async()=>{
  let r=await call('/api/admin/users',{method:'POST',json:{email:'editor@example.com',password:'Test-Editor-Password-123',role:'editor'}});
  assert.equal(r.status,201,JSON.stringify(r.value));
  const editor=await fetch(origin+'/api/admin/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'editor@example.com',password:'Test-Editor-Password-123'})});
  assert.equal(editor.status,200);
  const b=await editor.json(),edCookie=editor.headers.get('set-cookie').split(';')[0];
  r=await fetch(origin+'/api/admin/users',{method:'POST',headers:{'content-type':'application/json','x-csrf-token':b.csrf,'cookie':edCookie},body:JSON.stringify({email:'bad@example.com',password:'Test-Test-Test-123',role:'administrator'})});
  assert.equal(r.status,403);
});
test('Can change own password and logout invalidates session',async()=>{
  let r=await call('/api/admin/password',{method:'POST',json:{current:'Test-Password-Strong-2026!',next:'Updated-Password-2026!'}});assert.equal(r.status,200);
  r=await call('/api/admin/logout',{method:'POST',json:{}});assert.equal(r.status,200);
  assert.equal((await call('/api/admin/me')).value.authenticated,false);
  assert.equal((await call('/api/admin/overview')).status,401);
  const re=await call('/api/admin/login',{method:'POST',json:{email:'qa@example.test',password:'Updated-Password-2026!'}});assert.equal(re.status,200);
});
