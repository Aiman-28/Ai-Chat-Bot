// Form validation rules used by login, sign-up and the forgot/reset password page
export const vEmail = (v) => !v?.trim() ? 'Email is required' : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? 'Enter a valid email address' : ''
export const vName = (v) => !v?.trim() ? 'Name is required' : v.trim().length < 2 ? 'Name must be at least 2 characters' : !/^[\p{L} .'-]+$/u.test(v.trim()) ? 'Name can only contain letters' : ''
export const vPassword = (v) => !v ? 'Password is required' : v.length < 8 ? 'Password must be at least 8 characters' : !/[A-Za-z]/.test(v) || !/\d/.test(v) ? 'Use letters and at least one number' : ''
export const vLoginPassword = (v) => !v ? 'Password is required' : ''
export const vConfirm = (v, pw) => !v ? 'Please confirm your password' : v !== pw ? 'Passwords do not match' : ''
// password strength 0-4 (length, upper case, number, symbol)
export const strength = (p = '') => { let s = 0; if (p.length >= 8) s++; if (/[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return p ? Math.max(s, 1) : 0 }
