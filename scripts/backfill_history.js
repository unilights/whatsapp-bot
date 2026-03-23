#!/usr/bin/env node
/**
 * Standalone backfill script. Use when you want to re-import without restarting the bot.
 * Creates its own WhatsApp client, connects, then runs backfill.
 *
 * Usage: node scripts/backfill_history.js
 *
 * Note: The main bot (npm start) runs backfill automatically on startup.
 * Use this script only for manual re-imports (e.g. after clearing .processed_ids.json).
 */

require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const { runBackfill } = require('../src/backfill');

function log(level, msg, ...args) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [Backfill CLI] [${level}]`, msg, ...args);
}

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
});

client.on('ready', async () => {
    try {
        await runBackfill(client);
        await client.destroy();
        process.exit(0);
    } catch (err) {
        log('ERROR', 'Backfill failed:', err.message);
        await client.destroy();
        process.exit(1);
    }
});

client.on('qr', (qr) => {
    log('WARN', 'QR received. Link the bot first: run "npm start", scan QR, then run this script.');
    qrcode.generate(qr, { small: true });
});

client.initialize();
