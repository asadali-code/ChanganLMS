import bcrypt from 'bcrypt';e
bcrypt.hash('newpassword', 10).then(hash => console.log(hash));