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

function getGuildData(guildId) {
  const data = loadConfig();
  return data[guildId] || { channels: {}, webhookWords: [] };
}

function saveGuildData(guildId, guildData) {
  const data = loadConfig();
  data[guildId] = guildData;
  saveConfig(data);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyWebhookCensor(text, words = []) {
  if (!text || !Array.isArray(words) || !words.length) return text;

  let output = text;
  for (const entry of words) {
    const word = String(entry?.word || '').trim();
    const replacement = String(entry?.replacement || '').trim();
    if (!word || !replacement) continue;

    const regex = new RegExp(escapeRegex(word), 'giu');
    output = output.replace(regex, replacement);
  }
  return output;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('adwebhook')
    .setDescription('إعداد نظام إعادة إرسال الإعلانات بالويب هوك وتشفير كلماته')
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
        .addStringOption((opt) =>
          opt
            .setName('line')
            .setDescription('رابط صورة الخط أو نص الفاصل اللي ينرسل بعد الإعلان')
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
    )
    .addSubcommand((sub) =>
      sub
        .setName('words_add')
        .setDescription('إضافة كلمة لتشفيرها في رسائل الويب هوك فقط')
        .addStringOption((opt) =>
          opt
            .setName('word')
            .setDescription('الكلمة الأصلية')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('replacement')
            .setDescription('الكلمة بعد التشفير')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('words_remove')
        .setDescription('حذف كلمة من تشفير الويب هوك')
        .addStringOption((opt) =>
          opt
            .setName('word')
            .setDescription('الكلمة الأصلية')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('words_list').setDescription('عرض كلمات تشفير الويب هوك')
    ),

  getChannelConfig(guildId, channelId) {
    const guildData = getGuildData(guildId);
    const cfg = guildData.channels?.[channelId];
    return cfg && cfg.enabled ? cfg : null;
  },

  censorWebhookText(guildId, text) {
    const guildData = getGuildData(guildId);
    return applyWebhookCensor(text, guildData.webhookWords || []);
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const guildData = getGuildData(guild.id);
    if (!guildData.channels) guildData.channels = {};
    if (!Array.isArray(guildData.webhookWords)) guildData.webhookWords = [];

    if (sub === 'set') {
      const channel = interaction.options.getChannel('channel');
      const mentionHere = interaction.options.getBoolean('mention_here') ?? true;
      const line = interaction.options.getString('line') || '━━━━━━━━━━━━━━━━━━━━';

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

        guildData.channels[channel.id] = {
          enabled: true,
          mentionHere,
          line,
          webhookId: webhook.id,
          webhookToken: webhook.token
        };
        saveGuildData(guild.id, guildData);

        return interaction.reply({
          embeds: [
            createSuccessEmbed(
              'تم التفعيل',
              `تم تفعيل نظام الويب هوك على ${channel}.\n**@here:** ${mentionHere ? 'مفعّل' : 'معطّل'}\n**الخط:** جاهز.`
            )
          ],
          ephemeral: true
        });
      } catch {
        return interaction.reply({
          embeds: [createErrorEmbed('تعذر الإعداد', 'تأكد من صلاحية Manage Webhooks للبوت.')],
          ephemeral: true
        });
      }
    }

    if (sub === 'off') {
      const channel = interaction.options.getChannel('channel');
      delete guildData.channels[channel.id];
      saveGuildData(guild.id, guildData);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الإيقاف', `تم إيقاف النظام على ${channel}.`)],
        ephemeral: true
      });
    }

    if (sub === 'status') {
      const entries = Object.entries(guildData.channels).filter(([, cfg]) => cfg?.enabled);
      if (!entries.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('حالة الويب هوك', 'لا توجد رومات مفعّلة حالياً.')],
          ephemeral: true
        });
      }

      const lines = entries.map(
        ([channelId, cfg]) =>
          `• <#${channelId}> — مفعّل (@here: ${cfg.mentionHere ? 'نعم' : 'لا'})`
      );
      return interaction.reply({
        embeds: [createInfoEmbed('حالة الويب هوك', lines.join('\n'))],
        ephemeral: true
      });
    }

    if (sub === 'words_add') {
      const word = interaction.options.getString('word').trim();
      const replacement = interaction.options.getString('replacement').trim();

      const idx = guildData.webhookWords.findIndex(
        (item) => String(item?.word || '').toLowerCase() === word.toLowerCase()
      );
      if (idx >= 0) {
        guildData.webhookWords[idx] = { word, replacement };
      } else {
        guildData.webhookWords.push({ word, replacement });
      }
      saveGuildData(guild.id, guildData);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الحفظ', `**${word}** ⬅️ **${replacement}**`)],
        ephemeral: true
      });
    }

    if (sub === 'words_remove') {
      const word = interaction.options.getString('word').trim();
      guildData.webhookWords = guildData.webhookWords.filter(
        (item) => String(item?.word || '').toLowerCase() !== word.toLowerCase()
      );
      saveGuildData(guild.id, guildData);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الحذف', `تمت إزالة **${word}**.`)],
        ephemeral: true
      });
    }

    if (sub === 'words_list') {
      if (!guildData.webhookWords.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('كلمات الويب هوك', 'لا توجد كلمات مضافة.')],
          ephemeral: true
        });
      }

      const lines = guildData.webhookWords.map(
        (item) => `• **${item.word}** ⬅️ **${item.replacement}**`
      );
      return interaction.reply({
        embeds: [createInfoEmbed('كلمات الويب هوك', lines.join('\n'))],
        ephemeral: true
      });
    }
  }
};
