const { createErrorEmbed } = require('../utils/embeds');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction) {
    try {
      // أزرار ونماذج نظام التقديم (/apply)
      if (
        (interaction.isButton() && interaction.customId.startsWith('apply_')) ||
        (interaction.isModalSubmit() && interaction.customId.startsWith('apply_reject_modal_'))
      ) {
        const applyCmd = interaction.client.commands.get('apply');
        if (applyCmd && typeof applyCmd.handleComponent === 'function') {
          return await applyCmd.handleComponent(interaction);
        }
      }

      // قوائم وأزرار نظام الرولات (/rolemenu)
      if (
        (interaction.isStringSelectMenu() && interaction.customId.startsWith('rolemenu_select_')) ||
        (interaction.isButton() && interaction.customId.startsWith('rolemenu_clear_'))
      ) {
        const rolemenuCmd = interaction.client.commands.get('rolemenu');
        if (rolemenuCmd && typeof rolemenuCmd.handleComponent === 'function') {
          return await rolemenuCmd.handleComponent(interaction);
        }
      }

      // أوامر السلاش
      if (!interaction.isChatInputCommand()) return;

      const command = interaction.client.commands.get(interaction.commandName);
      if (!command) return;

      await command.execute(interaction);
    } catch (error) {
      console.error('InteractionCreate Error:', error);

      const errorEmbed = createErrorEmbed(
        'خطأ غير متوقع',
        'حدث خطأ أثناء تنفيذ التفاعل.'
      );

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      }
    }
  }
};
