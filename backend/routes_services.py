"""Сервисы портала: справки (document_requests), запись на office hours, FAQ, библиотека."""
import datetime as dt
from zoneinfo import ZoneInfo

from flask import Blueprint, Response, jsonify, request

from .access import conn, login_required, me
from .db import rows, one, run

bp = Blueprint('services', __name__, url_prefix='/api')

DOC_TYPES = ['Certificate of enrollment', 'Transcript', 'Certificate for military office',
             'Certificate of scholarship', 'Letter of recommendation request']


# ------------------------------------------------------------------ справки
@bp.get('/student/documents')
@login_required('student')
def documents():
    c = conn()
    return jsonify(types=DOC_TYPES, items=rows(c, '''
        SELECT id, doc_type, status, created_at FROM document_requests
        WHERE student_id = %(u)s ORDER BY created_at DESC, id DESC''', {'u': me()['id']}))


@bp.post('/student/documents')
@login_required('student')
def documents_create():
    c = conn(); uid = me()['id']
    d = request.get_json(force=True, silent=True) or {}
    t = (d.get('doc_type') or '').strip()
    if t not in DOC_TYPES:
        return jsonify(error='unknown_doc_type'), 400
    if one(c, "SELECT 1 FROM document_requests WHERE student_id=%(u)s AND doc_type=%(t)s AND status IN ('new','processing')",
           {'u': uid, 't': t}):
        return jsonify(error='already_requested'), 409
    r = run(c, '''INSERT INTO document_requests (student_id, doc_type) VALUES (%(u)s, %(t)s)
                  RETURNING id, doc_type, status, created_at''', {'u': uid, 't': t})[0]
    c.commit()
    return jsonify(r), 201


@bp.get('/admin/documents')
@login_required('admin')
def admin_documents():
    c = conn()
    return jsonify(items=rows(c, '''
        SELECT d.id, d.doc_type, d.status, d.created_at, s.first_name || ' ' || s.last_name AS student, s.user_id AS student_id
        FROM document_requests d JOIN students s ON s.user_id = d.student_id
        ORDER BY (d.status IN ('new','processing')) DESC, d.created_at DESC LIMIT 200'''))


@bp.post('/admin/documents/<int:did>')
@login_required('admin')
def admin_documents_set(did):
    c = conn()
    st = (request.get_json(force=True, silent=True) or {}).get('status')
    if st not in ('processing', 'ready', 'rejected'):
        return jsonify(error='bad_status'), 400
    r = run(c, 'UPDATE document_requests SET status=%(s)s WHERE id=%(i)s RETURNING student_id, doc_type', {'s': st, 'i': did})
    if not r:
        return jsonify(error='not_found'), 404
    run(c, '''INSERT INTO notifications (user_id, type, title, link) VALUES (%(u)s, 'message', %(t)s, 'Documents')''',
        {'u': r[0]['student_id'], 't': f"{r[0]['doc_type']}: {st}"})
    c.commit()
    return jsonify(ok=True)


# ------------------------------------------------------------------ office hours
@bp.get('/student/office-hours')
@login_required('student')
def oh_student():
    c = conn(); uid = me()['id']
    return jsonify(items=rows(c, '''
        SELECT s.id, s.starts_at, s.ends_at, s.capacity, r.building || ' ' || r.number AS room,
               t.first_name || ' ' || t.last_name AS teacher,
               (SELECT count(*) FROM appointments a WHERE a.slot_id = s.id AND a.status <> 'declined') AS taken,
               m.status AS my_status, m.topic AS my_topic
        FROM office_hour_slots s
        JOIN teachers t ON t.user_id = s.teacher_id
        LEFT JOIN rooms r ON r.id = s.room_id
        LEFT JOIN appointments m ON m.slot_id = s.id AND m.student_id = %(u)s
        WHERE s.ends_at >= now() OR m.id IS NOT NULL
        ORDER BY s.starts_at LIMIT 100''', {'u': uid}))


@bp.post('/student/office-hours/<int:slot>/book')
@login_required('student')
def oh_book(slot):
    c = conn(); uid = me()['id']
    topic = ((request.get_json(force=True, silent=True) or {}).get('topic') or '').strip()[:200] or None
    s = one(c, 'SELECT id, teacher_id, capacity, starts_at FROM office_hour_slots WHERE id=%(i)s AND starts_at > now() FOR UPDATE',
            {'i': slot})
    if not s:
        return jsonify(error='slot_unavailable'), 404
    if one(c, 'SELECT 1 FROM appointments WHERE slot_id=%(i)s AND student_id=%(u)s', {'i': slot, 'u': uid}):
        return jsonify(error='already_booked'), 409
    taken = one(c, "SELECT count(*) AS n FROM appointments WHERE slot_id=%(i)s AND status <> 'declined'", {'i': slot})['n']
    if taken >= s['capacity']:
        return jsonify(error='slot_full'), 409
    run(c, 'INSERT INTO appointments (slot_id, student_id, topic) VALUES (%(i)s, %(u)s, %(t)s)', {'i': slot, 'u': uid, 't': topic})
    run(c, '''INSERT INTO notifications (user_id, type, title, link) VALUES (%(t)s, 'appointment_request', 'New office-hour request', 'Office hours')''',
        {'t': s['teacher_id']})
    c.commit()
    return jsonify(ok=True), 201


@bp.delete('/student/office-hours/<int:slot>/book')
@login_required('student')
def oh_cancel(slot):
    c = conn()
    run(c, "DELETE FROM appointments WHERE slot_id=%(i)s AND student_id=%(u)s AND status IN ('requested','accepted')",
        {'i': slot, 'u': me()['id']})
    c.commit()
    return jsonify(ok=True)


@bp.get('/teacher/office-hours')
@login_required('teacher', 'admin')
def oh_teacher():
    c = conn(); uid = me()['id']
    slots = rows(c, '''
        SELECT s.id, s.starts_at, s.ends_at, s.capacity, r.building || ' ' || r.number AS room FROM office_hour_slots s
        LEFT JOIN rooms r ON r.id = s.room_id WHERE s.teacher_id = %(u)s ORDER BY s.starts_at DESC LIMIT 60''', {'u': uid})
    apps = rows(c, '''
        SELECT a.id, a.slot_id, a.topic, a.status, st.first_name || ' ' || st.last_name AS student, st.user_id AS student_id
        FROM appointments a JOIN office_hour_slots s ON s.id = a.slot_id
        JOIN students st ON st.user_id = a.student_id WHERE s.teacher_id = %(u)s''', {'u': uid})
    for s in slots:
        s['appointments'] = [a for a in apps if a['slot_id'] == s['id']]
    return jsonify(items=slots)


@bp.post('/teacher/office-hours')
@login_required('teacher')
def oh_create():
    c = conn(); uid = me()['id']
    d = request.get_json(force=True, silent=True) or {}
    try:
        cap = max(1, min(int(d.get('capacity') or 1), 30))
        r = run(c, '''INSERT INTO office_hour_slots (teacher_id, starts_at, ends_at, capacity)
                      VALUES (%(u)s, %(a)s::timestamptz, %(b)s::timestamptz, %(c)s) RETURNING id''',
                {'u': uid, 'a': d.get('starts_at'), 'b': d.get('ends_at'), 'c': cap})
    except Exception:
        c.rollback()
        return jsonify(error='bad_slot'), 400
    c.commit()
    return jsonify(id=r[0]['id']), 201


@bp.post('/teacher/office-hours/appointments/<int:aid>')
@login_required('teacher')
def oh_set(aid):
    c = conn(); uid = me()['id']
    st = (request.get_json(force=True, silent=True) or {}).get('status')
    if st not in ('accepted', 'declined', 'done'):
        return jsonify(error='bad_status'), 400
    r = run(c, '''UPDATE appointments a SET status=%(s)s FROM office_hour_slots s
                  WHERE a.id=%(i)s AND s.id=a.slot_id AND s.teacher_id=%(u)s RETURNING a.student_id''',
            {'s': st, 'i': aid, 'u': uid})
    if not r:
        return jsonify(error='not_found'), 404
    run(c, '''INSERT INTO notifications (user_id, type, title, link) VALUES (%(u)s, 'message', %(t)s, 'Office hours')''',
        {'u': r[0]['student_id'], 't': f'Your office-hour request was {st}'})
    c.commit()
    return jsonify(ok=True)


# ------------------------------------------------------------------ FAQ и библиотека
@bp.get('/faq')
@login_required()
def faq():
    c = conn()
    lang = request.args.get('lang', 'en')
    items = rows(c, 'SELECT id, question, answer, language FROM faq_items WHERE language=%(l)s ORDER BY sort_order, id', {'l': lang})
    if not items:
        items = rows(c, 'SELECT id, question, answer, language FROM faq_items ORDER BY sort_order, id')
    return jsonify(items=items)


@bp.get('/library')
@login_required()
def library():
    return jsonify(items=rows(conn(), 'SELECT id, title, url, description, category FROM library_resources ORDER BY category, title'))


# ------------------------------------------------------------------ календарь студента
def _teacher_calendar(c, p):
    """Calendar of a teacher: classes of her own offerings, deadlines of their assessments, personal reminders."""
    own = """(o.teacher_id = %(u)s OR EXISTS (SELECT 1 FROM offering_staff f WHERE f.offering_id = o.id AND f.teacher_id = %(u)s))"""
    classes = rows(c, '''
        SELECT m.id, co.code, co.name AS title, o.color, m.meeting_date AS day, m.start_time, m.end_time, m.lesson_type,
               r.building || ' ' || r.number AS room
        FROM class_meetings m
        JOIN course_offerings o ON o.id = m.offering_id JOIN courses co ON co.id = o.course_id
        LEFT JOIN rooms r ON r.id = m.room_id
        WHERE ''' + own + ''' AND m.meeting_date BETWEEN %(a)s::date AND %(b)s::date
        ORDER BY m.meeting_date, m.start_time''', p)
    due = rows(c, '''
        SELECT x.id, co.code, x.title, x.kind, o.color, x.due_at
        FROM assessments x
        JOIN course_offerings o ON o.id = x.offering_id JOIN courses co ON co.id = o.course_id
        WHERE ''' + own + ''' AND x.due_at IS NOT NULL
          AND (x.due_at AT TIME ZONE 'Asia/Almaty')::date BETWEEN %(a)s::date AND %(b)s::date
        ORDER BY x.due_at''', p)
    mine = rows(c, '''
        SELECT id, title, starts_at, ends_at, note FROM calendar_events
        WHERE user_id = %(u)s AND (starts_at AT TIME ZONE 'Asia/Almaty')::date BETWEEN %(a)s::date AND %(b)s::date
        ORDER BY starts_at''', p)
    return classes, due, mine


def _calendar_rows(c, uid, a, b):
    try:
        p = {'u': uid, 'a': a, 'b': b}
        if me()['role'] == 'teacher':
            return _teacher_calendar(c, p)
        classes = rows(c, '''
            SELECT m.id, co.code, co.name AS title, o.color, m.meeting_date AS day, m.start_time, m.end_time, m.lesson_type,
                   r.building || ' ' || r.number AS room
            FROM enrollments e
            JOIN class_meetings m ON m.offering_id = e.offering_id AND (m.section_id IS NULL OR m.section_id = e.section_id)
            JOIN course_offerings o ON o.id = e.offering_id JOIN courses co ON co.id = o.course_id
            LEFT JOIN rooms r ON r.id = m.room_id
            WHERE e.student_id = %(u)s AND e.status = 'enrolled' AND m.meeting_date BETWEEN %(a)s::date AND %(b)s::date
            ORDER BY m.meeting_date, m.start_time''', p)
        due = rows(c, '''
            SELECT x.id, co.code, x.title, x.kind, o.color, x.due_at
            FROM enrollments e
            JOIN assessments x ON x.offering_id = e.offering_id AND x.status = 'published'
            JOIN course_offerings o ON o.id = e.offering_id JOIN courses co ON co.id = o.course_id
            WHERE e.student_id = %(u)s AND e.status = 'enrolled'
              AND (x.due_at AT TIME ZONE 'Asia/Almaty')::date BETWEEN %(a)s::date AND %(b)s::date
            ORDER BY x.due_at''', p)
        mine = rows(c, '''
            SELECT id, title, starts_at, ends_at, note FROM calendar_events
            WHERE user_id = %(u)s AND (starts_at AT TIME ZONE 'Asia/Almaty')::date BETWEEN %(a)s::date AND %(b)s::date
            ORDER BY starts_at''', p)
    except Exception:
        c.rollback()
        return None
    return classes, due, mine


@bp.get('/student/calendar')
@login_required('student', 'teacher')
def calendar():
    c = conn()
    got = _calendar_rows(c, me()['id'], request.args.get('from'), request.args.get('to'))
    if got is None:
        return jsonify(error='bad_range'), 400
    classes, due, mine = got
    return jsonify(classes=classes, deadlines=due, personal=mine)


# ---- экспорт в .ics (Google Calendar, Apple Calendar, Outlook)
TZ = ZoneInfo('Asia/Almaty')


def _utc(d, t=None):
    """Дата и время в Алматы или готовый timestamptz в формат iCalendar (UTC)."""
    if isinstance(d, dt.datetime):
        x = d if d.tzinfo else d.replace(tzinfo=TZ)
    else:
        x = dt.datetime.combine(d, t or dt.time(0, 0), tzinfo=TZ)
    return x.astimezone(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')


def _esc(s):
    return str(s or '').replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')


def build_ics(classes, deadlines, personal, now=None):
    stamp = (now or dt.datetime.now(dt.timezone.utc)).strftime('%Y%m%dT%H%M%SZ')
    out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SSPMS//Student portal//EN', 'CALSCALE:GREGORIAN',
           'X-WR-CALNAME:SDU Portal', 'X-WR-TIMEZONE:Asia/Almaty']

    def ev(uid, start, end, summary, desc='', place=''):
        out.extend(['BEGIN:VEVENT', f'UID:{uid}@sspms', f'DTSTAMP:{stamp}', f'DTSTART:{start}', f'DTEND:{end}',
                    f'SUMMARY:{_esc(summary)}'])
        if desc:
            out.append(f'DESCRIPTION:{_esc(desc)}')
        if place:
            out.append(f'LOCATION:{_esc(place)}')
        out.append('END:VEVENT')

    for m in classes:
        ev(f"class-{m['id']}", _utc(m['day'], m['start_time']), _utc(m['day'], m['end_time']),
           f"{m['code']} {m.get('lesson_type') or ''}".strip(), m['title'], m.get('room') or '')
    for d in deadlines:
        s = _utc(d['due_at'])
        e = (d['due_at'] + dt.timedelta(minutes=30)) if isinstance(d['due_at'], dt.datetime) else d['due_at']
        ev(f"due-{d['id']}", s, _utc(e), f"Deadline: {d['code']} {d['title']}", d.get('kind') or '')
    for p in personal:
        s = p['starts_at']
        e = p['ends_at'] or (s + dt.timedelta(hours=1))
        ev(f"mine-{p['id']}", _utc(s), _utc(e), p['title'], p.get('note') or '')
    out.append('END:VCALENDAR')
    return '\r\n'.join(out) + '\r\n'


@bp.get('/student/calendar.ics')
@login_required('student', 'teacher')
def calendar_ics():
    c = conn()
    today = dt.date.today()
    a = request.args.get('from') or (today - dt.timedelta(days=14)).isoformat()
    b = request.args.get('to') or (today + dt.timedelta(days=120)).isoformat()
    got = _calendar_rows(c, me()['id'], a, b)
    if got is None:
        return jsonify(error='bad_range'), 400
    return Response(build_ics(*got), mimetype='text/calendar',
                    headers={'Content-Disposition': 'attachment; filename="sdu-portal.ics"'})


@bp.post('/student/calendar-events')
@login_required('student', 'teacher')
def calendar_add():
    c = conn(); uid = me()['id']
    d = request.get_json(force=True, silent=True) or {}
    title = (d.get('title') or '').strip()[:200]
    if not title:
        return jsonify(error='title_required'), 400
    try:
        r = run(c, '''INSERT INTO calendar_events (user_id, title, starts_at, ends_at, note)
                      VALUES (%(u)s, %(t)s, %(s)s::timestamptz, %(e)s, %(n)s) RETURNING id''',
                {'u': uid, 't': title, 's': d.get('starts_at'), 'e': d.get('ends_at') or None, 'n': (d.get('note') or None)})
    except Exception:
        c.rollback()
        return jsonify(error='bad_date'), 400
    c.commit()
    return jsonify(id=r[0]['id']), 201


@bp.delete('/student/calendar-events/<int:eid>')
@login_required('student', 'teacher')
def calendar_del(eid):
    c = conn()
    run(c, 'DELETE FROM calendar_events WHERE id=%(i)s AND user_id=%(u)s', {'i': eid, 'u': me()['id']})
    c.commit()
    return jsonify(ok=True)
