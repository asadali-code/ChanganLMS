import express from 'express';
import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import 'dotenv/config';

const JWT_SECRET = process.env.JWT_SECRET || '867907875acdeaadd5ff2cedcc7fd54ab8a3b0f5c2e404c99e75f94a6740851c';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure Uploads directory exists
const uploadDir = path.join(__dirname, 'Uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '100mb' })); // Increased limit to handle larger JSON payloads
app.use(express.static('public'));
app.use('/Uploads', express.static(uploadDir));

// Multer setup for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const sanitizedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
        cb(null, `${Date.now()}-${sanitizedFilename}`);
    }
});
const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
        const fileTypes = /mp4|pdf/;
        const extname = fileTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = fileTypes.test(file.mimetype);
        if (extname && mimetype) {
            cb(null, true);
        } else {
            cb(new Error('Only MP4 and PDF files are allowed'));
        }
    },
    limits: { fileSize: 100 * 1024 * 1024 } // 100MB limit
});

// Database connection
const db = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '1234567890',
    database: process.env.DB_NAME || 'lms',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

// Initialize database tables
async function initializeDatabase() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employeeId VARCHAR(50) UNIQUE NOT NULL,
                name VARCHAR(100) NOT NULL,
                password VARCHAR(255) NOT NULL,
                department VARCHAR(50) NOT NULL,
                isHOD BOOLEAN DEFAULT FALSE,
                role ENUM('trainer', 'employee') DEFAULT 'employee',
                enrolledCourses TEXT
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS courses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                department VARCHAR(50) NOT NULL,
                description TEXT NOT NULL,
                duration INT NOT NULL,
                content TEXT,
                filePath VARCHAR(255),
                status ENUM('not-started', 'in-progress', 'completed') DEFAULT 'not-started',
                createdBy VARCHAR(50),
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS learningplans (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                department VARCHAR(50) NOT NULL,
                description TEXT NOT NULL,
                courses TEXT,
                status ENUM('not-started', 'in-progress', 'completed') DEFAULT 'not-started',
                createdBy VARCHAR(50),
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS quizzes (
                id INT AUTO_INCREMENT PRIMARY KEY,
                title VARCHAR(255) NOT NULL,
                courseId INT NOT NULL,
                questions TEXT,
                FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS userprogress (
                id INT AUTO_INCREMENT PRIMARY KEY,
                userId INT NOT NULL,
                courseId INT NOT NULL,
                progress INT DEFAULT 0,
                quizScore INT DEFAULT 0,
                materialCompleted TEXT,
                FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS trainingproposals (
                id INT AUTO_INCREMENT PRIMARY KEY,
                courseId INT,
                learningPlanId INT,
                department VARCHAR(50) NOT NULL,
                proposedBy VARCHAR(50) NOT NULL,
                status ENUM('pending', 'accepted', 'rejected') DEFAULT 'pending',
                feedback TEXT,
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE SET NULL,
                FOREIGN KEY (learningPlanId) REFERENCES learningplans(id) ON DELETE SET NULL
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS trainingassignments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employeeId VARCHAR(50) NOT NULL,
                courseId INT,
                learningPlanId INT,
                assignedBy VARCHAR(50) NOT NULL,
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE SET NULL,
                FOREIGN KEY (learningPlanId) REFERENCES learningplans(id) ON DELETE SET NULL
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS notifications (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employeeId VARCHAR(50) NOT NULL,
                message TEXT NOT NULL,
                createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Migrate existing tables to add missing columns
        const [courseColumns] = await db.query("SHOW COLUMNS FROM courses LIKE 'createdBy'");
        if (courseColumns.length === 0) {
            console.log('Adding createdBy column to courses table');
            await db.query('ALTER TABLE courses ADD COLUMN createdBy VARCHAR(50) NULL');
        }
        const [filePathColumns] = await db.query("SHOW COLUMNS FROM courses LIKE 'filePath'");
        if (filePathColumns.length === 0) {
            console.log('Adding filePath column to courses table');
            await db.query('ALTER TABLE courses ADD COLUMN filePath VARCHAR(255) NULL');
        }
        const [lpColumns] = await db.query("SHOW COLUMNS FROM learningplans LIKE 'createdBy'");
        if (lpColumns.length === 0) {
            console.log('Adding createdBy column to learningplans table');
            await db.query('ALTER TABLE learningplans ADD COLUMN createdBy VARCHAR(50) NULL');
        }

        console.log('Database tables checked/created and schema migrated');
    } catch (err) {
        console.error('Error initializing database:', err);
    }
}
initializeDatabase();

// Middleware to verify JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
        console.log('No token provided');
        return res.status(401).json({ error: 'Access token required' });
    }
    try {
        const user = jwt.verify(token, JWT_SECRET);
        req.user = user;
        next();
    } catch (err) {
        console.error('Token verification failed:', err.message);
        return res.status(403).json({ error: 'Invalid or expired token' });
    }
};

// Database connection test endpoint
app.get('/api/test-db', async (req, res) => {
    try {
        const [result] = await db.query('SELECT 1 as test');
        console.log('Database test successful');
        res.json({ status: 'Database connected', result });
    } catch (err) {
        console.error('Database test failed:', err);
        res.status(500).json({ error: 'Database connection failed', details: err.message });
    }
});

// Login endpoint
app.post('/api/login', async (req, res) => {
    const { employeeId, password } = req.body;
    if (!employeeId || !password) {
        console.log('Missing credentials:', { employeeId: !!employeeId, password: !!password });
        return res.status(400).json({ error: 'Employee ID and password required' });
    }
    try {
        const [users] = await db.query('SELECT * FROM users WHERE employeeId = ?', [employeeId]);
        if (users.length === 0) {
            console.log('User not found:', employeeId);
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const user = users[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            console.log('Invalid password for:', employeeId);
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const token = jwt.sign(
            { id: user.id, employeeId: user.employeeId, department: user.department, isHOD: user.isHOD, isTrainer: user.role === 'trainer' },
            JWT_SECRET,
            { expiresIn: '1h' }
        );
        console.log('Login successful:', { employeeId });
        res.json({
            user: {
                id: user.id,
                employeeId: user.employeeId,
                name: user.name,
                department: user.department,
                isHOD: user.isHOD,
                enrolledCourses: user.enrolledCourses
            },
            token
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Server error', details: err.message });
    }
});

// File upload endpoint
app.post('/api/upload', authenticateToken, upload.single('file'), (req, res) => {
    try {
        if (!req.file) {
            console.log('No file uploaded for:', req.user.employeeId);
            return res.status(400).json({ error: 'No file uploaded' });
        }
        const filePath = path.join('Uploads', req.file.filename).replace(/\\/g, '/');
        console.log('File uploaded:', { filename: req.file.filename, size: req.file.size, user: req.user.employeeId });
        res.json({ message: 'File uploaded successfully', filename: filePath });
    } catch (err) {
        console.error('Upload error:', { error: err.message, user: req.user.employeeId });
        res.status(500).json({ error: 'Failed to upload file', details: err.message });
    }
});

// Get all courses
app.get('/api/courses', authenticateToken, async (req, res) => {
    try {
        const [courses] = await db.query('SELECT * FROM courses');
        console.log('Courses fetched:', { count: courses.length, user: req.user.employeeId });
        res.json(courses);
    } catch (err) {
        console.error('Error fetching courses:', err);
        res.status(500).json({ error: 'Failed to fetch courses', details: err.message });
    }
});

// Add a course - Updated to handle file uploads
app.post('/api/courses', authenticateToken, upload.single('file'), async (req, res) => {
    console.log('=== Course Creation Request ===');
    console.log('User:', req.user);
    console.log('Request body:', req.body);
    console.log('File:', req.file);
    console.log('Headers:', req.headers);
    
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    
    const { title, department, description, duration, content } = req.body;
    
    // Log the received data
    console.log('Course submission data:', {
        title: title ? `"${title}"` : 'MISSING',
        department: department ? `"${department}"` : 'MISSING',
        description: description ? `"${description.substring(0, 50)}..."` : 'MISSING',
        duration: duration,
        durationType: typeof duration,
        content: content ? `${typeof content} (length: ${content.length})` : 'MISSING',
        file: req.file ? `${req.file.filename} (${req.file.size} bytes)` : 'NO FILE',
        user: req.user.employeeId
    });
    
    // Detailed field validation
    const missingFields = [];
    if (!title || title.trim() === '') missingFields.push('title');
    if (!department || department.trim() === '') missingFields.push('department');
    if (!description || description.trim() === '') missingFields.push('description');
    if (!duration) missingFields.push('duration');
    if (!content) missingFields.push('content');
    
    if (missingFields.length > 0) {
        console.log('Missing required fields:', missingFields);
        return res.status(400).json({ 
            error: 'Missing required fields', 
            missingFields: missingFields 
        });
    }
    
    // Validate and parse duration
    const parsedDuration = parseInt(duration);
    if (isNaN(parsedDuration) || parsedDuration <= 0) {
        console.log('Invalid duration:', { original: duration, parsed: parsedDuration });
        return res.status(400).json({ error: 'Duration must be a positive number' });
    }
    
    // Validate content (should be JSON string or object)
    let processedContent;
    try {
        if (typeof content === 'string') {
            JSON.parse(content);
            processedContent = content;
        } else if (typeof content === 'object') {
            processedContent = JSON.stringify(content);
        } else {
            throw new Error('Content must be JSON object or string');
        }
        console.log('Content processed successfully, length:', processedContent.length);
    } catch (err) {
        console.log('Content validation failed:', err.message);
        return res.status(400).json({ error: 'Invalid content format. Must be valid JSON.' });
    }
    
    // Handle file upload
    let filePath = null;
    if (req.file) {
        filePath = path.join('Uploads', req.file.filename).replace(/\\/g, '/');
        console.log('File uploaded:', { filename: req.file.filename, size: req.file.size });
    }
    
    try {
        console.log('Checking for createdBy and filePath columns...');
        const [columns] = await db.query("SHOW COLUMNS FROM courses LIKE 'createdBy'");
        const [filePathCol] = await db.query("SHOW COLUMNS FROM courses LIKE 'filePath'");
        let query, params;
        if (columns.length > 0 && filePathCol.length > 0) {
            console.log('createdBy and filePath columns exist, using full query');
            query = 'INSERT INTO courses (title, department, description, duration, content, filePath, status, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)';
            params = [title.trim(), department.trim(), description.trim(), parsedDuration, processedContent, filePath, 'not-started', req.user.employeeId];
        } else if (columns.length > 0) {
            console.log('filePath column missing, using query without filePath');
            query = 'INSERT INTO courses (title, department, description, duration, content, status, createdBy) VALUES (?, ?, ?, ?, ?, ?, ?)';
            params = [title.trim(), department.trim(), description.trim(), parsedDuration, processedContent, 'not-started', req.user.employeeId];
        } else {
            console.log('createdBy column missing, using fallback query');
            query = 'INSERT INTO courses (title, department, description, duration, content, status) VALUES (?, ?, ?, ?, ?, ?)';
            params = [title.trim(), department.trim(), description.trim(), parsedDuration, processedContent, 'not-started'];
        }
        
        console.log('Attempting database insertion...');
        const [result] = await db.query(query, params);
        
        console.log('✓ Course created successfully:', { 
            id: result.insertId, 
            title: title.trim(), 
            duration: parsedDuration,
            filePath,
            user: req.user.employeeId 
        });
        
        // Send notification to HODs
        try {
            await db.query(
                'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = ? AND isHOD = 1',
                [`New course "${title.trim()}" added by ${req.user.employeeId}`, department.trim()]
            );
            console.log('✓ Notifications sent to HODs');
        } catch (notifErr) {
            console.error('Warning: Failed to send notifications:', notifErr.message);
        }
        
        res.json({ 
            message: 'Course added successfully', 
            courseId: result.insertId,
            filePath: filePath,
            success: true
        });
        
    } catch (err) {
        console.error('✗ Database insertion failed:');
        console.error('Error details:', {
            message: err.message,
            code: err.code,
            errno: err.errno,
            sqlState: err.sqlState,
            sqlMessage: err.sqlMessage,
            sql: err.sql
        });
        
        if (err.code === 'ER_DATA_TOO_LONG') {
            return res.status(400).json({ 
                error: 'Data too long for database field',
                details: 'One of your fields exceeds the maximum allowed length'
            });
        } else if (err.code === 'ER_BAD_NULL_ERROR') {
            return res.status(400).json({ 
                error: 'Required field is null',
                details: err.message
            });
        } else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
            return res.status(400).json({ 
                error: 'Foreign key constraint failed',
                details: err.message
            });
        }
        
        res.status(500).json({ 
            error: 'Failed to add course', 
            details: err.message,
            code: err.code
        });
    }
});

// Delete a course
app.delete('/api/courses/:id', authenticateToken, async (req, res) => {
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { id } = req.params;
    try {
        const [course] = await db.query('SELECT title, department FROM courses WHERE id = ?', [id]);
        if (course.length === 0) {
            console.log('Course not found:', id);
            return res.status(404).json({ error: 'Course not found' });
        }
        await db.query('DELETE FROM courses WHERE id = ?', [id]);
        console.log('Course deleted:', { id, title: course[0].title, user: req.user.employeeId });
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = ? AND isHOD = 1',
            [`Course "${course[0].title}" deleted by ${req.user.employeeId}`, course[0].department]
        );
        res.json({ message: 'Course deleted successfully' });
    } catch (err) {
        console.error('Error deleting course:', err);
        res.status(500).json({ error: 'Failed to delete course', details: err.message });
    }
});

// Get all learning plans
app.get('/api/learningPlans', authenticateToken, async (req, res) => {
    try {
        const [plans] = await db.query('SELECT * FROM learningplans');
        console.log('Learning plans fetched:', { count: plans.length, user: req.user.employeeId });
        res.json(plans);
    } catch (err) {
        console.error('Error fetching learning plans:', err);
        res.status(500).json({ error: 'Failed to fetch learning plans', details: err.message });
    }
});

// Add a learning plan
app.post('/api/learningPlans', authenticateToken, async (req, res) => {
    console.log('POST /api/learningPlans - User:', req.user, 'Body:', req.body);
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { title, department, description, courses } = req.body;
    if (!title || !department || !description || !Array.isArray(courses)) {
        console.log('Missing or invalid fields:', { title: !!title, department: !!department, description: !!description, courses: Array.isArray(courses) });
        return res.status(400).json({ error: 'Missing or invalid required fields' });
    }
    try {
        for (const courseId of courses) {
            const [course] = await db.query('SELECT id FROM courses WHERE id = ?', [courseId]);
            if (!course.length) {
                console.log('Invalid course ID:', courseId);
                return res.status(400).json({ error: `Invalid course ID: ${courseId}` });
            }
        }
        const [result] = await db.query(
            'INSERT INTO learningplans (title, department, description, courses, status, createdBy) VALUES (?, ?, ?, ?, ?, ?)',
            [title, department, description, JSON.stringify(courses), 'not-started', req.user.employeeId]
        );
        console.log('Learning plan created:', { id: result.insertId, title, courses, user: req.user.employeeId });
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = ? AND isHOD = 1',
            [`New learning plan "${title}" added by ${req.user.employeeId}`, department]
        );
        res.json({ message: 'Learning plan added successfully', planId: result.insertId });
    } catch (err) {
        console.error('Error adding learning plan:', err);
        res.status(500).json({ error: 'Failed to add learning plan', details: err.message });
    }
});

// Delete a learning plan
app.delete('/api/learningPlans/:id', authenticateToken, async (req, res) => {
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { id } = req.params;
    try {
        const [plan] = await db.query('SELECT title, department FROM learningplans WHERE id = ?', [id]);
        if (plan.length === 0) {
            console.log('Learning plan not found:', id);
            return res.status(404).json({ error: 'Learning plan not found' });
        }
        await db.query('DELETE FROM learningplans WHERE id = ?', [id]);
        console.log('Learning plan deleted:', { id, title: plan[0].title, user: req.user.employeeId });
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = ? AND isHOD = 1',
            [`Learning plan "${plan[0].title}" deleted by ${req.user.employeeId}`, plan[0].department]
        );
        res.json({ message: 'Learning plan deleted successfully' });
    } catch (err) {
        console.error('Error deleting learning plan:', err);
        res.status(500).json({ error: 'Failed to delete learning plan', details: err.message });
    }
});

// Get all quizzes
app.get('/api/quizzes', authenticateToken, async (req, res) => {
    try {
        const [quizzes] = await db.query('SELECT * FROM quizzes');
        console.log('Quizzes fetched:', { count: quizzes.length, user: req.user.employeeId });
        res.json(quizzes.map(quiz => ({
            ...quiz,
            questions: JSON.parse(quiz.questions || '[]')
        })));
    } catch (err) {
        console.error('Error fetching quizzes:', err);
        res.status(500).json({ error: 'Failed to fetch quizzes', details: err.message });
    }
});

// Add a quiz
app.post('/api/quizzes', authenticateToken, async (req, res) => {
    console.log('POST /api/quizzes - User:', req.user, 'Body:', req.body);
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { title, courseId, questions } = req.body;
    if (!title || !courseId || !questions || !Array.isArray(questions)) {
        console.log('Missing or invalid fields:', { title: !!title, courseId: !!courseId, questions: Array.isArray(questions) });
        return res.status(400).json({ error: 'Missing or invalid required fields' });
    }
    try {
        const [course] = await db.query('SELECT id FROM courses WHERE id = ?', [courseId]);
        if (!course.length) {
            console.log('Invalid course ID:', courseId);
            return res.status(400).json({ error: 'Invalid course ID' });
        }
        const [result] = await db.query(
            'INSERT INTO quizzes (title, courseId, questions) VALUES (?, ?, ?)',
            [title, courseId, JSON.stringify(questions)]
        );
        console.log('Quiz created:', { id: result.insertId, title, courseId, user: req.user.employeeId });
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = (SELECT department FROM courses WHERE id = ?) AND isHOD = 1',
            [`New quiz "${title}" added for course ID ${courseId} by ${req.user.employeeId}`, courseId]
        );
        res.json({ message: 'Quiz added successfully', quizId: result.insertId });
    } catch (err) {
        console.error('Error adding quiz:', err);
        res.status(500).json({ error: 'Failed to add quiz', details: err.message });
    }
});

// Delete a quiz
app.delete('/api/quizzes/:id', authenticateToken, async (req, res) => {
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { id } = req.params;
    try {
        const [quiz] = await db.query('SELECT title, courseId FROM quizzes WHERE id = ?', [id]);
        if (!quiz.length) {
            console.log('Quiz not found:', id);
            return res.status(404).json({ error: 'Quiz not found' });
        }
        await db.query('DELETE FROM quizzes WHERE id = ?', [id]);
        console.log('Quiz deleted:', { id, title: quiz[0].title, user: req.user.employeeId });
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = (SELECT department FROM courses WHERE id = ?) AND isHOD = 1',
            [`Quiz "${quiz[0].title}" deleted by ${req.user.employeeId}`, quiz[0].courseId]
        );
        res.json({ message: 'Quiz deleted successfully' });
    } catch (err) {
        console.error('Error deleting quiz:', err);
        res.status(500).json({ error: 'Failed to delete quiz', details: err.message });
    }
});

// Enroll in a course
app.post('/api/enroll', authenticateToken, async (req, res) => {
    const { userId, courseId } = req.body;
    if (userId !== req.user.id) {
        console.log('Access denied: userId mismatch', { userId, tokenUserId: req.user.id });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        const [user] = await db.query('SELECT enrolledCourses FROM users WHERE id = ?', [userId]);
        if (!user.length) {
            console.log('User not found:', userId);
            return res.status(404).json({ error: 'User not found' });
        }
        const enrolledCourses = user[0].enrolledCourses ? user[0].enrolledCourses.split(',').map(Number) : [];
        if (enrolledCourses.includes(courseId)) {
            console.log('Already enrolled:', { userId, courseId });
            return res.json({ success: true, message: 'Already enrolled' });
        }
        const [assignment] = await db.query('SELECT id FROM trainingassignments WHERE employeeId = ? AND courseId = ?', [req.user.employeeId, courseId]);
        if (!assignment.length) {
            console.log('Not assigned to course:', { userId, courseId });
            return res.status(403).json({ error: 'Not assigned to this course' });
        }
        enrolledCourses.push(courseId);
        await db.query('UPDATE users SET enrolledCourses = ? WHERE id = ?', [enrolledCourses.join(','), userId]);
        const [course] = await db.query('SELECT title FROM courses WHERE id = ?', [courseId]);
        if (course.length) {
            await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
                req.user.employeeId,
                `You have enrolled in course "${course[0].title}"`
            ]);
        }
        console.log('User enrolled:', { userId, courseId });
        res.json({ success: true, message: 'Enrolled successfully' });
    } catch (err) {
        console.error('Error enrolling:', err);
        res.status(500).json({ error: 'Failed to enroll', details: err.message });
    }
});

// Complete course material
app.post('/api/completeMaterial', authenticateToken, async (req, res) => {
    const { userId, courseId, sectionIndex, lectureIndex } = req.body;
    if (userId !== req.user.id) {
        console.log('Access denied: userId mismatch', { userId, tokenUserId: req.user.id });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        const [course] = await db.query('SELECT content FROM courses WHERE id = ?', [courseId]);
        if (!course.length) {
            console.log('Course not found:', courseId);
            return res.status(404).json({ error: 'Course not found' });
        }
        const [progress] = await db.query('SELECT materialCompleted FROM userprogress WHERE userId = ? AND courseId = ?', [userId, courseId]);
        let materialCompleted = progress.length ? JSON.parse(progress[0].materialCompleted || '[]') : [];
        const completionKey = `${sectionIndex}:${lectureIndex}`;
        if (!materialCompleted.includes(completionKey)) {
            materialCompleted.push(completionKey);
        }
        const content = JSON.parse(course[0].content || '[]');
        const totalLectures = content.reduce((sum, section) => sum + (section.lectures || []).length, 0);
        const progressPercentage = totalLectures ? Math.round((materialCompleted.length / totalLectures) * 100) : 0;
        if (!progress.length) {
            await db.query(
                'INSERT INTO userprogress (userId, courseId, materialCompleted, progress, quizScore) VALUES (?, ?, ?, ?, ?)',
                [userId, courseId, JSON.stringify(materialCompleted), progressPercentage, 0]
            );
        } else {
            await db.query(
                'UPDATE userprogress SET materialCompleted = ?, progress = ? WHERE userId = ? AND courseId = ?',
                [JSON.stringify(materialCompleted), progressPercentage, userId, courseId]
            );
        }
        console.log('Material completed:', { userId, courseId, sectionIndex, lectureIndex, progressPercentage, user: req.user.employeeId });
        await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
            req.user.employeeId,
            `You completed a lecture in course ID ${courseId}`
        ]);
        res.json({ message: 'Lecture marked as completed' });
    } catch (err) {
        console.error('Error completing material:', err);
        res.status(500).json({ error: 'Failed to complete material', details: err.message });
    }
});

// Get user progress
app.get('/api/userProgress', authenticateToken, async (req, res) => {
    const { userId, courseId } = req.query;
    if (parseInt(userId) !== req.user.id) {
        console.log('Access denied: userId mismatch', { userId, tokenUserId: req.user.id });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        const [progress] = await db.query('SELECT * FROM userprogress WHERE userId = ? AND courseId = ?', [userId, courseId]);
        console.log('Progress fetched:', { userId, courseId, progress: progress[0] || {}, user: req.user.employeeId });
        res.json(progress.length ? progress[0] : { progress: 0, quizScore: 0, materialCompleted: '[]' });
    } catch (err) {
        console.error('Error fetching progress:', err);
        res.status(500).json({ error: 'Failed to fetch progress', details: err.message });
    }
});

// Submit quiz
app.post('/api/submitQuiz', authenticateToken, async (req, res) => {
    const { userId, courseId, quizId, score } = req.body;
    if (userId !== req.user.id) {
        console.log('Access denied: userId mismatch', { userId, tokenUserId: req.user.id });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        const [quiz] = await db.query('SELECT title FROM quizzes WHERE id = ?', [quizId]);
        if (!quiz.length) {
            console.log('Quiz not found:', quizId);
            return res.status(404).json({ error: 'Quiz not found' });
        }
        const [progress] = await db.query('SELECT * FROM userprogress WHERE userId = ? AND courseId = ?', [userId, courseId]);
        if (!progress.length) {
            await db.query(
                'INSERT INTO userprogress (userId, courseId, quizScore, progress) VALUES (?, ?, ?, ?)',
                [userId, courseId, score, score]
            );
        } else {
            await db.query(
                'UPDATE userprogress SET quizScore = ?, progress = GREATEST(progress, ?) WHERE userId = ? AND courseId = ?',
                [score, score, userId, courseId]
            );
        }
        console.log('Quiz submitted:', { userId, courseId, quizId, score, user: req.user.employeeId });
        await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
            req.user.employeeId,
            `You scored ${score}% on quiz "${quiz[0].title}"`
        ]);
        res.json({ success: true, message: 'Quiz submitted successfully' });
    } catch (err) {
        console.error('Error submitting quiz:', err);
        res.status(500).json({ error: 'Failed to submit quiz', details: err.message });
    }
});

// Get training assignments
app.get('/api/trainingAssignments', authenticateToken, async (req, res) => {
    const { employeeId, courseId, learningPlanId } = req.query;
    if (employeeId !== req.user.employeeId) {
        console.log('Access denied: employeeId mismatch', { employeeId, tokenEmployeeId: req.user.employeeId });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        let query = 'SELECT * FROM trainingassignments WHERE employeeId = ?';
        let params = [employeeId];
        if (courseId) {
            query += ' AND courseId = ?';
            params.push(parseInt(courseId));
        } else if (learningPlanId) {
            query += ' AND learningPlanId = ?';
            params.push(parseInt(learningPlanId));
        }
        const [assignments] = await db.query(query, params);
        console.log('Assignments fetched:', { employeeId, count: assignments.length, user: req.user.employeeId });
        res.json({ exists: assignments.length > 0 });
    } catch (err) {
        console.error('Error checking assignments:', err);
        res.status(500).json({ error: 'Failed to check assignments', details: err.message });
    }
});

// Add training proposal
app.post('/api/trainingProposals', authenticateToken, async (req, res) => {
    if (!req.user.isTrainer) {
        console.log('Access denied: not a trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: Trainers only' });
    }
    const { courseId, learningPlanId, department, proposedBy } = req.body;
    if (!courseId && !learningPlanId) {
        console.log('Missing course or learning plan:', { courseId, learningPlanId });
        return res.status(400).json({ error: 'Course or learning plan required' });
    }
    try {
        if (courseId) {
            const [course] = await db.query('SELECT id FROM courses WHERE id = ?', [courseId]);
            if (!course.length) {
                console.log('Invalid course ID:', courseId);
                return res.status(400).json({ error: 'Invalid course ID' });
            }
        }
        if (learningPlanId) {
            const [plan] = await db.query('SELECT id FROM learningplans WHERE id = ?', [learningPlanId]);
            if (!plan.length) {
                console.log('Invalid learning plan ID:', learningPlanId);
                return res.status(400).json({ error: 'Invalid learning plan ID' });
            }
        }
        const [result] = await db.query(
            'INSERT INTO trainingproposals (courseId, learningPlanId, department, proposedBy, status) VALUES (?, ?, ?, ?, ?)',
            [courseId || null, learningPlanId || null, department, proposedBy, 'pending']
        );
        const title = courseId
            ? (await db.query('SELECT title FROM courses WHERE id = ?', [courseId]))[0][0]?.title
            : (await db.query('SELECT title FROM learningplans WHERE id = ?', [learningPlanId]))[0][0]?.title;
        await db.query(
            'INSERT INTO notifications (employeeId, message) SELECT employeeId, ? FROM users WHERE department = ? AND isHOD = 1',
            [`New training proposal for "${title}" by ${proposedBy}`, department]
        );
        console.log('Proposal created:', { id: result.insertId, courseId, learningPlanId, user: req.user.employeeId });
        res.json({ message: 'Proposal submitted successfully', proposalId: result.insertId });
    } catch (err) {
        console.error('Error adding proposal:', err);
        res.status(500).json({ error: 'Failed to submit proposal', details: err.message });
    }
});

// Get training proposals with details
app.get('/api/trainingProposals', authenticateToken, async (req, res) => {
    if (!req.user.isHOD) {
        console.log('Access denied: not HOD', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD only' });
    }
    const { department, status } = req.query;
    try {
        let query = `
            SELECT 
                tp.id,
                tp.courseId,
                tp.learningPlanId,
                tp.department,
                tp.proposedBy,
                tp.status,
                tp.feedback,
                tp.createdAt,
                COALESCE(c.title, lp.title) AS title,
                COALESCE(c.description, lp.description) AS description,
                c.duration,
                lp.courses AS learningPlanCourses
            FROM trainingproposals tp
            LEFT JOIN courses c ON tp.courseId = c.id
            LEFT JOIN learningplans lp ON tp.learningPlanId = lp.id
            WHERE tp.department = ?
        `;
        const params = [department];
        if (status) {
            query += ' AND tp.status = ?';
            params.push(status);
        }
        const [proposals] = await db.query(query, params);
        console.log('Proposals fetched:', { department, status, count: proposals.length, user: req.user.employeeId });
        res.json(proposals.map(proposal => ({
            ...proposal,
            learningPlanCourses: proposal.learningPlanCourses ? JSON.parse(proposal.learningPlanCourses) : null
        })));
    } catch (err) {
        console.error('Error fetching proposals:', err);
        res.status(500).json({ error: 'Failed to fetch proposals', details: err.message });
    }
});

// Review training proposal (accept or reject)
app.post('/api/trainingProposals/:id/review', authenticateToken, async (req, res) => {
    if (!req.user.isHOD) {
        console.log('Access denied: not HOD', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD only' });
    }
    const { id } = req.params;
    const { action, feedback } = req.body;
    console.log('Review request:', { proposalId: id, action, feedback, user: req.user.employeeId });
    if (!action || !['accept', 'reject'].includes(action)) {
        console.log('Invalid action:', action);
        return res.status(400).json({ error: 'Invalid action: must be "accept" or "reject"' });
    }
    if (action === 'reject' && (!feedback || feedback.trim().length === 0)) {
        console.log('Feedback required for rejection');
        return res.status(400).json({ error: 'Feedback required for rejection' });
    }
    try {
        const [proposal] = await db.query('SELECT * FROM trainingproposals WHERE id = ?', [id]);
        if (!proposal.length) {
            console.log('Proposal not found:', id);
            return res.status(404).json({ error: 'Proposal not found' });
        }
        if (proposal[0].status !== 'pending') {
            console.log('Proposal already reviewed:', proposal[0].status);
            return res.status(400).json({ error: 'Proposal already reviewed' });
        }
        const newStatus = action === 'accept' ? 'accepted' : 'rejected';
        const feedbackValue = action === 'reject' ? feedback : null;
        await db.query(
            'UPDATE trainingproposals SET status = ?, feedback = ? WHERE id = ?',
            [newStatus, feedbackValue, id]
        );
        const title = proposal[0].courseId
            ? (await db.query('SELECT title FROM courses WHERE id = ?', [proposal[0].courseId]))[0][0]?.title
            : (await db.query('SELECT title FROM learningplans WHERE id = ?', [proposal[0].learningPlanId]))[0][0]?.title;
        await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
            proposal[0].proposedBy,
            `Your proposal for "${title}" has been ${newStatus}${action === 'reject' ? `: ${feedback}` : ''} by ${req.user.employeeId}`
        ]);
        console.log('Proposal reviewed:', { id, action, feedback, user: req.user.employeeId });
        res.json({ message: `Proposal ${newStatus} successfully` });
    } catch (err) {
        console.error('Error reviewing proposal:', err);
        res.status(500).json({ error: 'Failed to review proposal', details: err.message });
    }
});

// Assign employees to training
app.post('/api/trainingAssignments', authenticateToken, async (req, res) => {
    if (!req.user.isHOD) {
        console.log('Access denied: not HOD', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD only' });
    }
    const { proposalId, employeeIds, assignedBy } = req.body;
    if (!proposalId || !Array.isArray(employeeIds) || !employeeIds.length) {
        console.log('Missing fields:', { proposalId: !!proposalId, employeeIds: Array.isArray(employeeIds) && employeeIds.length });
        return res.status(400).json({ error: 'Proposal ID and employee IDs required' });
    }
    try {
        const [proposal] = await db.query('SELECT * FROM trainingproposals WHERE id = ?', [proposalId]);
        if (!proposal.length) {
            console.log('Proposal not found:', proposalId);
            return res.status(404).json({ error: 'Proposal not found' });
        }
        if (proposal[0].status !== 'accepted') {
            console.log('Proposal not accepted:', proposalId);
            return res.status(400).json({ error: 'Proposal must be accepted before assigning employees' });
        }
        for (const employeeId of employeeIds) {
            const [user] = await db.query('SELECT id FROM users WHERE employeeId = ?', [employeeId]);
            if (!user.length) {
                console.log('Invalid employee ID:', employeeId);
                return res.status(400).json({ error: `Invalid employee ID: ${employeeId}` });
            }
            await db.query(
                'INSERT INTO trainingassignments (employeeId, courseId, learningPlanId, assignedBy) VALUES (?, ?, ?, ?)',
                [employeeId, proposal[0].courseId, proposal[0].learningPlanId, assignedBy]
            );
            const title = proposal[0].courseId
                ? (await db.query('SELECT title FROM courses WHERE id = ?', [proposal[0].courseId]))[0][0]?.title
                : (await db.query('SELECT title FROM learningplans WHERE id = ?', [proposal[0].learningPlanId]))[0][0]?.title;
            await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
                employeeId,
                `You have been assigned to "${title}" by ${assignedBy}`
            ]);
        }
        console.log('Employees assigned:', { proposalId, employeeIds, user: req.user.employeeId });
        res.json({ message: 'Employees assigned successfully' });
    } catch (err) {
        console.error('Error assigning employees:', err);
        res.status(500).json({ error: 'Failed to assign employees', details: err.message });
    }
});

// Get users by department
app.get('/api/users', authenticateToken, async (req, res) => {
    if (!req.user.isHOD) {
        console.log('Access denied: not HOD', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD only' });
    }
    const { department } = req.query;
    try {
        const [users] = await db.query('SELECT employeeId, name FROM users WHERE department = ?', [department]);
        console.log('Users fetched:', { department, count: users.length, user: req.user.employeeId });
        res.json(users);
    } catch (err) {
        console.error('Error fetching users:', err);
        res.status(500).json({ error: 'Failed to fetch users', details: err.message });
    }
});

// Get all users (for HODs/trainers)
app.get('/api/users/list', authenticateToken, async (req, res) => {
    if (!req.user.isHOD && !req.user.isTrainer) {
        console.log('Access denied: not HOD or trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD or Trainer only' });
    }
    const { department } = req.query;
    try {
        let query = 'SELECT employeeId, name, department, isHOD, role FROM users';
        const params = [];
        if (department) {
            query += ' WHERE department = ?';
            params.push(department);
        }
        query += ' ORDER BY employeeId';
        const [users] = await db.query(query, params);
        console.log('User list fetched:', { department, count: users.length, user: req.user.employeeId });
        res.json(users);
    } catch (err) {
        console.error('Error fetching user list:', err);
        res.status(500).json({ error: 'Failed to fetch user list', details: err.message });
    }
});

// Reset user password (for HODs/trainers)
app.post('/api/users/resetPassword', authenticateToken, async (req, res) => {
    if (!req.user.isHOD && !req.user.isTrainer) {
        console.log('Access denied: not HOD or trainer', req.user.employeeId);
        return res.status(403).json({ error: 'Access denied: HOD or Trainer only' });
    }
    const { employeeId, newPassword } = req.body;
    if (!employeeId || !newPassword) {
        console.log('Missing fields:', { employeeId: !!employeeId, newPassword: !!newPassword });
        return res.status(400).json({ error: 'Employee ID and new password required' });
    }
    if (newPassword.length < 8) {
        console.log('Password too short:', newPassword.length);
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    try {
        const [users] = await db.query('SELECT id, name FROM users WHERE employeeId = ?', [employeeId]);
        if (users.length === 0) {
            console.log('User not found:', employeeId);
            return res.status(404).json({ error: 'User not found' });
        }
        const hash = await bcrypt.hash(newPassword, 10);
        await db.query('UPDATE users SET password = ? WHERE employeeId = ?', [hash, employeeId]);
        await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
            employeeId,
            `Your password has been reset by ${req.user.employeeId}`
        ]);
        console.log('Password reset:', { employeeId, resetBy: req.user.employeeId });
        res.json({ message: `Password reset successfully for ${employeeId}` });
    } catch (err) {
        console.error('Error resetting password:', err);
        res.status(500).json({ error: 'Failed to reset password', details: err.message });
    }
});

// Get notifications
app.get('/api/notifications', authenticateToken, async (req, res) => {
    const { employeeId } = req.query;
    if (employeeId !== req.user.employeeId) {
        console.log('Access denied: employeeId mismatch', { employeeId, tokenEmployeeId: req.user.employeeId });
        return res.status(403).json({ error: 'Access denied' });
    }
    try {
        const [notifications] = await db.query('SELECT * FROM notifications WHERE employeeId = ? ORDER BY createdAt DESC', [employeeId]);
        console.log('Notifications fetched:', { employeeId, count: notifications.length, user: req.user.employeeId });
        res.json(notifications);
    } catch (err) {
        console.error('Error fetching notifications:', err);
        res.status(500).json({ error: 'Failed to fetch notifications', details: err.message });
    }
});

// Start server
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});