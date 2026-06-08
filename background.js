// ==========================================
// Medical Report AI - Service Worker
// OpenRouter API Key محفوظة هنا فقط
// ==========================================

const OPENROUTER_API_KEY = "YOUR_OPENROUTER_API_KEY_HERE";
const AI_MODEL = "anthropic/claude-haiku-4-5";
const GUMROAD_PRODUCT_PERMALINK = "kxlarr";
const GUMROAD_PRODUCT_ID = "zFhIisPV39psverUb2iPfQ==";
const GUMROAD_STORE_URL = "https://medicalreportai.gumroad.com/l/kxlarr"; // $5 one-time lifetime

// تاريخ انتهاء صلاحية الإصدار — بعدها يطلب تحديث
const VERSION_EXPIRY = new Date("2028-12-31T23:59:59Z");
const APP_VERSION = "1.0.0";

const MEDICAL_PROMPT = `
أنت مساعد طبي متخصص في شرح التقارير الطبية.
مهمتك: تحليل التقرير وشرحه بعربي بسيط جداً.

التقرير:
{REPORT_TEXT}

قواعد صارمة:
- اشرح بلغة بسيطة يفهمها أي شخص عادي
- لا تعطي تشخيصاً ولا دواءً أبداً
- دائماً قل "راجع دكتورك للتأكيد"
- لا دعاوى ولا ضمانات
- لو النص مش تقرير طبي → قل ذلك
- لا توصي بأي دواء أو علاج محدد

رد بـ JSON فقط بدون أي نص إضافي:
{
  "is_medical": true/false,
  "overall_status": "normal | needs_attention | urgent",
  "summary": "ملخص في جملتين بسيطتين",
  "results": [
    {
      "name": "اسم الفحص",
      "value": "النتيجة",
      "normal_range": "المعدل الطبيعي",
      "severity": "ok | attention | urgent",
      "explanation": "شرح بسيط جداً للمريض في جملة واحدة"
    }
  ],
  "warnings": ["تحذير مهم لو وُجد"],
  "doctor_questions": ["سؤال تسأله لدكتورك"],
  "advice": "نصيحة عامة قصيرة",
  "disclaimer": "هذا التحليل للتوعية فقط وليس تشخيصاً طبياً. راجع طبيبك دائماً قبل اتخاذ أي قرار صحي."
}
`;

// ==========================================
// Message Listener - يستقبل طلبات من popup.js
// ==========================================

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "checkExpiry") {
    const now = new Date();
    const expired = now > VERSION_EXPIRY;
    const daysLeft = Math.ceil((VERSION_EXPIRY - now) / (1000 * 60 * 60 * 24));
    sendResponse({ expired, daysLeft, version: APP_VERSION });
    return true;
  }

  if (request.action === "analyzeReport") {
    analyzeReport(request.text)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "analyzeImage") {
    analyzeImage(request.imageBase64, request.mimeType)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "verifyLicense") {
    verifyLicense(request.key)
      .then(result => sendResponse({ success: true, valid: result }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});

// ==========================================
// تحليل صورة مباشرة عبر Claude Vision
// ==========================================

async function analyzeImage(imageBase64, mimeType) {
  const imagePrompt = `
أنت مساعد طبي متخصص في قراءة وشرح التقارير الطبية.
مهمتك: اقرأ التقرير في الصورة وحلله بعربي بسيط جداً.

قواعد صارمة:
- اشرح بلغة بسيطة يفهمها أي شخص عادي
- لا تعطي تشخيصاً ولا دواءً أبداً
- دائماً قل "راجع دكتورك للتأكيد"
- لو الصورة مش تقرير طبي → is_medical: false
- لا توصي بأي دواء أو علاج محدد

رد بـ JSON فقط بدون أي نص إضافي:
{
  "is_medical": true,
  "overall_status": "normal | needs_attention | urgent",
  "summary": "ملخص في جملتين بسيطتين",
  "results": [
    {
      "name": "اسم الفحص أو النتيجة",
      "value": "القيمة",
      "normal_range": "المعدل الطبيعي",
      "severity": "ok | attention | urgent",
      "explanation": "شرح بسيط جداً في جملة واحدة"
    }
  ],
  "warnings": ["تحذير مهم لو وُجد"],
  "doctor_questions": ["سؤال تسأله لدكتورك"],
  "advice": "نصيحة عامة قصيرة",
  "disclaimer": "هذا التحليل للتوعية فقط وليس تشخيصاً طبياً. راجع طبيبك دائماً قبل اتخاذ أي قرار صحي."
}`;

  let response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://medical-report-ai.extension",
        "X-Title": "Medical Report AI"
      },
      body: JSON.stringify({
        model: "anthropic/claude-haiku-4-5",
        max_tokens: 1500,
        temperature: 0.3,
        messages: [{
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: { url: `data:${mimeType};base64,${imageBase64}` }
            },
            {
              type: "text",
              text: imagePrompt
            }
          ]
        }]
      })
    });
  } catch {
    throw new Error("لا يوجد اتصال بالإنترنت. تحقق من اتصالك وأعد المحاولة.");
  }

  if (response.status === 401) throw new Error("مفتاح API غير صحيح.");
  if (response.status === 429) throw new Error("تم تجاوز الحد المسموح. أعد المحاولة بعد دقيقة.");
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `خطأ في الاتصال (${response.status})`);
  }

  const data = await response.json();
  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) throw new Error("لم يصلنا رد. أعد المحاولة.");

  return parseJSON(rawText);
}

// ==========================================
// تحليل التقرير النصي عبر OpenRouter API
// ==========================================

async function analyzeReport(reportText) {
  if (!reportText || reportText.trim().length < 10) {
    throw new Error("النص قصير جداً. يرجى رفع تقرير طبي واضح.");
  }

  const prompt = MEDICAL_PROMPT.replace("{REPORT_TEXT}", reportText.trim());

  let response;
  try {
    response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://medical-report-ai.extension",
        "X-Title": "Medical Report AI"
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 1500,
        temperature: 0.3,
        messages: [{ role: "user", content: prompt }]
      })
    });
  } catch (networkErr) {
    throw new Error("لا يوجد اتصال بالإنترنت. تحقق من اتصالك وأعد المحاولة.");
  }

  if (response.status === 401) {
    throw new Error("مفتاح API غير صحيح. تحقق من إعدادات الامتداد.");
  }
  if (response.status === 429) {
    throw new Error("تم تجاوز الحد المسموح. أعد المحاولة بعد دقيقة.");
  }
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `خطأ في الاتصال بالخادم (${response.status})`);
  }

  const data = await response.json();
  const rawText = data.choices?.[0]?.message?.content;

  if (!rawText) {
    throw new Error("لم يصلنا رد من الذكاء الاصطناعي. أعد المحاولة.");
  }

  // تنظيف الـ JSON من backticks أو أي نص زيادة
  const clean = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(clean);
  } catch {
    // محاولة استخراج JSON من داخل النص
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        throw new Error("خطأ في معالجة رد الذكاء الاصطناعي. أعد المحاولة.");
      }
    } else {
      throw new Error("خطأ في معالجة رد الذكاء الاصطناعي. أعد المحاولة.");
    }
  }

  return parseJSON(rawText);
}

// ==========================================
// مساعد: تحليل JSON من رد الـ AI
// ==========================================

function parseJSON(rawText) {
  const clean = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(clean);
  } catch {
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) {
      try { parsed = JSON.parse(match[0]); }
      catch { throw new Error("خطأ في معالجة رد الذكاء الاصطناعي. أعد المحاولة."); }
    } else {
      throw new Error("خطأ في معالجة رد الذكاء الاصطناعي. أعد المحاولة.");
    }
  }

  if (typeof parsed.is_medical === "undefined") {
    throw new Error("رد غير متوقع من الذكاء الاصطناعي. أعد المحاولة.");
  }

  return parsed;
}

// ==========================================
// التحقق من License عبر Gumroad API
// ==========================================

async function verifyLicense(licenseKey) {
  if (!licenseKey || licenseKey.trim().length < 10) {
    throw new Error("مفتاح الترخيص غير صحيح.");
  }

  let response, data;
  try {
    response = await fetch("https://api.gumroad.com/v2/licenses/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        product_id: GUMROAD_PRODUCT_ID,
        license_key: licenseKey.trim(),
        increment_uses_count: "true" // يحسب كل تفعيل جديد
      })
    });
    data = await response.json();
  } catch (e) {
    throw new Error("لا يوجد اتصال بالإنترنت. تحقق من اتصالك.");
  }

  // Gumroad دائماً بيرجع 200 حتى لو فشل — نتحقق من success
  if (!data.success) {
    const msg = data.message || "";
    if (msg.includes("That license does not exist")) {
      throw new Error("هذا المفتاح غير موجود. تأكد من نسخه بشكل صحيح.");
    }
    if (msg.includes("max activations")) {
      throw new Error("تم تجاوز الحد الأقصى للأجهزة لهذا المفتاح.");
    }
    if (msg.includes("refund")) {
      throw new Error("تم إلغاء هذا الترخيص.");
    }
    throw new Error("مفتاح الترخيص غير صحيح: " + (msg || "حاول مرة أخرى"));
  }

  if (data.purchase?.refunded) {
    throw new Error("تم إلغاء هذا الترخيص.");
  }

  // منع مشاركة المفتاح — حد أقصى 2 جهاز لكل مفتاح
  const uses = data.uses || 0;
  if (uses > 2) {
    throw new Error("⚠️ هذا المفتاح تم تفعيله على عدد كبير من الأجهزة ولا يمكن استخدامه مجدداً.");
  }

  return true;
}
