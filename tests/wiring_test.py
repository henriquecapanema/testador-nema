"""Aba Ligações: diagrama e tabela seguem os pinos do /status em todos os modos, e nenhum sinal cruza a placa."""
import asyncio, os, pathlib
from playwright.async_api import async_playwright

U = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'previa.html').as_uri()
SHOTS = os.environ.get('SHOTS')
MODES = [('tb6600', 'pulse', ''), ('tmc2209', 'pulse', ''), ('servo42d', 'pulse', ''),
         ('servo42d', 'can', 'hvd230'), ('servo42d', 'can', 'mcp2551'), ('braco', 'pulse', '')]
# (pins no /status, pinos esperados no desenho); None = firmware antigo, que não informa
CASES = [([19, 21, 18], [19, 21, 18]), ([25, 26, 27], [25, 26, 27]), (None, [25, 26, 27]), ([16, 22, 4], [16, 22, 4])]
NAMES = {16: 'RX2'}
fails = 0


def ok(c, m):
    global fails
    print(('ok   ' if c else 'FALHOU ') + m)
    fails += not c


# trechos do fio dentro da placa (x 800–1032, y 56–556), fora da faixa dos pinos de onde ele sai
CROSS = '''()=>[...document.querySelectorAll('#wdiag .wire')].filter(g=>g.dataset.id!=='usb').filter(g=>{
  const p=g.querySelector('.core'),n=p.getTotalLength();
  for(let i=0;i<=n;i+=3){const q=p.getPointAtLength(i);if(q.x>822&&q.x<1010&&q.y>56&&q.y<556)return true;}return false;}).map(g=>g.dataset.id)'''


async def case(b, pins, want):
    pg = await b.new_page(viewport={'width': 1500, 'height': 1100})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.add_init_script(f'window.__PINS={"null" if pins is None else pins}')
    await pg.goto(U)
    await pg.click('.tab[data-tab="wire"]')
    await pg.wait_for_timeout(900)
    for drv, bus, x in MODES:
        for pwr in ('usb', 'buck'):
            await pg.evaluate(f"()=>{{Object.assign(WIRE,{{drv:'{drv}',svBus:'{bus}',xcvr:'{x or 'hvd230'}',pwr:'{pwr}'}});renderWiring();}}")
            await pg.wait_for_timeout(350)
            tag = f'{pins} {drv} {bus} {x} {pwr}'
            tab, svg, note = [await pg.evaluate(f"()=>$('{i}').{k}") for i, k in (('wtable', 'textContent'), ('wdiag', 'innerHTML'), ('pinWarn', 'textContent'))]
            good = 'NaN' not in svg and 'undefined' not in svg + tab
            if drv == 'braco':
                good &= ('Não ligue o braço' in note) == (want != [25, 26, 27])
            elif bus == 'can':
                can = await pg.evaluate('()=>[PINS.canTx,PINS.canRx]')
                good &= not set(can) & set(want) and all(f'D{c}' in tab for c in can)
            else:
                for sig, g in zip(('step', 'dir', 'ena'), want):
                    lab = await pg.evaluate(f"()=>document.querySelector('#wdiag [data-id=\"{sig}\"]').dataset.label")
                    good &= f'· {NAMES.get(g, f"D{g}")} →' in lab and f'(GPIO {g})' in tab
            if drv != 'braco':
                cross = await pg.evaluate(CROSS)
                good &= not cross
                if cross: tag += f' cruza: {cross}'
            ok(good, tag)
            if SHOTS and pins in ([19, 21, 18], [25, 26, 27]):
                await pg.locator('#tab-wire section').first.screenshot(path=f'{SHOTS}/w_{want[0]}_{drv}_{bus}_{x}_{pwr}.png')
    # troca de firmware com a aba aberta: redesenha sozinho
    await pg.evaluate("()=>{Object.assign(WIRE,{drv:'servo42d',svBus:'pulse'});renderWiring();window.__PINS=[13,14,12];}")
    await pg.wait_for_timeout(1500)
    ok('(GPIO 13)' in await pg.evaluate("()=>$('wtable').textContent") and await pg.evaluate("()=>$('enaPin').textContent") == 'pino GPIO 12',
       f'{pins} → [13, 14, 12] com a página aberta')
    ok(not errs, f'sem erros de JS {errs}')
    await pg.close()


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await asyncio.gather(*(case(b, *c) for c in CASES))
        await b.close()
    raise SystemExit(1 if fails else 0)


asyncio.run(main())
