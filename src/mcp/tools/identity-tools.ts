import type {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import type {CrossmemConfig} from '../../config/schema.js';
import {inspectCatalog,inspectInput} from '../../storage/identity.js';
import {READ_ONLY_ANNOTATIONS,textResult,errorResult} from '../helpers.js';

export function registerIdentityTools(server:McpServer,cfg:CrossmemConfig){
  server.registerTool('identity_lookup',{
    description:'Inspect the last local identity scan. Supply a global id for provenance and version links, or query for a title or #task. Inspect original evidence before acting.',
    inputSchema:inspectInput.shape,annotations:READ_ONLY_ANNOTATIONS
  },async args=>{
    try{return textResult(JSON.stringify(inspectCatalog(cfg,args)));}
    catch{return errorResult('Identity catalog unavailable or unknown ID. Refresh it in Settings.');}
  });
}
