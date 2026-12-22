// 내 컴퓨터에서 실행하는 서버: npm run dev → http://localhost:8888
// 데이터는 .data 폴더에 저장됩니다. 처음부터 다시 하려면 그 폴더를 지우세요.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalBlobs } from './local-blobs.mjs';
import { makePassword, makeSecret } from './make-secrets.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const envFile = join(root, '.env');
if (!existsSync(envFile)) {
  const sample = await readFile(join(root, '.env.example'), 'utf8');
  await writeFile(envFile, sample.replace(/^ADMIN_PASSWORD=$/m, `ADMIN_PASSWORD=${makePassword()}`).replace(/^SESSION_SECRET=$/m, `SESSION_SECRET=${makeSecret()}`), { mode: 0o600 });
  console.log('.env 파일을 만들었어요. 관리자 비밀번호는 이 파일의 ADMIN_PASSWORD 에서 확인하세요.');
}
process.loadEnvFile(envFile);
process.env.APP_MODE ||= 'test';
await startLocalBlobs(join(root, '.data'));

const { default: handle } = await import('../netlify/functions/api.mjs');
if (process.argv.includes('--sample')) {
  const { readSettings } = await import('../server/settings.mjs');
  const { openStore } = await import('../server/store.mjs');
  const { seed } = await import('../sample-data/seed.mjs');
  const { mode, storeName } = readSettings(process.env, 'dev');
  if (mode !== 'test') throw new Error('예시 데이터는 APP_MODE=test 에서만 넣을 수 있어요.');
  console.log((await seed(openStore(storeName))) ? '예시 데이터를 넣었어요.' : '이미 데이터가 있어 예시 데이터를 건너뛰었어요.');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
};
const port = Number(process.env.PORT) || 8888;

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const request = new Request(url, {
        method: req.method,
        headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
      });
      const response = await handle(request, { ip: req.socket.remoteAddress, deploy: { context: 'dev' } });
      const headers = Object.fromEntries(response.headers);
      const cookies = response.headers.getSetCookie();
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(response.status, headers);
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    const path = normalize(decodeURIComponent(url.pathname));
    let file = join(root, 'public', path);
    if (!file.startsWith(join(root, 'public')) || !extname(file) || !existsSync(file)) file = join(root, 'public/index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    return res.end(await readFile(file));
  } catch (error) {
    console.error(error);
    res.writeHead(500);
    return res.end('error');
  }
}).listen(port, () => {
  console.log(`홈페이지    http://localhost:${port}`);
  console.log(`방송 현황판 http://localhost:${port}/?display=1`);
  console.log(`관리자      http://localhost:${port}/admin`);
});
