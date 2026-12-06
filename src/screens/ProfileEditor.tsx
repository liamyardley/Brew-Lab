import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db, deleteProfile, saveProfile } from '../lib/db';
import type { MethodKind, Profile, Stage } from '../lib/types';
import { BUILT_IN_PROFILES, METHODS, METHOD_ORDER, cloneStages } from '../lib/profiles';
import { Field, Page, Section, Segmented, TextInput, useToast } from '../components/ui';
import { StageEditor } from '../components/StageEditor';
import { Icon } from '../components/Icon';

const defaultStagesFor = (m: MethodKind): Stage[] =>
  cloneStages(BUILT_IN_PROFILES.find((p) => p.method === m)?.stages ?? []);

export const ProfileEditor = () => {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const initialMethod = (params.get('method') as MethodKind) || 'espresso';
  const [existing, setExisting] = useState<Profile | undefined>();
  const [loaded, setLoaded] = useState(!id);
  const [name, setName] = useState('');
  const [method, setMethod] = useState<MethodKind>(initialMethod);
  const [stages, setStages] = useState<Stage[]>(() => defaultStagesFor(initialMethod));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    db.profiles.get(id).then((p) => {
      if (!p) return navigate('/kit', { replace: true });
      setExisting(p);
      setName(p.builtIn ? `${p.name} (mine)` : p.name);
      setMethod(p.method);
      setStages(cloneStages(p.stages));
      setLoaded(true);
    });
  }, [id, navigate]);

  if (!loaded) return <Page title="Profile" back>{null}</Page>;
  const isBuiltIn = !!existing?.builtIn;

  const save = async (asCopy: boolean) => {
    if (!name.trim()) return setError('Give the profile a name.');
    if (!stages.length) return setError('Add at least one stage.');
    const newId = await saveProfile({ id: asCopy || isBuiltIn ? undefined : existing?.id, name: name.trim(), method, stages });
    toast(asCopy || isBuiltIn || !existing ? 'Profile saved' : 'Profile updated');
    navigate(`/kit/profile/${newId}`, { replace: true });
  };

  const remove = async () => {
    if (!existing || !confirm(`Delete the profile "${existing.name}"? Past brews keep their own copy of the stages.`)) return;
    await deleteProfile(existing.id);
    toast('Profile deleted');
    navigate('/kit', { replace: true });
  };

  return (
    <Page title={existing ? (isBuiltIn ? existing.name : 'Edit profile') : 'New profile'} back="/kit">
      {isBuiltIn && (
        <div className="banner small" style={{ marginTop: 6 }}>
          A standard starting point. Adjust anything below and save it as your own.
        </div>
      )}
      <div className="stack" style={{ marginTop: 12, gap: 14 }}>
        <Field label="Name"><TextInput value={name} onChange={setName} placeholder="e.g. My lever taper" /></Field>
        {!existing && (
          <Field label="Method">
            <Segmented
              options={METHOD_ORDER.map((m) => ({ value: m, label: METHODS[m].label }))}
              value={method}
              onChange={(m) => {
                if (!m || m === method) return;
                setMethod(m);
                setStages(defaultStagesFor(m));
              }}
            />
          </Field>
        )}
      </div>
      <Section title={METHODS[method].graph === 'line' ? `${METHODS[method].graphLabel} profile` : 'Steps'}>
        <StageEditor method={method} stages={stages} onChange={setStages} />
      </Section>
      {error && <div className="error-text" style={{ marginTop: 12 }}>{error}</div>}
      <div className="stack" style={{ marginTop: 18 }}>
        <button className="btn primary big block" onClick={() => save(false)}>
          {isBuiltIn ? 'Save as my profile' : existing ? 'Save changes' : 'Save profile'}
        </button>
        {existing && !isBuiltIn && (
          <div className="row">
            <button className="btn" onClick={() => save(true)}><Icon name="copy" size={18} /> Save as copy</button>
            <span className="spacer" />
            <button className="btn danger" onClick={remove}><Icon name="trash" size={18} /> Delete</button>
          </div>
        )}
      </div>
    </Page>
  );
};
