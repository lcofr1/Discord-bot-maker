const { Events, PermissionFlagsBits } = require('discord.js');
const path = require('path');
const { readJson } = require('../utils/jsonManager');
const { createErrorEmbed, createSuccessEmbed } = require('../utils/embeds');

const SHORTCUTS_FILE = path.resolve(process.cwd(), 'data', 'shortcuts.json');

function findCommandKeyByShortcut(guildShortcuts, firstWord) {
  if (!guildShortcuts || typeof guildShortcuts !== 'object') return null;

  for (const [commandKey, shortcutWord] of Object.entries(guildShortcuts)) {
    if (String(shortcutWord).trim().toLowerCase() === firstWord) {
      return commandKey;
    }
  }
  return null;
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (!message.guild || message.author.bot) return;

    const parts = message.content.trim().split(/\s+/);
    const firstWord = (parts[0] || '').toLowerCase();
    if (!firstWord) return;

    const allData = readJson(SHORTCUTS_FILE, {});
    const guildShortcuts = allData[message.guild.id];
    const commandKey = findCommandKeyByShortcut(guildShortcuts, firstWord);

    if (!commandKey) return;

    try {
      // 1) قفل القناة
      if (commandKey === 'lock') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
          return message.reply({
            embeds: [createErrorEmbed('صلاحيات ناقصة', 'تحتاج صلاحية إدارة القنوات لقفل القناة.')]
          });
        }

        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
          SendMessages: false
        });

        return message.reply({
          embeds: [createSuccessEmbed('تم القفل', `تم قفل قناة ${message.channel}.`)]
        });
      }

      // 2) فتح القناة
      if (commandKey === 'unlock') {
        if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
          return message.reply({
            embeds: [createErrorEmbed('صلاحيات ناقصة', 'تحتاج صلاحية إدارة القنوات لفتح القناة.')]
          });
        }

        await message.channel.permissionOverwrites.edit(message.guild.roles.everyone, {
          SendMessages: null
        });

        return message.reply({
          embeds: [createSuccessEmbed('تم الفتح', `تم فتح قناة ${message.channel}.`)]
        });
      }

      // 3) تايم أوت (مثال: اص @عضو 10m)
      if (commandKey === 'timeout') {
        if (!message.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
          return message.reply({
            embeds: [createErrorEmbed('صلاحيات ناقصة', 'تحتاج صلاحية إيقاف الأعضاء مؤقتاً.')]
          });
        }

        const target = message.mentions.members.first();
        const durationArg = parts[2] || '10m';

        if (!target) {
          return message.reply({
            embeds: [createErrorEmbed('تنبيه', `الاستخدام: \`${firstWord} @عضو 10m\``)]
          });
        }

        const match = durationArg.match(/^(\d+)(s|m|h|d)$/i);
        if (!match) {
          return message.reply({
            embeds: [createErrorEmbed('مدة غير صحيحة', 'استخدم صيغة مثل: `10m` أو `1h` أو `1d`.')]
          });
        }

        const value = Number(match[1]);
        const unit = match[2].toLowerCase();
        const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
        const ms = value * multipliers[unit];

        await target.timeout(ms, `اختصار تايم بواسطة ${message.author.tag}`);

        return message.reply({
          embeds: [createSuccessEmbed('تم التايم', `تم إعطاء ${target} تايم لمدة \`${durationArg}\`.`)
          ]
        });
      }

      // 4) بقية الأوامر (حظر / مسح / تحذير) إذا كانت موجودة كملفات أوامر
      const cmd = client?.commands?.get(commandKey);
      if (cmd && typeof cmd.executeMessage === 'function') {
        await cmd.executeMessage(message, parts.slice(1), client);
      }
    } catch (error) {
      console.error(`خطأ أثناء تنفيذ اختصار ${commandKey}:`, error);
      await message.reply({
        embeds: [createErrorEmbed('حدث خطأ', `تعذر تنفيذ اختصار \`${firstWord}\`.`)
      }).catch(() => {});
    }
  }
};
