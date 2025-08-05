// test-password.js
import bcrypt from 'bcryptjs';
const storedHash = '$2a$10$u447rjaWFxyukDNi.f8LyuaONpJoYFvZRz4KLy.rCU.br0OQ4QaKO';  
const password = 'pass456';
console.log(bcrypt.compareSync(password, storedHash)); // Should print true