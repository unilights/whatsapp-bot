# WhatsApp Attendance Bot

A production-ready Node.js bot that reads messages from a designated WhatsApp group and automatically logs attendance notes into Google Sheets. Maintains both a **Daily Log** (all entries) and **per-employee sheets** (one tab per employee).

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

3. Create a Google Sheet with a "Daily Log" tab. Add header row: `Date | Month | Employee Name | Phone | Type | Time | Notes | Timestamp`

4. Install dependencies:
   ```bash
   npm install
   ```

## Development & First Run

**Single command:** `npm start` – starts the orchestrator (live messages + automatic backfill).

1. Run `npm start`.
2. First time: Wait for the QR code (terminal or http://localhost:3000/link).
3. Open WhatsApp on the HR device > Settings > Linked Devices > Link a Device.
4. Scan the QR code.
5. Once linked, the bot will:
   - Process **live** messages as they arrive
   - Run **backfill** to import historical messages from the group
   - Write to Daily Log and per-employee sheets

## Testing Walkthrough

### Before You Test – Configuration Checklist

| Item | Where | Action |
|------|-------|--------|
| Google Sheet | Create new or use existing | Create a sheet, add tab "Daily Log", add header row: `Date | Month | Employee Name | Phone | Type | Time | Notes | Timestamp` |
| Service Account | Google Cloud Console | Enable Sheets API, create service account, download JSON |
| Share Sheet | Google Sheets | Share the sheet with the service account email (Editor access) |
| `.env` | Project root | `cp .env.example .env` then set: `SHEET_ID`, `TARGET_GROUP_NAME`, `GOOGLE_APPLICATION_CREDENTIALS` |
| `service-account.json` | Project root | Place the downloaded JSON here (or path in `.env`) |
| WhatsApp Group | Create/use group | Name must **exactly** match `TARGET_GROUP_NAME` (e.g. "Employee Attendance") |
| Add Bot | WhatsApp | Add the bot-linked number to the group |

### Step-by-Step Test

1. **Configure and install**
   ```bash
   cp .env.example .env
   # Edit .env with SHEET_ID, TARGET_GROUP_NAME, GOOGLE_APPLICATION_CREDENTIALS
   # Place service-account.json in project root
   npm install
   ```

2. **First run – link WhatsApp**
   ```bash
   npm start
   ```
   - QR appears in terminal or at http://localhost:3000/link
   - Scan with WhatsApp (Settings > Linked Devices > Link a Device)
   - Wait for "Client is ready!" and "Orchestrator ready: live + backfill"

3. **Verify backfill**
   - Check logs for "Backfill complete. Processed: X, Skipped: Y"
   - Open your Google Sheet: Daily Log should have rows; new tabs per employee should appear

4. **Verify live**
   - Send a message in the group: e.g. `Late today 10:15` or `WFH today`
   - Check logs for "Parsed attendance for [YourName]"
   - Check Daily Log and your employee tab for the new row

5. **Verify deduplication**
   - Restart: `npm start`
   - Backfill should report "Skipped" for already-processed messages
   - No duplicate rows in sheets

### Troubleshooting

- **"Group not found"** – `TARGET_GROUP_NAME` must match the group name exactly (case-sensitive).
- **"Service account file not found"** – Ensure `GOOGLE_APPLICATION_CREDENTIALS` path is correct and the file exists.
- **No rows in sheet** – Verify the sheet is shared with the service account email (Editor).
- **QR every time** – Session not persisting; ensure `.wwebjs_auth/` is not deleted and has write access.

---

## Supported Message Types

The bot recognizes attendance-related keywords and logs them with the appropriate type:

| Type | Example phrases |
|------|-----------------|
| Late | late, running late, reaching late |
| Reaching | reaching, coming, arriving, on the way |
| Absent | absent, on leave, sick leave, not coming |
| WFH | wfh, work from home |
| Site Visit | site visit, on site, field visit |
| Client Meeting | client meeting, client visit, with client |
| Going Out | going out, stepping out, out of office |
| Leaving Early | leaving early, leave early, leaving at |

Time extraction supports formats like `10:15`, `5pm`, `at 5`, `by 10 mins`.

## Sheet Structure

- **Daily Log**: All entries (Date, Month, Name, Phone, Type, Time, Notes, Timestamp)
- **Per-employee sheets**: One tab per employee, created automatically. Columns: Date, Month, Type, In Time, Out Time, Notes, Timestamp. Disable with `EMPLOYEE_SHEETS_ENABLED=false` in `.env`.

## Backfill (Automatic + Optional Manual)

**Automatic:** Backfill runs on every `npm start` by default. It fetches up to 500 historical messages, parses them, and appends to Daily Log and employee sheets. Deduplication is handled via `.processed_ids.json`.

**Manual re-import:** To re-import everything (e.g. after clearing `.processed_ids.json`):
```bash
npm run backfill
```
This creates a temporary client, runs backfill once, and exits.

## Docker (Recommended for Production)

1. Copy `.env.example` to `.env` and fill in your values.
2. Place your Google Service Account JSON as `service-account.json` (or symlink: `ln -s your-file.json service-account.json`).
3. Build and run:
   ```bash
   docker compose up -d --build
   ```
4. Open http://localhost:3000/link for HR to scan the QR code.
5. View logs: `docker compose logs -f whatsapp-bot`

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
