/**
 * res-datetime.js
 * Bộ chọn Ngày & Giờ đến chuyên nghiệp cho #reservationModal (index.html & pos.html).
 * Đồng bộ trực tiếp giá trị định dạng "YYYY-MM-DDTHH:mm" vào <input type="hidden" id="resTime">
 * để giữ nguyên 100% logic validate & submit của customer.js và pos.js.
 */
(function () {
  const LUNCH_SLOTS = ["11:00", "11:30", "12:00", "12:30", "13:00", "13:30"];
  const DINNER_SLOTS = ["17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00"];
  const WEEKDAYS_SHORT = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const WEEKDAYS_FULL = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
  const MINUTE_OPTIONS = ["00", "15", "30", "45"];

  const pad = (n) => String(n).padStart(2, "0");

  function toDateStr(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseDateStr(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function restaurantToday() {
    return parseDateStr(toDatetimeLocalValue(new Date()).slice(0, 10));
  }

  function addDays(base, days) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
    return d;
  }

  function formatDisplayDate(dateStr) {
    const d = parseDateStr(dateStr);
    const today = restaurantToday();
    const todayStr = toDateStr(today);
    const tomorrowStr = toDateStr(addDays(today, 1));
    const ddMmYyyy = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    if (dateStr === todayStr) return `Hôm nay, ${ddMmYyyy}`;
    if (dateStr === tomorrowStr) return `Ngày mai, ${ddMmYyyy}`;
    return `${WEEKDAYS_FULL[d.getDay()]}, ${ddMmYyyy}`;
  }

  function isSlotInPast(dateStr, timeStr) {
    const target = parseRestaurantTime(`${dateStr}T${timeStr}`);
    // Yêu cầu giờ đến tối thiểu sau hiện tại 5 phút để tránh vừa chọn xong đã trễ
    return target.getTime() <= Date.now() + 5 * 60 * 1000;
  }

  function initPicker() {
    const mount = document.getElementById("resDateTimePicker");
    const hiddenInput = document.getElementById("resTime");
    const modalEl = document.getElementById("reservationModal");
    if (!mount || !hiddenInput || !modalEl) return;

    const today = restaurantToday();
    const pickerState = {
      dateStr: toDateStr(today),
      timeStr: "",
      calendarOpen: false,
      calYear: today.getFullYear(),
      calMonth: today.getMonth(),
    };

    function syncHiddenInput() {
      hiddenInput.value =
        pickerState.dateStr && pickerState.timeStr
          ? `${pickerState.dateStr}T${pickerState.timeStr}`
          : "";
    }

    function renderCalendar() {
      if (!pickerState.calendarOpen) return "";

      const now = restaurantToday();
      const todayStr = toDateStr(now);
      const firstOfMonth = new Date(pickerState.calYear, pickerState.calMonth, 1);
      const daysInMonth = new Date(pickerState.calYear, pickerState.calMonth + 1, 0).getDate();
      // Chuyển Sunday (0) thành cuối tuần (6), Monday (1) -> 0
      const startOffset = (firstOfMonth.getDay() + 6) % 7;

      const cells = [];
      for (let i = 0; i < startOffset; i++) {
        cells.push(`<span class="res-cal-empty"></span>`);
      }

      for (let day = 1; day <= daysInMonth; day++) {
        const dStr = `${pickerState.calYear}-${pad(pickerState.calMonth + 1)}-${pad(day)}`;
        const isPast = dStr < todayStr;
        const isSelected = dStr === pickerState.dateStr;
        const isToday = dStr === todayStr;
        cells.push(`
          <button type="button"
            class="res-cal-day ${isSelected ? "is-selected" : ""} ${isToday ? "is-today" : ""}"
            data-cal-date="${dStr}"
            ${isPast ? "disabled" : ""}>
            ${day}
          </button>`);
      }

      const prevDisabled =
        pickerState.calYear < now.getFullYear() ||
        (pickerState.calYear === now.getFullYear() && pickerState.calMonth <= now.getMonth());

      return `
        <div class="res-cal-popover">
          <div class="res-cal-header">
            <button type="button" class="res-cal-nav" data-cal-nav="-1" ${prevDisabled ? "disabled" : ""} aria-label="Tháng trước">‹</button>
            <span class="res-cal-title">Tháng ${pickerState.calMonth + 1}, ${pickerState.calYear}</span>
            <button type="button" class="res-cal-nav" data-cal-nav="1" aria-label="Tháng sau">›</button>
          </div>
          <div class="res-cal-weekdays">
            ${WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join("")}
          </div>
          <div class="res-cal-grid">${cells.join("")}</div>
        </div>`;
    }

    function renderSlotGroup(label, slots) {
      return `
        <div class="res-slot-group">
          <span class="res-slot-group-label">${label}</span>
          <div class="res-slot-pills">
            ${slots
              .map((t) => {
                const disabled = isSlotInPast(pickerState.dateStr, t);
                const active = pickerState.timeStr === t && !disabled;
                return `
                  <button type="button"
                    class="res-slot-pill ${active ? "is-active" : ""}"
                    data-slot-time="${t}"
                    ${disabled ? "disabled" : ""}>
                    ${t}
                  </button>`;
              })
              .join("")}
          </div>
        </div>`;
    }

    function renderCustomTimeSelectors() {
      const [selH, selM] = pickerState.timeStr ? pickerState.timeStr.split(":") : ["", ""];
      const hours = [];
      for (let h = 8; h <= 22; h++) {
        const hh = pad(h);
        // Khóa giờ nếu tất cả các phút trong giờ đó đều đã qua
        const allPast = MINUTE_OPTIONS.every((mm) => isSlotInPast(pickerState.dateStr, `${hh}:${mm}`));
        hours.push(`<option value="${hh}" ${selH === hh ? "selected" : ""} ${allPast ? "disabled" : ""}>${hh} giờ</option>`);
      }

      const minutes = MINUTE_OPTIONS.map((mm) => {
        const disabled = selH ? isSlotInPast(pickerState.dateStr, `${selH}:${mm}`) : false;
        return `<option value="${mm}" ${selM === mm ? "selected" : ""} ${disabled ? "disabled" : ""}>${mm} phút</option>`;
      }).join("");

      return `
        <div class="res-custom-time">
          <span class="res-slot-group-label">Hoặc chọn giờ lẻ</span>
          <div class="res-custom-time-inputs">
            <select class="form-select form-select-sm" id="resCustomHour" aria-label="Chọn giờ">
              <option value="">-- Giờ --</option>
              ${hours.join("")}
            </select>
            <span class="res-time-colon">:</span>
            <select class="form-select form-select-sm" id="resCustomMinute" aria-label="Chọn phút">
              <option value="">-- Phút --</option>
              ${minutes}
            </select>
          </div>
        </div>`;
    }

    function render() {
      const today = restaurantToday();
      const quickDates = [0, 1, 2].map((offset) => {
        const d = addDays(today, offset);
        const dStr = toDateStr(d);
        const label =
          offset === 0
            ? `Hôm nay (${pad(d.getDate())}/${pad(d.getMonth() + 1)})`
            : offset === 1
            ? `Ngày mai (${pad(d.getDate())}/${pad(d.getMonth() + 1)})`
            : `${WEEKDAYS_SHORT[(d.getDay() + 6) % 7]} (${pad(d.getDate())}/${pad(d.getMonth() + 1)})`;
        return { dStr, label };
      });

      const isQuick = quickDates.some((q) => q.dStr === pickerState.dateStr);
      const selectedDateObj = parseDateStr(pickerState.dateStr);
      const customBtnLabel = !isQuick
        ? `<i class="bi bi-calendar3 me-1"></i>${pad(selectedDateObj.getDate())}/${pad(selectedDateObj.getMonth() + 1)}/${selectedDateObj.getFullYear()}`
        : '<i class="bi bi-calendar3 me-1"></i>Chọn ngày khác';

      const hasValidTime = Boolean(pickerState.timeStr) && !isSlotInPast(pickerState.dateStr, pickerState.timeStr);

      mount.innerHTML = `
        <div class="res-picker-box">
          <div class="res-picker-summary ${hasValidTime ? "is-ready" : ""}">
            <div class="res-picker-summary-main">
              <span class="res-picker-icon"><i class="bi bi-clock"></i></span>
              <div>
                <div class="res-picker-summary-date">${formatDisplayDate(pickerState.dateStr)}</div>
                <div class="res-picker-summary-time">
                  ${hasValidTime ? `Khung giờ đã chọn: <strong>${pickerState.timeStr}</strong>` : "Vui lòng chọn khung giờ đến bên dưới"}
                </div>
              </div>
            </div>
            ${hasValidTime ? `<span class="res-picker-badge">Đã chọn ${pickerState.timeStr}</span>` : ""}
          </div>

          <div class="res-picker-section">
            <div class="res-picker-label">1. Chọn ngày đến</div>
            <div class="res-date-chips">
              ${quickDates
                .map(
                  (q) => `
                  <button type="button"
                    class="res-date-chip ${pickerState.dateStr === q.dStr ? "is-active" : ""}"
                    data-quick-date="${q.dStr}">
                    ${q.label}
                  </button>`
                )
                .join("")}
              <button type="button"
                class="res-date-chip res-date-chip--cal ${!isQuick || pickerState.calendarOpen ? "is-active" : ""}"
                data-toggle-cal="1">
                ${customBtnLabel}
              </button>
            </div>
            ${renderCalendar()}
          </div>

          <div class="res-picker-section">
            <div class="res-picker-label">2. Chọn khung giờ đến</div>
            ${renderSlotGroup("Buổi trưa", LUNCH_SLOTS)}
            ${renderSlotGroup("Buổi tối", DINNER_SLOTS)}
            ${renderCustomTimeSelectors()}
          </div>
        </div>`;

      // Bind events bên trong mount
      mount.querySelectorAll("[data-quick-date]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pickerState.dateStr = btn.dataset.quickDate;
          pickerState.calendarOpen = false;
          if (pickerState.timeStr && isSlotInPast(pickerState.dateStr, pickerState.timeStr)) {
            pickerState.timeStr = "";
          }
          syncHiddenInput();
          render();
        });
      });

      const toggleCalBtn = mount.querySelector("[data-toggle-cal]");
      if (toggleCalBtn) {
        toggleCalBtn.addEventListener("click", () => {
          const d = parseDateStr(pickerState.dateStr);
          pickerState.calYear = d.getFullYear();
          pickerState.calMonth = d.getMonth();
          pickerState.calendarOpen = !pickerState.calendarOpen;
          render();
        });
      }

      mount.querySelectorAll("[data-cal-nav]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const delta = Number(btn.dataset.calNav);
          const next = new Date(pickerState.calYear, pickerState.calMonth + delta, 1);
          pickerState.calYear = next.getFullYear();
          pickerState.calMonth = next.getMonth();
          render();
        });
      });

      mount.querySelectorAll("[data-cal-date]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pickerState.dateStr = btn.dataset.calDate;
          pickerState.calendarOpen = false;
          if (pickerState.timeStr && isSlotInPast(pickerState.dateStr, pickerState.timeStr)) {
            pickerState.timeStr = "";
          }
          syncHiddenInput();
          render();
        });
      });

      mount.querySelectorAll("[data-slot-time]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pickerState.timeStr = btn.dataset.slotTime;
          syncHiddenInput();
          render();
        });
      });

      const customHour = mount.querySelector("#resCustomHour");
      const customMinute = mount.querySelector("#resCustomMinute");
      if (customHour && customMinute) {
        const handleCustomChange = () => {
          const h = customHour.value;
          let m = customMinute.value;
          if (!h) {
            pickerState.timeStr = "";
            syncHiddenInput();
            render();
            return;
          }
          if (!m) {
            // Chọn sẵn phút hợp lệ đầu tiên khi mới chọn giờ
            m = MINUTE_OPTIONS.find((mm) => !isSlotInPast(pickerState.dateStr, `${h}:${mm}`)) || "00";
          }
          if (!isSlotInPast(pickerState.dateStr, `${h}:${m}`)) {
            pickerState.timeStr = `${h}:${m}`;
          } else {
            pickerState.timeStr = "";
          }
          syncHiddenInput();
          render();
        };
        customHour.addEventListener("change", handleCustomChange);
        customMinute.addEventListener("change", handleCustomChange);
      }
    }

    // Mỗi lần mở modal đặt bàn, đồng bộ trạng thái từ #resTime (nếu pos.js đặt sẵn giờ hoặc customer.js reset rỗng)
    modalEl.addEventListener("show.bs.modal", () => {
      const val = hiddenInput.value;
      const now = restaurantToday();
      pickerState.calendarOpen = false;

      if (val && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val)) {
        const [dStr, tStr] = val.split("T");
        pickerState.dateStr = dStr;
        pickerState.timeStr = tStr;
      } else {
        // Nếu đã quá 21:00 hôm nay (hết các khung giờ tối phổ biến), vẫn cho chọn hôm nay hoặc ngày mai?
        // Mặc định hôm nay nếu còn giờ hợp lệ trong ngày, ngược lại sang ngày mai.
        const todayStr = toDateStr(now);
        const hasTodaySlot = [...LUNCH_SLOTS, ...DINNER_SLOTS].some((t) => !isSlotInPast(todayStr, t));
        pickerState.dateStr = hasTodaySlot ? todayStr : toDateStr(addDays(now, 1));
        pickerState.timeStr = "";
      }

      const d = parseDateStr(pickerState.dateStr);
      pickerState.calYear = d.getFullYear();
      pickerState.calMonth = d.getMonth();
      syncHiddenInput();
      render();
    });

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPicker);
  } else {
    initPicker();
  }
})();
