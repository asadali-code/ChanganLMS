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
    
    INSERT INTO courses (title, department, description, duration, progress, status)
VALUES
    ('Sales Fundamentals', 'Sales', 'Learn basic sales techniques', 10, 0, 'not-started'),
    ('HR Policies', 'HR', 'Understand company HR policies', 5, 0, 'not-started');

INSERT INTO learningPlans (title, department, description, status, courses)
VALUES
    ('Sales Training Plan', 'Sales', 'Complete sales courses', 'active', '1'),
    ('HR Onboarding', 'HR', 'New employee training', 'active', '2');

INSERT INTO quizzes (title, courseId, questions)
VALUES
    ('Sales Quiz', 1, '[{"question":"What is upselling?","options":["Selling more products","Discounting items","Returning products","Exchanging items"],"answer":"Selling more products"}]'),
    ('HR Policy Quiz', 2, '[{"question":"What is the leave policy?","options":["15 days","20 days","25 days","30 days"],"answer":"20 days"}]');
    
    CREATE DATABASE lms;
USE lms;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employeeId VARCHAR(50) UNIQUE,
    password VARCHAR(255),
    name VARCHAR(100),
    department VARCHAR(50),
    grade VARCHAR(50),
    role VARCHAR(20),
    enrolledCourses TEXT,
    completedCourses TEXT,
    learningPlans TEXT
);

CREATE TABLE courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    duration INT,
    progress INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'not-started'
);

CREATE TABLE learningPlans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    status VARCHAR(20),
    courses TEXT
);

CREATE TABLE quizzes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    courseId INT,
    questions TEXT
);

DROP DATABASE IF EXISTS lms;
CREATE DATABASE lms;
USE lms;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employeeId VARCHAR(50) UNIQUE,
    password VARCHAR(255),
    name VARCHAR(100),
    department VARCHAR(50),
    grade VARCHAR(50),
    role VARCHAR(20),
    enrolledCourses TEXT,
    completedCourses TEXT,
    learningPlans TEXT
);

CREATE TABLE courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    content TEXT,
    duration INT,
    status VARCHAR(20) DEFAULT 'not-started'
);

CREATE TABLE learningPlans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    status VARCHAR
    
    
    


DROP DATABASE IF EXISTS lms;
CREATE DATABASE lms;
USE lms;

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    employeeId VARCHAR(50) UNIQUE,
    password VARCHAR(255),
    name VARCHAR(100),
    department VARCHAR(50),
    grade VARCHAR(50),
    role VARCHAR(20),
    enrolledCourses TEXT,
    completedCourses TEXT,
    learningPlans TEXT
);

CREATE TABLE courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    content TEXT,
    duration INT,
    status VARCHAR(20) DEFAULT 'not-started'
);

CREATE TABLE learningPlans (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    department VARCHAR(50),
    description TEXT,
    status VARCHAR(20),
    courses TEXT
);

CREATE TABLE quizzes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(100),
    courseId INT,
    questions TEXT,
    FOREIGN KEY (courseId) REFERENCES courses(id)
);

CREATE TABLE userProgress (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT,
    courseId INT,
    materialCompleted TEXT,
    quizScore INT DEFAULT 0,
    progress INT DEFAULT 0,
    FOREIGN KEY (userId) REFERENCES users(id),
    FOREIGN KEY (courseId) REFERENCES courses(id)
);

-- Insert sample users (passwords are hashed for 'pass123' and 'pass456')
INSERT INTO users (employeeId, password, name, department, grade, role, enrolledCourses, completedCourses)
VALUES
    ('TRN001', '$2a$10$3XjKz2Y8s8x3z3Z3z3Z3z3u3z3z3z3z3z3z3z3z3z3z3z3z3z3z3z', 'Trainer One', 'Trainer', 'Senior', 'trainer', '', ''),
    ('SALES001', '$2a$10$4XjKz2Y8s8x3z3Z3z3Z3z3u3z3z3z3z3z3z3z3z3z3z3z3z3z3z3z', 'Sales Employee', 'Sales', 'Junior', 'employee', '', '');

-- Insert sample courses
INSERT INTO courses (title, department, description, content, duration, status)
VALUES
    ('Sales Fundamentals', 'Sales', 'Learn basic sales techniques', '[
        {"type": "text", "title": "Introduction", "data": "Welcome to Sales Fundamentals. Learn key sales techniques."},
        {"type": "video", "title": "Sales Techniques Video", "data": "https://www.youtube.com/embed/dQw4w9WgXcQ"},
        {"type": "pdf", "title": "Sales Guide", "data": "/uploads/sales_guide.pdf"}
    ]', 10, 'not-started'),
    ('HR Policies', 'HR', 'Understand company HR policies', '[
        {"type": "text", "title": "HR Introduction", "data": "Understand company HR policies and procedures."},
        {"type": "video", "title": "HR Policy Overview", "data": "https://www.youtube.com/embed/y8Yv4pnO7qc"},
        {"type": "pdf", "title": "HR Handbook", "data": "/uploads/hr_handbook.pdf"}
    ]', 5, 'not-started');

-- Insert sample learning plans
INSERT INTO learningPlans (title, department, description, status, courses)
VALUES
    ('Sales Training Plan', 'Sales', 'Complete sales courses', 'active', '1'),
    ('HR Onboarding', 'HR', 'New employee training', 'active', '2');

-- Insert sample quizzes
INSERT INTO quizzes (title, courseId, questions)
VALUES
    ('Sales Quiz', 1, '[
        {"question":"What is upselling?","options":["Selling more products","Discounting items","Returning products","Exchanging items"],"answer":"Selling more products"},
        {"question":"What is a sales funnel?","options":["A marketing model","A product type","A customer survey","A pricing strategy"],"answer":"A marketing model"}
    ]'),
    ('HR Policy Quiz', 2, '[
        {"question":"What is the leave policy?","options":["15 days","20 days","25 days","30 days"],"answer":"20 days"},
        {"question":"What is the notice period?","options":["1 month","2 months","3 months","4 months"],"answer":"2 months"}
    ]');
    INSERT INTO courses (title, department, description, content, duration, status)
VALUES (
  'Debug Course',
  'All',
  'Test course for debugging',
  '[{"title":"Introduction","lectures":[{"title":"Welcome","type":"text","data":"Welcome to the course"},{"title":"Overview","type":"text","data":"Course overview"}]}]',
  5,
  'not-started'
);

USE lms;
INSERT INTO learningPlans (title, department, description, status, courses)
VALUES
    ('Sales Training Plan', 'Sales', 'Complete sales courses', 'active', '1'),
    ('HR Onboarding', 'HR', 'New employee training', 'active', '2');courses 