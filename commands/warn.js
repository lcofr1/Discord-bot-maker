const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createEmbed, createErrorEmbed } = require('../utils/embeds');
const { canModerate } = require('../utils/permissions');
const config = require('../config/config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('إدارة تحذيرات الأعضاء في السيرفر')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('إضافة تحذير لعضو')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('العضو').setRequired(true)
        )
        .addStringOption((opt) =>
          opt.setName('reason').setDescription('سبب التحذير').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('عرض تحذيرات عضو')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('العضو').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('clear')
        .setDescription('مسح جميع تحذيرات عضو')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('العضو').setRequired(true)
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
    const targetUser = interaction.options.getUser('user');
    const targetMember = await interaction.guild.members
      .fetch(targetUser.id)
      .catch(() => null);

    const filePath = config.dataFiles.warnings || 'warnings.json';
    const data = readJson(filePath, {});
    const guildId = interaction.guild.id;
    data[guildId] = data[guildId] || {};
    data[guildId][targetUser.id] = data[guildId][targetUser.id] || [];

    if (sub === 'add') {
      if (targetMember && !canModerate(interaction.member, targetMember)) {
        return interaction.reply({
          embeds: [createErrorEmbed('صلاحيات غير كافية', 'لا يمكنك تحذير هذا العضو.')],
          ephemeral: true
        });
      }

      const reason = interaction.options.getString('reason').trim();
      const warning = {
        id: Date.now().toString(36),
        reason,
        moderatorId: interaction.user.id,
        timestamp: new Date().toISOString()
      };

      data[guildId][targetUser.id].push(warning);
      writeJson(filePath, data);

      const total = data[guildId][targetUser.id].length;

      return interaction.reply({
        embeds: [
          createEmbed(
            'تم تسجيل التحذير',
            [
              `**العضو:** ${targetUser}`,
              `**السبب:** ${reason}`,
              `**إجمالي التحذيرات:** ${total}`
            ].join('\n')
          )
        ]
      });
    }

    if (sub === 'list') {
      const warnings = data[guildId][targetUser.id];
      if (!warnings || warnings.length === 0) {
        return interaction.reply({
          embeds: [createEmbed('تحذيرات SOVA', `لا توجد تحذيرات مسجلة على ${targetUser}.`)],
          ephemeral: true
        });
      }

      const formatted = warnings
        .map((w, i) => `${i + 1}. **${w.reason}** — <@${w.moderatorId}> (\`${w.id}\`)`)
        .join('\n');

      return interaction.reply({
        embeds: [createEmbed(`تحذيرات ${targetUser.username}`, formatted)],
        ephemeral: true
      });
    }

    data[guildId][targetUser.id] = [];
    writeJson(filePath, data);

    return interaction.reply({
      embeds: [createEmbed('تم المسح', `تم مسح جميع تحذيرات ${targetUser}.`)],
      ephemeral: true
    });
  }
};
