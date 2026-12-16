import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { evaluatePasswordStrength } from '../utils/passwordStrength';

export default function PasswordStrengthField({
  id,
  name = 'password',
  label = 'Password',
  value,
  onChange,
  placeholder = 'Minimum 8 characters',
  showStrength = true,
  withIcon = false,
  inputClassName = 'form-input',
  required = true,
}) {
  const [visible, setVisible] = useState(false);
  const strength = evaluatePasswordStrength(value);

  return (
    <div>
      {label && (
        <label htmlFor={id} className="form-label" style={{ display: 'block', marginBottom: 6 }}>
          {label}
        </label>
      )}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        {withIcon && (
          <LockKeyhole
            size={18}
            style={{
              position: 'absolute',
              left: 12,
              color: '#64748b',
              pointerEvents: 'none',
            }}
          />
        )}
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          className={inputClassName}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          style={{
            width: '100%',
            paddingLeft: withIcon ? 38 : undefined,
            paddingRight: 40,
          }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          style={{
            position: 'absolute',
            right: 10,
            background: 'transparent',
            border: 'none',
            padding: 4,
            cursor: 'pointer',
            color: '#64748b',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>

      {showStrength && value && (
        <div style={{ marginTop: 8 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem',
              marginBottom: 4,
            }}
          >
            <span style={{ color: '#475569' }}>Password strength:</span>
            <strong style={{ color: strength.color }}>{strength.level}</strong>
          </div>
          <div
            style={{
              height: 6,
              background: '#e2e8f0',
              borderRadius: 999,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${strength.percent}%`,
                height: '100%',
                background: strength.color,
                transition: 'width 0.2s ease, background-color 0.2s ease',
              }}
            />
          </div>
          {!strength.isStrong ? (
            <p style={{ margin: '6px 0 0', fontSize: '0.77rem', color: '#b45309', lineHeight: 1.4 }}>
              Add {strength.missing.join(', ')} to make this password strong.
            </p>
          ) : (
            <p style={{ margin: '6px 0 0', fontSize: '0.77rem', color: '#059669' }}>
              Password meets all security requirements.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
