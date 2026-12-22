// 배포할 때 환경변수를 확인합니다. 이름과 이유만 알려 주고, 값은 출력하지 않습니다.
import { readSettings } from '../server/settings.mjs';

const { problems } = readSettings(process.env, process.env.CONTEXT || 'production');
if (problems.length) {
  console.log('확인할 환경변수가 있어요. 해당 기능은 잠긴 채로 배포돼요. (범위를 Functions 로만 넣은 값은 여기서 보이지 않을 수 있어요.)');
  for (const p of problems) console.log(`- ${p}`);
} else {
  console.log('환경변수가 모두 준비됐어요.');
}
