# عرب باتش — ArabPatch

موقع باتشات تعريب ألعاب PS4 وPS5 وشفرات HEN وباتشات رفع الفريمات.
الموقع الحي: https://ps4-arabic.05350-patch.workers.dev/

## البنية
- `website/` — ملفات الموقع الثابتة (HTML/CSS/JS + بيانات JSON + Supabase schema/migrations)
- `worker.js` — Cloudflare Worker (API المساعد الذكي، صفحات باتش دائمة `/patch/...`، sitemap ديناميكي)
- `wrangler.jsonc` — إعدادات النشر (Worker `ps4-arabic` + assets من `website/`)
- `duplicates-report.md` — تقرير البطاقات المكررة/المتشابهة (دون حذف أي سجل)

## النشر
Cloudflare Workers مع Static Assets. الأسرار (مثل `SUPABASE_SERVICE_ROLE_KEY`)
تُضبط في Cloudflare Secrets فقط ولا توجد في هذا المستودع.
مفتاح Supabase الموجود في `website/config.js` هو مفتاح anon/publishable عام
يظهر أصلاً في الموقع الحي، وحمايته تعتمد على RLS.

## ملاحظات
- ملف `website/images/logo.jpg` ثنائي ولم يُرفع عبر أداة snapshot النصية؛
  النسخة الأصلية محفوظة في مشروع الموقع وعلى الموقع الحي، وأُضيف
  `website/images/logo.svg` كبديل نصي قابل للرفع والحفظ في المستودع.
- ملفات `website/*.sql` محفوظة في المشروع والمستودع، لكنها مستبعدة من
  أصول النشر العام ويحجبها الـ Worker بـ 404.
