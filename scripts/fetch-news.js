const admin = require('firebase-admin');
const Parser = require('rss-parser');
const fs = require('fs');

const keyFile = process.env.FIREBASE_KEY_FILE || '/tmp/key.json';
const serviceAccount = JSON.parse(fs.readFileSync(keyFile, 'utf8'));

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();
const parser = new Parser();

const NEWS_ID = 'global_news_channel';
const BOT_UID = 'bot_news_system';
const BOT_NAME = '📰 Новости Мира';

async function run() {
  console.log('Start');
  const channelRef = db.collection('groups').doc(NEWS_ID);
  const doc = await channelRef.get();
  if (!doc.exists) {
    await channelRef.set({
      name: '📰 Новости мира',
      isChannel: true,
      creator: BOT_UID,
      members: [],
      avatar: '',
      lastMsg: 'Канал создан',
      lastTime: new Date().toLocaleTimeString('ru-RU').slice(0,5),
      isNewsBot: true
    });
  }

  const feeds = [
    'https://lenta.ru/rss/news',
    'https://rss.nytimes.com/services/xml/rss/nyt/World.xml'
  ];

  for (const url of feeds) {
    try {
      const feed = await parser.parseURL(url);
      for (const item of feed.items.slice(0, 5)) {
        const exists = await channelRef.collection('messages')
          .where('link', '==', item.link).limit(1).get();
        if (exists.empty) {
          await channelRef.collection('messages').add({
            type: 'text',
            text: '📰 ' + item.title + '\n\n' + (item.contentSnippet || '') + '\n\n🔗 ' + item.link,
            senderUid: BOT_UID,
            senderName: BOT_NAME,
            ts: admin.firestore.FieldValue.serverTimestamp(),
            link: item.link,
            isBot: true,
            status: 'sent'
          });
          console.log('OK', item.title.substring(0, 50));
          await channelRef.update({
            lastMsg: item.title.substring(0, 40),
            lastTime: new Date().toLocaleTimeString('ru-RU').slice(0,5)
          });
        }
      }
    } catch (e) { console.warn('ERR', url, e.message); }
  }
  console.log('Done');
}

run().catch(e => { console.error(e); process.exit(1); });
