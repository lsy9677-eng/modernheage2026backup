export const OWNER_EMAIL = 'canyone2@naver.com';
export const OWNER_UID = 'KiGSLePv2NXMuQqBponbsOv88u13';
export const ACCESS_ROOT = 'accountAccess';
export const STAFF_ROLES = ['treasurer', 'director', 'auditor', 'viewer', 'ledgerEditor'];

export function resolveRole(user, grant) {
    if (!user) return 'visitor';
    if (user.uid === OWNER_UID) return 'owner';
    if (STAFF_ROLES.includes(grant?.role) && grant.email === (user.email || '')) return grant.role;
    return 'pending';
}

export function canManage(role) {
    return role === 'owner' || role === 'treasurer';
}

export function canEditLedger(role) {
    return canManage(role) || role === 'ledgerEditor';
}

export function canManageMatch(role) {
    return role === 'owner' || role === 'director';
}

export function canSignAudit(role) {
    return role === 'auditor';
}

export function getAuditIdentity(user, grant) {
    // Auditor authorization comes from the administrator's grant on this account.
    return !!user?.uid && resolveRole(user, grant) === 'auditor' &&
        typeof grant.name === 'string' && grant.name.trim()
        ? { uid:user.uid, name:grant.name, email:user.email } : null;
}

export function canViewSignedAudits(role) {
    return canManage(role) || canSignAudit(role);
}

export function canRequest(user, request, role) {
    return !!user?.uid && role === 'pending' && (!request || ['rejected', 'revoked'].includes(request.status));
}
