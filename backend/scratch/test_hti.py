from html2image import Html2Image

hti = Html2Image(output_path='scratch')
hti.screenshot(
    html_str='<div style="background:#111;color:#fff;padding:40px;font-family:sans-serif;border-radius:10px"><h1>Teste Dashboard Guilhermina</h1></div>',
    save_as='test.png',
    size=(800, 400)
)
print("HTML2IMAGE OK!")
