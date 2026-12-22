// Netlify Blobs 를 내 컴퓨터에서 흉내 냅니다. 개발 서버와 테스트가 함께 씁니다.
import { BlobsServer } from '@netlify/blobs/server';

export async function startLocalBlobs(directory) {
  const token = 'local';
  const server = new BlobsServer({ directory, token });
  const { port } = await server.start();
  const url = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(
    JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, siteID: 'local', token, primaryRegion: 'us-east-2' }),
  ).toString('base64');
  return () => server.stop();
}
