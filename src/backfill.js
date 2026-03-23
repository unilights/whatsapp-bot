const config = require('./config');
const { parseMessage } = require('./parser');
const { appendAttendanceRow } = require('./sheets');
const { saveAttendance } = require('./attendance-store');
const processedIds = require('./processed-ids');

function log(level, msg, ...args) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [Backfill] [${level}]`, msg, ...args);
}

function getMessageKey(msg) {
    const id = msg.id && (typeof msg.id === 'object' ? msg.id.id || JSON.stringify(msg.id) : msg.id);
    return `${msg.from}_${msg.author || 'unknown'}_${msg.timestamp}_${id}`;
}

async function runBackfill(client) {
    if (!config.backfillOnStartup) {
        log('INFO', 'Backfill on startup disabled (BACKFILL_ON_STARTUP=false)');
        return;
    }

    log('INFO', `Starting backfill. Target: ${config.targetGroupName}, Limit: ${config.backfillLimit}`);

    processedIds.load();
    log('INFO', `Loaded ${processedIds.size()} previously processed IDs`);

    try {
        const chats = await client.getChats();
        const group = chats.find((c) => c.isGroup && c.name === config.targetGroupName);

        if (!group) {
            log('ERROR', `Group "${config.targetGroupName}" not found. Available: ${chats.filter((c) => c.isGroup).map((c) => c.name).join(', ') || 'none'}`);
            return;
        }

        const messages = await group.fetchMessages({ limit: config.backfillLimit });
        log('INFO', `Fetched ${messages.length} messages`);

        let processed = 0;
        let skipped = 0;

        const ARRIVING = ['Late', 'Reaching', 'Site Visit', 'Client Meeting'];
        const LEAVING = ['Going Out', 'Leaving Early'];

        for (const msg of messages) {
            if (msg.fromMe) continue;
            if (!msg.body || typeof msg.body !== 'string') continue;

            const key = getMessageKey(msg);
            if (processedIds.has(key)) {
                skipped++;
                continue;
            }

            const parsed = parseMessage(msg.body);

            try {
                const contactId = msg.author || msg.from;
                const contact = await client.getContactById(contactId);
                const name = contact?.pushname || contact?.name || contact?.number || 'Unknown';
                const phone = contact?.number || contactId || '';

                const date = new Date(msg.timestamp * 1000).toISOString().split('T')[0];
                const month = date.slice(0, 7);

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
                    log('INFO', `Processed: ${name} - ${parsed.type} (${date})`);
                } else {
                    rowData = {
                        date, month, name, phone,
                        type: 'Note',
                        time: null,
                        inTime: '',
                        outTime: '',
                        notes: (msg.body || '').trim(),
                    };
                    log('INFO', `Processed note: ${name} (${date})`);
                }

                await appendAttendanceRow(rowData);
                await saveAttendance(rowData);
                processedIds.add(key);
                processed++;
            } catch (err) {
                log('ERROR', `Failed to process message:`, err.message);
            }
        }

        processedIds.save();
        log('INFO', `Backfill complete. Processed: ${processed}, Skipped: ${skipped}`);
    } catch (err) {
        log('ERROR', 'Backfill failed:', err.message);
        throw err;
    }
}

module.exports = { runBackfill, getMessageKey };
