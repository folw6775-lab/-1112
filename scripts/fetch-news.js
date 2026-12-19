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

  // ТОЛЬКО РУССКИЕ ИСТОЧНИКИ
  const feeds = [
    'https://lenta.ru/rss/news',
    'https://rbc.ru/v10/rss/mainnews.xml',
    'https://tass.ru/rss/v2.xml'
  ];

  for (const url of feeds) {
    try {
      const feed = await parser.parseURL(url);
      for (const item of feed.items.slice(0, 5)) {
        const exists = await channelRef.collection('messages')
          .where('link', '==', item.link).limit(1).get();
        if (exists.empty) {
          let text = '📰 *' + item.title + '*\n\n' + (item.contentSnippet || item.content || '').substring(0, 500);
          
          let imageUrl = null;
          if (item.enclosure && item.enclosure.url) {
            imageUrl = item.enclosure.url;
          } else if (item['media:content'] && item['media:content'].$ && item['media:content'].$.url) {
            imageUrl = item['media:content'].$.url;
          } else if (item['media:thumbnail'] && item['media:thumbnail'].$ && item['media:thumbnail'].$.url) {
            imageUrl = item['media:thumbnail'].$.url;
          }

          if (imageUrl) {
            await channelRef.collection('messages').add({
              type: 'image',
              data: imageUrl,
              senderUid: BOT_UID,
              senderName: BOT_NAME,
              ts: admin.firestore.FieldValue.serverTimestamp(),
              link: item.link,
              isBot: true,
              status: 'sent'
            });
          }

          text += '\n\n🔗 ' + item.link;

          await channelRef.collection('messages').add({
            type: 'text',
            text: text,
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
