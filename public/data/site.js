import { shippingText } from './shipping.js';

// 사이트 공통 정보. [대괄호]로 된 값은 아직 정해지지 않은 항목입니다.
// 실제 값으로 바꾸면 푸터, 약관, 개인정보처리방침, 환불 정책에 한꺼번에 반영됩니다.
export default {
  name: '뿜카드',
  serviceName: '뿜카드 오리파',
  domain: 'https://bbumcard.online',

  // 유튜브 채널 주소를 넣으세요. 비어 있으면 유튜브의 "뿜카드" 검색 결과로 연결됩니다.
  youtube: { name: '뿜카드', url: '' },

  // 메인 상단 방송 안내. date 가 지나면 자동으로 사라집니다.
  nextBroadcast: { date: '2026-12-23', text: '다음 방송은 12월 23일(수) 저녁이에요.' },

  // 사업자 정보. 아직 받지 못한 값이라 비워 두었습니다. 관리자 > 설정 상태에서도 남은 항목을 볼 수 있습니다.
  business: {
    company: '[상호명 입력]',
    ceo: '[대표자명 입력]',
    businessNumber: '[사업자등록번호 입력]',
    mailOrderNumber: '[통신판매업 신고번호 입력]',
    address: '[사업장 주소 입력]',
    phone: '[고객센터 전화번호 입력]',
    email: '[고객센터 이메일 입력]',
    hours: '[상담 가능 시간 입력]',
    privacyOfficer: '[개인정보 보호책임자 입력]',
  },

  policy: {
    // 약관이 바뀌면 version 을 올리세요. 회원에게 다시 동의를 받습니다.
    version: '2026-12-23',
    effectiveDate: '2026년 12월 23일',
    shippingFee: shippingText, // 금액은 shipping.js 에서 바꿉니다.
  },

  adultAge: 19, // 만 나이 기준
  storageMonths: 3, // 보관함 보관 기간(개월)
  storageSoonDays: 14, // 남은 기간이 이 일수 이하이면 "만료 임박"
};
