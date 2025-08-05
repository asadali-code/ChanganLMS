import fetch from 'node-fetch';

async function registerUser() {
    try {
        const response = await fetch('http://localhost:3000/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                employeeId: 'EMP001',
                password: 'pass123',
                name: 'John Doe',
                department: 'Sales',
                grade: 'Senior',
                role: 'admin'
            })
        });
        const data = await response.json();
        console.log(data);
    } catch (error) {
        console.error('Error registering user:', error);
    }
}

registerUser();