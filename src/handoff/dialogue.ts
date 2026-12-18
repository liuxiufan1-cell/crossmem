import {redactCredentials} from '../memory/store.js';

// A bare follow-up has no subject to embed. Only resolve it against a known scope.
const prompts=new Set([
  '继续','继续吧','继续上次','接着上次','接着做','接下来','接下来的','接下来呢','接下来干什么','下一步','下一步呢','然后呢','上次到哪了',
  'continue','please continue','go on','keep going','resume','next','next step','what next',"what's next",'what is next',
  '続き','続けて','続きをお願いします','次は','次の作業','계속','다음 단계','continúa','continuar','qué sigue','siguiente paso',
  'la suite','on continue','étape suivante','weiter','nächster schritt','continua','próximo passo','avanti','продолжай','дальше',
  'تابع','ما التالي','आगे बढ़ें','lanjutkan','tiếp tục','ทำต่อ','devam','ga verder','dalej','продовжуй','ادامه بده',
  'চালিয়ে যান','جاری رکھیں','teruskan','ituloy','endelea','fortsätt','συνέχισε','המשך','continuă','pokračuj',
]);
export function isContinuation(query:string){
  const text=query.normalize('NFKC').trim().toLowerCase().replace(/^[¿¡]+|[。.?!！？、，,]+$/gu,'').trim();
  const short=text.replace(/[，、,\s]/g,'');
  return prompts.has(text)
    || /^(?:请|麻烦你|咱们)?(?:还是)?(?:接着(?:弄|做|来)|继续(?:做|处理|弄)?|接上)?(?:刚才|上次|之前|方才)(?:的)?(?:那个|那项|这个|那个任务|那件事)(?:继续|接着(?:来|做|弄)|做下去)?(?:吧|啊)?$/.test(short)
    || /^(?:接着弄|接着来|继续做|继续处理|接着做下去|接着往下做|往下做|接着干|接着上次的|继续上次的)(?:吧|啊)?$/.test(short)
    || /^(?:pick up where we left off|continue that one|resume that task|前回の続き|さっきの続き|続きをお願い)$/.test(text);
}

const inquiry=/只问|仅询问|只想知道|不需要修改|先不动|不做修改|不执行|先讨论|先说说|不改动|仅查看|只看|只读|只查询|查看|查询|汇报|展示|列出|解释|建议|不要|先别|暂不|别动|先不|有必要|是否|为什么|怎么样|进度如何|什么进度|到哪了|什么情况|做到哪|怎么回事|还剩|剩下什么|什么状态|弄好没|进展|状态如何|完成了多少|还差什么|下一步呢|接下来干什么|怎么办|怎么做|可以吗|了吗|了没|\b(?:status|explain|what|why|how|suggest|do not|don't|which)\b|進捗|教えて|しないで|[?？]/i;
const resume=/上回|往下做|继续|接着|接上|接下来|接手|上次|刚才|昨天那个|之前那个|接续|再弄|\b(?:continue|resume|pick up|carry on|keep going|go on|last time)\b|続[けき]|再開|前回/i;
const action=/修复|修改|实现|开发|执行|验证|测试|调整|排查|完善|优化|解决|改成|替换|新增|重构|补齐|接入|新建|创建|重试|把.{1,50}(?:改|做|弄)|\b(?:fix|run|implement|verify|update|build|test|create|change)\b|実装|修正|検証して|直して|見直して|試して|確認して/i;
export function workRequest(text:string){
  if(statusRequest(text)||/^(?:下一步|接下来|接下来的|然后呢|接下来呢|next(?: step)?|次は|次の作業)[。.!！]*$/i.test(text.trim()))return false;
  return explicitHandoff(text)||action.test(text)||isContinuation(text)||/继续|接着|接手|接续|再弄|\b(?:resume|continue|pick up|carry on)\b|続けて|再開/i.test(text)||selection(text).length>0;
}
// Only bare, read-only questions can use the existing session focus. A named
// topic, project or identifier must go through normal matching.
export function currentStatus(text:string){
  return /^(?:(?:请)?(?:看下|看看|查看|汇报|告诉我)?(?:现在|目前|当前|这个|这项)?(?:任务|项目)?(?:的)?(?:进度|做到哪了|进展|还剩什么|还差什么|还剩哪些|还剩多少)(?:怎么样|如何|到哪了|到哪里了|呢|了)?|(?:show |check )?(?:current |task )?(?:status|progress)|what(?:'s| is) (?:left|the (?:current )?status)|(?:現在の|今の)?(?:タスクの)?進捗(?:状況)?(?:は|を教えて|を確認して)?)[。.!！?？]*$/iu.test(text.normalize('NFKC').trim());
}
export function explicitHandoff(text:string){
  return /^(?:接手接力棒|继续接力棒(?:里的任务)?|接手上次交接的任务|resume (?:the )?handoff|引き継ぎを再開)[。.!！]*$/iu.test(text.normalize('NFKC').trim());
}
export function statusRequest(text:string){return inquiry.test(text)||currentStatus(text);}
export function followUpRequest(text:string){
  return resume.test(text)||isContinuation(text)||selection(text).length>0;
}

// A numbered quotation supplies subjects, never a task ID or an instruction on its own.
export function selection(text:string){
  const items=[...text.matchAll(/^\s*\d+[.、)）]\s*\*\*([^*\n]{2,60})\*\*/gm)];
  return items.map(m=>m[1]);
}
const fold=(text:string)=>text.normalize('NFKC').toLowerCase();
const filler=/还是|上回|往下做|接着(?:搞|干)|那部分|那件事儿|事儿|请把|帮忙|搞定|排查|完善|优化|开发|实现|调整|顺便|帮我把|把|改一下|修一下|再试试|接着(?:弄|做|来|处理)?|继续(?:弄|做|处理)?|接下来|请帮我|麻烦你|帮我|咱们|我们|刚才|之前|昨天|上次|前面|那个|这个|那块|这块|那项|这项|那件事|问题|任务|工作|修复|修改|复测|检查|验证|测试|处理|一下|的|吧|请|前回|昨日|続きをお願いします|続けて|続き|再開|お願い|[のをに]|(?:\b(?:please|the|on|from|last time|that|previous|yesterday|continue|resume|pick up|carry on|work|task|issue|check|fix|test|verify|with)\b)/giu;
const compact=(s:string)=>fold(s).replace(filler,' ').replace(/[\s\p{P}\p{S}]/gu,'');

// Some short verification requests name the pending check and the task in
// one phrase. Only a literal match against both live fields is eligible.
export function checkSubject(query:string){
  const text=fold(query).trim().replace(/[。.!！]$/,'');
  if(statusRequest(text)||/不要|先别|无需|不必|ではなく|\b(?:not|instead|except|without)\b/.test(text))return;
  const target=text.match(/^(?:(?:请|帮我)?(?:再)?(?:检查|复查|复测|核验)(?:一下)?|(?:please )?(?:check|recheck|retest) )(.+)$/)?.[1]
    ??text.match(/^(.+)を(?:確認|再確認|再テスト)して(?:ください)?$/)?.[1];
  if(target&&target.length<=64&&/^[\p{L}\p{N} ]+$/u.test(target))return target.trim();
}

export function matchesCheck(subject:string,title:string,pending:string){
  const live=[fold(title),fold(pending)];
  if(live.some(s=>s.includes(subject)))return true;
  for(let i=2;i<=subject.length-2;i++){
    const a=subject.slice(0,i).trim(),b=subject.slice(i).trim();
    if(a.length<2||b.length<2||/[a-z0-9]/.test(subject[i-1])&&/[a-z0-9]/.test(subject[i]))continue;
    if(live[0].includes(a)&&live[1].includes(b)||live[1].includes(a)&&live[0].includes(b))return true;
  }
  return false;
}

// Only promote a match if the current title and live next step explain every
// subject. No recency bonus, historical evidence or prior cursor breaks a tie.
export function dialogueMatch(query:string,rows:{source:number;title:string;pending:string}[]){
  // Ignore a negated topic only when the user supplies a distinct positive action.
  query=query.replace(/^(?:先别|暂不|不要|别)(?:做|处理|动)?[^，,。；;]+[，,。；;]\s*(?=继续|改做|接着)/,'');
  if(!rows.length||/不要|不是|先别|换一个|另一个|instead of|rather than|ではなく/i.test(query))return;
  const selected=selection(query);
  const topics=selected.length?selected.map(compact):fold(query).replace(filler,' ')
    .match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|[a-z0-9]+(?:[_.-][a-z0-9]+)*/gu)??[];
  const parts=[...new Set(topics.filter(Boolean))];
  if(!parts.length||parts.length>16)return;
  const candidates=rows.map(row=>{
    const live=[compact(row.title),compact(row.pending)];
    const words=new Set(fold(row.title+' '+row.pending).match(/[a-z0-9]+(?:[_.-][a-z0-9]+)*/g)??[]);
    const hits=parts.filter(t=>!selected.length&&/^[a-z0-9]/.test(t)?words.has(t):live.some(s=>s.includes(t)));
    return {row,hits};
  });
  const complete=candidates.filter(c=>c.hits.length===parts.length);
  if(complete.length>1)return {review:complete.map(c=>c.row.source)};
  const weight=parts.reduce((n,t)=>n+(/^[a-z]/.test(t)?Math.min(3,t.length):t.length),0);
  if(complete.length===1 && weight>=4 && parts.some(t=>t.length>=2)){
    return {source:complete[0].row.source};
  }
  const partial=candidates.filter(c=>c.hits.some(t=>t.length>=2));
  if(partial.length>1 && parts.every(t=>partial.some(c=>c.hits.includes(t))))return {review:partial.map(c=>c.row.source)};
}

// Keep the actual statement, including negatives, for both progress and note extraction.
const naturalFacts:[string,RegExp][]=[
  ['解决方案',/^(?:(?:本次|这次|刚才|我|我们|现已|已|刚刚|刚)\s*)?(?:恢复|更新|修复|补充|修正|调整|添加|完成|移除|写完|合并|实现|优化|验证|替换|改进|切换|解决|修改|重构|连接|部署|重新安装|重新构建)了\S|(?:开通|打通|完成|恢复|连上|搞定|通过|对齐|修正|接通|生效|解决|成功|改完|做完|合并|部署|上线|写完|恢复正常)了[。！!]?$/],
  ['验证与结果',/^(?:the |our )?[\w -]{1,48} (?:is|are|was|were) (?:now )?(?:ready|working|complete|resolved|updated|available|restored|fixed|finished|done|running smoothly)[.!]?$/i],
  ['验证与结果',/(?:找到了|确认了|查到了|定位到了|定位了|找出来了|排除了|复现了|核实了|核对完了|查明了|弄清了|查清了|验证完毕|排查完毕|检查完毕)[^。！？]{0,40}[。！!]?$/],
  ['解决方案',/(?:已(?:经)?|终于|顺利|成功)(?:把|将)?[^，。！？]{0,30}(?:打包|校验|建好|合并|启用|改好|同步|迁移|实现|修复|接入|更新|提交|恢复|跑完|构建|完成|备份|配置)(?:完毕|成功|好了|完了|完成|了)?[。！!]?$/],
  ['验证与结果',/\b(?:is|are|was|were) (?:now )?(?:correct|ready|working|complete|available|done|stable|fixed|successful|resolved)(?: now)?[.!]?$/i],
  ['验证与结果',/^(?:已)?(?:复核|复查|联调|验收|自测|测试|回归|复测|检查).{0,18}(?:正常|通过|成功|失败|异常|不通过|无误)|\b(?:checks?|tests?|build|verification) (?:has |have )?(?:succeeded|passed|failed)\b/i],
  ['解决方案',/(?:已经?|刚刚|刚才|终于|现在)(?:把[^，。！？]{1,25})?(?:恢复|更新|添加|调整|修改|修正|修复|替换|合并|实现|迁移|接好|接入|完成|做完|重新部署|上线)|(?:処理|設定|動作|表示|機能)が(?:正常に戻り|安定し|改善し)ました/],
  ['解决方案',/(?:建|搭|接|调|补|修|改|写|设|配|装|做|整理|编译|配置|部署|调整|设置|处理|连接|准备|安装|合并)好了[。！!]?$/],
  ['验证与结果',/\b(?:now (?:looks|works|runs|displays|opens|renders) (?:right|fine|correctly|smoothly|normally|properly)|is now (?:working|correct|complete))\b/i],
  ['验证与结果',/^(?:验证结果|实测结果|测试结果|复测|联调|自测|冒烟测试|验收|test results?|verification results?|テスト結果|検証結果)\s*(?:[：:]|.{0,14}(?:通过|正常|完成|成功|失败|不符|异常|未通过|合格|不合格))/i],
  ['解决方案',/(?:^|[^不未没无])(?:能|可以)(?:正常|顺利)?(?:用|运行|显示|启动|打开|使用|连接|加载|提交|安装|切换|保存|访问|导出|同步|工作|播放|输入|操作|读写|发送|导入)了[。！!,.，]?$|(?:恢复正常|正常运行|跑通|生效|上线|已就绪|已完成|已修复|已解决|已恢复)[了。！!]*$/],
  ['解决方案',/^(?:we |i )?(?:have |just )?(?:merged|shipped|deployed|completed|tested|verified|restored|patched|repaired|finished|removed|corrected)\b|\b(?:runs?|works?|loads?|opens?|builds?|passes)(?: correctly| properly| successfully| as expected)? now\b|(?:安定|完了|復旧|対応|解消|動作確認|更新|検証)しました|(?:修正|対応|反映)済みです/i],
  ['关键决定',/^(?:我们|我|本次|最终)?(?:已(?:经)?)?(?:决定|确定采用|选择了)|^(?:we |i )?decided to |採用を決定|ことにしました/i],
  ['原因',/^(?:原来是|查出来是|问题出在|根因是|原因是|已确认原因|问题由|原因は|原因が|the (?:root )?cause (?:was|is)\b)/i],
  ['失败尝试',/^(?:尝试|试过|已尝试|我试|tried |we tried |試した).*(?:无效|失败|没解决|没有解决|未解决|failed|did not work|改善せず|失敗)/i],
  ['解决方案',/(?:已(?:经)?|终于|刚刚|刚|现在|都|后)(?:能|可以|恢复|正常|通过|完成|做完|跑通|解决|成功|生效|搞定|写好|做好).{0,28}(?:了|完毕|成功|正常|做完|检查)[。！.!]?$|(?:没问题了|不再(?:崩溃|报错|卡住|闪退)|直りました|完了しました)[。！.!]?$|\b(?:works? now|is working now|is fixed|was resolved)[.!]?$/i],
  ['解决方案',/(?:现在|已经|终于)(?:可以|能)(?:正常)?[^。！?？]{1,20}了[。！!]?\s*$|(?:之后|以后|恢复)正常了[。！!]?$/],
  ['解决方案',/(?:已(?:经)?(?:合并|接通|上线|部署|移除)|(?:换|去|删|改)掉了|(?:修|调|改|写|跑)完了|不会再.{1,12}了|(?:修正|対応)済み|\bwas (?:fixed|updated|merged|deployed)\b)/i],
  ['验证与结果',/\b(?:installation|deployment|migration|test suite|checks?) (?:failed|passed|succeeded)\b/i],
  ['解决方案',/(?:已经?|现已)(?:修好|修复|改好|写好|做完|调整完|完成|解决|搞定|处理完|实现|更新|补齐)(?:了|完毕)?[。！.!]?$|(?:改好了|修好了|写好了|做完了|搞定了|解决了|修复完毕)[。！.!]?$/],
  ['解决方案',/^(?:最终通过|最终采用|解决办法是|修复方法是|最終的に|fixed by |resolved by |(?:我(?:们)?)?(?:已(?:经)?(?:完成|实现|修复|解决|调整|更新|改为|改用|添加|补齐|修改|接入|重构|移除|修正|替换)|修复了|解决了|完成了|改成了|实现了|添加了|修正了)|(?:(?:we|i) (?:have )?)?(?:fixed|implemented|updated|added|resolved) )|(?:修正|実装|変更|追加)しました/i],
  ['验证与结果',/^(?:实测|经验证|回归测试|已通过|测试通过|検証済み|verified (?:by|with)|tests? passed)|(?:测试|构建|编译|验证|回归).{0,16}(?:通过|成功|失败|未通过)|(?:tests?|build) (?:have |has )?(?:passed|failed)|(?:テスト|検証).{0,10}(?:成功|失敗|通過)/i],
];
// A time cue is a pending step only when an action follows it. Use the
// same condition at clause boundaries and in the progress extractor.
const deferredAction=/^(?:等|到)?(?:明天|后天|明早|今晚|晚点|稍后|回头|过会儿|过(?:几|一|两|三|\d+)(?:天|周|小时|分钟)|下次|下周|下回|本周|周末|周[一二三四五六日]|星期[一二三四五六日])[^，。]{0,14}(?:再|继续|检查|复测|验证|改|修|补|做|测|跑|处理|确认|核对|试|整理|更新|提交|实现|发布|把)|^(?:明日|あとで|来週|次に)(?:は|に|から|、).+(?:ます|予定です)[。.]?$/;

// Only break a sentence at a comma when the next part carries its own
// verification or pending action. Keep causes, units and ordinary lists intact.
const startsClause=[
  deferredAction,
  /^(?:回归测试|复测|测试(?:已|通|失|未)|验证(?:已|通|失|未))/,
  /^(?:但是|但|不过|可是|然而|目前|暂时)?(?:还需|仍需|还要|还得|还差|只剩|剩下|剩[一两几]|还没|尚未|接下来|下一步|依旧|仍然|尚有|还有|还存在|剩余)/,
  /^(?:之后|后面|后续|次は|次回は)/,
  /^(?:但是|但|不过|可是|然而)?[^，。]{1,22}(?:还得|还需|还要|依旧|仍然|还是|还在|还会|尚未|仍有|还没|留到|待查)/,
  /^(?:(?:i |we )?still need to |next step|but .{0,32}(?:still|not yet|remains)|(?:tomorrow|later) (?:i|we))/i,
];
function splitClauses(line:string){
  const result:string[]=[];
  for(const sentence of line.split(/[；;]|(?<=[。！？])|(?<=[.!?])\s+/)){
    let from=0;
    for(const comma of sentence.matchAll(/[，,]\s*/g)){
      const next=comma.index+comma[0].length;
      if(startsClause.some(pattern=>pattern.test(sentence.slice(next,next+80)))){
        // “Tried X, still failed” describes one failed attempt, not a new to-do.
        const before=sentence.slice(from,comma.index).trim();
        if(/(?:尝试|试过|试了|试着|tried|試した)/i.test(before)&&/^(?:仍然|依旧|还是|但|却|but|still)/i.test(sentence.slice(next)))continue;
        result.push(before);
        from=next;
      }
    }
    result.push(sentence.slice(from).trim());
  }
  return result.filter(Boolean);
}

export function statementLines(text:string){
  const lines:string[]=[];
  let fence=false,section='';
  for(const raw of text.split(/\r?\n/)){
    if(/^\s*(?:\x60{3}|~~~)/.test(raw)){fence=!fence;section='';continue;}
    const heading=raw.trim().replace(/^#{1,6}\s*/,'').replaceAll('**','').replace(/[:：]$/,'').trim();
    if(!fence && /^(待办|下一步|剩余工作|待验证|todo|next steps?|remaining work|次の作業|残作業|已完成|已验证|完成情况|done|completed|完了)$/i.test(heading)){
      section=/^(已完成|已验证|完成情况|done|completed|完了)$/i.test(heading)?'结果':'待办';
      continue;
    }
    const line=raw.trim().replace(/^(?:[-*•]|\d+[.)、])\s+/,'').replaceAll('**','');
    if(fence||!line||/^(?:>|模板|(?:以下|下面)(?:是|为)?(?:一个)?(?:示例|例子|范例|模板)|用户(?:说|表示)|之前的回复|你(?:说|提到)|引用|示例|例如|举例|假设|如果|比如|样例|假如|参考示例|example\b|for example|if |仮に|例[:：])/i.test(line))continue;
    const marker=line.match(/^(✅|⏳|☑️?|⬜)\s*(.+)$/u);
    if(marker&&!/[？?]$/.test(line)){
      lines.push((/^(?:✅|☑)/u.test(line)?'结果：':'待办：')+marker[2]);continue;
    }
    const list=/^\s*(?:[-*•]|\d+[.)、])\s+/.test(raw);
    if(list && (section || /^\[[xX ]\]/.test(line))){
      const item=line.replace(/^\[[xX ]\]\s*/,'');
      const label=/^\[[xX]\]/.test(line)?'结果':/^\[ \]/.test(line)?'待办':section;
      if(item&&!/^(?:如果|建议|假设|计划|示例)|[?？]$/.test(item))lines.push(label+'：'+item);
      continue;
    }
    if(line)section='';
    lines.push(...splitClauses(line));
  }
  return lines;
}
const intentOnly=/^(?:仅供参考|可能|应该|可以尝试|打算|准备|建议|将要|预计|计划|如果|假设|需要|尚需|待|还需|还要|下一步|接下来|(?:i|we) (?:plan|will|would)|if |next |予定|これから)|[？?]$/i;
export function factType(text:string){
  if(/(?:不能|没能|未能|没有|无法|未|没)(?:找到|确认|定位|查到|排除|复现|查明|核实|核对)/.test(text))return;
  if(/^(?:据说|听说|别人|用户|你说|原计划|是否|等到|只要)|^(?:no |nothing |neither )|\b(?:not|never)\b(?! work)/i.test(text))return;
  const diagnosis=/^(?:原来是|查出来是|问题出在|根因是|原因是|已确认原因|问题由)/.test(text);
  const negated=/(?:尚未|还没|并未|未能|没有|无法|不曾|未|没)(?:完成|解决|成功|通过|生效|打通|连上|写完|修好|修复|改好|恢复|更新|实现|发布|切换|修改|安装|部署|合并)/;
  if(!diagnosis&&negated.test(text)&&!/(?:测试|验证|复测|尝试|试过|检查)/.test(text))return;
  if((intentOnly.test(text)&&!/^准备工作已(?:经)?完成/.test(text))||/不确定|据说|能否|好像|假设|假如|如果|等到|有可能/.test(text))return;
  if(/^(?:我|我们)?(?:将|会|打算|计划|准备(?!工作已)|建议|想要)|(?:测试|验证)通过后|(?:should|would|could) (?:be |have )?passed/i.test(text))return;
  const unfinishedClaim=/尚未|还没|并未|未曾|没能|未能|没有成功|并没有|没有(?:完成|修复|解决)|没(?:写好|改好|修好|做完)/.test(text);
  if(!diagnosis&&unfinishedClaim&&!/(?:测试|尝试|试过|验证)/.test(text))return;
  if(/^(?:最好|希望|也许|推测|看上去|看起来|假定)|(?:还没|并未|尚未|没|没有|无法|不)(?:能|可以)(?:正常)?|(?:能|可以)否|^(?:he|she|they|you|i|we) (?:will|may|might|could|should) |(?:しよう|予定|かもしれません)/i.test(text))return;
  // Chinese result complements can precede the object or end the clause.
  const completed=/(?:提交|处理|调试|测试|核验|同步|编译|调通|结束|跑通|导入|导出|开启|清理|写入|清空|重建|移除|改完|合并|迁移|备份|安装|生成|重启|修复|调整|补充|部署|恢复|接通|完成|(?:建|搭|接|调|补|修|改|写|设|配|装|做|整理|校验|配置|连接|准备)好)了/;
  if(!/(?:没|未|不|无法|应当|打算|计划|希望|也许|可能|建议|假设|用户说|如果|需要)/.test(text)&&completed.test(text))return '解决方案';
  if(/(?:没有再|没再|不再)(?:发生|出现|闪烁|闪退|卡住|报错|崩溃|卡顿|复现|丢失|重复)/.test(text))return '验证与结果';
  const statement=text.replace(/^(?:我(?:们)?)?(?:刚刚|刚才|刚|目前|现已|这次|本次)(?:已经|已)?(?=修复了|完成了|实现了|调整了|更新了|解决了|改成了|添加了)/,'');
  return naturalFacts.find(([,test])=>test.test(statement))?.[0];
}

const unfinished=/^(?:还(?:需要|需|要|得)|仍(?:需要|需|要)|尚需|还差|只剩(?:下)?|剩下(?:的工作|的部分|的(?=是|要))?(?:是|要)?|接下来(?:需要|还要|要|会|将|我会)?|下一步(?:需要|要|会|将|我会)?|待办|待验证|(?:i |we )?still need to |remaining work|next\b(?: step)?(?:,? (?:i|we)(?: will|'ll)?)?|次の作業|次は|引き続き)[：:，,、\s]*(.+)$/i;
const negative=/不合格|未成功|还没|并未|没有完成|未通过|不通过|没通过|未完成|失败|尚未|没有通过|尚未执行|未验证|未经验证|未测试|未检查|未解决|仍有|有待|待验证|未确认|失敗|未確認|\b(?:failed|not|pending|incomplete|blocked)\b/i;
const empty=/^(?:无|没有|暂无|なし|none|完了|nothing)(?:[。.!！]|$)/i;

export function verifiedStatement(line:string){
  return !negative.test(line)&&!intentOnly.test(line)
    && /(?:测试|构建|编译|验证|回归|検証|テスト|verification|tests?|build).{0,55}(?:通过|成功|合格|\b(?:passed|succeeded)\b)/i.test(line);
}

export function progressReport(reply:string){
  const text=redactCredentials(reply);
  const lines=statementLines(text);
  const facts:string[]=[],steps:string[]=[];
  let end=false,explicit=false;
  for(const line of lines){
    if(line.includes('[已脱敏]'))continue;
    const clause=line.replace(/^(?:但是|但|不过|可是|然而|but )/i,'').replace(/^(?:暂时|目前|现在)(?=只剩|还需|仍需|还有|剩下|尚未)/,'');
    if(!/[?？]$/.test(clause)){
      // Keep the affected object and any time constraint with an unresolved issue.
      const unresolved=/^[^，。]{0,30}(?:依旧|仍然|仍会|还会|还是|仍有|还存在)(?:会|有|无法)?[^，。]{0,20}(?:无响应|闪退|报错|卡住|不对|失败|崩溃|超时|丢失|异常|错误|错位|延迟|不生效|打不开)/;
      if(unresolved.test(clause)||deferredAction.test(clause)||/^(?:the |our ).{1,40}\b(?:still (?:running|pending|failing|missing)|not yet (?:ready|finished|complete)|remains? (?:open|pending))\b/i.test(clause)){
        steps.push(clause);continue;
      }
      if(/^(?:the [\w -]{1,40}|we|i|our team) (?:still )?(?:needs? to|must|has to|have to) \w/i.test(clause)&&!/^(?:i|we) still need to /i.test(clause)){
        steps.push(clause);
        continue;
      }
      const missing=clause.match(/^(?:i'm|i am|we're|we are) still missing (?:an? |the )?(.+)$/i);
      if(missing){steps.push(missing[1]);continue;}
    }
    if(/^(?:未完成|未处理|待处理|后续任务|剩余事项|todo)[:：]/i.test(clause)){
      const value=clause.replace(/^[^:：]+[:：]/,'').trim();
      if(value&&!empty.test(value))steps.push(value);
      continue;
    }
    if(/^(?:还没(?:有)?|尚未)(?:做|测|检查|运行|核验|验证|完成|复测|处理|进行)/.test(clause) && !/[?？]$/.test(clause)){
      steps.push(clause);
      continue;
    }
    const future=clause.match(/^(?:残りは|あとは|次回は|(?:tomorrow |later )?(?:i|we)(?: will|['’]ll) )(.+)$/i);
    if(future && !/[?？]$/.test(clause)){
      steps.push(future[1]);
      continue;
    }
    if(/^(?:剩[一两几]|(?:尚有|还有).{1,35}(?:待|需要|等待|未)|[^。]{1,24}(?:还没|留到(?:下次|下周|周.|明天)))/.test(clause)&&!/[?？]$/.test(clause)){
      steps.push(clause);continue;
    }
    if(/^(?:(?:明天|明早|今晚|稍后|下次|下回|回头|随后|之后|后面|后续)(?:再|要|会|继续|补|重新|把)|[^。！？]{1,16}还(?:得|需|要))/.test(clause)
      && !/[?？]$/.test(clause)&&!intentOnly.test(clause)){
      steps.push(clause);continue;
    }
    const match=clause.match(unfinished);
    if(match){
      const next=match[1].trim();
      if(/^(?:下一步|待验证|next step|次の作業)\s*[:：]/i.test(line))explicit=true;
      if(empty.test(next))end=true;
      else if(next.length>1&&!/[?？]$/.test(next))steps.push(next);
      continue;
    }
    if(/^(?:决策|决定|关键决定|失败原因|失败尝试|方案|验证|结果|完成|已完成|decision|failed attempt|solution|verification|決定|検証|解決策)[:：]\s*\S/i.test(line)||factType(line))facts.push(line);
    if(/全部(?:工作)?已完成|没有剩余任务|全部完成|无剩余工作|\bno remaining (?:work|tasks)\b|すべて完了/i.test(line))end=true;
  }
  const verified=facts.some(verifiedStatement)&&!lines.some(t=>negative.test(t));
  const pending=[...new Set(steps)].join('\n');
  return {progress:facts.length>0,explicit,pending,end:end&&!pending,verified};
}
