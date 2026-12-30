const {
  Events,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require('discord.js');
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJson } = require('../utils/jsonManager');
const { createInfoEmbed } = require('../utils/embeds');

const SUGGEST_FILE = path.resolve(process.cwd(), 'data', 'suggestions.json');
const SHORTCUTS_FILE = path.resolve(process.cwd(), 'data', 'shortcuts.json');

module.exports = {
  name: Events.MessageCreate,

  async execute(message, client) {
    if (message.author.bot || !message.guild) return;

    // 1) نظام الاقتراحات التلقائي
    const allSuggest = readJson(SUGGEST_FILE, {});
    const guildSuggest = allSuggest[message.guild.id];

    if (guildSuggest && guildSuggest.channelId === message.channel.id) {
      const content = message.content?.trim();
      await message.delete().catch(() => {});

      if (!content) return;

      const id = crypto.randomBytes(4).toString('hex');
      if (!guildSuggest.items) guildSuggest.items = {};

      const embed = createInfoEmbed(
        'اقتراح جديد',
        `**الاقتراح:**\n${content}\n\n**المقترح:** ${message.author}`
      );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`sug_vote:${id}:up`)
          .setLabel('موافق (0)')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`sug_vote:${id}:down`)
          .setLabel('معترض (0)')
          .setStyle(ButtonStyle.Danger)
      );

      const sent = await message.channel.send({
        embeds: [embed],
        components: [row]
      });

      guildSuggest.items[id] = {
        messageId: sent.id,
        channelId: message.channel.id,
        authorId: message.author.id,
        text: content,
        upvotes: [],
        downvotes: [],
        createdAt: Date.now()
      };

      allSuggest[message.guild.id] = guildSuggest;
      writeJson(SUGGEST_FILE, allSuggest);
      return;
    }

    // 2) نظام الاختصارات (Shortcuts)
    const content = message.content?.trim();
    if (!content) return;

    const allShortcuts = readJson(SHORTCUTS_FILE, {});
    const guildShortcuts = allShortcuts[message.guild.id];
    if (!guildShortcuts) return;

    const args = content.split(/\s+/);
    const trigger = args.shift();
    const commandKey = guildShortcuts[trigger];
    if (!commandKey) return;

    const handler = client.shortcutHandlers?.get(commandKey);
    if (handler) {
      await handler(message, args).catch((err) => {
        console.error(`Shortcut error (${commandKey}):`, err);
      });
    }
  }
};
