/**
 * 뿜카드 오리파 시트용 스크립트. 시트의 [확장 프로그램 > Apps Script]에 그대로 붙여 넣습니다.
 *
 * 하는 일
 *   1. 입력 칸이 아닌 곳을 고치려 하면 경고가 뜨게 보호합니다.
 *   2. 비밀 값을 아는 홈페이지 서버에만 '설정'과 '힛카드' 탭의 값을 알려 줍니다.
 * 시트 자체는 비공개로 두세요. 비밀 값은 이 코드가 아니라 스크립트 속성에 저장됩니다.
 *
 * @OnlyCurrentDoc
 */
const INPUT_CELLS = { 설정: 'C6:C8', 힛카드: 'C6:D15', 계산: null };

function onOpen() {
  SpreadsheetApp.getUi().createMenu('뿜카드')
    .addItem('1. 시트 보호하기', 'protectSheets')
    .addItem('2. 연결 정보 보기', 'showConnection')
    .addSeparator()
    .addItem('비밀 값 새로 만들기', 'renewToken')
    .addToUi();
}

function protectSheets() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(INPUT_CELLS).forEach((name) => {
    const sheet = book.getSheetByName(name);
    if (!sheet) throw new Error("'" + name + "' 탭이 없어요.");
    sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach((p) => p.remove());
    const protection = sheet.protect().setDescription('입력 칸 외 보호');
    if (INPUT_CELLS[name]) protection.setUnprotectedRanges([sheet.getRange(INPUT_CELLS[name])]);
    protection.setWarningOnly(true); // 시트 주인도 실수로 고치기 전에 경고를 봅니다.
  });
  book.toast('노란 입력 칸만 바로 고칠 수 있게 보호했어요.', '뿜카드');
}

function token_() {
  const store = PropertiesService.getScriptProperties();
  let token = store.getProperty('TOKEN');
  if (!token) {
    token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    store.setProperty('TOKEN', token);
  }
  return token;
}

function showConnection() {
  const html = '<div style="font:14px/1.7 sans-serif">'
    + '<p><b>SHEET_SCRIPT_TOKEN</b><br><input readonly onclick="this.select()" style="width:100%" value="' + token_() + '"></p>'
    + '<p><b>SHEET_SCRIPT_URL</b><br>Apps Script의 [배포 > 배포 관리]에 있는 웹 앱 URL(/exec로 끝나는 주소)</p>'
    + '<p>두 값은 Netlify 환경변수에만 넣고, 방송 화면에 보이지 않게 해 주세요.</p></div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(460).setHeight(270), '홈페이지 연결 정보');
}

function renewToken() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.alert('비밀 값을 새로 만들까요?', 'Netlify의 SHEET_SCRIPT_TOKEN도 새 값으로 바꿔야 다시 연결돼요.', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) return;
  PropertiesService.getScriptProperties().deleteProperty('TOKEN');
  showConnection();
}

// 홈페이지 서버의 요청을 받는 곳. 비밀 값이 맞지 않으면 아무 값도 보내지 않습니다.
function doPost(e) {
  let sent = '';
  try { sent = String(JSON.parse(e.postData.contents).token || ''); } catch (error) { /* 아래에서 거절 */ }
  const saved = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!saved || sent !== saved) return reply_({ ok: false, error: 'TOKEN' });
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const settings = book.getSheetByName('설정');
  const hits = book.getSheetByName('힛카드');
  if (!settings || !hits) return reply_({ ok: false, error: 'TAB' });
  return reply_({ ok: true, settings: settings.getDataRange().getValues(), hits: hits.getDataRange().getValues() });
}

function reply_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
