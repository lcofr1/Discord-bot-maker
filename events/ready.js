const { Events, REST, Routes, ActivityType } = require('discord.js');
const config = require('../config/config');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    const botName = config?.bot?.name || client.user.username;
    console.log(`تم تشغيل البوت بنجاح باسم ${botName}`);

    client.user.setPresence({
      status: 'online',
      activities: [
        {
          name: `${botName} • System`,
          type: ActivityType.Watching
        }
      ]
    });

    const token = process.env.DISCORD_TOKEN;
    const clientId = process.env.CLIENT_ID;
    const guildId = process.env.GUILD_ID;

    if (!token || !clientId || !Array.isArray(client.slashCommands)) {
      return;
    }

    try {
      const rest = new REST({ version: '10' }).setToken(token);
      const route = guildId
        ? Routes.applicationGuildCommands(clientId, guildId)
        : Routes.applicationCommands(clientId);

      await rest.put(route, { body: client.slashCommands });
      console.log(`تمت مزامنة ${client.slashCommands.length} أمر سلاش مع Discord.`);
    } catch (err) {
      console.error('فشل مزامنة أوامر السلاش من ready.js:', err);
    }
  }
};
