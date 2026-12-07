/**
 * menu.js
 * Tích hợp Cloudinary Upload Image
 */

const state = {
  categories: [],
  products: [],
  editingCategoryId: null,
  editingProductId: null,
};

const DEFAULT_PRODUCT_IMAGE = "/images/products/product-placeholder.svg";

let categoryModal;
let productModal;

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ========================================
// TẢI DỮ LIỆU
// ========================================
async function loadCategories() {
  const res = await apiFetch("/categories");
  state.categories = await readBody(res);
}

async function loadProducts() {
  const res = await apiFetch("/products");
  state.products = await readBody(res);
}

async function loadAll() {
  await Promise.all([loadCategories(), loadProducts()]);
  renderCategoriesTable();
  renderProductsTable();
  fillCategorySelect();
}

// ========================================
// BẢNG DANH MỤC
// ========================================
function renderCategoriesTable() {
  const tbody = document.getElementById("categoriesTableBody");

  if (state.categories.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" class="text-muted text-center py-3">Chưa có danh mục nào.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.categories
    .map((cat) => {
      const productCount = state.products.filter((p) => p.category && p.category.id === cat.id).length;
      return `
      <tr>
        <td class="fw-semibold">${escapeHtml(cat.name)}</td>
        <td class="text-muted small">${productCount} món</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-secondary me-1" data-action="edit-category" data-id="${cat.id}">Sửa</button>
          <button class="btn btn-sm btn-outline-danger" data-action="delete-category" data-id="${cat.id}">Xoá</button>
        </td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll('[data-action="edit-category"]').forEach((btn) =>
    btn.addEventListener("click", () => openCategoryModal(Number(btn.dataset.id)))
  );
  tbody.querySelectorAll('[data-action="delete-category"]').forEach((btn) =>
    btn.addEventListener("click", () => deleteCategory(Number(btn.dataset.id)))
  );
}

function fillCategorySelect() {
  const select = document.getElementById("productCategoryId");
  select.innerHTML = state.categories
    .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
    .join("");
}

function openCategoryModal(categoryId = null) {
  state.editingCategoryId = categoryId;
  const title = document.getElementById("categoryModalTitle");
  const nameInput = document.getElementById("categoryName");

  if (categoryId) {
    const cat = state.categories.find((c) => c.id === categoryId);
    title.textContent = "Sửa danh mục";
    nameInput.value = cat ? cat.name : "";
  } else {
    title.textContent = "Thêm danh mục";
    nameInput.value = "";
  }

  categoryModal.show();
}

async function saveCategory() {
  const name = document.getElementById("categoryName").value.trim();
  if (!name) {
    alert("Vui lòng nhập tên danh mục.");
    return;
  }

  const isEditing = state.editingCategoryId != null;
  const url = isEditing ? `/categories/${state.editingCategoryId}` : "/categories";
  const method = isEditing ? "PUT" : "POST";

  try {
    const response = await apiFetch(url, {
      method,
      body: JSON.stringify({ name }),
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Lưu danh mục thất bại.");
      return;
    }

    categoryModal.hide();
    await loadAll();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

async function deleteCategory(categoryId) {
  const cat = state.categories.find((c) => c.id === categoryId);
  const productCount = state.products.filter((p) => p.category && p.category.id === categoryId).length;

  const warning =
    productCount > 0
      ? `Danh mục "${cat?.name}" đang có ${productCount} món ăn. XOÁ DANH MỤC SẼ XOÁ LUÔN TOÀN BỘ ${productCount} MÓN ĂN NÀY. Bạn có chắc chắn?`
      : `Xoá danh mục "${cat?.name}"?`;

  if (!confirm(warning)) return;

  try {
    const response = await apiFetch(`/categories/${categoryId}`, { method: "DELETE" });
    if (!response.ok) {
      const body = await readBody(response);
      alert(typeof body === "string" ? body : "Xoá danh mục thất bại.");
      return;
    }
    await loadAll();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// BẢNG SẢN PHẨM
// ========================================
function renderProductsTable() {
  const tbody = document.getElementById("productsTableBody");

  if (state.products.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-muted text-center py-3">Chưa có món ăn nào.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.products
    .map((p) => {
      const statusBadge =
        p.status === "AVAILABLE"
          ? '<span class="badge text-bg-success">Đang bán</span>'
          : '<span class="badge text-bg-secondary">Hết hàng</span>';
          
      const imageUrl = typeof p.imageUrl === "string" && /^(https?:\/\/|\/)/i.test(p.imageUrl)
        ? p.imageUrl
        : DEFAULT_PRODUCT_IMAGE;
      const imgCell = `<img class="product-list-image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(p.name)}" data-product-image-url="${escapeHtml(imageUrl)}" style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px;">`;

      return `
      <tr>
        <td>${imgCell}</td>
        <td class="fw-semibold">${escapeHtml(p.name)}</td>
        <td class="text-muted small">${escapeHtml(p.category?.name ?? "-")}</td>
        <td>${formatMoney(p.price)}</td>
        <td>${statusBadge}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-secondary me-1 py-0" data-action="edit-product" data-id="${p.id}">Sửa</button>
          <button class="btn btn-sm btn-outline-danger py-0" data-action="delete-product" data-id="${p.id}">Xoá</button>
        </td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("img.product-list-image").forEach((image) => {
    image.addEventListener("error", () => {
      if (image.dataset.fallbackApplied) return;
      console.warn("Không tải được ảnh sản phẩm:", image.dataset.productImageUrl);
      image.dataset.fallbackApplied = "true";
      image.src = DEFAULT_PRODUCT_IMAGE;
    }, { once: true });
  });

  tbody.querySelectorAll('[data-action="edit-product"]').forEach((btn) =>
    btn.addEventListener("click", () => openProductModal(Number(btn.dataset.id)))
  );
  tbody.querySelectorAll('[data-action="delete-product"]').forEach((btn) =>
    btn.addEventListener("click", () => deleteProduct(Number(btn.dataset.id)))
  );
}

function openProductModal(productId = null) {
  if (state.categories.length === 0) {
    alert("Bạn cần tạo ít nhất 1 danh mục trước khi thêm món ăn.");
    return;
  }

  state.editingProductId = productId;
  const title = document.getElementById("productModalTitle");
  const imgPreview = document.getElementById("imagePreview");
  const uploadStatus = document.getElementById("uploadStatus");
  const fileInput = document.getElementById("productImageFile");

  // Reset form ảnh
  fileInput.value = "";
  uploadStatus.textContent = "";

  if (productId) {
    const p = state.products.find((x) => x.id === productId);
    title.textContent = "Sửa món ăn";
    document.getElementById("productName").value = p.name;
    document.getElementById("productPrice").value = p.price;
    document.getElementById("productImageUrl").value = p.imageUrl || "";
    document.getElementById("productStatus").value = p.status;
    document.getElementById("productCategoryId").value = p.category ? p.category.id : "";
    
    // Hiện ảnh cũ nếu có
    if (p.imageUrl) {
        imgPreview.src = p.imageUrl;
        imgPreview.style.display = "inline-block";
    } else {
        imgPreview.style.display = "none";
    }
  } else {
    title.textContent = "Thêm món ăn";
    document.getElementById("productName").value = "";
    document.getElementById("productPrice").value = "";
    document.getElementById("productImageUrl").value = "";
    document.getElementById("productStatus").value = "AVAILABLE";
    document.getElementById("productCategoryId").selectedIndex = 0;
    
    // Ẩn ảnh preview
    imgPreview.style.display = "none";
    imgPreview.src = "";
  }

  productModal.show();
}

// XỬ LÝ UPLOAD ẢNH LÊN CLOUDINARY
document.getElementById('productImageFile').addEventListener('change', async function(event) {
    const file = event.target.files[0];
    if (!file) return;

    const statusText = document.getElementById('uploadStatus');
    statusText.textContent = "Đang tải ảnh lên Cloudinary... Vui lòng chờ!";
    statusText.className = "text-warning fw-bold d-block mt-2";

    const formData = new FormData();
    formData.append("file", file);

    try {
        // GỌI API UPLOAD (Bước 4 file Java bạn đã tạo)
        const response = await fetch('/api/images/upload', {
            method: 'POST',
            body: formData 
        });

        if (response.ok) {
            const imageUrl = await response.text(); 
            
            // Gán URL vào input ẩn để saveProduct đọc
            document.getElementById('productImageUrl').value = imageUrl;
            
            // Hiện ảnh Preview 
            const imgPreview = document.getElementById('imagePreview');
            imgPreview.src = imageUrl;
            imgPreview.style.display = "inline-block";

            statusText.textContent = "Tải ảnh thành công!";
            statusText.className = "text-success fw-bold d-block mt-2";
        } else {
            statusText.textContent = "Tải ảnh thất bại!";
            statusText.className = "text-danger fw-bold d-block mt-2";
        }
    } catch (error) {
        statusText.textContent = "Lỗi kết nối khi tải ảnh!";
        statusText.className = "text-danger fw-bold d-block mt-2";
    }
});

async function saveProduct() {
  const name = document.getElementById("productName").value.trim();
  const price = Number(document.getElementById("productPrice").value);
  const imageUrl = document.getElementById("productImageUrl").value.trim();
  const status = document.getElementById("productStatus").value;
  const categoryId = Number(document.getElementById("productCategoryId").value);

  if (!name || !price || price <= 0 || !categoryId) {
    alert("Vui lòng nhập đầy đủ Tên món, Giá (> 0) và chọn Danh mục.");
    return;
  }

  const payload = { name, price, imageUrl, status, categoryId };

  const isEditing = state.editingProductId != null;
  const url = isEditing ? `/products/${state.editingProductId}` : "/products";
  const method = isEditing ? "PUT" : "POST";

  try {
    const response = await apiFetch(url, {
      method,
      body: JSON.stringify(payload),
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Lưu món ăn thất bại.");
      return;
    }

    productModal.hide();
    await loadAll();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

async function deleteProduct(productId) {
  const p = state.products.find((x) => x.id === productId);
  if (!confirm(`Xoá món "${p?.name}"? Không thể hoàn tác.`)) return;

  try {
    const response = await apiFetch(`/products/${productId}`, { method: "DELETE" });
    if (!response.ok) {
      const body = await readBody(response);
      alert(typeof body === "string" ? body : "Xoá món ăn thất bại.");
      return;
    }
    await loadAll();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// KHỞI ĐỘNG TRANG
// ========================================
(async function init() {
  const currentUser = requireAuth(["ADMIN"]);
  if (!currentUser) return;

  document.getElementById("currentUserLabel").textContent = `${currentUser.username} (${currentUser.role})`;
  document.getElementById("logoutBtn").addEventListener("click", logout);

  categoryModal = new bootstrap.Modal(document.getElementById("categoryModal"));
  productModal = new bootstrap.Modal(document.getElementById("productModal"));

  document.getElementById("addCategoryBtn").addEventListener("click", () => openCategoryModal(null));
  document.getElementById("saveCategoryBtn").addEventListener("click", saveCategory);
  document.getElementById("addProductBtn").addEventListener("click", () => openProductModal(null));
  document.getElementById("saveProductBtn").addEventListener("click", saveProduct);

  try {
    await loadAll();
  } catch (err) {
    document.getElementById("categoriesTableBody").innerHTML =
      `<tr><td colspan="3" class="text-danger">Không tải được dữ liệu: ${err.message}</td></tr>`;
  }
})();
