const fs = require('fs');
const path = require('path');

function loadEvents(client) {
  const eventsDir = path.resolve(process.cwd(), 'events');

  if (!fs.existsSync(eventsDir)) {
    fs.mkdirSync(eventsDir, { recursive: true });
    console.warn('تم إنشاء مجلد events/ لعدم وجوده.');
    return;
  }

  const eventFiles = fs
    .readdirSync(eventsDir)
    .filter((file) => file.endsWith('.js'));

  let loadedCount = 0;

  for (const file of eventFiles) {
    const filePath = path.join(eventsDir, file);
    delete require.cache[require.resolve(filePath)];
    const event = require(filePath);

    if (!event || !event.name || typeof event.execute !== 'function') {
      console.warn(`تخطي ملف حدث غير مكتمل: ${file}`);
      continue;
    }

    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, client));
    } else {
      client.on(event.name, (...args) => event.execute(...args, client));
    }

    loadedCount++;
  }

  console.log(`تم تحميل ${loadedCount} حدث بنجاح.`);
}

module.exports = {
  loadEvents
};
