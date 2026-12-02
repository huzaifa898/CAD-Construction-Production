'use strict';
// Online SQLite snapshot plus upload/media files, kept outside the live runtime directory.
const {backup}=require('node:sqlite');
const fs=require('node:fs/promises');
const path=require('node:path');
const {initDatabase}=require('../lib/database');
(async()=>{
  const root=path.join(__dirname,'..');
  const dir=path.resolve(process.env.DATA_DIR||path.join(root,'runtime'));
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const out=path.resolve(process.argv[2]||path.join(root,'backups',stamp));
  if(out.startsWith(dir+path.sep))throw Error('Store backups outside the live data directory.');
  await fs.mkdir(out,{recursive:true,mode:0o700});
  const db=initDatabase(dir,path.join(root,'data','site-content.json'));
  try{await backup(db,path.join(out,'cad.sqlite'));}finally{db.close();}
  for(const folder of ['private-uploads','public-media']){
    await fs.cp(path.join(dir,folder),path.join(out,folder),{recursive:true,force:false,errorOnExist:true});
  }
  console.log('Backup completed:',out);
  console.log('Store this snapshot encrypted and test restoring it on a non-production server.');
})().catch(e=>{console.error('Backup failed:',e.message);process.exitCode=1;});
