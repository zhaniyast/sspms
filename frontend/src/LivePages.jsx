// Страницы, подключённые к живому API: отчёты (E), очередь куратора и журнал (D),
// объявления (B), импорт оценок из CSV (G). В демо-режиме App.jsx показывает старые демо-страницы.
import React, { useEffect, useState } from 'react';
import {
  AlertCircle, CalendarClock, ChevronDown, ChevronRight, ClipboardCheck, Download, Eye,
  FileSpreadsheet, FolderOpen, Mail, MessageCircle, Plus, Search, ShieldCheck, Upload, Users, X,
} from 'lucide-react';
import { get, send, download, upload } from './api';

// ---------------------------------------------------------------- общие элементы (те же классы, что в App.jsx)
const statusClass = (status) => {
  const s = String(status).toLowerCase();
  if (['low', 'ok', 'new', 'done', 'recorded', 'unchanged'].some((x) => s.includes(x))) return 'success';
  if (['medium', 'update', 'due', 'open'].some((x) => s.includes(x))) return 'warning';
  if (['high', 'error', 'attention', 'overdue'].some((x) => s.includes(x))) return 'danger';
  return 'neutral';
};
const initials = (name = 'Student') => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '—');
const pct = (p) => (p === null || p === undefined ? '—' : `${Math.round(Number(p) * 100)}%`);
const day = (iso) => (iso ? new Date(String(iso).replace(' ', 'T')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function PageHeading({ eyebrow, title, subtitle, actions }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>;
}
function Button({ children, variant = 'primary', icon: Icon, onClick, type = 'button', disabled = false, size = '' }) {
  return <button type={type} disabled={disabled} className={`btn ${variant} ${size}`} onClick={onClick}>{Icon && <Icon size={16}/>}{children}</button>;
}
function Card({ children, className = '', title, subtitle, action }) {
  return <section className={`card ${className}`}>{(title || action) && <div className="card-header"><div>{title && <h3>{title}</h3>}{subtitle && <p>{subtitle}</p>}</div>{action}</div>}{children}</section>;
}
function StatCard({ label, value, foot, icon: Icon, color = 'blue' }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${color}`}><Icon size={18}/></span></div><div className="stat-value">{value}</div><div className="stat-foot"><span>{foot}</span></div></div>;
}
function Avatar({ name }) { return <div className="avatar avatar-sm" style={{ '--avatar-color': '#dfe7ff' }}>{initials(name)}</div>; }
function Status({ children }) { return <span className={`status ${statusClass(children)}`}><i/>{children}</span>; }
function EmptyState({ title, text }) {
  return <div className="empty-state"><div className="empty-icon"><FolderOpen size={25}/></div><h3>{title}</h3><p>{text}</p></div>;
}
const row = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' };

// ================================================================= E: отчёты
const REPORTS = [
  ['course-performance', 'Course performance', 'Current percent, letter grade, absences and risk level for every student.'],
  ['attendance-summary', 'Attendance summary', 'Present, late, absent and excused lessons, and who is over the absence limit.'],
  ['gradebook', 'Gradebook export', 'One column per assessment with every score, including grades not yet published.'],
  ['student-risk', 'Student risk overview', 'Risk level, change since last week, main factors and the last contact, highest risk first.'],
];

export function LiveReportsPage({ courses, onToast }) {
  const [oid, setOid] = useState(courses[0]?.id);
  const [kind, setKind] = useState(REPORTS[0][0]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState([]);
  useEffect(() => { setPreview(null); }, [oid, kind]);
  useEffect(() => { if (!oid && courses[0]) setOid(courses[0].id); }, [courses]);
  if (!courses.length) return <><PageHeading eyebrow="REPORTING" title="Reports" subtitle="Course, attendance, grades and risk reports."/><EmptyState title="No courses" text="Reports are built for the courses you teach."/></>;
  const info = REPORTS.find((r) => r[0] === kind);
  const course = courses.find((c) => c.id === oid);
  async function show() {
    setBusy(true);
    try { setPreview(await get(`/api/teacher/reports/${kind}?offering_id=${oid}&format=json`)); }
    catch (e) { onToast(`Could not build the report (${e.message})`); }
    setBusy(false);
  }
  async function save() {
    setBusy(true);
    try {
      const name = await download(`/api/teacher/reports/${kind}?offering_id=${oid}`, `${kind}.csv`);
      setRecent((p) => [{ name, title: `${info[1]} — ${course?.code || ''}`, at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }, ...p].slice(0, 5));
      onToast(`Saved ${name}`);
    } catch (e) { onToast(`Could not download the report (${e.message})`); }
    setBusy(false);
  }
  return <><PageHeading eyebrow="REPORTING" title="Reports" subtitle="Course, attendance, grades and risk reports from live portal data."/>
    <div className="report-builder card"><div className="report-builder-icon"><FileSpreadsheet size={24}/></div>
      <div><h2>Build a report</h2><p>{info[2]}</p></div>
      <div className="form-grid">
        <label>Course<select value={oid} onChange={(e) => setOid(Number(e.target.value))}>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}</select></label>
        <label>Report type<select value={kind} onChange={(e) => setKind(e.target.value)}>{REPORTS.map((r) => <option key={r[0]} value={r[0]}>{r[1]}</option>)}</select></label>
      </div>
      <div style={row}><Button variant="outline" icon={Eye} disabled={busy} onClick={show}>Preview</Button><Button icon={Download} disabled={busy} onClick={save}>Download CSV</Button></div>
    </div>
    {preview && <Card title={`${info[1]} — ${preview.course.code}`} subtitle={`${preview.total} students · week ${preview.week} · first ${Math.min(15, preview.total)} rows shown`}>
      <div className="table-scroll"><table><thead><tr>{preview.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>
        {preview.rows.slice(0, 15).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v === null || v === '' ? '—' : String(v)}</td>)}</tr>)}
      </tbody></table></div></Card>}
    {recent.length > 0 && <Card title="Downloaded in this session" subtitle="Files are saved to your browser's download folder">
      {recent.map((r) => <div className="report-row" key={r.name + r.at}><span className="file-type csv">CSV</span><span><b>{r.title}</b><small>{r.name} · {r.at}</small></span><Status>Done</Status></div>)}</Card>}
    <div className="notice-box"><ShieldCheck size={17}/><span>A report contains only the students of a course you teach. Files open in Excel; scores marked as unpublished are visible to you only.</span></div></>;
}

// ================================================================= D: очередь куратора и журнал
const KINDS = [['meeting', 'Meeting'], ['message', 'Message'], ['referral', 'Referral'], ['other', 'Other']];

export function LiveAdvisingPage({ onToast }) {
  const [data, setData] = useState(null);
  const [log, setLog] = useState([]);
  const [query, setQuery] = useState('');
  const [risk, setRisk] = useState('All');
  const [open, setOpen] = useState(null);                       // student_id выбранного студента
  const [form, setForm] = useState({ kind: 'meeting', summary: '', recheck_on: '' });
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState({});
  async function load() {
    try {
      const [a, j] = await Promise.all([get('/api/teacher/advisees'), get('/api/teacher/interventions')]);
      setData(a); setLog(j.items || []);
    } catch (e) { onToast(`Could not load advising data (${e.message})`); setData({ items: [], stats: null }); }
  }
  useEffect(() => { load(); }, []);
  if (!data) return <><PageHeading eyebrow="ADVISOR WORKSPACE" title="Advising" subtitle="Your advisees, ordered by who needs attention first."/><Card><p>Loading…</p></Card></>;
  const st = data.stats || { total: 0, needs_attention: 0, high: 0, contacted: 0 };
  const items = (data.items || []).filter((s) => (risk === 'All' || cap(s.risk_level) === risk)
    && `${s.first_name} ${s.last_name} ${s.login_id} ${s.group_code || ''}`.toLowerCase().includes(query.toLowerCase()));
  const selected = (data.items || []).find((s) => s.student_id === open);
  const history = log.filter((x) => x.student_id === open);
  async function add() {
    if (!form.summary.trim()) { onToast('Write what was done or agreed'); return; }
    setBusy(true);
    try {
      await send('/api/teacher/interventions', 'POST', { student_id: open, scope: 'advising', kind: form.kind, summary: form.summary.trim(), recheck_on: form.recheck_on || null });
      setForm({ kind: 'meeting', summary: '', recheck_on: '' }); onToast('Saved to the intervention log'); await load();
    } catch (e) { onToast(`Not saved (${e.message})`); }
    setBusy(false);
  }
  async function close(id) {
    const text = (outcome[id] || '').trim();
    if (!text) { onToast('Write the outcome first'); return; }
    setBusy(true);
    try { await send(`/api/teacher/interventions/${id}`, 'PUT', { outcome: text }); onToast('Outcome recorded'); await load(); }
    catch (e) { onToast(`Not saved (${e.message})`); }
    setBusy(false);
  }
  const followUp = (s) => (s.recheck_due ? 'Re-check due' : s.needs_attention ? 'Needs attention' : 'OK');
  return <><PageHeading eyebrow="ADVISOR WORKSPACE" title="Advising" subtitle={`Your advisees, ordered by who needs attention first · week ${data.week ?? '—'}`}/>
    <div className="stats-grid four">
      <StatCard label="My advisees" value={st.total} foot="active assignments" icon={Users}/>
      <StatCard label="Need attention" value={st.needs_attention} foot={`high risk, no contact for ${data.followup_days ?? 14}+ days, or re-check due`} icon={AlertCircle} color="pink"/>
      <StatCard label="High overall risk" value={st.high} foot="across all their courses" icon={ClipboardCheck} color="orange"/>
      <StatCard label="Contacted" value={st.contacted} foot="have at least one log entry" icon={CalendarClock} color="green"/>
    </div>
    {st.total === 0 ? <EmptyState title="No advisees" text="You are not assigned as an advisor to any student this semester."/> : <>
      <Card title="Advising queue" subtitle="Open a student to see the log and add an entry">
        <div className="student-filterbar"><label className="searchbox table-search"><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, ID or group"/></label>
          <select className="select-control" value={risk} onChange={(e) => setRisk(e.target.value)}><option>All</option><option>High</option><option>Medium</option><option>Low</option></select></div>
        <div className="table-scroll"><table><thead><tr><th>Student</th><th>Overall risk</th><th>Change</th><th>Courses at risk</th><th>Last contact</th><th>Follow-up</th><th/></tr></thead><tbody>
          {items.length === 0 && <tr><td colSpan={7}><small>No students match the filter</small></td></tr>}
          {items.map((s) => { const name = `${s.first_name} ${s.last_name}`; const ch = s.change === null || s.change === undefined ? null : Math.round(Number(s.change) * 100); return <tr key={s.student_id}>
            <td><div className="student-table-person"><Avatar name={name}/><span><b>{name}</b><small>{s.login_id}{s.group_code ? ` · ${s.group_code}` : ''}</small></span></div></td>
            <td>{s.risk_level ? <><Status>{cap(s.risk_level)}</Status> <small>{pct(s.risk_probability)}</small></> : <small>No forecast yet</small>}</td>
            <td>{ch === null ? '—' : `${ch > 0 ? '+' : ch < 0 ? '−' : ''}${Math.abs(ch)}%`}</td>
            <td>{s.courses_at_risk}</td>
            <td>{s.last_contact ? <>{day(s.last_contact)}<br/><small>{s.days_since_contact} days ago</small></> : <small>No contact yet</small>}</td>
            <td><Status>{followUp(s)}</Status></td>
            <td><button className="icon-btn small" aria-label={`Open ${name}`} onClick={() => setOpen(open === s.student_id ? null : s.student_id)}>{open === s.student_id ? <ChevronDown size={17}/> : <ChevronRight size={17}/>}</button></td></tr>; })}
        </tbody></table></div></Card>
      {selected && <Card title={`${selected.first_name} ${selected.last_name} — intervention log`} subtitle={`${selected.login_id} · ${history.length} entries`} action={<button className="icon-btn small" aria-label="Close" onClick={() => setOpen(null)}><X size={16}/></button>}>
        <div style={{ ...row, alignItems: 'flex-end', marginBottom: 14 }}>
          <label className="field-label">Type<br/><select className="select-control" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map((k) => <option key={k[0]} value={k[0]}>{k[1]}</option>)}</select></label>
          <label className="field-label" style={{ flex: 1, minWidth: 240 }}>What was done or agreed<br/><input className="grade-cell-input" style={{ width: '100%' }} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="e.g. Talked about missed quizzes, agreed on a weekly plan"/></label>
          <label className="field-label">Re-check on<br/><input className="grade-cell-input" type="date" style={{ width: 160 }} value={form.recheck_on} onChange={(e) => setForm({ ...form, recheck_on: e.target.value })}/></label>
          <Button icon={Plus} disabled={busy} onClick={add}>Add entry</Button>
        </div>
        {history.length === 0 ? <small>No entries for this student yet.</small> : <div className="intervention-list">
          {history.map((x) => <div className="intervention-row" key={x.id} style={{ alignItems: 'flex-start' }}><span className="intervention-icon"><MessageCircle size={16}/></span>
            <span style={{ flex: 1 }}><b>{cap(x.kind)} · {x.summary}</b><small>{day(x.created_at)} · {x.author}{x.course_code ? ` · ${x.course_code}` : ' · advising'}{x.recheck_on ? ` · re-check ${day(x.recheck_on)}` : ''}</small>
              {x.outcome ? <small>Outcome: {x.outcome}</small> : x.mine && <span style={{ ...row, marginTop: 6 }}><input className="grade-cell-input" style={{ width: 280 }} placeholder="Outcome" value={outcome[x.id] || ''} onChange={(e) => setOutcome({ ...outcome, [x.id]: e.target.value })}/><Button variant="outline" size="small" disabled={busy} onClick={() => close(x.id)}>Record outcome</Button></span>}</span>
            <Status>{x.outcome ? 'Outcome recorded' : 'Open'}</Status></div>)}
        </div>}</Card>}
      <Card title="Recent interventions" subtitle="Latest entries you can see">
        {log.length === 0 ? <small>The log is empty.</small> : <div className="intervention-list">
          {log.slice(0, 8).map((x) => <div className="intervention-row" key={x.id}><span className="intervention-icon"><MessageCircle size={16}/></span><span><b>{cap(x.kind)} · {x.student}</b><small>{day(x.created_at)} · {x.author} · {x.summary}</small></span><Status>{x.outcome ? 'Outcome recorded' : 'Open'}</Status></div>)}
        </div>}</Card></>}
    <div className="notice-box"><ShieldCheck size={17}/><span>Advising is the only place where an advisor can see a student's cross-course overall risk. Teachers see risk only for their own courses.</span></div></>;
}

// ================================================================= B: объявления
export function LiveAnnouncementsPage({ role, courses = [], courseId, onToast }) {
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('All');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const canPost = role === 'teacher' || role === 'admin';
  const [form, setForm] = useState({ offering_id: courseId || courses[0]?.id || '', title: '', body: '' });
  async function load() {
    try { const r = await get('/api/announcements'); setItems(r.items || []); }
    catch (e) { onToast(`Could not load announcements (${e.message})`); setItems([]); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!form.offering_id && (courseId || courses[0])) setForm((f) => ({ ...f, offering_id: courseId || courses[0].id })); }, [courses, courseId]);
  async function publish() {
    if (!form.title.trim() || !form.body.trim()) { onToast('Fill in the title and the text'); return; }
    setBusy(true);
    try {
      await send('/api/announcements', 'POST', { offering_id: form.offering_id ? Number(form.offering_id) : null, title: form.title.trim(), body: form.body.trim() });
      setForm({ ...form, title: '', body: '' }); setShow(false); onToast('Announcement published'); await load();
    } catch (e) { onToast({ forbidden: 'You can post only to a course you teach', bad_request: 'Please check the title and the text' }[e.message] || `Not published (${e.message})`); }
    setBusy(false);
  }
  async function remove(id) {
    setBusy(true);
    try { await send(`/api/announcements/${id}`, 'DELETE'); onToast('Announcement deleted'); await load(); }
    catch (e) { onToast(`Not deleted (${e.message})`); }
    setBusy(false);
  }
  const list = (items || []).filter((a) => (courseId ? a.offering_id === courseId : true)
    && (filter === 'All' || (filter === 'Courses' && a.offering_id) || (filter === 'University' && !a.offering_id)));
  return <><PageHeading eyebrow="CAMPUS UPDATES" title="Announcements" subtitle="News and updates from your courses and university."
      actions={canPost && <Button icon={show ? X : Plus} variant={show ? 'outline' : 'primary'} onClick={() => setShow(!show)}>{show ? 'Cancel' : 'New announcement'}</Button>}/>
    {show && canPost && <Card title="New announcement" subtitle="Students enrolled in the course will see it right away">
      <div className="form-grid">
        <label>Course<select value={form.offering_id} onChange={(e) => setForm({ ...form, offering_id: e.target.value })}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          {role === 'admin' && <option value="">University-wide</option>}</select></label>
        <label>Title<input value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Quiz 2 moved to Friday"/></label>
      </div>
      <label className="field-label">Text<textarea rows="4" value={form.body} maxLength={5000} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="What students need to know"/></label>
      <div style={{ ...row, marginTop: 12 }}><Button icon={Mail} disabled={busy} onClick={publish}>Publish</Button></div></Card>}
    {!courseId && <div className="tabs"><button className={filter === 'All' ? 'active' : ''} onClick={() => setFilter('All')}>All</button><button className={filter === 'Courses' ? 'active' : ''} onClick={() => setFilter('Courses')}>My courses</button><button className={filter === 'University' ? 'active' : ''} onClick={() => setFilter('University')}>University</button></div>}
    {items === null ? <Card><p>Loading…</p></Card> : list.length === 0 ? <EmptyState title="No announcements" text="Nothing has been posted here yet."/> :
      <div className="announcement-list">{list.map((a, i) => <Card key={a.id} className="announcement-card">
        <div className="announcement-head"><span className={`announcement-icon ${['purple', 'orange', 'blue'][i % 3]}`}><Mail size={18}/></span>
          <div><b>{a.title}</b><small>{a.course_code ? `${a.course_code} · ${a.course_name}` : 'University announcement'} · {a.author}</small></div>
          <span className="announcement-date">{day(a.published_at)}</span></div>
        <p style={{ whiteSpace: 'pre-wrap' }}>{a.body}</p>
        {a.can_delete && <button className="text-button" disabled={busy} onClick={() => remove(a.id)}>Delete <X size={14}/></button>}</Card>)}</div>}</>;
}

// ================================================================= G: импорт оценок из CSV
const ROW_ERRORS = {
  missing_student_id: 'No student ID in this row',
  unknown_student: 'There is no student with this ID',
  not_enrolled: 'This student is not enrolled in the course',
  duplicate_in_file: 'This student appears twice in the file',
  missing_score: 'The score is empty',
  bad_score: 'The score is not a number',
  score_out_of_range: 'The score is below 0 or above the maximum',
};
const FILE_ERRORS = {
  empty_file: 'The file is empty', file_too_large: 'The file is larger than 1 MB', bad_encoding: 'The file is not a text CSV file',
  bad_header: 'The first line must contain the columns student_id and score', too_many_rows: 'The file has more than 2000 rows',
  has_errors: 'The file has rows with errors, nothing was saved', reason_required: 'Give a reason: the file changes existing grades',
  forbidden: 'You do not teach this course',
};
const ACTION = { new: 'New', update: 'Update', unchanged: 'Unchanged', error: 'Error' };

export function ImportGradesPanel({ assessment, onDone, onToast }) {
  const [file, setFile] = useState(null);
  const [res, setRes] = useState(null);
  const [reason, setReason] = useState('');
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);                       // новый номер очищает поле выбора файла
  useEffect(() => { setFile(null); setRes(null); setReason(''); setSkip(false); setNonce((n) => n + 1); }, [assessment?.id]);
  if (!assessment) return null;
  const url = `/api/teacher/assessments/${assessment.id}/grades-import`;
  async function run(dry) {
    if (!file) { onToast('Choose a CSV file first'); return; }
    setBusy(true);
    const r = await upload(url, { file, dry_run: dry ? '1' : '0', reason: reason.trim(), skip_invalid: skip ? '1' : '0' });
    setBusy(false);
    if (!r.data) { onToast('The server did not answer'); return; }
    if (r.data.rows) setRes(r.data);
    if (!r.ok) { onToast(FILE_ERRORS[r.data.error] || `Not imported (${r.data.error})`); return; }
    if (!dry) { onToast(`Imported ${r.data.written} grades as drafts`); setFile(null); setRes(null); setReason(''); setNonce((n) => n + 1); onDone && onDone(); }
  }
  const s = res?.summary;
  const toWrite = s ? s.new + s.update : 0;
  const blocked = !s || toWrite === 0 || (s.errors > 0 && !skip) || (s.update > 0 && !reason.trim());
  return <Card title="Import grades from CSV" subtitle={`${assessment.title} · max ${Number(assessment.max_score)} · saved as drafts, publish them afterwards`}>
    <div style={row}>
      <Button variant="outline" size="small" icon={Download} onClick={async () => { try { await download(`/api/teacher/assessments/${assessment.id}/grades-template`, 'grades.csv'); } catch (e) { onToast(`Could not download the template (${e.message})`); } }}>Download template</Button>
      <input type="file" accept=".csv,text/csv" key={nonce} onChange={(e) => { setFile(e.target.files[0] || null); setRes(null); }} aria-label="CSV file with grades"/>
      <Button size="small" icon={Eye} disabled={busy || !file} onClick={() => run(true)}>Check file</Button>
    </div>
    <p><small>Columns: <b>student_id</b> (portal ID), <b>score</b>, optional <b>comment</b>. Nothing is saved until you press Import.</small></p>
    {s && <>
      <div style={{ ...row, margin: '10px 0' }}><span><b>{s.total}</b> rows</span><Status>{`${s.new} new`}</Status><Status>{`${s.update} update`}</Status><span className="status neutral"><i/>{s.unchanged} unchanged</span>{s.errors > 0 && <Status>{`${s.errors} errors`}</Status>}</div>
      <div className="table-scroll" style={{ maxHeight: 320, overflowY: 'auto' }}><table><thead><tr><th>Line</th><th>Student ID</th><th>Student</th><th>Score</th><th>Was</th><th>Result</th></tr></thead><tbody>
        {res.rows.map((r) => <tr key={r.line}><td>{r.line}</td><td>{r.student_id || '—'}</td><td>{r.name || '—'}</td><td>{r.score === null ? '—' : r.score}</td><td>{r.old_score === null ? '—' : r.old_score}</td>
          <td>{r.action === 'error' ? <><Status>Error</Status> <small>{ROW_ERRORS[r.error] || r.error}</small></> : <Status>{ACTION[r.action]}</Status>}</td></tr>)}
      </tbody></table></div>
      {s.update > 0 && <label className="field-label" style={{ display: 'block', marginTop: 10 }}>Reason for changing existing grades (stored in the audit log)<br/><input className="grade-cell-input" style={{ width: 360 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Regrade after appeal"/></label>}
      {s.errors > 0 && <label style={{ ...row, marginTop: 10 }}><input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)}/> Skip the {s.errors} rows with errors and import the rest</label>}
      <div style={{ ...row, marginTop: 12 }}><Button icon={Upload} disabled={busy || blocked} onClick={() => run(false)}>{`Import ${toWrite} grades`}</Button>
        {s.errors > 0 && !skip && <small>Fix the file and check it again, or choose to skip the rows with errors.</small>}
        {toWrite === 0 && s.errors === 0 && <small>Nothing to import: all scores are already in the gradebook.</small>}</div></>}
  </Card>;
}

// ---------------------------------------------------------------- сервисы портала: справки, office hours, FAQ, библиотека
const dt = (iso) => (iso ? new Date(String(iso).replace(' ', 'T')).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const errText = (e) => ({ already_requested: 'You already have an active request of this type.', already_booked: 'You already booked this slot.',
  slot_full: 'This slot is full.', slot_unavailable: 'This slot is no longer available.', bad_slot: 'Check the dates and try again.' }[e && e.message] || 'Something went wrong. Try again.');

export function LiveDocumentsPage({ role, onToast }) {
  const [data, setData] = useState({ types: [], items: [] }); const [type, setType] = useState(''); const [busy, setBusy] = useState(false);
  const isAdmin = role !== 'student';
  const load = () => get(isAdmin ? '/api/admin/documents' : '/api/student/documents').then((r) => { setData({ types: r.types || [], items: r.items || [] }); if (!type && r.types) setType(r.types[0]); }).catch(() => {});
  useEffect(() => { load(); }, []);
  const request = async () => { setBusy(true); try { await send('/api/student/documents', 'POST', { doc_type: type }); onToast('Request sent'); await load(); } catch (e) { onToast(errText(e)); } setBusy(false); };
  const setStatus = async (id, status) => { try { await send(`/api/admin/documents/${id}`, 'POST', { status }); onToast('Status updated'); load(); } catch { onToast('Could not update'); } };
  return <><PageHeading eyebrow="SERVICES" title="Documents" subtitle={isAdmin ? 'Requests from students.' : 'Order certificates and follow their status.'}/>
    {!isAdmin && <Card title="New request" subtitle="Ready documents are announced in your notifications."><div style={row}>
      <select className="select-control" value={type} onChange={(e) => setType(e.target.value)}>{data.types.map((t) => <option key={t}>{t}</option>)}</select>
      <Button icon={Plus} onClick={request} disabled={busy || !type}>Request</Button></div></Card>}
    <Card title={isAdmin ? 'All requests' : 'My requests'}>{data.items.length === 0 ? <EmptyState title="No requests yet" text="Requests will appear here."/> :
      <div className="table-scroll"><table><thead><tr>{isAdmin && <th>Student</th>}<th>Document</th><th>Requested</th><th>Status</th>{isAdmin && <th>Action</th>}</tr></thead><tbody>
        {data.items.map((d) => <tr key={d.id}>{isAdmin && <td>{d.student}</td>}<td><b>{d.doc_type}</b></td><td>{dt(d.created_at)}</td><td><Status>{cap(d.status)}</Status></td>
          {isAdmin && <td><div style={row}><Button size="small" variant="outline" onClick={() => setStatus(d.id, 'processing')}>Processing</Button><Button size="small" onClick={() => setStatus(d.id, 'ready')}>Ready</Button><Button size="small" variant="outline" onClick={() => setStatus(d.id, 'rejected')}>Reject</Button></div></td>}</tr>)}
      </tbody></table></div>}</Card></>;
}

export function LiveOfficeHoursPage({ role, onToast }) {
  const teacher = role !== 'student';
  const [items, setItems] = useState([]); const [topic, setTopic] = useState({}); const [form, setForm] = useState({ starts_at: '', ends_at: '', capacity: 1 });
  const load = () => get(teacher ? '/api/teacher/office-hours' : '/api/student/office-hours').then((r) => setItems(r.items || [])).catch(() => {});
  useEffect(() => { load(); }, []);
  const book = async (id) => { try { await send(`/api/student/office-hours/${id}/book`, 'POST', { topic: topic[id] || '' }); onToast('Request sent to the teacher'); load(); } catch (e) { onToast(errText(e)); } };
  const cancel = async (id) => { try { await send(`/api/student/office-hours/${id}/book`, 'DELETE'); onToast('Booking cancelled'); load(); } catch { onToast('Could not cancel'); } };
  const create = async () => { try { await send('/api/teacher/office-hours', 'POST', form); onToast('Slot created'); load(); } catch (e) { onToast(errText(e)); } };
  const setApp = async (id, status) => { try { await send(`/api/teacher/office-hours/appointments/${id}`, 'POST', { status }); onToast('Updated'); load(); } catch { onToast('Could not update'); } };
  if (teacher) return <><PageHeading eyebrow="TEACHING" title="Office hours" subtitle="Open slots and answer student requests."/>
    <Card title="New slot"><div style={row}><input className="date-control" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })}/>
      <input className="date-control" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })}/>
      <input className="date-control" type="number" min="1" max="30" style={{ width: 80 }} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })}/>
      <Button icon={Plus} onClick={create} disabled={!form.starts_at || !form.ends_at}>Add slot</Button></div></Card>
    {items.length === 0 ? <EmptyState title="No slots" text="Create a slot to let students book time with you."/> : items.map((s) => <Card key={s.id} title={`${dt(s.starts_at)} – ${dt(s.ends_at).slice(-5)}`} subtitle={`${s.room || 'Room not set'} · capacity ${s.capacity}`}>
      {s.appointments.length === 0 ? <p className="muted">No requests yet.</p> : <div className="table-scroll"><table><tbody>{s.appointments.map((a) => <tr key={a.id}><td><b>{a.student}</b><small className="table-subline">{a.topic || 'No topic'}</small></td><td><Status>{cap(a.status)}</Status></td>
        <td><div style={row}><Button size="small" onClick={() => setApp(a.id, 'accepted')}>Accept</Button><Button size="small" variant="outline" onClick={() => setApp(a.id, 'declined')}>Decline</Button><Button size="small" variant="outline" onClick={() => setApp(a.id, 'done')}>Done</Button></div></td></tr>)}</tbody></table></div>}</Card>)}</>;
  return <><PageHeading eyebrow="SUPPORT" title="Office hours" subtitle="Book a short meeting with an instructor."/>
    {items.length === 0 ? <EmptyState title="No open slots" text="Instructors have not published slots yet."/> : <Card><div className="table-scroll"><table><thead><tr><th>When</th><th>Instructor</th><th>Room</th><th>Places</th><th>Topic</th><th/></tr></thead><tbody>
      {items.map((s) => { const mine = s.my_status; const full = Number(s.taken) >= s.capacity;
        return <tr key={s.id}><td><b>{dt(s.starts_at)}</b></td><td>{s.teacher}</td><td>{s.room || '—'}</td><td>{Math.max(0, s.capacity - Number(s.taken))} / {s.capacity}</td>
          <td>{mine ? <Status>{cap(mine)}</Status> : <input className="date-control" placeholder="What is it about?" maxLength={200} value={topic[s.id] || ''} onChange={(e) => setTopic({ ...topic, [s.id]: e.target.value })}/>}</td>
          <td>{mine ? ['requested', 'accepted'].includes(mine) && <Button size="small" variant="outline" onClick={() => cancel(s.id)}>Cancel</Button> : <Button size="small" disabled={full} onClick={() => book(s.id)}>{full ? 'Full' : 'Book'}</Button>}</td></tr>; })}
    </tbody></table></div></Card>}</>;
}

const TEACHER_FAQ = [
  ['How do I set up the syllabus of my course?', 'Open Syllabus, add grading categories with weights, then add quizzes, midterms and assignments with points and deadlines. Publishing is allowed only when the weights add up to 100%. After publishing, the risk of the course is recalculated from your scheme.'],
  ['How do I enter and publish grades?', 'Open Gradebook, enter scores as drafts and publish them. Students see a grade only after it is published. Changing a published grade requires a reason, and every change is saved in the audit log.'],
  ['Can I import grades from a file?', 'Yes. In the Gradebook download the template for one assessment, fill in the scores and upload the CSV or Excel file. You see a preview with errors first; valid rows are saved as drafts that you publish yourself.'],
  ['How do I mark attendance and handle excuses?', 'Open Attendance, choose the class meeting and mark present, late, absent or excused. Excuses sent by students appear for you to approve or reject; an approved excuse turns the absence into excused.'],
  ['What does the risk level in Class Insights mean?', 'It is a model estimate of how likely a student is to fall behind, based on grades, attendance and submissions. It is a signal for a conversation, not a verdict. You see risk only for students of your own courses.'],
  ['When do I get risk notifications?', 'When a student\'s level rises (for example low to medium) you get one summary per course, not one message per student. Predictions are refreshed automatically every day.'],
  ['How do I publish office hours?', 'Open Office hours, add time slots and answer booking requests from students.'],
  ['Why can I not see the course feedback summary?', 'Feedback is anonymous. The summary appears only when at least 5 students have answered, so answers cannot be traced to a person.'],
  ['How do I write to students or post an announcement?', 'Use Messages for conversations with students of your courses and their curator, and Announcements on the course page for a course or university-wide notice.'],
  ['Who sees student data?', 'You see only students enrolled in your courses. Curators see only the students assigned to them. Access rules are checked on the server.'],
];

export function LiveFaqPage({ role }) {
  const [items, setItems] = useState([]); const [open, setOpen] = useState(null); const [q, setQ] = useState('');
  useEffect(() => {
    if (role === 'teacher') { setItems(TEACHER_FAQ.map(([question, answer], id) => ({ id, question, answer }))); return; }
    get('/api/faq?lang=en').then((r) => setItems(r.items || [])).catch(() => {});
  }, [role]);
  const list = items.filter((i) => `${i.question} ${i.answer}`.toLowerCase().includes(q.toLowerCase()));
  return <><PageHeading eyebrow="HELP" title="Help / FAQ" subtitle="Answers to common questions."/>
    <Card><label className="searchbox table-search"><Search size={16}/><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search questions..."/></label>
      {list.length === 0 ? <EmptyState title="Nothing found" text="Try another word."/> : list.map((i) => <div key={i.id} style={{ borderTop: '1px solid var(--border)', padding: '12px 0' }}>
        <button className="text-button" style={{ display: 'flex', width: '100%', justifyContent: 'space-between', textAlign: 'left', fontWeight: 600 }} onClick={() => setOpen(open === i.id ? null : i.id)}>{i.question}<ChevronDown size={16}/></button>
        {open === i.id && <p style={{ marginTop: 8 }}>{i.answer}</p>}</div>)}</Card></>;
}

export function LiveLibraryPage() {
  const [items, setItems] = useState([]);
  useEffect(() => { get('/api/library').then((r) => setItems(r.items || [])).catch(() => {}); }, []);
  return <><PageHeading eyebrow="RESOURCES" title="Library" subtitle="Useful links and learning resources."/>
    {items.length === 0 ? <EmptyState title="No resources" text="Resources will appear here."/> : <Card><div className="table-scroll"><table><thead><tr><th>Resource</th><th>Category</th></tr></thead><tbody>
      {items.map((r) => <tr key={r.id}><td><a href={r.url} target="_blank" rel="noreferrer noopener"><b>{r.title}</b></a>{r.description && <small className="table-subline">{r.description}</small>}</td><td>{r.category || '—'}</td></tr>)}</tbody></table></div></Card>}</>;
}

// ---------------------------------------------------------------- живой календарь студента
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mondayOf = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const hm = (t) => String(t || '').slice(0, 5);
const toMin = (t) => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + (m || 0); };
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function LiveCalendarPage({ onToast }) {
  const [mode, setMode] = useState('Week'); const [anchor, setAnchor] = useState(new Date()); const [filter, setFilter] = useState('All events');
  const [data, setData] = useState({ classes: [], deadlines: [], personal: [] }); const [form, setForm] = useState(null); const [sel, setSel] = useState(null); const [soon, setSoon] = useState({ classes: [], deadlines: [], personal: [] });
  const today = iso(new Date());
  const range = mode === 'Month'
    ? (() => { const f = new Date(anchor.getFullYear(), anchor.getMonth(), 1); const s = mondayOf(f); return [s, addDays(s, 41)]; })()
    : (() => { const s = mondayOf(anchor); return [s, addDays(s, 6)]; })();
  const key = `${iso(range[0])}|${iso(range[1])}`;
  const load = () => get(`/api/student/calendar?from=${iso(range[0])}&to=${iso(range[1])}`).then(setData).catch(() => {});
  const loadSoon = () => get(`/api/student/calendar?from=${today}&to=${iso(addDays(new Date(), 21))}`).then(setSoon).catch(() => {});
  useEffect(() => { load(); }, [key]);
  useEffect(() => { loadSoon(); }, []);
  const mapEvents = (data) => [
    ...data.classes.map((c) => ({ id: `c${c.id}`, kind: 'Classes', day: String(c.day).slice(0, 10), start: toMin(c.start_time), end: toMin(c.end_time), title: c.title, code: c.code, sub: c.room || '', color: c.color || '#4f6bed' })),
    ...data.deadlines.map((d) => { const t = new Date(d.due_at); return { id: `d${d.id}`, kind: 'Deadlines', day: iso(t), start: t.getHours() * 60 + t.getMinutes(), end: t.getHours() * 60 + t.getMinutes() + 45, title: d.title, code: d.code, sub: `Deadline · ${cap(d.kind)}`, color: '#e36d87' }; }),
    ...data.personal.map((p) => { const t = new Date(p.starts_at); return { id: `p${p.id}`, pid: p.id, kind: 'Personal', day: iso(t), start: t.getHours() * 60 + t.getMinutes(), end: t.getHours() * 60 + t.getMinutes() + 45, title: p.title, code: 'Personal', sub: p.note || '', color: '#14a38b' }; }),
  ];
  const events = mapEvents(data).filter((e) => filter === 'All events' || e.kind === filter);
  const days = Array.from({ length: 7 }, (_, i) => addDays(range[0], i));
  const move = (n) => setAnchor(mode === 'Month' ? new Date(anchor.getFullYear(), anchor.getMonth() + n, 1) : addDays(anchor, 7 * n));
  const title = mode === 'Month' ? anchor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    : `${days[0].toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const add = async () => { try { await send('/api/student/calendar-events', 'POST', { title: form.title, starts_at: form.starts_at, note: form.note }); setForm(null); onToast('Reminder added'); load(); loadSoon(); } catch { onToast('Check the title and date'); } };
  const remove = async (pid) => { try { await send(`/api/student/calendar-events/${pid}`, 'DELETE'); setSel(null); onToast('Reminder deleted'); load(); loadSoon(); } catch { onToast('Could not delete'); } };
  const hours = Array.from({ length: 12 }, (_, i) => 8 + i); const H = 54;
  const ev = (e) => <button key={e.id} className="calendar-event" style={{ top: `${Math.max(0, (e.start - 480) / 60 * H)}px`, height: `${Math.max(30, (e.end - e.start) / 60 * H - 5)}px`, background: `${e.color}18`, borderLeftColor: e.color, color: e.color }} onClick={() => setSel(e)}><b>{e.code}</b><span>{e.title}</span><small>{e.sub}</small></button>;
  const upcoming = mapEvents(soon).filter((e) => e.kind !== 'Classes' && e.day >= today).sort((a, b) => (a.day + a.start).toString().localeCompare(b.day + b.start)).slice(0, 4);
  return <><PageHeading eyebrow="SCHEDULE" title="Calendar" subtitle="Your classes, deadlines and personal reminders in one place." actions={<><Button variant="outline" onClick={() => download('/api/student/calendar.ics', 'sdu-portal.ics').then(() => onToast('Calendar downloaded')).catch(() => onToast('Could not export the calendar'))}>Export .ics</Button><Button icon={Plus} onClick={() => setForm({ title: '', starts_at: '', note: '' })}>Add reminder</Button></>}/>
    <div className="calendar-toolbar"><div className="calendar-month"><button className="icon-btn" onClick={() => move(-1)}><ChevronDown style={{ transform: 'rotate(90deg)' }} size={18}/></button><h2>{title}</h2><button className="icon-btn" onClick={() => move(1)}><ChevronRight size={18}/></button><Button variant="outline" size="small" onClick={() => setAnchor(new Date())}>Today</Button></div>
      <div className="calendar-controls"><select className="select-control" value={filter} onChange={(e) => setFilter(e.target.value)}><option>All events</option><option>Classes</option><option>Deadlines</option><option>Personal</option></select>
        <div className="segmented">{['Month', 'Week', 'List'].map((m) => <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>{m}</button>)}</div></div></div>
    <div className="calendar-layout"><Card className="calendar-main-card"><div className="calendar-grid">
      {mode === 'Week' && <><div className="calendar-head-row"><div className="calendar-time-head"/>{days.map((d, i) => <div className={`calendar-day-head ${iso(d) === today ? 'today' : ''}`} key={i}><small>{DOW[i]}</small><b>{d.getDate()}</b></div>)}</div>
        <div className="calendar-time-grid"><div className="time-labels">{hours.map((h) => <div key={h}>{String(h).padStart(2, '0')}:00</div>)}</div>
          {days.map((d, i) => <div className={`calendar-day-column ${iso(d) === today ? 'today-col' : ''}`} key={i}>{hours.map((h) => <div className="calendar-hour" key={h}/>)}{events.filter((e) => e.day === iso(d)).map(ev)}</div>)}</div></>}
      {mode === 'Month' && <div className="month-grid">{days.length && Array.from({ length: 42 }, (_, i) => addDays(range[0], i)).map((d, i) => { const es = events.filter((e) => e.day === iso(d));
        return <button key={i} className={`month-day ${iso(d) === today ? 'month-today' : ''}`} style={{ opacity: d.getMonth() === anchor.getMonth() ? 1 : 0.4 }} onClick={() => { setAnchor(d); setMode('Week'); }}><span>{d.getDate()}</span>{es.slice(0, 3).map((e, k) => <i key={k} style={{ background: e.color }}/>)}</button>; })}</div>}
      {mode === 'List' && <div className="calendar-event-list">{events.length === 0 ? <EmptyState title="Nothing this week" text="No classes, deadlines or reminders."/> : [...events].sort((a, b) => (a.day + String(1000 + a.start)).localeCompare(b.day + String(1000 + b.start))).map((e) =>
        <button key={e.id} className="calendar-list-event" onClick={() => setSel(e)}><span style={{ background: e.color }}/><div><b>{e.title}</b><small>{new Date(e.day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {String(Math.floor(e.start / 60)).padStart(2, '0')}:{String(e.start % 60).padStart(2, '0')} · {e.sub || e.code}</small></div><ChevronRight size={16}/></button>)}</div>}
    </div></Card>
    <div className="calendar-side"><Card title="Coming up"><div className="upcoming-event-list">{upcoming.length === 0 ? <p className="muted">No deadlines or reminders in the next 3 weeks.</p> : upcoming.map((e) => { const d = new Date(e.day);
      return <div key={e.id} className="upcoming-event"><div className="upcoming-date"><b>{d.getDate()}</b><small>{d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()}</small></div><div><b>{e.title}</b><small>{e.code} · {e.kind === 'Deadlines' ? 'deadline' : e.sub}</small></div></div>; })}</div></Card></div></div>
    {form && <div className="modal-backdrop" onClick={() => setForm(null)}><div className="modal-card" onClick={(e) => e.stopPropagation()}><h3>New reminder</h3>
      <div style={{ display: 'grid', gap: 10, marginTop: 12 }}><input className="date-control" placeholder="Title" maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/>
        <input className="date-control" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })}/>
        <input className="date-control" placeholder="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}/>
        <div style={row}><Button onClick={add} disabled={!form.title || !form.starts_at}>Save</Button><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button></div></div></div></div>}
    {sel && <div className="modal-backdrop" onClick={() => setSel(null)}><div className="modal-card" onClick={(e) => e.stopPropagation()}><h3>{sel.title}</h3>
      <p>{sel.code} · {new Date(sel.day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p><p>{sel.sub}</p>
      <div style={row}>{sel.pid && <Button variant="outline" onClick={() => remove(sel.pid)}>Delete</Button>}<Button onClick={() => setSel(null)}>Close</Button></div></div></div>}</>;
}


// ---------------------------------------------------------------- Transcript на живых данных
const DEGREE_CREDITS = 240;           // объём программы: 240 кредитов (допущение, как и в демо-версии)

export function LiveTranscriptPage() {
  const [data, setData] = useState(null);
  useEffect(() => { get('/api/student/curriculum').then(setData).catch(() => setData({ courses: [] })); }, []);
  if (!data) return <><PageHeading eyebrow="ACADEMIC RECORD" title="Transcript & progress" subtitle="Your progress toward degree completion."/><Card><p>Loading…</p></Card></>;
  const taken = data.courses.filter((c) => ['Passed', 'Failed', 'Taken'].includes(c.status));
  const passed = taken.filter((c) => c.status === 'Passed').reduce((a, c) => a + Number(c.credits || 0), 0);
  const current = taken.filter((c) => c.status === 'Taken').reduce((a, c) => a + Number(c.credits || 0), 0);
  const closed = taken.filter((c) => ['Passed', 'Failed'].includes(c.status) && c.gpa_points !== null && c.gpa_points !== undefined);
  const cr = closed.reduce((a, c) => a + Number(c.credits || 0), 0);
  const gpa = cr ? (closed.reduce((a, c) => a + Number(c.gpa_points) * Number(c.credits || 0), 0) / cr).toFixed(2) : null;
  const graded = taken.filter((c) => c.status === 'Taken' && c.current_percent !== null);
  const gc = graded.reduce((a, c) => a + Number(c.credits || 0), 0);
  const avg = gc ? (graded.reduce((a, c) => a + Number(c.current_percent) * Number(c.credits || 0), 0) / gc).toFixed(1) : null;
  const share = Math.min(100, Math.round(passed / DEGREE_CREDITS * 100));
  return <><PageHeading eyebrow="ACADEMIC RECORD" title="Transcript & progress" subtitle="Courses from your record and the current semester." actions={<Button variant="outline" icon={Download} onClick={() => window.print()}>Print / Save PDF</Button>}/>
    <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 14, marginBottom: 16 }}>
      <StatCard label="Credits earned" value={`${passed} of ${DEGREE_CREDITS}`} foot={`${share}% of the degree`} icon={ClipboardCheck}/>
      <StatCard label="In progress" value={`${current} credits`} foot="Current semester" icon={CalendarClock} color="purple"/>
      <StatCard label={gpa ? 'GPA' : 'Semester average'} value={gpa || (avg ? `${avg}%` : '—')} foot={gpa ? 'Completed courses only' : 'Credit-weighted, graded work so far'} icon={ShieldCheck} color="green"/>
    </div>
    <Card title="Course history" subtitle="Only courses you are enrolled in or have completed">
      {taken.length === 0 ? <EmptyState title="No courses yet" text="Courses appear here after enrollment."/> :
        <div className="table-scroll"><table><thead><tr><th>Course</th><th>Semester</th><th>Credits</th><th>Grade</th><th>Letter</th><th>Status</th></tr></thead>
          <tbody>{taken.map((c) => <tr key={c.course_id}><td><b>{c.name}</b><small className="table-subline">{c.code}</small></td><td>{c.semester || '—'}</td><td>{c.credits}</td><td>{c.current_percent === null || c.current_percent === undefined ? '—' : `${Math.round(c.current_percent)}/100`}</td><td><b>{c.letter || '—'}</b></td><td><Status>{c.status === 'Taken' ? 'In progress' : c.status}</Status></td></tr>)}</tbody></table></div>}
      <p className="muted" style={{ marginTop: 10 }}>Degree volume of {DEGREE_CREDITS} credits is a fixed assumption of the portal.</p>
    </Card></>;
}

// ---------------------------------------------------------------- Study Planner на живых данных
const sessionsFor = (w) => (w >= 20 ? 3 : w >= 10 ? 2 : 1);
const dueLabel = (iso) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const daysLeft = (iso) => Math.ceil((new Date(iso) - new Date()) / 86400000);

export function LiveStudyPlannerPage({ onNavigate }) {
  const [dl, setDl] = useState(null); const [rk, setRk] = useState({ courses: [] });
  useEffect(() => {
    get('/api/student/deadlines').then((d) => setDl(d.items || [])).catch(() => setDl([]));
    get('/api/student/risk?lang=en').then(setRk).catch(() => {});
  }, []);
  if (!dl) return <><PageHeading eyebrow="STUDY SMARTER" title="Study planner" subtitle="Turn deadlines into manageable next steps."/><Card><p>Loading…</p></Card></>;
  const open = dl.filter((d) => d.submission_status === 'not_submitted');
  const done = dl.filter((d) => d.submission_status !== 'not_submitted');
  const week = open.filter((d) => daysLeft(d.due_at) <= 7);
  const later = open.filter((d) => daysLeft(d.due_at) > 7 && daysLeft(d.due_at) <= 28);
  const rated = (rk.courses || []).filter((c) => c.latest);
  const top = rated.length ? rated.reduce((a, c) => (Number(c.latest.risk_probability) > Number(a.latest.risk_probability) ? c : a)) : null;
  const tl = (d) => `Deadlines (${d})`;
  const col = (title, items, empty) => <Card title={title} subtitle={`${items.length} item${items.length === 1 ? '' : 's'}`}>
    {items.length === 0 ? <p className="muted">{empty}</p> : <div style={{ display: 'grid', gap: 10 }}>{items.map((d) => <div key={d.assessment_id} style={{ borderLeft: '3px solid var(--primary, #4f6bed)', paddingLeft: 10 }}>
      <b>{d.title}</b><small className="table-subline">{d.code} · due {dueLabel(d.due_at)} · {Math.round(Number(d.weight_pct))}% of the grade</small>
      {d.submission_status === 'not_submitted' && <small className="table-subline">Plan {sessionsFor(Number(d.weight_pct))} study session{sessionsFor(Number(d.weight_pct)) > 1 ? 's' : ''} before it</small>}</div>)}</div>}</Card>;
  return <><PageHeading eyebrow="STUDY SMARTER" title="Study planner" subtitle="Built from your real deadlines and risk signal." actions={<Button variant="outline" onClick={() => onNavigate && onNavigate('Calendar')}>Open calendar</Button>}/>
    <div className="planner-goal-banner"><div><b>{top ? `Focus first: ${top.code}` : 'Weekly goal'}</b>
      <p>{top ? `${top.name} has the highest risk signal (${cap(top.latest.risk_level)}, ${Math.round(Number(top.latest.risk_probability) * 100)}%).${top.factors && top.factors[0] ? ` Main factor: ${top.factors[0].text}.` : ''} It is a signal to check in, not a verdict.` : 'Risk estimates appear from week 4. Until then, work through the deadlines below in order.'}</p>
      <p className="muted">{week.length ? `${week.length} deadline${week.length === 1 ? '' : 's'} in the next 7 days.` : 'No deadlines in the next 7 days.'}</p></div></div>
    <div className="planner-columns" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 14 }}>
      {col('This week', week, 'Nothing due in the next 7 days.')}
      {col('Next 3 weeks', later, 'Nothing else is due in the next 4 weeks.')}
      {col('Submitted', done, 'No submitted work among upcoming deadlines.')}
    </div></>;
}
