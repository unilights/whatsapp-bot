# WhatsApp Attendance Bot

A production-ready Node.js bot that reads messages from a designated WhatsApp group and automatically logs attendance notes (Late, Leaving early, Going out) into Google Sheets.

## Prerequisites

1. **Google Cloud Console**: Enable **Google Sheets API** and create a Service Account JSON credential file.
2. **Google Sheets**: Create a Google Sheet and share it with the email address of your newly created Service Account.
3. **Node.js**: v18 or later.

## Setup

1. Copy the `.env.example` file to a `.env` file and populate it with your specific credentials:
   ```bash
   cp .env.example .env
   ```
   - `SHEET_ID`: Look at your Google Sheets URL and copy the long weird string right after `d/`.
   - `TARGET_GROUP_NAME`: Ensure it exactly matches your WhatsApp group name.

2. Ensure your `service-account.json` file is in the root directory (or update the path in `.env`).

3. Install dependencies:
   ```bash
   npm install
   ```

## Development & First Run

You need to run this manually the first time to scan the QR code and login.

```bash
npm start
```
1. Wait for the terminal to display a QR code.
2. Open WhatsApp on the HR device > Settings > Linked Devices > Link a Device.
3. Scan the QR code on the terminal.
4. Once logged in, the session is saved locally in `.wwebjs_auth`.

## Deployment to AWS EC2

It is crucial that this bot is deployed on a Linux VM (like AWS EC2 or DigitalOcean Droplet) and managed via PM2.

1. SSH into the instance and install Node.js and npm.
2. Clone this repo or copy the files over.
3. Install dependencies: `npm install --production`
4. Install system dependencies required by Puppeteer (if running headless Linux):
   ```bash
   sudo apt-get update
   sudo apt-get install -y libxshmfence1 libnss3 libatk-bridge2.0-0 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libasound2
   ```
5. Install PM2:
   ```bash
   npm install -g pm2
   ```
6. Start the process:
   ```bash
   pm2 start src/index.js --name "whatsapp-bot"
   ```
7. To make PM2 start automatically on reboot:
   ```bash
   pm2 startup
   pm2 save
   ```
8. To view logs:
   ```bash
   pm2 logs whatsapp-bot
   ```

## Local Offline Chat History Parsing

To parse past messages exported directly from WhatsApp:
1. Export chat from WhatsApp (without media).
2. Save the `.txt` file locally.
3. Run the script:
   ```bash
   node scripts/parse_history.js path/to/chat.txt
   ```
   This will output the parsed attendance format to the terminal so you can manually import it as a CSV.
