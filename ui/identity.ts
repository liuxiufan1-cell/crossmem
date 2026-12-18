import type {Locale} from './i18n.js';

type Request=(action:'identity',args:Record<string,unknown>)=>Promise<any>;
const labels={
  title:['标识与去重','Identity & duplicates','識別と重複'],
  original:['加密原件','Encrypted original','暗号化した原本'],store:['保存加密副本','Save encrypted copy','暗号化して保存'],
  originalInfo:['仅当前 Windows 用户可解密。文件名和关联信息可见。单份上限 16 MiB，请勿选择含凭据的资料。','Only this Windows user can decrypt. Names and links remain visible. Up to 16 MiB each. Exclude credentials.','現在の Windows ユーザー専用。名前と関連情報は表示されます。上限 16 MiB。認証情報を含めないでください。'],
  chat:['保存已导入的对话轮次','Save imported turns','取り込み済みの会話を保存'],
  check:['校验此版本','Verify version','この版を検証'],valid:['解密和 SHA-256 校验通过','Decryption and SHA-256 verified','復号・SHA-256 検証済み'],
  newPath:['恢复到库内新文件，保留原扩展名。恢复后的文件为明文。','Restore a plaintext copy to a new vault path with the same extension.','同じ拡張子の新しいパスに平文で復元します。'],
  level:['保留级别','Retention','保存区分'],temporary:['临时','Temporary','一時'],long:['长期','Long-term','長期'],permanent:['永久','Permanent','永久'],
  review:['复核日期（可选）','Review date (optional)','見直し日（任意）'],set:['保存标记','Save label','区分を保存'],
  schedule:['仅标记，不自动删除。到期或内容变化后列入复核。','Labels never delete data. Review when due or changed.','期限到来・変更時に要確認となります。自動削除はしません。'],
  capacity:['容量与复核','Storage & review','容量と見直し'],sample:['记录今日用量','Record today’s usage','今日の使用量を記録'],
  desc:['统计本地状态目录，跳过凭据目录和链接。手动记录每天保留一个采样点。','Local state only. Secrets and links excluded. One manual sample per day.','ローカル状態のみ。認証情報とリンクを除き、手動で1日1件記録します。'],
  total:['总计','Total','合計'],files:['文件','Files','ファイル'],delta:['较上个记录日','Since prior day sampled','前回記録日との差'],
  catalog:['目录及加密原件','Catalog incl. originals','一覧と暗号化原本'],attachments:['普通附件','Attachments','添付'],models:['模型与运行环境','Models & runtime','モデルと実行環境'],
  index:['检索索引','Indexes','索引'],temps:['临时索引','Temporary indexes','一時索引'],other:['其他状态','Other state','その他'],
  trend:['最近 30 个记录日','Last 30 sampled days','直近30記録日'],logical:['原件版本合计','Original version bytes','原本の全版合計'],
  unique:['去重后原文','Unique plaintext','重複除外後'],encrypted:['实际密文','Ciphertext','暗号文'],
  due:['待复核（最多 50 条）','Review queue (max 50)','要確認（最大50件）'],
  stale:['临时索引预览（仅列前 20 个文件）','Temporary index preview (first 20 files)','一時索引の候補（先頭20件）'],
  caution:['仅列超过 24 小时且原进程已退出的候选。保留全部文件。','Candidates older than 24 hours with no live owner. All files kept.','24時間以上経過し、元プロセスがない候補です。全件保持します。'],
  scan:['更新目录','Refresh catalog','一覧を更新'],search:['搜索名称、ID 或 #任务号','Name, ID or #task','名前、ID、#番号'],
  info:['按需登记来源和版本。确认折叠仅影响重复搜索结果，保留所有原件。','On-demand catalog. Folding hides duplicate search results and keeps every original.','必要なときに更新します。重複する検索結果だけをまとめ、原本は残します。'],
  start:['点击「更新目录」登记当前环境的笔记、项目、任务及会话。','Refresh to register notes, projects, tasks and conversations.','一覧を更新してノート・プロジェクト・タスク・会話を登録してください。'],
  all:['全部来源','Sources','出典'],exact:['内容相同','Identical','同一内容'],similar:['相似建议','Similar','類似候補'],
  client:['多端来源','Multiple clients','複数端末'],remote:['设备比对','Devices','端末比較'],folded:['已折叠','Folded','統合済み'],
  records:['条记录','records','件'],duplicates:['组内容相同','duplicate groups','重複グループ'],skipped:['已跳过','skipped','スキップ'],
  blobs:['份附件实体','stored files','保存ファイル'],add:['登记附件','Store attachment','添付を保存'],
  relative:['库内相对路径','Vault-relative path','保管庫内の相対パス'],parent:['关联全局 ID（可选）','Linked ID (optional)','関連 ID（任意）'],
  restore:['恢复此版本','Restore version','版を復元'],dest:['新文件相对路径（不覆盖）','New relative path (no overwrite)','新しい相対パス（上書き不可）'],
  saved:['已保存','Saved','保存しました'],reused:['内容相同，已复用附件','Existing copy reused','同じデータを再利用しました'],
  conflict:['同源异版，需复核','Divergent versions','版が異なります'],none:['暂无记录','No results','該当なし'],
  keep:['保留左侧结果','Keep first','先頭を表示'],reverse:['保留右侧结果','Keep second','後方を表示'],undo:['撤销折叠','Undo','元に戻す'],
  back:['返回','Back','戻る'],next:['下一页','Next','次へ'],prev:['上一页','Previous','前へ'],
  origin:['来源记录','Sources','出典情報'],links:['关联记录','Links','関連'],versions:['版本指纹','Versions','版と指紋'],
  find:['查找','Find','検索'],missing:['已离线','Unavailable','未検出'],
  compare:['用本地命令导出或读取另一设备的指纹清单。不会自动联网。','Compare offline fingerprint manifests using the local CLI.','ローカルコマンドで別端末の指紋一覧を比較できます。'],
  note:['笔记','Note','ノート'],memory:['记忆','Memory','記憶'],project:['项目','Project','プロジェクト'],
  task:['任务卡','Task','タスク'],revision:['任务版本','Revision','変更履歴'],conversation:['对话','Conversation','会話'],
  turn:['对话轮次','Turn','発言'],lesson:['提炼知识','Lesson','知識'],attachment:['附件','Attachment','添付'],legacy:['旧记录','Legacy','旧記録']
};
type Key=keyof typeof labels;
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{
  const el=document.createElement(tag);el.textContent=text;el.className=cls;return el;
};
export function initIdentity(call:Request,toast:(text:string,kind:'err'|'ok')=>void){
  const root=document.getElementById('sec-identities')!;
  let locale:Locale='zh',mode:Key='all',query='',offset=0,sequence=0;
  let inUsage=false,selected:string|undefined;
  const tr=(k:Key)=>labels[k][{zh:0,ja:2,en:1}[locale]];
  const button=(text:string,run:()=>unknown,style='')=>{
    const el=node('button',text,style);el.type='button';
    el.onclick=async()=>{el.disabled=true;try{await run();}catch(e){toast((e as Error).message,'err');}finally{el.disabled=false;}};
    return el;
  };
  const input=(k:Key)=>{
    const v=node('input');v.type='text';v.placeholder=tr(k);v.setAttribute('aria-label',tr(k));return v;
  };
  const link=(id:string,text:string)=>button(text,()=>load(id),'identityLink');
  const box=()=>node('div','','identityBox');
  const bytes=(n:number)=>{
    const i=Math.min(4,Math.floor(Math.log(Math.max(1,Math.abs(n)))/Math.log(1024)));
    return (n/1024**i).toLocaleString(locale,{maximumFractionDigits:2})+' '+['B','KiB','MiB','GiB','TiB'][i];
  };
  function original(parent?:string,obj?:any){
    const area=node('details','','identityBox');
    const fields=node('div','','lessonActions'),path=input('relative');
    if(obj?.kind==='note'||obj?.kind==='attachment')path.value=obj.locator;
    const chat=obj?.kind==='conversation';
    if(!chat)fields.append(path);
    fields.append(button(tr(chat?'chat':'store'),async()=>{
      const ref=chat?{conversation:parent}:{path:path.value.trim(),parent};
      const result=await call('identity',{op:'original',...ref});
      toast(tr('saved')+' · v'+result.version,'ok');
      await load(result.id);
    },'primary'));
    area.append(node('summary',tr('original')),node('p',tr('originalInfo')),fields);
    return area;
  }
  function retention(obj:any,current:any){
    const area=node('details','','identityBox'),bar=node('div','','lessonActions');
    const level=node('select'),date=node('input');
    level.setAttribute('aria-label',tr('level'));date.type='date';date.setAttribute('aria-label',tr('review'));
    for(const k of ['temporary','long','permanent'] as const)level.append(new Option(tr(k),k));
    level.value=current?.level??(obj.kind==='original'?'permanent':'long');
    date.value=current?.review??'';
    bar.append(level,node('span',tr('review')),date,button(tr('set'),async()=>{
      await call('identity',{op:'retention',id:obj.id,version:obj.version,level:level.value,review:date.value||undefined});
      toast(tr('saved'),'ok');await load(obj.id);
    }));
    area.append(node('summary',[tr('level'),current&&tr(current.level),current?.review].filter(Boolean).join(' · ')),node('p',tr('schedule')),bar);
    return area;
  }
  async function usage(record=false){
    const ticket=++sequence;
    const data=await call('identity',{op:record?'sample':'capacity'});
    if(ticket!==sequence)return;
    inUsage=true;
    const top=node('div','','viewTop'),bar=node('div','','lessonActions');
    top.append(node('h2',tr('capacity')),button(tr('back'),()=>load()));
    bar.append(button(tr('sample'),()=>usage(true),'primary'));
    root.replaceChildren(top,node('p',tr('desc')),bar);
    const numbers=node('div','','identityNumbers');
    for(const [k,v] of [['total',bytes(data.total)],['files',String(data.files)],['delta',data.change===null?'—':bytes(data.change)],['skipped',String(data.skipped)]] as const){
      const cell=node('span',tr(k));cell.prepend(node('strong',v));numbers.append(cell);
    }
    const sizes=box();
    for(const [k,v] of Object.entries(data.sizes)){
      const meter=node('progress');meter.max=data.total||1;meter.value=Number(v);
      meter.style.width='100%';meter.setAttribute('aria-label',tr(k as Key));
      sizes.append(node('div',tr(k as Key)+' · '+bytes(Number(v))),meter);
    }
    root.append(numbers,sizes);
    if(data.originals)root.append(node('p',[tr('logical')+' '+bytes(data.versions.logical),tr('unique')+' '+bytes(data.originals.bytes),tr('encrypted')+' '+bytes(data.originals.encrypted)].join(' / ')));
    root.append(node('h3',tr('due')));
    if(!data.due.length)root.append(node('p',tr('none')));
    for(const item of data.due)root.append(link(item.id,[item.name,tr(item.level),item.review].filter(Boolean).join(' · ')));
    root.append(node('h3',tr('stale')),node('p',tr('caution')),node('b',data.reviewFiles+' · '+bytes(data.reviewBytes)));
    for(const c of data.candidates)root.append(node('p',c.file+' · '+bytes(c.bytes)));
    root.append(node('h3',tr('trend')));
    if(!data.series.length)root.append(node('p',tr('none')));
    for(const row of data.series)root.append(node('p',row.day+' · '+bytes(row.bytes)+' · '+row.files+' '+tr('files')));
  }
  function attachment(parent=''){
    const area=node('details','','identityBox');
    const path=input('relative'),target=input('parent');target.value=parent;
    const controls=node('div','','lessonActions');
    controls.append(path,target,button(tr('add'),async()=>{
      const result=await call('identity',{op:'save',path:path.value.trim(),parent:target.value.trim()||undefined});
      toast(result.reused?tr('reused'):tr('saved'),'ok');
      await load(result.id);
    }));
    area.append(node('summary',tr('add')),controls);
    return area;
  }
  async function load(id?:string,versionOffset=0):Promise<void>{
    const ticket=++sequence;
    try{
      const data=await call('identity',{op:'list',id,query,offset,versionOffset,originalsOnly:mode==='original'});
      if(ticket!==sequence)return;
      inUsage=false;selected=id;
      const head=node('div','','viewTop');
      head.append(node('h2',tr('title')),button(id?tr('back'):tr('scan'),async()=>{
        if(!id){await call('identity',{op:'scan'});offset=0;}
        await load();
      },id?'':'primary'));
      root.replaceChildren(head);
      if(id){
        const obj=data.item;
        root.append(node('h3',obj.name),node('p',tr(obj.kind)+' · v'+obj.version+(obj.live?'':' · '+tr('missing'))),
          node('code',id),node('p',obj.locator),node('code','SHA-256 · '+obj.digest));
        if(data.sources.length){
          root.append(node('h3',tr('origin')));
          for(const s of data.sources)root.append(node('p',s.client+' · '+s.seen));
        }
        root.append(node('h3',tr('links')));
        const links=node('div','','lessonActions');
        for(const r of data.links)links.append(link(r.id,tr(r.kind)+' · '+r.name));
        root.append(links);
        if(obj.live){
          if(obj.kind!=='original')root.append(original(id,obj),attachment(id));
          root.append(retention(obj,data.retention));
        }
        if(obj.kind==='original')root.append(node('p',tr('originalInfo')));
        root.append(node('h3',tr('versions')));
        for(const v of data.versions){
          const block=box();
          block.append(node('b','v'+v.version+' · '+v.name),node('p',new Date(v.seen).toLocaleString(locale)+' · '+v.locator),node('code',v.digest));
          if(obj.kind==='original'){
            const bar=node('div','','lessonActions');
            bar.append(button(tr('check'),async()=>{
              await call('identity',{op:'verifyOriginal',id,version:v.version});toast(tr('valid'),'ok');
            }),button(tr('restore'),async()=>{
              const path=window.prompt(tr('newPath'))?.trim();if(!path)return;
              await call('identity',{op:'restoreOriginal',path,id,version:v.version});toast(tr('valid'),'ok');
            }));
            block.append(bar);
          }
          if(obj.kind==='attachment')block.append(button(tr('restore'),async()=>{
            const path=window.prompt(tr('dest'))?.trim();if(!path)return;
            await call('identity',{op:'restore',path,id,version:v.version});toast(tr('saved'),'ok');
          }));
          root.append(block);
        }
        const pages=node('div','','lessonActions');
        if(versionOffset)pages.append(button(tr('prev'),()=>load(id,Math.max(0,versionOffset-100))));
        if(data.nextVersionOffset!=null)pages.append(button(tr('next'),()=>load(id,data.nextVersionOffset)));
        root.append(pages);
        return;
      }
      const storage=node('div','','lessonActions');
      storage.append(button(tr('capacity'),()=>usage()));
      root.append(storage,original());
      if(!data.ready){root.append(node('p',tr('start')),attachment());return;}
      root.append(node('p',tr('info')));
      const numbers=node('div','','identityNumbers');
      for(const [n,k] of [[data.groups.reduce((s:number,r:any)=>s+r.n,0),'records'],[data.duplicates,'duplicates'],[data.blobs.n,'blobs'],[Number(data.meta.skipped??0),'skipped']] as const){
        const item=node('span',tr(k));item.prepend(node('strong',String(n)));numbers.append(item);
      }
      root.append(numbers);
      if(data.meta.refreshed)root.append(node('small',new Date(data.meta.refreshed).toLocaleString(locale)));
      const controls=node('div','','lessonActions');
      for(const k of ['all','original','exact','similar','client','remote','folded'] as const){
        const b=button(tr(k),()=>{if(k==='original'||mode==='original')query='';mode=k;offset=0;return load();});b.setAttribute('aria-pressed',String(k===mode));controls.append(b);
      }
      root.append(controls);
      if(mode==='all'||mode==='original'){
        const search=input('search');search.value=query;
        const go=()=>{query=search.value.trim();offset=0;return load();};
        search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void go();}};
        const bar=node('div','','lessonActions');bar.append(search,button(tr('find'),go));root.append(bar);
        if(mode==='all')root.append(attachment());
      }
      if(mode==='remote')root.append(node('p',tr('compare')),node('code','node dist/src/cli/identity.js export manifest.json'),node('br'),node('code','node dist/src/cli/identity.js compare manifest.json'));
      const page=mode==='all'||mode==='original'?{rows:data.items,more:offset+12<data.total}:await call('identity',{op:'duplicates',mode,offset});
      if(ticket!==sequence)return;
      if(!page.rows.length&&offset){offset=0;return load();}
      if(!page.rows.length)root.append(node('p',tr('none'),'lessonEmpty'));
      for(const row of page.rows){
        const line=box();
        const title=node('div','','identityPair');
        title.append(node('span',tr(row.kind),'lessonCategory'),link(row.id,row.name));
        if(row.otherName)title.append(row.other&&mode!=='remote'?link(row.other,row.otherName):node('small',row.otherName));
        line.append(title);
        if(row.conflict)line.append(node('b',tr('conflict'),'lessonWarn'));
        if(row.allowed)line.append(node('p',row.locator+'  ·  '+row.otherLocator));
        if(row.version)line.append(node('small','v'+row.version+' · '+row.id));
        const op=async(payload:Record<string,unknown>)=>{await call('identity',{op:'fold',...payload});await load();};
        if(row.allowed){
          const bar=node('div','','lessonActions');
          bar.append(button(tr('keep'),()=>op({keep:row.id,other:row.other,keepVer:row.version,otherVer:row.otherVersion})),
            button(tr('reverse'),()=>op({keep:row.other,other:row.id,keepVer:row.otherVersion,otherVer:row.version})));
          line.append(bar);
        }
        if(row.action)line.append(button(tr('undo'),()=>op({undo:row.action})));
        root.append(line);
      }
      const pager=node('div','','lessonActions');
      if(offset)pager.append(button(tr('prev'),()=>{offset-=12;return load();}));
      if(page.more)pager.append(button(tr('next'),()=>{offset+=12;return load();}));
      root.append(pager);
    }catch(e){toast((e as Error).message,'err');}
  }
  return {load,setLocale(l:Locale){
    locale=l;document.getElementById('identityNav')!.textContent=tr('title');
    if(!root.hidden&&root.childElementCount){
      if(inUsage)void usage().catch(e=>toast(e.message,'err'));
      else void load(selected);
    }
  }};
}
