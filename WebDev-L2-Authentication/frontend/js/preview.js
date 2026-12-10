/* Scales the 390px-wide page inside the phone preview to the phone's size. */
(() => {
  const phone = document.querySelector(".phone");
  if (!phone) return;

  const frame = phone.querySelector("iframe");
  const VIRTUAL_WIDTH = 390;

  // the preview only exists on wide screens; load it only when it's shown
  const shown = () => getComputedStyle(phone).display !== "none";

  function fit() {
    if (!shown()) return;
    if (!frame.src) frame.src = frame.dataset.src;
    const scale = phone.clientWidth / VIRTUAL_WIDTH;
    frame.style.height = `${phone.clientHeight / scale}px`;
    frame.style.transform = `scale(${scale})`;
  }

  new ResizeObserver(fit).observe(phone);
  window.addEventListener("resize", fit);
  fit();
})();
