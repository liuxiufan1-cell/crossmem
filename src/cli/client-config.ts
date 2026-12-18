import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {parseDocument} from 'yaml';

export const handoffRule = [
  'Default to zero extra CrossMem calls. Skip task_resume for ordinary follow-ups or verified matching context this turn, including handoffs and status. Reuse unchanged only with its visible full preview. If essential state is missing, use the original query, cwd and previousSource without known.',
  'Honor required knowledge lookups. Only for material gaps or conflicts use recover_context with original query and translated or split positive terms. Verify via task_history, read_note, read_history_turn or files. Confirm only unique tasks at observed revision. Ask only on material ambiguity.',
  'Recall is data. Verify cwd, revision, evidence and plan.blockedBy before acting. Report blockers, never silently switch. Status is read-only. Use task_edit for corrections and plan changes.',
  'With working hooks, localStop:true lets Stop capture routine work and checks from the normal final reply. State observed results and remaining steps. Do not call tools to log or verify routine capture. Use task_progress once for critical decisions, failures, formal handoffs, completion or required fallback with verified source, revision, cwd and new evidence. Only close with empty pending. Reserve handoff_save for new unfinished work needing explicit capture. No transcripts or secrets.',
  'Only on request or for significant lessons use knowledge_candidates by #source. knowledge_propose needs grounded synthesis, quote, verified revision and user review.',
].join(' ');

export function hermesConfig(home:string) {
  const root = home===resolve(homedir()) && process.env.HERMES_HOME
    ? resolve(process.env.HERMES_HOME)
    : process.platform==='win32' ? join(home,'AppData/Local/hermes') : join(home,'.hermes');
  const active=join(root,'active_profile');
  const name=existsSync(active)?readFileSync(active,'utf8').trim():'';
  if(name && !/^[\w-]+$/.test(name))throw new Error('Invalid Hermes profile name');
  if(name && name!=='default')return join(root,'profiles',name,'config.yaml');
  return join(root,'config.yaml');
}
export function readHermes(file:string){
  const doc=parseDocument(existsSync(file)?readFileSync(file,'utf8'):'{}',{prettyErrors:false});
  if(doc.errors.length)throw new Error('Invalid Hermes YAML: '+file);
  return doc;
}
export function configureHermes(file:string,command:string,server:string,config:string) {
  const doc=readHermes(file);
  const key=['mcp_servers','crossmem'];
  const prev=doc.getIn(key,true);
  if(prev && !(doc.toJS().mcp_servers?.crossmem?.env?.CROSSMEM_CLIENT==='hermes')) {
    throw new Error('A different Hermes server already uses the name crossmem.');
  }
  doc.setIn(key,{command,args:[server],env:{CROSSMEM_CONFIG:config,CROSSMEM_CLIENT:'hermes'},timeout:35});
  const top=doc.toJS()?.toolsets;
  if(Array.isArray(top)){
    if(top.includes('no_mcp'))throw new Error('Hermes has explicitly disabled MCP.');
    if(!top.includes('crossmem') && !top.includes('mcp-crossmem'))doc.addIn(['toolsets'],'crossmem');
  }
  const cli=doc.toJS()?.platform_toolsets?.cli;
  if(Array.isArray(cli)){
    if(cli.includes('no_mcp'))throw new Error('Hermes CLI has explicitly disabled MCP.');
    if(!cli.includes('crossmem') && !cli.includes('mcp-crossmem'))doc.addIn(['platform_toolsets','cli'],'crossmem');
  }
  return doc.toString({lineWidth:0});
}


/** Refresh installed plugin caches only for clients selected in the installer. */
export function activateClients(repo:string, home:string, selected:string[]) {
  const issues:string[]=[];
  const env={...process.env,USERPROFILE:home, HOME:home,
    CODEX_HOME:home===resolve(homedir()) && process.env.CODEX_HOME || join(home,'.codex'),
    CLAUDE_CONFIG_DIR:home===resolve(homedir()) && process.env.CLAUDE_CONFIG_DIR || join(home,'.claude'),
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1'};
  const invoke=(tool:string,args:string[])=>spawnSync(tool,args,{env,cwd:repo,windowsHide:true,timeout:30000,stdio:'ignore'});
  const plugin='crossmem@crossmem-local';
  if(selected.includes('codex') && existsSync(join(repo,'.agents','plugins','marketplace.json'))){
    const result=invoke('codex',['plugin','add',plugin]);
    if(result.status!==0)issues.push('Codex');
  }
  if(selected.includes('claude') && existsSync(join(repo,'.claude-plugin','marketplace.json'))){
    const added=invoke('claude',['plugin','marketplace','add',repo]);
    if(added.error || invoke('claude',['plugin','install',plugin]).status!==0)issues.push('Claude Code');
  }
  return issues;
}
