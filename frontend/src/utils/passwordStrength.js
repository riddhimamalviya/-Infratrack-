export const evaluatePasswordStrength = (password = '') => {
  const pwd = String(password || '');
  const checks = [
    { key: 'length', label: 'at least 8 characters', passed: pwd.length >= 8 },
    { key: 'upper', label: 'one uppercase letter (A-Z)', passed: /[A-Z]/.test(pwd) },
    { key: 'lower', label: 'one lowercase letter (a-z)', passed: /[a-z]/.test(pwd) },
    { key: 'number', label: 'one number (0-9)', passed: /[0-9]/.test(pwd) },
    {
      key: 'special',
      label: 'one special character (!@#$...)',
      passed: /[^A-Za-z0-9]/.test(pwd),
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const missing = checks.filter((c) => !c.passed).map((c) => c.label);

  let level = 'Weak';
  let color = '#dc2626';
  let percent = 33;

  if (passedCount === 5) {
    level = 'Strong';
    color = '#059669';
    percent = 100;
  } else if (passedCount >= 3 && pwd.length >= 6) {
    level = 'Medium';
    color = '#d97706';
    percent = 66;
  }

  return {
    level,
    color,
    percent,
    passedCount,
    isStrong: missing.length === 0,
    missing,
    checks,
  };
};
