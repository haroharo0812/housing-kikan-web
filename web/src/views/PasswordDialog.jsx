/** 自分のパスワードを変える。 */

import { useState } from 'react';
import { api } from '../api/client.js';
import { EditDialog, Field, TextInput } from '../components/ui.jsx';

export function PasswordDialog({ onClose }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');

  const save = async () => {
    if (next !== confirm) throw new Error('新しいパスワードが一致しません。');
    await api.post('/api/auth/password', { currentPassword: current, newPassword: next });
  };

  return (
    <EditDialog title="パスワード変更" onClose={onClose} onSave={save} width={460} saveLabel="変更する">
      <Field label="現在のパスワード" wide>
        <TextInput value={current} onChange={setCurrent} type="password" />
      </Field>
      <Field label="新しいパスワード" wide hint="8文字以上で、英大文字・英小文字・数字を含めてください。">
        <TextInput value={next} onChange={setNext} type="password" />
      </Field>
      <Field label="新しいパスワード (確認)" wide>
        <TextInput value={confirm} onChange={setConfirm} type="password" />
      </Field>
    </EditDialog>
  );
}
