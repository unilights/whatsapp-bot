const { getDb } = require('./db');

function log(level, msg) {
    console.log(`[${new Date().toISOString()}] [AttendanceStore] [${level}]`, msg);
}

async function saveAttendance(rowData) {
    const db = getDb();
    if (!db) return null;
    try {
        const doc = { ...rowData, savedAt: new Date() };
        const result = await db.collection('attendance').insertOne(doc);
        return result.insertedId;
    } catch (err) {
        log('ERROR', `Failed to save: ${err.message}`);
        return null;
    }
}

async function getAttendance({ date, phone, type, page = 1, limit = 100 } = {}) {
    const db = getDb();
    if (!db) return { records: [], total: 0, mongoEnabled: false };

    const filter = {};
    if (date) filter.date = date;
    if (phone) filter.phone = phone;
    if (type && type !== 'all') filter.type = type;

    const skip = (page - 1) * limit;
    const [records, total] = await Promise.all([
        db.collection('attendance').find(filter).sort({ savedAt: -1 }).skip(skip).limit(limit).toArray(),
        db.collection('attendance').countDocuments(filter),
    ]);
    return { records, total, mongoEnabled: true };
}

async function getEmployees() {
    const db = getDb();
    if (!db) return { employees: [], mongoEnabled: false };

    const employees = await db.collection('attendance').aggregate([
        {
            $group: {
                _id: '$phone',
                name: { $last: '$name' },
                phone: { $first: '$phone' },
                lastType: { $last: '$type' },
                lastSeen: { $max: '$savedAt' },
                totalRecords: { $sum: 1 },
            },
        },
        { $sort: { lastSeen: -1 } },
    ]).toArray();
    return { employees, mongoEnabled: true };
}

async function getStats({ date } = {}) {
    const db = getDb();
    if (!db) return { stats: null, mongoEnabled: false };

    const today = new Date().toISOString().split('T')[0];
    const filterDate = date || today;

    const [byType, totalToday, totalMonth] = await Promise.all([
        db.collection('attendance').aggregate([
            { $match: { date: filterDate } },
            { $group: { _id: '$type', count: { $sum: 1 } } },
        ]).toArray(),
        db.collection('attendance').countDocuments({ date: filterDate }),
        db.collection('attendance').countDocuments({ month: filterDate.slice(0, 7) }),
    ]);

    const typeMap = {};
    byType.forEach(t => { typeMap[t._id] = t.count; });

    return {
        mongoEnabled: true,
        stats: {
            date: filterDate,
            totalToday,
            totalMonth,
            late: typeMap['Late'] || 0,
            wfh: typeMap['WFH'] || 0,
            absent: typeMap['Absent'] || 0,
            reaching: typeMap['Reaching'] || 0,
            onSite: (typeMap['Site Visit'] || 0) + (typeMap['Client Meeting'] || 0),
            byType,
        },
    };
}

module.exports = { saveAttendance, getAttendance, getEmployees, getStats };
