"""Check the floor calculator and editable tracing tools in a fresh browser."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import fitz
from playwright.sync_api import sync_playwright


def exercise(p, temp):
    ev = p.evaluate
    def click(act):
        p.locator('[data-act="'+act+'"]:visible').first.click()
    def submit():
        click_submit = p.locator('dialog[open] button[type=submit]')
        click_submit.click()
        p.wait_for_selector('dialog[open]',state='hidden')
    def upload(act,file):
        with p.expect_file_chooser() as chooser:
            click(act)
        chooser.value.set_files(file)
    def export(act):
        with p.expect_download() as dl:
            click(act)
        path=temp/dl.value.suggested_filename
        dl.value.save_as(path)
        return path
    def tap(x,y):
        p.mouse.click(*ev("""([x,y])=>{
          const r=document.querySelector("#paper").getBoundingClientRect();
          return [r.x+origin[0]+x*scalePx,r.y+origin[1]+y*scalePx];
        }""",[x,y]))
    def key(text):
        p.keyboard.type(text)
        p.keyboard.press('Enter')
    def choose_floor(n):
        p.select_option('[name=active-floor]',str(n))

    p.wait_for_selector('#qnet')
    assert p.locator('.section-card').count()==5
    for i in range(5):
        click('qSection:'+str(i))
        assert p.locator('.q-item').count()==10
        for n in range(i*10+1,i*10+11):
            click('qItem:'+str(n))
            assert p.locator('.q-number').inner_text()==str(n).zfill(2)
    p.fill('#q-search','brickwork')
    click('qItem:12')
    click('qExample')
    p.fill('[data-q=rate]','6500')
    assert p.inner_text('#qnet')=='11.592 m³'
    click('qApply')
    assert ev('selectedRows[0].amount')==75348
    choose_floor(1)
    assert ev('!editLine() && currentFloor()==="1st floor"')
    p.fill('[data-q=v-0-1]','8')
    choose_floor(2)
    assert p.input_value('[data-q=v-0-1]')==''
    choose_floor(1)
    assert p.input_value('[data-q=v-0-1]')=='8'
    p.fill('[data-q=v-0-2]','3')
    p.fill('[data-q=v-0-3]','0.1')
    p.fill('[data-q=rate]','5000')
    click('qApply')
    assert ev('selectedRows[1].qty')==2.4
    click('qSection:0')
    click('qItem:8')
    click('qExample')
    click('qApply')
    click('qSection:1')
    with ZipFile(export('qExcel')) as book:
        a,b=(book.read('xl/worksheets/sheet%d.xml'%n).decode() for n in [1,2])
        assert '1st floor' in a and 'Brickwork' in a and 'RCC slab' not in a and 'Ground floor' not in a
        assert 'Calculation' in b and 'Thickness (m) = 0.1' in b and '0.23' not in b
    click('qReview')
    assert ev('billLines().length===1 && billLines()[0].amount===12000')
    p.select_option('[name=bill-floor]','all')
    assert ev('billLines().length===2')
    p.select_option('[name=bill-section]','all')
    assert ev('billLines().length===3')
    click('nav:calc')
    click('qFloor')
    submit()
    assert ev('currentFloor()')=='3rd floor'
    print('50 items, draft retention, separate floor totals and scoped XLSX passed.')

    upload('qImport','examples/rectangle.dxf')
    submit()
    tap(100,100)
    tap(3700,100)
    p.fill('[name=length]','10')
    submit()
    click('cadOpen')
    tap(1900,100)
    assert ev('entity().closed')
    click('cadBill')
    submit()
    assert ev('selectedRows.at(-1).qty===80 && project.groups.at(-1).floor===3')
    click('cadOpen')
    tap(1900,100)
    click('cadBill')
    p.select_option('[name=billtype]','8_m³')
    p.fill('[name=depth]','0.15')
    submit()
    assert ev('selectedRows.at(-1).qty===12')
    click('cadOpen')
    key('REC')
    tap(800,1000)
    key('@2,1')
    assert ev('Math.abs(QS.polygon(entity().p)*sheet().scale**2-2)<1e-6')
    key('CO')
    tap(800,1000)
    key('@3000mm,0')
    key('O')
    p.fill('[name=v]','0.1')
    submit()
    tap(3000,800)
    assert ev('Math.abs(QS.polygon(entity().p)*sheet().scale**2-2.64)<1e-6')
    key('E')
    assert ev('vectors().length')==3
    p.keyboard.press('Control+z')
    assert ev('traceMode && vectors().length===4')
    p.keyboard.press('Control+y')
    assert ev('traceMode && vectors().length===3')
    key('PL')
    tap(1000,1800)
    key('@1.5,0')
    key('@1<90')
    key('C')
    assert ev('entity().closed && entity().p.length===3')
    p.keyboard.press('F3')
    p.keyboard.press('F8')
    assert ev('!snapping && ortho')
    p.keyboard.press('F3')
    p.keyboard.press('F8')
    out=export('cadDXF')
    assert out.read_text().count('LWPOLYLINE')==4
    click('cadTake')
    upload('import',out)
    submit()
    assert ev('vectors().length===4 && vectors()[0].closed')
    choose_floor(0)
    assert ev('!sheet() && !levelSheets().length')
    choose_floor(3)
    assert ev('levelSheets().length===2 && vectors().length===4')
    print('Scaled DXF import, measurement, CAD editing and DXF round trip passed.')

    with fitz.open() as doc:
        page=doc.new_page(width=600,height=500)
        page.draw_rect(fitz.Rect(50,50,550,450),width=2)
        doc.save(temp/'vector.pdf')
        page.get_pixmap().save(temp/'plan.png')
    upload('import',temp/'vector.pdf')
    submit()
    assert ev('vectors().length===1 && vectors()[0].closed && vectors()[0].p.length===4')
    upload('import',temp/'plan.png')
    p.wait_for_function('sheet().name==="plan"')
    click('cadAuto')
    submit()
    assert ev('vectors().length')==4
    tap(300,50)
    for x,y in [(50,300),(300,450),(550,300)]:
        key('J')
        tap(x,y)
    assert ev('vectors().length===1 && entity().closed && QS.polygon(entity().p)===200000')
    click('cadCalibrate')
    tap(50,50)
    tap(550,50)
    p.fill('[name=length]','10')
    submit()
    click('cadOpen')
    tap(300,50)
    click('cadBill')
    submit()
    assert ev('selectedRows.at(-1).qty===80')
    click('export')
    saved=export('backup')
    p.reload()
    p.wait_for_selector('#qnet')
    assert ev('project.floor===3 && project.sheets.length===4 && selectedRows.length===6')
    before=ev('project.id')
    click('projects')
    upload('open',saved)
    p.wait_for_function('id=>project.id!==id && project.floor===3 && selectedRows.length===6',arg=before)
    p.wait_for_selector('dialog[open]',state='hidden')
    choose_floor(0)
    click('qSection:1')
    click('qItem:12')
    assert p.inner_text('#qnet')=='11.592 m³'
    assert ev('project.sheets.at(-1).vectors[0].closed')
    print('Vector PDF, scan detection, joins, local save and project backup passed.')


with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('YORK_CHROME'),args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':1366,'height':835})
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda ex: errors.append(str(ex)))
    p.goto(Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri())
    try:
        exercise(p,Path(tmp))
        assert not errors,errors
    finally:
        if errors:
            print(errors)
        browser.close()
