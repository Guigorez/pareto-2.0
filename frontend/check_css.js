const fs = require('fs');
const html = fs.readFileSync('output_home.html', 'utf16le');
const match = html.match(/href=.((\/_next\/static\/chunks\/[^"']*?\.css))./i);
if(match){
  fetch('http://localhost:3000' + match[1]).then(r=>r.text()).then(css=>{
    console.log('Contains dark:bg-neutral-900: ' + css.includes('dark\\:bg-neutral-900'));
    console.log('Contains @media (prefers-color-scheme: dark): ' + css.includes('prefers-color-scheme'));
    console.log('Contains html.light: ' + css.includes('html.light'));
  });
}
