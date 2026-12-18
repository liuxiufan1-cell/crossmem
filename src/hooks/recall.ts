import {createHash} from 'node:crypto';
import {recallCache,projectKey} from '../handoff/store.js';
import {fullTaskPreview,taskPreviewResult} from '../handoff/task-context.js';
import {preview} from '../handoff/task-cards.js';
import {tokenizer,recordHookUsage} from '../handoff/usage.js';

type Task=Parameters<typeof taskPreviewResult>[0];
type Scope={state:string;project:string;client:string;session:string;start:boolean;localStop?:boolean};
type Cost=(s:string)=>number;
type Reason='safety'|'identity'|'tokenizer';
export type Excerpt={
  text:string;
  // Only comparable items get a key. Mandatory notices must never be suppressed.
  key?:string;
  content?:string;
  safety?:boolean;
  shorten?:(size:number)=>string;
};
export function labeledExcerpt(key:string,label:string,body:string):Excerpt {
  return {key,text:label+body,shorten:n=>label+preview(body,Math.max(1,n))};
}

export function checkpointExcerpt(text:string):Excerpt {
  const i=text.indexOf('\n');
  const header=text.slice(0,i+1);
  try{
    const row=JSON.parse(text.slice(i+1));
    return {key:'checkpoint',text,shorten:n=>{
      const compact={...row};
      for(const field of ['上次提问摘录','上次回复摘录']){
        if(row[field])compact[field]=preview(row[field],Math.max(1,n));
      }
      return header+JSON.stringify(compact);
    }};
  }catch{return {safety:true,text};}
}

const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const repeated='[CrossMem] 上文已给出。不可见时用 search_knowledge 或 search_memories 补查。';
const repeatedNote='[CrossMem 知识召回] 同上。缺原文时用 search_knowledge。';

// Match whole messages only. A greeting preceding a real question must not hide it.
export function smallTalk(text:string){
  return /^(?:你好|您好|大家好|在吗|收到|好的|明白了|感谢|ok(?:ay)?|わかりました|早[啊安]|早上好|晚上好|晚安|嗨|谢谢(?:你|啦)?|多谢|辛苦了|再见|hi|hey|hello|thanks|thank you|bye|こんにちは|こんばんは|おはよう(?:ございます)?|ありがとう(?:ございます)?|おやすみなさい)[\s。.!！~～]*$/iu.test(text.normalize('NFKC').trim());
}

// Pure requests to rephrase the visible answer introduce no search terms.
export function contextOnly(text:string){
  return /^(?:为什么|怎么说|详细说说|具体说说|举个例子|再解释一下|说简单点|why|tell me more|explain that|give me an example|なぜ|詳しく教えて|もう少し詳しく)[\s。.!！?？]*$/iu.test(text.normalize('NFKC').trim());
}

export function needsFreshPreview(text:string){
  return /(?:上文|上下文).{0,6}(?:丢失|没了|不可见|不见)|(?:重新|完整|再次)(?:读取|显示|加载|召回|查询)|\b(?:lost context|reload|show again|full preview)\b|再表示|読み直|全文表示/iu.test(text);
}

// Trim data, never cut a serialized object, identifier or UTF-16 surrogate.
function fit(text:string,render:(size:number)=>string,accept:(s:string)=>boolean){
  let lo=0,hi=text.length,best='';
  while(lo<=hi){
    const mid=Math.floor((lo+hi)/2),candidate=render(mid);
    if(accept(candidate)){best=candidate;lo=mid+1;}else hi=mid-1;
  }
  return best;
}

export async function renderRecall(scope:Scope,parts:Excerpt[],limit:number,task?:Task,fresh=false){
  const {state,project,client,session,start}=scope;
  const kind=start?'start':'prompt';
  if(!parts.length&&!task)return '';
  let count:Cost;
  try{
    const enc=await tokenizer();
    // Keep counts for this hook only. Never persist excerpts.
    const sizes=new Map<string,number>();
    count=s=>{
      let size=sizes.get(s);
      if(size===undefined){size=enc.encode(s,[],[]).length;sizes.set(s,size);}
      return size;
    };
  }catch{
    recordHookUsage(state,kind,0,0,0,'tokenizer',client);
    return task?JSON.stringify(taskPreviewResult(task)):parts.map(p=>p.text).join('\n');
  }
  const cache=recallCache(state,project,client,session);
  const delivered=new Map<string,string>();
  let duplicates=0,saved=0,reason:Reason|undefined;
  let text='';
  if(task){
    // Resolve first. The digest covers the current dependency plan as well as revision.
    const full=fullTaskPreview(task);
    // Delivery flags describe this turn, not the persisted card or its known digest.
    const flags=scope.localStop?{localStop:true}:{};
    const original=JSON.stringify({...full,...flags});
    const known=fresh?undefined:cache?.seen.get('task');
    if(known && known===full.known){
      const receipt=taskPreviewResult(task,known);
      text=JSON.stringify({...receipt,...flags});
      if(project&&project===projectKey(String(receipt.cwd))){
        // The current working directory is already known on the client.
        const {cwd,...sameDirectory}=receipt;
        text=JSON.stringify({...sameDirectory,sameCwd:true,...flags});
      }
      if(count(text)>60)reason='identity';
      duplicates=1;
      saved=Math.max(0,count(original)-count(text));
    }else if(count(original)<=limit){
      text=original;
      delivered.set('task',full.known);
    }else{
      // An abbreviated preview cannot authorize later reuse via known.
      const {known:_,...data}=full;
      text=fit(data.evidence,n=>JSON.stringify({...data,evidence:preview(data.evidence,Math.max(1,n)),truncated:true}),s=>count(s)<=limit);
      if(!text){text=original;reason='safety';}
      delivered.set('task','');
    }
  }else{
    // Budget before suppression so repeating a query cannot pull lower ranked
    // evidence into the freed space. Compare only excerpts actually displayed.
    let baseline='',reusedNote=false;
    const join=(a:string,b:string)=>a?a+'\n'+b:b;
    for(const part of parts){
      let item=part.text;
      if(!item)continue;
      if(count(join(baseline,item))>limit){
        if(part.safety)reason='safety';
        else{
          if(baseline&&limit-count(baseline)<40)continue;
          const shorten=part.shorten??(n=>preview(part.text,Math.max(1,n)));
          item=fit(part.text,shorten,s=>count(join(baseline,s))<=limit);
          if(!item)continue;
        }
      }
      baseline=join(baseline,item);
      const key=part.key&&hash(part.key);
      if(key){
        // Ignore a different startup heading on the same complete memory.
        const digest=hash(item===part.text?(part.content??item):part.text+'\0'+item);
        if(!fresh&&cache?.seen.get(key)===digest){
          duplicates++;
          if(part.key?.startsWith('note:'))reusedNote=true;
          continue;
        }
        delivered.set(key,digest);
      }
      text=join(text,item);
    }
    // A new session-memory hit should not hide the fact that the knowledge
    // lookup also ran. Without this marker clients may request a second scan.
    if(!text&&duplicates)text=reusedNote?repeatedNote:repeated;
    else if(reusedNote&&!text.includes('[CrossMem 知识召回]')){
      const marked=join('[CrossMem 知识召回] 已核对，同上。',text);
      if(count(marked)<=limit)text=marked;
    }
    saved=Math.max(0,count(baseline)-count(text));
  }
  cache?.remember(delivered);
  recordHookUsage(state,kind,count(text),saved,duplicates,reason,client);
  return text;
}
