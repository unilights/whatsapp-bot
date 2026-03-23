const path = require('path');
const express = require('express');
const config = require('./config');
const qrState = require('./qr-state');
const { getAttendance, getEmployees, getStats } = require('./attendance-store');
const { ping } = require('./db');

const app = express();

// Serve the Unilights UI from /public
app.use(express.static(path.join(__dirname, '../public')));

function requireLinkSecret(req, res, next) {
    if (!config.linkPageSecret) return next();
    const secret = req.query.secret;
    if (secret !== config.linkPageSecret) {
        return res.status(401).json({ error: 'Invalid or missing secret' });
    }
    next();
}

app.get('/health', async (req, res) => {
    const status = qrState.getStatus();
    const dbOk = await ping();
    res.json({
        status: 'ok',
        whatsapp: status.status,
        mongodb: dbOk ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString(),
    });
});

app.get('/link/status', requireLinkSecret, (req, res) => {
    res.json(qrState.getStatus());
});

app.get('/link', requireLinkSecret, (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Link WhatsApp - Unilights Attendance Bot</title>
    <style>
        * { box-sizing: border-box; }
        body { font-family: system-ui, sans-serif; max-width: 400px; margin: 2rem auto; padding: 0 1rem; text-align: center; }
        h1 { font-size: 1.25rem; color: #075E54; }
        .qr { margin: 1.5rem 0; }
        .qr img { max-width: 100%; border: 1px solid #ddd; border-radius: 8px; padding: 8px; }
        .status { color: #666; margin: 1rem 0; }
        .success { color: #128C7E; font-weight: bold; }
        .refresh { font-size: 0.9rem; color: #888; margin-top: 1rem; }
    </style>
</head>
<body>
    <h1>🌟 Unilights — Link WhatsApp Device</h1>
    <div id="content">
        <p class="status">Loading...</p>
    </div>
    <p class="refresh">Open WhatsApp on your phone → Settings → Linked Devices → Link a Device</p>
    <script>
        const secret = new URLSearchParams(window.location.search).get('secret');
        const qs = secret ? '?secret=' + encodeURIComponent(secret) : '';
        async function poll() {
            try {
                const r = await fetch('/link/status' + qs);
                const d = await r.json();
                const c = document.getElementById('content');
                if (d.status === 'ready') {
                    c.innerHTML = '<p class="status success">✅ WhatsApp is linked! <a href="/">Open Dashboard</a></p>';
                    return;
                }
                if (d.status === 'qr' && d.qrDataUrl) {
                    c.innerHTML = '<div class="qr"><img src="' + d.qrDataUrl + '" alt="QR Code"></div><p class="status">Scan this QR code with WhatsApp</p>';
                    setTimeout(poll, 2500);
                    return;
                }
                c.innerHTML = '<p class="status">Connecting... please wait.</p>';
            } catch (e) {
                document.getElementById('content').innerHTML = '<p class="status">Error loading status. Retrying...</p>';
            }
            setTimeout(poll, 2500);
        }
        poll();
    </script>
</body>
</html>`);
});

// ─── Analytics API ───────────────────────────────────────────────────────────

app.get('/api/employees', async (req, res) => {
    try {
        const result = await getEmployees();
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/stats', async (req, res) => {
    try {
        const result = await getStats({ date: req.query.date });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/attendance', async (req, res) => {
    try {
        const { date, phone, type, page, limit } = req.query;
        const result = await getAttendance({
            date,
            phone,
            type,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? Math.min(parseInt(limit, 10), 500) : 100,
        });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/status', async (req, res) => {
    const waStatus = qrState.getStatus();
    const dbOk = await ping();
    res.json({
        whatsapp: waStatus.status,
        mongodb: dbOk ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString(),
    });
});

function startApi() {
    app.listen(config.port, () => {
        console.log(`[${new Date().toISOString()}] [API] Running on port ${config.port}`);
        if (config.linkPageSecret) {
            console.log(`[${new Date().toISOString()}] [API] /link requires ?secret=YOUR_SECRET`);
        } else {
            console.log(`[${new Date().toISOString()}] [API] /link is public. Set LINK_PAGE_SECRET for production.`);
        }
    });
}

module.exports = { startApi };
