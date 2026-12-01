import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface LoginForm {
  email: string;
  password: string;
}

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@wholesale.local', pass: 'Demo@1234' },
  { label: 'Salesman 1 (Rajesh)', email: 'salesman1@wholesale.local', pass: 'Demo@1234' },
  { label: 'Salesman 2 (Anita)', email: 'salesman2@wholesale.local', pass: 'Demo@1234' },
  { label: 'Customer 1 (Sunrise Supermart)', email: 'customer1@wholesale.local', pass: 'Demo@1234' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>();

  const onSubmit = async (data: LoginForm) => {
    setServerError('');
    try {
      await login(data.email, data.password);
      notify('Signed in successfully', 'success');
      navigate('/');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Login failed'));
    }
  };

  const fillDemo = (email: string, pass: string) => {
    setValue('email', email);
    setValue('password', pass);
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>ChainSync ERP</h1>
        <p style={{ margin: '0 0 20px', color: '#64748b', fontSize: 13 }}>
          Sign in with your Admin, Salesman, or Customer account
        </p>

        {serverError && <div className="alert alert-error">{serverError}</div>}

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              placeholder="admin@wholesale.local"
              {...register('email', { required: 'Email is required' })}
            />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              placeholder="Enter password"
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 6, message: 'Minimum 6 characters' },
              })}
            />
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 6 }}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="demo-box">
          <strong>Seeded Demo Accounts</strong> (click to auto-fill):
          <div className="demo-creds-list">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="demo-cred-btn"
                onClick={() => fillDemo(acc.email, acc.pass)}
              >
                <span>
                  <strong>{acc.label}</strong>
                </span>
                <span style={{ color: '#64748b' }}>{acc.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
