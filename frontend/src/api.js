const API_BASE =
  window.location.protocol === 'https:'
    ? '/api/v1'
    : `http://${window.location.hostname}:8001/api/v1`;

async function request(path, options = {}) {
  const token = localStorage.getItem('nx_token');
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  login: async (email, password = 'hrms2026') => {
    const res = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (res?.access_token) localStorage.setItem('nx_token', res.access_token);
    return res;
  },
  bootstrap: (country = 'ALL') => request(`/bootstrap?country=${encodeURIComponent(country)}`),
  createCompany: (payload) => request('/companies', { method: 'POST', body: JSON.stringify(payload) }),
  updateCompany: (id, payload) => request(`/companies/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  activateCompany: (id) => request(`/companies/${id}/activate`, { method: 'PATCH' }),
  createEmployee: (payload) => request('/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (id, payload) => request(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  duplicateEmployee: (id) => request(`/employees/${id}/duplicate`, { method: 'POST' }),
  deleteEmployee: (id) => request(`/employees/${id}`, { method: 'DELETE' }),
  createDepartment: (payload) => request('/departments', { method: 'POST', body: JSON.stringify(payload) }),
  createJob: (payload) => request('/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  toggleJobPublish: (id) => request(`/jobs/${id}/toggle`, { method: 'PATCH' }),
  createDevice: (payload) => request('/devices', { method: 'POST', body: JSON.stringify(payload) }),
  updateAttendance: (id, payload) => request(`/attendance/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateSettings: (payload) => request('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  createUser: (payload) => request('/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (id, payload) => request(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  createLeaveAllocation: (payload) => request('/leave-allocations', { method: 'POST', body: JSON.stringify(payload) }),
  createHoliday: (payload) => request('/holidays', { method: 'POST', body: JSON.stringify(payload) }),
  updateWorkEntryState: (id, state) => request(`/work-entries/${id}/state?state=${encodeURIComponent(state)}`, { method: 'PATCH' }),
  simulatePayroll: (payload) => request('/payroll/simulate', { method: 'POST', body: JSON.stringify(payload) }),
  updateSeparationState: (id, state) => request(`/separations/${id}/state?state=${encodeURIComponent(state)}`, { method: 'PATCH' }),
  punchAttendance: (payload) => request('/attendance/punch', { method: 'POST', body: JSON.stringify(payload) }),
  syncDevice: (id) => request(`/devices/${id}/sync`, { method: 'POST' }),
  createLeave: (payload) => request('/leaves', { method: 'POST', body: JSON.stringify(payload) }),
  actionLeave: (id, action, remark = '') =>
    request(`/leaves/${id}/action`, { method: 'PATCH', body: JSON.stringify({ action, remark }) }),
  runPayroll: (country_code, period_label) =>
    request('/payroll/run', { method: 'POST', body: JSON.stringify({ country_code, period_label }) }),
  updatePayslipState: (id, state) =>
    request(`/payroll/${id}/state?state=${encodeURIComponent(state)}`, { method: 'PATCH' }),
  createApplicant: (payload) =>
    request('/recruitment/applicants', { method: 'POST', body: JSON.stringify(payload) }),
  moveApplicantStage: (id, stage) =>
    request(`/recruitment/applicants/${id}/stage?stage=${encodeURIComponent(stage)}`, { method: 'PATCH' }),
  createExpense: (payload) => request('/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpenseState: (id, state) =>
    request(`/expenses/${id}/state?state=${encodeURIComponent(state)}`, { method: 'PATCH' }),
  createTimesheet: (payload) => request('/timesheets', { method: 'POST', body: JSON.stringify(payload) }),
  createSeparation: (payload) => request('/separations', { method: 'POST', body: JSON.stringify(payload) }),
  getChatter: (model, resId) => request(`/chatter/${encodeURIComponent(model)}/${resId}`),
  postChatter: (payload) => request('/chatter', { method: 'POST', body: JSON.stringify(payload) }),
  getRbacConfig: () => request('/rbac/config'),
  updateRbacConfig: (payload) => request('/rbac/config', { method: 'PUT', body: JSON.stringify(payload) }),
  getWorkflowsConfig: () => request('/workflows/config'),
  updateWorkflowsConfig: (payload) => request('/workflows/config', { method: 'PUT', body: JSON.stringify(payload) }),
  createAttendanceCorrection: (payload) => request('/attendance-corrections', { method: 'POST', body: JSON.stringify(payload) }),
  actionAttendanceCorrection: (id, action) => request(`/attendance-corrections/${id}/action`, { method: 'PATCH', body: JSON.stringify({ action }) }),
  getAuditLogs: () => request('/audit-logs'),
  markNotificationsRead: () => request('/notifications/read-all', { method: 'POST' }),
  getMyInbox: () => request('/approvals/my-inbox'),
  actionApproval: (module, recordId, action, comments = '') =>
    request(`/approvals/${module}/${recordId}/action`, { method: 'POST', body: JSON.stringify({ action, comments }) }),
};
