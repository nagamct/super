export const COMPANY = {
  name: 'Supermart Pvt Ltd',
  address: '123 Market Road, Chennai - 600001',
  gstin: '33ABCDE1234F1Z5',
  state_code: '33' // Tamil Nadu
};

export const AUTH = {
  // Simple demo user; replace with DB or LDAP in production
  users: [{ username: 'admin', password: 'admin123' }],
  jwtSecret: 'supermart-secret-please-change',
  tokenExpiry: '8h'
};
