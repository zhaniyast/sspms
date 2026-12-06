"""Сервисы портала: справки (document_requests), запись на office hours, FAQ, библиотека."""
from flask import Blueprint, jsonify, request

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
