const { Events, REST, Routes, ActivityType } = require('discord.js');
const config = require('../config/config');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`تم تشغيل ${config.bot.name} بنجاح باسم: ${client.user.tag}`);

    client.user.setPresence({
      status: 'online',
      activities: [
        {
          name: `${config.bot.name} • System`,
          type: ActivityType.Watching
        }
      ]
    });

    const token = process.env.DISCORD_TOKEN;
    const clientId = process.env.CLIENT_ID || client.user.id;
    const guildId = process.env.GUILD_ID;

    if (!token || !clientId) {
      console.warn('تخطي تسجيل أوامر السلاش: تأكد من ضبط DISCORD_TOKEN و CLIENT_ID.');
      return;
    }

    const rest = new REST({ version: '10' }).setToken(token);
    const body = client.slashCommands || [];

    try {
      if (guildId) {
        await rest.put(
          Routes.applicationGuildCommands(clientId, guildId),
          { body }
        );
        console.log(`تم مزامنة ${body.length} أمر سلاش مع السيرفر (${guildId}).`);
      } else {
        await rest.put(
          Routes.applicationCommands(clientId),
          { body }
        );
        console.log(`تم مزامنة ${body.length} أمر سلاش عالمياً.`);
      }
    } catch (err) {
      console.error('فشل تسجيل أوامر السلاش:', err.message);
    }
  }
};
