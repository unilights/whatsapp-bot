const { google } = require('googleapis');
const config = require('./config');

let sheets;

async function getAuth() {
    if (!config.credentialsPath || !config.sheetId) {
        throw new Error("Missing Google Sheets Config (SHEET_ID or GOOGLE_APPLICATION_CREDENTIALS)");
    }

    const auth = new google.auth.GoogleAuth({
        keyFile: config.credentialsPath,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });

    const client = await auth.getClient();
    sheets = google.sheets({ version: 'v4', auth: client });
}

async function appendAttendanceRow(data) {
    if (!sheets) await getAuth();
    
    // Date | Employee Name | Phone Number | Type | Time | Notes | Timestamp
    const values = [
        [
            data.date,          // YYYY-MM-DD
            data.name,          // John Doe
            data.phone,         // +1234567890
            data.type,          // Late / Leaving Early / Going out
            data.time || '',    // 10:15
            data.notes || '',   // "Late today 10:15"
            new Date().toISOString() // Exact Timestamp
        ]
    ];

    const resource = { values };
    const range = `${config.sheetName}!A:G`; 

    try {
        await sheets.spreadsheets.values.append({
            spreadsheetId: config.sheetId,
            range,
            valueInputOption: 'USER_ENTERED',
            resource,
        });
        console.log(`[Sheets] Successfully appended row for ${data.name}`);
    } catch (error) {
        console.error("[Sheets] Failed to append row:", error.message);
        throw error;
    }
}

module.exports = { appendAttendanceRow };
