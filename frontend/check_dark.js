const fs = require('fs');
const html = fs.readFileSync('output.html', 'utf16le');
console.log('class="dark":', html.includes('class="dark"'));
console.log('class="light":', html.includes('class="light"'));
console.log('data-theme="dark":', html.includes('data-theme="dark"'));
console.log('data-theme="light":', html.includes('data-theme="light"'));
