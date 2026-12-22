// 사이트 공통 정보. [대괄호]로 된 값은 아직 정해지지 않은 항목입니다.
// 실제 값으로 바꾸면 푸터, 약관, 개인정보처리방침, 환불 정책에 한꺼번에 반영됩니다.
export default {
  name: '뿜카드',
  serviceName: '뿜카드 오리파',
  domain: 'https://bbumcard.online',

  // 유튜브 채널 주소를 넣으세요. 비어 있으면 유튜브의 "뿜카드" 검색 결과로 연결됩니다.
  youtube: { name: '뿜카드', url: 'https://www.youtube.com/@뿜카드' },

  // 스마트스토어 상품 주소. 비어 있으면 버튼이 나오지 않습니다.
  smartstoreUrl: 'https://smartstore.naver.com/topbreaker/products/13965301692',

  // 메인 상단 방송 안내. date 가 지나면 자동으로 사라집니다.
  nextBroadcast: { date: '2026-12-23', text: '다음 방송은 12월 23일(수) 저녁이에요.' },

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
    version: '2026-12-draft',
    effectiveDate: '[시행일 입력]',
    shippingFee: '3,000원 별도, 제주·도서 지역 5,000원 추가',
    refundWindow: '[청약철회 기간 및 조건 입력]',
    expiredStorage: '[보관 기간 만료 카드 처리 방법 입력]',
  },

  adultAge: 19, // 만 나이 기준
  storageMonths: 3, // 보관함 보관 기간(개월)
  storageSoonDays: 14, // 남은 기간이 이 일수 이하이면 "만료 임박"
};
