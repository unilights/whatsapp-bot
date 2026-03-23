/**
 * Keyword-to-type mapping for attendance message parsing.
 * Order matters: first match wins. More specific phrases should come first.
 */

const TYPE_KEYWORDS = [
    {
        type: 'Late',
        keywords: ['late', 'running late', 'will be late', 'reaching late', 'coming late'],
    },
    {
        type: 'Absent',
        keywords: ['absent', 'on leave', 'sick leave', 'leave today', "won't come", 'wont come', 'not coming', 'will not come', 'taking leave', 'ill', 'sick', "can't come", 'cant come', 'cannot come', "won't be in", "won't be coming", 'not feeling well'],
    },
    {
        type: 'Reaching',
        keywords: ['reaching', 'reached', 'coming', 'arriving', 'arrived', 'on the way', 'on my way'],
    },
    {
        type: 'WFH',
        keywords: ['wfh', 'work from home', 'working from home', 'woking from home', 'work from home today'],
    },
    {
        type: 'Site Visit',
        keywords: ['site visit', 'on site', 'onsite', 'field visit', 'at site', 'visiting site'],
    },
    {
        type: 'Client Meeting',
        keywords: ['client meeting', 'client visit', 'meeting client', 'with client', 'at client', 'client site', 'customer meeting'],
    },
    {
        type: 'Going Out',
        keywords: ['going out', 'stepping out', 'out for', 'out of office', 'stepped out', 'stepping out for'],
    },
    {
        type: 'Leaving Early',
        keywords: ['leaving early', 'leave early', 'leaving at', 'left early', 'leaving now', 'leaving office', 'left office'],
    },
];

module.exports = { TYPE_KEYWORDS };
