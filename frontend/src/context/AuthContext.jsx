import { createContext, useContext, useEffect, useState } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('infratrack_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('infratrack_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('infratrack_token')));

  useEffect(() => {
    const verifySession = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await apiClient.get('/auth/me');
        setUser(res.data.user);
        localStorage.setItem('infratrack_user', JSON.stringify(res.data.user));
      } catch {
        localStorage.removeItem('infratrack_token');
        localStorage.removeItem('infratrack_user');
        setToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    verifySession();
  }, [token]);

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    localStorage.setItem('infratrack_token', res.data.token);
    localStorage.setItem('infratrack_user', JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await apiClient.post('/auth/register', payload);
    localStorage.setItem('infratrack_token', res.data.token);
    localStorage.setItem('infratrack_user', JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('infratrack_token');
    localStorage.removeItem('infratrack_user');
    setToken(null);
    setUser(null);
  };

  const updateUser = (nextUser, nextToken) => {
    setUser(nextUser);
    if (nextUser) {
      localStorage.setItem('infratrack_user', JSON.stringify(nextUser));
    }
    if (nextToken) {
      localStorage.setItem('infratrack_token', nextToken);
      setToken(nextToken);
    }
  };

  const hasRole = (...roles) => Boolean(user && roles.includes(user.role));

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        updateUser,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
