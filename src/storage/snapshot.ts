import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import yauzl from 'yauzl';
import { atomicWrite } from './fs-utils.js';

export interface SnapshotTurn {
  id: string;
  convId: string;
  convTitle: string;
  createdAt: string;
  question: string;
  answer: string;
}

export function defaultSnapshotPath(stateDir: string): string {
  return join(stateDir, 'conv-turns.jsonl.gz');
}

export function readSnapshotTurns(gzPath: string): SnapshotTurn[] {
  if (!existsSync(gzPath)) return [];
  const raw = gunzipSync(readFileSync(gzPath)).toString('utf8');
  const turns: SnapshotTurn[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as SnapshotTurn;
      if (parsed && parsed.id && (parsed.question || parsed.answer)) {
        turns.push(parsed);
      }
    } catch {
      // Skip malformed line
    }
  }
  return turns;
}

export async function writeSnapshotTurns(gzPath: string, turns: SnapshotTurn[]): Promise<{ count: number; bytes: number }> {
  const lines = turns.map((t) => JSON.stringify(t)).join('\n') + (turns.length ? '\n' : '');
  const compressed = gzipSync(Buffer.from(lines, 'utf8'), { level: 6 });
  await atomicWrite(gzPath, compressed);
  return { count: turns.length, bytes: compressed.byteLength };
}

function readConversationsFromZip(zipPath: string, maxBytes = 256 * 1024 * 1024): Promise<Record<string, unknown>[]> {
  return new Promise((resolvePromise, rejectPromise) => {
    yauzl.open(zipPath, { lazyEntries: true, validateEntrySizes: true }, (openErr, zip) => {
      if (openErr || !zip) {
        rejectPromise(new Error('Cannot open ZIP archive'));
        return;
      }
      const shards = new Map<string, unknown[]>();
      let total = 0;
      let failed = false;
      const fail = (msg: string) => {
        if (failed) return;
        failed = true;
        zip.close();
        rejectPromise(new Error(msg));
      };

      zip.on('error', () => fail('ZIP read error'));
      zip.on('entry', (entry) => {
        if (!/(^|\/)conversations(?:-\d+)?\.json$/.test(entry.fileName)) {
          zip.readEntry();
          return;
        }
        const key = entry.fileName.split('/').at(-1)!;
        if (shards.has(key) || total + entry.uncompressedSize > maxBytes) {
          fail('Duplicate shard or uncompressed JSON exceeds limit');
          return;
        }
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) {
            fail('Cannot read conversation shard');
            return;
          }
          const chunks: Buffer[] = [];
          let size = 0;
          stream.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (total + size > maxBytes) {
              stream.destroy();
              fail('Conversation JSON exceeds limit');
            } else {
              chunks.push(chunk);
            }
          });
          stream.on('error', () => fail('Stream read error'));
          stream.on('end', () => {
            if (failed) return;
            try {
              const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, ''));
              if (!Array.isArray(parsed)) throw new Error('Expected array');
              shards.set(key, parsed);
              total += size;
              zip.readEntry();
            } catch {
              fail('Invalid conversations JSON');
            }
          });
        });
      });

      zip.on('end', () => {
        if (failed) return;
        if (!shards.size) {
          fail('No conversations.json found in ZIP');
          return;
        }
        const merged = [...shards]
          .sort(([a], [b]) => a.localeCompare(b))
          .flatMap(([, v]) => v as Record<string, unknown>[]);
        resolvePromise(merged);
      });

      zip.readEntry();
    });
  });
}

function extractTextFromMessage(message: Record<string, any>): string {
  const ctype = message?.content?.content_type;
  if (ctype === 'thoughts' || ctype === 'reasoning_recap') {
    return '';
  }
  const parts = message?.content?.parts;
  if (Array.isArray(parts)) {
    return parts
      .map((p) => {
        if (typeof p === 'string') return p;
        if (p && ['audio_transcription', 'text'].includes(p.content_type) && typeof p.text === 'string') {
          return p.text;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .replace(/\0/g, '')
      .trim();
  }
  if (typeof message?.content?.text === 'string') {
    return message.content.text.replace(/\0/g, '').trim();
  }
  return '';
}

function formatEpoch(sec: unknown): string {
  if (typeof sec === 'number' && Number.isFinite(sec)) {
    return new Date(sec * 1000).toISOString().slice(0, 19).replace('T', ' ');
  }
  if (typeof sec === 'string' && sec.trim()) {
    const d = new Date(sec);
    if (Number.isFinite(d.valueOf())) {
      return d.toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  return '';
}

export async function extractSnapshotFromZip(
  zipPath: string,
  outGzPath: string,
  options: { mergeExisting?: boolean } = {}
): Promise<{
  turns: number;
  conversations: number;
  added: number;
  total: number;
  bytes: number;
  outPath: string;
}> {
  const conversations = await readConversationsFromZip(zipPath);
  const extracted: SnapshotTurn[] = [];

  for (const conv of conversations) {
    const convId = String(conv.id || conv.conversation_id || '');
    if (!convId) continue;
    const convTitle = String(conv.title || 'Untitled').replace(/\0/g, '');
    const convTime = formatEpoch(conv.update_time ?? conv.create_time);
    const mapping = (conv.mapping || {}) as Record<string, Record<string, any>>;
    const nodes = Object.entries(mapping)
      .filter(([, n]) => n?.message)
      .map(([nodeId, n]) => ({ nodeId, msg: n.message as Record<string, any> }))
      .sort((a, b) => Number(a.msg?.create_time || 0) - Number(b.msg?.create_time || 0));

    let i = 0;
    while (i < nodes.length) {
      const { nodeId, msg } = nodes[i];
      const role = String(msg?.author?.role || '');
      const q = role === 'user' ? extractTextFromMessage(msg) : '';
      if (!q) {
        i++;
        continue;
      }

      const answers: string[] = [];
      let j = i + 1;
      while (j < nodes.length && String(nodes[j].msg?.author?.role || '') !== 'user') {
        const am = nodes[j].msg;
        if (String(am?.author?.role || '') === 'assistant') {
          const ansText = extractTextFromMessage(am);
          if (ansText) answers.push(ansText);
        }
        j++;
      }

      const combinedAns = answers.join('\n\n').trim();
      if (q.length >= 2 || combinedAns.length >= 10) {
        const msgId = String(msg.id || nodeId);
        extracted.push({
          id: `${convId}:${msgId}`,
          convId,
          convTitle,
          createdAt: formatEpoch(msg.create_time) || convTime,
          question: q.slice(0, 2000),
          answer: combinedAns.slice(0, 4000),
        });
      }
      i = j;
    }
  }

  let finalTurns = extracted;
  let added = extracted.length;
  if (options.mergeExisting && existsSync(outGzPath)) {
    const existing = readSnapshotTurns(outGzPath);
    const byId = new Map<string, SnapshotTurn>();
    for (const t of existing) byId.set(t.id, t);
    added = 0;
    for (const t of extracted) {
      if (!byId.has(t.id)) added++;
      byId.set(t.id, t);
    }
    finalTurns = [...byId.values()];
  }

  const uniqueConvs = new Set(finalTurns.map((t) => t.convId)).size;
  const { count, bytes } = await writeSnapshotTurns(outGzPath, finalTurns);
  return {
    turns: count,
    conversations: uniqueConvs,
    added,
    total: count,
    bytes,
    outPath: outGzPath,
  };
}
