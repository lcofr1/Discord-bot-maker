const { EmbedBuilder } = require('discord.js');
const config = require('../config/config');

function createBaseEmbed(color = config.colors.violet) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: `${config.bot.name} • System` })
    .setTimestamp();
}

function createEmbed(options = {}) {
  if (typeof options === 'string') {
    return createBaseEmbed().setDescription(options);
  }

  const embed = createBaseEmbed(options.color || config.colors.violet);
  if (options.title) embed.setTitle(options.title);
  if (options.description) embed.setDescription(options.description);
  if (options.fields) embed.addFields(options.fields);
  if (options.thumbnail) embed.setThumbnail(options.thumbnail);
  if (options.image) embed.setImage(options.image);
  if (options.footer) {
    embed.setFooter(
      typeof options.footer === 'string'
        ? { text: options.footer }
        : options.footer
    );
  }
  return embed;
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
  createEmbed,
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
};
