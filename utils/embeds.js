const { EmbedBuilder } = require('discord.js');

const THEME = {
  primary: '#1E2024', // أسود فحمي
  silver: '#C4C9D0',  // فضي فاتح
  muted: '#6D737B',   // رمادي فضي
  error: '#2B2F36'    // أسود رمادي داكن (بدل الأحمر)
};

function buildEmbed(color, title, description) {
  const embed = new EmbedBuilder().setColor(color).setTimestamp();

  if (title) embed.setTitle(String(title).slice(0, 256));
  if (description) embed.setDescription(String(description).slice(0, 4096));

  return embed;
}

function createInfoEmbed(title, description) {
  return buildEmbed(THEME.primary, title, description);
}

function createSuccessEmbed(title, description) {
  return buildEmbed(THEME.silver, title, description);
}

function createErrorEmbed(title, description) {
  return buildEmbed(THEME.error, title, description);
}

module.exports = {
  THEME,
  createEmbed: createInfoEmbed,
  createInfoEmbed,
  createSuccessEmbed,
  createErrorEmbed
};
