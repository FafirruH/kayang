(function () {
  "use strict";

  if (!window.SLApi) { console.error("[supplier.js] SLApi belum dimuat"); return; }
  if (!window.SLDataTable) { console.error("[supplier.js] datatable.js belum dimuat"); return; }

  var esc = SLApi.escHtml;

  function announce(message) {
    var live = document.getElementById("supplier-live");
    if (live) live.textContent = message;
  }

  function isActive(supplier) {
    return supplier.aktif !== false && supplier.aktif !== 0 &&
      supplier.aktif !== "f" && supplier.aktif !== "false";
  }

  var statusFilter = "all";
  var statusSelect = document.getElementById("supplier-status-filter");
  var dt = new SLDataTable({
    tableId: "supplier-table",
    searchId: "supplier-search",
    countId: "supplier-count",
    colspan: 5,
    per: 50,
    allRows: true,
    defaultSort: "nama_supplier",
    emptyText: "Tidak ada supplier ditemukan.",
    params: function () { return { aktif: statusFilter }; },
    fetch: function (params) { return SLApi.get("/api/admin/suppliers", params); },
    renderRow: function (supplier) {
      var active = isActive(supplier);
      return "<tr>" +
        '<td data-label="Nama Supplier"><strong>' + esc(supplier.nama_supplier) + "</strong></td>" +
        '<td data-label="No. Telepon">' + esc(supplier.no_telepon || "-") + "</td>" +
        '<td data-label="Alamat" class="data-table__muted">' + esc(supplier.alamat || "-") + "</td>" +
        '<td data-label="Status"><span class="badge ' + (active ? "badge--done" : "badge--off") + '">' +
          (active ? "Aktif" : "Nonaktif") + "</span></td>" +
        '<td data-label="Aksi" class="data-table__actions">' +
          '<span class="row-actions">' +
            window.SLActions.button("edit", {
              cls: "btn-edit", tip: "Edit data supplier", label: "Edit " + supplier.nama_supplier,
              attrs: { "data-id": supplier.id, "data-name": supplier.nama_supplier,
                       "data-phone": supplier.no_telepon || "", "data-address": supplier.alamat || "" }
            }) +
            window.SLActions.button(active ? "deactivate" : "activate", {
              cls: "btn-toggle",
              tip: active ? "Nonaktifkan supplier ini" : "Aktifkan supplier ini",
              label: (active ? "Nonaktifkan " : "Aktifkan ") + supplier.nama_supplier,
              attrs: { "data-id": supplier.id, "data-aktif": active ? "true" : "false" }
            }) +
          "</span>" +
        "</td>" +
      "</tr>";
    }
  });

  if (statusSelect) {
    statusSelect.addEventListener("change", function () {
      statusFilter = this.value;
      dt.state.page = 1;
      dt.load();
    });
  }

  var modal = document.getElementById("supplier-modal");
  var form = document.getElementById("supplier-form");
  var title = document.getElementById("supplier-modal-title");
  var status = document.getElementById("supplier-form-status");
  var submit = document.getElementById("supplier-form-submit");
  var editingId = null;

  var validator = window.SLValidate ? SLValidate.attach(form, [
    { name: "nama_supplier", errorId: "supplier-name-error", required: true, requiredMessage: "Nama supplier wajib diisi.",
      validate: function (v) { return SLValidate.isName(v.trim(), 2, 100) ? "" : "Nama supplier harus 2-100 karakter."; } },
    { name: "no_telepon", errorId: "supplier-phone-error", required: true, requiredMessage: "Nomor telepon wajib diisi.",
      validate: function (v) { return SLValidate.isGenericPhone(v.trim()) ? "" : SLValidate.messages.genericPhone; } },
    { name: "alamat", errorId: "supplier-address-error",
      validate: function (v) { return SLValidate.cpLen(v.trim()) > 500 ? SLValidate.messages.alamat : ""; } }
  ]) : null;

  function openModal(supplier) {
    form.reset();
    if (validator) validator.clear();
    status.hidden = true;
    status.textContent = "";
    editingId = supplier ? supplier.id : null;
    submit.disabled = false;
    title.textContent = editingId ? "Edit Supplier" : "Tambah Supplier";
    submit.textContent = editingId ? "Simpan Perubahan" : "Simpan Supplier";
    if (supplier) {
      form.elements.nama_supplier.value = supplier.nama_supplier || "";
      form.elements.no_telepon.value = supplier.no_telepon || "";
      form.elements.alamat.value = supplier.alamat || "";
    }
    modal.hidden = false;
    form.elements.nama_supplier.focus();
  }

  function closeModal() {
    modal.hidden = true;
    editingId = null;
  }

  document.getElementById("btn-add-supplier").addEventListener("click", function () {
    openModal(null);
  });
  document.getElementById("supplier-modal-close").addEventListener("click", closeModal);
  document.getElementById("supplier-form-cancel").addEventListener("click", closeModal);
  modal.addEventListener("click", function (event) {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  var tbody = document.querySelector("#supplier-table tbody");
  tbody.addEventListener("click", function (event) {
    var editButton = event.target.closest(".btn-edit");
    if (editButton) {
      openModal({
        id: editButton.dataset.id,
        nama_supplier: editButton.dataset.name,
        no_telepon: editButton.dataset.phone,
        alamat: editButton.dataset.address
      });
      return;
    }

    var toggleButton = event.target.closest(".btn-toggle");
    if (!toggleButton) return;
    var isActive = toggleButton.dataset.aktif === "true";
    window.SLDialog.confirm({
      title: (isActive ? "Nonaktifkan" : "Aktifkan") + " Supplier?",
      message: "Yakin ingin " + (isActive ? "menonaktifkan" : "mengaktifkan") + " supplier ini?",
      danger: isActive,
      confirmLabel: isActive ? "Ya, Nonaktifkan" : "Ya, Aktifkan"
    }).then(function (confirmed) {
      if (!confirmed) return;
      toggleButton.disabled = true;
      SLApi.put("/api/admin/suppliers/" + toggleButton.dataset.id, { aktif: !isActive })
        .then(function () {
          announce("Status supplier berhasil diperbarui.");
          dt.load();
        })
        .catch(function (error) {
          toggleButton.disabled = false;
          window.SLDialog.alert({
            title: "Gagal Memperbarui Supplier",
            message: error && error.message ? error.message : "Terjadi kesalahan."
          });
        });
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    status.hidden = true;
    if (validator && !validator.validateAll()) return;
    var payload = {
      nama_supplier: form.elements.nama_supplier.value.trim(),
      no_telepon: form.elements.no_telepon.value.trim(),
      alamat: form.elements.alamat.value.trim()
    };
    submit.disabled = true;
    var request = editingId
      ? SLApi.put("/api/admin/suppliers/" + editingId, payload)
      : SLApi.post("/api/admin/suppliers", payload);
    request.then(function () {
      var wasEditing = Boolean(editingId);
      closeModal();
      announce(wasEditing ? "Supplier berhasil diperbarui." : "Supplier berhasil ditambahkan.");
      dt.load();
    }).catch(function (error) {
      submit.disabled = false;
      var message = error && error.status === 422 && error.details
        ? Object.values(error.details).join(" ")
        : (error && error.message ? error.message : "Terjadi kesalahan.");
      status.textContent = "Gagal: " + message;
      status.hidden = false;
    });
  });

  dt.load();
})();
