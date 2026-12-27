// End-to-end browser push notification subscription test for the dedicated callee account.
import { chromium } from 'playwright';
const BASE_URL='https://unitary.runs-at.dev/';
const A={email:process.env.UNITARY_AUTOTEST_A_EMAIL,password:process.env.UNITARY_AUTOTEST_A_PASSWORD};
const B={email:process.env.UNITARY_AUTOTEST_B_EMAIL,password:process.env.UNITARY_AUTOTEST_B_PASSWORD};
const USER_B='@unitary_e487c6e0';
if(!A.email||!A.password||!B.email||!B.password)throw new Error('Missing dedicated test account credentials.');
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const context=await browser.newContext({permissions:['microphone','camera','notifications']});
const page=await context.newPage();
try{
  await page.goto(BASE_URL,{waitUntil:'domcontentloaded'});
  await page.getByLabel('Email address').fill(B.email);
  await page.getByLabel('Password').fill(B.password);
  await page.getByRole('button',{name:'Sign in'}).click();
  await page.getByRole('heading',{name:'Welcome to Unitary'}).waitFor({timeout:30000});
  await page.getByRole('button',{name:'Messages'}).click();
  await page.getByRole('button',{name:'Message '+USER_B,exact:true}).waitFor({state:'visible',timeout:15000}).catch(async()=>{
    await page.getByRole('button',{name:new RegExp(USER_B.replace('@','\\@'))}).first().waitFor({state:'visible',timeout:10000});
  });
  const contact=page.getByRole('button',{name:'Message '+USER_B,exact:true});
  if(await contact.count())await contact.click();
  else await page.getByRole('button',{name:new RegExp(USER_B.replace('@','\\@'))}).first().click();
  await page.getByPlaceholder('Write a message…').waitFor({state:'visible'});
  await context.grantPermissions(['microphone','camera','notifications'],{origin:BASE_URL});
  await page.getByRole('button',{name:'Enable call notifications'}).click();
  try{
    await page.getByRole('status').filter({hasText:'Call notifications enabled on this device.'}).waitFor({timeout:30000});
  }catch{
    const alerts=await page.getByRole('alert').allTextContents().catch(()=>[]);
    const diagnostics=await page.evaluate(async()=>{
      let worker='unavailable',subscribed=false,registrationScope=null;
      try{const registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('service worker readiness timed out')),10000))]);worker=registration.active?.state||'no-active-worker';registrationScope=registration.scope;subscribed=Boolean(await registration.pushManager.getSubscription());}
      catch(error){worker=error?.message||String(error);}
      return{secureContext:isSecureContext,notificationPermission:Notification.permission,serviceWorkerController:Boolean(navigator.serviceWorker?.controller),worker,registrationScope,pushManager:'PushManager'in window,subscribed};
    }).catch(error=>({diagnosticsError:error?.message||String(error)}));
    throw new Error('Call notification setup failed. App error: '+(alerts.join(' | ')||'No visible app error')+'. Browser diagnostics: '+JSON.stringify(diagnostics));
  }
  const subscription=await page.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;return Boolean(await registration.pushManager.getSubscription());});
  if(!subscription)throw new Error('Notification confirmation appeared, but no PushManager subscription exists.');
  console.log('PASS: Call notifications enabled and subscription saved for the callee device.');
}finally{await context.close();await browser.close();}
