import {execFile} from 'node:child_process';
import {lstat,mkdir,readFile} from 'node:fs/promises';
import {basename,dirname,extname,relative} from 'node:path';
import {z} from 'zod';
import type {CrossmemConfig} from '../config/schema.js';
import {redactCredentials} from '../memory/store.js';
import {sha256,fileSha256,withLock,atomicWrite} from './fs-utils.js';
import {digest,readIdentities,writeIdentities,writer} from './identity-db.js';
import {storagePath} from './identity.js';
import {defaultSnapshotPath,readSnapshotTurns} from './snapshot.js';

const maxBytes=16*1024*1024;
const uid=z.string().uuid();
const versionInput=z.object({id:uid,version:z.number().int().positive()});
const supported=/^\.(md|txt|jsonl|log|csv|cs|cpp|h|py|ts|js|png|jpg|jpeg|webp|pdf|docx|xlsx)$/i;

// Binary pipes only. Do not put content in command arguments, diagnostics or temporary files.
function protect(data:Buffer,action:'Protect'|'Unprotect'):Promise<Buffer>{
  if(process.platform!=='win32')throw Error('Windows DPAPI required.');
  const command=[
    "$ErrorActionPreference='Stop'",
    'Add-Type -AssemblyName System.Security',
    '$buf=New-Object System.IO.MemoryStream',
    '[Console]::OpenStandardInput().CopyTo($buf)',
    '$out=[Security.Cryptography.ProtectedData]::'+action+'($buf.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Console]::OpenStandardOutput().Write($out,0,$out.Length)'
  ].join(';');
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('DPAPI operation failed. Check Windows account and archive integrity.'));
    const child=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],
      {encoding:'buffer',windowsHide:true,maxBuffer:maxBytes+65536,timeout:30000},
      (err,result)=>err||!result.length?fail():resolve(result));
    child.stdin?.on('error',fail);
    child.stdin?.end(data);
  });
}
function checkPath(cfg:CrossmemConfig,path:string){
  const file=storagePath(cfg,path);
  if(!supported.test(extname(file)) || /(^|[\\/])(?:secrets?|credentials?|passwords?|tokens?|private[-_]?key)(?:[.\\/]|$)/i.test(path)
    || /(^|[\\/])(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(path))throw Error('Unsupported or sensitive file.');
  return file;
}
function checkBytes(data:Buffer,name:string){
  if(!data.length||data.length>maxBytes)throw Error('Expected a non-empty file up to 16 MiB.');
  if(!/\.(png|jpe?g|webp|pdf|docx|xlsx)$/i.test(name)){
    const text=new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/\r\n/g,'\n');
    if(text.includes('\0')||redactCredentials(text)!==text)throw Error('Sensitive or non-text content blocked.');
  }
}
async function unlock(data:Uint8Array,hash:string){
  const bytes=await protect(Buffer.from(data),'Unprotect');
  if(sha256(bytes)!==hash)throw Error('Archive digest mismatch.');
  return bytes;
}
export async function archiveOriginal(cfg:CrossmemConfig,input:unknown){
  const {path,parent,conversation}=z.object({path:z.string().min(1).optional(),parent:uid.optional(),conversation:uid.optional()})
    .refine(v=>Boolean(v.path)!==Boolean(v.conversation)).parse(input);
  let name:string,locator:string,bytes:Buffer;
  if(conversation){
    const db=readIdentities(cfg);
    let key:string;
    try{
      const row=db?.prepare("SELECT locator FROM objects WHERE kind='conversation' AND live=1 AND id=?").get(conversation);
      if(!row)throw Error('Refresh the conversation catalog.');
      key=String(row.locator);
    }finally{db?.close();}
    const turns=readSnapshotTurns(defaultSnapshotPath(cfg.stateDir)).filter(t=>digest(['snapshot',t.convId])===key);
    if(!turns.length)throw Error('No imported turns available.');
    name='conversation-'+conversation+'.jsonl';
    locator='snapshot:'+conversation;
    bytes=Buffer.from(turns.map(t=>JSON.stringify(t)).join('\n')+'\n');
  }else{
    const file=checkPath(cfg,path!);
    const st=await lstat(file);
    if(!st.isFile()||st.size>maxBytes||st.nlink!==1)throw Error('Expected one regular file up to 16 MiB.');
    name=basename(file);
    locator=relative(cfg.vaultDir,file).replaceAll('\\','/');
    bytes=await readFile(file);
  }
  checkBytes(bytes,name);
  const hash=sha256(bytes);
  return withLock(cfg.stateDir,async()=>{
    const db=readIdentities(cfg);
    let existing:Uint8Array|undefined;
    try{
      if(db?.prepare("SELECT 1 FROM sqlite_master WHERE name='original_blobs'").get()){
        existing=db.prepare('SELECT cipher FROM original_blobs WHERE hash=?').get(hash)?.cipher as Uint8Array|undefined;
      }
    }finally{db?.close();}
    const cipher=existing??await protect(bytes,'Protect');
    await unlock(cipher,hash);
    return writeIdentities(cfg,db=>{
      db.exec('CREATE TABLE IF NOT EXISTS original_blobs(hash TEXT PRIMARY KEY,bytes INTEGER NOT NULL,cipher BLOB NOT NULL)');
      const w=writer(db);
      const id=w.put({kind:'original',name,locator,digest:hash});
      const version=Number(w.byKey.get('original',locator)!.version);
      for(const target of [parent,conversation]){
        if(!target)continue;
        if(!db.prepare("SELECT 1 FROM objects WHERE id=? AND live=1 AND kind<>'original'").get(target))throw Error('Invalid source.');
        w.link(id,target,'original');
      }
      const note=w.byKey.get('note',locator);
      if(note?.live&&note.raw===hash)w.link(id,String(note.id),'original');
      db.prepare('INSERT OR IGNORE INTO original_blobs VALUES(?,?,?)').run(hash,bytes.length,cipher);
      return {id,version,reused:!!existing,bytes:bytes.length};
    });
  },'identities.lock');
}

// No plaintext in the API response. Restoration is explicit and exclusive.
export async function readOriginal(cfg:CrossmemConfig,input:unknown,restore=false){
  const {id,version}=versionInput.parse(input);
  const db=readIdentities(cfg);
  let row;
  try{
    row=db?.prepare("SELECT v.name,v.digest,b.cipher FROM versions v JOIN objects o ON o.id=v.id JOIN original_blobs b ON b.hash=v.digest WHERE o.kind='original' AND v.id=? AND v.version=?").get(id,version);
    if(!row)throw Error('Version unavailable.');
  }finally{db?.close();}
  const bytes=await unlock(row.cipher as Uint8Array,String(row.digest));
  if(restore){
    const {path}=z.object({path:z.string().min(1)}).parse(input);
    const dest=checkPath(cfg,path);
    if(extname(dest).toLowerCase()!==extname(String(row.name)).toLowerCase())throw Error('Keep the original extension.');
    await mkdir(dirname(dest),{recursive:true});
    await atomicWrite(checkPath(cfg,path),bytes,true);
    if(await fileSha256(dest)!==row.digest)throw Error('Restored file failed verification.');
  }
  return {verified:true,restored:restore,bytes:bytes.length};
}
