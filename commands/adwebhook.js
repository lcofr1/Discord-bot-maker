const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { createInfoEmbed, createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const DATA_PATH = path.resolve(process.cwd(), 'data', 'ad_webhooks.json');

function loadConfig() {
  if (!fs.existsSync(DATA_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function saveConfig(data) {
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function getGuildChannels(guildId) {
  const data = loadConfig();
  return data[guildId] || {};
}

function setGuildChannelConfig(guildId, channelId, config) {
  const data = loadConfig();
  if (!data[guildId]) data[guildId] = {};
  if (config === null) {
    delete data[guildId][channelId];
  } else {
    data[guildId][channelId] = config;
  }
  saveConfig(data);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('adwebhook')
    .setDescription('إعداد نظام إعادة إرسال الإعلانات بالويب هوك داخل الديسكورد')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageWebhooks)
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('تفعيل النظام على روم وتجهيز الويب هوك تلقائياً')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('الروم المستهدف')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('mention_here')
            .setDescription('إضافة منشن @here تلقائياً مع كل إعلان')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('off')
        .setDescription('إيقاف النظام على روم معين')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('الروم المراد إيقافه')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('status').setDescription('عرض الرومات المفعّلة حالياً')
    ),

  getChannelConfig(guildId, channelId) {
    const guildChannels = getGuildChannels(guildId);
    const cfg = guildChannels[channelId];
    return cfg && cfg.enabled ? cfg : null;
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      const mentionHere = interaction.options.getBoolean('mention_here') ?? true;

      try {
        const webhooks = await channel.fetchWebhooks();
        let webhook = webhooks.find(
          (wh) => wh.owner?.id === interaction.client.user.id && wh.name === 'SOVA-AdRelay'
        );

        if (!webhook) {
          webhook = await channel.createWebhook({
            name: 'SOVA-AdRelay',
            reason: 'تفعيل نظام إعادة إرسال الإعلانات عبر /adwebhook'
          });
        }

        setGuildChannelConfig(guild.id, channel.id, {
          enabled: true,
          mentionHere,
          webhookId: webhook.id,
          webhookToken: webhook.token
        });

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم التفعيل',
              `تم تفعيل نظام الويب هوك على ${channel} بنجاح.\n**منشن @here تلقائي:** ${mentionHere ? 'مفعّل' : 'معطّل'}`
            )
          ],
          ephemeral: true
        });
      } catch {
        return interaction.reply({
          embeds: [
            createErrorEmbed(
              'تعذر الإعداد',
              'تأكد من صلاحية Manage Webhooks للبوت على الروم.'
            )
          ],
          ephemeral: true
        });
      }
    }

    if (sub === 'off') {
      const channel = interaction.options.getChannel('channel');
      setGuildChannelConfig(guild.id, channel.id, null);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإيقاف', `تم إيقاف النظام على ${channel}.`)],
        ephemeral: true
      });
    }

    if (sub === 'status') {
      const guildChannels = getGuildChannels(guild.id);
      const entries = Object.entries(guildChannels).filter(([, cfg]) => cfg?.enabled);

      if (!entries.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('حالة الويب هوك', 'لا توجد رومات مفعّلة حالياً.')],
          ephemeral: true
        });
      }

      const lines = entries.map(
        ([channelId, cfg]) => `• <#${channelId}> — مفعّل (@here: ${cfg.mentionHere ? 'نعم' : 'لا'})`
      );
      return interaction.reply({
        embeds: [createInfoEmbed('حالة الويب هوك', lines.join('\n'))],
        ephemeral: true
      });
    }
  }
};
