/**
 * Shared deduplication for attendance messages.
 * Used by both live handler and backfill to prevent duplicate entries.
 */

const path = require('path');
const fs = require('fs');
const config = require('./config');

let ids = new Set();
let dirty = false;

function getFilePath() {
    return path.resolve(process.cwd(), config.processedIdsFile);
}

function load() {
    const file = getFilePath();
    if (!fs.existsSync(file)) {
        ids = new Set();
        return;
    }
    try {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        ids = new Set(Array.isArray(data) ? data : data.ids || []);
    } catch {
        ids = new Set();
    }
}

function has(key) {
    if (ids.size === 0) load();
    return ids.has(key);
}

function add(key) {
    ids.add(key);
    dirty = true;
}

function save() {
    if (!dirty) return;
    const file = getFilePath();
    fs.writeFileSync(file, JSON.stringify({ ids: [...ids] }, null, 2), 'utf8');
    dirty = false;
}

// Load on first require
load();

function size() {
    return ids.size;
}

module.exports = { load, has, add, save, size };
