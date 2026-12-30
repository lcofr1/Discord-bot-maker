const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType
} = require('discord.js');
const path = require('path');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const SUGGEST_FILE = path.resolve(process.cwd(), 'data', 'suggestions.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest-setup')
    .setDescription('تسطيب نظام الاقتراحات التلقائي على روم محدد')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('الروم الذي تتحول رسائله إلى اقتراحات')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    ),

  async execute(interaction) {
    if (!interaction.guildId) {
      return interaction.reply({
        embeds: [createErrorEmbed('خطأ', 'هذا الأمر يعمل داخل السيرفرات فقط.')],
        ephemeral: true
      });
    }

    const channel = interaction.options.getChannel('channel');
    const allData = readJson(SUGGEST_FILE, {});

    if (!allData[interaction.guildId]) {
      allData[interaction.guildId] = { channelId: null, items: {} };
    }

    allData[interaction.guildId].channelId = channel.id;
    writeJson(SUGGEST_FILE, allData);

    return interaction.reply({
      embeds: [
        createSuccessEmbed(
          'تم تسطيب الاقتراحات',
          `أي رسالة تُكتب في ${channel} سيتم حذفها وتحويلها إلى إمبد اقتراح مع زر أخضر (موافق) وزر أحمر (معترض).`
        )
      ],
      ephemeral: true
    });
  },

  SUGGEST_FILE
};
