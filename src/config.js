require('dotenv').config();
const fs = require('fs');

// Support Google credentials as inline JSON string (for AWS Secrets Manager)
// If GOOGLE_CREDENTIALS_JSON is set, write it to a temp file and use that path.
let credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account.json';
const credentialsJson = process.env.GOOGLE_CREDENTIALS_JSON;
if (credentialsJson) {
    const tmpPath = '/tmp/gsa.json';
    try {
        JSON.parse(credentialsJson); // validate JSON
        fs.writeFileSync(tmpPath, credentialsJson, 'utf8');
        credentialsPath = tmpPath;
    } catch {
        console.error('ERROR: GOOGLE_CREDENTIALS_JSON is not valid JSON. Please check the value.');
        process.exit(1);
    }
}

const config = {
    sheetId: process.env.SHEET_ID,
    sheetName: process.env.SHEET_NAME || 'Daily Log',
    credentialsPath,
    targetGroupName: process.env.TARGET_GROUP_NAME || 'Employee Attendance',
    port: parseInt(process.env.PORT || '3000', 10),
    linkPageSecret: process.env.LINK_PAGE_SECRET || null,
    employeeSheetsEnabled: process.env.EMPLOYEE_SHEETS_ENABLED !== 'false',
    backfillLimit: parseInt(process.env.BACKFILL_LIMIT || '500', 10),
    processedIdsFile: process.env.PROCESSED_IDS_FILE || '.processed_ids.json',
    backfillOnStartup: process.env.BACKFILL_ON_STARTUP !== 'false',
    mongodbUri: process.env.MONGODB_URI || null,
};

// Validate required config - fail fast on missing values
const required = [
    { key: 'SHEET_ID', value: config.sheetId },
    { key: 'TARGET_GROUP_NAME', value: config.targetGroupName },
];

for (const { key, value } of required) {
    if (!value || (typeof value === 'string' && value.trim() === '')) {
        console.error(`ERROR: ${key} is required. Please set it in your .env file.`);
        process.exit(1);
    }
}

// Verify service account file exists (only if GOOGLE_CREDENTIALS_JSON was not used)
if (!credentialsJson && !fs.existsSync(credentialsPath)) {
    console.error(`ERROR: Service account file not found at ${credentialsPath}. Set GOOGLE_APPLICATION_CREDENTIALS and ensure the file exists, or set GOOGLE_CREDENTIALS_JSON with the file contents.`);
    process.exit(1);
}

module.exports = config;
