// 1:1 문의: 작성, 첨부 이미지, 답변
import { randomUUID } from 'node:crypto';
import { HttpError, text } from './http.mjs';
import { limit } from './store.mjs';

export const CATEGORIES = ['주문·결제', '취소·환불', '보관함·배송', '계정·성인인증', '회원 탈퇴', '기타'];
const MAX_FILES = 2;
const MAX_FILE_BYTES = 1.5 * 1024 * 1024;
const ID = /^[0-9a-f-]{36}$/;

// 파일 이름이나 브라우저가 보낸 형식을 믿지 않고 내용의 앞부분으로 확인합니다.
function imageType(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

export async function createInquiry(ctx, user, body) {
  if (!CATEGORIES.includes(body.category)) throw new HttpError(400, 'INVALID', '분류를 선택해 주세요.');
  const title = text(body.title, '제목', { max: 80 });
  const content = text(body.content, '내용', { min: 5, max: 3000 });
  const files = Array.isArray(body.files) ? body.files : [];
  if (files.length > MAX_FILES) throw new HttpError(400, 'INVALID', `이미지는 ${MAX_FILES}장까지 첨부할 수 있어요.`);
  const checked = files.map((f) => {
    const buf = Buffer.from(String(f?.data || ''), 'base64');
    const type = imageType(buf);
    if (!type || buf.length > MAX_FILE_BYTES) throw new HttpError(400, 'INVALID', '첨부는 1.5MB 이하의 JPG, PNG, WEBP 이미지만 가능해요.');
    return { id: randomUUID(), name: text(f.name, '파일 이름', { max: 120 }), type, data: buf.toString('base64') };
  });
  await limit(ctx.store, 'inquiry', user.uid, 10, 60 * 24, '하루에 10건까지 문의할 수 있어요.');
  for (const f of checked) await ctx.store.create(`files/${user.uid}/${f.id}`, f);
  const id = randomUUID();
  await ctx.store.create(`inquiries/${user.uid}/${id}`, {
    id, uid: user.uid, category: body.category, title, content, status: 'open', createdAt: new Date().toISOString(),
    files: checked.map(({ id: fileId, name }) => ({ id: fileId, name })), answer: null,
  });
  return { id };
}

const strip = ({ uid, ...rest }) => rest;

export async function listInquiries(ctx, user) {
  const rows = await ctx.store.list(`inquiries/${user.uid}/`);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(strip);
}

export async function getInquiry(ctx, user, id) {
  const row = ID.test(id) ? await ctx.store.get(`inquiries/${user.uid}/${id}`) : null;
  if (!row) throw new HttpError(404, 'NO_INQUIRY', '문의를 찾을 수 없어요.');
  return strip(row);
}

export async function getFile(ctx, uid, id) {
  const file = /^u[0-9a-f]{24}$/.test(uid) && ID.test(id) ? await ctx.store.get(`files/${uid}/${id}`) : null;
  if (!file) throw new HttpError(404, 'NO_FILE', '파일을 찾을 수 없어요.');
  return new Response(Buffer.from(file.data, 'base64'), {
    headers: { 'Content-Type': file.type, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" },
  });
}

export async function answerInquiry(ctx, body) {
  const uid = text(body.uid, '회원', { max: 40, pattern: /^u[0-9a-f]{24}$/ });
  const id = text(body.id, '문의', { max: 40, pattern: ID });
  const content = text(body.content, '답변', { max: 3000 });
  return ctx.store.mutate(`inquiries/${uid}/${id}`, (row) => {
    if (!row) throw new HttpError(404, 'NO_INQUIRY', '문의를 찾을 수 없어요.');
    return { ...row, status: 'answered', answer: { content, at: new Date().toISOString() } };
  });
}
