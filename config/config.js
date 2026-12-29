module.exports = {
  bot: {
    name: 'SOVA',
    defaultPrefix: '!'
  },
  colors: {
    dark: 0x1c1a29,      // الخلفية الداكنة
    lavender: 0xb8a3f5,  // البنفسجي الفاتح
    violet: 0x836df2,    // البنفسجي المتوسط (الأساسي)
    success: 0x836df2,
    warning: 0xb8a3f5,
    error: 0x1c1a29
  },
  tickets: {
    remindCooldownMs: 10 * 60 * 1000, // 10 دقائق بين كل تذكير للإدارة
    ratingMin: 1,
    ratingMax: 5
  },
  clans: {
    maxClansPerGuild: 25,
    defaultMaxMembers: 20
  },
  broadcast: {
    minDelayMs: 2500,
    maxDelayMs: 4000
  },
  dataFiles: {
    shortcuts: 'data/shortcuts.json',
    warnings: 'data/warnings.json',
    tickets: 'data/tickets.json',
    clans: 'data/clans.json',
    broadcast: 'data/broadcast.json',
    giveaways: 'data/giveaways.json'
  }
};
