export const OWNER_EMAIL = 'canyone2@naver.com';
export const ACCESS_ROOT = 'accountAccess';
export const STAFF_ROLES = ['treasurer', 'director', 'auditor'];

export function resolveRole(user, grant) {
    if (!user) return 'visitor';
    if (user.email === OWNER_EMAIL) return 'owner';
    if (STAFF_ROLES.includes(grant?.role) && grant.email === user.email) return grant.role;
    return 'pending';
}

export function canManage(role) {
    return role === 'owner' || role === 'treasurer';
}

export function canManageMatch(role) {
    return role === 'owner' || role === 'director';
}

export function canSignAudit(role) {
    return role === 'auditor';
}

export function getAuditIdentity(user, grant) {
    return resolveRole(user, grant) === 'auditor' && user.emailVerified === true &&
        typeof grant.name === 'string' && grant.name.trim()
        ? { uid:user.uid, name:grant.name, email:user.email } : null;
}

export function canViewSignedAudits(role) {
    return canManage(role) || canSignAudit(role);
}

export function canRequest(user, request, role) {
    return !!user?.uid && role === 'pending' && (!request || ['rejected', 'revoked'].includes(request.status));
}
