const { Events } = require('discord.js');
const { createErrorEmbed } = require('../utils/embeds');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction, client);
    } catch (error) {
      console.error(`خطأ أثناء تنفيذ الأمر /${interaction.commandName}:`, error);

      const details = error?.message ? `\n\`${error.message}\`` : '';
      const errorEmbed = createErrorEmbed(
        'حدث خطأ غير متوقع',
        `تعذر تنفيذ هذا الأمر حالياً، حاول مرة أخرى لاحقاً.${details}`
      );

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      }
    }
  }
};
