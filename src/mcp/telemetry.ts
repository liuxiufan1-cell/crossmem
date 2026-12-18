import type {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {CallToolRequestSchema,type CallToolRequest,type CallToolResult} from '@modelcontextprotocol/sdk/types.js';
import {recordToolUsage,tokenizer} from '../handoff/usage.js';

const receipts=new Set(['task_edit','task_progress','handoff_save']);
const writes=new Set(['knowledge_propose','write_note','verify_note','ingest_note','generate_review_quiz','save_memory',
  'rebuild_index','archive_file','archive_download','import_snapshot','cloud_sync_note']);

// Measure tools/call once, before individual tool defaults inflate the submitted
// arguments. Skip app-only settings traffic, structured UI data and MCP framing.
export function installUsage(server:McpServer,state:string,client=process.env.CROSSMEM_CLIENT){
  const register=server.server.setRequestHandler.bind(server.server);
  server.server.setRequestHandler=(schema,handler)=>{
    if(!Object.is(schema,CallToolRequestSchema))return register(schema,handler);
    register(schema,async(request,extra)=>{
      const result=await handler(request,extra);
      try{
        const {name,arguments:args={}}=(request as CallToolRequest).params;
        if(name==='crossmem_ui_action')return result;
        const kind=receipts.has(name)?'record':writes.has(name)||(name==='handoff_load'&&args.clear)?'write':'query';
        const enc=await tokenizer();
        const tokens=(s:string)=>enc.encode(s,[],[]).length;
        const received=(result as CallToolResult).content.reduce((n,item)=>n+(item.type==='text'?tokens(item.text):0),0);
        recordToolUsage(state,kind,tokens(JSON.stringify(args)),received,client);
      }catch{/* Never fail or replay a tool because telemetry is unavailable. */}
      return result;
    });
  };
}
