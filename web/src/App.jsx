/**
 * 画面全体の枠。
 *
 * 左にメニュー、上に利用者、右に各機能。
 * メニューに出るのは、ログインした人が参照できる機能だけ。
 */

import { useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from './api/session.jsx';
import { FEATURES, MENU } from './features.js';
import { LoginView } from './views/Login.jsx';
import { PasswordDialog } from './views/PasswordDialog.jsx';
import { Banner, Button } from './components/ui.jsx';

export function App() {
  const session = useSession();

  if (session.loading) {
    return <div className="login-back"><div className="login-box"><h1>読み込んでいます…</h1></div></div>;
  }

  if (!session.loggedIn) return <LoginView />;

  return <Shell />;
}

function Shell() {
  const session = useSession();
  const location = useLocation();
  const [changingPassword, setChangingPassword] = useState(false);

  const visible = FEATURES.filter((f) => session.canView(f.code));
  const current = visible.find((f) => f.path === location.pathname);

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="sidebar-brand">
          <div className="title">住宅総合販売企業 基幹システム</div>
          <div className="sub">ブラウザ版</div>
        </div>

        <div className="sidebar-nav">
          {MENU.map((group) => {
            const items = group.codes
              .map((code) => visible.find((f) => f.code === code))
              .filter(Boolean);
            if (items.length === 0) return null;

            return (
              <div className="nav-group" key={group.title}>
                <div className="nav-group-title">{group.title}</div>
                {items.map((f) => (
                  <NavLink
                    key={f.code}
                    to={f.path}
                    end={f.path === '/'}
                    className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                    title={session.featureName(f.code)}
                  >
                    {session.featureName(f.code)}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </div>

        <div className="sidebar-foot">
          接続先 {session.connection}
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <strong>{current ? session.featureName(current.code) : ''}</strong>
          <div className="who">
            <b>{session.user.userName}</b>（{session.user.departmentName || '所属なし'} / {session.user.loginId}）
          </div>
          <Button onClick={() => setChangingPassword(true)}>パスワード変更</Button>
          <Button onClick={() => session.logout()}>ログアウト</Button>
        </header>

        <main className="content">
          {!session.master && (
            <Banner tone="warn">マスタの読み込みに失敗しました。選択肢が空になる場合があります。</Banner>
          )}

          <Routes>
            {visible.map((f) => (
              <Route key={f.code} path={f.path} element={<f.component />} />
            ))}
            <Route path="*" element={<NotFound hasDashboard={visible.some((f) => f.path === '/')} />} />
          </Routes>
        </main>
      </div>

      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
    </div>
  );
}

function NotFound({ hasDashboard }) {
  if (hasDashboard) return <Navigate to="/" replace />;
  return <Banner tone="warn">参照できる画面がありません。管理者に権限を確認してください。</Banner>;
}
