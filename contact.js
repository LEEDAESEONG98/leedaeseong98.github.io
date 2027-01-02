// 모든 페이지에 문의하기 버튼과 연락처 창을 붙입니다. 번호나 이메일이 바뀌면 여기와 index.html의 연락처 배너를 고치세요.
(() => {
  const banner = document.getElementById("contact");
  const fallback = banner ? "#contact" : "index.html#contact";
  document.body.insertAdjacentHTML("beforeend", `
  <a class="ask" id="ask" data-ask href="${fallback}"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.2.4 2.4.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.600 21 3 13.400 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.200.2 2.400.6 3.600.1.3 0 .7-.2 1z"/></svg>문의하기</a>
  <dialog class="card" id="card" aria-labelledby="card-title">
    <form method="dialog"><button class="shut" aria-label="닫기">×</button></form>
    <h2 id="card-title">문의하기</h2>
    <p>시연이나 협업, 편하게 연락 주세요.</p>
    <div class="line">
      <span>전화</span>
      <a href="tel:+821075452910">010-7545-2910</a>
      <button type="button" data-copy="010-7545-2910" aria-label="전화번호 복사">복사</button>
    </div>
    <div class="line">
      <span>이메일</span>
      <a href="mailto:dleotjd9896@gmail.com">dleotjd9896@gmail.com</a>
      <button type="button" data-copy="dleotjd9896@gmail.com" aria-label="이메일 주소 복사">복사</button>
    </div>
    <p class="done" role="status"></p>
  </dialog>`);

  const ask = document.getElementById("ask"), card = document.getElementById("card"), done = card.querySelector(".done");

  // 첫 페이지 맨 아래 연락처 배너가 보일 때는 버튼을 숨깁니다
  if (banner) {
    const place = () => ask.classList.toggle("away", banner.getBoundingClientRect().top < innerHeight - 90);
    addEventListener("scroll", place, { passive: true });
    addEventListener("resize", place);
    place();
  }

  if (!card.showModal) return; // 오래된 브라우저에서는 연락처 배너로 이동합니다
  const open = (e) => { e.preventDefault(); done.textContent = ""; card.showModal(); };
  for (const link of document.querySelectorAll("[data-ask]")) {
    link.setAttribute("role", "button");
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", open);
    link.addEventListener("keydown", (e) => { if (e.key === " ") open(e); });
  }
  card.addEventListener("click", async (e) => {
    if (e.target === card) return card.close(); // 창 바깥을 누르면 닫힙니다
    const text = e.target.dataset.copy;
    if (!text) return;
    try { await navigator.clipboard.writeText(text); done.textContent = "복사했습니다: " + text; }
    catch { done.textContent = "복사하지 못했습니다. 글자를 길게 눌러 복사해 주세요."; }
  });
})();
