import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { MENU, MENU_GROUPS, type MenuDrink } from '../lib/drinkMenu';
import { METHODS } from '../lib/profiles';
import type { Brewer } from '../lib/types';
import { Page, Section } from '../components/ui';

/** The brew method to make it with: the first one it suits that you have a brewer for. */
const methodFor = (d: MenuDrink, brewers: Brewer[]) =>
  d.methods.find((m) => brewers.some((b) => b.isActive && b.method === m)) ?? d.methods[0];

/** "phin" reads better than "filter" for Vietnamese coffee. */
const label = (d: MenuDrink, m: MenuDrink['methods'][number]) => (d.group === 'Vietnamese' && m === 'filter' ? 'phin' : METHODS[m].label.toLowerCase());

const withA = (d: MenuDrink, m: MenuDrink['methods'][number]) => (m === 'espresso' ? 'espresso' : `a ${label(d, m)}`);

/** The drinks menu: classic drinks with a short build sheet, and "Make one" to log it. */
export const Drinks = () => {
  const brewers = useLiveQuery(() => db.brewers.toArray(), []);
  if (!brewers) return <Page title="Drinks menu" back>{null}</Page>;
  return (
    <Page title="Drinks menu" back>
      <p className="small muted" style={{ marginTop: 8 }}>
        Classic drinks and how to build them. “Make one” starts a brew with the drink filled in, so it’s logged with the coffee it was made from.
      </p>
      {MENU_GROUPS.map((g) => (
        <Section key={g.key} title={g.title}>
          <div className="list">
            {MENU.filter((d) => d.group === g.key).map((d) => {
              const m = methodFor(d, brewers);
              return (
                <details key={d.id} className="list-item menu-card" style={{ display: 'block' }}>
                  <summary>
                    <span className="strong">{d.name}</span>
                    {d.aka && <span className="small muted">{d.aka}</span>}
                  </summary>
                  <div className="small" style={{ marginTop: 4 }}>{d.blurb}</div>
                  <div className="stack" style={{ gap: 6, marginTop: 8 }}>
                    <div className="small"><span className="muted">Coffee:</span> {d.coffee}</div>
                    {d.cup && <div className="small"><span className="muted">Cup:</span> {d.cup}</div>}
                    <div className="small"><span className="muted">Add:</span> {d.ingredients.map((i) => (i.amount ? `${i.amount} ${i.item.toLowerCase()}` : i.item)).join(' · ')}</div>
                    <ol className="small">{d.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                    {d.caution && <div className="caution small" role="note">⚠️ {d.caution}</div>}
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <Link to={`/brew/form?method=${m}&drink=${d.id}`} className="btn primary sm">Make one</Link>
                      <span className="tiny muted">with your {label(d, m)}{d.methods.length > 1 ? `; also works with ${d.methods.filter((x) => x !== m).map((x) => withA(d, x)).join(' or ')}` : ''}</span>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </Section>
      ))}
    </Page>
  );
};
