import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {unzipSync} from 'fflate';
const sha=b=>createHash('sha256').update(b).digest('hex');
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  test(`sample-only evidence lab, ${viewport.width}px`,async({page})=>{
    await page.setViewportSize(viewport);
    const external=[],errors=[];
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:4175/'))external.push(r.url());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy/i.test(m.text()))errors.push(m.text());});
    await page.goto('/sample-lab.html');
    const evidence=JSON.parse(await page.locator('#sample-data').textContent());
    await expect(page.locator('#status')).toContainText('5 exact text differences');
    await expect(page.locator('td.changed')).toHaveCount(5);
    expect(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgb(246, 248, 246)');
    await expect(page.locator('td.changed .old').first()).toHaveText('00123');
    await expect(page.locator('#general')).toHaveAttribute('aria-pressed','true');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    for(const mode of ['general','text','general']){
      await page.locator('#'+mode).focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#'+mode)).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('td.changed')).toHaveCount(mode==='general'?5:0);
      const visible=await page.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('td')].map(td=>td.querySelector('code:last-child').textContent)));
      expect(visible).toEqual(evidence[mode].rows.slice(1));
      await expect(page.locator('#command')).toContainText('sample-'+mode+'-returned.csv');
      await expect(page.locator('#return-download')).toHaveAttribute('href','sample-files/sample-'+mode+'-returned.csv');
      await expect(page.locator('#receipt')).toHaveAttribute('href','sample-files/sample-'+mode+'-cli-diff.json');

    }
    if(viewport.width===390){
      const usable=await page.locator('.scroll').evaluate(e=>{e.scrollLeft=e.scrollWidth;return e.scrollWidth===e.clientWidth||e.scrollLeft>0;});
      expect(usable).toBe(true);
    }
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
  });
}

const samples=[
 ['general','source-download','source','sample-source.csv'],
 ['general','contract','contract','sample-contract.json'],
 ['general','return-download','general','sample-general-returned.csv'],
 ['general','receipt','generalReport','sample-general-cli-diff.json'],
 ['text','return-download','text','sample-text-returned.csv'],
 ['text','receipt','textReport','sample-text-cli-diff.json'],
];
// Each test has a new browser context with one user-initiated download,
// rather than a rapid sequence of automatic downloads in the same tab.
for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  for(const [mode,button,key,filename] of samples){
    test(`first-click download ${filename}, ${viewport.width}px`,async({page})=>{
      await page.setViewportSize(viewport);
      await page.goto('/sample-lab.html');
      const evidence=JSON.parse(await page.locator('#sample-data').textContent());
      if(mode==='text')await page.locator('#text').click();
      const link=page.locator('#'+button);
      await expect(link).toHaveAttribute('href','sample-files/'+filename);
      const [download]=await Promise.all([page.waitForEvent('download',{timeout:8000}),link.click()]);
      expect(download.suggestedFilename()).toBe(filename);
      const bytes=await readFile(await download.path());
      expect(bytes.equals(Buffer.from(evidence.downloads[key].base64,'base64'))).toBe(true);
      expect(sha(bytes)).toBe(evidence.downloads[key].sha256);
      if(button==='return-download')expect(sha(bytes)).toBe(evidence[mode].report.returned_sha256);
      if(button==='contract')expect(sha(bytes)).toBe(evidence[mode].report.contract_sha256);
      if(button==='receipt')expect(JSON.parse(bytes)).toEqual(evidence[mode].report);
    });
  }
  test(`download complete evidence bundle, ${viewport.width}px`,async({page})=>{
    await page.setViewportSize(viewport);
    await page.goto('/sample-lab.html');
    const evidence=JSON.parse(await page.locator('#sample-data').textContent());
    const link=page.locator('#bundle');
    await expect(link).toHaveAttribute('href','sample-files/sample-evidence.zip');
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:8000}),link.click()]);
    expect(download.suggestedFilename()).toBe('sample-evidence.zip');
    const bytes=await readFile(await download.path());
    expect(sha(bytes)).toBe('6c454bb55a1d53d56536c677522d0ab564ab77b710fbd8884e3da0f76464dc62');
    const entries=unzipSync(new Uint8Array(bytes));
    expect(Object.keys(entries).sort()).toEqual(samples.map(s=>s[3]).sort());
    for(const [, ,key,filename] of samples){
      expect(Buffer.from(entries[filename]).equals(Buffer.from(evidence.downloads[key].base64,'base64'))).toBe(true);
      expect(sha(entries[filename])).toBe(evidence.downloads[key].sha256);
    }
  });
}
test('all six fixed sample assets served with exact bytes',async({request,page})=>{
  await page.goto('/sample-lab.html');
  const evidence=JSON.parse(await page.locator('#sample-data').textContent());
  for(const [, ,key,filename] of samples){
    const response=await request.get('/sample-files/'+filename);
    expect(response.ok()).toBe(true);
    expect(sha(await response.body())).toBe(evidence.downloads[key].sha256);
  }
});

test('packer and sample-lab navigation, deployed mirrors equal',async({page})=>{
  const mirrored=['index.html','sample-lab.html','sample-lab.css','sample-lab.js','sample-files/sample-evidence.zip',...samples.map(s=>'sample-files/'+s[3])];
  for(const rel of mirrored){
    const publicBytes=await readFile(new URL('../public/'+rel,import.meta.url));
    const docsBytes=await readFile(new URL('../../docs/'+rel,import.meta.url));
    expect(docsBytes.equals(publicBytes),rel).toBe(true);
  }
  const readme=await readFile(new URL('../../README.md',import.meta.url),'utf-8');
  expect(readme).toContain('https://mozzie49.github.io/csv-handoff-kit/sample-lab.html');
  await page.goto('/');
  await page.locator('#sample-return-lab').click();
  await expect(page).toHaveURL(/\/sample-lab\.html$/);
  await expect(page.locator('#status')).toContainText('5 exact text differences');
  await page.locator('#back-to-packer').click();
  await expect(page.locator('h1')).toHaveText('CSV in. Text cells out.');
});
