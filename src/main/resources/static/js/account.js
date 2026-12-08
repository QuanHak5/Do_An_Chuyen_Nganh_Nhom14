/**
 * account.js
 * Trang quản lý Tài khoản khách hàng (Shopee-style):
 * Hồ sơ & địa chỉ mặc định, Đổi mật khẩu, Ví MoMo/Ngân hàng liên kết,
 * Kho Voucher và Ví Xu.
 */

const currentUser = requireAuth([]);
let profileData = null;
let walletsData = [];
let voucherHub = null;
let loyaltyWallet = null;
let loyaltyLoading = false;
let vipRedemptionPending = false;
let loyaltyRequestedPage = 0;
let activeVoucherFilter = "UNUSED";
let linkWalletModal = null;
let profLocation = null; // { lat, lng }
let profMap = null;
let profMarker = null;

function formatMoney(v) {
  return Number(v || 0).toLocaleString("vi-VN") + " đ";
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showAccountAlert(msg, type = "success") {
  const box = document.getElementById("accountAlert");
  box.className = `alert alert-${type} mb-3`;
  box.textContent = msg;
  box.classList.remove("d-none");
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => box.classList.add("d-none"), 4500);
}

function switchTab(tabName) {
  document.querySelectorAll("#accountNav [data-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.tab === tabName);
  });
  ["profile", "security", "wallets", "vouchers", "loyalty"].forEach((id) => {
    const panel = document.getElementById(`tab-${id}`);
    if (panel) panel.classList.toggle("d-none", id !== tabName);
  });
}

function formatVoucherStub(v) {
  if (v.discountType === "PERCENT") {
    return `-${Math.round(v.discountValue)}%`;
  }
  const val = Number(v.discountValue || 0);
  return val >= 1000 ? `-${Math.round(val / 1000)}K` : `-${val}đ`;
}

function renderSidebarAndProfile() {
  if (!profileData) return;
  const displayName = profileData.fullName || profileData.username;
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((s) => s[0].toUpperCase())
    .join("") || "KH";

  document.getElementById("sidebarAvatar").textContent = initials;
  document.getElementById("sidebarFullName").textContent = displayName;
  document.getElementById("sidebarUsername").textContent = `@${profileData.username}`;
  const contactEl = document.getElementById("sidebarContact");
  if (contactEl) {
    const contactParts = [profileData.phoneNumber, profileData.email].filter(Boolean);
    contactEl.textContent = contactParts.join(" · ") || "Chưa cập nhật SĐT / Email";
  }
  document.getElementById("sidebarPoints").textContent = formatPoints(loyaltyWallet?.balance ?? profileData.loyaltyPoints);
  document.getElementById("profileRoleBadge").textContent = profileData.role;

  document.getElementById("profUsername").value = profileData.username || "";
  document.getElementById("profFullName").value = profileData.fullName || "";
  document.getElementById("profPhone").value = profileData.phoneNumber || "";
  document.getElementById("profEmail").value = profileData.email || "";
  document.getElementById("profAddress").value = profileData.defaultAddress || "";
  const noteEl = document.getElementById("profLocationNote");
  if (noteEl) noteEl.value = profileData.defaultLocationNote || "";

  if (typeof profileData.defaultLat === "number" && typeof profileData.defaultLng === "number") {
    profLocation = { lat: profileData.defaultLat, lng: profileData.defaultLng };
  } else {
    profLocation = null;
  }
  updateProfLocationStatus();

  // Đồng bộ qua localStorage để drawer giỏ hàng ở trang chủ tự điền
  try {
    const saved = JSON.parse(localStorage.getItem("restaurant_customer_info") || "{}");
    localStorage.setItem(
      "restaurant_customer_info",
      JSON.stringify({
        ...saved,
        customerName: profileData.fullName || saved.customerName || "",
        customerPhone: profileData.phoneNumber || saved.customerPhone || "",
        deliveryAddress: profileData.defaultAddress || saved.deliveryAddress || "",
        locationNote: profileData.defaultLocationNote || saved.locationNote || "",
        location: profLocation || saved.location || null,
      })
    );
  } catch (e) {}
}

function updateProfLocationStatus() {
  const el = document.getElementById("profLocationStatus");
  if (!el) return;
  if (profLocation && typeof profLocation.lat === "number") {
    el.className = "location-status is-ready mb-2";
    el.innerHTML = `<i class="bi bi-check-circle-fill me-1"></i>Đã ghim GPS mặc định: <strong>${profLocation.lat.toFixed(5)}, ${profLocation.lng.toFixed(5)}</strong> (bấm "Lưu thông tin tài khoản" để lưu)`;
  } else {
    el.className = "location-status mb-2";
    el.textContent = "Chưa ghim GPS mặc định. Bấm 'Định vị GPS hiện tại' hoặc mở bản đồ để ghim chính xác vị trí.";
  }
}

async function reverseGeocodeProfile(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=vi`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.display_name || null;
  } catch (e) {
    return null;
  }
}

function renderOrMoveProfMap(lat, lng) {
  const wrap = document.getElementById("profMapWrap");
  if (!wrap || typeof L === "undefined") return;
  wrap.classList.remove("d-none");

  if (!profMap) {
    profMap = L.map("profMap").setView([lat, lng], 16);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(profMap);

    const pinIcon = L.divIcon({
      className: "custom-gps-pin",
      html: '<div class="gps-pin-dot"></div>',
      iconSize: [26, 26],
      iconAnchor: [13, 26],
    });
    profMarker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(profMap);

    const syncPin = async (newLat, newLng) => {
      profLocation = { lat: newLat, lng: newLng };
      updateProfLocationStatus();
      const addr = await reverseGeocodeProfile(newLat, newLng);
      if (addr) document.getElementById("profAddress").value = addr;
    };

    profMarker.on("dragend", () => {
      const pos = profMarker.getLatLng();
      syncPin(pos.lat, pos.lng);
    });
    profMap.on("click", (e) => {
      profMarker.setLatLng(e.latlng);
      syncPin(e.latlng.lat, e.latlng.lng);
    });
  } else {
    profMap.setView([lat, lng], Math.max(profMap.getZoom(), 16));
    profMarker.setLatLng([lat, lng]);
  }
  setTimeout(() => profMap?.invalidateSize(), 120);
}

async function searchProfileAddress(query) {
  const q = (query || "").trim();
  const box = document.getElementById("profAddrSuggestions");
  if (!q || !box) return;
  box.classList.remove("d-none");
  box.innerHTML = `<div class="p-2 small text-muted">Đang tìm địa chỉ...</div>`;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(q)}`
    );
    const items = res.ok ? await res.json() : [];
    if (!items.length) {
      box.innerHTML = `<div class="p-2 small text-muted">Không tìm thấy địa chỉ phù hợp.</div>`;
      return;
    }
    box.innerHTML = items
      .map(
        (it) => `
        <button type="button" class="loc-search-item" data-lat="${it.lat}" data-lng="${it.lon}" data-name="${escapeHtml(it.display_name)}">
          <i class="bi bi-geo-alt-fill text-primary me-2"></i>
          <span>${escapeHtml(it.display_name)}</span>
        </button>`
      )
      .join("");
    box.querySelectorAll(".loc-search-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lat = Number(btn.dataset.lat);
        const lng = Number(btn.dataset.lng);
        document.getElementById("profAddress").value = btn.dataset.name;
        profLocation = { lat, lng };
        updateProfLocationStatus();
        renderOrMoveProfMap(lat, lng);
        box.classList.add("d-none");
      });
    });
  } catch (e) {
    box.innerHTML = `<div class="p-2 small text-danger">Lỗi tìm kiếm địa chỉ.</div>`;
  }
}

function renderWallets() {
  const container = document.getElementById("walletList");
  if (!walletsData || walletsData.length === 0) {
    container.innerHTML = `
      <div class="col-12 p-4 rounded-3 border bg-light text-center text-muted">
        <i class="bi bi-wallet2 fs-2 d-block mb-2"></i>
        Bạn chưa liên kết Ví MoMo hay Tài khoản ngân hàng nào. Bấm <strong>"Liên kết Ví / Ngân hàng"</strong> để thêm ngay!
      </div>`;
    return;
  }

  container.innerHTML = walletsData
    .map((w) => {
      const iconClass =
        w.methodType === "MOMO"
          ? "wallet-provider-badge--momo"
          : w.methodType === "ZALOPAY"
          ? "wallet-provider-badge--zalopay"
          : "wallet-provider-badge--bank";
      const iconName = w.methodType === "BANK" ? "bi-bank2" : "bi-wallet2";
      return `
        <div class="wallet-card ${w.isDefault ? "is-default" : ""}">
          <div class="d-flex align-items-start gap-3">
            <div class="wallet-provider-badge ${iconClass}"><i class="bi ${iconName}"></i></div>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex align-items-center justify-content-between gap-2">
                <div class="fw-bold text-truncate">${escapeHtml(w.providerName)}</div>
                ${w.isDefault ? '<span class="badge text-bg-warning">Mặc định</span>' : ""}
              </div>
              <div class="small text-muted">${escapeHtml(w.accountLabel)}</div>
              <div class="fw-semibold small mt-1">${escapeHtml(w.maskedNumber)}</div>
            </div>
          </div>
          <div class="d-flex gap-2 justify-content-end pt-2 border-top">
            ${
              !w.isDefault
                ? `<button type="button" class="btn btn-outline-primary btn-sm" data-wallet-default="${w.id}">Đặt mặc định</button>`
                : ""
            }
            <button type="button" class="btn btn-outline-danger btn-sm" data-wallet-del="${w.id}">
              <i class="bi bi-trash me-1"></i>Hủy liên kết
            </button>
          </div>
        </div>`;
    })
    .join("");
}

function renderVouchers() {
  if (!voucherHub) return;
  const myList = voucherHub.myVouchers || [];
  const unusedCount = myList.filter((av) => !av.used).length;
  document.getElementById("navVoucherCount").textContent = unusedCount;

  const filtered = myList.filter((av) => {
    if (activeVoucherFilter === "UNUSED") return !av.used;
    if (activeVoucherFilter === "USED") return av.used;
    return true;
  });

  const container = document.getElementById("myVoucherList");
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="text-muted small p-3 bg-light rounded-3 border">
        Chưa có voucher trong mục này. Xem ưu đãi đang mở trong tab <strong>Ví Xu &amp; Ưu đãi</strong>.
      </div>`;
  } else {
    container.innerHTML = filtered
      .map((av) => {
        const v = av.voucher;
        const expiry = v.expiryDate ? new Date(v.expiryDate).toLocaleDateString("vi-VN") : "Không giới hạn";
        return `
          <div class="voucher-ticket ${av.used ? "is-used" : ""}">
            <div class="voucher-stub">
              <div class="voucher-stub-val">${formatVoucherStub(v)}</div>
              <div class="voucher-stub-tag">${escapeHtml(v.eventTag || "ƯU ĐÃI")}</div>
            </div>
            <div class="voucher-body">
              <div>
                <div class="d-flex justify-content-between align-items-start gap-2">
                  <div class="fw-bold small">${escapeHtml(v.title)}</div>
                  <span class="voucher-code-pill">${escapeHtml(v.code)}</span>
                </div>
                <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(v.description || "")}</div>
                <div class="text-muted mt-1" style="font-size:0.72rem;">
                  Đơn tối thiểu ${formatMoney(v.minOrderValue)} · HSD: ${expiry}
                </div>
              </div>
              <div class="d-flex justify-content-end">
                ${
                  av.used
                    ? '<span class="badge text-bg-secondary">Đã sử dụng</span>'
                    : `<button type="button" class="btn btn-primary btn-sm" data-use-voucher="${escapeHtml(v.code)}">Dùng ngay</button>`
                }
              </div>
            </div>
          </div>`;
      })
      .join("");
  }

  renderVoucherEvents();
}

function renderVoucherEvents() {
  const eventsContainer = document.getElementById("eventVoucherList");
  const events = voucherHub.eventVouchers || [];
  eventsContainer.innerHTML = events
    .map((item) => {
      const v = item.voucher;
      let actionHtml = `<button type="button" class="btn btn-primary btn-sm" data-claim-code="${escapeHtml(v.code)}">Lưu mã ngay</button>`;
      if (item.claimedUnused) {
        actionHtml = `<span class="badge text-bg-success"><i class="bi bi-check2 me-1"></i>Đã có trong ví</span>`;
      } else if (item.alreadyClaimedBefore) {
        actionHtml = `<span class="badge text-bg-secondary">Đã dùng hết lượt</span>`;
      }
      return `
        <div class="voucher-ticket">
          <div class="voucher-stub">
            <div class="voucher-stub-val">${formatVoucherStub(v)}</div>
            <div class="voucher-stub-tag">${escapeHtml(v.eventTag || "SỰ KIỆN")}</div>
          </div>
          <div class="voucher-body">
            <div>
              <div class="d-flex justify-content-between align-items-start gap-2">
                <div class="fw-bold small">${escapeHtml(v.title)}</div>
                <code class="small fw-bold text-primary">${escapeHtml(v.code)}</code>
              </div>
              <div class="text-muted" style="font-size:0.78rem;">${escapeHtml(v.description || "")}</div>
              <div class="text-muted mt-1" style="font-size:0.72rem;">Đơn tối thiểu ${formatMoney(v.minOrderValue)}</div>
            </div>
            <div class="d-flex justify-content-end">${actionHtml}</div>
          </div>
        </div>`;
    })
    .join("") || '<p class="small text-muted mb-0">Chưa có voucher sự kiện đang mở.</p>';
}

function formatPoints(value) {
  return value == null ? "—" : Number(value).toLocaleString("vi-VN");
}

function updateLoyaltyButtons() {
  const page = loyaltyWallet?.page ?? 0;
  const hasNext = loyaltyWallet?.hasNext === true;
  const previous = document.getElementById("loyaltyPrevious");
  const next = document.getElementById("loyaltyNext");
  previous.classList.toggle("d-none", page === 0);
  next.classList.toggle("d-none", !hasNext);
  previous.disabled = loyaltyLoading || page === 0;
  next.disabled = loyaltyLoading || !hasNext;
  document.getElementById("redeemVipBtn").disabled =
    loyaltyLoading || vipRedemptionPending || !loyaltyWallet || loyaltyWallet.balance < loyaltyWallet.vipCost;
}

function renderLoyaltyWallet(wallet) {
  document.getElementById("sidebarPoints").textContent = formatPoints(wallet.balance);
  document.getElementById("loyaltyBalance").textContent = formatPoints(wallet.balance) + " Xu";
  document.getElementById("loyaltyEarned").textContent = formatPoints(wallet.totalEarned) + " Xu";
  document.getElementById("loyaltySpent").textContent = formatPoints(wallet.totalSpent) + " Xu";

  document.getElementById("loyaltyHistory").innerHTML = wallet.transactions.map((entry) => {
    const earned = entry.type === "EARN";
    const label = earned ? `Thanh toán đơn #${escapeHtml(entry.orderId)}` : "Đổi voucher VIP50K";
    const time = new Date(entry.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
    const amount = earned ? ` · Thực trả ${formatMoney(entry.paidAmount)}` : "";
    return `<li class="list-group-item d-flex justify-content-between flex-wrap gap-2 px-0">
      <div><div class="fw-semibold">${label}</div><div class="small text-muted">${time}${amount}</div></div>
      <strong class="${earned ? "text-success" : "text-muted"}">${earned ? "+" : ""}${formatPoints(entry.pointsDelta)} Xu</strong>
    </li>`;
  }).join("");
}

async function loadLoyaltyWallet(page = 0) {
  if (loyaltyLoading || currentUser.role !== "CUSTOMER") return;
  loyaltyRequestedPage = page;
  loyaltyLoading = true;
  updateLoyaltyButtons();
  const status = document.getElementById("loyaltyStatus");
  const retry = document.getElementById("loyaltyRetry");
  status.textContent = "Đang tải Ví Xu…";
  retry.classList.add("d-none");
  try {
    const res = await apiFetch(`/loyalty/me?page=${page}`);
    if (!res.ok) throw new Error("Không tải được Ví Xu.");
    loyaltyWallet = await res.json();
    renderLoyaltyWallet(loyaltyWallet);
    status.textContent = loyaltyWallet.transactions.length ? `Trang ${loyaltyWallet.page + 1}` : "Chưa có giao dịch Xu.";
  } catch {
    status.textContent = "Không tải được Ví Xu. Vui lòng thử lại.";
    retry.classList.remove("d-none");
  } finally {
    loyaltyLoading = false;
    updateLoyaltyButtons();
  }
}

async function loadAllAccountData() {
  const [profRes, walletRes, hubRes] = await Promise.all([
    apiFetch("/profile/me"),
    apiFetch("/profile/wallets"),
    apiFetch("/vouchers/my"),
  ]);
  profileData = await readBody(profRes);
  walletsData = await readBody(walletRes);
  voucherHub = await readBody(hubRes);
  renderSidebarAndProfile();
  renderWallets();
  renderVouchers();
}

async function submitProfile(e) {
  e.preventDefault();
  const res = await apiFetch("/profile/me", {
    method: "PUT",
    body: JSON.stringify({
      fullName: document.getElementById("profFullName").value,
      phoneNumber: document.getElementById("profPhone").value,
      email: document.getElementById("profEmail").value,
      defaultAddress: document.getElementById("profAddress").value,
      defaultLat: profLocation ? profLocation.lat : null,
      defaultLng: profLocation ? profLocation.lng : null,
      defaultLocationNote: document.getElementById("profLocationNote")?.value || "",
    }),
  });
  const body = await readBody(res);
  if (!res.ok) {
    showAccountAlert(typeof body === "string" ? body : "Cập nhật thất bại.", "danger");
    return;
  }
  profileData = body;
  renderSidebarAndProfile();
  showAccountAlert("Đã lưu thông tin tài khoản và đồng bộ với giỏ hàng!", "success");
}

async function submitPassword(e) {
  e.preventDefault();
  const currentPassword = document.getElementById("currentPassword").value;
  const newPassword = document.getElementById("newPassword").value;
  const confirmPw = document.getElementById("confirmNewPassword").value;
  if (newPassword !== confirmPw) {
    showAccountAlert("Xác nhận mật khẩu mới không trùng khớp.", "danger");
    return;
  }
  const res = await apiFetch("/profile/change-password", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const body = await readBody(res);
  if (!res.ok) {
    showAccountAlert(typeof body === "string" ? body : "Đổi mật khẩu thất bại.", "danger");
    return;
  }
  document.getElementById("passwordForm").reset();
  showAccountAlert("Đổi mật khẩu thành công!", "success");
}

async function submitLinkWallet(e) {
  e.preventDefault();
  const methodType = document.querySelector("input[name='walletType']:checked").value;
  const providerName =
    methodType === "MOMO"
      ? "Ví MoMo"
      : methodType === "ZALOPAY"
      ? "Ví ZaloPay"
      : document.getElementById("walletBankSelect").value;

  const res = await apiFetch("/profile/wallets", {
    method: "POST",
    body: JSON.stringify({
      methodType,
      providerName,
      accountLabel: document.getElementById("walletHolderName").value,
      accountNumber: document.getElementById("walletNumber").value,
      setDefault: document.getElementById("walletSetDefault").checked,
    }),
  });
  const body = await readBody(res);
  if (!res.ok) {
    showAccountAlert(typeof body === "string" ? body : "Liên kết thất bại.", "danger");
    return;
  }
  document.getElementById("linkWalletForm").reset();
  linkWalletModal?.hide();
  walletsData = await readBody(await apiFetch("/profile/wallets"));
  renderWallets();
  showAccountAlert(`Đã liên kết ${providerName} thành công!`, "success");
}

async function claimVoucherCode(code) {
  const clean = (code || "").trim().toUpperCase();
  if (!clean) {
    showAccountAlert("Vui lòng nhập mã voucher.", "warning");
    return;
  }
  const res = await apiFetch(`/vouchers/claim/${encodeURIComponent(clean)}`, { method: "POST" });
  const body = await readBody(res);
  if (!res.ok) {
    showAccountAlert(typeof body === "string" ? body : "Không thể lưu mã.", "danger");
    return;
  }
  document.getElementById("claimCodeInput").value = "";
  voucherHub = await readBody(await apiFetch("/vouchers/my"));
  renderVouchers();
  showAccountAlert(`Đã lưu Voucher ${clean} vào ví của bạn!`, "success");
}

async function handleRedeemVip() {
  if (vipRedemptionPending) return;
  vipRedemptionPending = true;
  updateLoyaltyButtons();
  try {
    const res = await apiFetch("/vouchers/redeem-points", { method: "POST" });
    const body = await readBody(res);
    if (!res.ok) {
      showAccountAlert(typeof body === "string" ? body : "Không thể đổi voucher.", "danger");
      return;
    }
    loyaltyWallet.balance = body.loyaltyPoints;
    const hubRes = await apiFetch("/vouchers/my");
    if (hubRes.ok) {
      voucherHub = await readBody(hubRes);
      renderVouchers();
    }
    await loadLoyaltyWallet();
    showAccountAlert(body.message || "Đổi Voucher VIP50K thành công!", "success");
  } catch {
    showAccountAlert("Không tải được kết quả. Vui lòng kiểm tra lại Ví Xu và Kho Voucher.", "danger");
  } finally {
    vipRedemptionPending = false;
    updateLoyaltyButtons();
  }
}

function initAccountEvents() {
  document.getElementById("logoutBtn").addEventListener("click", logout);

  document.querySelectorAll("#accountNav [data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.togglePw);
      if (!input) return;
      const isPw = input.type === "password";
      input.type = isPw ? "text" : "password";
      btn.innerHTML = isPw ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    });
  });

  document.getElementById("profileForm").addEventListener("submit", submitProfile);

  document.getElementById("profLocateBtn")?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      showAccountAlert("Trình duyệt không hỗ trợ định vị GPS.", "warning");
      return;
    }
    const btn = document.getElementById("profLocateBtn");
    const statusEl = document.getElementById("profLocationStatus");
    btn.disabled = true;
    statusEl.className = "location-status mb-2";
    statusEl.textContent = "Đang lấy tọa độ GPS chính xác...";
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        btn.disabled = false;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        profLocation = { lat, lng };
        updateProfLocationStatus();
        renderOrMoveProfMap(lat, lng);
        const addr = await reverseGeocodeProfile(lat, lng);
        if (addr) document.getElementById("profAddress").value = addr;
      },
      () => {
        btn.disabled = false;
        statusEl.className = "location-status is-error mb-2";
        statusEl.textContent = "Không lấy được GPS. Bạn hãy cấp quyền vị trí hoặc mở bản đồ để kéo ghim.";
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });

  document.getElementById("profToggleMapBtn")?.addEventListener("click", () => {
    const wrap = document.getElementById("profMapWrap");
    if (wrap && !wrap.classList.contains("d-none")) {
      wrap.classList.add("d-none");
      return;
    }
    const lat = profLocation?.lat ?? 21.028511;
    const lng = profLocation?.lng ?? 105.804817;
    renderOrMoveProfMap(lat, lng);
  });

  document.getElementById("profClearGpsBtn")?.addEventListener("click", () => {
    profLocation = null;
    document.getElementById("profMapWrap")?.classList.add("d-none");
    updateProfLocationStatus();
  });

  document.getElementById("profAddrSearchBtn")?.addEventListener("click", () => {
    searchProfileAddress(document.getElementById("profAddrSearch").value);
  });
  document.getElementById("profAddrSearch")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      searchProfileAddress(e.target.value);
    }
  });
  document.getElementById("passwordForm").addEventListener("submit", submitPassword);

  const modalEl = document.getElementById("linkWalletModal");
  if (modalEl && typeof bootstrap !== "undefined") {
    linkWalletModal = bootstrap.Modal.getOrCreateInstance(modalEl);
  }
  document.getElementById("openLinkWalletBtn").addEventListener("click", () => {
    if (profileData?.fullName) {
      document.getElementById("walletHolderName").value = profileData.fullName.toUpperCase();
    }
    linkWalletModal?.show();
  });

  document.querySelectorAll("input[name='walletType']").forEach((radio) => {
    radio.addEventListener("change", () => {
      const val = radio.value;
      document.getElementById("bankSelectGroup").classList.toggle("d-none", val !== "BANK");
      document.getElementById("walletNumberLabel").textContent =
        val === "BANK" ? "Số tài khoản ngân hàng" : val === "ZALOPAY" ? "Số điện thoại ZaloPay" : "Số điện thoại Ví MoMo";
      document.getElementById("walletNumber").placeholder =
        val === "BANK" ? "VD: 19036888999" : "VD: 0912345678";
    });
  });
  document.getElementById("linkWalletForm").addEventListener("submit", submitLinkWallet);

  document.getElementById("walletList").addEventListener("click", async (e) => {
    const defBtn = e.target.closest("[data-wallet-default]");
    if (defBtn) {
      const res = await apiFetch(`/profile/wallets/${defBtn.dataset.walletDefault}/default`, { method: "PUT" });
      if (res.ok) {
        walletsData = await readBody(res);
        renderWallets();
        showAccountAlert("Đã cập nhật phương thức thanh toán mặc định.", "success");
      }
      return;
    }
    const delBtn = e.target.closest("[data-wallet-del]");
    if (delBtn && confirm("Bạn có chắc muốn hủy liên kết phương thức thanh toán này?")) {
      const res = await apiFetch(`/profile/wallets/${delBtn.dataset.walletDel}`, { method: "DELETE" });
      if (res.ok) {
        walletsData = await readBody(await apiFetch("/profile/wallets"));
        renderWallets();
        showAccountAlert("Đã hủy liên kết.", "success");
      }
    }
  });

  document.getElementById("claimCodeBtn").addEventListener("click", () => {
    claimVoucherCode(document.getElementById("claimCodeInput").value);
  });

  document.getElementById("voucherFilterTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-vfilter]");
    if (!btn) return;
    activeVoucherFilter = btn.dataset.vfilter;
    document.querySelectorAll("#voucherFilterTabs .category-tab").forEach((el) => {
      el.classList.toggle("category-tab--active", el.dataset.vfilter === activeVoucherFilter);
    });
    renderVouchers();
  });

  document.getElementById("myVoucherList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-use-voucher]");
    if (!btn) return;
    localStorage.setItem("restaurant_selected_voucher", btn.dataset.useVoucher);
    window.location.href = "/#thuc-don";
  });

  document.getElementById("eventVoucherList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-claim-code]");
    if (btn) claimVoucherCode(btn.dataset.claimCode);
  });

  document.getElementById("loyaltyPrevious").addEventListener("click", () => loadLoyaltyWallet(loyaltyWallet.page - 1));
  document.getElementById("loyaltyNext").addEventListener("click", () => loadLoyaltyWallet(loyaltyWallet.page + 1));
  document.getElementById("loyaltyRetry").addEventListener("click", () => loadLoyaltyWallet(loyaltyRequestedPage));
  document.getElementById("redeemVipBtn").addEventListener("click", handleRedeemVip);
}

(async function init() {
  if (!currentUser) return;
  initAccountEvents();
  const isCustomer = currentUser.role === "CUSTOMER";
  document.querySelector('#accountNav [data-tab="loyalty"]').classList.toggle("d-none", !isCustomer);
  const params = new URLSearchParams(window.location.search);
  const initialTab = params.get("tab");
  if (["profile", "security", "wallets", "vouchers"].includes(initialTab) || (isCustomer && initialTab === "loyalty")) {
    switchTab(initialTab);
  }
  try {
    await Promise.all([loadAllAccountData(), loadLoyaltyWallet()]);
  } catch (err) {
    showAccountAlert("Lỗi tải dữ liệu tài khoản: " + err.message, "danger");
  }
})();
