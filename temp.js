// temp.js
import bcrypt from 'bcryptjs';
console.log('TRN001 (pass123):', bcrypt.hashSync('pass123', 10));
console.log('SALES001 (pass456):', bcrypt.hashSync('pass456', 10));