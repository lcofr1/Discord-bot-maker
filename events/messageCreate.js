const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  WebhookClient
} = require('discord.js');

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (!message.guild || message.author.bot || message.webhookId) return;

    const rawContent = message.content?.trim();
    if (!rawContent) return;

    const adWebhookCmd = message.client.commands?.get('adwebhook');
    const adConfig =
      adWebhookCmd && typeof adWebhookCmd.getChannelConfig === 'function'
        ? adWebhookCmd.getChannelConfig(message.guild.id, message.channel.id)
        : null;

    // 1) نظام الويب هوك للإعلانات (مفعّل على هذا الروم)
    if (adConfig?.enabled && adConfig?.webhookId && adConfig?.webhookToken) {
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
        id: adConfig.webhookId,
        token: adConfig.webhookToken
      });

      const footerMentions = adConfig.mentionHere
        ? `@here\n<@${authorId}>`
        : `<@${authorId}>`;

      await webhook
        .send({
          username: displayName,
          avatarURL,
          content: `${content}\n${footerMentions}`,
          allowedMentions: {
            parse: adConfig.mentionHere ? ['everyone', 'users'] : ['users']
          },
          components: [row]
        })
        .catch((err) => console.error('AdWebhook Send Error:', err));

      const lineContent = adConfig.line || '━━━━━━━━━━━━━━━━━━━━';
      await message.channel
        .send({ content: lineContent })
        .catch((err) => console.error('AdWebhook Line Error:', err));

      return;
    }

    // 2) نظام الرد التلقائي: إرسال رسالة مستقلة في الروم بدون رد
    const autoReplyCmd = message.client.commands?.get('autoreply');
    if (autoReplyCmd && typeof autoReplyCmd.findMatch === 'function') {
      const replyText = autoReplyCmd.findMatch(message.guild.id, rawContent);
      if (replyText) {
        await message.channel.send({ content: replyText }).catch((err) => {
          console.error('AutoReply Send Error:', err);
        });
      }
    }

    // 3) رسالة تلقائية بعد كل رسالة في الروم المحدّد
    const afterMsgCmd = message.client.commands?.get('aftermsg');
    if (afterMsgCmd && typeof afterMsgCmd.getChannelMessage === 'function') {
      const afterText = afterMsgCmd.getChannelMessage(message.guild.id, message.channel.id);
      if (afterText) {
        await message.channel.send({ content: afterText }).catch((err) => {
          console.error('AfterMsg Send Error:', err);
        });
      }
    }
  }
};
