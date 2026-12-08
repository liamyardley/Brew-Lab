import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { driveConfigured } from '../config';
import { backupNow, checkRemote, connectDrive, deleteFromDrive, disconnectDrive, restoreNow } from '../lib/driveActions';
import { daysSinceBackup, setDriveState, useDriveState } from '../lib/driveState';
import { preloadGoogle } from '../lib/googleAuth';
import type { RemoteBackup } from '../lib/drive';
import { relativeDay, timeOfDay } from '../lib/util';
import { Icon } from './Icon';
import { useToast } from './ui';

const when = (iso: string) => `${relativeDay(iso)} at ${timeOfDay(iso)}`;
const counted = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const contents = (c: { brews: number; beans: number }) => `${counted(c.brews, 'brew')}, ${counted(c.beans, 'bean')}`;
const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

/** The Google Drive card in Settings. */
export const DriveBackupCard = () => {
  const toast = useToast();
  const s = useDriveState();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [remote, setRemote] = useState<RemoteBackup | null | undefined>();

  useEffect(() => {
    if (driveConfigured()) preloadGoogle();
  }, []);

  if (!driveConfigured()) {
    return (
      <div className="card stack">
        <div className="small muted">Google Drive backup is not set up in this build yet. Follow DRIVE_SETUP.md to add a Google client ID. Until then, use Export backup below.</div>
      </div>
    );
  }

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };

  const connect = () => run('connect', async () => {
    const r = await connectDrive();
    setRemote(r);
    toast(r ? 'Connected — a backup is already in Drive' : 'Connected to Google Drive');
  });

  const backup = () => run('backup', async () => {
    let r = await backupNow();
    if (r.status === 'blocked') {
      const ok = confirm(
        `Google Drive has a backup with ${contents(r.remote)} (from ${when(r.remote.modifiedTime)}), ` +
        `but this device only has ${contents(r.local)}.\n\nReplace the Drive backup with this device's data?`,
      );
      if (!ok) return;
      r = await backupNow({ force: true });
    }
    if (r.status === 'empty') {
      toast('Nothing to back up yet');
      return;
    }
    if (r.status === 'ok') {
      setRemote(r.remote);
      toast('Backed up to Google Drive');
    }
  });

  const restore = () => run('restore', async () => {
    const info = await checkRemote();
    setRemote(info);
    if (!info) {
      toast('There is no backup in this Google account yet');
      return;
    }
    if (!confirm(`Replace everything on this device with the Drive backup from ${when(info.modifiedTime)} (${contents(info)})?`)) return;
    const summary = await restoreNow();
    toast(summary ? `Restored ${contents(summary)}` : 'No backup found');
  });

  const remove = () => run('delete', async () => {
    if (!confirm('Delete the BrewTheory backup from your Google Drive? Everything on this device stays.')) return;
    const n = await deleteFromDrive();
    setRemote(null);
    setDriveState({ lastBackupAt: undefined, lastBackupCounts: undefined });
    toast(n ? 'Drive backup deleted' : 'There was nothing to delete');
  });

  const disconnect = () => run('disconnect', async () => {
    await disconnectDrive();
    setRemote(undefined);
    toast('Disconnected — your Drive backup is still there');
  });

  if (!s.connected) {
    return (
      <div className="card stack">
        <div className="small muted">
          Keep a copy of everything in your own Google Drive, in a private app folder only BrewTheory can see. Also the way to move to a new phone.
        </div>
        <button className="btn primary" onClick={connect} disabled={!!busy}>
          <Icon name="upload" size={18} /> {busy === 'connect' ? 'Connecting…' : 'Connect Google Drive'}
        </button>
        {error && <div className="error-text">{error}</div>}
      </div>
    );
  }

  const days = daysSinceBackup(s);
  return (
    <div className="card stack">
      <div className="row">
        <span className="dot" style={{ background: 'var(--good)', width: 10, height: 10 }} />
        <div className="grow small">
          <div className="strong">Connected to Google Drive</div>
          <div className="muted">
            {s.lastBackupAt ? `Last backup ${when(s.lastBackupAt)}${s.lastBackupCounts ? ` · ${contents(s.lastBackupCounts)}` : ''}` : 'Not backed up from this device yet'}
          </div>
        </div>
      </div>
      {remote && (
        <div className="hint">In Drive now: {contents(remote)} · saved {when(remote.modifiedTime)}</div>
      )}
      {s.lastProblem && <div className="warn-text">{s.lastProblem}</div>}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn primary" onClick={backup} disabled={!!busy}>
          <Icon name="upload" size={18} /> {busy === 'backup' ? 'Backing up…' : 'Back up now'}
        </button>
        <button className="btn" onClick={restore} disabled={!!busy}>
          <Icon name="download" size={18} /> {busy === 'restore' ? 'Restoring…' : 'Restore'}
        </button>
      </div>
      <label className="row" style={{ cursor: 'pointer' }}>
        <input type="checkbox" checked={s.autoBackup} onChange={(e) => setDriveState({ autoBackup: e.target.checked })} style={{ width: 20, height: 20 }} />
        <span className="small">Back up automatically after changes <span className="muted">(while signed in — Google signs you out after about an hour)</span></span>
      </label>
      {days !== null && days >= 7 && <div className="warn-text">It has been {days} days since the last backup.</div>}
      {error && <div className="error-text">{error}</div>}
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn ghost sm" onClick={disconnect} disabled={!!busy}>Disconnect</button>
        <button className="btn ghost sm danger" onClick={remove} disabled={!!busy}>Delete Drive backup</button>
      </div>
    </div>
  );
};

/**
 * Home screen nudge: shown when there is something worth protecting and the
 * last backup is old (or there has never been one).
 */
export const BackupReminder = ({ brews }: { brews: number }) => {
  const s = useDriveState();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!driveConfigured() || brews === 0) return null;
  const days = daysSinceBackup(s);

  if (!s.connected) {
    if (brews < 5) return null;
    return (
      <Link to="/settings" className="banner small" style={{ marginTop: 12, textDecoration: 'none' }}>
        <Icon name="upload" size={18} />
        <span style={{ flex: 1 }}>Your log only lives on this device. Connect Google Drive to keep a copy.</span>
        <Icon name="chev" size={16} />
      </Link>
    );
  }
  if (days !== null && days < 3 && !s.lastProblem) return null;

  const backup = async () => {
    setBusy(true);
    try {
      const r = await backupNow();
      if (r.status === 'ok') toast('Backed up to Google Drive');
      else if (r.status === 'blocked') toast('Drive has more brews than this device — check Settings');
    } catch (e) {
      toast(message(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="banner small" style={{ marginTop: 12 }}>
      <Icon name="upload" size={18} />
      <span style={{ flex: 1 }}>
        {s.lastProblem ? s.lastProblem : days === null ? 'Not backed up to Google Drive yet.' : `Last backed up ${days} days ago.`}
      </span>
      <button className="btn primary sm" onClick={backup} disabled={busy}>{busy ? '…' : 'Back up'}</button>
    </div>
  );
};
