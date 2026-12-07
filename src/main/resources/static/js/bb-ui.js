let bbNoticeTimer;

function showBbNotice(message) {
  const notice = document.getElementById("bbNotice");
  if (!notice) return;

  clearTimeout(bbNoticeTimer);
  notice.hidden = false;
  notice.textContent = message;
  bbNoticeTimer = setTimeout(() => {
    notice.hidden = true;
    notice.textContent = "";
  }, 2800);
}

if (document.querySelector(".bb-admin") && !isTokenExpired() && getCurrentUser()?.role === "ADMIN") {
  document.getElementById("revenueLink")?.classList.remove("d-none");
  document.getElementById("menuLink").classList.remove("d-none");
  document.getElementById("employeesLink").classList.remove("d-none");
}
