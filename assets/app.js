
const won=n=>n.toLocaleString("ko-KR")+"원";
document.querySelectorAll("[data-oripa-cards]").forEach(el=>{
 el.innerHTML=Object.values(window.ORIPAS).map(o=>`<article class="card">
  <span class="tag ${o.test?"test":""}">${o.status}</span><h3>${o.name}</h3><p class="mut">${o.desc}</p>
  <p>총 <b>${o.total}구</b> · 힛 <b>${o.hits.length}장</b></p><p class="price">1구 ${won(o.price)}</p>
  <a class="btn" href="/oripa.html?id=${o.id}">상세 보기</a></article>`).join("");
});
const detail=document.querySelector("[data-oripa-detail]");
if(detail){
 const id=new URLSearchParams(location.search).get("id")||"pikachu";
 const o=window.ORIPAS[id]||window.ORIPAS.pikachu;
 document.title=o.name+" | 뿜카드";
 detail.innerHTML=`
  <span class="tag ${o.test?"test":""}">${o.status}</span><h1 style="font-size:clamp(34px,5vw,54px);letter-spacing:-2px">${o.name}</h1>
  <p>${o.desc}</p><p class="price">1구 ${won(o.price)} <span class="mut" style="font-size:16px">/ 총 ${o.total}구</span></p>
  <div class="notice">구매 시 주문요청란에 <b>유튜브 닉네임과 오리파 번호</b>를 꼭 적어 주세요. 방송에서는 닉네임과 구 번호만 호명합니다.</div>
  <h2>힛 라인업</h2><div class="hits">${o.hits.map((h,i)=>`<div class="hit"><small>HIT ${i+1} · 각 1구</small>${h}</div>`).join("")}</div>
  <h2>구성 안내</h2><table><tr><th>구분</th><th>내용</th></tr>
  <tr><td>힛</td><td>위 슬랩 ${o.hits.length}장, 각 1구</td></tr>
  <tr><td>일반 구</td><td>${o.rest}</td></tr>
  <tr><td>라스트원 상</td><td>${o.lastOne} (마지막 구 구매자)</td></tr>
  <tr><td>개봉</td><td>유튜브 뿜카드 라이브 방송, 결제 순서대로 개봉</td></tr>
  <tr><td>발송</td><td>개봉 방송 다음 영업일 일괄 발송 (배송비 정책 확정 후 안내)</td></tr></table>
  <p class="mut">본 상품은 판매자가 정품 카드를 선별해 다시 봉입한 비공식 제작 팩입니다. 제조사 공식 제품이 아닙니다. 모든 구에는 구성표에 따른 카드 또는 팩이 들어 있으며, 아무것도 없는 구는 없습니다.</p>
  <h2>번호 현황</h2><div class="legend"><span><i class="dot" style="background:#fff"></i>구매 가능</span>
  <span><i class="dot" style="background:var(--green)"></i>판매 완료</span><span><i class="dot" style="background:var(--y)"></i>개봉 완료</span></div>
  <p class="mut">결제 연동 전이라 번호 선택·구매는 아직 열리지 않았습니다.</p>
  <div class="slots">${Array.from({length:o.total},(_,i)=>`<div class="slot">${i+1}</div>`).join("")}</div>
  <h2>구매하기</h2><div class="notice">회원가입·성인인증·결제 연동 준비 중입니다. 연동이 끝나면 이 자리에서 번호를 골라 결제할 수 있습니다.</div>
  <p><button class="btn" disabled>결제 준비 중</button> <a class="btn ghost" href="/login.html">로그인 준비 안내</a></p>`;
}
const form=document.querySelector("#inquiry-form");
if(form){form.addEventListener("submit",async e=>{e.preventDefault();
 const out=document.querySelector("#inquiry-result");out.textContent="전송 중…";
 const body=Object.fromEntries(new FormData(form).entries());
 try{const r=await fetch("/.netlify/functions/inquiry",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const j=await r.json().catch(()=>({}));out.textContent=j.message||"문의 접수 연동 준비 중입니다. 잠시 후 다시 이용해 주세요.";}
 catch(_){out.textContent="문의 접수 연동 준비 중입니다. 로컬 미리보기에서는 전송되지 않습니다.";}
});}
