'use strict';
/** CAD Construction: dependency-free Node >=22.16 + SQLite website server.
 * Important: use HTTPS at the public edge. See README and SECURITY.md.
 */
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const {initDatabase} = require('./lib/database');
const {uuid,token,sha256,passwordHash,verifyPassword,validEmail,safeText,strongPassword,safePath} = require('./lib/security');

const ROOT=__dirname;
const PUBLIC=path.join(ROOT,'public');
const DIR=path.resolve(process.env.DATA_DIR || path.join(ROOT,'runtime'));
const siteUrl=process.env.SITE_URL || 'http://localhost:8080';
const LIVE=process.env.SITE_LIVE==='true';
const LEGAL_APPROVED=process.env.LEGAL_APPROVED==='true';
const COOKIE_SECURE=process.env.COOKIE_SECURE==='true';
const TRUST_PROXY=process.env.TRUST_PROXY==='true';
const PORT=Number(process.env.PORT || 8080);
const HOST=process.env.HOST || '127.0.0.1';
const RESEND_KEY=process.env.RESEND_API_KEY||'';
const MAIL_TO=process.env.MAIL_TO||'';
const MAIL_FROM=process.env.MAIL_FROM||'';
const MAILCHIMP_KEY=process.env.MAILCHIMP_API_KEY||'';
const MAILCHIMP_LIST=process.env.MAILCHIMP_LIST_ID||'';
const MAILCHIMP_DC=process.env.MAILCHIMP_DC||'';
const GA_ID=process.env.GA_MEASUREMENT_ID||'';
const db=initDatabase(DIR,path.join(ROOT,'data','site-content.json'));
const limits=new Map();
const rateLimit=(key,max,windowMs)=>{
  const now=Date.now();let x=limits.get(key);
  if(!x||x.until<now){x={count:0,until:now+windowMs};limits.set(key,x);}
  return ++x.count<=max;
};
setInterval(()=>{for(const [k,v] of limits){if(v.until<Date.now())limits.delete(k)}db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());},3600000).unref();

class HttpError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(code,message)=>{throw new HttpError(code,message);};
const json=(res,code,obj,headers={})=>send(res,code,JSON.stringify(obj),{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const xml=s=>esc(s);
const utc=()=>new Date().toISOString();
const bool=s=>s==='true'||s===true;
function send(res,code,body,headers={}) {
  const head={...headers};
  if(typeof body==='string'&&String(head['Content-Type']||'').startsWith('text/html')){
    const ld=body.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if(ld){
      const digest=crypto.createHash('sha256').update(ld[1]).digest('base64');
      head['Content-Security-Policy']=(head['Content-Security-Policy']||"default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://www.google-analytics.com https://analytics.google.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'").replace("script-src 'self'",`script-src 'self' 'sha256-${digest}'`);
    }
  }
  res.writeHead(code,{'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin',
    'X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy':"default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https://www.google-analytics.com https://analytics.google.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    ...(COOKIE_SECURE?{'Strict-Transport-Security':'max-age=31536000; includeSubDomains'}:{}),...head});
  res.end(body);
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.ico':'image/x-icon','.json':'application/json; charset=utf-8'};
function rawCookie(req,name){const found=String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='));return found?decodeURIComponent(found.slice(name.length+1)):'';}
function session(req) {
  const t=rawCookie(req,'cad_session');if(!t)return null;
  const row=db.prepare(`SELECT s.csrf,s.expires_at,u.id,u.email,u.role FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token_hash=?`).get(sha256(t));
  return row&&row.expires_at>Date.now()?row:null;
}
function requireUser(req,res,roles=['administrator','editor']) {
  const s=session(req);
  if(!s)fail(401,'Sign in to manage CAD Construction.');
  if(!roles.includes(s.role))fail(403,'You do not have access to this action.');
  if(!['GET','HEAD'].includes(req.method)&&req.headers['x-csrf-token']!==s.csrf)fail(403,'Security token missing or expired. Refresh the admin page.');
  return s;
}
function originCheck(req) {
  if(['GET','HEAD','OPTIONS'].includes(req.method))return;
  const origin=req.headers.origin;
  if(origin){
    let originHost;try{originHost=new URL(origin).host;}catch(_){fail(403,'Invalid request origin.');}
    if(originHost!==req.headers.host)fail(403,'Cross-site requests are not allowed.');
  } else if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Cross-site requests are not allowed.');
}
function clientIP(req){
  // Trust forwarding headers only when configured for a private reverse proxy.
  if(TRUST_PROXY && req.headers['x-forwarded-for'])return String(req.headers['x-forwarded-for']).split(',')[0].trim().slice(0,65);
  return req.socket.remoteAddress || 'unknown';
}
function throttle(req,action,max,ms){if(!rateLimit(action+':'+clientIP(req),max,ms))fail(429,'Too many requests. Please try again later.');}
async function bodyBytes(req,max=1024*1024){
  const size=Number(req.headers['content-length']);if(size>max)fail(413,'Request exceeds the upload limit.');
  let n=0;const chunks=[];
  for await(const chunk of req){n+=chunk.length;if(n>max)fail(413,'Request exceeds the upload limit.');chunks.push(chunk);}
  return Buffer.concat(chunks);
}
async function bodyJSON(req,max=1024*1024){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'JSON content type required.');
  try{return JSON.parse((await bodyBytes(req,max)).toString('utf8'));}catch(e){if(e.status)throw e;fail(400,'Invalid JSON request.');}
}
async function formBody(req,max=42*1024*1024){
  if(!/^multipart\/form-data(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'Multipart form data required.');
  const body=await bodyBytes(req,max);
  try{return await new Request('http://localhost/',{method:'POST',headers:{'content-type':req.headers['content-type']},body}).formData();}catch(_){fail(400,'Invalid form upload.');}
}
const field=(f,key,max=1500)=>safeText(f.get(key),max);
const normalizedEmail=v=>safeText(v,254).toLowerCase();
function fileType(file,allowed,max) {
  if(!file||typeof file.arrayBuffer!=='function'||file.size===0)fail(400,'A valid file is required.');
  if(file.size>max)fail(413,'The selected file is too large.');
  const ext=path.extname(String(file.name||'')).toLowerCase();
  if(!allowed.includes(ext))fail(400,'Unsupported file extension.');
  const extMime={'.pdf':'application/pdf','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.doc':'application/msword','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','.webp':'image/webp'};
  if(!extMime[ext])fail(400,'Unsupported file type.');
  return {ext,mime:extMime[ext]};
}
async function storeUpload(file,allowed,max,area='private-uploads') {
  const {ext,mime}=fileType(file,allowed,max);const buf=Buffer.from(await file.arrayBuffer());
  const isPdf=buf.subarray(0,5).toString()==='%PDF-';
  const isJpg=buf.length>3&&buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff;
  const isPng=buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const isDocx=(()=>{
    if(!buf.subarray(0,4).equals(Buffer.from([80,75,3,4])))return false;
    const files=new Set();
    for(let off=0;off+46<buf.length;off++){
      if(buf.readUInt32LE(off)!==0x02014b50)continue;
      const len=buf.readUInt16LE(off+28),extra=buf.readUInt16LE(off+30),comment=buf.readUInt16LE(off+32);
      if(off+46+len+extra+comment>buf.length)return false;
      const name=buf.subarray(off+46,off+46+len).toString('utf8');files.add(name);
      off+=45+len+extra+comment;
    }
    return files.has('[Content_Types].xml')&&files.has('word/document.xml')&&!([...files].some(s=>/vbaProject\.bin$/i.test(s)));
  })();
  const isDoc=buf.subarray(0,8).equals(Buffer.from([208,207,17,224,161,177,26,225]));
  const isWebp=buf.subarray(0,4).toString()==='RIFF'&&buf.subarray(8,12).toString()==='WEBP';
  if(!({'.pdf':isPdf,'.jpg':isJpg,'.jpeg':isJpg,'.png':isPng,'.doc':isDoc,'.docx':isDocx,'.webp':isWebp}[ext]))fail(400,`File contents do not match the ${ext} extension.`);
  const stored=uuid()+ext;
  await fsp.writeFile(path.join(DIR,area,stored),buf,{flag:'wx',mode:0o600});
  return {id:uuid(),original_name:String(file.name||'file').replace(/[\\/\x00-\x1f]/g,'').slice(0,180),stored_name:stored,mime,size:buf.length};
}
const content=(kind='published')=>JSON.parse(db.prepare('SELECT '+kind+' FROM site_content WHERE id=1').get()[kind]);
function validateContent(x){
  if(!x||typeof x!=='object'||typeof x.brand!=='string'||!Array.isArray(x.projects)||!Array.isArray(x.services)||!x.images||typeof x.images!=='object')fail(400,'The site content is incomplete.');
  if(x.projects.length>2000||x.services.length>40||Object.keys(x.images).length>250)fail(400,'Too many content entries.');
  if(JSON.stringify(x).length>800000)fail(413,'Site content exceeds the supported size.');
  const ids=new Set();for(const p of x.projects){
    if(!p||!p.id||!/^[a-z0-9-]{1,100}$/.test(p.id)||ids.has(p.id))fail(400,'Project slugs must be unique lowercase identifiers.');ids.add(p.id);
    if(!['Residential','Commercial','Institutional'].includes(p.sector))fail(400,'Project sector is not valid.');
  }
  for(const [key,img] of Object.entries(x.images)){
    if(!/^[a-z0-9_-]{1,70}$/.test(key)||typeof img?.alt!=='string'||!img.alt.trim())fail(400,'Every image requires a valid key and alternative text.');
    const src=img.src||'';
    if(src&&!(/^(?:https:\/\/[^\s]+|\/?(?:assets|media)\/[a-zA-Z0-9_./-]+)$/).test(src))fail(400,'Images must use approved relative paths or HTTPS URLs.');
  }
  if(x.seo){for(const [key,v] of Object.entries(x.seo)){if(!safePath(key)||typeof v!=='object'||String(v.title||'').length>120||String(v.description||'').length>260)fail(400,'Invalid SEO metadata entry.');}}
  for(const p of x.projects){if(p.imageUrl&&!/^https:\/\/[^\s]{1,2000}$/.test(p.imageUrl)&&!/^\/media\/[a-zA-Z0-9_.-]+$/.test(p.imageUrl))fail(400,'Invalid project image URL.');}
  return x;
}
function preflight(c){
  const issues=[];
  if(!LEGAL_APPROVED||!String(c.privacyPolicyText||'').trim()||!String(c.termsConditionsText||'').trim())issues.push('Approve and provide both legal policies; set LEGAL_APPROVED=true after sign-off.');
  if(!c.contact?.email||!validEmail(c.contact.email)||!c.contact?.address)issues.push('Confirm and publish company email and office address.');
  if(!c.contact?.phone)issues.push('Verify the company telephone number.');
  if(!c.socials?.linkedin)issues.push('Provide and verify the official LinkedIn profile URL.');
  if((c.stats||[]).slice(0,2).some(s=>!String(s.number||'').trim()))issues.push('Provide confirmed figures for years of experience and projects delivered.');
  if((c.stats||[]).some(s=>s.note?.toLowerCase().includes('pending')))issues.push('Approve company statistics and remove placeholder notes.');
  if(!(c.projects||[]).some(p=>p.verified===true))issues.push('At least one verified real project with approved images is required.');
  if((c.projects||[]).some(p=>p.verified!==true||!p.imageUrl||/illustrative|sample/i.test(p.status||'')))issues.push('Replace all illustrative project records with verified projects and approved cover images.');
  return issues;
}
function afterCreated(parent,id,uploaded){
  const sql=db.prepare('INSERT INTO attachments(id,parent_type,parent_id,original_name,stored_name,mime,size,created_at) VALUES (?,?,?,?,?,?,?,?)');
  for(const f of uploaded)sql.run(f.id,parent,id,f.original_name,f.stored_name,f.mime,f.size,utc());
}
async function sendEmail(to,subject,text){
  const result=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:'Bearer '+RESEND_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:MAIL_FROM,to:[to],subject,text}),signal:AbortSignal.timeout(9000)
  });
  if(!result.ok)throw new Error('Email provider returned '+result.status);
}
async function notify(kind,row){
  const table=kind==='enquiry'?'enquiries':'applications';
  if(!RESEND_KEY||!validEmail(MAIL_FROM)||!validEmail(MAIL_TO))return;
  try{
    const safe=(s)=>String(s||'').replace(/[\r\n]+/g,' ').slice(0,1500);
    const details=Object.entries(row).filter(([k])=>!['id','files'].includes(k)).map(([k,v])=>`${k}: ${safe(v)}`).join('\n');
    await sendEmail(MAIL_TO,`CAD Construction: new ${kind} (${row.id.slice(0,8)})`,details+'\n\nAttachments can be downloaded securely from the CAD admin dashboard.');
    db.prepare(`UPDATE ${table} SET notification_status='sent' WHERE id=?`).run(row.id);
    if(validEmail(row.email)){
      try{await sendEmail(row.email,kind==='enquiry'?'CAD Construction — Enquiry received':'CAD Construction — Application received',
       `Thank you for contacting CAD Construction. We have received your ${kind==='enquiry'?'project enquiry':'job application'} (reference ${row.id}).\n\nThis is an automatic receipt confirmation, not a commitment to a specific response time.`);
      }catch(e){console.warn('[email] Staff notified but acknowledgement could not be delivered:',e.message);}
    }
  }catch(e){console.warn('[email] Saved '+kind+' '+row.id+'; notification still pending:',e.message);}
}
async function mailchimpSync(email){
  if(!MAILCHIMP_KEY||!MAILCHIMP_DC||!MAILCHIMP_LIST)return false;
  try{
    const id=crypto.createHash('md5').update(email).digest('hex');
    const r=await fetch(`https://${MAILCHIMP_DC}.api.mailchimp.com/3.0/lists/${encodeURIComponent(MAILCHIMP_LIST)}/members/${id}`,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('cad:'+MAILCHIMP_KEY).toString('base64')},body:JSON.stringify({email_address:email,status_if_new:'pending'}),signal:AbortSignal.timeout(9000)});
    return r.ok;
  }catch(e){console.warn('[newsletter] Stored subscriber; sync pending:',e.message);return false;}
}
function adminListTable(table,limit=50){return db.prepare(`SELECT * FROM ${table} ORDER BY created_at DESC LIMIT ?`).all(limit);}
function attachmentList(parent,ids){const stmt=db.prepare('SELECT id,parent_type,parent_id,original_name,mime,size FROM attachments WHERE parent_type=? AND parent_id=?');return ids.map(row=>({...row,attachments:stmt.all(parent,row.id)}));}
const csvEscape=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
const csvRows=(rows,cols)=>[cols.join(','),...rows.map(row=>cols.map(k=>csvEscape(row[k])).join(','))].join('\r\n');

async function handleApi(req,res,url){
  const p=url.pathname;originCheck(req);
  if(p==='/api/health'&&req.method==='GET')return json(res,200,{ok:true,service:'cad-construction',database:'ready'});
  if(p==='/api/config'&&req.method==='GET')return json(res,200,{emailNotificationsConnected:!!(RESEND_KEY&&MAIL_FROM&&MAIL_TO),newsletterProviderConnected:!!(MAILCHIMP_KEY&&MAILCHIMP_DC&&MAILCHIMP_LIST),analyticsId:/^G-[A-Z0-9]+$/.test(GA_ID)?GA_ID:'',siteLive:LIVE});
  if(p==='/api/content'&&req.method==='GET')return json(res,200,content());
  if(p==='/api/contact'&&req.method==='POST'){
    throttle(req,'contact',6,60*60*1000);
    const f=await formBody(req,35*1024*1024);
    if(field(f,'website'))return json(res,200,{ok:true,message:'Thank you for contacting us.'}); // honeypot
    const row={id:uuid(),name:field(f,'name',120),email:normalizedEmail(f.get('email')),phone:field(f,'phone',60),company:field(f,'company',180),projectType:field(f,'projectType',30),requirement:field(f,'requirement',100),location:field(f,'location',180),message:field(f,'message',1500)};
    if(!row.name||!validEmail(row.email)||!['Residential','Commercial','Institutional','Other'].includes(row.projectType)||!row.requirement||!row.message||row.message.length>1500||field(f,'consent')!=='yes')fail(400,'Please complete the required fields and accept the privacy notice.');
    const docs=f.getAll('attachments').filter(x=>x && typeof x.arrayBuffer==='function'&&x.size>0);
    if(docs.length>3)fail(400,'Select no more than three attachments.');
    const saved=[];try{
      for(const file of docs)saved.push(await storeUpload(file,['.pdf','.jpg','.jpeg','.png'],10*1024*1024));
      db.exec('BEGIN');try{
        db.prepare(`INSERT INTO enquiries(id,created_at,name,email,phone,company,project_type,requirement,location,message) VALUES (?,?,?,?,?,?,?,?,?,?)`).run(row.id,utc(),row.name,row.email,row.phone,row.company,row.projectType,row.requirement,row.location,row.message);
        afterCreated('enquiry',row.id,saved);db.exec('COMMIT');
      }catch(e){db.exec('ROLLBACK');throw e;}
    }catch(e){for(const f of saved)await fsp.rm(path.join(DIR,'private-uploads',f.stored_name),{force:true});throw e;}
    notify('enquiry',row).catch(()=>{});return json(res,201,{ok:true,id:row.id,message:'Your enquiry was received and securely saved.'});
  }
  if(p==='/api/careers'&&req.method==='POST'){
    throttle(req,'careers',4,60*60*1000);
    const f=await formBody(req,7*1024*1024);
    if(field(f,'website'))return json(res,200,{ok:true,message:'Thank you for applying.'});
    const row={id:uuid(),name:field(f,'name',120),email:normalizedEmail(f.get('email')),phone:field(f,'phone',60),role:field(f,'role',140),linkedin:field(f,'linkedin',300),note:field(f,'note',1500)};
    if(!row.name||!validEmail(row.email)||!row.phone||!row.role||field(f,'consent')!=='yes')fail(400,'Please complete the application and consent fields.');
    const file=f.get('cv');if(!file||typeof file.arrayBuffer!=='function'||file.size===0)fail(400,'Attach your CV (PDF, DOC or DOCX).');
    const uploaded=await storeUpload(file,['.pdf','.doc','.docx'],5*1024*1024);
    try{db.exec('BEGIN');try{
      db.prepare(`INSERT INTO applications(id,created_at,name,email,phone,role,linkedin,note) VALUES (?,?,?,?,?,?,?,?)`).run(row.id,utc(),row.name,row.email,row.phone,row.role,row.linkedin,row.note);
      afterCreated('application',row.id,[uploaded]);db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}}catch(e){await fsp.rm(path.join(DIR,'private-uploads',uploaded.stored_name),{force:true});throw e;}
    notify('application',row).catch(()=>{});return json(res,201,{ok:true,id:row.id,message:'Your application and CV were received securely.'});
  }
  if(p==='/api/newsletter'&&req.method==='POST'){
    throttle(req,'newsletter',12,60*60*1000);
    const data=await bodyJSON(req,4096),email=normalizedEmail(data.email);
    if(!validEmail(email)||data.consent!==true)fail(400,'Enter a valid email and confirm newsletter consent.');
    const existing=db.prepare('SELECT id,status,unsub_token FROM subscribers WHERE email=?').get(email);
    const id=existing?.id||uuid(), unsub=existing?.unsub_token||token();
    if(existing)db.prepare("UPDATE subscribers SET status='subscribed', created_at=?, provider_status='local' WHERE id=?").run(utc(),id);
    else db.prepare('INSERT INTO subscribers(id,email,created_at,unsub_token) VALUES (?,?,?,?)').run(id,email,utc(),unsub);
    mailchimpSync(email).then(ok=>{if(ok)db.prepare("UPDATE subscribers SET provider_status='mailchimp_pending_confirmation' WHERE id=?").run(id);}).catch(()=>{});
    return json(res,201,{ok:true,message:'Your email has been added to the CAD Construction subscriber list.'});
  }
  if(p==='/api/unsubscribe'&&req.method==='POST'){
    throttle(req,'unsubscribe',15,60*60*1000);
    const b=await bodyJSON(req,4096);
    if(typeof b.token!=='string'||b.token.length<30)fail(400,'Invalid unsubscribe request.');
    const result=db.prepare("UPDATE subscribers SET status='unsubscribed' WHERE unsub_token=?").run(b.token);
    return json(res,200,{ok:true,message:result.changes?'You have been unsubscribed.':'This link is no longer valid.'});
  }
  if(p==='/api/events'&&req.method==='POST'){
    throttle(req,'events',120,60*60*1000);
    const b=await bodyJSON(req,4096);
    if(!['page_view','cta_click','contact_submit','career_submit','newsletter_submit'].includes(b.name)||typeof b.path!=='string'||b.path.length>250)fail(400,'Unknown analytics event.');
    db.prepare('INSERT INTO events(name,path,created_at) VALUES (?,?,?)').run(b.name,b.path,utc());
    return json(res,201,{ok:true});
  }
  if(p==='/api/admin/login'&&req.method==='POST'){
    throttle(req,'admin-login',9,15*60*1000);
    const data=await bodyJSON(req,4096),email=normalizedEmail(data.email);
    const u=db.prepare('SELECT * FROM users WHERE email=?').get(email);
    // Comparable CPU work for an unknown account to avoid cheap account enumeration.
    const dummy='86d51b3d5be3a5f2f1846bfdbd4546ea:'+('4'.repeat(128));
    let ok=false;try{ok=verifyPassword(String(data.password||''),u?.password_hash||dummy);}catch(_){}
    if(!u||!ok)fail(401,'Invalid email or password.');
    const t=token(),csrf=token();
    db.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires_at) VALUES (?,?,?,?)').run(sha256(t),u.id,csrf,Date.now()+12*60*60*1000);
    return json(res,200,{ok:true,user:{email:u.email,role:u.role},csrf},{'Set-Cookie':`cad_session=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${COOKIE_SECURE?'; Secure':''}`});
  }
  if(p==='/api/admin/me'&&req.method==='GET'){
    const s=session(req);if(!s)return json(res,200,{authenticated:false});
    return json(res,200,{authenticated:true,email:s.email,role:s.role,csrf:s.csrf});
  }
  if(!p.startsWith('/api/admin/'))fail(404,'API endpoint not found.');
  const s=requireUser(req,res,p==='/api/admin/users' ? ['administrator']:['administrator','editor']);
  if(p==='/api/admin/logout'&&req.method==='POST'){
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha256(rawCookie(req,'cad_session')));
    return json(res,200,{ok:true},{'Set-Cookie':`cad_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${COOKIE_SECURE?'; Secure':''}`});
  }
  if(p==='/api/admin/draft'&&req.method==='GET')return json(res,200,content('draft'));
  if(p==='/api/admin/draft'&&req.method==='PUT'){
    const data=validateContent(await bodyJSON(req,1024*1024));
    db.prepare('UPDATE site_content SET draft=?,draft_updated_at=? WHERE id=1').run(JSON.stringify(data),utc());
    return json(res,200,{ok:true,message:'Draft saved to the server. Visitors still see the published version.'});
  }
  if(p==='/api/admin/publish'&&req.method==='POST'){
    const draft=content('draft');validateContent(draft);
    db.prepare('UPDATE site_content SET published=?,published_at=?,published_version=published_version+1 WHERE id=1').run(JSON.stringify(draft),utc());
    return json(res,200,{ok:true,message:'Content published to the live website database.',launchIssues:preflight(draft)});
  }
  if(p==='/api/admin/preflight'&&req.method==='GET')return json(res,200,{siteLive:LIVE,legalApproved:LEGAL_APPROVED,issues:preflight(content()),emailConnected:!!(RESEND_KEY&&MAIL_TO&&MAIL_FROM),mailchimpConnected:!!(MAILCHIMP_KEY&&MAILCHIMP_DC&&MAILCHIMP_LIST)});
  if(p==='/api/admin/overview'&&req.method==='GET'){
    const count=t=>db.prepare('SELECT COUNT(*) as n FROM '+t).get().n;
    return json(res,200,{counts:{enquiries:count('enquiries'),applications:count('applications'),subscribers:db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE status='subscribed'").get().n,pageViews:db.prepare("SELECT COUNT(*) AS n FROM events WHERE name='page_view'").get().n},
      enquiries:attachmentList('enquiry',adminListTable('enquiries',60)),applications:attachmentList('application',adminListTable('applications',60)),
      subscribers:adminListTable('subscribers',30).map(x=>({id:x.id,email:x.email,created_at:x.created_at,status:x.status,provider_status:x.provider_status}))});
  }
  if((p==='/api/admin/enquiries.csv'||p==='/api/admin/applications.csv'||p==='/api/admin/subscribers.csv')&&req.method==='GET'){
    const table=p.split('/').pop().split('.')[0];
    const cols={enquiries:['id','created_at','name','email','phone','company','project_type','requirement','location','message','status','notification_status'],applications:['id','created_at','name','email','phone','role','linkedin','note','status','notification_status'],subscribers:['id','email','created_at','status','provider_status']}[table];
    const result=db.prepare('SELECT * FROM '+table+' ORDER BY created_at DESC LIMIT 10000').all();
    // Prefix formula-like values to mitigate CSV spreadsheet injection.
    for(const r of result)for(const k of cols)if(typeof r[k]==='string'&&/^[\s]*[=+@\-]/.test(r[k]))r[k]="'"+r[k];
    return send(res,200,'\uFEFF'+csvRows(result,cols),{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="cad-${table}.csv"`,'Cache-Control':'no-store'});
  }
  const attachmentMatch=p.match(/^\/api\/admin\/attachments\/([a-f0-9-]{36})$/);
  if(attachmentMatch&&req.method==='GET'){
    const item=db.prepare('SELECT * FROM attachments WHERE id=?').get(attachmentMatch[1]);if(!item)fail(404,'File not found.');
    const file=path.join(DIR,'private-uploads',item.stored_name);const buf=await fsp.readFile(file);
    return send(res,200,buf,{'Content-Type':item.mime,'Content-Length':String(buf.length),'Content-Disposition':`attachment; filename="${item.original_name.replace(/["\\]/g,'_')}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  }
  const notifyMatch=p.match(/^\/api\/admin\/(enquiries|applications)\/([a-f0-9-]{36})\/notify$/);
  if(notifyMatch&&req.method==='POST'){
    if(!RESEND_KEY||!MAIL_TO||!MAIL_FROM)fail(409,'Email provider is not configured. Set Resend API settings to send notifications.');
    const table=notifyMatch[1],entry=db.prepare('SELECT * FROM '+table+' WHERE id=?').get(notifyMatch[2]);
    if(!entry)fail(404,'Submission not found.');
    await notify(table==='enquiries'?'enquiry':'application',entry);
    const changed=db.prepare('SELECT notification_status FROM '+table+' WHERE id=?').get(entry.id);
    return json(res,200,{ok:changed.notification_status==='sent',status:changed.notification_status});
  }
  const statusMatch=p.match(/^\/api\/admin\/(enquiries|applications)\/([a-f0-9-]{36})\/status$/);
  if(statusMatch&&req.method==='PATCH'){
    const body=await bodyJSON(req,4096);
    if(!['new','in_progress','closed'].includes(body.status))fail(400,'Invalid status.');
    const table=statusMatch[1];const done=db.prepare(`UPDATE ${table} SET status=? WHERE id=?`).run(body.status,statusMatch[2]);
    if(!done.changes)fail(404,'Record not found.');return json(res,200,{ok:true});
  }
  if(p==='/api/admin/media'&&req.method==='POST'){
    throttle(req,'media',25,60*60*1000);
    const f=await formBody(req,8*1024*1024);const file=f.get('image');
    if(!file)fail(400,'Choose an image.');
    const obj=await storeUpload(file,['.jpg','.jpeg','.png','.webp'],6*1024*1024,'public-media');
    return json(res,201,{ok:true,url:'/media/'+obj.stored_name,alt:field(f,'alt',200)});
  }
  if(p==='/api/admin/users'&&req.method==='GET'){
    if(s.role!=='administrator')fail(403,'Administrator access is required.');
    return json(res,200,{users:db.prepare('SELECT id,email,role,created_at FROM users ORDER BY created_at DESC').all()});
  }
  if(p==='/api/admin/users'&&req.method==='POST'){
    if(s.role!=='administrator')fail(403,'Administrator access is required.');
    const data=await bodyJSON(req,4096),email=normalizedEmail(data.email),password=String(data.password||'');
    if(!validEmail(email)||!strongPassword(password)||!['administrator','editor'].includes(data.role))fail(400,'Provide a valid email, 12+ character password and role.');
    if(db.prepare('SELECT id FROM users WHERE email=?').get(email))fail(409,'An account with that email exists.');
    db.prepare('INSERT INTO users(id,email,password_hash,role,created_at) VALUES (?,?,?,?,?)').run(uuid(),email,passwordHash(password),data.role,utc());
    return json(res,201,{ok:true});
  }
  if(p==='/api/admin/password'&&req.method==='POST'){
    const data=await bodyJSON(req,4096),u=db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.id);
    if(!verifyPassword(String(data.current||''),u.password_hash))fail(401,'Current password was incorrect.');
    if(!strongPassword(data.next))fail(400,'New password must have at least 12 characters.');
    db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(passwordHash(data.next),s.id);
    db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(s.id,sha256(rawCookie(req,'cad_session')));
    return json(res,200,{ok:true,message:'Password changed.'});
  }
  fail(404,'Admin endpoint not found.');
}
function searchParams(req){return new URL(req.url,siteUrl);}
function metadata(pathname, c) {
  const p=(c.projects||[]).find(x=>pathname==='/projects/'+x.id);
  const titles={'/':'CAD Construction | Constructing Tomorrow Landmarks','/about':'About CAD Construction','/services':'Construction Services','/projects':'Projects & Portfolio','/our-impact':'Our Impact','/careers':'Careers at CAD Construction','/contact':'Contact CAD Construction','/privacy-policy':'Privacy Policy','/terms-and-conditions':'Terms & Conditions'};
  const custom=c.seo?.[pathname]||{};
  const title=typeof custom.title==='string'&&custom.title.trim()?custom.title.slice(0,110):(p?p.name+' | CAD Construction':(titles[pathname] || 'CAD Construction'));
  const autoDesc=p?.summary || (pathname==='/services'?c.servicesIntro:pathname==='/projects'?c.projectsIntro:pathname==='/about'?c.aboutIntro:pathname==='/contact'?'Get in touch with CAD Construction about your construction and development project.':c.heroIntro) || 'CAD Construction in Pakistan';
  const desc=(typeof custom.description==='string'&&custom.description.trim()?custom.description:autoDesc).slice(0,260);
  const url=siteUrl.replace(/\/$/,'')+pathname;
  return {title,desc,url};
}
function publicHTML(pathname){
  const c=content(),m=metadata(pathname,c);
  const file=fs.readFileSync(path.join(PUBLIC,'index.html'),'utf8');
  const safeTitle=esc(m.title),safeDesc=esc(m.desc),safeUrl=esc(m.url);
  let html=file.replace(/<title>[\s\S]*?<\/title>/,'<title>'+safeTitle+'</title>')
    .replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+safeDesc+'">')
    .replace('</head>',`<link rel="canonical" href="${safeUrl}"><meta property="og:type" content="website"><meta property="og:title" content="${safeTitle}"><meta property="og:description" content="${safeDesc}"><meta property="og:url" content="${safeUrl}"><meta name="twitter:card" content="summary_large_image"></head>`)
    .replace('<meta name="robots" content="noindex,nofollow">',LIVE&&LEGAL_APPROVED&&pathname!=='/admin'&&!preflight(c).length?'<meta name="robots" content="index,follow">':'<meta name="robots" content="noindex,nofollow">');
  const p=c.projects.find(x=>pathname==='/projects/'+x.id);
  const heading=p?.name||m.title.replace(/ \| CAD Construction$/, '');
  const sections=pathname==='/'?`<h1>${esc(c.heroTitle)}</h1><p>${esc(c.heroIntro)}</p><h2>Our Services</h2><p>${esc(c.services.map(s=>s.name).join(' · '))}</p><h2>Projects</h2><p>${esc(c.projectsIntro)}</p>`:pathname==='/projects'?`<h1>Projects</h1>${c.projects.map(p=>`<p><a href="/projects/${encodeURIComponent(p.id)}">${esc(p.name)}</a> — ${esc(p.sector)}</p>`).join('')}`:`<h1>${esc(heading)}</h1><p>${esc(p?.summary||m.desc)}</p>`;
  html=html.replace('<main id="main" tabindex="-1"></main>',`<main id="main" tabindex="-1"><section class="server-seo-fallback">${sections}</section></main>`);
  const ld={ '@context':'https://schema.org','@type':'Organization',name:'CAD Construction',url:siteUrl,description:c.heroIntro};
  html=html.replace('</head>',`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g,'\\u003c')}</script></head>`);
  return html;
}
async function staticFile(req,res,file,cache='public,max-age=3600') {
  const ext=path.extname(file).toLowerCase();if(!mime[ext])fail(404,'File type not served.');
  const stat=await fsp.stat(file).catch(()=>null);if(!stat||!stat.isFile())fail(404,'File not found.');
  const b=await fsp.readFile(file);
  send(res,200,b,{'Content-Type':mime[ext],'Content-Length':String(stat.size),'Cache-Control':cache});
}
async function routeRequest(req,res){
  const url=searchParams(req),p=decodeURIComponent(url.pathname);
  if(req.method==='OPTIONS')return send(res,405,'Method not allowed',{'Allow':'GET, POST, PUT, PATCH, HEAD'});
  if(p.startsWith('/api/'))return handleApi(req,res,url);
  if(req.method!=='GET'&&req.method!=='HEAD')fail(405,'Method not allowed.');
  if(p==='/robots.txt')return send(res,200, LIVE&&LEGAL_APPROVED&&!preflight(content()).length?'User-agent: *\nAllow: /\nSitemap: '+siteUrl+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n',{'Content-Type':'text/plain; charset=utf-8'});
  if(p==='/sitemap.xml'){
    const urls=['/','/about','/services','/projects','/careers','/contact','/privacy-policy','/terms-and-conditions',...content().projects.filter(p=>p.verified===true).map(p=>'/projects/'+p.id)];
    const sitemap=`<?xml version="1.0" encoding="utf-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(p=>`<url><loc>${xml(siteUrl.replace(/\/$/,'')+p)}</loc></url>`).join('')}</urlset>`;
    return send(res,200,sitemap,{'Content-Type':'application/xml; charset=utf-8'});
  }
  if(p.startsWith('/assets/')){
    const file=path.resolve(PUBLIC,'.'+p);if(!file.startsWith(path.join(PUBLIC,'assets')+path.sep))fail(403,'Access denied.');
    return staticFile(req,res,file,'public,max-age=86400');
  }
  if(p.startsWith('/media/')){
    const name=p.slice(7);if(!/^[a-f0-9-]{36}\.(?:jpg|jpeg|png|webp)$/.test(name))fail(404,'Media not found.');
    return staticFile(req,res,path.join(DIR,'public-media',name),'public,max-age=86400');
  }
  if(['/app.js','/data.js','/base.css','/cad.css','/admin.css','/admin.js'].includes(p))return staticFile(req,res,path.join(PUBLIC,p.slice(1)),'no-cache');
  if(p==='/'||['/about','/services','/projects','/our-impact','/careers','/contact','/privacy-policy','/terms-and-conditions','/admin'].includes(p)||/^\/projects\/[a-z0-9-]+$/.test(p)){
    if(p.startsWith('/projects/')&&!content().projects.some(x=>p==='/projects/'+x.id))return send(res,404,publicHTML(p),{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});
    if(p==='/admin')return send(res,200,publicHTML(p),{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private,no-store'});
    return send(res,200,publicHTML(p),{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});
  }
  // Render a branded 404 while retaining the client-side route fallback view.
  return send(res,404,publicHTML(p),{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});
}
const server=http.createServer((req,res)=>{routeRequest(req,res).catch(e=>{
  if(res.headersSent){res.destroy();return;}
  const code=e instanceof HttpError?e.status:500;
  if(code===500)console.error('[server]',e);
  json(res,code,{ok:false,error:code===500?'An unexpected error occurred.':e.message});
});});
if(require.main===module){
  if(LIVE&&(siteUrl.startsWith('http:')||!COOKIE_SECURE)){console.error('Refusing live mode without SITE_URL=https://... and COOKIE_SECURE=true');process.exit(1);}
  const issues=preflight(content());
  if(LIVE&&issues.length){console.error('Refusing public launch: '+issues.join(' | '));process.exit(1);}
  server.listen(PORT,HOST,()=>console.log(`CAD Construction server ready on http://${HOST}:${PORT} (${LIVE?'live':'staging - noindex'}).`));
}
module.exports={server,db,DIR,preflight};
