// ==========================================
// Medical Report AI - popup.js
// Chrome Storage | OCR | PDF | Navigation
// ==========================================

const FREE_LIMIT = 2;

// ==========================================
// حالة التطبيق
// ==========================================

let appState = {
  reportsUsed: 0,
  isPro: false,
  licenseKey: "",
  currentFile: null,
  currentFileType: null // "image" | "pdf"
};

// ==========================================
// Init: تشغيل عند فتح الـ popup
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
  // تحقق من انتهاء الصلاحية أولاً
  const expiry = await checkExpiry();
  if (expiry.expired) {
    document.getElementById("expired-version-num").textContent = expiry.version;
    showScreen("screen-expired");
    return;
  }

  await loadState();
  renderHeader();
  showScreen("screen-upload");
  bindEvents();
});

function checkExpiry() {
  return new Promise(resolve => {
    chrome.runtime.sendMessage({ action: "checkExpiry" }, res => {
      resolve(res || { expired: false, daysLeft: 999, version: "1.0.0" });
    });
  });
}

// ==========================================
// تحميل الحالة من Chrome Storage
// ==========================================

async function loadState() {
  return new Promise(resolve => {
    chrome.storage.local.get(
      ["reports_used", "is_pro", "license_key"],
      data => {
        appState.reportsUsed = data.reports_used || 0;
        appState.isPro       = data.is_pro       || false;
        appState.licenseKey  = data.license_key  || "";
        resolve();
      }
    );
  });
}

async function saveState() {
  return new Promise(resolve => {
    chrome.storage.local.set({
      reports_used: appState.reportsUsed,
      is_pro:       appState.isPro,
      license_key:  appState.licenseKey
    }, resolve);
  });
}

// ==========================================
// تحديث الـ Header
// ==========================================

function renderHeader() {
  const proBadge      = document.getElementById("pro-badge");
  const reportsLeft   = document.getElementById("reports-left");
  const counterFill   = document.getElementById("counter-fill");
  const counterBar    = document.getElementById("reports-counter-bar");

  if (appState.isPro) {
    proBadge.classList.remove("hidden");
    counterBar.classList.add("hidden");
  } else {
    proBadge.classList.add("hidden");
    counterBar.classList.remove("hidden");
    const left = Math.max(0, FREE_LIMIT - appState.reportsUsed);
    reportsLeft.textContent = left;
    const pct = Math.max(0, ((FREE_LIMIT - appState.reportsUsed) / FREE_LIMIT) * 100);
    counterFill.style.width = pct + "%";
    if (left === 0) counterFill.style.background = "var(--danger)";
    else if (left <= 2) counterFill.style.background = "linear-gradient(90deg, var(--warning), var(--danger))";
  }
}

// ==========================================
// إدارة الشاشات
// ==========================================

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  const target = document.getElementById(id);
  if (target) target.classList.add("active");
}

// ==========================================
// Settings Drawer
// ==========================================

function openDrawer() {
  document.getElementById("settings-drawer").classList.add("open");
  document.getElementById("drawer-backdrop").classList.add("visible");
}

function closeDrawer() {
  document.getElementById("settings-drawer").classList.remove("open");
  document.getElementById("drawer-backdrop").classList.remove("visible");
}

// ==========================================
// ربط الأحداث
// ==========================================

function bindEvents() {
  // Upload area - click
  document.getElementById("upload-area").addEventListener("click", () => {
    document.getElementById("file-input").click();
  });

  // Upload area - drag & drop
  const uploadArea = document.getElementById("upload-area");
  uploadArea.addEventListener("dragover", e => {
    e.preventDefault();
    uploadArea.classList.add("drag-over");
  });
  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("drag-over");
  });
  uploadArea.addEventListener("drop", e => {
    e.preventDefault();
    uploadArea.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelected(file);
  });

  // File input
  document.getElementById("file-input").addEventListener("change", e => {
    const file = e.target.files[0];
    if (file) handleFileSelected(file);
  });

  // Upload button
  document.getElementById("btn-upload-file").addEventListener("click", e => {
    e.stopPropagation();
    document.getElementById("file-input").click();
  });

  // Remove file
  document.getElementById("btn-remove-file").addEventListener("click", () => {
    clearFile();
  });

  // Analyze button
  document.getElementById("btn-analyze").addEventListener("click", () => {
    handleAnalyze();
  });

  // New report button
  document.getElementById("btn-new-report").addEventListener("click", () => {
    clearFile();
    document.getElementById("report-text").value = "";
    showScreen("screen-upload");
  });

  // Settings button → open drawer
  document.getElementById("btn-settings").addEventListener("click", () => {
    renderSettings();
    openDrawer();
  });

  // Close drawer (X button)
  document.getElementById("btn-close-settings").addEventListener("click", closeDrawer);

  // Backdrop click → close drawer
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  // Upgrade from settings → close drawer then show paywall
  document.getElementById("btn-upgrade-from-settings").addEventListener("click", () => {
    closeDrawer();
    showScreen("screen-paywall");
  });

  // Enter license from paywall
  document.getElementById("btn-enter-license-from-paywall").addEventListener("click", () => {
    showScreen("screen-license");
  });

  // Enter license from settings → close drawer then show license
  document.getElementById("btn-enter-license-from-settings").addEventListener("click", () => {
    closeDrawer();
    showScreen("screen-license");
  });

  // Back from license
  document.getElementById("btn-back-from-license").addEventListener("click", () => {
    showScreen("screen-upload");
  });

  // Verify license
  document.getElementById("btn-verify-license").addEventListener("click", () => {
    handleVerifyLicense();
  });

  // Deactivate pro
  document.getElementById("btn-deactivate").addEventListener("click", () => {
    handleDeactivate();
  });
}

// ==========================================
// معالجة الملف المرفوع
// ==========================================

function handleFileSelected(file) {
  const validTypes = ["image/jpeg", "image/png", "image/jpg", "image/webp", "application/pdf"];
  if (!validTypes.includes(file.type)) {
    showToast("⚠️ يرجى رفع صورة (JPG/PNG) أو ملف PDF فقط");
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    showToast("⚠️ حجم الملف كبير جداً. الحد الأقصى 10 ميجا.");
    return;
  }

  appState.currentFile = file;
  appState.currentFileType = file.type === "application/pdf" ? "pdf" : "image";

  document.getElementById("preview-name").textContent = file.name;
  document.getElementById("file-preview").classList.remove("hidden");
  document.getElementById("report-text").value = "";
}

function clearFile() {
  appState.currentFile = null;
  appState.currentFileType = null;
  document.getElementById("file-input").value = "";
  document.getElementById("file-preview").classList.add("hidden");
  document.getElementById("preview-name").textContent = "";
}

// ==========================================
// بدء التحليل
// ==========================================

async function handleAnalyze() {
  // تحقق من الحد المجاني
  if (!appState.isPro && appState.reportsUsed >= FREE_LIMIT) {
    showScreen("screen-paywall");
    return;
  }

  let reportText = "";

  if (appState.currentFile) {
    showScreen("screen-loading");

    if (appState.currentFileType === "pdf") {
      // PDF: استخراج نص ثم تحليله
      setLoadingStep("step-extract", "active");
      try {
        reportText = await extractTextFromPDF(appState.currentFile);
      } catch (err) {
        showScreen("screen-upload");
        showToast("❌ " + err.message);
        return;
      }
      setLoadingStep("step-extract", "done");
      setLoadingStep("step-analyze", "active");

      let result;
      try {
        result = await sendToBackground("analyzeReport", { text: reportText });
      } catch (err) {
        showScreen("screen-upload");
        showToast("❌ " + err.message);
        return;
      }
      setLoadingStep("step-analyze", "done");
      setLoadingStep("step-prepare", "active");
      appState.reportsUsed++;
      await saveState();
      renderHeader();
      await sleep(400);
      setLoadingStep("step-prepare", "done");
      await sleep(300);
      renderResult(result);
      showScreen("screen-result");
      return;

    } else {
      // صورة: نبعتها مباشرة لـ Claude Vision
      setLoadingStep("step-extract", "active");
      let imageBase64, mimeType;
      try {
        const data = await fileToBase64(appState.currentFile);
        imageBase64 = data.base64;
        mimeType    = data.mimeType;
      } catch (err) {
        showScreen("screen-upload");
        showToast("❌ فشل قراءة الصورة: " + err.message);
        return;
      }
      setLoadingStep("step-extract", "done");
      setLoadingStep("step-analyze", "active");

      let result;
      try {
        result = await sendToBackground("analyzeImage", { imageBase64, mimeType });
      } catch (err) {
        showScreen("screen-upload");
        showToast("❌ " + err.message);
        return;
      }
      setLoadingStep("step-analyze", "done");
      setLoadingStep("step-prepare", "active");
      appState.reportsUsed++;
      await saveState();
      renderHeader();
      await sleep(400);
      setLoadingStep("step-prepare", "done");
      await sleep(300);
      renderResult(result);
      showScreen("screen-result");
      return;
    }
  }

  // نص مكتوب يدوياً
  reportText = document.getElementById("report-text").value.trim();

  if (!reportText || reportText.length < 10) {
    showToast("⚠️ يرجى رفع تقرير أو كتابة نص طبي أولاً");
    return;
  }

  showScreen("screen-loading");
  setLoadingStep("step-extract", "done");
  setLoadingStep("step-analyze", "active");

  let result;
  try {
    result = await sendToBackground("analyzeReport", { text: reportText });
  } catch (err) {
    showScreen("screen-upload");
    showToast("❌ " + err.message);
    return;
  }

  setLoadingStep("step-analyze", "done");
  setLoadingStep("step-prepare", "active");

  // زيادة عداد التقارير
  appState.reportsUsed++;
  await saveState();
  renderHeader();

  await sleep(500);
  setLoadingStep("step-prepare", "done");
  await sleep(300);

  renderResult(result);
  showScreen("screen-result");
}

// ==========================================
// إرسال رسالة لـ background.js
// ==========================================

function sendToBackground(action, payload = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action, ...payload }, response => {
      if (chrome.runtime.lastError) {
        reject(new Error("حدث خطأ في الاتصال الداخلي. أعد تحميل الامتداد."));
        return;
      }
      if (!response) {
        reject(new Error("لم يصلنا رد. أعد المحاولة."));
        return;
      }
      if (response.success) {
        resolve(response.data !== undefined ? response.data : response);
      } else {
        reject(new Error(response.error || "خطأ غير معروف"));
      }
    });
  });
}

// ==========================================
// عرض النتائج
// ==========================================

function renderResult(data) {
  // التحقق من وجود تقرير طبي
  if (!data.is_medical) {
    document.getElementById("status-icon").textContent = "ℹ️";
    document.getElementById("status-title").textContent = "ليس تقريراً طبياً";
    document.getElementById("status-summary").textContent =
      "النص الذي رفعته لا يبدو أنه تقرير طبي. يرجى رفع تقرير طبي واضح.";
    document.getElementById("status-banner").className = "status-banner";
    document.getElementById("results-list").innerHTML = "";
    hideSection("warnings-section");
    hideSection("questions-section");
    hideSection("advice-section");
    setDisclaimer(data.disclaimer);
    return;
  }

  // الحالة العامة
  const statusMap = {
    normal:           { icon: "✅", title: "الحالة طبيعية", cls: "normal" },
    needs_attention:  { icon: "⚠️", title: "يحتاج انتباه",  cls: "warning" },
    urgent:           { icon: "🚨", title: "مهم جداً - راجع دكتورك", cls: "urgent" }
  };
  const st = statusMap[data.overall_status] || statusMap.normal;
  document.getElementById("status-icon").textContent  = st.icon;
  document.getElementById("status-title").textContent = st.title;
  document.getElementById("status-summary").textContent = data.summary || "";
  document.getElementById("status-banner").className = "status-banner " + st.cls;

  // تفاصيل الفحوصات
  const resultsList = document.getElementById("results-list");
  resultsList.innerHTML = "";

  if (Array.isArray(data.results) && data.results.length > 0) {
    data.results.forEach(item => {
      const badgeMap = {
        ok:        { text: "✅ طبيعي",   cls: "ok" },
        attention: { text: "⚠️ انتباه",  cls: "attention" },
        urgent:    { text: "🚨 مهم",     cls: "urgent" }
      };
      const badge = badgeMap[item.severity] || badgeMap.ok;

      const div = document.createElement("div");
      div.className = `result-item ${item.severity || "ok"}`;
      div.innerHTML = `
        <div class="result-header">
          <span class="result-name">${escHtml(item.name || "")}</span>
          <span class="result-badge ${badge.cls}">${badge.text}</span>
        </div>
        <div class="result-range">القيمة: <strong>${escHtml(item.value || "")}</strong> | المعدل الطبيعي: ${escHtml(item.normal_range || "")}</div>
        <div class="result-explanation">${escHtml(item.explanation || "")}</div>
      `;
      resultsList.appendChild(div);
    });
  }

  // تحذيرات
  if (Array.isArray(data.warnings) && data.warnings.length > 0) {
    showSection("warnings-section");
    const warnList = document.getElementById("warnings-list");
    warnList.innerHTML = data.warnings.map(w =>
      `<div class="warning-item">⚠️ ${escHtml(w)}</div>`
    ).join("");
  } else {
    hideSection("warnings-section");
  }

  // أسئلة للدكتور
  if (Array.isArray(data.doctor_questions) && data.doctor_questions.length > 0) {
    showSection("questions-section");
    const qList = document.getElementById("questions-list");
    qList.innerHTML = data.doctor_questions.map(q =>
      `<div class="question-item">❓ ${escHtml(q)}</div>`
    ).join("");
  } else {
    hideSection("questions-section");
  }

  // نصيحة
  if (data.advice) {
    showSection("advice-section");
    document.getElementById("advice-text").textContent = data.advice;
  } else {
    hideSection("advice-section");
  }

  // Disclaimer - إلزامي
  setDisclaimer(data.disclaimer || "هذا التحليل للتوعية العامة فقط وليس تشخيصاً طبياً. راجع طبيبك دائماً قبل اتخاذ أي قرار صحي.");
}

function setDisclaimer(text) {
  document.getElementById("disclaimer-text").textContent = text;
}

function showSection(id) { document.getElementById(id).classList.remove("hidden"); }
function hideSection(id) { document.getElementById(id).classList.add("hidden"); }

// ==========================================
// تحقق من License
// ==========================================

async function handleVerifyLicense() {
  const key = document.getElementById("license-input").value.trim();
  const errDiv = document.getElementById("license-error");
  const errText = document.getElementById("license-error-text");
  const btn = document.getElementById("btn-verify-license");

  if (!key) {
    errText.textContent = "يرجى إدخال مفتاح الترخيص أولاً";
    errDiv.classList.remove("hidden");
    return;
  }

  errDiv.classList.add("hidden");
  btn.disabled = true;
  btn.textContent = "⏳ جاري التحقق...";

  try {
    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { action: "verifyLicense", key },
        res => {
          if (chrome.runtime.lastError) {
            reject(new Error("خطأ في الاتصال"));
          } else if (!res || !res.success) {
            reject(new Error(res?.error || "مفتاح غير صحيح"));
          } else {
            resolve(res);
          }
        }
      );
    });

    if (response.valid) {
      appState.isPro = true;
      appState.licenseKey = key;
      await saveState();
      renderHeader();
      showToast("🎉 تم تفعيل Pro بنجاح!");
      showScreen("screen-upload");
    }
  } catch (err) {
    errText.textContent = err.message;
    errDiv.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "✅ تحقق وفعّل";
  }
}

// ==========================================
// إلغاء تفعيل Pro
// ==========================================

async function handleDeactivate() {
  if (!confirm("هل تريد إلغاء تفعيل Pro؟ ستعود للخطة المجانية.")) return;

  appState.isPro = false;
  appState.licenseKey = "";
  await saveState();
  renderHeader();
  renderSettings();
  showToast("تم إلغاء التفعيل. يمكنك إعادة التفعيل في أي وقت.");
}

// ==========================================
// عرض إعدادات الشاشة 6
// ==========================================

function renderSettings() {
  const subIcon        = document.getElementById("sub-icon");
  const subPlanName    = document.getElementById("sub-plan-name");
  const subPlanDesc    = document.getElementById("sub-plan-desc");
  const upgradeBtn     = document.getElementById("sub-upgrade-btn-container");
  const freeSection    = document.getElementById("free-usage-section");
  const proSection     = document.getElementById("pro-license-section");
  const activateSection = document.getElementById("activate-from-settings");
  const usageFill      = document.getElementById("usage-fill");
  const usageText      = document.getElementById("usage-text");

  if (appState.isPro) {
    subIcon.textContent     = "✨";
    subPlanName.textContent = "Pro - مدى الحياة";
    subPlanDesc.textContent = "تقارير غير محدودة";
    upgradeBtn.classList.add("hidden");
    freeSection.classList.add("hidden");
    activateSection.classList.add("hidden");
    proSection.classList.remove("hidden");
    document.getElementById("pro-license-key").textContent = maskLicense(appState.licenseKey);
  } else {
    subIcon.textContent     = "🆓";
    subPlanName.textContent = "الخطة المجانية";
    subPlanDesc.textContent = `${Math.max(0, FREE_LIMIT - appState.reportsUsed)} تقارير متبقية`;
    upgradeBtn.classList.remove("hidden");
    freeSection.classList.remove("hidden");
    activateSection.classList.remove("hidden");
    proSection.classList.add("hidden");

    const pct = Math.min(100, (appState.reportsUsed / FREE_LIMIT) * 100);
    usageFill.style.width = pct + "%";
    usageText.textContent = `${appState.reportsUsed} من ${FREE_LIMIT} مستخدمة`;
  }
}

function maskLicense(key) {
  if (!key || key.length < 8) return "—";
  return key.substring(0, 8) + "****" + key.substring(key.length - 4);
}

// ==========================================
// Loading Steps
// ==========================================

function setLoadingStep(id, status) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("active", "done");
  if (status) el.classList.add(status);
}

// ==========================================
// Toast Notification
// ==========================================

let toastTimer;
function showToast(message) {
  const toast = document.getElementById("toast");
  const toastMsg = document.getElementById("toast-message");
  toastMsg.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 3500);
}

// ==========================================
// Utilities
// ==========================================

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ==========================================
// تحويل صورة إلى Base64 لـ Claude Vision
// ==========================================

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const dataUrl = e.target.result;
      // dataUrl = "data:image/jpeg;base64,XXXX"
      const parts = dataUrl.split(",");
      const mimeType = parts[0].split(":")[1].split(";")[0];
      const base64 = parts[1];
      resolve({ base64, mimeType });
    };
    reader.onerror = () => reject(new Error("فشل قراءة الملف"));
    reader.readAsDataURL(file);
  });
}

// ==========================================
// PDF: استخراج نص من PDF.js (في popup.js)
// ==========================================

async function extractTextFromPDF(file) {
  if (typeof pdfjsLib === "undefined") {
    throw new Error("مكتبة PDF غير محملة. تأكد من وجود ملف pdf.min.js");
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page    = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items.map(item => item.str).join(" ");
    fullText += pageText + "\n";
  }

  const text = fullText.trim();
  if (!text) {
    throw new Error("الـ PDF لا يحتوي على نص قابل للقراءة. جرب رفع صورة بدلاً من ذلك.");
  }
  return text;
}
