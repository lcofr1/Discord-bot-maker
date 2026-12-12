const express = require('express');
const { ChannelType } = require('discord.js');

const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function registerDashboard(client, state) {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(express.json());

  app.get('/api/state', (req, res) => {
    const guild = client.guilds.cache.first();
    const channels = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildText)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];
    const roles = guild
      ? guild.roles.cache
          .filter((r) => !r.managed && r.id !== guild.id)
          .map((r) => ({ id: r.id, name: r.name }))
      : [];

    res.json({
      online: Boolean(client.user),
      tag: client.user ? client.user.tag : 'Starting...',
      ping: client.ws.ping || 0,
      guildsCount: client.guilds.cache.size,
      membersCount: guild ? guild.memberCount || 0 : 0,
      channels,
      roles,
      cfg: state.cfg,
    });
  });

  app.post('/api/settings', (req, res) => {
    const b = req.body || {};
    if (typeof b.channelId === 'string') state.cfg.channelId = b.channelId;
    if (typeof b.roleId === 'string') state.cfg.roleId = b.roleId;
    if (typeof b.title === 'string' && b.title.trim()) state.cfg.title = b.title.trim();
    if (typeof b.desc === 'string' && b.desc.trim()) state.cfg.desc = b.desc.trim();
    if (typeof b.welcome === 'string' && b.welcome.trim()) state.cfg.welcome = b.welcome.trim();
    res.json({ ok: true });
  });

  app.post('/api/send-message', async (req, res) => {
    try {
      const { channelId, message } = req.body || {};
      if (!channelId || !message || !String(message).trim()) {
        return res.status(400).json({ ok: false, error: 'Channel and message required' });
      }
      const ch = await client.channels.fetch(channelId).catch(() => null);
      if (!ch || !ch.isTextBased()) {
        return res.status(400).json({ ok: false, error: 'Channel not found' });
      }
      await ch.send(String(message).trim());
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ ok: false, error: 'Send failed' });
    }
  });

  app.get('/', (req, res) => {
    const statusText = client.user ? `Online (${esc(client.user.tag)})` : 'Starting...';
    const guild = client.guilds.cache.first();

    const chList = guild
      ? guild.channels.cache
          .filter((c) => c.type === ChannelType.GuildText)
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

    const roleList = guild
      ? guild.roles.cache
          .filter((r) => !r.managed && r.id !== guild.id)
          .map((r) => ({ id: r.id, name: r.name }))
      : [];

    const chOpts =
      '<option value="">Current channel</option>' +
      chList
        .map((c) => `<option value="${esc(c.id)}" ${c.id === state.cfg.channelId ? 'selected' : ''}>#${esc(c.name)}</option>`)
        .join('');

    const sendChOpts = chList
      .map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}</option>`)
      .join('');

    const roleOpts =
      '<option value="">No role mention</option>' +
      roleList
        .map((r) => `<option value="${esc(r.id)}" ${r.id === state.cfg.roleId ? 'selected' : ''}>@${esc(r.name)}</option>`)
        .join('');

    res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Bot Dashboard</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, sans-serif; background: #0b1120; color: #f8fafc; padding: 16px; }
    .wrap { max-width: 780px; margin: auto; }
    .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; background: #111827; padding: 16px; border-radius: 14px; border: 1px solid #1f2937; }
    .badge { background: #1e293b; color: #38bdf8; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 12px; }
    .stat { background: #111827; padding: 14px; border-radius: 12px; border: 1px solid #1f2937; text-align: center; }
    .stat b { display: block; font-size: 18px; color: #60a5fa; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 12px; }
    @media (min-width: 700px) { .grid { grid-template-columns: 1fr 1fr; } }
    .card { background: #111827; padding: 16px; border-radius: 14px; border: 1px solid #1f2937; }
    h3 { margin: 0 0 10px; font-size: 16px; }
    label { display: block; margin-top: 10px; font-size: 13px; color: #cbd5e1; }
    input, select, textarea { width: 100%; padding: 9px 10px; margin-top: 5px; border-radius: 8px; border: 1px solid #334155; background: #0b1120; color: #fff; font-size: 14px; }
    button { margin-top: 12px; width: 100%; padding: 10px 14px; border: 0; border-radius: 8px; background: #2563eb; color: #fff; font-weight: 700; cursor: pointer; }
    button:hover { background: #1d4ed8; }
    .msg { margin-top: 8px; font-size: 13px; min-height: 18px; color: #4ade80; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <h3 style="margin:0;">Pro-Style Control Panel</h3>
        <div style="font-size:13px;color:#94a3b8;margin-top:4px;">Status: ${statusText}</div>
      </div>
      <span class="badge">Ping: ${client.ws.ping || 0}ms</span>
    </div>

    <div class="stats">
      <div class="stat">Servers<b>${client.guilds.cache.size}</b></div>
      <div class="stat">Members<b>${guild ? guild.memberCount || 0 : 0}</b></div>
      <div class="stat">Modules<b>Mod + Ticket + Rate/Send</b></div>
    </div>

    <div class="grid">
      <div class="card">
        <h3>Tickets Settings</h3>
        <label>Ticket Panel Channel</label>
        <select id="ch">${chOpts}</select>
        <label>Staff Mention Role</label>
        <select id="rl">${roleOpts}</select>
        <label>Panel Title</label>
        <input id="ti" value="${esc(state.cfg.title)}" />
        <label>Panel Description</label>
        <textarea id="ds" rows="2">${esc(state.cfg.desc)}</textarea>
        <label>Welcome Message ({user})</label>
        <input id="wl" value="${esc(state.cfg.welcome)}" />
        <button type="button" onclick="saveCfg()">Save Settings</button>
        <div id="cfgMsg" class="msg"></div>
      </div>

      <div class="card">
        <h3>Quick Message Sender</h3>
        <label>Target Channel</label>
        <select id="sendCh">${sendChOpts}</select>
        <label>Message Text</label>
        <textarea id="sendTxt" rows="5" placeholder="Write message to send..."></textarea>
        <button type="button" onclick="sendNow()">Send Message</button>
        <div id="sendMsg" class="msg"></div>
      </div>
    </div>
  </div>

  <script>
    async function saveCfg() {
      const el = document.getElementById('cfgMsg');
      const r = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: document.getElementById('ch').value,
          roleId: document.getElementById('rl').value,
          title: document.getElementById('ti').value,
          desc: document.getElementById('ds').value,
          welcome: document.getElementById('wl').value
        })
      });
      el.style.color = r.ok ? '#4ade80' : '#f87171';
      el.textContent = r.ok ? 'Settings saved.' : 'Error saving settings.';
      setTimeout(() => (el.textContent = ''), 2500);
    }

    async function sendNow() {
      const el = document.getElementById('sendMsg');
      const channelId = document.getElementById('sendCh').value;
      const message = document.getElementById('sendTxt').value;
      const r = await fetch('/api/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId, message })
      });
      const data = await r.json().catch(() => ({}));
      el.style.color = r.ok && data.ok ? '#4ade80' : '#f87171';
      el.textContent = r.ok && data.ok ? 'Message sent!' : (data.error || 'Failed to send.');
      if (r.ok && data.ok) document.getElementById('sendTxt').value = '';
      setTimeout(() => (el.textContent = ''), 2500);
    }
  </script>
</body>
</html>`);
  });

  app.listen(PORT, '0.0.0.0', () => console.log(`Dashboard listening on ${PORT}`));
}

module.exports = { registerDashboard };

