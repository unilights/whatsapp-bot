const fs = require('fs');
const readline = require('readline');
const { parseMessage } = require('../src/parser');

const filePath = process.argv[2];

if (!filePath) {
    console.error("Usage: node scripts/parse_history.js <path-to-chat-export.txt>");
    process.exit(1);
}

async function processFile() {
    const fileStream = fs.createReadStream(filePath);

    const rl = readline.createInterface({
        input: fileStream,
        crlfDelay: Infinity
    });

    console.log("Date | Name | Phone | Type | Time | Notes");
    console.log("--------------------------------------------------------------------------------");

    // Standard WhatsApp export regex: "Date, Time - Sender: Message"
    const messageRegex = /^(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2}(?:\s?[ap]m)?)\s+-\s+([^:]+):\s+(.*)$/i;

    for await (const line of rl) {
        const match = line.match(messageRegex);
        if (match) {
            const date = match[1];
            const sender = match[3];
            const text = match[4];

            // Ignore system messages from WhatsApp
            if (sender.includes('added') || sender.includes('removed') || sender.includes('changed') || sender.includes('created')) {
                continue;
            }

            const parsed = parseMessage(text);
            if (parsed) {
                console.log(`${date} | ${sender.padEnd(15)} | N/A | ${parsed.type.padEnd(15)} | ${(parsed.time || '').padEnd(8)} | ${parsed.notes}`);
            }
        }
    }
}

processFile().catch(console.error);
