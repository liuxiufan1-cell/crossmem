import {lstat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import type {CrossmemConfig} from '../config/schema.js';
import {readIdentities,writeIdentities} from './identity-db.js';

export function retention(cfg:CrossmemConfig,input:unknown){
  const {id,version,level,review}=z.object({id:z.string().uuid(),version:z.number().int().positive(),
    level:z.enum(['temporary','long','permanent']),review:z.string().date().optional()}).parse(input);
  return writeIdentities(cfg,db=>{
    if(!db.prepare('SELECT 1 FROM objects WHERE id=? AND version=? AND live=1').get(id,version))throw Error('Refresh this item first.');
    db.exec('CREATE TABLE IF NOT EXISTS retention(id TEXT PRIMARY KEY REFERENCES objects,version INTEGER,level TEXT,review TEXT)');
    db.prepare('INSERT OR REPLACE INTO retention VALUES(?,?,?,?)').run(id,version,level,review??null);
    return {id,level,review};
  });
}
function localDay(){
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function inactive(pid:number){
  try{process.kill(pid,0);return false;}
  catch(e){return (e as NodeJS.ErrnoException).code==='ESRCH';}
}

// Only inspect filenames and sizes. A stale PID is a reason to review, never permission to delete.
export async function capacity(cfg:CrossmemConfig,record=false){
  const sizes={catalog:0,attachments:0,index:0,models:0,temps:0,other:0};
  let skipped=0,files=0,reviewBytes=0,reviewFiles=0;
  const candidates:{file:string;bytes:number}[]=[];
  const dirs=[cfg.stateDir];
  while(dirs.length){
    const dir=dirs.pop()!;
    let entries;
    try{entries=await readdir(dir,{withFileTypes:true});}
    catch{skipped++;continue;}
    for(const entry of entries){
      if(entry.name.toLowerCase()==='secrets'||entry.isSymbolicLink()){skipped++;continue;}
      const path=join(dir,entry.name);
      if(entry.isDirectory()){dirs.push(path);continue;}
      if(!entry.isFile())continue;
      const st=await lstat(path).catch(()=>null);
      if(!st?.isFile()){skipped++;continue;}
      const root=dir===cfg.stateDir;
      const top=path.slice(cfg.stateDir.length).split(/[\\/]/).filter(Boolean)[0]??'';
      const m=root&&/^kb-index\.db\.(\d+)\.(\d{13})\.tmp(?:-journal)?$/.exec(entry.name);
      const kind=m?'temps':top==='attachment-objects'?'attachments':/^crossmem-.+-v\d+$/.test(top)?'models':
        /^identities\.db($|-)/.test(top)?'catalog':/^(kb-index|semantic-v1)\.db($|-)/.test(top)?'index':'other';
      sizes[kind]+=st.size;
      files++;
      if(m && Date.now()-Math.max(Number(m[2]),st.mtimeMs)>86400000 && inactive(Number(m[1]))){
        reviewBytes+=st.size;reviewFiles++;
        if(candidates.length<20)candidates.push({file:entry.name,bytes:st.size});
      }
    }
  }
  const total=Object.values(sizes).reduce((a,b)=>a+b,0),day=localDay();
  if(record)writeIdentities(cfg,db=>{
    db.exec('CREATE TABLE IF NOT EXISTS usage_samples(day TEXT PRIMARY KEY,bytes INTEGER,files INTEGER)');
    db.prepare('INSERT OR REPLACE INTO usage_samples VALUES(?,?,?)').run(day,total,files);
  });
  const db=readIdentities(cfg);
  try{
    const has=(table:string)=>db?.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(table);
    const series=has('usage_samples')?db!.prepare('SELECT * FROM usage_samples ORDER BY day DESC LIMIT 30').all():[];
    const previous=series.find(r=>String(r.day)<day);
    const originals=has('original_blobs')?db!.prepare("SELECT count(*) AS copies,coalesce(sum(bytes),0) AS bytes,coalesce(sum(length(cipher)),0) AS encrypted FROM original_blobs").get():undefined;
    const versions=originals&&db?.prepare("SELECT count(*) AS n,coalesce(sum(b.bytes),0) AS logical FROM versions v JOIN objects o ON o.id=v.id JOIN original_blobs b ON v.digest=b.hash WHERE o.kind='original'");
    const due=has('retention')?db!.prepare('SELECT o.id,o.name,r.level,r.review,o.version<>r.version AS changed FROM retention r JOIN objects o ON r.id=o.id WHERE o.live=1 AND (r.review<=? OR o.version<>r.version) ORDER BY r.review LIMIT 50').all(day):[];
    return {total,files,skipped,sizes,reviewBytes,reviewFiles,candidates,series,change:previous?total-Number(previous.bytes):null,
      originals,versions:versions?.get(),due};
  }finally{db?.close();}
}
