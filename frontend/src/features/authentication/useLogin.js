import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/authContext';
import { authAPI } from '@/services/api';

export function useLogin() {
  const navigate = useNavigate();
  const { login } = useAuth();

  // Form state
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await authAPI.login(email, password, code);

      if (response.data.success) {
        // Store auth and redirect
        login(response.data.user, response.data.token);
        navigate(response.data.user.scopedOnly ? '/operations' : '/dashboard');
      } else {
        setError(response.data.message || 'Login failed');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to login. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Quick login buttons for testing
  const quickLogin = async (name) => {
    setError('');
    setLoading(true);

    try {
      const response = await authAPI.demo(name);
      if (response.data.success) {
        login(response.data.user, response.data.token);
        navigate(response.data.user.scopedOnly ? '/operations' : '/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    loading,
    error,
    handleSubmit,
    quickLogin,
    code,
    setCode
  };
}
