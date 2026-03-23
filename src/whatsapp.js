const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const qrcodeToDataUrl = require('qrcode').toDataURL;
const config = require('./config');
const { parseMessage } = require('./parser');
const { appendAttendanceRow } = require('./sheets');
const { saveAttendance } = require('./attendance-store');
const { runBackfill, getMessageKey } = require('./backfill');
const processedIds = require('./processed-ids');
const qrState = require('./qr-state');

function log(level, msg, ...args) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [WhatsApp] [${level}]`, msg, ...args);
}

function startWhatsAppClient() {
    qrState.setConnecting();

    const client = new Client({
        authStrategy: new LocalAuth(),
        puppeteer: {
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--no-first-run',
                '--no-zygote',
                '--single-process',
            ],
        },
        // Removed webVersionCache: known to cause "Execution context was destroyed" during init
    });

    client.on('qr', async (qr) => {
        log('INFO', 'QR code received. Scan at /link or in terminal.');
        qrcode.generate(qr, { small: true });
        try {
            const dataUrl = await qrcodeToDataUrl(qr, { width: 300, margin: 2 });
            qrState.setQr(dataUrl);
        } catch (err) {
            log('ERROR', 'Failed to generate QR data URL:', err.message);
        }
    });

    client.on('ready', () => {
        log('INFO', 'Client is ready!');
        qrState.setReady();
        runBackfill(client).catch((err) => {
            log('ERROR', 'Backfill failed:', err.message);
        });
        log('INFO', 'Orchestrator ready: live + backfill');
    });

    client.on('auth_failure', () => {
        log('ERROR', 'Authentication failed.');
        qrState.setDisconnected();
    });

    client.on('disconnected', () => {
        log('WARN', 'Client disconnected.');
        qrState.setDisconnected();
    });

    client.on('message_create', async (msg) => {
        try {
            const chat = await msg.getChat();

            if (chat.isGroup && chat.name === config.targetGroupName) {
                const key = getMessageKey(msg);
                if (processedIds.has(key)) return;

                const parsed = parseMessage(msg.body);
                const contact = await msg.getContact();
                const name = contact.pushname || contact.name || 'Unknown';
                const phone = contact.number || '';
                const date = new Date().toISOString().split('T')[0];
                const month = date.slice(0, 7);

                const ARRIVING = ['Late', 'Reaching', 'Site Visit', 'Client Meeting'];
                const LEAVING = ['Going Out', 'Leaving Early'];

                let rowData;
                if (parsed) {
                    const inTime = ARRIVING.includes(parsed.type) ? (parsed.time || '') : '';
                    const outTime = LEAVING.includes(parsed.type) ? (parsed.time || '') : '';
                    rowData = {
                        date, month, name, phone,
                        type: parsed.type,
                        time: parsed.time,
                        inTime, outTime,
                        notes: parsed.notes,
                    };
                    log('INFO', `Parsed attendance for ${name}: [${parsed.type}]`);
                } else {
                    rowData = {
                        date, month, name, phone,
                        type: 'Note',
                        time: null,
                        inTime: '',
                        outTime: '',
                        notes: (msg.body || '').trim(),
                    };
                    log('INFO', `Logged note for ${name}`);
                }

                await appendAttendanceRow(rowData);
                await saveAttendance(rowData);
                processedIds.add(key);
                processedIds.save();
            }
        } catch (error) {
            log('ERROR', 'Error processing message:', error.message);
        }
    });

    client.initialize();
}

module.exports = { startWhatsAppClient };
