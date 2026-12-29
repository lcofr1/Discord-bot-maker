const {
  Events,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder
} = require('discord.js');
const path = require('path');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const SHORTCUTS_FILE = path.resolve(process.cwd(), 'data', 'shortcuts.json');

const COMMAND_LABELS = {
  timeout: 'تايم',
  lock: 'قفل',
  unlock: 'فتح',
  ban: 'حظر',
  clear: 'مسح',
  warn: 'تحذير'
};

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    try {
      // 1) عند الضغط على زر من لوحة الاختصارات -> فتح نافذة الكتابة (Modal)
      if (interaction.isButton() && interaction.customId.startsWith('shortcut_btn:')) {
        const commandKey = interaction.customId.split(':')[1];
        const label = COMMAND_LABELS[commandKey] || commandKey;

        const modal = new ModalBuilder()
          .setCustomId(`shortcut_modal:${commandKey}`)
          .setTitle(`اختصار أمر: ${label}`);

        const input = new TextInputBuilder()
          .setCustomId('shortcut_word')
          .setLabel(`اكتب الاختصار لأمر "${label}"`)
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('مثال: اص')
          .setRequired(true);

        const row = new ActionRowBuilder().addComponents(input);
        modal.addComponents(row);

        return await interaction.showModal(modal);
      }

      // 2) عند إرسال الاختصار من النافذة -> حفظه في data/shortcuts.json
      if (interaction.isModalSubmit() && interaction.customId.startsWith('shortcut_modal:')) {
        const commandKey = interaction.customId.split(':')[1];
        const label = COMMAND_LABELS[commandKey] || commandKey;
        const word = interaction.fields.getTextInputValue('shortcut_word').trim().toLowerCase();

        if (!word) {
          return interaction.reply({
            embeds: [createErrorEmbed('خطأ', 'لا يمكن أن يكون الاختصار فارغاً.')],
            ephemeral: true
          });
        }

        const allData = readJson(SHORTCUTS_FILE, {});
        const guildId = interaction.guildId;
        if (!allData[guildId]) allData[guildId] = {};

        allData[guildId][commandKey] = word;
        writeJson(SHORTCUTS_FILE, allData);

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم حفظ الاختصار',
              `الأمر: **${label}**\nالاختصار الجديد: \`${word}\``
            )
          ],
          ephemeral: true
        });
      }

      // 3) تنفيذ أوامر السلاش العادية
      if (!interaction.isChatInputCommand()) return;

      const command = client.commands.get(interaction.commandName);
      if (!command) return;

      await command.execute(interaction, client);
    } catch (error) {
      console.error(`خطأ في interactionCreate:`, error);

      const details = error?.message ? `\n\`${error.message}\`` : '';
      const errorEmbed = createErrorEmbed(
        'حدث خطأ غير متوقع',
        `تعذر تنفيذ هذا الإجراء حالياً، حاول مرة أخرى لاحقاً.${details}`
      );

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true }).catch(() => {});
      }
    }
  }
};
