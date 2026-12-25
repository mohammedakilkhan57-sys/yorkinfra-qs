"""Optional offline browser test. Run from the repository root with Playwright."""
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile
import os
import sys
from playwright.sync_api import sync_playwright

def exercise(p, temp):
    def click(act):
        p.locator('[data-act="'+act+'"]:visible').first.click()
    def submit():
        p.locator('dialog[open] button[type=submit]').click()
        p.wait_for_selector('dialog[open]',state='hidden')
    def upload(act,file):
        with p.expect_file_chooser() as chooser:
            click(act)
        chooser.value.set_files(file)
    def export(kind):
        click('export')
        with p.expect_download() as dl:
            click(kind)
        path=temp/dl.value.suggested_filename
        dl.value.save_as(path)
        return path
    def edit(selector,value):
        el=p.locator(selector).first
        el.fill(str(value))
        el.press('Tab')
    def point(x,y):
        return p.evaluate('([x,y])=>{const r=document.querySelector("#paper").getBoundingClientRect();return [r.x+origin[0]+x*scalePx,r.y+origin[1]+y*scalePx]}',[x,y])
    def draw(points):
        for x,y in points:
            p.mouse.click(*point(x,y))
    ev=p.evaluate
    click('projects')
    click('sample')
    p.wait_for_selector('#paper')
    assert ev('selectedRows[0].qty')==73.437
    assert ev('summary().total')==249210.77
    click('compare')
    submit()
    assert p.locator('#overlay').is_visible()
    p.keyboard.down('Alt')
    p.mouse.move(*point(250,300))
    p.mouse.down()
    p.mouse.move(*point(280,300))
    p.mouse.up()
    p.keyboard.up('Alt')
    assert ev('reference.x')>20
    click('endCompare')
    click('tool:area')
    draw([(410,175),(531,175),(531,282),(410,282)])
    click('finish')
    assert ev('selectedRows[0].qty')>78
    p.mouse.move(*point(410,175))
    p.mouse.down()
    p.mouse.move(*point(420,180))
    p.mouse.up()
    assert ev('Math.abs(findMark().p[0][0]-420)<3')
    click('undo')
    assert ev('Math.abs(findMark().p[0][0]-410)<3')
    click('undo')
    assert ev('selectedRows[0].qty')==73.437
    click('deduct')
    draw([(420,195),(455,195),(455,237),(420,237)])
    p.keyboard.press('Enter')
    assert ev('selectedRows[0].qty')<73.437
    click('undo')
    click('tool:count')
    draw([(422,199),(444,555)])
    assert ev('selectedRows[3].qty')==8
    click('undo')
    click('undo')
    click('tool:length')
    draw([(222,126),(322,126)])
    click('finish')
    assert abs(ev('selectedRows[4].qty')-20.46)<.05
    click('undo')
    click('tool:volume')
    draw([(132,155),(632,155),(632,555),(132,555)])
    click('finish')
    assert abs(ev('selectedRows[5].qty')-12)<.08
    edit('[data-update^="depth:"]',.3)
    assert abs(ev('selectedRows[5].qty')-24)<.16
    click('undo')
    click('undo')
    assert ev('summary().total')==249210.77
    click('nav:revisions')
    click('snapshot')
    submit()
    click('nav:rates')
    p.locator('[data-act^="breakdown:"]').first.click()
    p.fill('[name=material]','800')
    p.fill('[name=labour]','200')
    p.fill('[name=overhead]','10')
    p.fill('[name=profit]','10')
    submit()
    assert ev('selectedRows[0].rate')==1210
    edit('[data-update^="lib:"]',1000)
    assert ev('!project.rates[0].parts')
    assert ev('selectedRows[0].amount')==73437
    click('nav:revisions')
    assert 'Changed' in p.locator('tbody').inner_text()
    click('nav:boq')
    edit('[data-update="markup"]',10)
    edit('[data-update="tax"]',5)
    assert ev('summary().total')>250000
    backup=export('backup')
    assert backup.stat().st_size>1000
    png=export('png')
    assert png.read_bytes()[:4]==b'\x89PNG'
    click('projects')
    click('new')
    p.fill('[name=name]','Test works')
    submit()
    click('nav:boq')
    click('importData')
    upload('schedule','examples/schedule.csv')
    submit()
    assert ev('summary().total')==359296.5
    book=export('xlsx')
    with ZipFile(book) as z:
        assert z.testzip() is None
        for name in z.namelist():
            ElementTree.fromstring(z.read(name))
        xml=z.read('xl/worksheets/sheet1.xml')
        assert b'359296.5' in xml and b'ROUND(D4*E4,2)' in xml
    assert 'Brick masonry' in export('csv').read_text(encoding='utf-8')
    click('nav:takeoff')
    upload('bim','examples/studio.ifc')
    p.wait_for_selector('#modelView canvas')
    p.locator('input[type=checkbox]').first.check()
    submit()
    assert ev('selectedRows[5].qty')==12
    click('nav:takeoff')
    upload('import','examples/rectangle.dxf')
    submit()
    assert ev('tool')=='scale'
    draw([(100,100),(3700,100)])
    p.fill('[name=length]','10')
    submit()
    assert abs(ev('sheet().scale')-10/3600)<.00002
    upload('import',png)
    p.wait_for_function('project.sheets.length===2')
    p.keyboard.press('Escape')
    click('nav:boq')
    pdf=temp/'sample.pdf'
    p.pdf(path=pdf)
    click('nav:takeoff')
    upload('import',pdf)
    submit()
    assert ev('project.sheets.length')==3
    p.wait_for_function("saveText==='Saved locally'")
    p.reload()
    click('nav:takeoff')
    p.wait_for_selector('#paper')
    assert ev('project.sheets.length')==3
    click('projects')
    upload('open',backup)
    p.wait_for_function('project.history.length===1')
    assert ev('selectedRows[0].amount')==73437
    click('nav:takeoff')
    p.set_viewport_size({'width':390,'height':844})
    click('drawer:left')
    assert p.locator('.leftpane').is_visible()
    click('drawer')
    click('drawer:right')
    assert p.locator('.rightpane').is_visible()
    assert ev('document.documentElement.scrollWidth<=390')

if __name__=='__main__':
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('YORK_CHROME') or None)
        p=browser.new_page(viewport={'width':1440,'height':900})
        p.set_default_timeout(6500)
        errors=[]
        p.on('pageerror',lambda ex:errors.append(str(ex)))
        p.on('console',lambda msg: print(msg.text[:160]) if msg.type=='error' else None)
        p.goto(Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri())
        try:
            exercise(p, Path(tmp))
            assert not errors,errors
        except Exception:
            print(errors,p.locator('dialog').text_content()[:400])
            raise
        finally:
            browser.close()
        print('Browser checks passed')
