const { Events, REST, Routes } = require('discord.js');

module.exports = {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    console.log(`تم تشغيل البوت بنجاح باسم: ${client.user.tag}`);

    try {
      const commandsData = [...client.commands.values()]
        .filter((cmd) => cmd.data)
        .map((cmd) => cmd.data.toJSON());

      const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

      await rest.put(
        Routes.applicationCommands(client.user.id),
        { body: commandsData }
      );

      console.log(`تم تسجيل ${commandsData.length} أمر سلاش عام بنجاح.`);
    } catch (error) {
      console.error('فشل تسجيل أوامر السلاش:', error);
    }
  }
};
