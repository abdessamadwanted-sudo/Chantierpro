import assert from 'node:assert/strict';

// Plan et PDF fictifs. Le pincement passe par les événements tactiles du navigateur.
export async function verifyQuality360Viewer(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /attribute transform/.test(message.text())) errors.push(message.text());
  });
  await page.waitForFunction(() => !!window.PDFLib && !!window.pdfjsLib);
  await page.evaluate(async () => {
    const projectId = App.project.id;
    const doc = await PDFLib.PDFDocument.create();
    doc.addPage([595, 842]).drawText('Quality 360 - page 1', { x: 40, y: 700 });
    doc.addPage([595, 842]).drawText('Quality 360 - page 2', { x: 40, y: 700 });
    const pdf = new Blob([await doc.save()], { type: 'application/pdf' });
    const image = document.createElement('canvas');
    image.width = image.height = 1_000;
    image.getContext('2d').fillRect(0, 0, 1_000, 1_000);
    const blob = await new Promise(resolve => image.toBlob(resolve));
    await DB.putRaw('files', { id: 'q360-pdf', projectId, name: 'Recette.pdf', blob: pdf });
    await DB.putRaw('files', { id: 'q360-image', projectId, name: 'Recette.png', blob });
    const plan = { id: 'q360-plan', projectId, name: 'Plan fictif', fileId: 'q360-image', pdfFileId: 'q360-pdf', pdfPage: 1,
      w: 1_000, h: 1_000, annotations: [] };
    await DB.putRaw('plans', plan);
    await DB.putRaw('links', { id: 'q360-repere', projectId, planId: plan.id, kind: 'planlink', shape: 'point',
      x: 500, y: 500, rot: 90, name: 'Coupe fictive', fileId: 'q360-pdf', items: [] });
    await openPlanViewer(plan, planCtx(() => {}));
  });
  const viewer = page.locator('.fullpage .viewer').last();
  await viewer.locator('.g-links g[transform^="translate(500,500)"]').first().waitFor();
  await page.waitForFunction(() => {
    const view = document.querySelector('.fullpage .viewer');
    const stage = view?.querySelector('.stage');
    return stage?.style.transform && stage.getBoundingClientRect().width <= view.clientWidth;
  });
  const planWidth = await viewer.locator('.stage').evaluate(el => el.getBoundingClientRect().width);
  const bounds = await viewer.boundingBox();
  const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 24, y, id: 1 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x - 24, y, id: 1 }, { x: x + 24, y, id: 2 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 96, y, id: 1 }, { x: x + 96, y, id: 2 }] });
    await page.waitForFunction(width => document.querySelector('.fullpage .viewer .stage').getBoundingClientRect().width > width * 1.5, planWidth);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await touch.detach();
  }
  const finite = await viewer.locator('svg [transform]').evaluateAll(elements => elements.every(el =>
    !/NaN|Infinity/.test(el.getAttribute('transform')) && Array.from(el.transform.baseVal).every(item =>
      ['a', 'b', 'c', 'd', 'e', 'f'].every(axis => Number.isFinite(item.matrix[axis])))));
  assert.equal(finite, true);
  await page.waitForFunction(() => [...document.querySelectorAll('.viewer canvas.hd')].some(canvas => canvas.width > 0 && canvas.style.opacity === '1'));
  await viewer.locator('canvas.hd').evaluateAll(canvases => { window.testPlanCanvases = canvases; });
  await page.locator('.fullpage [data-a=back]').last().tap();
  assert.equal(await page.evaluate(() => window.testPlanCanvases.every(canvas => canvas.width === 0 && canvas.height === 0)), true);

  await page.evaluate(async () => showPdf((await DB.get('files', 'q360-pdf')).blob, 'PDF de recette'));
  const reader = page.locator('.lightbox').last();
  await reader.locator('canvas[data-p="2"]').waitFor();
  await page.waitForFunction(() => document.querySelector('.lightbox canvas[data-p="1"]')?._r === true);
  assert.equal(await reader.locator('canvas[data-p]').count(), 2);
  await reader.locator('[data-a=find]').tap();
  const search = reader.locator('.pdf-find input');
  await search.fill('page 2');
  await search.press('Enter');
  await reader.locator('[data-fc]').getByText('1/1').waitFor();
  await reader.locator('[data-a=x]').tap();
  await reader.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Quality 360 : pincement tactile, transformations SVG et lecture PDF multipage validés.');
}
