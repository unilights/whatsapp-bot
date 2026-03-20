const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const config = require('./config');
const { parseMessage } = require('./parser');
const { appendAttendanceRow } = require('./sheets');

function startWhatsAppClient() {
    const client = new Client({
        authStrategy: new LocalAuth(),
        puppeteer: {
            args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
        webVersionCache: {
            type: 'remote',
            remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.2412.54.html',
        }
    });

    client.on('qr', (qr) => {
        console.log('[WhatsApp] Scan this QR code in WhatsApp to log in:');
        qrcode.generate(qr, { small: true });
    });

    client.on('ready', () => {
        console.log('[WhatsApp] Client is ready!');
    });

    client.on('message_create', async (msg) => {
        // We comment this out during testing so you can trigger the bot yourself!
        // if (msg.fromMe) return;

        try {
            const chat = await msg.getChat();
            
            // Allow processing if it's the target group
            if (chat.isGroup && chat.name === config.targetGroupName) {
                const parsed = parseMessage(msg.body);
                
                if (parsed) {
                    const contact = await msg.getContact();
                    const name = contact.pushname || contact.name || 'Unknown';
                    const phone = contact.number;
                    const date = new Date().toISOString().split('T')[0];

                    const rowData = {
                        date,
                        name,
                        phone,
                        type: parsed.type,
                        time: parsed.time,
                        notes: parsed.notes
                    };

                    console.log(`[WhatsApp] Parsed attendance for ${name}: [${parsed.type}]`);
                    
                    // Fire and forget appending to Google Sheets
                    appendAttendanceRow(rowData).catch(console.error);
                }
            }
        } catch (error) {
            console.error('[WhatsApp] Error processing message:', error);
        }
    });

    client.initialize();
}

module.exports = { startWhatsAppClient };
