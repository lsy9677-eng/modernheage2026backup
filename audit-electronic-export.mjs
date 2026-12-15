const validId = id => /^[0-9a-f]{32}$/.test(id);
export const closedAt = (motion, now = Date.now()) => {
    if (!motion || motion.archivedAt) return 0;
    const at = motion.closedAt || motion.expiresAt;
    return Number.isSafeInteger(at) && at > 0 && at <= now ? at : 0;
};
export function auditMotionChoices(motions, year, now = Date.now()) {
    return Object.entries(motions || {}).filter(([id, motion]) =>
        validId(id) && closedAt(motion, now) && ['vote', 'sign'].includes(motion.mode) &&
        typeof motion.title === 'string' && (!motion.auditYear || String(motion.auditYear) === String(year)))
        .sort(([, a], [, b]) => closedAt(b, now) - closedAt(a, now));
}
export function publicAuditMotion(id, motions, responses, year, now = Date.now()) {
    const entry = auditMotionChoices(motions, year, now).find(([key]) => key === id);
    if (!entry) return null;
    const [, motion] = entry;
    const counts = { yes: 0, no: 0, abstain: 0, signed: 0 };
    const invited = Object.keys(motion.people || {});
    const choices = motion.mode === 'vote' ? ['yes', 'no', 'abstain'] : ['signed'];
    for (const key of invited) {
        const response = responses?.[key];
        if (choices.includes(response?.choice)) counts[response.choice]++;
    }
    const total = choices.reduce((count, choice) => count + counts[choice], 0);
    if (!total) return null;
    return { title: motion.title, mode: motion.mode, at: closedAt(motion, now), invited: invited.length, total, ...counts };
}
