const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const path = require('path');
const { createInfoEmbed, createSuccessEmbed, createErrorEmbed } = require('../utils/embeds');

const DATA_PATH = path.resolve(process.cwd(), 'data', 'auto_replies.json');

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

function getGuildReplies(guildId) {
  const data = loadData();
  return Array.isArray(data[guildId]) ? data[guildId] : [];
}

function saveGuildReplies(guildId, replies) {
  const data = loadData();
  data[guildId] = replies;
  saveData(data);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autoreply')
    .setDescription('إدارة نظام الرد التلقائي في السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('إضافة كلمة أو عبارة للرد التلقائي')
        .addStringOption((opt) =>
          opt
            .setName('trigger')
            .setDescription('الكلمة أو العبارة اللي يرد عليها البوت')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('response')
            .setDescription('نص الرد التلقائي')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('match')
            .setDescription('نوع المطابقة')
            .addChoices(
              { name: 'يحتوي على الكلمة', value: 'contains' },
              { name: 'مطابقة كاملة', value: 'exact' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('حذف رد تلقائي')
        .addStringOption((opt) =>
          opt
            .setName('trigger')
            .setDescription('الكلمة المراد حذفها')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('عرض جميع الردود التلقائية')
    ),

  findMatch(guildId, content) {
    const text = String(content || '').trim().toLowerCase();
    if (!text) return null;

    const replies = getGuildReplies(guildId);
    for (const item of replies) {
      const trigger = String(item?.trigger || '').trim().toLowerCase();
      if (!trigger) continue;

      if (item.match === 'exact') {
        if (text === trigger) return item.response;
      } else if (text.includes(trigger)) {
        return item.response;
      }
    }
    return null;
  },

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;
    const replies = getGuildReplies(guildId);

    if (sub === 'add') {
      const trigger = interaction.options.getString('trigger').trim();
      const response = interaction.options.getString('response').trim();
      const match = interaction.options.getString('match') || 'contains';

      if (!trigger || !response) {
        return interaction.reply({
          embeds: [createErrorEmbed('خطأ', 'اكتب الكلمة والرد بشكل صحيح.')],
          ephemeral: true
        });
      }

      const idx = replies.findIndex(
        (r) => String(r.trigger || '').toLowerCase() === trigger.toLowerCase()
      );
      const entry = { trigger, response, match };

      if (idx >= 0) {
        replies[idx] = entry;
      } else {
        replies.push(entry);
      }

      saveGuildReplies(guildId, replies);

      return interaction.reply({
        embeds: [
          createSuccessEmbed(
            'تم الحفظ',
            `**الكلمة:** ${trigger}\n**النوع:** ${match === 'exact' ? 'مطابقة كاملة' : 'يحتوي'}\n**الرد:** ${response}`
          )
        ],
        ephemeral: true
      });
    }

    if (sub === 'remove') {
      const trigger = interaction.options.getString('trigger').trim();
      const filtered = replies.filter(
        (r) => String(r.trigger || '').toLowerCase() !== trigger.toLowerCase()
      );
      saveGuildReplies(guildId, filtered);

      return interaction.reply({
        embeds: [createSuccessEmbed('تم الحذف', `تم حذف الرد التلقائي الخاص بـ **${trigger}**.`)],
        ephemeral: true
      });
    }

    if (sub === 'list') {
      if (!replies.length) {
        return interaction.reply({
          embeds: [createInfoEmbed('الردود التلقائية', 'لا توجد ردود مضافة حالياً.')],
          ephemeral: true
        });
      }

      const lines = replies.map(
        (r) => `• **${r.trigger}** (${r.match === 'exact' ? 'كامل' : 'يحتوي'}) ⬅️ ${r.response}`
      );
      return interaction.reply({
        embeds: [createInfoEmbed('الردود التلقائية', lines.join('\n'))],
        ephemeral: true
      });
    }
  }
};
