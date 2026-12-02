'use strict';
const crypto=require('node:crypto');
const { timingSafeEqual, randomBytes } = crypto;
const uuid=()=>crypto.randomUUID();
const token=()=>randomBytes(32).toString('base64url');
const sha256=x=>crypto.createHash('sha256').update(x).digest('hex');
const passwordHash=password=>{
  const salt=randomBytes(24).toString('hex');
  return salt+':'+crypto.scryptSync(password,salt,64).toString('hex');
};
const verifyPassword=(password,stored)=>{
  const [salt,hex]=(stored||'').split(':');
  if(!salt||!hex||hex.length!==128)return false;
  const actual=crypto.scryptSync(password,salt,64),expected=Buffer.from(hex,'hex');
  return actual.length===expected.length && timingSafeEqual(actual,expected);
};
function validEmail(s){return typeof s==='string' && s.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);}
function safeText(v,max=400){return typeof v==='string'?v.trim().slice(0,max):'';}
function strongPassword(s){return typeof s==='string' && s.length>=12 && s.length<=200;}
function safePath(p){return /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?\/?$/.test(p);}
module.exports={uuid,token,sha256,passwordHash,verifyPassword,validEmail,safeText,strongPassword,safePath};
