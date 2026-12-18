import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {proposeLesson,proposalInput,reviewPage} from '../../knowledge/lessons.js';
import { z } from 'zod';
import type { CrossmemConfig } from '../../config/schema.js';
import { generateReviewQuiz, ingestKnowledgeNote, verifyKnowledgeNote } from '../../knowledge/service.js';
import { redactCredentials } from '../../memory/store.js';
import { buildLocalIndex } from '../../storage/index-db.js';
import { listVaultNotes, readVaultNote, writeVaultNote } from '../../storage/vault.js';
import { errorResult, READ_ONLY_ANNOTATIONS, textResult, WRITE_ANNOTATIONS } from '../helpers.js';

export function registerKnowledgeTools(server: McpServer, config: CrossmemConfig): void {
  server.registerTool('knowledge_propose',{
    description:'For a durable, nontrivial lesson from an existing task, propose a concise synthesis with a verbatim quote from its current evidence. Include conditions, failed attempts and test results when known. Never certify, invent evidence or submit secrets. Human review required.',
    annotations:WRITE_ANNOTATIONS,inputSchema:proposalInput.shape,
  },async input=>{
    try{return textResult(JSON.stringify(proposeLesson(config,input)));}
    catch(err){return errorResult((err as Error).message);}
  });
  server.registerTool('knowledge_candidates',{
    description:'Read local knowledge proposals for review only. These are not reliable facts. Search by title or #source before proposing a duplicate.',
    annotations:READ_ONLY_ANNOTATIONS,
    inputSchema:{query:z.string().max(160).default(''),offset:z.number().int().nonnegative().default(0),
      limit:z.number().int().min(1).max(10).default(3)},
  },async ({query,offset,limit})=>{
    try{
      const data=reviewPage(config,'pending',offset,limit,query);
      return textResult(JSON.stringify({total:data.total,categories:data.categories,items:data.items.map(item=>({
        id:item.id,lesson:item.lesson,sources:item.refs.map(r=>[r.source,r.revision]),
        related:item.related.map(r=>({match:r.match,title:r.lesson.title,status:r.status})),existing:item.existing
      }))}));
    }catch(err){return errorResult((err as Error).message);}
  });
  server.registerTool(
    'list_notes',
    {
      description: 'List Markdown notes inside the configured local vault.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        section: z.string().optional().describe('Optional layout key (notes/inbox/knowledge/projects/study/handbooks) or relative dir'),
        limit: z.number().int().min(1).max(200).optional().describe('Max files to list, default 50'),
      },
    },
    async ({ section = '', limit = 50 }) => {
      try {
        const mapped = section ? ((config.layout as Record<string, string>)[section] ?? section) : '';
        const files = await listVaultNotes(config, mapped, limit);
        return textResult({ count: files.length, files });
      } catch (err) {
        return errorResult(`List notes failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'read_note',
    {
      description: 'Read a local Markdown note. Supply limit and optionally offset for a redacted excerpt. Follow nextOffset only if necessary.',
      annotations: READ_ONLY_ANNOTATIONS,
      inputSchema: {
        path: z.string().min(1).describe('Relative path inside vault'),
        offset:z.number().int().nonnegative().optional(),
        limit:z.number().int().min(1).max(8000).optional(),
      },
    },
    async ({ path,offset=0,limit }) => {
      try {
        const note = await readVaultNote(config, path);
        if(limit!==undefined||offset){
          const size=limit??1200;
          const content=redactCredentials(note.doc.content);
          return textResult(JSON.stringify({path:note.relPath,globalId:note.globalId,title:redactCredentials(note.doc.title),
            evidenceStatus:note.evidenceStatus,offset,content:content.slice(offset,offset+size),
            nextOffset:offset+size<content.length?offset+size:null}));
        }
        return textResult({
          id: note.id,
          globalId:note.globalId,
          path: note.relPath,
          title: note.doc.title,
          evidenceStatus: note.evidenceStatus,
          tags: note.doc.tags,
          summary: note.doc.summary,
          content: note.doc.content,
        });
      } catch (err) {
        return errorResult(`Read note failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'write_note',
    {
      description: 'Create, overwrite, or append to a Markdown note with automatic preimage backup.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        path: z.string().min(1).describe('Relative path inside vault'),
        content: z.string().min(1).describe('Markdown body'),
        title: z.string().optional(),
        summary: z.string().optional(),
        tags: z.array(z.string()).optional(),
        mode: z.enum(['overwrite', 'append']).optional(),
        evidence_status: z.enum(['verified', 'unverified', 'archived']).optional(),
      },
    },
    async ({ path, content, title, summary, tags, mode, evidence_status }) => {
      try {
        const res = await writeVaultNote(config, {
          path,
          content,
          title,
          summary,
          tags,
          mode,
          evidenceStatus: evidence_status,
        });
        buildLocalIndex(config);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Write note failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'verify_note',
    {
      description: 'Promote a knowledge note to evidence_status: verified so it ranks higher in search.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        path: z.string().min(1).describe('Relative path of the note to verify'),
        verification_note: z.string().optional().describe('Optional reason or reference'),
      },
    },
    async ({ path, verification_note }) => {
      try {
        const res = await verifyKnowledgeNote(config, path, verification_note);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Verify note failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'ingest_note',
    {
      description: 'Ingest external study material or troubleshooting notes cleanly into the vault and index.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        title: z.string().min(1),
        category: z.string().min(1),
        content: z.string().min(1),
        summary: z.string().optional(),
        tags: z.array(z.string()).optional(),
        source: z.string().optional(),
        verified: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const res = await ingestKnowledgeNote(config, args);
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Ingest failed: ${(err as Error).message}`);
      }
    }
  );

  server.registerTool(
    'generate_review_quiz',
    {
      description: 'Generate a balanced review quiz from non-archived notes and write it to the study directory.',
      annotations: WRITE_ANNOTATIONS,
      inputSchema: {
        category: z.string().optional(),
        limit: z.number().int().min(1).max(15).optional(),
      },
    },
    async ({ category, limit }) => {
      try {
        const res = await generateReviewQuiz(config, { category, limit });
        return textResult({ status: 'ok', ...res });
      } catch (err) {
        return errorResult(`Generate quiz failed: ${(err as Error).message}`);
      }
    }
  );
}
