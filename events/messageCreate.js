const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  WebhookClient
} = require('discord.js');

const TARGET_CHANNEL_ID = 'ضع_آيدي_الروم_هنا';
const WEBHOOK_URL = 'ضع_رابط_الويب_هوك_هنا';

const webhook = new WebhookClient({ url: WEBHOOK_URL });

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    if (message.author.bot || message.webhookId) return;
    if (!message.guild || message.channel.id !== TARGET_CHANNEL_ID) return;

    const content = message.content?.trim();
    if (!content) return;

    const authorId = message.author.id;
    const displayName = message.member?.displayName || message.author.username;
    const avatarURL = message.author.displayAvatarURL({ extension: 'png', size: 256 });

    // حذف رسالة العضو الأصلية
    await message.delete().catch(() => {});

    // أزرار الإدارة تحت الرسالة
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

    // إرسال رسالة عادية عبر الويب هوك بنفس الاسم والأفاتار + منشن تحته + أزرار الإدارة
    await webhook
      .send({
        username: displayName,
        avatarURL,
        content: `${content}\n<@${authorId}>`,
        components: [row]
      })
      .catch((err) => console.error('Webhook Send Error:', err));
  }
};
