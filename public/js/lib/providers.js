// 외부 결제창·인증창을 띄우는 곳. 서버 쪽 연동은 server/adapters 에 있습니다.
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)?.dataset.ready) return resolve();
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => { el.dataset.ready = '1'; resolve(); };
    el.onerror = () => { el.remove(); reject(new Error('외부 창을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.')); };
    document.head.append(el);
  });
}

// pay: POST /api/orders/:id/pay 응답. 결제창은 성공하면 /pay/success, 실패하면 /pay/fail/:id 로 돌아옵니다.
export async function openPayment(orderId, pay, navigate) {
  if (pay.provider === 'test') {
    const query = new URLSearchParams({ order: orderId, pg: pay.pgOrderId, amount: pay.amount, name: pay.orderName });
    return navigate(`/pay/test?${query}`);
  }
  if (pay.provider === 'toss') {
    await loadScript('https://js.tosspayments.com/v2/standard');
    const payment = window.TossPayments(pay.clientKey).payment({ customerKey: window.TossPayments.ANONYMOUS });
    return payment.requestPayment({
      method: pay.method,
      amount: { currency: 'KRW', value: pay.amount },
      orderId: pay.pgOrderId,
      orderName: pay.orderName,
      successUrl: `${location.origin}/pay/success`,
      failUrl: `${location.origin}/pay/fail/${orderId}`,
    });
  }
  throw new Error('지원하지 않는 결제 방식이에요.');
}

// start: POST /api/adult/start 응답. 끝나면 서버 확인에 쓸 요청 번호를 돌려줍니다.
export async function openIdentity(start, next) {
  if (start.provider === 'portone') {
    await loadScript('https://cdn.portone.io/v2/browser-sdk.js');
    await window.PortOne.requestIdentityVerification({
      storeId: start.storeId,
      channelKey: start.channelKey,
      identityVerificationId: start.requestId,
      // 휴대폰에서는 인증 화면으로 이동했다가 이 주소로 돌아옵니다.
      redirectUrl: `${location.origin}/verify?next=${encodeURIComponent(next)}`,
    });
    return start.requestId;
  }
  throw new Error('지원하지 않는 인증 방식이에요.');
}
