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

    def val(n,v):
        p.locator('dialog[open] [name="'+n+'"]').fill(str(v))
    def opt(n,v):
        p.locator('[name="'+n+'"]').last.select_option(v)
    def scale():
        return ev('sheet().scale')
    def approx(x,y,tol=1e-8):
        assert abs(x-y)<tol,(x,y)
    def unit(v):
        opt('measure-unit',v)

    p.wait_for_selector('#qnet')
    click('qSection:1')
    click('qItem:12')
    click('qExample')
    p.fill('[data-q="rate"]','6500')
    click('qApply')
    for u in ('arch','mm','ft','in','m'):
        unit(u)
        assert ev('selectedRows[0].amount===75348 && selectedRows[0].qty===11.592')
    assert p.input_value('[data-q="v-0-3"]')=='0.23'
    assert p.input_value('[data-q="rate"]')=='6500'
    click('nav:takeoff')
    click('cadBlank')
    submit()
    key('REC')
    key('3,4')
    key('@5,4')
    click('cadBill')
    val('room','Hall')
    val('rate',125)
    submit()
    assert ev('selectedRows[1].qty')==20
    click('cadOpen')
    tap(300,1400)
    key('SC')
    val('v',2)
    submit()
    tap(300,1600)
    assert ev('selectedRows[1].qty===80 && selectedRows[1].amount===10000')
    click('cadTake')
    for u in ('arch','ft','in','mm','m'):
        unit(u)
        approx(scale(),.01)
        assert ev('selectedRows[1].qty===80 && selectedRows[1].amount===10000')
    click('item:new')
    val('width',1)
    val('height',2.1)
    val('room','Kitchen')
    submit()
    for x in (400,850,850):
        tap(x,900)
    assert ev('selectedRows[2].qty')==2
    click('item:new')
    opt('family','2')
    val('height',3)
    val('rate',18)
    val('room','Kitchen')
    p.locator('input[data-op]').check()
    submit()
    tap(300,800)
    tap(1300,800)
    click('finish')
    approx(ev('rowOf(group()).gross'),30)
    approx(ev('rowOf(group()).deduction'),4.2)
    approx(ev('rowOf(group()).qty'),25.8)
    click('group:'+ev('project.groups[2].id'))
    click('addMark')
    tap(900,1300)
    approx(ev('selectedRows[3].qty'),23.7)
    click('undo')
    approx(ev('selectedRows[3].qty'),25.8)
    click('item:new')
    opt('family','10')
    opt('method','customLength')
    val('name','Double faced panel')
    val('height',3)
    val('formula','L*H*2')
    val('rate',10)
    submit()
    tap(300,800)
    tap(1300,800)
    click('finish')
    approx(ev('selectedRows.at(-1).qty'),60)
    print('Five units, linked CAD edits, duplicate counts, live deductions and formulas passed.')

    click('nav:boq')
    opt('report-room','Kitchen')
    opt('report-category','Masonry')
    assert ev('billLines().length===1 && billLines()[0].amount===464.4')
    with ZipFile(export('qBillExport')) as book:
        sheet=book.read('xl/worksheets/sheet1.xml').decode()
        for word in ['Kitchen','Masonry','Gross','Deductions','25.8','464.4','30','4.2']:
            assert word in sheet,word
        assert 'Floor tiles' not in sheet
    ev('window.print=()=>{}')
    click('print')
    with fitz.open(stream=p.pdf(landscape=True),filetype='pdf') as result:
        text=' '.join(page.get_text() for page in result)
        for word in ['Kitchen','Masonry','Gross','Deductions','25.8']:
            assert word in text,(word,text)
        assert 'Floor tiles' not in text
    print('Room and category filtering, XLSX and PDF print output passed.')
    click('nav:takeoff')
    click('scale:verify')
    tap(300,800)
    tap(1300,800)
    val('length',8)
    p.locator('dialog[open] button[type=submit]').click()
    p.wait_for_selector('[data-act="scale:correct"]')
    approx(ev('sheet().verification.percent'),25)
    click('scale:correct')
    approx(scale(),.008)
    click('scale:menu')
    click('scale:factor')
    val('factor',.5)
    submit()
    approx(scale(),.004)
    click('scale:lock')
    click('tool:scale')
    assert ev('modal.open && sheet().locked && tool!=="scale"')
    click('close')
    click('scale:lock')
    click('scale:menu')
    click('scale:reset')
    submit()
    assert ev('!sheet().scale && paused(project.groups[1]) && selectedRows[2].qty===2')
    click('tool:scale')
    tap(300,800)
    tap(1300,800)
    opt('unit','arch')
    val('length','10′-6″')
    submit()
    approx(scale(),.0032004)
    click('scale:lock')

    choose_floor(1)
    with fitz.open() as doc:
        page=doc.new_page(width=600,height=500)
        page.draw_rect(fitz.Rect(50,50,550,450),width=.7)
        for name,x,y in [('D1',120,76),('D1',300,76),('D2',130,216),('W1',360,190),('W2',350,380)]:
            page.draw_rect(fitz.Rect(x-7,y-16,x+36,y+5),width=1.2)
            page.insert_text((x,y),name,fontsize=12)
        doc.save(temp/'tags.pdf')
        page.get_pixmap().save(temp/'tags.png')
    upload('import',temp/'tags.pdf')
    submit()
    p.wait_for_function('document.querySelector("#pdf-detail")?.dataset.zoom')
    click('scale:menu')
    click('scale:ratio')
    val('ratio','1:50')
    submit()
    approx(scale(),.0254*50/288)
    old=scale()
    click('zoomIn')
    click('zoomIn')
    p.wait_for_function('zoom>1.4 && +document.querySelector("#pdf-detail")?.dataset.zoom===scalePx')
    approx(scale(),old)
    click('fit')
    click('cadOpen')
    tap(500,240)
    assert ev('entity()?.closed')
    click('find:start')
    click('matchShape')
    assert p.locator('[data-check]').count()==2
    click('close')
    click('find:start')
    click('matchTags')
    assert p.locator('[data-check]').count()==5
    p.locator('[data-check="1"]').uncheck()
    submit()
    assert ev('listGroups().map(g=>g.name)')==['D1','D2','W1','W2']
    click('find:start')
    click('matchTags')
    assert p.locator('[data-check]').count()==1
    click('close')
    choose_floor(0)
    approx(scale(),.0032004)
    assert ev('sheet().locked')
    choose_floor(1)
    approx(scale(),old)
    assert not ev('sheet().locked')
    click('export')
    backup=export('backup')
    before=ev('project.id')
    click('projects')
    upload('open',backup)
    p.wait_for_function('id=>project.id!==id',arg=before)
    click('nav:takeoff')
    p.wait_for_function('document.querySelector("#pdf-detail")?.dataset.zoom')
    approx(scale(),old)
    print('Ratio, factor, reference, verification, lock, per-floor retention and sharp PDF zoom passed.')
    upload('import',temp/'tags.png')
    p.wait_for_function('sheet().name==="tags"')
    click('find:start')
    click('matchSample')
    tap(110,56)
    tap(162,86)
    p.wait_for_selector('[data-check]')
    assert p.locator('[data-check]').count()>=2
    print('Repeated shapes, text tags, correction, duplicate exclusion and scan matching passed.')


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
