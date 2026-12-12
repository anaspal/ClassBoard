# ربط بـ Ai — الإعداد (مرة واحدة)

الزر موجود في السبورة: **المزيد ← ربط بـ Ai**، وفيه طريقتان:

## 1) لصق أوامر (يعمل فوراً، بدون إعداد)
1. اضغط "نسخ تعليمات لـ Claude" وألصقها في محادثة مع Claude ثم اكتب طلبك (مثلاً: ارسم مثلثاً قائماً واشرح فيثاغورس).
2. انسخ ردّه (كتلة JSON) والصقه في الصندوق ثم "تنفيذ على السبورة". (Ctrl+Z يتراجع عن الدفعة كلها.)

## 2) ربط مباشر بكود (يحتاج الإعداد التالي مرة واحدة)
1. **قاعدة البيانات:** افتح Supabase ← SQL Editor ← الصق محتوى `supabase/schema.sql` كاملاً ← Run (آمن لإعادة التشغيل).
2. **نشر الموصّل:**
   ```
   supabase login
   supabase link --project-ref rqascypipptityulzmli
   supabase functions deploy classboard-mcp --no-verify-jwt
   ```
   (مفتاح service_role يُحقن تلقائياً داخل الدالة ولا يظهر في الموقع.)
3. **في Claude:** الإعدادات ← الموصّلات ← إضافة موصّل مخصص، الرابط:
   `https://rqascypipptityulzmli.supabase.co/functions/v1/classboard-mcp`
   (تأكد أن خطتك تدعم الموصّلات المخصصة.)
4. **الاستخدام:** سجّل دخول Google في ClassBoard ← المزيد ← ربط بـ Ai ← تشغيل الربط ← أرسل لـ Claude:
   `الكود K7M2QX9P — ارسم مثلثاً قائماً واكتب تحته نظرية فيثاغورس مع مثال`

## الأمان
- كود عشوائي من 8 رموز، ينتهي بعد ساعتين أو عند "إيقاف الربط"، ويعمل على السبورة المفتوحة فقط.
- الأدوات محصورة بالكتابة والرسم والصفحات؛ "مسح" يطال الصفحة الحالية فقط ويمكن التراجع عنه، ولا يوجد حذف لحساب أو لسبورات أخرى.
- الصفوف محمية بـ RLS: لا يقرأ الأوامر إلا صاحب الجلسة.

---

# مساعد Ai (لوحة الدردشة الجانبية)

لوحة على الجانب الأيسر باسم **مساعد Ai** (تحت/فوق تبويب الصفحات): تكتب طلبك فينفّذ الرسم والكتابة مباشرة، ويمكنك إرفاق أو لصق صورة مسألة، وخيار "يرى السبورة الحالية".

## الإعداد (مرة واحدة)
1. **مفتاح Gemini المجاني:** https://aistudio.google.com/apikey ← Create API key.
2. **نشر الدالة:** Supabase ← Edge Functions ← Deploy a new function ← Via Editor ← الاسم `classboard-ai` ← الصق `supabase/functions/classboard-ai/index.ts` كاملاً ← Deploy. ثم Settings وأطفئ **Verify JWT with legacy secret** واحفظ.
3. **المفتاح كسرّ:** Edge Functions ← **Secrets** ← Add new secret: الاسم `GEMINI_API_KEY` والقيمة مفتاحك.
4. **ارفع الملفات المحدّثة** (`board.html`, `sw.js`) إلى GitHub Pages.

## تبديل المزوّد (اختياري، بدون تعديل الكود)
- نموذج Gemini آخر: Secret باسم `GEMINI_MODEL`.
- Llama عبر Groq أو أي مزوّد متوافق مع OpenAI: `AI_PROVIDER=openai` و`AI_BASE_URL` و`AI_API_KEY` و`AI_MODEL`.
- حد الطلبات بالساعة لكل مستخدم: `AI_HOURLY_LIMIT` (الافتراضي 40).

الدالة تتحقق من تسجيل الدخول، فلا يستطيع أحد غيرك استخدام مفتاحك.

## ربط Ai للطالب (بدون حساب Google)
لتشغيل "ربط بـ Ai" المباشر عند الطالب فعّل في Supabase: Authentication ← Sign In / Providers ← **Allow anonymous sign-ins**.
بدونه يبقى خيار "لصق أوامر" متاحاً للطالب ويعمل بدون أي حساب.
