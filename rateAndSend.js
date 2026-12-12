const { EmbedBuilder, Events } = require('discord.js');

function registerRateAndSend(client) {
  client.on(Events.InteractionCreate, async (i) => {
    try {
      if (!i.guild || !i.isChatInputCommand()) return;

      if (i.commandName === 'rate') {
        const stars = i.options.getInteger('stars', true);
        const comment = i.options.getString('comment') || 'No comment provided.';
        const starIcons = '⭐'.repeat(stars);

        const emb = new EmbedBuilder()
          .setTitle('New Rating')
          .setColor(0xf59e0b)
          .addFields(
            { name: 'Rating', value: `${starIcons} (${stars}/5)`, inline: true },
            { name: 'By', value: i.user.toString(), inline: true },
            { name: 'Comment', value: comment }
          );

        return i.reply({ embeds: [emb] });
      }

      if (i.commandName === 'send') {
        const text = i.options.getString('message', true);
        const ch = i.options.getChannel('channel') || i.channel;

        if (!ch || !ch.isTextBased()) {
          return i.reply({ content: 'Invalid channel.', ephemeral: true });
        }

        await ch.send(text);
        return i.reply({ content: `Message sent to ${ch.toString()}`, ephemeral: true });
      }
    } catch (err) {
      console.error('Rate/Send error:', err);
      const payload = { content: 'Error executing command.', ephemeral: true };
      if (i.replied || i.deferred) return i.followUp(payload).catch(() => {});
      return i.reply(payload).catch(() => {});
    }
  });
}

module.exports = { registerRateAndSend };

