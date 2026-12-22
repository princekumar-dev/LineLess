const TOKEN_KEY = 'lineless_token';
const USER_KEY = 'lineless_user';

export function setAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event('authStateChanged'));
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event('authStateChanged'));
}

export function isStaffOrAdmin(user) {
  return user && ['admin', 'staff'].includes(user.role);
}

export function getRoleLabel(role) {
  if (role === 'admin') return 'Administrator';
  if (role === 'staff') return 'Counter Staff';
  return 'Student';
}
