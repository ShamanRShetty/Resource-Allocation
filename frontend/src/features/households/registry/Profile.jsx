import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Button, Modal } from '@/components/ui/Kit';
import { confirmAction, toast } from '@/components/ui/feed_back';
import api from '@/services/api';
import { Fields, Needs, Support } from './Wizard';
import Card from './Card';
import RegistrationCamera from '../RegistrationCamera';
import { useRegistrationCamera } from '../useRegistrationCamera';
function Face({ save, busy }) {
  const { t } = useTranslation();
  const [consent, allow] = useState(false);
  return (
    <>
      <label>
        <input type="checkbox" checked={consent} onChange={(e) => allow(e.target.checked)} />{' '}
        {t('I have permission to capture a face and store or compare its template for this household.')}
      </label>
      {consent && <Capture save={save} busy={busy} />}
    </>
  );
}
function Capture({ save, busy }) {
  const { t } = useTranslation();
  const camera = useRegistrationCamera();
  return (
    <>
      <RegistrationCamera {...camera} submitting={busy} />
      {camera.capturedImage && (
        <Button
          disabled={busy}
          onClick={() => save({ kind: 'face', image: camera.capturedImage, consent: true })}
        >
          {t('Submit capture')}
        </Button>
      )}
    </>
  );
}
export default function Profile({ context, id, back }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [person, setPerson] = useState(null);
  const [edit, change] = useState(null),
    [face, toggle] = useState(false);
  const params = { response: context._id },
    url = '/dashboard/households/' + id;
  const profile = useQuery({
    queryKey: ['registry', params, id],
    queryFn: async ({ signal }) => (await api.get(url, { params, signal })).data
  });
  const camps = useQuery({
    queryKey: ['registry', params, 'camps'],
    queryFn: async ({ signal }) => (await api.get('/dashboard', { params, signal })).data.camps
  });
  const action = useMutation({
    networkMode: 'always',
    mutationFn: (body) => api.post(url, body, { params }),
    onSuccess: ({ data }) => {
      change(null);
      setPerson(null);
      toggle(false);
      toast(t('result_' + data.kind));
      for (const k of ['registry', 'reports']) client.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(e.response?.data?.message || t('Unable to save'))
  });
  const save = action.mutate,
    busy = action.isPending;
  const nav = (
    <Button variant="secondary" onClick={back}>
      {t('Back to dashboard')}
    </Button>
  );
  if (profile.isError)
    return (
      <>
        {nav}
        <p role="alert">{t('Household unavailable')}</p>
      </>
    );
  if (!profile.data) return <p role="status">{t('Loading')}</p>;
  const { row: h, members, aid, events, cases, write, supervisor, enrolled, assessments } = profile.data;
  const sites = camps.data || [];
  const location = sites.find((c) => c._id === h.camp)?.name || h.place;
  const empty = <p>{t('No records')}</p>;
  return (
    <div className="hh-stack report">
      {nav}
      <header>
        <h1>{h.name}</h1>
        <p>
          {h.householdId} · {location} · {h.familySize} {h.familySize === 1 ? t('person') : t('people')}
        </p>
      </header>
      <div className="hh-grid">
        <section className="card hh-stack">
          <h2>{t('Household overview')}</h2>
          <dl>
            {['phone', 'dependents', 'housing', 'shelter', 'accessibility', 'medicalHelp'].map((k) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{h[k] !== undefined && h[k] !== '' ? (k === 'housing' ? t(h[k]) : h[k]) : '—'}</dd>
              </div>
            ))}
          </dl>
          {write && (
            <Button
              variant="secondary"
              disabled={!camps.data}
              onClick={() =>
                change({
                  kind: 'edit',
                  ...(h.mode && {
                    support: {
                      shelter: h.shelter || '',
                      medicalHelp: h.medicalHelp || '',
                      accessibility: h.accessibility || '',
                      housing: h.housing || 'unknown'
                    }
                  }),
                  revision: h.revision || 0,
                  name: h.name,
                  phone: h.phone || '',
                  familySize: h.familySize,
                  dependents: h.dependents || 0,
                  place: h.place || '',
                  camp: h.camp,
                  needs: h.needs.map((n) => n.type),
                  priority: h.needs[0]?.priority || 'medium'
                })
              }
            >
              {t('Edit household')}
            </Button>
          )}
          <h2>{t('Family members')}</h2>
          {members.length
            ? members.map((m) => (
                <p key={m._id}>
                  {m.name} · {m.ageGroup ? t(m.ageGroup) : m.age} · {m.relationship}{' '}
                  {write && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setPerson({
                          kind: 'member',
                          member: m._id,
                          name: m.name,
                          ageGroup: m.ageGroup || (m.age < 18 ? 'child' : m.age >= 65 ? 'older' : 'adult'),
                          relationship: m.relationship || ''
                        })
                      }
                    >
                      {t('Edit member')}
                    </Button>
                  )}
                </p>
              ))
            : empty}
          {write && members.length < Math.min(h.familySize, 100) && (
            <Button
              variant="secondary"
              onClick={() => setPerson({ kind: 'member', name: '', ageGroup: 'adult', relationship: '' })}
            >
              {t('Add member')}
            </Button>
          )}
        </section>
        <section className="card">
          <Card
            key={h.cardToken}
            row={h}
            replace={
              write
                ? async () => {
                    if (
                      !h.cardToken ||
                      (await confirmAction(t('The old QR code will stop working.'), t('Replace lost card')))
                    )
                      save({ kind: 'card' });
                  }
                : null
            }
          />
        </section>
        <section className="card hh-stack">
          <h2>
            {t('Vulnerability score')} · {h.vulnerabilityScore}/100
          </h2>
          {h.mode ? (
            <dl>
              {Object.entries(h.scoreBreakdown || {}).map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>{t('Existing assessment without a recorded breakdown')}</p>
          )}
          <h2>{t('Current unmet needs')}</h2>
          {h.needs.map((n) => t(n.type) + ' · ' + t(n.priority)).join(', ') || empty}
          {assessments.map((a) => (
            <p key={a._id}>
              {t('Assessment')} · {new Date(a.assessmentDate).toLocaleDateString()} ·{' '}
              {[...a.other, ...a.medical].join(', ')}
            </p>
          ))}
        </section>
        <section className="card hh-stack">
          <h2>
            {t('Verification')} · {h.verified ? t('Verified') : t('Pending')}
          </h2>
          {h.reviewRequested && <p>{t('Supervisor review requested')}</p>}
          <p>{t('Facial verification is optional. Emergency aid remains available.')}</p>
          {write && (
            <>
              <Button disabled={busy} variant="secondary" onClick={() => toggle(!face)}>
                {enrolled ? t('Check face') : t('Enroll face')}
              </Button>
              {face && <Face busy={busy} save={save} />}
              {(!h.verified || h.reviewRequested) && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    supervisor
                      ? api
                          .post('/dashboard', { kind: 'verify', household: id }, { params })
                          .then(() => {
                            profile.refetch();
                            client.invalidateQueries({ queryKey: ['reports'] });
                          })
                          .catch(() => toast(t('Unable to save')))
                      : save({ kind: 'manual' })
                  }
                >
                  {supervisor ? t('Confirm manual verification') : t('Request supervisor review')}
                </Button>
              )}
            </>
          )}
        </section>
        <section className="card hh-stack">
          <h2>{t('Assistance history')}</h2>
          {aid.length
            ? aid.map((a) => (
                <p key={a._id}>
                  {new Date(a.at).toLocaleDateString()} · {a.quantity} {a.resource?.unit} {a.resource?.name}
                </p>
              ))
            : empty}
          <h2>{t('Recovery programs')}</h2>
          {cases.length
            ? cases.map((c) => (
                <p key={c._id}>
                  {c.assistance.join(', ')} · {c.status} · {c.milestones.join(', ')}
                </p>
              ))
            : empty}
        </section>
        <section className="card hh-stack">
          <h2>{t('Activity timeline')}</h2>
          {events.map((e) => (
            <p key={e._id}>
              {new Date(e.at).toLocaleString()} · {t('event_' + e.kind, { defaultValue: e.kind })}
            </p>
          ))}
          {!events.length && empty}
        </section>
      </div>
      {person && (
        <Modal title={t('Family members')} close={() => setPerson(null)}>
          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              save(person);
            }}
          >
            <label>
              {t('Member name')}
              <input
                required
                maxLength={200}
                value={person.name}
                onChange={(e) => setPerson({ ...person, name: e.target.value })}
              />
            </label>
            <label>
              {t('Age group')}
              <select
                value={person.ageGroup}
                onChange={(e) => setPerson({ ...person, ageGroup: e.target.value })}
              >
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
                value={person.relationship}
                onChange={(e) => setPerson({ ...person, relationship: e.target.value })}
              />
            </label>
            <Button type="submit" disabled={busy}>
              {t('Save changes')}
            </Button>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal title={t('Edit household')} close={() => change(null)}>
          <form
            className="hh-stack"
            onSubmit={(e) => {
              e.preventDefault();
              save({ ...edit, camp: edit.camp || undefined });
            }}
          >
            <Fields value={edit} camps={sites} change={(patch) => change({ ...edit, ...patch })} />
            {edit.support && (
              <Support
                value={edit.support}
                change={(patch) => change({ ...edit, support: { ...edit.support, ...patch } })}
              />
            )}
            <Needs value={edit} change={(patch) => change({ ...edit, ...patch })} />
            <Button type="submit" disabled={busy}>
              {t('Save changes')}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
