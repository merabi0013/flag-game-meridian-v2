/**
 * Admin calls. Nothing here decides who is an admin: every database function
 * checks that itself (see supabase/schema.sql).
 */
import { getSupabase } from './supabase';

export class AdminApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(name, args) {
  const supabase = await getSupabase();
  if (!supabase) throw new AdminApiError('No server configured.', 0);
  const { data, error, status } = await supabase.rpc(name, args);
  if (error) throw new AdminApiError(error.message, error.code === '42501' ? 403 : status);
  return data;
}

export const fetchOverview = () => call('admin_overview');
export const fetchUsers = ({ search = '', page = 1, pageSize = 20 } = {}) =>
  call('admin_users', { p_search: search, p_page: page, p_size: pageSize });
export const setUserStatus = (id, status) => call('admin_set_status', { p_user: id, p_status: status });
export const deleteUser = (id) => call('admin_delete_user', { p_user: id });
export const fetchAuditLog = (limit = 25) => call('admin_audit', { p_limit: limit });
