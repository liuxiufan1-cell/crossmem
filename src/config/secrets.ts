import { execFile } from 'node:child_process';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface SecretStore {
  get(name: string, envVar?: string): Promise<string | null>;
  set(name: string, value: string): Promise<void>;
}

function validateSecretName(name: string): string {
  const clean = name.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(clean)) {
    throw new Error('Invalid secret identifier');
  }
  return clean;
}

export function createSecretStore(stateDir: string): SecretStore {
  const secretsDir = join(stateDir, 'secrets');

  async function readWindowsDpapi(filePath: string): Promise<string> {
    const escaped = filePath.replace(/'/g, "''");
    const psCmd = `$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $s=Import-Clixml -LiteralPath '${escaped}'; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }`;
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psCmd],
      { windowsHide: true, timeout: 15000 }
    );
    return stdout.trim();
  }

  async function writeWindowsDpapi(filePath: string, value: string): Promise<void> {
    const escaped = filePath.replace(/'/g, "''");
    const psCmd = `$ErrorActionPreference='Stop'; [Console]::InputEncoding=[Text.Encoding]::UTF8; $raw=[Console]::In.ReadToEnd(); $sec=[Security.SecureString]::new(); try { foreach ($ch in $raw.ToCharArray()) { $sec.AppendChar($ch) }; $sec.MakeReadOnly(); Export-Clixml -LiteralPath '${escaped}' -InputObject $sec } finally { $sec.Dispose() }`;
    await new Promise<void>((resolvePromise, rejectPromise) => {
      const child = execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psCmd],
        { windowsHide: true, timeout: 15000 },
        (err) => {
          if (err) rejectPromise(new Error('Failed to persist encrypted secret'));
          else resolvePromise();
        }
      );
      child.stdin?.end(value, 'utf8');
    });
  }

  return {
    async get(name: string, envVar?: string): Promise<string | null> {
      if (envVar && process.env[envVar]?.trim()) {
        return process.env[envVar]!.trim();
      }
      const safeName = validateSecretName(name);
      if (process.platform === 'win32') {
        const xmlPath = join(secretsDir, `${safeName}.xml`);
        try {
          const val = await readWindowsDpapi(xmlPath);
          return val || null;
        } catch {
          return null;
        }
      }
      const keyPath = join(secretsDir, `${safeName}.secret`);
      try {
        const raw = await readFile(keyPath, 'utf8');
        return raw.trim() || null;
      } catch {
        return null;
      }
    },

    async set(name: string, value: string): Promise<void> {
      const cleanVal = value.trim();
      if (!cleanVal) throw new Error('Secret value cannot be empty');
      const safeName = validateSecretName(name);
      await mkdir(secretsDir, { recursive: true });
      if (process.platform === 'win32') {
        await writeWindowsDpapi(join(secretsDir, `${safeName}.xml`), cleanVal);
        return;
      }
      const keyPath = join(secretsDir, `${safeName}.secret`);
      await writeFile(keyPath, cleanVal, { encoding: 'utf8', mode: 0o600 });
      await chmod(keyPath, 0o600).catch(() => {});
    },
  };
}
