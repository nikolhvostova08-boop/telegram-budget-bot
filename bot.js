const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs').promises;
const path = require('path');

// Замените YOUR_BOT_TOKEN на токен вашего бота
const token = '8222145234:AAG_sAuhKnQNhs65ZPL1i05vt8ffW9QZ2Uw';
const bot = new TelegramBot(token, { polling: true });

// Файл для хранения данных
const DATA_FILE = path.join(__dirname, 'budget_data.json');

// Разрешенные пользователи (замените на ваши Telegram ID)
const ALLOWED_USERS = [6533341867, 817055777]; // Замените на реальные ID

// Загрузка данных
async function loadData() {
  try {
    const data = await fs.readFile(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    return {
      balance: null,
      transactions: []
    };
  }
}

// Сохранение данных
async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

// Форматирование суммы
function formatCurrency(value) {
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

// Форматирование даты
function formatDate(date) {
  return new Date(date).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Проверка доступа
function isAuthorized(userId) {
  return ALLOWED_USERS.includes(userId);
}

// Команда /start
bot.onText(/\/start/, async (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = await loadData();
  
  if (data.balance === null) {
    bot.sendMessage(msg.chat.id, 
      '👋 Добро пожаловать в Семейный Бюджет!\n\n' +
      'Установите начальный баланс командой:\n' +
      '/setbalance 1000.50\n\n' +
      'Доступные команды:\n' +
      '/balance - показать текущий баланс\n' +
      '/income 500.00 Зарплата - добавить доход\n' +
      '/expense 50.75 Продукты - добавить расход\n' +
      '/history - показать историю\n' +
      '/reset - сбросить все данные'
    );
  } else {
    bot.sendMessage(msg.chat.id, 
      '👋 С возвращением!\n\n' +
      `💰 Текущий баланс: ${formatCurrency(data.balance)} €\n\n` +
      'Доступные команды:\n' +
      '/balance - показать баланс\n' +
      '/income 500.00 Зарплата - добавить доход\n' +
      '/expense 50.75 Продукты - добавить расход\n' +
      '/history - показать историю\n' +
      '/reset - сбросить все данные'
    );
  }
});

// Установка начального баланса
bot.onText(/\/setbalance (.+)/, async (msg, match) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const amount = parseFloat(match[1]);
  
  if (isNaN(amount)) {
    bot.sendMessage(msg.chat.id, '❌ Некорректная сумма. Используйте: /setbalance 1000.50');
    return;
  }

  const data = await loadData();
  data.balance = amount;
  data.transactions = [];
  await saveData(data);

  bot.sendMessage(msg.chat.id, `✅ Начальный баланс установлен: ${formatCurrency(amount)} €`);
  
  // Уведомление второго пользователя
  const otherUser = ALLOWED_USERS.find(id => id !== userId);
  if (otherUser) {
    bot.sendMessage(otherUser, 
      `🔔 ${msg.from.first_name} установил(а) начальный баланс: ${formatCurrency(amount)} €`
    );
  }
});

// Показать баланс
bot.onText(/\/balance/, async (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = await loadData();
  
  if (data.balance === null) {
    bot.sendMessage(msg.chat.id, '⚠️ Сначала установите баланс: /setbalance 1000.00');
    return;
  }

  const emoji = data.balance >= 0 ? '💰' : '⚠️';
  const sign = data.balance >= 0 ? '+' : '';
  
  bot.sendMessage(msg.chat.id, 
    `${emoji} Текущий баланс:\n${sign}${formatCurrency(data.balance)} €`
  );
});

// Добавить доход
bot.onText(/\/income (.+)/, async (msg, match) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = await loadData();
  
  if (data.balance === null) {
    bot.sendMessage(msg.chat.id, '⚠️ Сначала установите баланс: /setbalance 1000.00');
    return;
  }

  const parts = match[1].split(' ');
  const amount = parseFloat(parts[0]);
  const comment = parts.slice(1).join(' ');

  if (isNaN(amount) || amount <= 0) {
    bot.sendMessage(msg.chat.id, '❌ Некорректная сумма. Используйте: /income 500.00 Зарплата');
    return;
  }

  if (!comment) {
    bot.sendMessage(msg.chat.id, '❌ Добавьте комментарий. Используйте: /income 500.00 Зарплата');
    return;
  }

  const transaction = {
    id: Date.now(),
    amount: amount,
    comment: comment,
    date: new Date().toISOString(),
    type: 'income',
    user: msg.from.first_name
  };

  data.balance += amount;
  data.transactions.unshift(transaction);
  await saveData(data);

  bot.sendMessage(msg.chat.id, 
    `✅ Доход добавлен:\n` +
    `💵 +${formatCurrency(amount)} €\n` +
    `📝 ${comment}\n\n` +
    `💰 Новый баланс: ${formatCurrency(data.balance)} €`
  );

  // Уведомление второго пользователя
  const otherUser = ALLOWED_USERS.find(id => id !== userId);
  if (otherUser) {
    bot.sendMessage(otherUser, 
      `🔔 ${msg.from.first_name} добавил(а) доход:\n` +
      `💵 +${formatCurrency(amount)} €\n` +
      `📝 ${comment}\n\n` +
      `💰 Новый баланс: ${formatCurrency(data.balance)} €`
    );
  }
});

// Добавить расход
bot.onText(/\/expense (.+)/, async (msg, match) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = await loadData();
  
  if (data.balance === null) {
    bot.sendMessage(msg.chat.id, '⚠️ Сначала установите баланс: /setbalance 1000.00');
    return;
  }

  const parts = match[1].split(' ');
  const amount = parseFloat(parts[0]);
  const comment = parts.slice(1).join(' ');

  if (isNaN(amount) || amount <= 0) {
    bot.sendMessage(msg.chat.id, '❌ Некорректная сумма. Используйте: /expense 50.75 Продукты');
    return;
  }

  if (!comment) {
    bot.sendMessage(msg.chat.id, '❌ Добавьте комментарий. Используйте: /expense 50.75 Продукты');
    return;
  }

  const transaction = {
    id: Date.now(),
    amount: -amount,
    comment: comment,
    date: new Date().toISOString(),
    type: 'expense',
    user: msg.from.first_name
  };

  data.balance -= amount;
  data.transactions.unshift(transaction);
  await saveData(data);

  bot.sendMessage(msg.chat.id, 
    `✅ Расход добавлен:\n` +
    `💸 -${formatCurrency(amount)} €\n` +
    `📝 ${comment}\n\n` +
    `💰 Новый баланс: ${formatCurrency(data.balance)} €`
  );

  // Уведомление второго пользователя
  const otherUser = ALLOWED_USERS.find(id => id !== userId);
  if (otherUser) {
    bot.sendMessage(otherUser, 
      `🔔 ${msg.from.first_name} добавил(а) расход:\n` +
      `💸 -${formatCurrency(amount)} €\n` +
      `📝 ${comment}\n\n` +
      `💰 Новый баланс: ${formatCurrency(data.balance)} €`
    );
  }
});

// История операций
bot.onText(/\/history/, async (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = await loadData();
  
  if (data.transactions.length === 0) {
    bot.sendMessage(msg.chat.id, '📊 История операций пуста');
    return;
  }

  const last10 = data.transactions.slice(0, 10);
  let message = '📊 Последние 10 операций:\n\n';

  last10.forEach((t, index) => {
    const emoji = t.type === 'income' ? '💵' : '💸';
    const sign = t.amount >= 0 ? '+' : '';
    message += `${index + 1}. ${emoji} ${sign}${formatCurrency(Math.abs(t.amount))} €\n`;
    message += `   📝 ${t.comment}\n`;
    message += `   👤 ${t.user}\n`;
    message += `   📅 ${formatDate(t.date)}\n\n`;
  });

  bot.sendMessage(msg.chat.id, message);
});

// Сброс данных
bot.onText(/\/reset/, async (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  bot.sendMessage(msg.chat.id, 
    '⚠️ Вы уверены, что хотите сбросить все данные?\n\n' +
    'Отправьте /confirmreset для подтверждения'
  );
});

bot.onText(/\/confirmreset/, async (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    bot.sendMessage(msg.chat.id, '❌ У вас нет доступа к этому боту.');
    return;
  }

  const data = {
    balance: null,
    transactions: []
  };
  
  await saveData(data);
  
  bot.sendMessage(msg.chat.id, '✅ Все данные сброшены. Используйте /setbalance для начала.');

  // Уведомление второго пользователя
  const otherUser = ALLOWED_USERS.find(id => id !== userId);
  if (otherUser) {
    bot.sendMessage(otherUser, 
      `🔔 ${msg.from.first_name} сбросил(а) все данные бюджета.`
    );
  }
});

// Обработка неизвестных команд
bot.on('message', (msg) => {
  const userId = msg.from.id;
  
  if (!isAuthorized(userId)) {
    return;
  }

  // Игнорируем сообщения с командами
  if (msg.text && msg.text.startsWith('/')) {
    return;
  }

  // Игнорируем остальные сообщения
});

console.log('🤖 Бот запущен...');
