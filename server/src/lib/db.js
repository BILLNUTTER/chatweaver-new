import { MongoClient, GridFSBucket } from 'mongodb';
import { config } from '../config.js';

let client;
let db;

export async function connectDb() {
  if (!config.mongoUri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  client = new MongoClient(config.mongoUri, { maxPoolSize: 20, serverSelectionTimeoutMS: 10000 });
  await client.connect();
  db = client.db(config.dbName);
  await ensureIndexes(db);
  return db;
}

export const getDb = () => {
  if (!db) throw new Error('Database is not connected.');
  return db;
};
export const col = (name) => getDb().collection(name);
export const mediaBucket = () => new GridFSBucket(getDb(), { bucketName: 'media' });

async function ensureIndexes(d) {
  const unique = { unique: true };
  await Promise.all([
    d.collection('users').createIndex({ id: 1 }, unique),
    d.collection('users').createIndex({ email: 1 }, unique),
    d.collection('users').createIndex({ username: 1 }, unique),
    d.collection('users').createIndex({ phone: 1 }, unique),
    d.collection('conversations').createIndex({ id: 1 }, unique),
    d.collection('conversations').createIndex({ key: 1 }, unique),
    d.collection('conversations').createIndex({ participants: 1, last_message_at: -1 }),
    d.collection('messages').createIndex({ id: 1 }, unique),
    d.collection('messages').createIndex({ conversation_id: 1, created_at: 1 }),
    d.collection('messages').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    d.collection('media').createIndex({ id: 1 }, unique),
    d.collection('media').createIndex({ expires_at: 1 }),
    d.collection('statuses').createIndex({ id: 1 }, unique),
    d.collection('statuses').createIndex({ user_id: 1, expires_at: 1 }),
    d.collection('status_views').createIndex({ status_id: 1, viewer_id: 1 }, unique),
    d.collection('notifications').createIndex({ recipient_id: 1, created_at: -1 }),
    d.collection('notification_replies').createIndex({ notification_id: 1, recipient_id: 1 }, unique),
    d.collection('admin_chat_threads').createIndex({ recipient_id: 1 }, unique),
    d.collection('admin_chat_messages').createIndex({ thread_id: 1, created_at: 1 }),
    d.collection('admin_chat_messages').createIndex({ created_at: 1 }, { expireAfterSeconds: 72 * 3600 }),
    d.collection('user_reports').createIndex({ id: 1 }, unique),
    d.collection('user_reports').createIndex({ status: 1, created_at: -1 }),
    d.collection('admin_audit_logs').createIndex({ created_at: -1 }),
    d.collection('auth_challenges').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
  ]);
}
