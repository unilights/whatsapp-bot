const { google } = require('googleapis');
const config = require('./config');

let sheets;
let sheetsApi;

function log(level, msg, ...args) {
    const ts = new Date().toISOString();
    console.log(`[${ts}] [Sheets] [${level}]`, msg, ...args);
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sanitize employee name for Google Sheets tab name.
 * Max 100 chars, no: * ? : / \ [ ]
 */
function sanitizeSheetName(name) {
    if (!name || typeof name !== 'string') return 'Unknown';
    const sanitized = name.replace(/[*?:/\\[\]]/g, '_').trim().slice(0, 100);
    return sanitized || 'Unknown';
}

function getServiceAccountEmail() {
    try {
        const fs = require('fs');
        const path = require('path');
        const fullPath = path.resolve(process.cwd(), config.credentialsPath);
        const creds = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        return creds.client_email || null;
    } catch {
        return null;
    }
}

async function getAuth() {
    if (!sheets) {
        if (!config.sheetId || !config.credentialsPath) {
            throw new Error('Missing Google Sheets config (SHEET_ID or GOOGLE_APPLICATION_CREDENTIALS)');
        }
        const auth = new google.auth.GoogleAuth({
            keyFile: config.credentialsPath,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });
        const client = await auth.getClient();
        sheets = google.sheets({ version: 'v4', auth: client });
        sheetsApi = sheets.spreadsheets;

        const email = getServiceAccountEmail();
        if (email) {
            log('INFO', `Using service account: ${email}. Share your sheet with this email (Editor).`);
        }
    }
}

async function ensureSheetExists(sheetName) {
    if (!sheetsApi) await getAuth();

    const { data } = await sheetsApi.get({ spreadsheetId: config.sheetId });
    const exists = data.sheets?.some((s) => s.properties.title === sheetName);

    if (!exists) {
        await sheetsApi.batchUpdate({
            spreadsheetId: config.sheetId,
            requestBody: {
                requests: [
                    {
                        addSheet: {
                            properties: {
                                title: sheetName,
                                gridProperties: { rowCount: 1000, columnCount: 8 },
                            },
                        },
                    },
                ],
            },
        });
        await sheetsApi.values.update({
            spreadsheetId: config.sheetId,
            range: `${sheetName}!A1:G1`,
            valueInputOption: 'USER_ENTERED',
            resource: { values: [['Date', 'Month', 'Type', 'In Time', 'Out Time', 'Notes', 'Timestamp']] },
        });
        log('INFO', `Created sheet with headers: ${sheetName}`);
    }
}

async function appendWithRetry(appendFn, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await appendFn();
            return;
        } catch (error) {
            const msg = error.message || '';
            if (msg.includes('does not have permission') || msg.includes('permission')) {
                const email = getServiceAccountEmail();
                log('ERROR', `Attempt ${attempt}/${retries} failed:`, msg);
                log('ERROR', 'Share your Google Sheet with the service account email (Editor). Run the bot to see the email in logs, or check your service account JSON.');
                if (email) log('ERROR', `Service account to share with: ${email}`);
            } else {
                log('ERROR', `Attempt ${attempt}/${retries} failed:`, msg);
            }
            if (attempt < retries) await sleep(2000);
            else throw error;
        }
    }
}

async function appendToDailyLog(data) {
    const values = [[data.date, data.month || data.date?.slice(0, 7) || '', data.name, data.phone, data.type, data.time || '', data.notes || '', new Date().toISOString()]];
    await appendWithRetry(async () => {
        await sheetsApi.values.append({
            spreadsheetId: config.sheetId,
            range: `${config.sheetName}!A:H`,
            valueInputOption: 'USER_ENTERED',
            resource: { values },
        });
    });
}

async function appendToEmployeeSheet(data) {
    if (!config.employeeSheetsEnabled) return;

    const sheetName = sanitizeSheetName(data.name);
    await ensureSheetExists(sheetName);

    const values = [[data.date, data.month || data.date?.slice(0, 7) || '', data.type, data.inTime || '', data.outTime || '', data.notes || '', new Date().toISOString()]];
    await appendWithRetry(async () => {
        await sheetsApi.values.append({
            spreadsheetId: config.sheetId,
            range: `${sheetName}!A:G`,
            valueInputOption: 'USER_ENTERED',
            insertDataOption: 'INSERT_ROWS',
            resource: { values },
        });
    });
}

async function appendAttendanceRow(data) {
    await getAuth();

    await appendToDailyLog(data);
    log('INFO', `Appended to Daily Log for ${data.name}`);

    await appendToEmployeeSheet(data);
    log('INFO', `Appended to employee sheet for ${data.name}`);
}

module.exports = { appendAttendanceRow, appendToDailyLog, appendToEmployeeSheet, sanitizeSheetName };
