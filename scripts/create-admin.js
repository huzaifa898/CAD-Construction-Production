'use strict';
const fs=require('node:fs');
const path=require('node:path');
const readline=require('node:readline');
const {initDatabase}=require('../lib/database');
const {uuid,passwordHash,validEmail,strongPassword}=require('../lib/security');
const root=path.join(__dirname,'..');
const db=initDatabase(path.resolve(process.env.DATA_DIR||path.join(root,'runtime')),path.join(root,'data','site-content.json'));
const rl=readline.createInterface({input:process.stdin,output:process.stdout});
const ask=q=>new Promise(resolve=>rl.question(q,resolve));
(async()=>{
  const email=String(process.env.CAD_ADMIN_EMAIL||await ask('Administrator email: ')).trim().toLowerCase();
  const password=String(process.env.CAD_ADMIN_PASSWORD||await ask('Administrator password (12+ characters; input visible): '));
  const role=process.env.CAD_ADMIN_ROLE==='editor'?'editor':'administrator';
  if(!validEmail(email)||!strongPassword(password))throw new Error('Valid email and a password of at least 12 characters are required.');
  if(db.prepare('SELECT id FROM users WHERE email=?').get(email)){
    db.prepare('UPDATE users SET password_hash=?,role=? WHERE email=?').run(passwordHash(password),role,email);
    db.prepare('DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE email=?)').run(email);
    console.log('Updated account and invalidated existing sessions:',email,'('+role+')');
  }else{
    db.prepare('INSERT INTO users(id,email,password_hash,role,created_at) VALUES (?,?,?,?,?)').run(uuid(),email,passwordHash(password),role,new Date().toISOString());
    console.log('Created account:',email,'('+role+')');
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>{rl.close();db.close()});
