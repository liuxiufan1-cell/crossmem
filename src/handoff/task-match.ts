import { basename } from 'node:path';

type Candidate = {source:number; card?:string; cwd:string; title:string; evidence:string; pending:string};
const numeralZeros=[0x660,0x6f0,0x966,0x9e6,0xe50];
function normalizeTaskText(s:string) {
  return s.normalize('NFKC').replace(/[٠-٩۰-۹०-९০-৯๐-๙]/g,c=>{
    const code=c.charCodeAt(0);
    const zero=numeralZeros.find(n=>code>=n&&code<n+10);
    return zero===undefined?c:String(code-zero);
  });
}
const fold=(s:string)=>normalizeTaskText(s).toLowerCase();
// Match explicit project labels even when a name has never appeared in the database.
const projectLabel=/(?:项目|プロジェクト|프로젝트|proyecto|projet|progetto|projeto|projekt|project|проект|проєкт|مشروع|پروژه|منصوبہ|परियोजना|প্রকল্প|proyekto|proyek|projek|dự án|โครงการ|proje|mradi|έργο|פרויקט|proiect)(?:\s*[:=]\s*|\s+)(?:["「《“]([^"」》”]+)["」》”]|([\p{L}\p{N}][\p{L}\p{N}_.-]*[\p{L}\p{N}]))/giu;
const versionLabel=/(?:\bv(?:ersion|ersión|ersão|ersione|ersie|erze|ersja)?|wersja|versiunea|versi|sürüm|версия|версія|έκδοση|الإصدار|نسخه|संस्करण|버전|รุ่น|phiên bản|版本|バージョン|نسخہ|সংস্করণ|גרסה|toleo|bersyon)\s*(\d+(?:\.\d+)*)(?![a-z0-9])|(?<![\d.])(\d+(?:\.\d+)+)\s*版/giu;
const platformNames=[
  ['windows','win32','win64','win10','win11','ウィンドウズ'],
  ['macos','mac os','mac','マック'],['ios','iphone','ipad','苹果手机'],
  ['android','安卓','アンドロイド'],['linux'],['webgl'],['wsl','wsl2'],
];
function words(text:string) {
  return new Set(fold(text).match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/g)??[]);
}
function platforms(text:string){
  const tokens=words(text);
  for(const token of fold(text).match(/[a-z0-9]+/g)??[])tokens.add(token);
  return platformNames.flatMap(([name,...aliases])=>
    [name,...aliases].some(t=>/^[a-z0-9]+$/.test(t)?tokens.has(t):fold(text).includes(t))?[name]:[]);
}
// Only require explicitly named technical features. Generic "login", "code" or "timeout"
// are not evidence of a particular authentication mechanism.
const features=[
  /双面|両面|\b(?:duplex|double[- ]sided|two[- ]sided)\b/,
  /票据|收据|小票|領収書|レシート|\breceipts?\b/,
  /\b(?:password|passphrase|contraseña|senha|passwort|passwords|şifre|пароль)\b|密码|密碼|パスワード|비밀번호|mot de passe|كلمة المرور|mật khẩu/,
  /\b(?:encrypt(?:ed|ion)?|cifrado|criptografia|verschlüsselung)\b|加密|暗号化|암호화|chiffrement/,
  /\b(?:2fa|mfa|totp|two[- ](?:factor|step)|multi[- ]factor)\b|双因素|双重验证|两步验证|多因素|二段階認証|二要素認証|多要素認証/,
  /\b(?:qr|qrcode)\b|二维码|扫码|掃碼/,
  /\bbluetooth\b|蓝牙|藍牙|ブルートゥース/,
  /\b(?:nfc|near[- ]field communication)\b|近场通信|近距離無線通信/,
  /\b(?:fingerprint|touch id)\b|指纹|指紋/,
  /\b(?:websocket|websockets)\b/,
];
// Opposite actions can have almost identical embeddings. A shared noun or a
// project match does not establish which direction the user means.
export function transferDirection(text:string){
  const q=fold(text);
  const outbound=/导出|匯出|書き出し|エクスポート|내보내기|экспорт|експорт|تصدير|निर्यात|রপ্তানি|خروجی|برآمد|ส่งออก|xuất (?:dữ liệu|ảnh|tệp|hàng loạt)|dışa aktar|εξαγωγ|ייצוא|ekspor|(?:^|[^a-z])(?:export|esport)(?:s|ed|ing|ar|er|e|eren|en|ación|ation|azione|ação|ul|u|vání|an)?(?![a-z])/u.test(q);
  const inbound=/导入|匯入|インポート|가져오기|импорт|імпорт|استيراد|आयात|আমদানি|ورود داده|درآمد|นำเข้า|nhập dữ liệu|içe aktar|εισαγωγ|ייבוא|\bimpor\b|(?:^|[^a-z])import(?:s|ed|ing|ar|er|e|eren|en|ación|ation|azione|ação|ul|u|vání|an)?(?![a-z])/u.test(q);
  return outbound===inbound?undefined:outbound?'out':'in';
}

function chapterNumber(s:string){
  if(/^\d+$/.test(s))return String(Number(s));
  const digit=(c:string)=>'零一二三四五六七八九'.indexOf(c);
  // Keep unsupported numerals distinct rather than collapsing them to the first digit.
  if(!/^(?:[一二三四五六七八九]?十[一二三四五六七八九]?|[零一二三四五六七八九])$/.test(s))return s;
  const [hi,lo]=s.split('十');
  return String(lo===undefined?digit(hi):(hi?digit(hi):1)*10+(lo?digit(lo):0));
}
function facts(text:string) {
  const normalized=fold(text);
  const chapters=Array.from(normalized.matchAll(/第\s*([一二三四五六七八九十百千零\d]+)\s*章|(?:\bchapter|capítulo|chapitre|kapitel|capitolo|hoofdstuk|rozdział|глава|розділ|الفصل|فصل|अध्याय|บทที่|bab|chương|bölüm|κεφάλαιο|פרק|sura|capitolul|kapitola|অধ্যায়|باب|kabanata)\s*(\d+)\b|제\s*(\d+)\s*장/gu),
    m=>chapterNumber(m[1]??m[2]??m[3]));
  const versions=Array.from(normalized.replace(/(\d)[,٫](?=\d)/g,'$1.').matchAll(versionLabel),m=>m[1]??m[2]);
  const tickets=normalized.replace(/\b[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b/g,'')
    .match(/\b(?!local-)[a-z][a-z0-9_]*-\d+\b/g)??[];
  return {platforms:platforms(normalized),chapters,versions,tickets};
}
export function taskReference(query:string) {
  const refs=Array.from(normalizeTaskText(query).matchAll(/(?<![a-z0-9_])(?:#([0-9]+)|((?:local-\d+)|(?:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})))(?![a-z0-9_-])/gi));
  return {present:refs.length>0,source:refs.length===1&&refs[0][1]?Number(refs[0][1]):undefined,
    card:refs.length===1?refs[0][2]?.toLowerCase():undefined};
}

// Match explicit identifiers before ranking. Similarity cannot override a conflict.
export function taskFilter(query:string,projects:string[]=[]) {
  const text=normalizeTaskText(query);
  const ref=taskReference(text);
  const requested=facts(text);
  const direction=transferDirection(text);
  const hasFacts=Object.values(requested).some(list=>list.length);
  const requiredFeatures=features.filter(pattern=>pattern.test(fold(text)));
  // An explicit project or platform does not by itself prove a topic match.
  const known=new Set(projects.map(fold));
  // A lowercase common noun (e.g. "tide") is not sufficient to select a project.
  const identifiers=new Set((text.match(/[a-z0-9]+(?:[-_.][a-z0-9]+)*/gi)??[])
    .filter(t=>/[A-Z]/.test(t)).map(fold));
  // A known name may start a hyphenated compound. Keep exact project IDs
  // authoritative and never split version numbers or known compound names.
  for(const word of [...identifiers]){
    if(known.has(word))continue;
    const hyphen=word.match(/^([a-z][a-z0-9]{2,})-[a-z]{3,}$/);
    if(hyphen && known.has(hyphen[1]))identifiers.add(hyphen[1]);
  }
  const names=new Set(projects.map(fold).filter(n=>n.length>=2&&
    (/^[a-z0-9_.-]+$/.test(n)?identifiers.has(n):fold(text).includes(n))));
  for(const m of text.matchAll(projectLabel)){
    const name=fold(m[1]??m[2]);
    if(!platforms(name).length&&!/^(?:the|this|that|my|our|in|on|for|of|with|is|name|test|update|version|v\d[\d.]*)$/.test(name))
      names.add(name);
  }
  const explicit=[
    /(?:项目|プロジェクト|프로젝트)["「《“]([^"」》”]+)["」》”]/gi,
    /\b(?:the|only)\s+([A-Z][A-Za-z0-9_-]+)\s+task\b/g,
    /(?:项目|プロジェクト|프로젝트)([a-z][a-z0-9_.-]*[a-z0-9])/gi,
    /\b([a-z][a-z0-9_.-]*[a-z0-9])\s*(?:项目|プロジェクト|\bproject\b)/gi,
    /(?:^|[^\w])([A-Z][A-Za-z0-9_-]+)\s*(?=の|的|版|で|を|安卓|第|\s+(?:v\d|Windows|Android|iOS|macOS))/g,
    /\b(?:on|in|for)\s+([A-Z][A-Za-z0-9_-]+)(?=\s+(?:for|on|when|chapter|version|v\d)|[.!?]?$)/g,
  ];
  for(const pattern of explicit)for(const m of text.matchAll(pattern)){
    const name=fold(m[1]);
    if(!requiredFeatures.some(pattern=>pattern.test(name))&&!platforms(name).length&&!/^(?:the|this|that|my|our|a|in|on|for|of|continue|check|test|verify|resume|ime|bluetooth|chapter|version)$/.test(name))
      names.add(name);
  }
  return (r:Candidate)=>{
    if(ref.present && r.source!==ref.source && (!ref.card||ref.card!==r.card))return false;
    const project=fold(basename(r.cwd));
    const heading=fold(r.title);
    if(direction){
      const target=transferDirection(heading);
      if(target&&target!==direction)return false;
    }
    const titleWords=words(heading);
    for(const name of names)if(known.has(name)&&name!==project)return false;
    for(const name of names)if(name!==project&&!titleWords.has(name)&&
      !(/[^a-z0-9_.-]/.test(name)&&heading.includes(name)))return false;
    if(requiredFeatures.length){
      const body=fold([r.title,r.evidence,r.pending].join('\n'));
      if(!requiredFeatures.every(pattern=>pattern.test(body)))return false;
    }
    if(!hasFacts)return true;
    const primary=facts(r.title);
    const details=facts(r.evidence+'\n'+r.pending);
    for(const key of Object.keys(requested) as (keyof typeof requested)[]){
      const have=primary[key].length?primary[key]:details[key];
      if(!requested[key].every(v=>have.includes(v)))return false;
    }
    return true;
  };
}
