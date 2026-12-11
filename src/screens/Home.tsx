import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { DailyFor } from '../components/DailyTip';
import { homeLines } from '../lib/daily';
import { db, recentBrews } from '../lib/db';
import { Page, Section } from '../components/ui';
import { BeanCard, BrewRow, useLookups } from '../components/shared';
import { Icon } from '../components/Icon';
import { BackupReminder } from '../components/DriveBackup';
import { Logo } from '../components/Logo';
import { driveConfigured } from '../config';

export const Home = () => {
  const navigate = useNavigate();
  const brews = useLiveQuery(() => recentBrews(5), []);
  const counts = useLiveQuery(async () => ({
    beans: await db.beans.filter((b) => b.isActive).count(),
    brewers: await db.brewers.filter((b) => b.isActive).count(),
    grinders: await db.grinders.filter((g) => g.isActive).count(),
    brews: await db.brews.count(),
  }), []);
  const activeBeans = useLiveQuery(async () => (await db.beans.toArray()).filter((b) => b.isActive).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), []);
  const lookups = useLookups();

  const settings = (
    <>
      <Link to="/badges" className="icon-btn" aria-label="Bean There, Done That (badges)"><Icon name="medal" /></Link>
      <Link to="/insights" className="icon-btn" aria-label="The Daily Grind (your stats)"><Icon name="chart" /></Link>
      <Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" /></Link>
    </>
  );
  if (!brews || !counts || !activeBeans || !lookups) return <Page title="BrewTheory" actions={settings}>{null}</Page>;

  const setupDone = counts.beans > 0 && counts.brewers > 0;

  return (
    <Page title="BrewTheory" actions={settings}>
      {!setupDone && brews.length === 0 && (
        <div className="card stack" style={{ marginTop: 8 }}>
          <Logo style={{ width: 220, alignSelf: 'center' }} />
          <div className="strong" style={{ fontSize: '1.1rem' }}>Welcome to BrewTheory</div>
          <div className="small">
            A private coffee log: your brews, beans and café cups, how they tasted, and what to change next time.
            It all stays on this phone; no account needed.
          </div>
          <div className="small muted">
            Optional extras: Google Drive backup, and bArIsta’s AI with your own key (<Link to="/help/ai">what’s that?</Link>).
            Three quick things and you’re ready:
          </div>
          <div className="list">
            <SetupStep done={counts.beans > 0} to="/beans/new" label="Add the beans you are brewing" />
            <SetupStep done={counts.brewers > 0} to="/kit/brewer/new" label="Add a brewer (machine, V60, Chemex…)" />
            <SetupStep done={counts.grinders > 0} to="/kit/grinder/new" label="Add a grinder and its scale" />
          </div>
          {driveConfigured() && (
            <Link to="/settings" className="small" style={{ color: 'var(--accent)' }}>New phone? Restore from Google Drive →</Link>
          )}
        </div>
      )}

      <BackupReminder brews={counts.brews} />

      <div className="home-actions">
        <Link to="/brew/new" className="btn primary big hero-btn">
          <Icon name="plus" /> New brew
        </Link>
        <Link to="/out/new" className="btn soft big hero-btn">
          <Icon name="cafe" /> Tasting out
        </Link>
      </div>

      {brews.length > 0 && (
        <Section title="Brew again" action={<Link to="/brews" className="small muted">All brews</Link>}>
          <DailyFor spot="home" make={homeLines} style={{ marginBottom: 10 }} />
          <div className="list">
            {brews.map((b) => (
              <BrewRow key={b.id} brew={b} lookups={lookups} onAgain={() => navigate(`/brew/form?from=${b.id}`)} />
            ))}
          </div>
        </Section>
      )}

      {activeBeans.length > 0 && (
        <Section title="On the shelf" action={<Link to="/beans" className="small muted">All beans</Link>}>
          <div className="stack">
            {activeBeans.slice(0, 4).map((b) => <BeanCard key={b.id} bean={b} to={`/beans/${b.id}`} />)}
          </div>
        </Section>
      )}
    </Page>
  );
};

const SetupStep = ({ done, to, label }: { done: boolean; to: string; label: string }) => (
  <Link to={to} className="list-item">
    <span
      className="stage-num"
      style={done ? { background: 'var(--good)', color: 'var(--surface)' } : undefined}
    >
      {done ? <Icon name="check" size={14} stroke={3} /> : ''}
    </span>
    <span style={{ flex: 1, textDecoration: done ? 'line-through' : undefined, color: done ? 'var(--muted)' : undefined }}>{label}</span>
    <span className="chev"><Icon name="chev" size={18} /></span>
  </Link>
);
