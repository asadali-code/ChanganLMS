import mysql from 'mysql2/promise';
import bcrypt from 'bcrypt';

const saltRounds = 10;
const newPassword = 'pass123'; // Change as needed

async function bulkResetPasswords() {
    const db = await mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '1234567890',
        database: process.env.DB_NAME || 'lms'
    });

    try {
        const [users] = await db.query('SELECT employeeId FROM users');
        console.log(`Found ${users.length} users`);

        for (const user of users) {
            const employeeId = user.employeeId;
            const hash = await bcrypt.hash(newPassword, saltRounds);
            await db.query('UPDATE users SET password = ? WHERE employeeId = ?', [hash, employeeId]);
            console.log(`Password reset for ${employeeId}`);
            console.log(`SQL: UPDATE users SET password = '${hash}' WHERE employeeId = '${employeeId}';`);
            await db.query('INSERT INTO notifications (employeeId, message) VALUES (?, ?)', [
                employeeId,
                `Your password has been reset to a new value. Contact your administrator.`
            ]);
        }
        console.log('All passwords reset successfully');
    } catch (err) {
        console.error('Error resetting passwords:', err);
    } finally {
        await db.end();
    }
}

bulkResetPasswords();