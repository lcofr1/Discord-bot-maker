const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const { createInfoEmbed, createErrorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('shortcuts')
    .setDescription('فتح لوحة تعيين اختصارات الأوامر بالأزرار')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    if (!interaction.guildId) {
      return interaction.reply({
        embeds: [createErrorEmbed('خطأ', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const embed = createInfoEmbed(
      'اختصارات الأوامر',
      'اضغط على الزر الخاص بالأمر اللي تبي تغيّر اختصاره، ثم اكتب الاختصار الجديد.'
    );

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('shortcut_btn:timeout')
        .setLabel('تايم')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('shortcut_btn:lock')
        .setLabel('قفل')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('shortcut_btn:unlock')
        .setLabel('فتح')
        .setStyle(ButtonStyle.Secondary)
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('shortcut_btn:ban')
        .setLabel('حظر')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('shortcut_btn:clear')
        .setLabel('مسح')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('shortcut_btn:warn')
        .setLabel('تحذير')
        .setStyle(ButtonStyle.Secondary)
    );

    return interaction.reply({
      embeds: [embed],
      components: [row1, row2],
      ephemeral: true
    });
  }
};
