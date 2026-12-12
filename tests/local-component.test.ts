import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from 'yaml';
import { DatabaseSync } from 'node:sqlite';
import { configureHermes } from '../src/cli/client-config.js';
import { componentStatus, componentAction, activeModel } from '../src/search/component.js';
import { buildConfig } from '../src/config/loader.js';
import { runSetup, runDoctor } from '../src/cli/setup.js';

const dirs:string[]=[];
function sandbox(){
  const root=mkdtempSync(join(tmpdir(),'cm stage three '));
  dirs.push(root);
  return root;
}
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});});

describe('One-click local installation',()=>{
  it('does not start a download on first use, falls back when a file is absent and detects abandoned work',()=>{
    const stateDir=sandbox();
    const cfg=buildConfig({stateDir});
    expect(componentStatus(stateDir).phase).toBe('absent');
    expect(activeModel(cfg)).toBeUndefined();
    const progress=join(stateDir,'local-search-status.json');
    writeFileSync(progress,JSON.stringify({phase:'download',percent:45}));
    const lock=new DatabaseSync(join(stateDir,'local-search-lock.db'));
    lock.exec('BEGIN IMMEDIATE');
    try {expect(componentStatus(stateDir).busy).toBe(true);}finally{lock.close();}
    expect(componentStatus(stateDir).issue).toBe('interrupted');
    writeFileSync(progress,JSON.stringify({phase:'ready',percent:100}));
    expect(componentStatus(stateDir).phase).toBe('failed');
    expect(activeModel(cfg)).toBeUndefined();
  });
  it.runIf(process.platform==='win32'&&process.arch==='x64')('refuses to remove an unrelated directory',async()=>{
    const stateDir=sandbox();
    const component=componentStatus(stateDir).dir;
    mkdirSync(component);
    const note=join(component,'user.md');
    writeFileSync(note,'keep');
    const status=await componentAction(buildConfig({stateDir}),'modelRemove');
    expect(status.issue).toBe('ownership');
    expect(readFileSync(note,'utf8')).toBe('keep');
  });
  it.runIf(process.platform==='win32'&&process.arch==='x64')('rejects unknown model selections and isolates model directories',async()=>{
    const stateDir=sandbox();
    const config=buildConfig({stateDir});
    const state=componentStatus(stateDir);
    expect(new Set(Object.values(state.locations)).size).toBe(5);
    expect(state.locations.bge).toBe(join(stateDir,'crossmem-bge-m3-v1'));
    await expect(componentAction(config,'modelInstall','../../outside')).rejects.toThrow('Unknown model tier');
    expect(componentStatus(stateDir).phase).toBe('absent');
    expect(activeModel(config)).toBeUndefined();
  });

  it('merges the selected Hermes profile once and preserves unrelated tools',()=>{
    const file=join(sandbox(),'config.yaml');
    writeFileSync(file,'platform_toolsets:\n  cli: [terminal]\nmcp_servers:\n  other: {command: keep}\n');
    const render=()=>configureHermes(file,'node','server.js','profile.json');
    const first=render();
    writeFileSync(file,first);
    expect(render()).toBe(first);
    const result=parse(first);
    expect(result.platform_toolsets.cli).toEqual(['terminal','crossmem']);
    expect(result.mcp_servers.other.command).toBe('keep');
    expect(result.mcp_servers.crossmem.env.CROSSMEM_CLIENT).toBe('hermes');
    writeFileSync(file,'invalid: [');
    expect(render).toThrow();
  });
  it('repairs a disabled Codex registration without losing other settings or backups',()=>{
    const root=sandbox();
    const repoDir=join(root,'repo'),homeDir=join(root,'home');
    for(const dir of ['mcp','hooks'])mkdirSync(join(repoDir,'dist/src',dir),{recursive:true});
    for(const script of ['mcp/server.js','hooks/runner.js'])writeFileSync(join(repoDir,'dist/src',script),'');
    mkdirSync(join(homeDir,'.codex'),{recursive:true});
    const toml=join(homeDir,'.codex/config.toml');
    const old='model = "example"\n[plugins."crossmem@crossmem-local"]\nenabled = false\n';
    writeFileSync(toml,old);
    const first=runSetup({repoDir,homeDir,clients:['codex']});
    expect(readFileSync(toml+'.bak','utf8')).toBe(old);
    expect(readFileSync(toml,'utf8')).toContain('model = "example"');
    const doctor=runDoctor({repoDir,homeDir,stateDir:first.stateDir});
    expect(doctor.checks.find(c=>c.name==='Codex plugin')?.status).toBe('PASS');
    expect(existsSync(join(repoDir,'plugin/hooks/codex-hooks.json'))).toBe(true);
  });
});
