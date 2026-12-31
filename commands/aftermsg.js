const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { createInfoEmbed, createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const DATA_PATH = path.resolve(process.cwd(), 'data', 'after_messages.json');

function loadData() {
  if (!fs.existsSync(DATA_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveData(data) {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function getGuildChannels(guildId) {
  const data = loadData();
  return data[guildId] || {};
}

function saveGuildChannels(guildId, channels) {
  const data = loadData();
  data[guildId] = channels;
  saveData(data);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('aftermsg')
    .setDescription('إرسال رسالة تلقائية بعد كل رسالة في روم معين')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('تفعيل رسالة تُرسل بعد كل رسالة في الروم')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('الروم المستهدف')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('message')
            .setDescription('نص الرسالة أو رابط صورة الخط اللي ينرسل بعد كل رسالة')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('off')
        .setDescription('إيقاف الرسالة التلقائية عن روم معين')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('الروم المراد إيقافه')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('عرض الرومات المفعّل فيها النظام')
    ),

  getChannelMessage(guildId, channelId) {
    const channels = getGuildChannels(guildId);
    const entry = channels[channelId];
    return entry && entry.enabled ? entry.message : null;
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const channels = getGuildChannels(guildId);

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      const messageText = interaction.options.getString('message').trim();

      if (!messageText) {
        return interaction.reply({
          embeds: [createErrorEmbed('خطأ', 'اكتب نص الرسالة أو رابط الخط.')],
          ephemeral: true
        });
      }

      channels[channel.id] = {
        enabled: true,
        message: messageText
      };
      saveGuildChannels(guildId, channels);

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم التفعيل',
            `سيتم إرسال الرسالة تلقائياً بعد كل رسالة في ${channel}.\n**النص:** ${messageText}`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'off') {
      const channel = interaction.options.getChannel('channel');
      delete channels[channel.id];
      saveGuildChannels(guildId, channels);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإيقاف', `تم إيقاف النظام عن ${channel}.`)],
        ephemeral: true
      });
    }

    if (sub === 'list') {
      const entries = Object.entries(channels).filter(([, cfg]) => cfg?.enabled);
      if (!entries.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('الرسائل بعد كل رسالة', 'لا توجد رومات مفعّلة حالياً.')],
          ephemeral: true
        });
      }

      const lines = entries.map(
        ([channelId, cfg]) => `• <#${channelId}> — ${cfg.message}`
      );
      return interaction.reply({
        embeds: [createInfoEmbed('الرسائل بعد كل رسالة', lines.join('\n'))],
        ephemeral: true
      });
    }
  }
};
