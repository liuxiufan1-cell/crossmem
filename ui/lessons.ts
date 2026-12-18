import type {Locale} from './i18n.js';
import type {reviewPage} from '../src/knowledge/lessons.js';
type Page=ReturnType<typeof reviewPage>&{book:string};
type Row=Page['items'][number];
type Request=(action:'lessonPage'|'lessonCapture'|'lessonReview'|'lessonRetry',args?:Record<string,unknown>)=>Promise<any>;
const words={
  name:['知识沉淀','Knowledge review','知識の整理'],
  intro:['从任务中提取可复用的经验。核对证据后再收入知识库与分类手册。','Review reusable lessons and their evidence before adding them to your vault and handbook.','タスクから抽出した経験を確認し、知識庫と分野別の手引きに保存します。'],
  pending:['待核验','Pending','未確認'],approved:['已核验','Verified','確認済み'],history:['处理历史','History','履歴'],
  merged:['已合并','Merged','統合済み'],dismissed:['已忽略','Dismissed','除外'],outdated:['来源已修订','Source revised','出典更新'],replaced:['已替换','Replaced','更新済み'],
  search:['搜索主题、条件或 #任务编号','Topic, condition or #task','テーマ、条件、#番号'],
  find:['搜索','Search','検索'],refresh:['刷新','Refresh','更新'],previous:['上一页','Previous','前へ'],next:['下一页','Next','次へ'],
  title:['主题','Topic','テーマ'],category:['分类','Category','分類'],conditions:['适用条件','Applies to','適用条件'],
  cause:['原因','Cause','原因'],failed:['无效尝试','Failed attempts','失敗した方法'],
  solution:['可复用做法','Reusable approach','再利用できる手順'],verification:['验证结果','Verification','検証結果'],
  references:['参考资料','References','参考資料'],source:['来源证据','Source evidence','根拠'],memory:['会话','Conversation','会話'],
  conflict:['结论可能冲突','Possible conflict','結論の相違'],similar:['相似经验','Related lesson','類似の知識'],
  duplicate:['相同经验','Duplicate','同じ内容'],existing:['库内已有相关笔记，请先核对','Related notes to check','既存のノートを確認してください'],
  reason:['核验或忽略的原因','Reason for decision','判断理由'],approve:['核验并入库','Verify and save','確認して保存'],
  dismiss:['忽略此候选','Dismiss','除外する'],retry:['重试写入','Retry export','再試行'],
  separate:['适用条件不同，单独入库','Save separately with distinct conditions','適用条件を分けて保存'],restore:['恢复候选','Restore proposal','候補に戻す'],withdraw:['撤回核验','Withdraw approval','確認を取り消す'],choose:['选择处理方式','Select a decision','操作を選択'],
  merge:['合并并核验','Merge and verify','統合して保存'],replace:['替换旧结论','Replace previous finding','結論を更新'],
  combine:['合并时请把两个版本整理到下方表单。合并保留两份来源，替换仅保留新来源，旧版本均可在历史中查看。',
    'Edit the final text below. Merge keeps both sources, replace uses the new sources only. Both retain the old version in history.',
    '下の欄で本文を整理します。統合は両方の出典、更新は新しい出典を使います。旧版は履歴に残ります。'],
  action:['处理方式','Decision','操作'],candidate:['请选择分类','Choose a category','分類を選ぶ'],
  empty:['尚无候选。完成有验证依据的任务后会自动提炼，也可以到任务卡中点「提炼经验」。',
    'No proposals yet. Capture a verified result or choose Extract lesson on a task.','候補がありません。検証結果を記録するか、タスクから「知識を抽出」を選んでください。'],
  noMatch:['没有匹配的记录','No matching records','該当する記録はありません'],
  capture:['提炼经验','Extract lesson','知識を抽出'],skip:['缺少具体方案、适用背景或成功验证，已保留原始记录。','More context, a concrete solution or validation is needed. The source is retained.','条件、解決策、検証結果が不足しています。元の記録は保持されます。'],
  reasonRequired:['请填写处理原因。','Enter a reason.','理由を入力してください。'],
  saved:['已保存','Saved','保存しました'],pendingExport:['有文件尚未写入。请先查看并保留人工改动。','Pending export. Check manual edits first.','未出力のファイルがあります。手動の変更を確認してください。'],
  handbook:['分类手册','Handbook','分野別の手引き'],auto:['本地提炼','Local','ローカル'],agent:['Agent 提炼','Agent','エージェント'],
  general:['综合','General','一般'],programming:['编程','Programming','プログラミング'],life:['生活','Daily life','生活'],language:['语言','Language','言語'],technology:['技术','Technology','技術'],
};
type Key=keyof typeof words;
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls=''){
  const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
}
export function initLessons(call:Request,notify:(msg:string,kind:'ok'|'err'|'info')=>void){
  let locale:Locale='zh',status:'pending'|'approved'|'history'='pending',offset=0,query='',generation=0;
  const tr=(key:Key)=>words[key][{zh:0,en:1,ja:2}[locale]];
  const readableError=(text:string)=>{
    const messages:[RegExp,string,string][]=[
      [/Review changed|Related knowledge changed/,'内容已被更新，请刷新后重新核对。','内容が変更されました。更新して確認してください。'],
      [/configured category/,'请先选择一个已有分类。','既存の分類を選択してください。'],
      [/conflicting or duplicate/,'请先合并、替换，或明确写出不同的适用条件。','統合・更新するか、異なる適用条件を明記してください。'],
      [/pending exports/,'请先重试未完成的文件写入。','未完了の書き出しを再試行してください。'],
      [/Manual change detected/,'检测到人工改动，已保留原文件。','手動で変更されたファイルを保護しました。'],
      [/Source was revised/,'来源已修订，请先核对最新的任务证据。','出典が更新されました。最新の記録を確認してください。'],
    ];
    const m=messages.find(([re])=>re.test(text));
    return m&&locale!=='en'?m[locale==='zh'?1:2]+(text.includes('preserved: ')?' '+text.split('preserved: ').at(-1):''):text;
  };
  const category=(name:string)=>['candidate','general','programming','life','language','technology'].includes(name)?tr(name as Key):name;
  const root=document.getElementById('sec-lessons')!;
  const button=(text:string,fn:()=>void,cls='')=>{
    const b=node('button',text,cls);b.type='button';b.onclick=fn;return b;
  };
  function card(row:Row,page:Page){
    const editable=row.status==='pending';
    const detail=node('details','','lessonItem');
    const summary=node('summary');
    const marker=row.related.find(r=>r.match==='conflict')?.match;
    summary.append(node('span',category(row.lesson.category),'lessonCategory'),node('b',row.lesson.title),
      node('small',editable&&marker?tr(marker):tr(row.status),marker?'lessonWarn':''));
    detail.append(summary,node('p',row.lesson.solution,'lessonLead'));
    if(row.path)detail.append(node('code',row.path));
    const evidence=node('details','','lessonSources');
    evidence.append(node('summary',tr('source')+' · '+row.refs.length));
    for(const r of row.refs){
      evidence.append(node('b',(r.kind==='memory'?tr('memory')+' #'+r.source:'#'+r.source+' · r'+r.revision)+' · '+r.client+' · '+tr(r.mode==='local'?'auto':'agent')),
        node('blockquote',r.quote));
      if(r.path)evidence.append(node('code',r.path));
    }
    detail.append(evidence);
    if(row.existing.length){
      detail.append(node('b',tr('existing')));
      for(const old of row.existing)detail.append(node('p',old.title+' · '+old.status+' · '+old.path));
    }
    const options=node('select');
    options.add(new Option(tr('approve'),'approve'));
    for(const other of row.related){
      const d=other.lesson;
      const section=node('div','','lessonCompare');
      section.append(node('b',tr(other.match!)+' · '+tr(other.status)+' · '+d.title),
        node('p',[d.conditions,d.solution,d.verification].filter(Boolean).join('\n')));
      if(editable&&other.status==='approved'){
        for(const act of ['merge','replace'] as const)options.add(new Option(tr(act)+' · '+d.title,act+'-'+other.id));
        if(other.match==='conflict'||other.match==='duplicate'){
          options.options[0].disabled=true;options.selectedIndex=-1;
        }
      }
      detail.append(section);
    }
    if(options.length>1)detail.append(node('p',tr('combine')));
    const form=node('div','','lessonForm');
    const fields=['title','category','conditions','cause','failed','solution','verification','references'] as const;
    const lesson={...row.lesson};
    for(const key of fields){
      const label=node('label',tr(key));
      if(!editable){
        if(lesson[key])label.append(node('p',key==='category'?category(lesson[key]):lesson[key]));else continue;
      }else if(key==='category'){
        const select=node('select');select.add(new Option(tr('candidate'),'candidate'));
        for(const k of page.categories)select.add(new Option(category(k),k));
        select.value=lesson.category;
        select.onchange=()=>{lesson.category=select.value;};label.append(select);
      }else{
        const field=node('textarea');field.value=lesson[key];field.rows=key==='solution'?3:2;
        field.dataset.field=key;
        field.oninput=()=>{lesson[key]=field.value;};label.append(field);
      }
      form.append(label);
    }
    detail.append(form);
    if(!editable){
      detail.append(node('p',tr('reason')+' · '+row.reason));
      const action=row.status==='approved'?'withdraw':'restore';
      if(row.status==='approved'||row.status==='dismissed')detail.append(button(tr(action),async()=>{
        const reason=window.prompt(tr('reason'))?.trim();
        if(!reason)return;
        try{
          const res=await call('lessonReview',{id:row.id,version:row.version,action,reason});
          notify(res.exportPending?readableError(res.message):tr('saved'),res.exportPending?'err':'ok');
          await load();
        }catch(e){notify(readableError((e as Error).message),'err');}
      }));
      return detail;
    }
    if(row.reason)detail.append(node('p',row.reason,'lessonWarn'));
    const reason=node('input');reason.type='text';reason.maxLength=500;
    reason.placeholder=tr('reason');reason.setAttribute('aria-label',tr('reason'));
    options.setAttribute('aria-label',tr('action'));
    const error=node('p','','lessonWarn');error.setAttribute('role','alert');
    const controls=node('div','','lessonActions');
    const decide=async(dismiss:boolean)=>{
      const [action,id]=(dismiss?'dismiss':options.value).split('-');
      if(!reason.value.trim()){error.textContent=tr('reasonRequired');reason.focus();return;}
      if(!action){error.textContent=tr('action');options.focus();return;}
      const target=row.related.find(r=>r.id===id);
      const payload={id:row.id,version:row.version,action,reason:reason.value,
        lesson:dismiss?undefined:lesson,target:target?{id:target.id,version:target.version}:undefined};
      accept.disabled=ignore.disabled=true;
      try{
        const res=await call('lessonReview',payload);
        notify(res.exportPending?readableError(res.message):tr('saved'),res.exportPending?'err':'ok');
        await load();
      }catch(e){error.textContent=readableError(String((e as Error).message));accept.disabled=ignore.disabled=false;}
    };
    const accept=button(tr('approve'),()=>void decide(false),'primary');
    const ignore=button(tr('dismiss'),()=>void decide(true));
    if(options.length>1){
      if(options.options[0].disabled){
        options.options[0].disabled=false;
        options.options[0].text=tr('separate');
        const placeholder=new Option(tr('choose'),'');placeholder.disabled=true;
        options.add(placeholder,0);options.selectedIndex=0;
      }
      controls.append(options);
      options.onchange=()=>{accept.textContent=tr(options.value.split('-')[0] as Key);};
    }
    controls.append(accept,ignore);
    detail.append(reason,controls,error);
    return detail;
  }
  async function load():Promise<void>{
    const ticket=++generation;
    try{
      const page:Page=await call('lessonPage',{status,offset,query});
      if(generation!==ticket)return;
      if(offset&&offset>=page.total){offset=0;return load();}
      const head=node('div','','viewTop');
      head.append(node('h2',tr('name')),button(tr('refresh'),()=>void load()));
      const tabs=node('div','','lessonActions');
      for(const group of ['pending','approved','history'] as const){
        const b=button(tr(group)+' '+page.counts[group],()=>{status=group;offset=0;void load();});
        b.setAttribute('aria-pressed',String(status===group));tabs.append(b);
      }
      const search=node('input');search.type='search';search.maxLength=160;search.value=query;
      search.placeholder=tr('search');search.setAttribute('aria-label',tr('search'));
      search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();query=search.value.trim();offset=0;void load();}};
      search.addEventListener('search',()=>{query=search.value.trim();offset=0;void load();});
      tabs.append(search,button(tr('find'),()=>{query=search.value.trim();offset=0;void load();}));
      root.replaceChildren(head,node('p',tr('intro')),tabs);
      if(page.dirty){
        const box=node('div',tr('pendingExport'),'lessonWarn');
        box.append(button(tr('retry'),async()=>{
          try{await call('lessonRetry');await load();}catch(e){notify(readableError((e as Error).message),'err');}
        }));root.append(box);
      }
      if(page.counts.approved)root.append(node('p',tr('handbook')+' · '+page.book));
      if(!page.items.length)root.append(node('div',query||status!=='pending'?tr('noMatch'):tr('empty'),'lessonEmpty'));
      for(const row of page.items)root.append(card(row,page));
      if(page.total>10){
        const bar=node('div','','lessonActions');
        if(offset)bar.append(button(tr('previous'),()=>{offset-=10;void load();}));
        bar.append(node('span',(offset/10+1)+' / '+Math.ceil(page.total/10)));
        if(offset+10<page.total)bar.append(button(tr('next'),()=>{offset+=10;void load();}));
        root.append(bar);
      }
    }catch(e){notify(readableError((e as Error).message),'err');}
  }
  return {load,setLocale(l:Locale){
    locale=l;document.getElementById('lessonsNav')!.textContent=tr('name');
    if(!root.hidden&&root.childElementCount)void load();
  },capture(source:number,revision:number){
    return button(tr('capture'),async()=>{
      try{
        const {result}=await call('lessonCapture',{source,revision});
        if(!result){notify(tr('skip'),'info');return;}
        query='#'+source;offset=0;status=result.status==='pending'||result.status==='approved'?result.status:'history';
        location.hash='sec-lessons';
      }catch(e){notify(readableError((e as Error).message),'err');}
    });
  }};
}
