/**
 * Shared state for WhatsApp QR code and connection status.
 * Used by whatsapp.js to update state and api.js to serve the /link page.
 */

const states = {
    CONNECTING: 'connecting',
    QR: 'qr',
    READY: 'ready',
    DISCONNECTED: 'disconnected',
};

let currentStatus = states.CONNECTING;
let currentQrDataUrl = null;

function setConnecting() {
    currentStatus = states.CONNECTING;
    currentQrDataUrl = null;
}

function setQr(dataUrl) {
    currentStatus = states.QR;
    currentQrDataUrl = dataUrl;
}

function setReady() {
    currentStatus = states.READY;
    currentQrDataUrl = null;
}

function setDisconnected() {
    currentStatus = states.DISCONNECTED;
    currentQrDataUrl = null;
}

function getStatus() {
    return {
        status: currentStatus,
        qrDataUrl: currentQrDataUrl,
    };
}

module.exports = {
    states,
    setConnecting,
    setQr,
    setReady,
    setDisconnected,
    getStatus,
};
