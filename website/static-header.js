// Shared behaviour for static pages and permanent patch pages.
// Theme toggle, mobile menu, and EN/عربي language toggle.
// The language choice is shared with the rest of the site via
// localStorage key "arabpatch_lang" (see i18n.js). Arabic is the
// default when nothing is saved; a saved choice is respected on open
// (the inline head script sets lang/dir early to avoid a flash).
(function () {
  "use strict";

  var LANG_KEY = "arabpatch_lang";
  var lang = "ar";
  try {
    var saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "ar") lang = saved;
  } catch (_) {}

  // Exact Arabic text -> English. Keys are the precise text-node /
  // attribute strings used by about, privacy, terms, guides, 404 and
  // the worker.js /patch and /pc detail templates. Dynamic content
  // (game descriptions, install steps from data) is left as authored.
  var EN = {
    // Header / footer chrome
    "عرب باتش": "Arab Patch",
    "الرئيسية": "Home",
    "تعريبات PS5": "PS5 Arabic patches",
    "تعريبات PS4": "PS4 Arabic patches",
    "تعريبات PC": "PC Arabic patches",
    "كل التعريبات": "All Arabic patches",
    "باتشات الأداء 60FPS": "60FPS performance patches",
    "شفرات HEN": "HEN cheats",
    "دليل التركيب": "Installation guide",
    "الشات والمجتمع": "Chat & community",
    "طلب تعريب / إبلاغ عن رابط": "Request a patch / report a link",
    "من نحن": "About us",
    "دخول": "Log in",
    "القائمة": "Menu",
    "قائمة التنقل": "Navigation menu",
    "التنقل الرئيسي": "Main navigation",
    "تبديل المظهر": "Toggle theme",
    "المظهر الفاتح": "Light theme",
    "المظهر الداكن": "Dark theme",
    "إعلان": "Advertisement",
    "روابط التذييل": "Footer links",
    "سياسة الخصوصية": "Privacy policy",
    "الشروط وإخلاء المسؤولية": "Terms & disclaimer",
    "إخلاء مسؤولية: هذا الموقع يقدّم باتشات تعريب وملفات ترجمة وشفرات أداء فقط، ولا يستضيف أو يوزّع ملفات الألعاب الأصلية.":
      "Disclaimer: this site only provides Arabic localization patches, translation files, and performance cheats. It does not host or distribute original game files.",
    "تواصل واتساب": "Contact us on WhatsApp",
    "آخر تحديث: 2026-12-30": "Last updated: 2026-12-30",

    // Page titles
    "من نحن — عرب باتش": "About us — Arab Patch",
    "سياسة الخصوصية — عرب باتش": "Privacy policy — Arab Patch",
    "الشروط وإخلاء المسؤولية — عرب باتش": "Terms & disclaimer — Arab Patch",
    "طريقة تركيب باتش تعريب PS4 وPS5 وشفرات HEN | عرب باتش":
      "How to install PS4 & PS5 Arabic patches and HEN cheats | Arab Patch",
    "الصفحة غير موجودة — عرب باتش": "Page not found — Arab Patch",

    // About
    "«عرب باتش» مكتبة مجتمعية عربية تجمع باتشات تعريب ألعاب PlayStation 4 وPlayStation 5 بصيغة .pkg، وشفرات HEN، وباتشات رفع الفريمات 60FPS، مع شروحات تركيب وشات مجتمع وتعليقات لاعبين.":
      "“Arab Patch” is an Arabic community library of .pkg Arabic localization patches for PlayStation 4 and PlayStation 5 games, HEN cheats, and 60FPS performance patches, with installation guides, a community chat, and player comments.",
    "ماذا نقدم؟": "What do we offer?",
    "باتشات تعريب فقط (.pkg) لا تحتوي على اللعبة كاملة، مع رمز CUSA/PPSA ورقم التحديث والمنطقة والحجم لكل باتش.":
      "Localization patches only (.pkg) — never the full game — with the CUSA/PPSA code, update number, region, and size listed for every patch.",
    "شفرات HEN وباتشات أداء مصنفة حسب رمز اللعبة ورقم التحديث.":
      "HEN cheats and performance patches organized by game code and update number.",
    "طلب تعريب لعبة، والإبلاغ عن روابط لا تعمل، وتقييم تجربة التركيب.":
      "Request an Arabic patch for a game, report broken links, and rate your installation experience.",
    "تنبيه مهم": "Important note",
    "تأكد دائماً من مطابقة رمز اللعبة (CUSA أو PPSA) والمنطقة ورقم التحديث قبل التركيب، وخذ نسخة احتياطية من ملف الحفظ قبل تفعيل أي شفرة أو باتش أداء.":
      "Always make sure the game code (CUSA or PPSA), region, and update number match before installing, and back up your save file before enabling any cheat or performance patch.",
    "التواصل": "Contact",
    "للدعم أو طلب تعريب أو الإبلاغ عن رابط:": "For support, to request an Arabic patch, or to report a link:",
    "أو استخدم زر «طلب تعريب» في": "or use the “Request a patch” button on the",
    "الصفحة الرئيسية": "home page",

    // Privacy
    "ما الذي نجمعه؟": "What do we collect?",
    "الحساب (اختياري):": "Account (optional):",
    "عند التسجيل يُحفظ بريدك الإلكتروني واسم العرض لدى مزود قاعدة البيانات والمصادقة Supabase لتشغيل الدخول والشات والتعليقات.":
      "when you register, your email address and display name are stored with our database and authentication provider, Supabase, to power log-in, chat, and comments.",
    "المحتوى الذي تنشره:": "Content you post:",
    "رسائل الشات وتعليقات الألعاب وطلبات التعريب وبلاغات الروابط والتقييمات تظهر للمجتمع أو للإدارة حسب نوعها.":
      "chat messages, game comments, patch requests, link reports, and ratings are shown to the community or to the admins, depending on their type.",
    "المساعد الذكي:": "AI assistant:",
    "قد تُحفظ أسئلة المساعد الذكي لتحسين الموقع. لا ترسل كلمات مرور أو بيانات شخصية في الأسئلة.":
      "questions you ask the AI assistant may be stored to improve the site. Do not send passwords or personal data in your questions.",
    "إحصاءات زيارة أساسية:": "Basic visit statistics:",
    "قد تُسجل زيارات الصفحات بشكل مجمّع لفهم الاستخدام.":
      "page visits may be recorded in aggregate to understand how the site is used.",
    "التخزين المحلي:": "Local storage:",
    "يحفظ الموقع تفضيلات مثل اللغة والمظهر (داكن/فاتح) في متصفحك.":
      "the site saves preferences such as language and theme (dark/light) in your browser.",
    "الإعلانات": "Advertising",
    "يعرض الموقع إعلانات من شبكة Mondiad في الصفحات العامة، وقد تعرض الإدارة أيضاً بانراً إعلانياً داخل الموقع. قد تستخدم شبكات الإعلان ملفات تعريف ارتباط (Cookies) أو تقنيات مشابهة لقياس الإعلانات وعرضها وفق سياساتها الخاصة. لا نبيع بياناتك الشخصية.":
      "The site shows ads from the Mondiad network on its public pages, and the admins may also show an advertising banner inside the site. Ad networks may use cookies or similar technologies to measure and serve ads under their own policies. We do not sell your personal data.",
    "روابط خارجية": "External links",
    "روابط التنزيل والدعم تقود إلى خدمات خارجية لها سياسات خصوصية خاصة بها، ولسنا مسؤولين عن محتواها أو ممارساتها.":
      "Download and support links lead to external services that have their own privacy policies; we are not responsible for their content or practices.",
    "حقوقك والتواصل": "Your rights and contact",
    "لطلب حذف حسابك أو محتواك أو لأي سؤال عن الخصوصية:":
      "To request deletion of your account or content, or for any privacy question:",

    // Terms
    "طبيعة المحتوى": "Nature of the content",
    "يقدّم «عرب باتش» باتشات تعريب وملفات ترجمة وشفرات أداء فقط، ولا يستضيف أو يوزّع ملفات الألعاب الأصلية. جميع أسماء الألعاب والعلامات التجارية ملك لأصحابها.":
      "“Arab Patch” only provides Arabic localization patches, translation files, and performance cheats; it does not host or distribute original game files. All game names and trademarks belong to their respective owners.",
    "مسؤولية الاستخدام": "Your responsibility",
    "استخدم الباتشات والشفرات على مسؤوليتك الخاصة، وتأكد من مطابقة رمز CUSA/PPSA والمنطقة ورقم التحديث قبل التركيب.":
      "Use patches and cheats at your own risk, and make sure the CUSA/PPSA code, region, and update number match before installing.",
    "خذ نسخة احتياطية من ملف الحفظ قبل تفعيل الشفرات أو باتشات الأداء؛ فقد تسبب الشفرات تلف الحفظ أو عدم استقرار اللعبة.":
      "Back up your save file before enabling cheats or performance patches; cheats can corrupt saves or make the game unstable.",
    "لا نضمن عمل كل باتش على كل إصدار نظام أو تحديث لعبة.":
      "We do not guarantee that every patch works on every firmware or game update.",
    "قواعد المجتمع": "Community rules",
    "يُمنع في الشات والتعليقات: الإساءة، والروابط الضارة، ونشر بيانات شخصية للآخرين، وطلب أو توزيع ملفات ألعاب أصلية. للإدارة حذف المحتوى المخالف وحظر الحسابات المسيئة.":
      "The following are prohibited in chat and comments: abuse, harmful links, posting other people's personal data, and requesting or distributing original game files. The admins may delete violating content and ban abusive accounts.",
    "الإعلانات والروابط الخارجية": "Advertising and external links",
    "قد يعرض الموقع إعلانات من شبكات خارجية مثل Mondiad، وتقود روابط التنزيل إلى خدمات خارجية. تحقق من مطابقة رمز اللعبة ورقم التحديث وحجم الملف قبل تشغيله.":
      "The site may show ads from external networks such as Mondiad, and download links lead to external services. Verify the game code, update number, and file size before running any file.",
    "للإبلاغ عن رابط أو محتوى مخالف:": "To report a link or violating content:",

    // Guides
    "دليل التركيب الكامل": "Complete installation guide",
    "الرسوم التالية توضيحية مبسّطة وليست لقطات شاشة من الجهاز. تختلف التفاصيل حسب إصدار النظام وأداة التثبيت، فاتبع دائماً ما يناسب جهازك.":
      "The illustrations below are simplified diagrams, not screenshots from a console. Details vary by firmware and installer tool, so always follow what suits your device.",
    "قبل أن تبدأ (كل المنصات)": "Before you start (all platforms)",
    "قبل أن تبدأ": "Before you start",
    "طابق الرمز": "Match the code",
    "المنطقة والتحديث": "Region & update",
    "كما في صفحة الباتش": "As on the patch page",
    "انسخ الحفظ": "Back up your save",
    "نسخة احتياطية": "A backup copy",
    "قارن الحجم": "Compare the size",
    "بعد التنزيل": "After downloading",
    "رسم توضيحي مبسّط — ليس لقطة شاشة من الجهاز.": "Simplified illustration — not a screenshot from a console.",
    "طابق رمز اللعبة CUSA/PPSA والمنطقة ورقم تحديث اللعبة مع صفحة الباتش تماماً.":
      "Match the game code (CUSA/PPSA), region, and game update number exactly with the patch page.",
    "خذ نسخة احتياطية من ملف الحفظ قبل أي تعديل.": "Back up your save file before making any change.",
    "قارن حجم الملف بعد التنزيل بالحجم المذكور في صفحة الباتش.":
      "Compare the downloaded file size with the size listed on the patch page.",
    "تركيب باتش تعريب على PS4": "Installing an Arabic patch on PS4",
    "تركيب باتش PS4": "Installing a PS4 patch",
    "اللعبة والتحديث": "Game & update",
    "المطابقان للرمز": "Matching the code",
    "ملف PKG": "PKG file",
    "على USB بصيغة exFAT": "On an exFAT USB drive",
    "التثبيت": "Install",
    "التشغيل": "Launch",
    "افتح اللعبة وجرّب": "Open the game and try it",
    "تأكد من تثبيت اللعبة الأساسية والتحديث المطابق تماماً لرمز CUSA المذكور في صفحة الباتش.":
      "Make sure the base game and the update matching the CUSA code on the patch page are installed.",
    "حمّل ملف الباتش بصيغة .pkg وقارن حجمه بالحجم المذكور في صفحة الباتش.":
      "Download the .pkg patch file and compare its size with the size listed on the patch page.",
    "انسخ ملف الباتش إلى جذر فلاش USB مهيأ بنظام exFAT.":
      "Copy the patch file to the root of an exFAT-formatted USB drive.",
    "افتح GoldHEN / Package Installer على جهاز PS4 وثبّت الباتش.":
      "Open GoldHEN / Package Installer on your PS4 and install the patch.",
    "شغّل اللعبة واستمتع بالتعريب. إن واجهت أي مشكلة، أبلغ عنها في قسم التعليقات.":
      "Launch the game and enjoy it in Arabic. If you run into any problem, report it in the comments section.",
    "تركيب باتش تعريب على PS5": "Installing an Arabic patch on PS5",
    "تركيب باتش PS5": "Installing a PS5 patch",
    "طابق PPSA": "Match the PPSA",
    "ورقم التحديث": "And the update number",
    "قبل التعديل": "Before modifying",
    "من صفحة الباتش": "From the patch page",
    "طريقة متوافقة": "A compatible method",
    "مع إصدار نظامك": "With your firmware",
    "طابق رمز PPSA ورقم تحديث اللعبة مع صفحة الباتش، وخذ نسخة احتياطية من ملف الحفظ، ثم ثبّت ملف .pkg بالطريقة المتوافقة مع إصدار نظام جهازك وأداة التثبيت التي تستخدمها. تختلف الخطوات حسب إصدار النظام، فلا تستخدم طريقة مخصصة لإصدار مختلف.":
      "Match the PPSA code and game update number with the patch page, back up your save file, then install the .pkg file using the method compatible with your console's firmware and the installer tool you use. Steps vary by firmware, so do not use a method meant for a different version.",
    "تفعيل شفرات HEN": "Enabling HEN cheats",
    "نسخة الحفظ": "Save backup",
    "أولاً": "First",
    "شفرة واحدة": "One cheat",
    "في كل مرة": "At a time",
    "جرّب": "Test it",
    "ثم أكمل بحذر": "Then continue carefully",
    "احفظ نسخة احتياطية من ملف الحفظ أولاً، وطابق رمز CUSA/PPSA ورقم التحديث تماماً من":
      "Back up your save file first, and match the CUSA/PPSA code and update number exactly from the",
    "صفحة الشفرات": "cheats page",
    "، ثم فعّل الشفرة من الأداة المتوافقة مع جهازك. فعّل شفرة واحدة في كل مرة حتى تعرف سبب أي مشكلة.":
      ", then enable the cheat from the tool compatible with your console. Enable one cheat at a time so you can tell what caused any problem.",
    "باتشات رفع الفريمات FPS": "FPS unlock patches",
    "باتشات رفع الفريمات": "FPS unlock patches",
    "اختر الباتش": "Choose the patch",
    "المطابق لـ AppVer": "Matching the AppVer",
    "قبل التفعيل": "Before enabling",
    "فعّل الأداة": "Enable the tool",
    "اختبر": "Test",
    "الأداء والثبات": "Performance & stability",
    "من": "From the",
    "صفحة رفع الفريمات": "FPS patches page",
    "اختر الباتش المطابق لرمز اللعبة ورقم التحديث (AppVer)، وفعّله عبر GoldHEN أو Itemzflow حسب ما يدعمه جهازك، بعد نسخ ملف الحفظ احتياطياً.":
      ", choose the patch that matches the game code and update number (AppVer), and enable it via GoldHEN or Itemzflow, whichever your console supports, after backing up your save file.",
    "النسخ الاحتياطي وإلغاء التثبيت": "Backup & uninstalling",
    "إلى مكان آمن": "To a safe place",
    "احذف الباتش": "Delete the patch",
    "بياناته فقط": "Its data only",
    "أعد التحديث": "Reinstall the update",
    "الرسمي المتوافق": "The compatible official one",
    "حافظ": "Keep",
    "على اللعبة والحفظ": "The game & your save",
    "قبل أي تعديل انسخ ملف الحفظ إلى مكان آمن. لإلغاء باتش، احذف بيانات الباتش/التحديث من إعدادات الجهاز بالطريقة الخاصة بمنصتك ثم أعد تثبيت التحديث الرسمي المتوافق إن لزم، ولا تحذف اللعبة الأساسية أو ملف الحفظ إلا بعد التأكد من النسخة الاحتياطية.":
      "Before any change, copy your save file to a safe place. To remove a patch, delete the patch/update data from the console settings using your platform's method, then reinstall the compatible official update if needed. Do not delete the base game or your save file until you have confirmed your backup.",
    "حل المشكلات الشائعة": "Troubleshooting common problems",
    "لم يظهر التعريب: تحقق من CUSA/PPSA والمنطقة ورقم التحديث، وأن الباتش ثُبّت بعد تحديث اللعبة المطابق.":
      "The Arabic text does not appear: check the CUSA/PPSA, region, and update number, and that the patch was installed after the matching game update.",
    "اللعبة لا تعمل بعد الشفرة/باتش FPS: عطّلهما مؤقتاً، واستعد نسخة الحفظ الاحتياطية إن لزم.":
      "The game does not run after a cheat/FPS patch: disable them temporarily and restore your save backup if needed.",
    "حجم الملف مختلف عن المذكور: أعد التنزيل من رابط صفحة الباتش.":
      "The file size differs from the listed size: download it again from the patch page link.",
    "بقيت المشكلة: أبلغ عن الرابط من صفحة الباتش مع ذكر رقم التحديث وإصدار النظام.":
      "Still stuck: report the link from the patch page, mentioning the update number and your firmware version.",
    "رسم توضيحي: قبل أن تبدأ": "Illustration: before you start",
    "رسم توضيحي: تركيب باتش PS4": "Illustration: installing a PS4 patch",
    "رسم توضيحي: تركيب باتش PS5": "Illustration: installing a PS5 patch",
    "رسم توضيحي: تفعيل شفرات HEN": "Illustration: enabling HEN cheats",
    "رسم توضيحي: باتشات رفع الفريمات": "Illustration: FPS unlock patches",
    "رسم توضيحي: النسخ الاحتياطي وإلغاء التثبيت": "Illustration: backup & uninstalling",

    // 404
    "404 — الصفحة غير موجودة": "404 — Page not found",
    "الرابط الذي فتحته غير موجود أو نُقل. جرّب البحث من الصفحة الرئيسية أو تصفح الأقسام:":
      "The link you opened does not exist or has moved. Try searching from the home page or browse the sections:",
    "باتشات التعريب": "Arabic patches",

    // Worker /patch detail template (UI chrome; game data stays as authored)
    "المنصة": "Platform",
    "رمز اللعبة CUSA/PPSA": "Game code (CUSA/PPSA)",
    "المنطقة": "Region",
    "تحديث اللعبة المطلوب": "Required game update",
    "إصدار الباتش": "Patch version",
    "حجم الملف": "File size",
    "الحالة": "Status",
    "قيد التطوير": "In development",
    "مكتمل": "Complete",
    "نسبة الإنجاز": "Completion",
    "تمييز هذه النسخة": "Edition / variant",
    "المترجم / المصدر": "Translator / source",
    "اسم الملف": "File name",
    "إصدار النظام / HEN المطلوب": "Required firmware / HEN",
    "آخر تحديث": "Last updated",
    "آخر فحص للرابط": "Link last checked",
    "ترجمة + دبلجة": "Subtitles + dubbing",
    "الثلاثية كاملة": "Full trilogy",
    "الجزء الأول فقط": "Part one only",
    "⚠️ تأكد من مطابقة رمز اللعبة والمنطقة ورقم تحديث اللعبة قبل التركيب، وخذ نسخة احتياطية من ملف الحفظ.":
      "⚠️ Make sure the game code, region, and game update number match before installing, and back up your save file.",
    "بيانات التوافق والتنزيل": "Compatibility & download details",
    "روابط التنزيل": "Download links",
    "رابط التنزيل غير متاح حالياً. أبلغ عن ذلك من الصفحة الرئيسية.":
      "The download link is not available right now. Please report this from the home page.",
    "قصة اللعبة": "Game story",
    "لقطات شاشة": "Screenshots",
    "خطوات التركيب": "Installation steps",
    "ملاحظات": "Notes",
    "شفرات HEN لهذه اللعبة": "HEN cheats for this game",

    // Worker /pc detail template (UI chrome; game data stays as authored)
    "الاسم بالعربية": "Arabic title",
    "متوافق مع إصدار اللعبة": "Compatible game version",
    "إصدار التعريب": "Patch version",
    "متجر النسخة": "Store / edition",
    "حجم ملف التعريب": "Patch file size",
    "مرات تحميل التعريب": "Patch downloads",
    "آخر تحديث للتعريب": "Patch last updated",
    "آخر تحديث للتعريب:": "Patch last updated:",
    "مجموع النصوص المعرّبة": "Total translated strings",
    "مجموع الكلمات": "Total words",
    "مجموع النصوص": "total strings",
    "مجموع النصوص ·": "total strings ·",
    "تنزيل باتش التعريب": "Download the Arabic patch",
    "⬇ تنزيل باتش التعريب": "⬇ Download the Arabic patch",
    "ألعاب الكمبيوتر": "PC games",
    "التعريب متاح": "Arabic patch available",
    "⚠️ هذا باتش تعريب يُركّب على نسختك الأصلية من اللعبة، وليس اللعبة الكاملة. تأكد من توافق إصدار اللعبة ومتجر النسخة قبل التركيب، وخذ نسخة احتياطية من ملفات اللعبة.":
      "⚠️ This is an Arabic localization patch that installs over your original copy of the game — it is not the full game. Check that your game version and store edition are compatible before installing, and back up your game files.",
    "تنزيل التعريب": "Download the Arabic patch",
    "ملف": "File",
    "تقدر تحمّل ملفات التركيب اليدوي الآن، وخطوات التركيب والإزالة تحت.":
      "You can download the manual installation files now; the installation and removal steps are below.",
    "رابط تنزيل باتش التعريب غير متاح حالياً. تابع هذه الصفحة، وسيُضاف الرابط هنا داخل عرب باتش عند توفره.":
      "The Arabic patch download link is not available yet. Keep an eye on this page — the link will be added here on Arab Patch once it is ready.",
    "صور التعريب داخل اللعبة": "In-game screenshots of the Arabic patch",
    "وش يشمل التعريب؟": "What does the patch include?",
    "طريقة التركيب": "How to install",
    "وين ألقى مجلد اللعبة؟": "Where do I find the game folder?",
    "إذا نسختك من Steam: من مكتبتك اضغط بزر الفأرة الأيمن على اسم اللعبة، اختر «إدارة» (Manage) ثم «استعراض الملفات المحلية» (Browse local files)، والمجلد اللي يفتح هو مجلد اللعبة المقصود في الخطوات.":
      "If your copy is from Steam: in your library, right-click the game name, choose “Manage”, then “Browse local files” — the folder that opens is the game folder meant in the steps.",
    "طريقة الإزالة": "How to uninstall",
    "وش آخر التحديثات للتعريب": "Latest patch updates",
    "دعم عرب باتش": "Support Arab Patch",
    "التعريبات مجانية للجميع، وإذا عجبك التعريب وحبيت تدعم المشروع فدعمك يسعدنا ويساعدنا نكمل.":
      "The Arabic patches are free for everyone. If you liked this patch and would like to support the project, your support means a lot and helps us keep going.",
    "تعريبات PC أخرى": "More PC Arabic patches",
    "كل تعريبات PC": "All PC Arabic patches"
  };

  // Patterns for worker detail pages where a game title is embedded.
  var PATTERNS = [
    [/^تحميل باتش تعريب (.+) (PS4|PS5) \((.*)\) — عرب باتش$/, "Download the $1 Arabic patch for $2 ($3) — Arab Patch"],
    [/^تحميل باتش تعريب (.+) PC بالعربية — عرب باتش$/, "Download the $1 Arabic patch for PC — Arab Patch"],
    [/^تعريب (.+) — (PS4|PS5|PC)$/, "$1 — Arabic patch ($2)"],
    [/^تعريبات (PS4|PS5) أخرى$/, "More $1 Arabic patches"],
    [/^تعريب (.+) (PS4|PS5|PC)$/, "$1 Arabic patch ($2)"],
    [/^غلاف لعبة (.+)$/, "Cover art for $1"],
    [/^غلاف تعريب (.+)$/, "Arabic patch cover art for $1"],
    [/^تعريب (.+) داخل اللعبة$/, "$1 Arabic patch in-game"],
    [/^(.+) — لقطة شاشة (\d+)$/, "$1 — screenshot $2"],
    [/^باتش (.+)$/, "Patch $1"],
    [/^(.+) — ([\d,]+) نص$/, "$1 — $2 strings"]
  ];

  function translate(s) {
    if (Object.prototype.hasOwnProperty.call(EN, s)) return EN[s];
    for (var i = 0; i < PATTERNS.length; i++) {
      if (PATTERNS[i][0].test(s)) return s.replace(PATTERNS[i][0], PATTERNS[i][1]);
    }
    return null;
  }

  var textNodes = []; // {node, ar}
  var attrNodes = []; // {el, attr, ar}
  var originalTitle = document.title;

  function collect() {
    if (!document.body) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest("script, style, .mondiad-banner-wrap, [data-mndbanid], #lang-toggle-btn")) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue && node.nodeValue.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      }
    });
    var n;
    while ((n = walker.nextNode())) textNodes.push({ node: n, ar: n.nodeValue });
    document.querySelectorAll("[aria-label], [alt], [title], [placeholder]").forEach(function (el) {
      if (el.id === "lang-toggle-btn" || el.id === "theme-toggle-btn") return;
      ["aria-label", "alt", "title", "placeholder"].forEach(function (attr) {
        var v = el.getAttribute(attr);
        if (v && v.trim()) attrNodes.push({ el: el, attr: attr, ar: v });
      });
    });
  }

  function themeButton() {
    var btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    var dark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.textContent = dark ? "☀️" : "🌙";
    btn.setAttribute(
      "aria-label",
      lang === "en"
        ? dark ? "Light theme" : "Dark theme"
        : dark ? "المظهر الفاتح" : "المظهر الداكن"
    );
  }

  function langButton() {
    var btn = document.getElementById("lang-toggle-btn");
    if (!btn) return;
    btn.textContent = lang === "en" ? "عربي" : "EN";
    btn.setAttribute("aria-label", lang === "en" ? "التبديل إلى العربية" : "Switch to English");
    btn.setAttribute("lang", lang === "en" ? "ar" : "en");
  }

  function applyLang(next, save) {
    lang = next === "en" ? "en" : "ar";
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    if (save) {
      try { localStorage.setItem(LANG_KEY, lang); } catch (_) {}
    }
    textNodes.forEach(function (item) {
      if (lang === "ar") { item.node.nodeValue = item.ar; return; }
      var trimmed = item.ar.trim();
      var en = translate(trimmed);
      if (en === null) { item.node.nodeValue = item.ar; return; }
      var lead = item.ar.match(/^\s*/)[0];
      var tail = item.ar.match(/\s*$/)[0];
      item.node.nodeValue = lead + en + tail;
    });
    attrNodes.forEach(function (item) {
      if (lang === "ar") { item.el.setAttribute(item.attr, item.ar); return; }
      var en = translate(item.ar.trim());
      if (en !== null) item.el.setAttribute(item.attr, en);
    });
    if (lang === "ar") {
      document.title = originalTitle;
    } else {
      var t = translate(originalTitle.trim());
      if (t !== null) document.title = t;
    }
    themeButton();
    langButton();
  }

  function ensureLangButton() {
    if (document.getElementById("lang-toggle-btn")) return;
    var actions = document.querySelector(".header-actions");
    if (!actions) return;
    var btn = document.createElement("button");
    btn.id = "lang-toggle-btn";
    btn.className = "btn btn-outline btn-sm";
    btn.type = "button";
    btn.style.minWidth = "44px";
    btn.style.minHeight = "44px";
    var theme = document.getElementById("theme-toggle-btn");
    if (theme && theme.parentNode === actions) {
      actions.insertBefore(btn, theme.nextSibling);
    } else {
      actions.insertBefore(btn, actions.firstChild);
    }
    btn.dataset.staticLangWired = "1";
    btn.addEventListener("click", function () {
      applyLang(lang === "ar" ? "en" : "ar", true);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    collect();
    ensureLangButton();
    // If the page already ships a language button, wire it the same way.
    var existing = document.getElementById("lang-toggle-btn");
    if (existing && !existing.dataset.staticLangWired) {
      existing.dataset.staticLangWired = "1";
      existing.style.minWidth = "44px";
      existing.style.minHeight = "44px";
      existing.addEventListener("click", function () {
        applyLang(lang === "ar" ? "en" : "ar", true);
      });
    }
    applyLang(lang, false);
    var btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("arabpatch_theme", next); } catch (_) {}
      themeButton();
    });
    document.querySelectorAll(".static-menu").forEach(function (menu) {
      menu.addEventListener("click", function (event) {
        if (event.target.closest("a")) menu.removeAttribute("open");
      });
    });
    document.addEventListener("click", function (event) {
      document.querySelectorAll(".static-menu[open]").forEach(function (menu) {
        if (!menu.contains(event.target)) menu.removeAttribute("open");
      });
    });
  });
})();
