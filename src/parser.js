/**
 * Parses attendance messages using configurable keyword matching.
 * Supports: Late, Reaching, Absent, WFH, Site Visit, Client Meeting, Going Out, Leaving Early.
 */

const { TYPE_KEYWORDS } = require('./parser-config');

function parseMessage(text) {
    if (!text || typeof text !== 'string') return null;

    const lowerText = text.toLowerCase().trim();
    const trimmed = text.trim();

    if (lowerText.length < 2) return null;

    // 1. Determine type from keyword matching (first match wins)
    let type = null;
    for (const { type: matchedType, keywords } of TYPE_KEYWORDS) {
        if (keywords.some((kw) => lowerText.includes(kw))) {
            type = matchedType;
            break;
        }
    }

    if (!type) return null;

    // 2. Extract time
    let time = null;
    const timeMatch = trimmed.match(
        /\b((?:[01]?[0-9]|2[0-3])[:.][0-5][0-9](?:\s*(?:am|pm))?|(?:1[0-2]|0?[1-9])\s*(?:am|pm)|(?<=\bat\s+)(?:1[0-2]|0?[1-9]))\b/i
    );
    if (timeMatch && timeMatch[1]) {
        time = timeMatch[1].trim();
    } else {
        const minMatch = lowerText.match(/\bby\s+(\d+)\s*min/);
        if (minMatch && minMatch[1]) {
            time = `${minMatch[1]} mins`;
        }
    }

    return {
        type,
        time,
        notes: trimmed,
    };
}

module.exports = { parseMessage };
