// Shared by the browser, the settings action and the archive reader. Never
// propagate JSON.parse errors: some runtimes quote part of the input.
export function parseS3Credentials(value:string) {
  let parsed;
  try { parsed=JSON.parse(value); } catch { return null; }
  const {accessKeyId,secretAccessKey}=parsed??{};
  if(typeof accessKeyId!=='string'||!accessKeyId.trim()||
     typeof secretAccessKey!=='string'||!secretAccessKey.trim())return null;
  return {accessKeyId,secretAccessKey};
}

export function requireS3Credentials(value:string) {
  const parsed=parseS3Credentials(value);
  if(!parsed)throw new Error('S3/R2 requires JSON with non-empty accessKeyId and secretAccessKey strings.');
  return parsed;
}
