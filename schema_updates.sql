-- Create trainingProposals table
CREATE TABLE trainingProposals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    courseId INT,
    learningPlanId INT,
    department VARCHAR(50),
    proposedBy VARCHAR(50),
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE SET NULL,
    FOREIGN KEY (learningPlanId) REFERENCES learningPlans(id) ON DELETE SET NULL
);

-- Create trainingAssignments table
CREATE TABLE trainingAssignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    proposalId INT,
    employeeId VARCHAR(50),
    courseId INT,
    learningPlanId INT,
    assignedBy VARCHAR(50),
    assignedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (proposalId) REFERENCES trainingProposals(id) ON DELETE CASCADE,
    FOREIGN KEY (employeeId) REFERENCES users(employeeId) ON DELETE CASCADE,
    FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE,
    FOREIGN KEY (learningPlanId) REFERENCES learningPlans(id) ON DELETE CASCADE,
    UNIQUE (proposalId, employeeId)
);

-- Add isHOD column to users table
ALTER TABLE users ADD COLUMN isHOD BOOLEAN DEFAULT FALSE;

-- Set isHOD for sample HOD users (adjust employee IDs as needed)
UPDATE users SET isHOD = TRUE WHERE employeeId IN ('SALESMGR001', 'HRMGR001');

-- Insert test data for verification
INSERT INTO trainingProposals (courseId, department, proposedBy, status)
VALUES (1, 'Sales', 'HR001', 'pending')
ON DUPLICATE KEY UPDATE courseId = 1;

INSERT INTO users (employeeId, name, department, password, isHOD)
VALUES ('SALESMGR001', 'Sales Manager', 'Sales', '$2a$10$4aXz9Z8Qz8z9Z8Qz8z9Z8uQz8z9Z8Qz8z9Z8Qz8z9Z8Qz8z9Z8Qz', TRUE)
ON DUPLICATE KEY UPDATE isHOD = TRUE;

INSERT INTO users (employeeId, name, department, password, enrolledCourses, completedCourses)
VALUES ('SALES001', 'Sales User', 'Sales', '$2a$10$4aXz9Z8Qz8z9Z8Qz8z9Z8uQz8z9Z8Qz8z9Z8Qz8z9Z8Qz8z9Z8Qz', '1', '')
ON DUPLICATE KEY UPDATE name = 'Sales User';