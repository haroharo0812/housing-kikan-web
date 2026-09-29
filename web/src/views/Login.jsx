/** ログイン画面。Windows 版の LoginForm にあたる。 */

import { useState } from 'react';
import { useSession } from '../api/session.jsx';
import { Banner, Button, Field, TextInput } from '../components/ui.jsx';

export function LoginView() {
  const session = useSession();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await session.login(loginId.trim(), password);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-back">
      <form className="login-box" onSubmit={submit}>
        <h1>住宅総合販売企業 基幹システム</h1>
        <div className="sub">ブラウザ版 / {session.connection ?? ''}</div>

        {error && <Banner tone="error">{error}</Banner>}

        <Field label="ログインID">
          <TextInput value={loginId} onChange={setLoginId} placeholder="例: buchou" />
        </Field>

        <Field label="パスワード">
          <TextInput value={password} onChange={setPassword} type="password" />
        </Field>

        <Button type="submit" kind="primary" disabled={busy}>
          {busy ? 'ログインしています…' : 'ログイン'}
        </Button>

        <p className="login-note">
          Windows 版と同じ利用者・同じデータベースを使います。<br />
          初期データの利用者はすべて <code>Password1!</code> で入れます
          （管理者 admin / 部長 buchou / 担当 tanto1 など）。
        </p>
      </form>
    </div>
  );
}
