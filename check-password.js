import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

async function checkPassword() {
    const db = mysql.createPool({
        host: 'localhost',
        user: 'root',
        password: '1234567890', // Replace with your MySQL root password
        database: 'lms'
    });

    try {
        const [rows] = await db.query('SELECT password FROM users WHERE employeeId = ?', ['EMP001']);
        const user = rows[0];
        if (!user) {
            console.log('User EMP001 not found');
            return;
        }
        const isMatch = await bcrypt.compare('pass123', user.password);
        console.log('Does pass123 match the stored password?', isMatch);
        if (!isMatch) {
            console.log('Try logging in with a different password or reset it.');
        }
    } catch (error) {
        console.error('Error checking password:', error);
    }
}

checkPassword();