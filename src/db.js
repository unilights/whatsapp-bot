const { MongoClient } = require('mongodb');

let client = null;
let db = null;

function log(level, msg) {
    console.log(`[${new Date().toISOString()}] [MongoDB] [${level}]`, msg);
}

async function connect() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        log('WARN', 'MONGODB_URI not set – MongoDB disabled. Data will only go to Google Sheets.');
        return null;
    }
    try {
        client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
        await client.connect();
        db = client.db('whatsapp-bot');
        await db.collection('attendance').createIndex({ date: 1 });
        await db.collection('attendance').createIndex({ phone: 1 });
        await db.collection('attendance').createIndex({ savedAt: -1 });
        log('INFO', 'Connected to MongoDB and indexes ready.');
        return db;
    } catch (err) {
        log('ERROR', `Failed to connect: ${err.message}`);
        client = null;
        db = null;
        return null;
    }
}

function getDb() {
    return db;
}

async function disconnect() {
    if (client) {
        await client.close();
        client = null;
        db = null;
    }
}

async function ping() {
    if (!db) return false;
    try {
        await db.admin().ping();
        return true;
    } catch {
        return false;
    }
}

module.exports = { connect, getDb, disconnect, ping };
