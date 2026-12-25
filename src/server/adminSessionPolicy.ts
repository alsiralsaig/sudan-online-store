/** These routes authenticate using server secrets, never the database snapshot. */
export function isDatabaseIndependentAdminSession(method: string, path: string): boolean {
  return (method === 'POST' && ['/auth/admin/login', '/auth/admin/logout'].includes(path))
    || (method === 'GET' && path === '/auth/admin/me');
}
