const { connect } = require('./db');
const { startApi } = require('./api');
const { startWhatsAppClient } = require('./whatsapp');

async function main() {
    console.log(`[${new Date().toISOString()}] [Main] Starting Unilights WhatsApp Attendance Bot...`);
    await connect();
    startApi();
    startWhatsAppClient();
}

main().catch((err) => {
    console.error(`[${new Date().toISOString()}] [Main] Fatal error:`, err.message);
    process.exit(1);
});
