const express = require('express');
const config = require('./config');

const app = express();

app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function startApi() {
    app.listen(config.port, () => {
        console.log(`[API] Health check server running on port ${config.port}`);
    });
}

module.exports = { startApi };
