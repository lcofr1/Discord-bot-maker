const { Events } = require('discord.js');
const { readJson } = require('../utils/jsonManager');
const config = require('../config/config');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message || message.author?.bot || !message.guild) return;

    const content = message.content?.trim().toLowerCase();
    if (!content) return;

    const shortcuts = readJson(config.dataFiles.shortcuts, {});
    const guildShortcuts = shortcuts[message.guild.id] || shortcuts.global || {};

    if (Object.prototype.hasOwnProperty.call(guildShortcuts, content)) {
      const response = guildShortcuts[content];
      if (!response) return;

      await message.reply({
        content: response,
        allowedMentions: { repliedUser: false }
      });
    }
  }
};
