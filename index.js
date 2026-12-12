const { AttachmentBuilder } = require('discord.js');

// ضع هذا داخل معالج interaction.commandName === 'makebot'
try {
  if (!interaction.guild || interaction.user.id !== interaction.guild.ownerId) {
    return interaction.reply({
      content: '❌ هذا الأمر متاح **لمالك السيرفر فقط**.',
      ephemeral: true,
    });
  }

  const botName = interaction.options.getString('name', true);
  const type = interaction.options.getString('type', true);
  const files = buildGeneratedFiles(botName, type);

  const indexAttachment = new AttachmentBuilder(
    Buffer.from(files.indexJs, 'utf8'),
    { name: 'index.js' }
  );

  const pkgAttachment = new AttachmentBuilder(
    Buffer.from(files.packageJson, 'utf8'),
    { name: 'package.json' }
  );

  return interaction.reply({
    content: `✅ تم توليد ملفات البوت **${botName}** (${BOT_TYPES[type] || type}) بنجاح.`,
    files: [indexAttachment, pkgAttachment],
    ephemeral: true,
  });
} catch (err) {
  console.error('❌ Error inside /makebot:', err);
  const msg = { content: '❌ حدث خطأ أثناء توليد أو إرسال الملفات.', ephemeral: true };
  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(msg).catch(() => {});
  }
  return interaction.reply(msg).catch(() => {});
}
