import { useEffect, useState } from 'react';
import { openDB } from 'idb';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui/Kit';
import { enqueue } from '@/offline/scopedQueue';
import api from '@/services/api';
import './registry.css';
let connection;
const drafts = () =>
  (connection ??= openDB('ResilienceHouseholdDrafts', 1, {
    upgrade(db) {
      db.createObjectStore('drafts');
    }
  }));
const blank = (camp) => ({
  operationId: crypto.randomUUID(),
  mode: 'emergency',
  name: '',
  familySize: 1,
  dependents: 0,
  phone: '',
  camp: camp || '',
  place: '',
  needs: [],
  priority: 'medium',
  members: [],
  housing: 'unknown',
  shelter: '',
  accessibility: '',
  medicalHelp: '',
  consent: false
});
export function Fields({ value: v, change, camps }) {
  const { t } = useTranslation();
  return (
    <>
      <label>
        {t('Representative or temporary identifier')}
        <input
          name="name"
          required
          maxLength={200}
          pattern=".*\S.*"
          value={v.name}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <div className="hh-pair">
        {['familySize', 'dependents'].map((key) => (
          <label key={key}>
            {key === 'familySize' ? t('Household size') : t('Dependents')}
            <input
              name={key}
              required
              type="number"
              min={key === 'familySize' ? 1 : 0}
              max={key === 'familySize' ? 1000 : v.familySize}
              value={v[key]}
              onChange={(e) => change({ [key]: e.target.value === '' ? '' : Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <label>
        {t('Relief camp')}
        <select value={v.camp || ''} onChange={(e) => change({ camp: e.target.value })}>
          <option value="">{t('Use location instead')}</option>
          {camps.map((c) => (
            <option value={c._id} key={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('Location or landmark')}
        <input
          name="place"
          required={!v.camp}
          pattern={v.camp ? undefined : '.*\\S.*'}
          value={v.place}
          maxLength={200}
          onChange={(e) => change({ place: e.target.value })}
        />
      </label>
      <label>
        {t('Phone (optional)')}
        <input
          type="tel"
          maxLength={40}
          value={v.phone}
          onChange={(e) => change({ phone: e.target.value })}
        />
      </label>
    </>
  );
}
export function Needs({ value: v, change }) {
  const { t } = useTranslation();
  return (
    <>
      <fieldset>
        <legend>{t('Current unmet needs')}</legend>
        <div className="hh-options">
          {['food', 'water', 'shelter', 'medicine', 'clothing', 'hygiene', 'other'].map((n) => (
            <label key={n}>
              <input
                type="checkbox"
                checked={v.needs.includes(n)}
                onChange={(e) =>
                  change({ needs: e.target.checked ? [...v.needs, n] : v.needs.filter((x) => x !== n) })
                }
              />
              {t(n)}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        {t('Urgency')}
        <select value={v.priority} onChange={(e) => change({ priority: e.target.value })}>
          {['medium', 'high', 'critical'].map((p) => (
            <option key={p} value={p}>
              {t(p)}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
export function Support({ value: v, change }) {
  const { t } = useTranslation();
  return (
    <>
      {' '}
      <label>
        {t('Housing damage')}
        <select value={v.housing} onChange={(e) => change({ housing: e.target.value })}>
          {['unknown', 'intact', 'home_damaged', 'home_destroyed'].map((g) => (
            <option key={g} value={g}>
              {t(g)}
            </option>
          ))}
        </select>
      </label>
      {['shelter', 'accessibility', 'medicalHelp'].map((key) => (
        <label key={key}>
          {t('detail_' + key)}
          <input maxLength={200} value={v[key]} onChange={(e) => change({ [key]: e.target.value })} />
        </label>
      ))}
    </>
  );
}
function Details({ value: v, change }) {
  const { t } = useTranslation();
  function replace(i, patch) {
    change({ members: v.members.map((p, j) => (i === j ? { ...p, ...patch } : p)) });
  }
  return (
    <>
      {v.members.map((m, i) => (
        <fieldset key={i}>
          <legend>
            {t('Member')} {i + 1}
          </legend>
          <label>
            {t('Member name')}
            <input
              required
              pattern=".*\S.*"
              maxLength={200}
              value={m.name}
              onChange={(e) => replace(i, { name: e.target.value })}
            />
          </label>
          <div className="hh-pair">
            <label>
              {t('Age group')}
              <select value={m.ageGroup} onChange={(e) => replace(i, { ageGroup: e.target.value })}>
                {['child', 'adult', 'older'].map((g) => (
                  <option key={g} value={g}>
                    {t(g)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Relationship')}
              <input
                maxLength={200}
                value={m.relationship}
                onChange={(e) => replace(i, { relationship: e.target.value })}
              />
            </label>
          </div>
          {v.members.length > 1 && (
            <Button
              variant="secondary"
              onClick={() => change({ members: v.members.filter((_, j) => j !== i) })}
            >
              {t('Remove member')}
            </Button>
          )}
        </fieldset>
      ))}
      {v.members.length < Math.min(100, v.familySize) && (
        <Button
          variant="secondary"
          onClick={() =>
            change({ members: [...v.members, { name: '', ageGroup: 'adult', relationship: '' }] })
          }
        >
          {t('Add member')}
        </Button>
      )}
      <Support value={v} change={change} />
      <label>
        <input type="checkbox" checked={v.consent} onChange={(e) => change({ consent: e.target.checked })} />{' '}
        {t(
          'The representative agrees to optional identity verification. Facial capture requires separate consent.'
        )}
      </label>
    </>
  );
}
export default function Wizard({ context, camps, camp, close, done }) {
  const { t } = useTranslation();
  const key = [context.user, context.organization._id, context.disaster._id, context._id].join('/');
  const [state, save] = useState(null),
    [resume, offer] = useState(false),
    [error, fail] = useState(''),
    [busy, setBusy] = useState(false),
    [warning, warn] = useState(''),
    [storage, unavailable] = useState(false);
  useEffect(() => {
    drafts()
      .then((db) => db.get('drafts', key))
      .then((d) => {
        offer(!!d);
        save(d || { v: blank(camp), step: 0 });
      })
      .catch(() => {
        unavailable(true);
        save({ v: blank(camp), step: 0 });
      });
  }, [key, camp]);
  function persist(s) {
    save(s);
    drafts()
      .then((db) => db.put('drafts', s, key))
      .catch(() => unavailable(true));
  }
  const change = (patch) => persist({ ...state, v: { ...state.v, ...patch } });
  const v = state?.v,
    step = state?.step;
  const detailed = v?.mode === 'detailed';
  const steps = [
    t('Household'),
    ...(detailed ? [t('Family and shelter')] : []),
    t('Needs assessment'),
    t('Review')
  ];
  const review = steps.length - 1;
  const params = { response: context._id };
  async function next(e) {
    e.preventDefault();
    if (busy) return;
    fail('');
    if (step === 0 && detailed && !v.members.length) {
      persist({ v: { ...v, members: [{ name: v.name, ageGroup: 'adult', relationship: '' }] }, step: 1 });
      return;
    }
    if (detailed && step === 1 && v.members.length > v.familySize) {
      fail(t('Member count exceeds household size'));
      return;
    }
    if (step === review - 1) {
      setBusy(true);
      try {
        const result = await api.post(
          '/dashboard/households/check',
          { name: v.name, phone: v.phone },
          { params }
        );
        warn(
          result.data.duplicate ? t('Possible duplicate. A supervisor will review this registration.') : ''
        );
      } catch {
        warn(t('Duplicate check will run when saved on the server.'));
      } finally {
        setBusy(false);
      }
    }
    if (step < review) {
      persist({ v, step: step + 1 });
      return;
    }
    setBusy(true);
    try {
      const body = { ...v, camp: v.camp || undefined };
      let result;
      if (navigator.onLine) result = (await api.post('/dashboard/households', body, { params })).data;
      else await enqueue(context, 'registry', body);
      await drafts()
        .then((db) => db.delete('drafts', key))
        .catch(() => unavailable(true));
      done(result);
    } catch (err) {
      fail(err.response?.data?.message || t('Unable to submit. Retry with this draft.'));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t('Register household')}
      close={() => {
        if (!busy) close();
      }}
    >
      {!state ? (
        <p>{t('Loading draft')}</p>
      ) : resume ? (
        <div className="hh-stack">
          <p>{t('A draft is saved for this response.')}</p>
          <Button
            onClick={() => {
              offer(false);
              if (step === review) persist({ v, step: review - 1 });
            }}
          >
            {t('Resume registration')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              offer(false);
              persist({ v: blank(camp), step: 0 });
            }}
          >
            {t('Discard draft and start again')}
          </Button>
        </div>
      ) : (
        <form className="hh-stack" onSubmit={next}>
          <div>
            <strong>
              {step + 1} / {steps.length} · {steps[step]}
            </strong>
            <progress
              className="w-full"
              aria-label={t('Registration progress')}
              value={step + 1}
              max={steps.length}
            />
            <small>{storage ? t('Draft storage unavailable') : t('Draft saves on this device')}</small>
          </div>
          {step === 0 && (
            <>
              <div className="hh-pair">
                {['emergency', 'detailed'].map((mode) => (
                  <Button
                    key={mode}
                    variant={mode === v.mode ? 'primary' : 'secondary'}
                    aria-pressed={mode === v.mode}
                    onClick={() =>
                      change(
                        mode === 'emergency'
                          ? {
                              mode,
                              members: [],
                              housing: 'unknown',
                              shelter: '',
                              medicalHelp: '',
                              accessibility: '',
                              consent: false
                            }
                          : { mode }
                      )
                    }
                  >
                    {t(mode)}
                  </Button>
                ))}
              </div>
              <Fields value={v} change={change} camps={camps} />
            </>
          )}
          {detailed && step === 1 && <Details value={v} change={change} />}
          {step === review - 1 && <Needs value={v} change={change} />}
          {step === review && (
            <>
              <dl>
                {Object.entries(v)
                  .filter(([k, val]) => !['operationId', 'members'].includes(k) && val !== '')
                  .map(([k, val]) => (
                    <div key={k}>
                      <dt>{t(k)}</dt>
                      <dd>
                        {k === 'camp'
                          ? camps.find((c) => c._id === val)?.name
                          : Array.isArray(val)
                            ? val.map((x) => t(x)).join(', ') || '—'
                            : ['mode', 'priority', 'housing', 'consent'].includes(k)
                              ? t(String(val))
                              : val}
                      </dd>
                    </div>
                  ))}
              </dl>
              {v.members.map((p, i) => (
                <p key={i}>
                  {p.name} · {t(p.ageGroup)} · {p.relationship}
                </p>
              ))}
              {warning && <p role="alert">{warning}</p>}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-2">
            {step > 0 && (
              <Button disabled={busy} variant="secondary" onClick={() => persist({ v, step: step - 1 })}>
                {t('Previous')}
              </Button>
            )}
            <Button disabled={busy} type="submit">
              {step === review ? t('Submit registration') : t('Next')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
