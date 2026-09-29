/**
 * 承認一覧。
 *
 * 自分あての未処理と、自分が出した申請を切り替えて見る。
 * 承認すると、元の伝票の状態もサーバー側で一緒に変わる。
 */

import { useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useSession } from '../api/session.jsx';
import { useAsync } from '../lib/useAsync.js';
import { dateTime, yen } from '../lib/format.js';
import {
  Banner, Button, CsvButton, DataGrid, EditDialog, Field, Modal, PageHead, Spacer, Status,
  Tabs, TextArea, Toolbar,
} from '../components/ui.jsx';

const COLUMNS = [
  { key: 'targetNo', header: '伝票番号', width: 140 },
  { key: 'targetTypeName', header: '種類', width: 120 },
  { key: 'title', header: '件名' },
  { key: 'amount', header: '金額', align: 'right', width: 130, value: (r) => yen(r.amount) },
  { key: 'stepName', header: '承認段', width: 120 },
  { key: 'statusName', header: '状態', width: 90, align: 'center' },
  { key: 'requestedByName', header: '申請者', width: 110 },
  { key: 'requestedAt', header: '申請日時', width: 140, value: (r) => dateTime(r.requestedAt) },
];

export function ApprovalView() {
  const session = useSession();
  const [tab, setTab] = useState('pending');
  const [selected, setSelected] = useState(null);
  const [deciding, setDeciding] = useState(null);
  const [history, setHistory] = useState(null);
  const [message, setMessage] = useState(null);

  const tasks = useAsync(
    () => (tab === 'pending'
      ? api.get('/api/approval/tasks')
      : api.get('/api/approval/requests')),
    [tab]);

  const rows = tasks.data ?? [];
  const current = useMemo(() => rows.find((r) => r.taskId === selected) ?? null, [rows, selected]);

  const canDecide = tab === 'pending' && session.canEdit('APPROVAL') && !!current;

  const showHistory = async () => {
    if (!current) return;
    const list = await api.get('/api/approval/history', {
      targetType: current.targetType, targetId: current.targetId,
    });
    setHistory({ task: current, list });
  };

  return (
    <>
      <PageHead
        title="承認一覧"
        description="自分あての申請を承認・否認します。承認の結果は元の伝票にも反映されます。"
        right={<Button onClick={tasks.reload}>再読込</Button>}
      />

      <Tabs
        active={tab}
        onChange={(k) => { setTab(k); setSelected(null); setMessage(null); }}
        tabs={[
          { key: 'pending', label: '自分あての未処理' },
          { key: 'mine', label: '自分が出した申請' },
        ]}
      />

      {message && <Banner tone="ok">{message}</Banner>}

      <Toolbar>
        <Button kind="primary" disabled={!canDecide}
                onClick={() => setDeciding({ task: current, approve: true })}>承認する</Button>
        <Button kind="danger" disabled={!canDecide}
                onClick={() => setDeciding({ task: current, approve: false })}>否認する</Button>
        <Button disabled={!current} onClick={showHistory}>承認履歴</Button>
        <Spacer />
        <span className="field-hint">
          決裁限度額 {yen(session.user.approvalLimit)} 円
        </span>
        <CsvButton fileName="承認一覧" columns={COLUMNS} rows={rows} />
      </Toolbar>

      <Status loading={tasks.loading} error={tasks.error} />

      <DataGrid
        columns={COLUMNS}
        rows={rows}
        rowKey="taskId"
        selected={selected}
        onSelect={(key) => setSelected(key)}
        onOpen={() => canDecide && setDeciding({ task: current, approve: true })}
        emptyText={tab === 'pending' ? '自分あての未処理の申請はありません。' : '申請した伝票はありません。'}
      />

      {deciding && (
        <DecideDialog
          task={deciding.task}
          approve={deciding.approve}
          onClose={() => setDeciding(null)}
          onDone={(text) => { setMessage(text); setSelected(null); tasks.reload(); }}
        />
      )}

      {history && <HistoryDialog {...history} onClose={() => setHistory(null)} />}
    </>
  );
}

function DecideDialog({ task, approve, onClose, onDone }) {
  const [comment, setComment] = useState('');

  const save = async () => {
    const path = `/api/approval/tasks/${task.taskId}/${approve ? 'approve' : 'reject'}`;
    const result = await api.post(path, { comment: comment || null });

    onDone(approve
      ? (result.outcome === 'COMPLETED'
        ? `${task.targetNo} を承認しました。最終承認まで完了しています。`
        : `${task.targetNo} を承認しました。次の承認者へ回ります。`)
      : `${task.targetNo} を否認しました。申請者へ差し戻されます。`);
  };

  return (
    <EditDialog
      title={approve ? '承認' : '否認'}
      onClose={onClose}
      onSave={save}
      width={520}
      saveLabel={approve ? '承認する' : '否認する'}
    >
      <div className="form-section">{task.targetTypeName} {task.targetNo}</div>
      <Field label="件名" wide><div className="input" style={{ background: '#f7f9fc' }}>{task.title}</div></Field>
      <Field label="金額" wide><div className="input" style={{ background: '#f7f9fc' }}>{yen(task.amount)} 円</div></Field>
      <Field label="コメント" wide hint={approve ? '空欄でも承認できます。' : '差し戻す理由を書いておくと、申請者が直しやすくなります。'}>
        <TextArea value={comment} onChange={setComment} rows={4} />
      </Field>
    </EditDialog>
  );
}

function HistoryDialog({ task, list, onClose }) {
  return (
    <Modal title={`承認履歴 — ${task.targetNo}`} onClose={onClose} width={640}
           footer={<><Spacer /><Button onClick={onClose}>閉じる</Button></>}>
      <p style={{ marginTop: 0 }}>{task.title}</p>
      <DataGrid
        rowKey="historyId"
        columns={[
          { key: 'actedAt', header: '日時', width: 140, value: (r) => dateTime(r.actedAt) },
          { key: 'stepNo', header: '段', width: 50, align: 'center' },
          { key: 'actionName', header: '操作', width: 80 },
          { key: 'actedByName', header: '担当', width: 110 },
          { key: 'comment', header: 'コメント' },
        ]}
        rows={list}
        emptyText="履歴がありません。"
      />
    </Modal>
  );
}
