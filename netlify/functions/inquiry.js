
// 1:1 문의 접수 자리. DB/메일 연동 전이라 개인정보를 저장·기록하지 않고 안내만 반환합니다.
// 연동 시: 입력 검증 -> DB 저장 또는 운영자 메일 발송 -> 접수번호 반환 순서로 교체하세요.
// 비밀 키는 코드에 넣지 말고 Netlify 환경변수에 저장하세요.
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: {"Content-Type":"application/json; charset=utf-8"},
      body: JSON.stringify({ ok:false, message:"POST 요청만 가능합니다." }) };
  }
  let data = {};
  try { data = JSON.parse(event.body || "{}"); } catch (_) {
    return { statusCode: 400, headers: {"Content-Type":"application/json; charset=utf-8"},
      body: JSON.stringify({ ok:false, message:"입력 형식을 확인해 주세요." }) };
  }
  const required = ["name","contact","title","body","consent"];
  if (required.some(k => !String(data[k] || "").trim())) {
    return { statusCode: 400, headers: {"Content-Type":"application/json; charset=utf-8"},
      body: JSON.stringify({ ok:false, message:"필수 항목을 모두 입력해 주세요." }) };
  }
  return { statusCode: 501, headers: {"Content-Type":"application/json; charset=utf-8"},
    body: JSON.stringify({ ok:false, message:"문의 접수 연동 준비 중입니다. 입력 내용은 아직 저장되지 않았습니다." }) };
};
