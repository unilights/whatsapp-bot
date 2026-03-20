require('dotenv').config();

const config = {
    sheetId: process.env.SHEET_ID,
    sheetName: process.env.SHEET_NAME || 'Daily Log',
    credentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account.json',
    targetGroupName: process.env.TARGET_GROUP_NAME || 'Employee Attendance',
    port: process.env.PORT || 3000
};

// Validate required config
if (!config.sheetId) {
    console.warn("WARNING: SHEET_ID is not set in environment variables. Google Sheets integration will fail.");
}

module.exports = config;
