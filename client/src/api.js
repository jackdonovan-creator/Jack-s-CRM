const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  // Dashboard
  getDashboard: (params = {}) => request(`/dashboard?${new URLSearchParams(params)}`),
  getManagerDashboard: (params = {}) => request(`/dashboard/manager?${new URLSearchParams(params)}`),
  getCeoDashboard: (params = {}) => request(`/dashboard/ceo?${new URLSearchParams(params)}`),
  getCeoDashboardDetail: (params = {}) => request(`/dashboard/ceo/detail?${new URLSearchParams(params)}`),
  getToday: (params = {}) => request(`/today?${new URLSearchParams(params)}`),
  getTodayCall: (id) => request(`/today/calls/${id}`),
  addClientToCall: (id, data) => request(`/today/calls/${id}/clients`, { method: 'POST', body: data }),
  search: (q, role) => request(`/search?${new URLSearchParams({ q, role: role || '' })}`),

  // Business development (prospective manufacturers to sign)
  getProspectMeta: () => request('/prospects/meta'),
  getProspects: (params = {}) => request(`/prospects?${new URLSearchParams(params)}`),
  getProspectSummary: (params = {}) => request(`/prospects/summary?${new URLSearchParams(params)}`),
  createProspect: (data) => request('/prospects', { method: 'POST', body: data }),
  updateProspect: (id, data) => request(`/prospects/${id}`, { method: 'PUT', body: data }),
  signProspect: (id, data) => request(`/prospects/${id}/sign`, { method: 'POST', body: data }),
  deleteProspect: (id, userId) => request(`/prospects/${id}?user_id=${userId}`, { method: 'DELETE' }),

  // Client newsletters (marketing)
  getNewsletterMeta: () => request('/newsletters/meta'),
  getNewsletters: () => request('/newsletters'),
  getNewsletter: (id) => request(`/newsletters/${id}`),
  getNewsletterPreview: (id, contactId) => request(`/newsletters/${id}/preview?${new URLSearchParams(contactId ? { contact_id: contactId } : {})}`),
  previewNewsletterDraft: (id, data) => request(`/newsletters/${id}/preview`, { method: 'POST', body: data }),
  createNewsletter: (data) => request('/newsletters', { method: 'POST', body: data }),
  updateNewsletter: (id, data) => request(`/newsletters/${id}`, { method: 'PUT', body: data }),
  deleteNewsletter: (id, userId) => request(`/newsletters/${id}?user_id=${userId}`, { method: 'DELETE' }),
  sendNewsletter: (id, userId) => request(`/newsletters/${id}/send`, { method: 'POST', body: { user_id: userId } }),
  draftNewsletterRepEmails: (id, userId) => request(`/newsletters/${id}/rep-emails`, { method: 'POST', body: { user_id: userId } }),
  setNewsletterOptOut: (contactId, userId, optedOut) => request(`/newsletters/contacts/${contactId}/opt-out`, { method: 'PUT', body: { user_id: userId, opted_out: optedOut } }),

  // Accounts
  getAccounts: (params = {}) => request(`/accounts?${new URLSearchParams(params)}`),
  getAccount: (id, userId) => request(`/accounts/${id}${userId ? `?user_id=${userId}` : ''}`),
  setKeyAccount: (id, userId, key) => request(`/accounts/${id}/key`, { method: 'PUT', body: { user_id: userId, key } }),
  createAccount: (data) => request('/accounts', { method: 'POST', body: data }),
  updateAccount: (id, data) => request(`/accounts/${id}`, { method: 'PUT', body: data }),
  deleteAccount: (id) => request(`/accounts/${id}`, { method: 'DELETE' }),
  generateAccountReport: async (id, preparedBy) => {
    const res = await fetch(`${BASE}/reports/account/${id}/pptx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prepared_by: preparedBy }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Report generation failed'); }
    return res.blob();
  },

  // Contacts
  getContacts: (params = {}) => request(`/contacts?${new URLSearchParams(params)}`),
  getContact: (id) => request(`/contacts/${id}`),
  createContact: (data) => request('/contacts', { method: 'POST', body: data }),
  updateContact: (id, data) => request(`/contacts/${id}`, { method: 'PUT', body: data }),
  deleteContact: (id) => request(`/contacts/${id}`, { method: 'DELETE' }),

  // Opportunities
  getOpportunities: (params = {}) => request(`/opportunities?${new URLSearchParams(params)}`),
  getOpportunity: (id) => request(`/opportunities/${id}`),
  getOpportunityRecommendations: (id) => request(`/opportunities/${id}/recommendations`),
  getPipeline: (params = {}) => request(`/opportunities/pipeline?${new URLSearchParams(params)}`),
  createOpportunity: (data) => request('/opportunities', { method: 'POST', body: data }),
  updateOpportunity: (id, data) => request(`/opportunities/${id}`, { method: 'PUT', body: data }),
  deleteOpportunity: (id) => request(`/opportunities/${id}`, { method: 'DELETE' }),
  addOpportunityProduct: (id, data) => request(`/opportunities/${id}/products`, { method: 'POST', body: data }),
  updateOpportunityProduct: (id, productRowId, data) => request(`/opportunities/${id}/products/${productRowId}`, { method: 'PUT', body: data }),
  deleteOpportunityProduct: (id, productRowId) => request(`/opportunities/${id}/products/${productRowId}`, { method: 'DELETE' }),
  addOpportunityClient: (id, data) => request(`/opportunities/${id}/clients`, { method: 'POST', body: data }),
  deleteOpportunityClient: (id, clientId) => request(`/opportunities/${id}/clients/${clientId}`, { method: 'DELETE' }),

  // Activities
  getActivities: (params = {}) => request(`/activities?${new URLSearchParams(params)}`),
  getActivity: (id) => request(`/activities/${id}`),
  createActivity: (data) => request('/activities', { method: 'POST', body: data }),
  updateActivity: (id, data) => request(`/activities/${id}`, { method: 'PUT', body: data }),
  deleteActivity: (id) => request(`/activities/${id}`, { method: 'DELETE' }),

  // Products
  getProducts: (params = {}) => request(`/products?${new URLSearchParams(params)}`),
  getProduct: (id) => request(`/products/${id}`),
  createProduct: (data) => request('/products', { method: 'POST', body: data }),
  updateProduct: (id, data) => request(`/products/${id}`, { method: 'PUT', body: data }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // Manufacturers
  getManufacturers: (params = {}) => request(`/manufacturers?${new URLSearchParams(params)}`),
  setManufacturerAreas: (id, division_ids) => request(`/manufacturers/${id}/areas`, { method: 'PUT', body: { division_ids } }),
  getManufacturer: (id) => request(`/manufacturers/${id}`),
  createManufacturer: (data) => request('/manufacturers', { method: 'POST', body: data }),
  updateManufacturer: (id, data) => request(`/manufacturers/${id}`, { method: 'PUT', body: data }),
  deleteManufacturer: (id) => request(`/manufacturers/${id}`, { method: 'DELETE' }),

  // Distributors
  getDistributors: (params = {}) => request(`/distributors?${new URLSearchParams(params)}`),
  getDistributor: (id) => request(`/distributors/${id}`),
  createDistributor: (data) => request('/distributors', { method: 'POST', body: data }),
  updateDistributor: (id, data) => request(`/distributors/${id}`, { method: 'PUT', body: data }),
  deleteDistributor: (id) => request(`/distributors/${id}`, { method: 'DELETE' }),

  // Campaigns
  getCampaigns: (params = {}) => request(`/campaigns?${new URLSearchParams(params)}`),
  getCampaign: (id) => request(`/campaigns/${id}`),
  createCampaign: (data) => request('/campaigns', { method: 'POST', body: data }),
  updateCampaign: (id, data) => request(`/campaigns/${id}`, { method: 'PUT', body: data }),
  deleteCampaign: (id) => request(`/campaigns/${id}`, { method: 'DELETE' }),
  addCampaignRecipients: (id, data) => request(`/campaigns/${id}/recipients`, { method: 'POST', body: data }),
  removeCampaignRecipient: (campaignId, recipientId) => request(`/campaigns/${campaignId}/recipients/${recipientId}`, { method: 'DELETE' }),
  generateCampaignEmails: (id, data) => request(`/campaigns/${id}/generate-emails`, { method: 'POST', body: data }),

  // Campaign Emails (personalized outreach drafts for reps)
  getCampaignEmails: (params = {}) => request(`/campaign-emails?${new URLSearchParams(params)}`),
  updateCampaignEmail: (id, data) => request(`/campaign-emails/${id}`, { method: 'PUT', body: data }),
  sendCampaignEmail: (id) => request(`/campaign-emails/${id}/send`, { method: 'POST', body: {} }),
  discardCampaignEmail: (id) => request(`/campaign-emails/${id}`, { method: 'DELETE' }),
  getCampaignEmailStats: () => request('/campaign-emails/stats'),

  // Communication Hub
  getCommsSummary: (userId) => request(`/comms/summary?user_id=${userId}`),
  getResponses: (params = {}) => request(`/comms/replies?${new URLSearchParams(params)}`),
  updateResponse: (id, data) => request(`/comms/replies/${id}`, { method: 'PUT', body: data }),
  draftResponseReply: (id, userId) => request(`/comms/replies/${id}/draft`, { method: 'POST', body: { user_id: userId } }),
  sendResponseReply: (id, data) => request(`/comms/replies/${id}/send`, { method: 'POST', body: data }),
  getCampaignResponses: () => request('/comms/campaign-responses'),
  getMyReport: (userId, period) => request(`/comms/my-report?${new URLSearchParams({ user_id: userId, period })}`),
  getFollowUps: (userId) => request(`/comms/followups?user_id=${userId}`),
  draftFollowUp: (key, userId) => request('/comms/followups/draft', { method: 'POST', body: { key, user_id: userId } }),
  sendFollowUp: (data) => request('/comms/followups/send', { method: 'POST', body: data }),
  markFollowUp: (data) => request('/comms/followups/mark', { method: 'POST', body: data }),
  getTeamFollowUps: (userId) => request(`/comms/team?user_id=${userId}`),
  searchRecipients: (q) => request(`/comms/recipients?${new URLSearchParams({ q })}`),
  composeEmail: (data) => request('/comms/compose', { method: 'POST', body: data }),
  emailMyReport: (userId, period) => request('/comms/my-report/email', { method: 'POST', body: { user_id: userId, period } }),

  // Trade Shows
  getTradeShows: (params = {}) => request(`/trade-shows?${new URLSearchParams(params)}`),
  getTradeShow: (id) => request(`/trade-shows/${id}`),
  createTradeShow: (data) => request('/trade-shows', { method: 'POST', body: data }),
  updateTradeShow: (id, data) => request(`/trade-shows/${id}`, { method: 'PUT', body: data }),
  deleteTradeShow: (id) => request(`/trade-shows/${id}`, { method: 'DELETE' }),
  addTradeShowAttendee: (id, data) => request(`/trade-shows/${id}/attendees`, { method: 'POST', body: data }),
  removeTradeShowAttendee: (showId, attendeeId) => request(`/trade-shows/${showId}/attendees/${attendeeId}`, { method: 'DELETE' }),
  updateTradeShowAttendee: (showId, attendeeId, data) => request(`/trade-shows/${showId}/attendees/${attendeeId}`, { method: 'PUT', body: data }),

  // Generate Leads
  getLeads: (params = {}) => request(`/leads?${new URLSearchParams(params)}`),
  generateLeads: (data) => request('/leads/generate', { method: 'POST', body: data }),
  dayLeadOptions: (data) => request('/leads/day-options', { method: 'POST', body: data }),
  addDayLead: (data) => request('/leads/day', { method: 'POST', body: data }),
  acceptLead: (id, data = {}) => request(`/leads/${id}/accept`, { method: 'POST', body: data }),
  dismissLead: (id, reason) => request(`/leads/${id}/dismiss`, { method: 'POST', body: { reason } }),
  updateAccountMenu: (id, menu_text) => request(`/accounts/${id}/menu`, { method: 'PUT', body: { menu_text } }),
  addTradeShowProduct: (id, data) => request(`/trade-shows/${id}/products`, { method: 'POST', body: data }),
  removeTradeShowProduct: (showId, productId) => request(`/trade-shows/${showId}/products/${productId}`, { method: 'DELETE' }),

  // Goals
  getGoals: (params = {}) => request(`/goals?${new URLSearchParams(params)}`),
  getActuals: (params = {}) => request(`/goals/actuals?${new URLSearchParams(params)}`),
  createGoal: (data) => request('/goals', { method: 'POST', body: data }),
  updateGoal: (id, data) => request(`/goals/${id}`, { method: 'PUT', body: data }),
  deleteGoal: (id) => request(`/goals/${id}`, { method: 'DELETE' }),

  // Reports
  getManufacturerReport: (id, params = {}) => request(`/reports/manufacturer/${id}?${new URLSearchParams(params)}`),
  generateManufacturerReport: async (id, period, preparedBy) => {
    const res = await fetch(`${BASE}/reports/manufacturer/${id}/pptx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period, prepared_by: preparedBy }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || 'Report generation failed'); }
    return res.blob();
  },

  // Users
  getUsers: () => request('/users'),
  getDivisions: () => request('/users/divisions'),

  // Sales Targets
  getSalesTargets: (params = {}) => request(`/sales-targets?${new URLSearchParams(params)}`),
  getAllSalesTargets: (params = {}) => request(`/sales-targets/all?${new URLSearchParams(params)}`),
  upsertSalesTarget: (data) => request('/sales-targets', { method: 'PUT', body: data }),

  // Operator Call Targets
  getOperatorTargets: (params = {}) => request(`/operator-targets?${new URLSearchParams(params)}`),
  createOperatorTarget: (data) => request('/operator-targets', { method: 'POST', body: data }),
  patchOperatorTarget: (id, data) => request(`/operator-targets/${id}`, { method: 'PATCH', body: data }),
  updateOperatorTarget: (id, data) => request(`/operator-targets/${id}`, { method: 'PUT', body: data }),
  deleteOperatorTarget: (id) => request(`/operator-targets/${id}`, { method: 'DELETE' }),
  patchInitiativeClient: (id, data) => request(`/operator-targets/client/${id}`, { method: 'PATCH', body: data }),
  ensureClientOpportunity: (id) => request(`/operator-targets/client/${id}/opportunity`, { method: 'POST', body: {} }),
  getInitiativeRecommendations: (id) => request(`/operator-targets/${id}/recommendations`),
  addInitiativeClient: (id, data) => request(`/operator-targets/${id}/clients`, { method: 'POST', body: data }),
  deleteInitiativeClient: (id) => request(`/operator-targets/client/${id}`, { method: 'DELETE' }),
  getSegments: () => request('/initiatives/segments'),
  suggestInitiativeProducts: (params) => request(`/initiatives/suggest-products?${new URLSearchParams(params)}`),
  getInitiatives: (params = {}) => request(`/initiatives?${new URLSearchParams(params)}`),
  getInitiative: (id, params = {}) => request(`/initiatives/${id}?${new URLSearchParams(params)}`),
  createInitiative: (data) => request('/initiatives', { method: 'POST', body: data }),
  updateInitiative: (id, data) => request(`/initiatives/${id}`, { method: 'PUT', body: data }),
  deleteInitiative: (id) => request(`/initiatives/${id}`, { method: 'DELETE' }),
  findInitiativeOperators: (id, data = {}) => request(`/initiatives/${id}/find-operators`, { method: 'POST', body: data }),
  saveInitiativeAccounts: (id, operators) => request(`/initiatives/${id}/accounts`, { method: 'POST', body: { operators } }),
  splitInitiative: (id, divisionId) => request(`/initiatives/${id}/split`, { method: 'POST', body: { division_id: divisionId } }),
  patchInitiativeAccount: (id, data) => request(`/initiatives/accounts/${id}`, { method: 'PATCH', body: data }),
  deleteInitiativeAccount: (id) => request(`/initiatives/accounts/${id}`, { method: 'DELETE' }),
  getInitiativePlanning: (params = {}) => request(`/operator-targets/planning?${new URLSearchParams(params)}`),
  createPlannedInitiative: (data) => request('/operator-targets/planning', { method: 'POST', body: data }),
  skipPlanningOperator: (data) => request('/operator-targets/planning/skip', { method: 'POST', body: data }),
  addOpportunityProduct: (oppId, data) => request(`/opportunities/${oppId}/products`, { method: 'POST', body: data }),
  deleteOpportunityProduct: (oppId, productRowId) => request(`/opportunities/${oppId}/products/${productRowId}`, { method: 'DELETE' }),

  // Sales Logs (structured activity logging)
  getSalesLogs: (params = {}) => request(`/sales-logs?${new URLSearchParams(params)}`),
  getSalesLog: (id) => request(`/sales-logs/${id}`),
  createSalesLog: (data) => request('/sales-logs', { method: 'POST', body: data }),
  updateSalesLog: (id, data) => request(`/sales-logs/${id}`, { method: 'PUT', body: data }),
  deleteSalesLog: (id) => request(`/sales-logs/${id}`, { method: 'DELETE' }),

  // Email Drafts (AI-generated weekly summaries)
  getEmailDrafts: (params = {}) => request(`/email-drafts?${new URLSearchParams(params)}`),
  generateEmailDraft: (data) => request('/email-drafts/generate', { method: 'POST', body: data }),
  updateEmailDraft: (id, data) => request(`/email-drafts/${id}`, { method: 'PUT', body: data }),
  sendEmailDraft: (id, approverId) => request(`/email-drafts/${id}/send`, { method: 'POST', body: { approver_id: approverId } }),
  getRecapStatus: () => request('/email-drafts/recap-status'),
  runWeeklyRecaps: (data = {}) => request('/email-drafts/run-weekly', { method: 'POST', body: data }),
  discardEmailDraft: (id) => request(`/email-drafts/${id}`, { method: 'DELETE' }),
  getEmailDraftStats: () => request('/email-drafts/stats/manager'),

  // Recap My Day inbox (typed, dictated, emailed or texted recaps awaiting review)
  getRecapChannels: () => request('/recaps/channels'),
  getRecaps: (params = {}) => request(`/recaps?${new URLSearchParams(params)}`),
  createRecap: (data) => request('/recaps', { method: 'POST', body: data }),
  retryRecap: (id, data = {}) => request(`/recaps/${id}/retry`, { method: 'POST', body: data }),
  saveRecap: (id, data) => request(`/recaps/${id}/save`, { method: 'POST', body: data }),
  dismissRecap: (id) => request(`/recaps/${id}/dismiss`, { method: 'POST', body: {} }),
  updateUser: (id, data) => request(`/users/${id}`, { method: 'PATCH', body: data }),

  // Samples: registry, baseline, log, orders to manufacturer reps, Monday walkthrough
  getSampleItems: (params = {}) => request(`/samples/items?${new URLSearchParams(params)}`),
  createSampleItem: (data) => request('/samples/items', { method: 'POST', body: data }),
  updateSampleItem: (id, data) => request(`/samples/items/${id}`, { method: 'PATCH', body: data }),
  adjustSampleItem: (id, data) => request(`/samples/items/${id}/adjust`, { method: 'POST', body: data }),
  getSampleLog: (params = {}) => request(`/samples/log?${new URLSearchParams(params)}`),
  getSampleOrders: (params = {}) => request(`/samples/orders?${new URLSearchParams(params)}`),
  createSampleOrder: (data) => request('/samples/orders', { method: 'POST', body: data }),
  updateSampleOrder: (id, data) => request(`/samples/orders/${id}`, { method: 'PUT', body: data }),
  sendSampleOrder: (id, approverId) => request(`/samples/orders/${id}/send`, { method: 'POST', body: { approver_id: approverId } }),
  receiveSampleOrder: (id, data) => request(`/samples/orders/${id}/receive`, { method: 'POST', body: data }),
  cancelSampleOrder: (id, userId) => request(`/samples/orders/${id}/cancel`, { method: 'POST', body: { user_id: userId } }),
  getConsolidatedOrders: () => request('/samples/consolidated'),
  previewConsolidatedOrder: (mfrId, standing) => request(`/samples/consolidated/${mfrId}/preview`, { method: 'POST', body: { standing } }),
  sendConsolidatedOrder: (mfrId, data) => request(`/samples/consolidated/${mfrId}/send`, { method: 'POST', body: data }),
  getSampleSummary: () => request('/samples/summary'),
  getPullList: (week) => request(`/samples/pull-list${week ? `?week=${week}` : ''}`),
  markPulled: (data) => request('/samples/pull-list/mark', { method: 'POST', body: data }),
  sendPullList: (data) => request('/samples/pull-list/send', { method: 'POST', body: data }),
  getWalkthroughs: () => request('/samples/walkthroughs'),
  getWalkthrough: (id) => request(`/samples/walkthroughs/${id}`),
  uploadWalkthrough: (data) => request('/samples/walkthroughs', { method: 'POST', body: data }),
  applyWalkthroughCounts: (id, data) => request(`/samples/walkthroughs/${id}/apply-counts`, { method: 'POST', body: data }),
  draftWalkthroughReorders: (id, data) => request(`/samples/walkthroughs/${id}/draft-reorders`, { method: 'POST', body: data }),

  // AI utilities
  parseSalesLog: (data) => request('/ai/parse-sales-log', { method: 'POST', body: data }),
  parseDayRecap: (data) => request('/ai/parse-day-recap', { method: 'POST', body: data }),
  parseSalesDayRecap: (data) => request('/ai/parse-sales-day-recap', { method: 'POST', body: data }),
  draftInitiativeEmail: (data) => request('/ai/draft-initiative-email', { method: 'POST', body: data }),
  draftDistributorEmail: (data) => request('/ai/draft-distributor-email', { method: 'POST', body: data }),
  draftOpportunityEmail: (data) => request('/ai/draft-opportunity-email', { method: 'POST', body: data }),
  draftText: (data) => request('/ai/draft-text', { method: 'POST', body: data }),

  // Client Manager
  getClientManagerDashboard: (params = {}) => request(`/dashboard/client-manager?${new URLSearchParams(params)}`),
  getClientManagerDivisions: (params = {}) => request(`/dashboard/client-manager/divisions?${new URLSearchParams(params)}`),
  getClientManagerTargets: (params = {}) => request(`/client-manager-targets?${new URLSearchParams(params)}`),
  upsertClientManagerTarget: (data) => request('/client-manager-targets/upsert', { method: 'POST', body: data }),
  deleteClientManagerTarget: (id) => request(`/client-manager-targets/${id}`, { method: 'DELETE' }),
  getDivisions: () => request('/users/divisions'),

  // Team Email
  generateTeamEmail: (data) => request('/team-email/generate', { method: 'POST', body: data }),
  getTeamEmailDrafts: (params = {}) => request(`/team-email?${new URLSearchParams(params)}`),
  deleteTeamEmailDraft: (id) => request(`/team-email/${id}`, { method: 'DELETE' }),

  // Distributor Initiatives
  getDistributorInitiatives: (params = {}) => request(`/distributor-initiatives?${new URLSearchParams(params)}`),
  createDistributorInitiative: (data) => request('/distributor-initiatives', { method: 'POST', body: data }),
  patchDistributorInitiative: (id, data) => request(`/distributor-initiatives/${id}`, { method: 'PATCH', body: data }),
  deleteDistributorInitiative: (id) => request(`/distributor-initiatives/${id}`, { method: 'DELETE' }),
  addDistributorInitiativeProduct: (id, data) => request(`/distributor-initiatives/${id}/products`, { method: 'POST', body: data }),
  patchDistributorInitiativeProduct: (productId, data) => request(`/distributor-initiatives/products/${productId}`, { method: 'PATCH', body: data }),
  deleteDistributorInitiativeProduct: (productId) => request(`/distributor-initiatives/products/${productId}`, { method: 'DELETE' }),
};
