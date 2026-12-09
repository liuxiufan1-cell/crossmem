export const STOP_CHITCHAT = new Set([
  '你好', '您好', '在吗', '谢谢', '感谢', '好的', '收到', '明白了', '可以', '继续', '开始',
  'hello', 'hi', 'hey', 'thanks', 'ok', 'okay', 'yes', 'no', 'continue', 'start',
]);

export const QUERY_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where', 'which',
  'how', 'why', 'are', 'was', 'were', 'have', 'has', 'had', 'not', 'but', 'can', 'could',
  'would', 'should', 'will', 'just', 'about', 'into', 'your', 'you', 'they', 'them',
  '什么', '怎么', '如何', '为什么', '哪里', '哪个', '哪些', '可以', '能够', '需要', '应该',
  '一个', '一些', '一下', '这个', '那个', '这些', '那些', '现在', '目前', '如果', '因为',
  '所以', '但是', '然后', '或者', '以及', '还有', '已经', '正在', '没有', '不是', '就是',
  '关于', '问题', '情况', '东西', '时候', '地方', '方法', '方式', '意思', '区别', '对比',
  '请问', '帮我', '告诉', '解释', '看看', '分析', '整理', '总结', '继续', '接着', '进行',
]);

export const GENERIC_NOISE_TERMS = new Set([
  'github', 'git', 'project', 'projects', 'code', 'file', 'files', 'repo', 'repository',
  'app', 'web', 'http', 'https', 'json', 'yaml', 'markdown', 'tool', 'tools', 'error', 'issue',
  '项目', '仓库', '代码', '文件', '工具', '系统', '程序', '脚本', '配置', '设置', '内容', '资料',
  '问题', '办法', '方案', '功能', '模块', '接口', '服务', '目录', '路径', '格式', '列表', '记录',
  '这种', '这个', '那个', '怎么', '如何', '什么', '为什么', '有没有', '是不是', '能不能',
]);

export function truncateText(text: string, maxChars = 600): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars)}…（已截断，原文共 ${clean.length} 字）`;
}

export function extractTerms(query: string): string[] {
  const norm = String(query || '').normalize('NFKC').trim();
  const latinWords = (norm.toLowerCase().match(/[a-z0-9_#+.-]{2,}/g) || [])
    .filter((w) => !QUERY_STOPWORDS.has(w));
  const rawCjk = norm.match(/[\u3040-\u30ff\u4e00-\u9fff]{2,}/g) || [];
  const cjkTerms = new Set<string>();

  for (const seg of rawCjk) {
    const parts = seg.split(
      /(?:怎么|如何|什么|为什么|区别|还是|或者|以及|这个|那个|请问|帮我|一下|的是|就是|について|とは|ですか|ますか|の|を|に|が|は|で|と|も|へ)/g
    );
    for (const p of parts) {
      const t = p.trim();
      if (t.length >= 2 && !QUERY_STOPWORDS.has(t)) {
        cjkTerms.add(t);
        if (t.length >= 4 && t.length <= 12) {
          for (let i = 0; i <= t.length - 2; i++) {
            const bi = t.slice(i, i + 2);
            if (!QUERY_STOPWORDS.has(bi)) cjkTerms.add(bi);
          }
        }
      }
    }
  }

  return [...new Set([...latinWords, ...cjkTerms])]
    .sort((a, b) => b.length - a.length)
    .slice(0, 10);
}

export function expandSynonyms(terms: string[], synonymGroups: string[][]): { primary: string[]; expanded: string[] } {
  const expandedSet = new Set<string>(terms);
  const lowerTerms = terms.map((t) => t.toLowerCase());

  for (const group of synonymGroups) {
    const groupLow = group.map((g) => g.toLowerCase());
    const matched = lowerTerms.some((t) => groupLow.includes(t));
    if (matched) {
      for (const word of group) {
        expandedSet.add(word);
      }
    }
  }

  return {
    primary: terms,
    expanded: [...expandedSet].slice(0, 14),
  };
}
