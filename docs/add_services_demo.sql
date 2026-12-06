-- Demo content for the new services pages (Documents, Office hours, Help/FAQ, Library).
-- Idempotent: safe to run several times.   psql "<url>" -f docs/add_services_demo.sql
BEGIN;

INSERT INTO faq_items (question, answer, language, sort_order)
SELECT q, a, 'en', n FROM (VALUES
 (10,'How do I see my grades?','Open Grades & GPA. Each course shows scores per assessment and the weight of the work still to do.'),
 (11,'What does the risk level mean?','It is a data-based estimate of the chance of falling behind in a course (low, medium, high). It supports a conversation; it is not a verdict.'),
 (12,'Why can I not see a risk estimate yet?','Estimates start in week 4 of the semester, when there is enough activity and score data.'),
 (13,'How do I upload an excuse document?','Open Attendance, choose the absence and upload the document. Your curator reviews it.'),
 (14,'How do I order a certificate?','Open Documents, choose the type and press Request. You get a notification when it is ready.'),
 (15,'How do I book an office hour?','Open Office hours, choose a free slot, add a short topic and press Book. The teacher accepts or declines.'),
 (16,'How do I change my password?','Passwords are issued by the administrator. Ask the support office to reset it.'),
 (17,'Who sees my data?','Students see their own data. Teachers see students of their courses, curators see their advisees.')
) v(n,q,a)
WHERE NOT EXISTS (SELECT 1 FROM faq_items f WHERE f.question = v.q);

INSERT INTO library_resources (title, url, description, category)
SELECT t,u,d,c FROM (VALUES
 ('SDU website','https://sdu.edu.kz','University news and general information','University'),
 ('Wikipedia: Machine learning','https://en.wikipedia.org/wiki/Machine_learning','Overview of the field','Learning'),
 ('Python documentation','https://docs.python.org/3/','Official language reference and tutorial','Learning'),
 ('PostgreSQL documentation','https://www.postgresql.org/docs/','SQL reference','Learning')
) v(t,u,d,c)
WHERE NOT EXISTS (SELECT 1 FROM library_resources r WHERE r.title = v.t);

-- upcoming office-hour slots for the next 2 weeks (only if there are fewer than 20 upcoming)
INSERT INTO office_hour_slots (teacher_id, starts_at, ends_at, capacity)
SELECT t.user_id, d.day + time '15:00' + (n * interval '1 hour'), d.day + time '16:00' + (n * interval '1 hour'), 2
FROM (SELECT user_id FROM teachers ORDER BY user_id LIMIT 8) t,
     generate_series(0, 1) n,
     (SELECT (current_date + g)::timestamp AS day FROM generate_series(1, 14) g
      WHERE extract(isodow FROM current_date + g) IN (2, 4)) d
WHERE (SELECT count(*) FROM office_hour_slots WHERE starts_at > now()) < 20 AND n = 0;

COMMIT;
