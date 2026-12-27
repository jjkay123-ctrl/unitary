// Group chat, voice call and video call acceptance test with the two dedicated accounts.
import { chromium } from 'playwright';
const BASE_URL='https://unitary.runs-at.dev/';
const A={email:process.env.UNITARY_AUTOTEST_A_EMAIL,password:process.env.UNITARY_AUTOTEST_A_PASSWORD};
const B={email:process.env.UNITARY_AUTOTEST_B_EMAIL,password:process.env.UNITARY_AUTOTEST_B_PASSWORD};
const USER_A='@unitary_7351a1d5';
const USER_B='@unitary_e487c6e0';
for(const [name,account] of [['A',A],['B',B]])if(!account.email||!account.password)throw new Error('Missing dedicated test credentials for account '+name);
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const contextA=await browser.newContext({permissions:['microphone','camera','notifications']});
const contextB=await browser.newContext({permissions:['microphone','camera','notifications']});
const pageA=await contextA.newPage(),pageB=await contextB.newPage();
const errors=[];
for(const page of [pageA,pageB]){page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});}
async function signIn(page,account){
 await page.goto(BASE_URL,{waitUntil:'domcontentloaded'});
 await page.getByLabel('Email address').fill(account.email);
 await page.getByLabel('Password').fill(account.password);
 await page.getByRole('button',{name:'Sign in'}).click();
 await page.getByRole('heading',{name:'Welcome to Unitary'}).waitFor({timeout:30000});
 await page.getByRole('button',{name:'Messages'}).click();
 await page.getByRole('button',{name:'Group chats'}).click();
}
async function verifyCall(type,label){
 await pageA.getByRole('button',{name:type==='voice'?'Start group voice call':'Start group video call'}).click();
 await pageB.getByRole('dialog',{name:'Incoming group call'}).waitFor({timeout:20000});
 await pageB.getByRole('button',{name:'Accept group call'}).click();
 await pageA.getByText('Connected',{exact:true}).waitFor({timeout:30000});
 await pageB.getByText('Connected',{exact:true}).waitFor({timeout:30000});
 console.log('PASS: Group '+label+' call connected on both accounts.');
 await pageA.getByRole('button',{name:'End call'}).click();
 await pageA.getByRole('dialog',{name:label+' call'}).waitFor({state:'detached',timeout:20000});
 await pageB.getByRole('dialog',{name:label+' call'}).waitFor({state:'detached',timeout:20000});
 console.log('PASS: Group '+label+' call ended.');
}
try{
 await Promise.all([signIn(pageA,A),signIn(pageB,B)]);
 const groupName='Unitary acceptance '+new Date().toISOString();
 await pageA.getByRole('button',{name:'New group'}).click();
 await pageA.getByPlaceholder('Group name').fill(groupName);
 await pageA.getByLabel(new RegExp(USER_B.replace('@','\\@'))).check();
 await pageA.getByRole('button',{name:'Create group'}).click();
 await pageA.getByText('Group created.').waitFor({timeout:15000});
 await pageA.getByPlaceholder('Message this group…').fill('Group message verification '+Date.now());
 const messageText=await pageA.getByPlaceholder('Message this group…').inputValue();
 await pageA.getByRole('button',{name:'Send group message'}).click();
 await pageA.getByText(messageText,{exact:true}).waitFor({timeout:15000});
 await pageB.getByRole('button',{name:new RegExp(groupName)}).waitFor({timeout:20000});
 await pageB.getByRole('button',{name:new RegExp(groupName)}).click();
 await pageB.getByText(messageText,{exact:true}).waitFor({timeout:20000});
 console.log('PASS: Group created and messages delivered to both accounts.');
 await verifyCall('voice','Voice');
 await verifyCall('video','Video');
 if(errors.length)throw new Error('Browser errors: '+errors.slice(0,10).join(' | '));
 console.log('PASS: Group messaging, voice calls and video calls completed without browser errors.');
}finally{await contextA.close();await contextB.close();await browser.close();}
