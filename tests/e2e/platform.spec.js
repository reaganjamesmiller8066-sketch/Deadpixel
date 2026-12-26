import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { zipFixture } from '../zip-fixture.js';

test('discovery, player, account and admin workflows',async({page,context})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const suffix=Date.now().toString(36),username='player_'+suffix,email=username+'@example.org',password='test-password-123';
  await test.step('Discover, search and filter',async()=>{
    await page.goto('/');await expect(page.getByRole('heading',{name:'Chrome Drift'})).toBeVisible();
    await page.getByRole('textbox',{name:'Search games'}).fill('prism');
    await page.getByRole('textbox',{name:'Search games'}).press('Enter');
    await expect(page.getByRole('heading',{name:'Search results'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Prism Stack',exact:true})).toBeVisible();
    await page.goto('/category/puzzle');await expect(page.getByRole('heading',{name:'Puzzle'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Prism Stack',exact:true})).toBeVisible();
    await page.goto('/random');await expect(page).toHaveURL(/\/games\/[a-z-]+/);
  });
  await test.step('Launch, reload and fullscreen',async()=>{
    await page.goto('/games/chrome-drift');
    const game=page.frameLocator('iframe');await expect(game.getByRole('button',{name:'Start game'})).toBeVisible();
    await game.getByRole('button',{name:'Start game'}).click();
    await page.getByRole('button',{name:'Reload game'}).click();
    await expect(game.getByRole('button',{name:'Start game'})).toBeVisible();
    await page.getByRole('button',{name:'Fullscreen game'}).click();
    await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
    await page.evaluate(()=>document.exitFullscreen());
  });
  await test.step('Register, verify and save a favorite',async()=>{
    await page.goto('/register');await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Username').fill(username);await page.getByLabel('Password').fill(password);
    await page.getByRole('button',{name:'Create an account'}).click();await expect(page).toHaveURL(/\/settings/);
    const out=join(process.env.E2E_DATA_DIR,'outbox');
    const mail=readdirSync(out).map(f=>JSON.parse(readFileSync(join(out,f),'utf8'))).find(m=>m.to===email&&m.type==='verify');
    expect(mail).toBeTruthy();await page.goto(mail.link);await page.getByRole('button',{name:'Verify email'}).click();
    await expect(page.getByText('Email verified.')).toBeVisible();
    await page.goto('/games/prism-stack');await page.evaluate(()=>document.fonts.ready);
    await expect(page.frameLocator('iframe').getByRole('button',{name:'Start game'})).toBeVisible();
    await page.getByRole('button',{name:'Save game'}).click();
    await expect(page.getByRole('button',{name:'Saved'})).toBeVisible();
    await page.goto('/favorites');await expect(page.getByRole('link',{name:'Prism Stack',exact:true})).toBeVisible();
    await page.goto('/history');await expect(page.getByRole('link',{name:'Prism Stack',exact:true})).toBeVisible();
    expect((await context.request.get('/api/admin/overview')).status()).toBe(403);
  });
  await test.step('Verified score is calculated by the server',async()=>{
    await page.goto('/games/cipher-sprint');const game=page.frameLocator('iframe');
    await game.getByRole('button',{name:'Start game'}).click();
    await expect(game.locator('#question')).toBeVisible();
    for(let i=0;i<10;i++){
      const q=await game.locator('#question').textContent();const [a,op,b]=q.split(' ');
      const n=op==='+'?+a + +b:op==='×'?+a * +b:+a - +b;
      await game.getByLabel('Your answer').fill(String(n));
      if(i===0)await page.waitForTimeout(2200);
      await game.getByRole('button',{name:'Submit answer'}).click();
    }
    await expect(game.getByText('Verified run complete')).toBeVisible();
    await page.goto('/leaderboards');await expect(page.getByText(username,{exact:true})).toBeVisible();
  });
  await test.step('Admin imports HTML5 and WebGL packages',async()=>{
    execFileSync(process.execPath,['scripts/bootstrap-owner.js',email],{env:{...process.env,DATA_MODE:'local',STORAGE_MODE:'local',DATA_DIR:process.env.E2E_DATA_DIR}});
    await page.goto('/admin');await expect(page.getByRole('heading',{name:'Admin dashboard'})).toBeVisible();
    await page.getByRole('tab',{name:'Games'}).click();await page.getByRole('button',{name:'Add game'}).click();
    const dialog=page.getByRole('dialog',{name:'Game editor'});await expect(dialog).toBeVisible();
    const htmlId='html-test-'+suffix;
    await dialog.getByLabel('Title',{exact:true}).fill('HTML Test');
    await dialog.getByLabel('URL slug').fill(htmlId);await dialog.getByLabel('Developer').fill('Test Studio');
    await dialog.getByLabel('Short',{exact:true}).fill('An HTML game');
    await dialog.getByLabel('Description',{exact:true}).fill('A playable HTML game for testing.');
    await dialog.getByRole('button',{name:'Create draft'}).click();
    await dialog.locator('input[type=file]').setInputFiles({name:'game.zip',mimeType:'application/zip',buffer:zipFixture([['index.html','<!doctype html><h1>HTML game ready</h1>']])});
    await dialog.getByRole('button',{name:'Upload ZIP'}).click();
    await expect(page.getByText('Upload completed',{exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Close'}).click();
    const row=page.locator('.admin-game-row').filter({hasText:htmlId});
    await row.getByRole('button',{name:'Publish'}).click();
    await page.goto('/games/'+htmlId);await expect(page.frameLocator('iframe').getByRole('heading',{name:'HTML game ready'})).toBeVisible();
    const meta={title:'WebGL Test',slug:'webgl-test-'+suffix,short:'A WebGL test game',description:'A test game with a WebGL canvas.',
      category:'arcade',tags:['webgl'],developer:'Test',source:'webgl',launchUrl:''};
    const created=await context.request.post('/api/admin/games',{data:meta});expect(created.ok()).toBeTruthy();
    const id=meta.slug;
    const zip=zipFixture([['index.html','<!doctype html><canvas id="c"></canvas><script src="./loader.js"></script>'],
      ['loader.js',"window.glReady=!!document.getElementById('c').getContext('webgl');"],
      ['module.wasm',Buffer.from([0,97,115,109,1,0,0,0])],['game.data','data']]);
    const imp=await context.request.post('/api/admin/games/'+id+'/import',{multipart:{kind:'webgl',file:{name:'webgl.zip',mimeType:'application/zip',buffer:zip}}});
    expect(imp.ok()).toBeTruthy();
    expect((await context.request.post('/api/admin/games/'+id+'/status',{data:{status:'published'}})).ok()).toBeTruthy();
    await page.goto('/games/'+id);const frame=page.frameLocator('iframe');await expect(frame.locator('canvas')).toBeVisible();
    await expect.poll(()=>page.frames().find(f=>f.url().includes('/games/'+id+'/'))?.evaluate(()=>window.glReady)).toBe(true);
    await context.request.post('/api/admin/games/'+id+'/status',{data:{status:'draft'}});
    const anon=await page.context().browser().newContext();
    expect((await anon.request.get('http://127.0.0.1:3100/api/games/'+id)).status()).toBe(404);
    await anon.close();
  });
  await test.step('External games have a blocked-embed fallback',async()=>{
    const id='external-test-'+suffix;
    const r=await context.request.post('/api/admin/games',{data:{slug:id,title:'External Test',short:'External game test',
      description:'A game on an external host.',category:'arcade',tags:[],developer:'Test',source:'external',launchUrl:'https://games.example.org/game'}});
    expect(r.ok()).toBeTruthy();
    await context.request.post('/api/admin/games/'+id+'/status',{data:{status:'published'}});
    await page.route('https://games.example.org/**',route=>route.abort());
    await page.goto('/games/'+id);
    await expect(page.getByRole('link',{name:'Open externally'})).toHaveAttribute('href','https://games.example.org/game');
    expect((await context.request.post('/api/admin/embed-check',{data:{url:'https://127.0.0.1/'}})).status()).toBe(400);
  });
  await test.step('Sign out and sign back in',async()=>{
    await page.goto('/settings');await page.getByRole('button',{name:'Sign out'}).click();
    await page.goto('/login');await page.getByLabel('Email address').fill(email);await page.getByLabel('Password').fill(password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page).toHaveURL('/');
  });
  expect(errors).toEqual([]);
});
test('mobile navigation and layout',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await expect(page.getByRole('heading',{name:'Chrome Drift'})).toBeVisible();
  await page.getByRole('button',{name:'Toggle navigation'}).click();
  await page.getByRole('link',{name:'Collections',exact:true}).first().click();
  await expect(page.getByRole('heading',{name:'Collections'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
