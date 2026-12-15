# محادثة ابن فارس — /chat/

واجهة المحادثة الرسمية لـ «ابن فارس» منشورة ضمن مستودع `qmsweb/IbnFaris` على المسار `https://ibnfaris.com/chat/`.

## البنية

- `index.html` — صفحة المحادثة (واجهة مطابقة لصفحة ابن فارس في روافد).
- `assets/css` — تنسيقات الهوية (`ibn-faris.css`) وإعدادات المحادثة.
- `assets/js` — منطق المحادثة (`ibn-faris.js`) وتسجيل الدخول عبر Google (`rawafid-auth.js`) وإعدادات الخدمة (`ibn-faris-config.js`).
- `fonts` — خطوط ثمنية (Thmanyah Sans/Serif).
- `sw.js` — تخزين مؤقت للشعار والخطوط.

كل المسارات داخل الصفحة نسبية حتى تعمل تحت `/chat/`.

## الخدمات الخلفية

- المحادثة: دالة Supabase `ibn-faris-chat` في المشروع `veydmfljebzqwrolvuhe`.
- المصادقة: Supabase Auth بمزوّد Google فقط (لا بريد/كلمة مرور).
- يجب أن يكون الأصل `https://ibnfaris.com` مضافًا في:
  - `ALLOWED_ORIGINS` داخل دالة `ibn-faris-chat`.
  - قائمة Redirect URLs في إعدادات Supabase Auth.

## الصفحات المستقلة

- `/chat/` — المحادثة (القائمة الجانبية).
- `/chat/settings/` — الإعدادات.
- `/chat/settings/account/` — إعدادات الحساب.
- `/chat/settings/voucher/` — القسائم.
- `/chat/settings/subscription/` — الاشتراك والباقات.
- `/chat/skills/` — المهارات.

كل صفحة ملف HTML مستقل ولها عنوان URL خاص بها، وتشترك في التنسيقات
(`ibn-faris-pages.css` و`ibn-faris-settings.css`) والسكربت `ibn-faris-pages.js`.
