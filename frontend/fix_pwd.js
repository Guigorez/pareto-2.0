const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const db = new Database('../backend/pareto_app.db');
const hash = bcrypt.hashSync('123456', 12);

const stmt = db.prepare(
    UPDATE account 
    SET password = ? 
    WHERE providerId = 'credential' 
    AND userId = (SELECT id FROM user WHERE email = 'admin@animoshop.com.br')
);
const info = stmt.run(hash);
console.log('Update info:', info);
db.close();
