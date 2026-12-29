const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('قفل أو فتح قناة نصية في السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((sub) =>
      sub
        .setName('channel')
        .setDescription('قفل القناة')
        .addChannelOption((opt) =>
          opt
            .setName('target')
            .setDescription('القناة المراد قفلها (الافتراضي: القناة الحالية)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('reason')
            .setDescription('سبب القفل (اختياري)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('unlock')
        .setDescription('فتح القناة')
        .addChannelOption((opt) =>
          opt
            .setName('target')
            .setDescription('القناة المراد فتحها (الافتراضي: القناة الحالية)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('reason')
            .setDescription('سبب الفتح (اختياري)')
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        embeds: [createErrorEmbed('غير متاح', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const sub = interaction.options.getSubcommand();
    const channel = interaction.options.getChannel('target') || interaction.channel;
    const reason = interaction.options.getString('reason')?.trim() || 'لم يُذكر سبب';

    if (!channel || !channel.isTextBased() || !channel.permissionOverwrites) {
      return interaction.reply({
        embeds: [createErrorEmbed('قناة غير صالحة', 'اختر قناة نصية قابلة للتعديل.')],
        ephemeral: true
      });
    }

    const isLock = sub === 'channel';

    try {
      await channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: isLock ? false : null },
        { reason: `${isLock ? 'قفل' : 'فتح'} بواسطة ${interaction.user.tag} — ${reason}` }
      );

      return interaction.reply({
        embeds: [
          createEmbed(
            isLock ? '🔒 تم قفل القناة' : '🔓 تم فتح القناة',
            [
              `**القناة:** ${channel}`,
              `**السبب:** ${reason}`
            ].join('\n')
          )
        ]
      });
    } catch (error) {
      console.error('فشل أمر lock:', error);
      return interaction.reply({
        embeds: [createErrorEmbed('فشل التنفيذ', 'تأكد من صلاحية Manage Channels لـ SOVA.')],
        ephemeral: true
      });
    }
  }
};
