document.querySelectorAll("[data-password-target]").forEach((button) => {
  const input = document.getElementById(button.dataset.passwordTarget);
  const label = button.getAttribute("aria-label").slice("Hiện ".length);

  button.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Ẩn" : "Hiện";
    button.setAttribute("aria-label", `${button.textContent} ${label}`);
  });
});
