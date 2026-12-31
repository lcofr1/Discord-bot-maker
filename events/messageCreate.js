const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  WebhookClient
} = require('discord.js');

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (message.author.bot || message.webhookId || !message.guild) return;

    const adWebhookCmd = message.client.commands?.get('adwebhook');
    if (!adWebhookCmd || typeof adWebhookCmd.getChannelConfig !== 'function') return;

    const config = adWebhookCmd.getChannelConfig(message.guild.id, message.channel.id);
    if (!config?.webhookId || !config?.webhookToken) return;

    const rawContent = message.content?.trim();
    if (!rawContent) return;

    const content =
      typeof adWebhookCmd.censorWebhookText === 'function'
        ? adWebhookCmd.censorWebhookText(message.guild.id, rawContent)
        : rawContent;

    const authorId = message.author.id;
    const displayName = message.member?.displayName || message.author.username;
    const avatarURL = message.author.displayAvatarURL({ extension: 'png', size: 256 });

    await message.delete().catch(() => {});

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('ad_delete')
        .setLabel('حذف الإعلان')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`ad_warn_${authorId}`)
        .setLabel('تحذير')
        .setStyle(ButtonStyle.Secondary)
    );

    const webhook = new WebhookClient({
      id: config.webhookId,
      token: config.webhookToken
    });

    const footerMentions = config.mentionHere
      ? `@here\n<@${authorId}>`
      : `<@${authorId}>`;

    await webhook
      .send({
        username: displayName,
        avatarURL,
        content: `${content}\n${footerMentions}`,
        allowedMentions: {
          parse: config.mentionHere ? ['everyone', 'users'] : ['users']
        },
        components: [row]
      })
      .catch((err) => console.error('AdWebhook Send Error:', err));

    const lineContent = config.line || '━━━━━━━━━━━━━━━━━━━━';
    await message.channel
      .send({ content: lineContent })
      .catch((err) => console.error('AdWebhook Line Error:', err));
  }
};
