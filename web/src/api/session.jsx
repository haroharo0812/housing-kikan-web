/**
 * ログイン状態とマスタ一式を、画面全体で共有する。
 *
 * 権限 (features) は画面の出し分けに使うだけで、
 * 実際の可否はサーバーが毎回判定する。
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './client.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [state, setState] = useState({ loading: true, loggedIn: false });
  const [master, setMaster] = useState(null);

  const loadMaster = useCallback(async () => {
    try {
      setMaster(await api.get('/api/master/bootstrap'));
    } catch {
      setMaster(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = await api.get('/api/auth/session');
        if (!alive) return;
        setState({ loading: false, ...s });
        if (s.loggedIn) await loadMaster();
      } catch (e) {
        if (alive) setState({ loading: false, loggedIn: false, error: e.message });
      }
    })();
    return () => { alive = false; };
  }, [loadMaster]);

  const login = useCallback(async (loginId, password) => {
    const s = await api.post('/api/auth/login', { loginId, password });
    setState({ loading: false, ...s });
    await loadMaster();
    return s;
  }, [loadMaster]);

  const logout = useCallback(async () => {
    await api.post('/api/auth/logout');
    setState({ loading: false, loggedIn: false });
    setMaster(null);
  }, []);

  /** サーバーが 401 を返したときに、画面側の状態も落とす。 */
  const expire = useCallback(() => {
    setState({ loading: false, loggedIn: false });
    setMaster(null);
  }, []);

  const value = useMemo(() => ({
    ...state,
    master,
    login,
    logout,
    expire,
    reloadMaster: loadMaster,
    canView: (code) => !!state.features?.[code]?.canView,
    canEdit: (code) => !!state.features?.[code]?.canEdit,
    featureName: (code) => state.features?.[code]?.featureName ?? code,
  }), [state, master, login, logout, expire, loadMaster]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('SessionProvider の外では使えません。');
  return ctx;
}

/** マスタの配列から、選択肢 ({value,label}) を作る。 */
export function options(list, valueKey, labelKey) {
  return (list ?? []).map((x) => ({ value: x[valueKey], label: x[labelKey] }));
}
