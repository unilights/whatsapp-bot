const { startApi } = require('./api');
const { startWhatsAppClient } = require('./whatsapp');

console.log("Starting WhatsApp Attendance Bot...");
startApi();
startWhatsAppClient();
