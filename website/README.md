# عرب باتش PS4 — دليل التشغيل والاستضافة المجانية (0 ريال/شهر)

موقع ثابت (Vanilla HTML + CSS + JS) مع خلفية **Supabase** المجانية لتسجيل الحسابات والشات الفوري وتعليقات الألعاب.

---

## 1. إنشاء مشروع Supabase مجاني (3 دقائق)
1. ادخل إلى [supabase.com](https://supabase.com/) وأنشئ حساباً مجانياً ثم مشروعاً جديداً (**New Project**).
2. افتح **SQL Editor** من القائمة الجانبية → الصق محتوى ملف [`supabase_schema.sql`](./supabase_schema.sql) كاملاً → اضغط **Run**.
   - سينشئ الجداول الثلاثة (`profiles` و`chat_messages` و`game_comments`) مع سياسات الأمان **RLS** ويفعّل **Realtime** تلقائياً.
3. افتح **Project Settings → API** وانسخ:
   - **Project URL**
   - **anon public key**

---

## 2. ربط المفاتيح في `config.js`
افتح ملف [`config.js`](./config.js) وألصق القيمتين:
```js
SUPABASE_URL: "https://YOUR-PROJECT.supabase.co",
SUPABASE_ANON_KEY: "YOUR_ANON_PUBLIC_KEY",
```
*(يمكنك أيضاً تعديل اسم الموقع وروابط الدعم والتواصل وإخفاء/إظهار الإعلانات من نفس الملف.)*

---

## 3. منح نفسك صلاحية المشرف (Admin)
1. افتح الموقع وسجّل حساباً جديداً ببريدك الإلكتروني.
2. داخل Supabase → **SQL Editor** نفّذ الأمر التالي بعد استبدال بريدك:
```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'your-email@example.com');
```
بعدها ستظهر لك شارة **مشرف** وزر **حذف** على أي رسالة في الشات أو أي تعليق.

---

## 4. إضافة لعبة / باتش جديد
افتح [`games.json`](./games.json) وأضف كائناً جديداً بنفس الحقول:
- `id`: معرّف فريد بالإنجليزية (يُستخدم لربط تعليقات اللعبة).
- `title`, `platform`, `cusa`, `region`, `game_version`, `patch_version`, `file_size`, `sha256`.
- `status`: `"completed"` أو `"wip"`.
- `progress`: رقم من `0` إلى `100`.
- `cover` و`screenshots`: مسارات الصور داخل مجلد `images/`.
- `description_ar` / `description_en`، `install_steps_ar` / `install_steps_en`، `notes_ar` / `notes_en`.
- `download_url`: رابط تحميل ملف `.pkg` الخاص بالباتش فقط.
- `support_url`: رابط الدعم الاختياري.

---

## 5. الرفع المجاني على الإنترنت

### الخيار الأول: GitHub Pages
1. أنشئ مستودعاً جديداً (Repository) على GitHub وارفع إليه جميع ملفات مجلد `website/`.
2. اذهب إلى **Settings → Pages → Build and deployment**.
3. اختر **Branch: `main`** والمجلد **`/ (root)`** ثم **Save**.
4. خلال دقيقة سيعمل موقعك على رابط مجاني دائم.

### الخيار الثاني: Cloudflare Pages
1. ادخل إلى [dash.cloudflare.com](https://dash.cloudflare.com/) → **Workers & Pages → Create → Pages**.
2. اربط مستودع GitHub (أو ارفع مجلد `website/` مباشرة عبر **Direct Upload**).
3. لا توجد أوامر بناء (اترك **Build command** فارغاً و**Output directory** على `/`).
4. اضغط **Deploy**.

---

## ملاحظات أمان
- لا تضع أبداً مفتاح `service_role` داخل ملفات الموقع! استخدم فقط `anon public key`.
- جميع نصوص الشات والتعليقات تُعرض عبر `textContent` للحماية من XSS.
- لتجربة الموقع محلياً (بسبب تحميل `games.json` عبر `fetch`)، شغّل خادماً محلياً بسيطاً:
  ```powershell
  python -m http.server 8080 --directory "d:\CUSA05350-patch\website"
  ```
  ثم افتح `http://localhost:8080`.
