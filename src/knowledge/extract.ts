import {factType,statementLines} from '../handoff/dialogue.js';
import {redactCredentials} from '../memory/store.js';

const fields: [string, RegExp][] = [
  ['目标与现象',/^(目标|现象|问题描述|goal|symptom|目的|現象)\s*[:：]\s*/i],
  ['环境与适用条件',/^(环境|版本|适用条件|使用场景|适用范围|前提|environment|version|applies to|conditions?|環境|条件|適用条件)\s*[:：]\s*/i],
  ['关键决定',/^(?:关键决定|决定|决策|decision|決定)\s*[:：]\s*/i],
  ['原因',/^(根因|原因|root cause|cause)\s*[:：]\s*/i],
  ['失败尝试',/^(失败尝试|失败原因|无效尝试|failed attempt|失敗した試み|失敗)\s*[:：]\s*/i],
  ['解决方案',/^(最终方案|方案|解决方案|解决方法|正确做法|正确用法|修复|solution|fix|workaround|解決策|対策|解決方法)\s*[:：]\s*/i],
  ['验证与结果',/^(验证方法|验证结果|验证|测试结果|测试|复测|结果|verification|validation|test results?|test|result|検証結果|検証|テスト|結果)\s*[:：]\s*/i],
  ['来源资料',/^(文件|证据|来源|日志|source|file|evidence|出典|ファイル)\s*[:：]\s*/i],
];

export function extractFacts(events: {evidence?:unknown;revision?:unknown}[]) {
  const groups=new Map<string,Map<string,number>>();
  for(const event of events){
    for(const text of statementLines(redactCredentials(String(event.evidence)))){
      const field=fields.find(([,pattern])=>pattern.test(text));
      const label=field?.[0] ?? factType(text);
      if(!label)continue;
      const value=field ? text.replace(field[1],'').trim() : text;
      if(value && value!=='[已脱敏]'){
        if(!groups.has(label))groups.set(label,new Map());
        const group=groups.get(label)!;
        group.delete(value);
        group.set(value,Number(event.revision));
      }
    }
  }
  return groups;
}
export const factLabels=fields.map(([label])=>label);
