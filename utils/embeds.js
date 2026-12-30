const { EmbedBuilder } = require('discord.js');

const THEME = {
  primary: '#1E2024', // أسود فحمي
  silver: '#C4C9D0',  // فضي فاتح
  muted: '#6D737B',   // رمادي فضي
  error: '#2B2F36'    // أسود رمادي داكن (بدل الأحمر)
};

function createInfoEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(THEME.primary)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

function createSuccessEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(THEME.silver)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

function createErrorEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(THEME.error)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

module.exports = {
  THEME,
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
};
