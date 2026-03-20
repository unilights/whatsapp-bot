/**
 * Parses attendance messages.
 * Expected structure from HR requirements:
 * Types: "Late", "Leaving early", "Going out"
 * Examples:
 * "Late today 10:15"
 * "Leaving early at 5"
 * "Going out for work"
 */

const parseMessage = (text) => {
    const lowerText = text.toLowerCase();
    
    let type = "Unknown";
    let typeKeyword = "";

    // 1. Determine Type
    if (lowerText.includes("late")) {
        type = "Late";
        typeKeyword = "late";
    } else if (lowerText.includes("leave") || lowerText.includes("leaving") || lowerText.includes("early")) {
        type = "Leaving Early";
        typeKeyword = "leav";
    } else if (lowerText.includes("out") || lowerText.includes("going")) {
        type = "Going Out";
        typeKeyword = "out";
    }

    if (type === "Unknown") {
        return null; // Ignore messages that don't match attendance criteria
    }

    // 2. Extract Time
    // Match common time formats like 10:15, 10.15, 5, 5pm, 08:30 am
    // Regex explanation:
    // \b(?:1[0-2]|0?[1-9])[:.][0-5][0-9]\s*(?:am|pm)?\b   -> 10:15 am
    // \b(?:1[0-2]|0?[1-9])\s*(?:am|pm)\b                -> 5 pm, 5pm
    // \b(?:2[0-3]|[01]?[0-9])[:.][0-5][0-9]\b           -> 22:15, 10:15
    // (?<=\bat\s+|^|after\s+)(?:1[0-2]|0?[1-9])\b       -> generic numbers following "at" like "at 5"
    let time = null;
    const timeMatch = text.match(/\b((?:[01]?[0-9]|2[0-3])[:.][0-5][0-9](?:\s*(?:am|pm))?|(?:1[0-2]|0?[1-9])\s*(?:am|pm)|(?<=\bat\s+)(?:1[0-2]|0?[1-9]))\b/i);
    
    if (timeMatch && timeMatch[1]) {
        time = timeMatch[1].trim();
    } else {
        // Fallback: look for "by X mins"
        const minMatch = lowerText.match(/\bby\s+(\d+)\s*min/);
        if (minMatch && minMatch[1]) {
            time = `${minMatch[1]} mins`;
        }
    }

    // 3. Keep full text as Notes
    const notes = text.trim();

    return {
        type,
        time,
        notes
    };
};

module.exports = { parseMessage };
