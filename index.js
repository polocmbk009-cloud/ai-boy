import TelegramBot from 'node-telegram-bot-api';

const token = process.env.TELEGRAM_BOT_TOKEN || '8355729117:AAF6GVZ1jjfXauG4R7FRlLNEd2Co1Hlj35s';
const bot = new TelegramBot(token, { polling: true });

// =====================
// MA'LUMOTLAR BAZASI
// =====================


bot.onText(/\/start/, (msg) => {
  console.log(`Yangi foydalanuvchi: ${msg.from.first_name} | ID: ${msg.from.id} | Jami: ${subscribers.size} ta`);
  // ... qolgan kod
});

const CATEGORIES = {
  google_sheets: { id: 'google_sheets', name: '📊 Google Sheets', emoji: '📊', description: 'Google Sheets, Excel, ma\'lumotlar tahlili ishlari' },
  backend: { id: 'backend', name: '💻 Backend Code', emoji: '💻', description: 'Python, Node.js, PHP, Java, API, server ishlari' },
  bot: { id: 'bot', name: '🤖 Bot Ishlari', emoji: '🤖', description: 'Telegram bot, Discord bot, avtomatlashtirish ishlari' },
};

let jobs = [
  { id: 1, category: 'google_sheets', title: 'Google Sheets avtomatlashtirish', description: 'Oylik hisobotlarni avtomatik chiqaradigan Google Sheets script kerak. Apps Script biluvchi odam kerak.', budget: '50-100$', contact: '@client_user1', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
  { id: 2, category: 'backend', title: 'REST API yaratish - Node.js', description: 'E-commerce uchun to\'liq REST API kerak. JWT auth, MongoDB, Express.js.', budget: '200-400$', contact: '@client_user2', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
  { id: 3, category: 'bot', title: 'Telegram savdo boti', description: 'Online do\'kon uchun Telegram bot kerak. To\'lov, katalog, admin panel bilan.', budget: '150-300$', contact: '@client_user3', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
  { id: 4, category: 'google_sheets', title: 'Excel → Google Sheets migratsiya', description: '50+ Excel faylni Google Sheets ga ko\'chirish va formullari tuzatish.', budget: '80-120$', contact: '@client_user4', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
  { id: 5, category: 'backend', title: 'Python Django loyiha', description: 'Mehmonxona bron qilish tizimi. Django + PostgreSQL + Redis.', budget: '500-800$', contact: '@client_user5', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
  { id: 6, category: 'bot', title: 'Discord moderatsiya boti', description: 'Server moderatsiyasi uchun Discord bot. Auto-ban, ogohlantirish, statistika.', budget: '100-200$', contact: '@client_user6', date: new Date().toLocaleDateString('uz-UZ'), views: 0, postedBy: null },
];
let nextJobId = 7;

// Freelancerlar profillari: { userId: { name, skills, portfolio, rating, ratingCount, reviews: [] } }
const freelancers = {};

// Foydalanuvchi holatlari
const userStates = {};

// Obunachiler + ularning filtrlari
// subscribers: Map<chatId, { categories: Set, minBudget: number }>
const subscribers = new Map();

// Saqlab qo'yilgan ishlar: Map<userId, Set<jobId>>
const savedJobs = new Map();

// Admin ID lar
const ADMIN_IDS = [7565092121];

// =====================
// YORDAMCHI FUNKSIYALAR
// =====================

function isAdmin(userId) { return ADMIN_IDS.includes(userId); }
function getJobsByCategory(catId) { return jobs.filter(j => j.category === catId); }
function getJobById(id) { return jobs.find(j => j.id === parseInt(id)); }

function escapeMarkdown(text) {
  if (!text) return '';
  return String(text).replace(/([_*[\]()~`>#+\-=|{}.!])/g, '\\$1');
}

function parseBudgetMin(budgetStr) {
  const match = budgetStr.match(/(\d+)/);
  return match ? parseInt(match[1]) : 0;
}

function formatJob(job, index) {
  const cat = CATEGORIES[job.category];
  const stars = getJobRatingDisplay(job.id);
  return (
    `${cat.emoji} *#${index + 1} — ${escapeMarkdown(job.title)}*\n` +
    `💰 Byudjet: \`${escapeMarkdown(job.budget)}\`\n` +
    `📅 Sana: ${escapeMarkdown(job.date)}\n` +
    `👁 Ko'rishlar: ${job.views}\n` +
    (stars ? `${stars}\n` : '') +
    `📝 ${escapeMarkdown(job.description)}\n` +
    `📞 Bog'lanish: ${escapeMarkdown(job.contact)}`
  );
}

function getJobRatingDisplay(jobId) { return ''; }

function getFreelancerRating(userId) {
  const f = freelancers[userId];
  if (!f || f.ratingCount === 0) return '⭐ Reyting yo\'q';
  const avg = (f.rating / f.ratingCount).toFixed(1);
  const stars = '⭐'.repeat(Math.round(avg));
  return `${stars} ${avg}/5 (${f.ratingCount} ta baholash)`;
}

function getStats() {
  const total = jobs.length;
  const byCat = Object.keys(CATEGORIES).map(catId => {
    const count = getJobsByCategory(catId).length;
    const cat = CATEGORIES[catId];
    return `${cat.emoji} ${cat.name}: ${count} ta`;
  });
  const totalFreelancers = Object.keys(freelancers).length;
  const totalSubscribers = subscribers.size;
  return { total, byCat, totalFreelancers, totalSubscribers };
}

async function broadcastNewJob(job) {
  const cat = CATEGORIES[job.category];
  const text =
    `🔔 *Yangi ish joylandi\\!*\n\n` +
    `${cat.emoji} *${escapeMarkdown(job.title)}*\n` +
    `📂 Kategoriya: ${escapeMarkdown(cat.name)}\n` +
    `💰 Byudjet: \`${escapeMarkdown(job.budget)}\`\n` +
    `📝 ${escapeMarkdown(job.description)}\n` +
    `📞 Bog'lanish: ${escapeMarkdown(job.contact)}\n` +
    `📅 ${escapeMarkdown(job.date)}`;

  const keyboard = {
    reply_markup: {
      inline_keyboard: [
        [{ text: '👁 Ko\'proq ko\'rish', callback_data: `cat_${job.category}` }],
        [{ text: '🔖 Saqlash', callback_data: `save_${job.id}` }],
      ],
    },
  };

  const budgetMin = parseBudgetMin(job.budget);

  for (const [chatId, prefs] of subscribers.entries()) {
    // Filter: kategoriya va byudjet
    const catOk = prefs.categories.size === 0 || prefs.categories.has(job.category);
    const budgetOk = budgetMin >= (prefs.minBudget || 0);
    if (!catOk || !budgetOk) continue;

    try {
      await bot.sendMessage(chatId, text, { parse_mode: 'MarkdownV2', ...keyboard });
    } catch (err) {
      if (err.response?.body?.error_code === 403) subscribers.delete(chatId);
    }
  }
}

// =====================
// KLAVIATURALAR
// =====================

function mainMenuKeyboard() {
  return {
    reply_markup: {
      keyboard: [
        ['🔍 Ish Qidirish', '📋 Barcha Ishlar'],
        ['🔖 Saqlangan Ishlar', '🔔 Bildirishnoma Sozlash'],
        ['👤 Mening Profilim', '📊 Statistika'],
        ['➕ Ish Joylash', 'ℹ️ Yordam'],
      ],
      resize_keyboard: true,
    },
  };
}

function categoriesKeyboard(prefix = 'cat') {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: '📊 Google Sheets', callback_data: `${prefix}_google_sheets` }],
        [{ text: '💻 Backend Code', callback_data: `${prefix}_backend` }],
        [{ text: '🤖 Bot Ishlari', callback_data: `${prefix}_bot` }],
        [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
      ],
    },
  };
}

function jobListKeyboard(categoryId, jobList, userId) {
  const saved = savedJobs.get(userId) || new Set();
  const buttons = jobList.map((job, i) => [{
    text: `${saved.has(job.id) ? '🔖' : ''} ${i + 1}. ${job.title.substring(0, 28)}...`,
    callback_data: `job_${job.id}`
  }]);
  buttons.push([{ text: '🔙 Orqaga', callback_data: 'back_to_categories' }]);
  return { reply_markup: { inline_keyboard: buttons } };
}

function jobDetailKeyboard(jobId, userId) {
  const job = getJobById(jobId);
  const saved = savedJobs.get(userId) || new Set();
  const isSaved = saved.has(jobId);
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: isSaved ? '🗑 Saqlangandan o\'chirish' : '🔖 Saqlash', callback_data: `save_${jobId}` },
          { text: '📤 Ulashish', callback_data: `share_${jobId}` },
        ],
        [{ text: '🔙 Ro\'yxatga qaytish', callback_data: `back_to_list_${job?.category}` }],
        [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
      ],
    },
  };
}

// =====================
// /start KOMANDASI
// =====================

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const firstName = msg.from.first_name || 'Foydalanuvchi';

  if (!subscribers.has(chatId)) {
    subscribers.set(chatId, { categories: new Set(), minBudget: 0 });
  }

  const welcomeText =
    `👋 Salom, *${escapeMarkdown(firstName)}*\\!\n\n` +
    `🚀 *IT Freelance Jobs Bot*ga xush kelibsiz\\!\n\n` +
    `Bu bot orqali siz:\n` +
    `📊 Google Sheets, 💻 Backend, 🤖 Bot ishlari topa olasiz\n` +
    `🔖 Ishlarni saqlab qo'ya olasiz\n` +
    `👤 Freelancer profil yaratishingiz mumkin\n` +
    `🔔 Yangi ishlar haqida bildirishnoma olasiz\n\n` +
    `Quyidagi menyudan tanlang 👇`;

  bot.sendMessage(chatId, welcomeText, { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() });
});

// =====================
// MATN XABARLARI
// =====================

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  const userId = msg.from.id;
  const state = userStates[chatId];

  if (!text) return;

  if (!subscribers.has(chatId)) {
    subscribers.set(chatId, { categories: new Set(), minBudget: 0 });
  }

  // Holatga ko'ra yo'naltirish
  if (state?.step) {
    if (state.flow === 'post_job') { await handleJobPosting(msg, state, chatId, userId); return; }
    if (state.flow === 'profile') { await handleProfileSetup(msg, state, chatId, userId); return; }
    if (state.flow === 'search') { await handleSearch(msg, state, chatId, userId); return; }
    if (state.flow === 'filter') { await handleFilterSetup(msg, state, chatId, userId); return; }
  }

  switch (text) {
    case '🔍 Ish Qidirish':
      userStates[chatId] = { flow: 'search', step: 'keyword' };
      bot.sendMessage(chatId, '🔍 *Kalit so\'z kiriting:*\n\n_Masalan: Python, bot, Excel, API_\n\nYoki /skip bosib kategoriyadan qidiring', {
        parse_mode: 'MarkdownV2',
        reply_markup: { inline_keyboard: [[{ text: '📂 Kategoriyadan qidirish', callback_data: 'skip_search' }]] }
      });
      break;

    case '📋 Barcha Ishlar': {
      if (jobs.length === 0) { bot.sendMessage(chatId, '😔 Hozircha ishlar yo\'q.', mainMenuKeyboard()); return; }
      let txt = `📋 *Barcha mavjud ishlar \\(${jobs.length} ta\\):*\n\n`;
      const saved = savedJobs.get(userId) || new Set();
      jobs.slice(0, 10).forEach((job, i) => {
        const cat = CATEGORIES[job.category];
        txt += `${i + 1}\\. ${cat.emoji}${saved.has(job.id) ? '🔖' : ''} *${escapeMarkdown(job.title)}* \\- \`${escapeMarkdown(job.budget)}\`\n`;
      });
      if (jobs.length > 10) txt += `\n_\\.\\.\\. va yana ${jobs.length - 10} ta ish_`;
      const allJobsKeyboard = {
        reply_markup: {
          inline_keyboard: jobs.slice(0, 10).map((job, i) => [
            { text: `${i + 1}. ${job.title.substring(0, 35)}`, callback_data: `job_${job.id}` }
          ]),
        },
      };
      bot.sendMessage(chatId, txt, { parse_mode: 'MarkdownV2', ...allJobsKeyboard });
      break;
    }

    case '🔖 Saqlangan Ishlar': {
      const saved = savedJobs.get(userId) || new Set();
      if (saved.size === 0) {
        bot.sendMessage(chatId, '📭 Siz hali hech qanday ish saqlamagansiz.\n\nIsh ko\'rib, 🔖 Saqlash tugmasini bosing!', mainMenuKeyboard());
        return;
      }
      const savedList = [...saved].map(id => getJobById(id)).filter(Boolean);
      let txt = `🔖 *Saqlangan ishlar \\(${savedList.length} ta\\):*\n\n`;
      savedList.forEach((job, i) => {
        const cat = CATEGORIES[job.category];
        txt += `${i + 1}\\. ${cat.emoji} *${escapeMarkdown(job.title)}* \\- \`${escapeMarkdown(job.budget)}\`\n`;
      });
      const savedKeyboard = {
        reply_markup: {
          inline_keyboard: [
            ...savedList.map((job, i) => [{ text: `${i + 1}. ${job.title.substring(0, 35)}`, callback_data: `job_${job.id}` }]),
            [{ text: '🗑 Hammasini tozalash', callback_data: 'clear_saved' }],
          ],
        },
      };
      bot.sendMessage(chatId, txt, { parse_mode: 'MarkdownV2', ...savedKeyboard });
      break;
    }

    case '🔔 Bildirishnoma Sozlash': {
      const prefs = subscribers.get(chatId);
      const catNames = [...prefs.categories].map(c => CATEGORIES[c]?.name).join(', ') || 'Hammasi';
      const txt =
        `🔔 *Bildirishnoma Sozlamalari*\n\n` +
        `📂 Kategoriya: *${escapeMarkdown(catNames)}*\n` +
        `💰 Minimal byudjet: *${prefs.minBudget}\\$*\n\n` +
        `O'zgartirish uchun tanlang:`;
      bot.sendMessage(chatId, txt, {
        parse_mode: 'MarkdownV2',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📂 Kategoriya tanlash', callback_data: 'filter_category' }],
            [{ text: '💰 Minimal byudjet belgilash', callback_data: 'filter_budget' }],
            [{ text: '🔕 Barcha bildirishnomalar', callback_data: 'notif_all' }],
            [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
          ],
        },
      });
      break;
    }

    case '👤 Mening Profilim': {
      const f = freelancers[userId];
      if (!f) {
        bot.sendMessage(chatId,
          `👤 *Freelancer Profil*\n\nSizda hali profil yo'q\\.\n\nProfil yaratib, o'z ko'nikmalaringizni namoyish qiling\\!`,
          {
            parse_mode: 'MarkdownV2',
            reply_markup: {
              inline_keyboard: [
                [{ text: '✏️ Profil Yaratish', callback_data: 'create_profile' }],
                [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
              ],
            },
          }
        );
      } else {
        const rating = getFreelancerRating(userId);
        const txt =
          `👤 *${escapeMarkdown(f.name)}*\n\n` +
          `💼 Ko'nikmalar: ${escapeMarkdown(f.skills)}\n` +
          `🔗 Portfolio: ${f.portfolio ? escapeMarkdown(f.portfolio) : 'Yo\'q'}\n` +
          `${escapeMarkdown(rating)}\n` +
          (f.reviews.length > 0 ? `\n📝 *So'nggi izohlar:*\n` + f.reviews.slice(-3).map(r => `• ${escapeMarkdown(r)}`).join('\n') : '');
        bot.sendMessage(chatId, txt, {
          parse_mode: 'MarkdownV2',
          reply_markup: {
            inline_keyboard: [
              [{ text: '✏️ Profilni Tahrirlash', callback_data: 'edit_profile' }],
              [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
            ],
          },
        });
      }
      break;
    }

    case '📊 Statistika': {
      const stats = getStats();
      let statText = `📊 *Bot Statistikasi*\n\n`;
      statText += `📌 Jami ishlar: *${stats.total} ta*\n`;
      statText += `👥 Freelancerlar: *${stats.totalFreelancers} ta*\n`;
      statText += `🔔 Obunachiler: *${stats.totalSubscribers} ta*\n\n`;
      statText += `*Kategoriyalar bo'yicha:*\n`;
      stats.byCat.forEach(line => { statText += `• ${escapeMarkdown(line)}\n`; });
      bot.sendMessage(chatId, statText, { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() });
      break;
    }

    case '➕ Ish Joylash':
      if (!isAdmin(userId)) {
        bot.sendMessage(chatId,
          `🔒 *Ish joylash faqat admin uchun\\!*\n\nAgar ish joylamoqchi bo'lsangiz, admin bilan bog'laning:\n📞 @Shokirov\\_1e`,
          { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() }
        );
        return;
      }
      userStates[chatId] = { flow: 'post_job', step: 'category' };
      bot.sendMessage(chatId, '📂 *Qaysi kategoriyaga ish joylamoqchisiz?*', {
        parse_mode: 'MarkdownV2',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📊 Google Sheets', callback_data: 'post_cat_google_sheets' }],
            [{ text: '💻 Backend Code', callback_data: 'post_cat_backend' }],
            [{ text: '🤖 Bot Ishlari', callback_data: 'post_cat_bot' }],
            [{ text: '❌ Bekor qilish', callback_data: 'cancel_post' }],
          ],
        },
      });
      break;

    case 'ℹ️ Yordam':
      bot.sendMessage(chatId,
        `ℹ️ *Yordam*\n\n` +
        `🔍 *Ish Qidirish* — kalit so'z yoki kategoriya bo'yicha\n` +
        `📋 *Barcha Ishlar* — barcha mavjud ishlar ro'yxati\n` +
        `🔖 *Saqlangan Ishlar* — saqlab qo'yilgan ishlaringiz\n` +
        `🔔 *Bildirishnoma* — yangi ishlar filtri\n` +
        `👤 *Mening Profilim* — freelancer profil\n` +
        `📊 *Statistika* — bot haqida ma'lumot\n` +
        `➕ *Ish Joylash* — yangi buyurtma \\(admin\\)\n\n` +
        `📞 *Muammo bo'lsa:* @Shokirov\\_1e ga yozing`,
        { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() }
      );
      break;

    case '/admin':
      if (isAdmin(userId)) {
        const stats = getStats();
        bot.sendMessage(chatId,
          `👑 *Admin Panel*\n\nJami ishlar: ${stats.total} ta\nObunachiler: ${stats.totalSubscribers} ta\nFreelancerlar: ${stats.totalFreelancers} ta`,
          {
            parse_mode: 'MarkdownV2',
            reply_markup: {
              inline_keyboard: [
                [{ text: '🗑 Barcha ishlarni tozalash', callback_data: 'admin_clear_all' }],
                [{ text: '📢 Hammaga xabar yuborish', callback_data: 'admin_broadcast' }],
                [{ text: '📊 Batafsil statistika', callback_data: 'admin_stats' }],
                [{ text: '📋 Ishlar ro\'yxati (boshqarish)', callback_data: 'admin_jobs' }],
              ],
            },
          }
        );
      } else {
        bot.sendMessage(chatId, '❌ Siz admin emassiz.');
      }
      break;

    default:
      if (text.startsWith('/')) return;
      bot.sendMessage(chatId, '❓ Iltimos, menyudan tanlang.', mainMenuKeyboard());
  }
});

// =====================
// ISH QIDIRISH
// =====================

async function handleSearch(msg, state, chatId, userId) {
  const text = msg.text;
  if (text === '/skip' || text === '📂 Kategoriyadan qidirish') {
    delete userStates[chatId];
    bot.sendMessage(chatId, '📂 *Kategoriyani tanlang:*', { parse_mode: 'MarkdownV2', ...categoriesKeyboard() });
    return;
  }

  delete userStates[chatId];
  const keyword = text.toLowerCase();
  const results = jobs.filter(j =>
    j.title.toLowerCase().includes(keyword) ||
    j.description.toLowerCase().includes(keyword) ||
    j.budget.toLowerCase().includes(keyword)
  );

  if (results.length === 0) {
    bot.sendMessage(chatId,
      `🔍 "*${escapeMarkdown(text)}"* bo'yicha hech narsa topilmadi\\.\n\nBoshqa kalit so'z yoki kategoriyadan qidiring\\!`,
      {
        parse_mode: 'MarkdownV2',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📂 Kategoriyadan qidirish', callback_data: 'back_to_categories' }],
            [{ text: '🏠 Asosiy Menyu', callback_data: 'main_menu' }],
          ],
        },
      }
    );
    return;
  }

  let txt = `🔍 *"${escapeMarkdown(text)}"* bo'yicha ${results.length} ta natija:\n\n`;
  results.slice(0, 10).forEach((job, i) => {
    const cat = CATEGORIES[job.category];
    txt += `${i + 1}\\. ${cat.emoji} *${escapeMarkdown(job.title)}* \\- \`${escapeMarkdown(job.budget)}\`\n`;
  });

  const keyboard = {
    reply_markup: {
      inline_keyboard: results.slice(0, 10).map((job, i) => [
        { text: `${i + 1}. ${job.title.substring(0, 35)}`, callback_data: `job_${job.id}` }
      ]),
    },
  };
  bot.sendMessage(chatId, txt, { parse_mode: 'MarkdownV2', ...keyboard });
}

// =====================
// BILDIRISHNOMA FILTRI
// =====================

async function handleFilterSetup(msg, state, chatId, userId) {
  const text = msg.text;
  if (state.step === 'budget') {
    const num = parseInt(text);
    if (isNaN(num) || num < 0) {
      bot.sendMessage(chatId, '⚠️ Iltimos, raqam kiriting (masalan: 100). 0 kiritsa — cheklovsiz.');
      return;
    }
    const prefs = subscribers.get(chatId) || { categories: new Set(), minBudget: 0 };
    prefs.minBudget = num;
    subscribers.set(chatId, prefs);
    delete userStates[chatId];
    bot.sendMessage(chatId,
      `✅ Minimal byudjet *${num}\\$* ga o'rnatildi\\!\n\nEndi siz faqat ${num}\\$+ ishlar uchun bildirishnoma olasiz\\.`,
      { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() }
    );
  }
}

// =====================
// PROFIL YARATISH/TAHRIRLASH
// =====================

async function handleProfileSetup(msg, state, chatId, userId) {
  const text = msg.text;

  if (text === '❌ Bekor qilish') {
    delete userStates[chatId];
    bot.sendMessage(chatId, '❌ Bekor qilindi.', mainMenuKeyboard());
    return;
  }

  switch (state.step) {
    case 'name':
      if (text.length < 2) { bot.sendMessage(chatId, '⚠️ Ism kamida 2 ta harf bo\'lsin.'); return; }
      userStates[chatId] = { ...state, name: text, step: 'skills' };
      bot.sendMessage(chatId, '💼 *Ko\'nikmalaringizni kiriting:*\n\n_Masalan: Python, Node.js, Telegram bot, Google Sheets_', { parse_mode: 'MarkdownV2' });
      break;

    case 'skills':
      if (text.length < 3) { bot.sendMessage(chatId, '⚠️ Ko\'nikmalar kamida 3 ta harf.'); return; }
      userStates[chatId] = { ...state, skills: text, step: 'portfolio' };
      bot.sendMessage(chatId, '🔗 *Portfolio/GitHub linki kiriting:*\n\n_Agar yo\'q bo\'lsa — /skip_', { parse_mode: 'MarkdownV2' });
      break;

    case 'portfolio': {
      const portfolio = (text === '/skip') ? null : text;
      const existing = freelancers[userId] || { rating: 0, ratingCount: 0, reviews: [] };
      freelancers[userId] = {
        ...existing,
        name: state.name,
        skills: state.skills,
        portfolio,
        userId,
      };
      delete userStates[chatId];
      bot.sendMessage(chatId,
        `✅ *Profil muvaffaqiyatli saqlandi\\!*\n\n` +
        `👤 Ism: *${escapeMarkdown(state.name)}*\n` +
        `💼 Ko'nikmalar: ${escapeMarkdown(state.skills)}\n` +
        `🔗 Portfolio: ${portfolio ? escapeMarkdown(portfolio) : 'Yo\'q'}`,
        { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() }
      );
      break;
    }
  }
}

// =====================
// ISH JOYLASH JARAYONI
// =====================

async function handleJobPosting(msg, state, chatId, userId) {
  const text = msg.text;

  if (text === '❌ Bekor qilish' || text === '/cancel') {
    delete userStates[chatId];
    bot.sendMessage(chatId, '❌ Bekor qilindi.', mainMenuKeyboard());
    return;
  }

  switch (state.step) {
    case 'title':
      if (text.length < 5) { bot.sendMessage(chatId, '⚠️ Sarlavha kamida 5 ta harf bo\'lishi kerak. Qaytadan kiriting:'); return; }
      userStates[chatId] = { ...state, title: text, step: 'description' };
      bot.sendMessage(chatId, '📝 *Ish tavsifini kiriting* \\(batafsil yozing\\):', { parse_mode: 'MarkdownV2' });
      break;

    case 'description':
      if (text.length < 10) { bot.sendMessage(chatId, '⚠️ Tavsif kamida 10 ta harf bo\'lishi kerak. Qaytadan kiriting:'); return; }
      userStates[chatId] = { ...state, description: text, step: 'budget' };
      bot.sendMessage(chatId, '💰 *Byudjetni kiriting* \\(masalan: 100\\-200\\$\\):', { parse_mode: 'MarkdownV2' });
      break;

    case 'budget':
      userStates[chatId] = { ...state, budget: text, step: 'contact' };
      bot.sendMessage(chatId, '📞 *Bog\'lanish ma\'lumotingizni kiriting* \\(masalan: @username\\):', { parse_mode: 'MarkdownV2' });
      break;

    case 'contact': {
      const newJob = {
        id: nextJobId++,
        category: state.category,
        title: state.title,
        description: state.description,
        budget: state.budget,
        contact: text,
        date: new Date().toLocaleDateString('uz-UZ'),
        views: 0,
        postedBy: userId,
      };
      jobs.push(newJob);
      delete userStates[chatId];

      const cat = CATEGORIES[newJob.category];
      bot.sendMessage(chatId,
        `✅ *Ish muvaffaqiyatli joylandi\\!*\n\n` +
        `${cat.emoji} Kategoriya: *${escapeMarkdown(cat.name)}*\n` +
        `📌 Sarlavha: *${escapeMarkdown(newJob.title)}*\n` +
        `💰 Byudjet: \`${escapeMarkdown(newJob.budget)}\`\n` +
        `📞 Aloqa: ${escapeMarkdown(newJob.contact)}\n\n` +
        `🆔 Ish ID: \`#${newJob.id}\`\n\n` +
        `📢 Filtrlangan obunachilarga xabar yuborilmoqda\\.\\.\\.`,
        { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() }
      );
      broadcastNewJob(newJob);
      break;
    }
  }
}

// =====================
// CALLBACK QUERY
// =====================

bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;
  const data = query.data;
  const userId = query.from.id;

  bot.answerCallbackQuery(query.id);

  // Kategoriya ro'yxati
  if (data.startsWith('cat_')) {
    const categoryId = data.replace('cat_', '');
    const cat = CATEGORIES[categoryId];
    const jobList = getJobsByCategory(categoryId);

    if (jobList.length === 0) {
      bot.editMessageText(
        `${cat.emoji} *${escapeMarkdown(cat.name)}*\n\n😔 Bu kategoriyada hozircha ishlar yo'q\\.`,
        {
          chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
          reply_markup: { inline_keyboard: [[{ text: '🔙 Orqaga', callback_data: 'back_to_categories' }]] },
        }
      );
      return;
    }

    const saved = savedJobs.get(userId) || new Set();
    let text = `${cat.emoji} *${escapeMarkdown(cat.name)}* — ${jobList.length} ta ish\n\n`;
    jobList.forEach((job, i) => {
      text += `${i + 1}\\. ${saved.has(job.id) ? '🔖' : ''}💰 ${escapeMarkdown(job.budget)} — ${escapeMarkdown(job.title)}\n`;
    });

    bot.editMessageText(text, {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      ...jobListKeyboard(categoryId, jobList, userId),
    });
  }

  // Ish batafsil
  else if (data.startsWith('job_')) {
    const jobId = parseInt(data.replace('job_', ''));
    const job = getJobById(jobId);
    if (!job) { bot.sendMessage(chatId, '❌ Ish topilmadi.'); return; }
    job.views++;
    const index = jobs.findIndex(j => j.id === jobId);
    bot.editMessageText(formatJob(job, index), {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      ...jobDetailKeyboard(jobId, userId),
    });
  }

  // Ish saqlash/o'chirish
  else if (data.startsWith('save_')) {
    const jobId = parseInt(data.replace('save_', ''));
    const job = getJobById(jobId);
    if (!job) { bot.answerCallbackQuery(query.id, { text: '❌ Ish topilmadi.' }); return; }

    if (!savedJobs.has(userId)) savedJobs.set(userId, new Set());
    const saved = savedJobs.get(userId);

    if (saved.has(jobId)) {
      saved.delete(jobId);
      bot.answerCallbackQuery(query.id, { text: '🗑 Saqlangandan o\'chirildi.' });
    } else {
      saved.add(jobId);
      bot.answerCallbackQuery(query.id, { text: '🔖 Saqlandi!' });
    }

    // Xabarni yangilash
    try {
      const index = jobs.findIndex(j => j.id === jobId);
      bot.editMessageReplyMarkup(jobDetailKeyboard(jobId, userId).reply_markup, {
        chat_id: chatId, message_id: messageId
      });
    } catch (e) {}
  }

  // Saqlangan ishlarni tozalash
  else if (data === 'clear_saved') {
    savedJobs.set(userId, new Set());
    bot.editMessageText('🗑 Barcha saqlangan ishlar o\'chirildi.', {
      chat_id: chatId, message_id: messageId,
    });
  }

  // Ulashish
  else if (data.startsWith('share_')) {
    const jobId = parseInt(data.replace('share_', ''));
    const job = getJobById(jobId);
    if (!job) return;
    const cat = CATEGORIES[job.category];
    const shareText =
      `${cat.emoji} *${job.title}*\n` +
      `💰 ${job.budget}\n` +
      `📝 ${job.description}\n` +
      `📞 ${job.contact}`;
    bot.sendMessage(chatId, `📤 *Ushbu ish matnini ulashing:*\n\n${shareText}`, { parse_mode: 'MarkdownV2' });
  }

  // Profil yaratish
  else if (data === 'create_profile' || data === 'edit_profile') {
    userStates[chatId] = { flow: 'profile', step: 'name' };
    bot.editMessageText('👤 *Profil Yaratish*\n\n📝 Ismingizni kiriting:', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
    });
  }

  // Bildirishnoma — kategoriya filtri
  else if (data === 'filter_category') {
    bot.editMessageText('📂 *Qaysi kategoriyalar uchun xabar olmoqchisiz?*\n\n_Hammasi uchun — "Hammasini tanlash" tugmasini bosing_', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      reply_markup: {
        inline_keyboard: [
          [{ text: '📊 Google Sheets', callback_data: 'toggle_cat_google_sheets' }],
          [{ text: '💻 Backend Code', callback_data: 'toggle_cat_backend' }],
          [{ text: '🤖 Bot Ishlari', callback_data: 'toggle_cat_bot' }],
          [{ text: '🌐 Hammasini tanlash', callback_data: 'notif_all' }],
          [{ text: '✅ Saqlash', callback_data: 'save_filter' }],
        ],
      },
    });
  }

  // Kategoriya toggle
  else if (data.startsWith('toggle_cat_')) {
    const catId = data.replace('toggle_cat_', '');
    const prefs = subscribers.get(chatId) || { categories: new Set(), minBudget: 0 };
    if (prefs.categories.has(catId)) prefs.categories.delete(catId);
    else prefs.categories.add(catId);
    subscribers.set(chatId, prefs);
    const selected = [...prefs.categories].map(c => CATEGORIES[c]?.name).join(', ') || 'Hali tanlanmagan';
    bot.answerCallbackQuery(query.id, { text: `✅ Tanlangan: ${selected}` });
  }

  // Hammasini tanlash
  else if (data === 'notif_all') {
    const prefs = subscribers.get(chatId) || { categories: new Set(), minBudget: 0 };
    prefs.categories.clear();
    subscribers.set(chatId, prefs);
    bot.editMessageText('✅ Barcha kategoriyalar uchun bildirishnoma yoqildi\\.', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
    });
    bot.sendMessage(chatId, '🏠 Asosiy menyu:', mainMenuKeyboard());
  }

  // Filter saqlash
  else if (data === 'save_filter') {
    const prefs = subscribers.get(chatId) || { categories: new Set(), minBudget: 0 };
    const selected = prefs.categories.size === 0 ? 'Hammasi' : [...prefs.categories].map(c => CATEGORIES[c]?.name).join(', ');
    bot.editMessageText(`✅ Sozlamalar saqlandi\\!\n\n📂 ${escapeMarkdown(selected)}`, {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
    });
    bot.sendMessage(chatId, '🏠 Asosiy menyu:', mainMenuKeyboard());
  }

  // Byudjet filtr
  else if (data === 'filter_budget') {
    userStates[chatId] = { flow: 'filter', step: 'budget' };
    bot.editMessageText('💰 *Minimal byudjet kiriting \\(dollar\\):*\n\n_Masalan: 100 — faqat 100\\$+ ishlar uchun xabar olasiz_\n_0 — cheklovsiz_', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
    });
  }

  // Qidiruvni o'tkazib yuborish
  else if (data === 'skip_search') {
    delete userStates[chatId];
    bot.editMessageText('📂 *Kategoriyani tanlang:*', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      ...categoriesKeyboard(),
    });
  }

  // Ro'yxatga qaytish
  else if (data.startsWith('back_to_list_')) {
    const categoryId = data.replace('back_to_list_', '');
    const cat = CATEGORIES[categoryId];
    const jobList = getJobsByCategory(categoryId);
    const saved = savedJobs.get(userId) || new Set();
    let text = `${cat.emoji} *${escapeMarkdown(cat.name)}* — ${jobList.length} ta ish\n\n`;
    jobList.forEach((job, i) => {
      text += `${i + 1}\\. ${saved.has(job.id) ? '🔖' : ''}💰 ${escapeMarkdown(job.budget)} — ${escapeMarkdown(job.title)}\n`;
    });
    bot.editMessageText(text, {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      ...jobListKeyboard(categoryId, jobList, userId),
    });
  }

  // Kategoriyalarga qaytish
  else if (data === 'back_to_categories') {
    bot.editMessageText('📂 *Kategoriyani tanlang:*', {
      chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
      ...categoriesKeyboard(),
    });
  }

  // Asosiy menyu
  else if (data === 'main_menu') {
    bot.deleteMessage(chatId, messageId).catch(() => {});
    bot.sendMessage(chatId, '🏠 *Asosiy menyu:*', { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() });
  }

  // Ish joylash — kategoriya
  else if (data.startsWith('post_cat_')) {
    const categoryId = data.replace('post_cat_', '');
    const cat = CATEGORIES[categoryId];
    userStates[chatId] = { flow: 'post_job', step: 'title', category: categoryId };
    bot.editMessageText(
      `${cat.emoji} *${escapeMarkdown(cat.name)}* tanlandi\\!\n\n📌 *Ish sarlavhasini kiriting:*`,
      {
        chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2',
        reply_markup: { inline_keyboard: [[{ text: '❌ Bekor qilish', callback_data: 'cancel_post' }]] },
      }
    );
  }

  // Bekor qilish
  else if (data === 'cancel_post') {
    delete userStates[chatId];
    bot.editMessageText('❌ Bekor qilindi\\.', { chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2' });
    bot.sendMessage(chatId, '🏠 Asosiy menyu:', mainMenuKeyboard());
  }

  // Admin — tozalash
  else if (data === 'admin_clear_all') {
    if (!isAdmin(userId)) return;
    jobs = [];
    nextJobId = 1;
    bot.editMessageText('✅ Barcha ishlar tozalandi\\.', { chat_id: chatId, message_id: messageId, parse_mode: 'MarkdownV2' });
  }

  // Admin — broadcast
  else if (data === 'admin_broadcast') {
    if (!isAdmin(userId)) return;
    userStates[chatId] = { flow: 'admin_broadcast', step: 'message' };
    bot.sendMessage(chatId, '📢 *Hammaga yuboriladigan xabarni kiriting:*', { parse_mode: 'MarkdownV2' });
  }

  // Admin — ishlar ro'yxati
  else if (data === 'admin_jobs') {
    if (!isAdmin(userId)) return;
    if (jobs.length === 0) { bot.sendMessage(chatId, 'Ishlar yo\'q.'); return; }
    const buttons = jobs.map(job => [
      { text: `🗑 #${job.id} ${job.title.substring(0, 25)}`, callback_data: `admin_del_${job.id}` }
    ]);
    buttons.push([{ text: '🔙 Admin Panel', callback_data: 'main_menu' }]);
    bot.sendMessage(chatId, `📋 *Ishlar ro'yxati \\(o'chirish uchun bosing\\):*`, {
      parse_mode: 'MarkdownV2',
      reply_markup: { inline_keyboard: buttons },
    });
  }

  // Admin — ish o'chirish
  else if (data.startsWith('admin_del_')) {
    if (!isAdmin(userId)) return;
    const jobId = parseInt(data.replace('admin_del_', ''));
    const before = jobs.length;
    jobs = jobs.filter(j => j.id !== jobId);
    if (jobs.length < before) {
      bot.answerCallbackQuery(query.id, { text: `✅ Ish #${jobId} o'chirildi.` });
    }
  }

  // Admin — statistika
  else if (data === 'admin_stats') {
    if (!isAdmin(userId)) return;
    const stats = getStats();
    let txt = `📊 *Batafsil Statistika*\n\nJami ishlar: *${stats.total}*\nObunachiler: *${stats.totalSubscribers}*\nFreelancerlar: *${stats.totalFreelancers}*\n\n`;
    stats.byCat.forEach(l => { txt += `• ${escapeMarkdown(l)}\n`; });
    bot.sendMessage(chatId, txt, { parse_mode: 'MarkdownV2' });
  }
});

// Admin broadcast xabari
bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const state = userStates[chatId];
  if (state?.flow === 'admin_broadcast' && isAdmin(userId) && msg.text) {
    delete userStates[chatId];
    let count = 0;
    for (const [subChatId] of subscribers.entries()) {
      try {
        await bot.sendMessage(subChatId, `📢 *Admin xabari:*\n\n${escapeMarkdown(msg.text)}`, { parse_mode: 'MarkdownV2' });
        count++;
      } catch (e) {
        if (e.response?.body?.error_code === 403) subscribers.delete(subChatId);
      }
    }
    bot.sendMessage(chatId, `✅ Xabar ${count} ta foydalanuvchiga yuborildi\\.`, { parse_mode: 'MarkdownV2', ...mainMenuKeyboard() });
  }
}, { priority: 1 });

// =====================
// ERROR HANDLING
// =====================

bot.on('polling_error', (error) => { console.error('Polling xatosi:', error.message); });
process.on('uncaughtException', (err) => { console.error('Kutilmagan xato:', err); });

console.log('🤖 IT Jobs Bot ishga tushdi! (Kengaytirilgan versiya)');
console.log('✅ Yangi xususiyatlar: Qidirish, Saqlash, Profil, Filtr, Admin broadcast');
