SELECT employeeId, name, role FROM lms.users WHERE employeeId = 'EMP001';
SELECT * FROM lms.courses;
INSERT INTO learningPlans (title, department, description, status, courses)
VALUES
    ('Sales Training Plan', 'Sales', 'Complete sales courses', 'active', '1'),
    ('HR Onboarding', 'HR', 'New employee training', 'active', '2');

INSERT INTO quizzes (title, courseId, questions)
VALUES
    ('Sales Quiz', 1, '[{"question":"What is upselling?","options":["Option1","Option2","Option3","Option4"],"answer":"Option1"}]'),
    ('HR Policy Quiz', 2, '[{"question":"What is leave policy?","options":["Option1","Option2","Option3","Option4"],"answer":"Option1"}]');