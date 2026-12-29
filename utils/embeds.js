const { EmbedBuilder } = require('discord.js');
const config = require('../config/config');

function createBaseEmbed(color = config.colors.violet) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: `${config.bot.name} • System` })
    .setTimestamp();
}

function createInfoEmbed(title, description) {
  return createBaseEmbed(config.colors.lavender)
    .setTitle(title)
    .setDescription(description);
}

function createSuccessEmbed(title, description) {
  return createBaseEmbed(config.colors.violet)
    .setTitle(title)
    .setDescription(description);
}

function createErrorEmbed(title, description) {
  return createBaseEmbed(config.colors.dark)
    .setTitle(title)
    .setDescription(description);
}

module.exports = {
  createBaseEmbed,
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
};
