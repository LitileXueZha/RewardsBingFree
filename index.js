import puppeteer,{KnownDevices} from "puppeteer-core";
import path from 'path';

var executablePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
// console.log(puppeteer.defaultArgs(), Object.keys(KnownDevices));process.exit()
var homepage = 'https://rewards.bing.com/welcome?rh=243F1351&ref=rafsrchae';
var searchTimes = 30;
var searchTimeout = () => 60_000 * (Math.random() + 0.3);

async function main() {
  var useProxy = process.argv.some(s=>s.startsWith('-')&&s.includes('x'));
  var keep = process.argv.some(s=>s.startsWith('-')&&s.includes('K'));
  var accountNo = process.argv.filter(v=>!v.startsWith('-'))[2];
  var profile = accountNo ? `Account ${accountNo}` : 'Default';
  console.log('Account NO: %o, useProxy: %o', accountNo||'Default', useProxy);
  var browser = await puppeteer.launch({
    // https://chromewebstore.google.com/detail/microsoft-bing-search-wit/fbgcedjacmlbgleddnoacbnijgmiolem
    pipe:true,enableExtensions: [path.resolve('./bing_search_ext')],
    // https://peter.sh/experiments/chromium-command-line-switches/
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--lang=zh-CN', '--accept-lang=en-US,en,zh-CN','--no-pings',
      '--window-size=1280,720',
      '--disable-features=msWorkspaces,msTabSearch,msCopilotVision,msBrowserSignin',
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox','--disable-setuid-sandbox',
      // '--devtools-flags=disable',
      // '--disk-cache-dir='+path.resolve('./browser_data/cache'),
      `--profile-directory=${profile}`,
      useProxy?'--proxy-server=socks5://127.0.0.1:1080':'',
    ],
    executablePath,
    timeout: 0,
    headless: false,
    slowMo: 10,
    userDataDir: './browser_data/User',
    // defaultViewport: {width: 1366,height: 768},
    defaultViewport: null,
    // devtools: true,
  });

  checkip(browser);
  var ua = await browser.userAgent();
  var version = await browser.version();
  console.log('%o %s', version, ua);
  var page = await browser.newPage();
  // await page.setUserAgent(ua.replace('Headless','')+' Edg/140.0.0.0');
  // await page.setDefaultTimeout(0);
  await page.setBypassCSP(true);
  await page.goto(homepage, {waitUntil:'domcontentloaded'});
  console.log('Opened %o', homepage);
  await page.locator('text/Accept',).setTimeout(3000).click().catch(dummy).finally(() => console.log('Accepted cookies'));
  await page.locator('#rewards-header-sign-in').setTimeout(1000).click().catch(dummy);
  console.log('Waiting for sign in...');
  await page.waitForSelector('#redirect_info_link', {timeout: 0});
  var username = await page.$eval('#mectrl_currentAccount_primary', el => el.textContent);
  var email = await page.$eval('#mectrl_currentAccount_secondary', el => el.textContent);
  // await page.click('#rewards-header-sign-in');
  // var signin = await page.$eval('#rewards-header-sign-in', el => el.href);
  // console.log('Sign-in URL: %o', signin);
  console.log('Currrent user: %o %s', username.trim(), email.trim());
  await page.locator('#start-earning-rewards-link').setTimeout(3000).click().catch(dummy)
  await page.waitForNavigation().catch(dummy);
  // suspended
  var fraud=await page.$eval('#fraudErrorBody #suspendedAccountHeader', el => el.textContent).catch(dummy);
  if (fraud) {
    console.error(fraud.trim());
    return browser.close();
  }
  // page.$eval('#user-warning', el => el.textContent).then(s => console.log(s.trim())).catch(dummy);
  // await page.goto('https://rewards.bing.com/',{waitUntil:'domcontentloaded'});
  var dashboard = await page.evaluate(() => dashboard);
  var {dailySetPromotions,userStatus,userProfile,userWarnings,referAndEarnPromotion,revIpCountryName} = dashboard;
  var {availablePoints,counters,levelInfo:{activeLevel,pointsPerSearch},redeemGoal,primaryEarningCountryName,isUserEligibleForOneClickRedemption} = userStatus;
  var count = Object.keys(counters).map(k => `${k}(${counters[k][0].pointProgress}/${counters[k][0].pointProgressMax})`).join(' ');
  console.log('%s, %o, %o availablePoints, referAndEarnPromotion:%o, revIpCountryName:%o, isUserEligibleForOneClickRedemption:%o', activeLevel, primaryEarningCountryName, availablePoints, !!referAndEarnPromotion, revIpCountryName, isUserEligibleForOneClickRedemption);
  console.log(count);
  if (userWarnings.length) {
    console.log('userWarnings %o', userWarnings.map(v => v.title.replace('user-warning-','')).join(','));
  }
  if (redeemGoal.price) {
    console.log('redeemGoal: %o, %o points,', redeemGoal.title, redeemGoal.price, (availablePoints/redeemGoal.price*100).toFixed(2)+'%');
  }
  var {pcSearch,mobileSearch} = counters;
  var pcSearchTimes = pcSearch?(pcSearch[0].pointProgressMax - pcSearch[0].pointProgress) / pointsPerSearch:0;
  var mobileSearchTimes = mobileSearch?(mobileSearch[0].pointProgressMax - mobileSearch[0].pointProgress) / pointsPerSearch:0;
  // console.log(pcSearchTimes, mobileSearchTimes);
  var [today, tomorrow] = Object.keys(dailySetPromotions);
  for (var i = 0; i < dailySetPromotions[today].length; i++) {
    var {complete,pointProgressMax,promotionType} = dailySetPromotions[today][i];
    if (complete) {
      continue;
    }
    await page.locator(`#daily-sets .m-card-group .c-card:nth-child(${i+1}) a.ds-card-sec`)
      .setTimeout(3000).click().then(async ()=> {
        var searchTarget = await browser.waitForTarget(t => t.url().includes('/search?q='), {timeout:5000}).catch(dummy);
        if (searchTarget) {
          var searchPage = await searchTarget.page();
          await searchPage.locator('#id_l').setTimeout(3000).click().then(()=>sleep(1000)).catch(dummy);
          var rwm = await searchPage.$eval('#rh_rwm',el=>JSON.parse(atob(el.dataset.content)));
          console.log('dailySet +%s points, balance %o', pointProgressMax, rwm.balance);
          if (promotionType === 'quiz') {
            await searchPage.locator('#rqStartQuiz').setTimeout(3000).click().catch(dummy)
          }
          await searchPage.close();
        }
      }).catch(dummy);
  }
  
  async function search(i) {
    if (i <= 0) return;
    // page.setDefaultTimeout(0);
    var waitSuggestion = async (n) => {
      if (n < 1) return;
      process.stdout.write('.');
      // await page.locator('#rewards-suggestedSearch-searchbox').setTimeout(1250).fill(randomWord(0)).catch(dummy);
      await page.$eval('#rewards-suggestedSearch-searchbox', el => el.value = '');
      await page.type('#rewards-suggestedSearch-searchbox',randomWord(0),{delay:10}).catch(dummy);
      await page.locator('#suggestion-item-'+(Math.random()*4|0)).setTimeout(3000).click().catch(() => waitSuggestion(n-1));
    }
    // await waitSuggestion();
    var [searchTarget] = await Promise.all([
      browser.waitForTarget(t => t.url().includes('&form=TSASDS'), {timeout:10_000}).catch(dummy),
      waitSuggestion(6),
    ]);
    if (searchTarget) {
      process.stdout.write('0');
      var searchPage = await searchTarget.page();
      await searchPage.locator('#id_l').setTimeout(3000).click().catch(dummy);
      // quiz
      await searchPage.locator('#rqStartQuiz').setTimeout(3000).click().catch(dummy)
      await searchPage.locator('.rqOption:not(.optionDisable)').setTimeout(3000).click().catch(dummy)
      await sleep(3000);
      var rwm = await searchPage.$eval('#rh_rwm',el=>JSON.parse(atob(el.dataset.content)));
      await searchPage.close();
      i--;
      console.log('search +%o points, %s left, %o balance', pointsPerSearch, i, rwm.balance);
    }
    return search(i);
  }
  async function searchMobile(i) {
    if (i <= 0) return;
    var [firstPage] = await browser.pages();
    await firstPage.goto(`https://www.bing.com/search?q=${randomWord()}&PC=SANSAAND&safesearch=off&form=NPII01`)
    page.locator('#mHamburger').setTimeout(5000).click().catch(dummy);
    // page.focus('#sb_form_q').catch(dummy);
    // var balance = await firstPage.$eval('#fly_id_rc',el=>el.textContent.trim());
    await sleep(10_000);
    console.log('searchMobile +%o points', pointsPerSearch);
    // await firstPage.close();
    // await sleep(searchTimeout());
    return searchMobile(i - 1);
  }
  await Promise.all([
    search(pcSearchTimes),
    searchMobile(mobileSearchTimes),
  ]);
  if (keep) {
    page.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin',
        '<h1>Done all tasks! You can close browser now.</h1>');
      document.body.firstElementChild.scrollIntoView();
    })
    return;
  }
  await page.close();
  await browser.close();
}
main();

async function checkip(browser) {
  var [page] = await browser.pages();
  await page.setBypassCSP(true);
  await page.emulate(KnownDevices['iPhone 15 Pro Max']);
  await page.setUserAgent(KnownDevices['iPhone 15 Pro Max'].userAgent+' EdgiOS/140.0.0.0');
  await page.goto('https://developers.cloudflare.com/cdn-cgi/trace');
  var ip = await page.evaluate(() =>
    document.body.textContent.split('\n')
    .map(v=>v.split('=')).filter(v=>v[0]=='ip'||v[0]=='loc')
    .map(v=>v[1]).join(', ')
  );
  console.log('Current IP: %o', ip);
}
function dummy(err) {}
function sleep(duration = 300) {
  return new Promise(r => setTimeout(r, duration));
}
// https://github.com/spin311/MicrosoftRewardsWebsite/blob/master/chrome/prod/dist/background.js
var wordStrings = 'food,drink,restaurant,cafe,bar,pub,club,diner,eatery,tavern,museum,bistro,buffet,canteen,coffeehouse,grill,inn,joint,kitchen,lounge,pizzeria,saloon,steakhouse,tearoom,trattoria,brasserie,brewery,cafeteria,chophouse,gastropub,roadhouse,rotisserie,smorgasbord,soda,soccer,basketball,baseball,tennis,cricket,rugby,golf,hockey,swimming,running,cycling,skiing,snowboarding,skating,surfing,fishing,hiking,camping,climbing,dancing,singing,painting,drawing,sculpting,photography,writing,reading,knitting,sewing,gardening,cooking,baking,gaming,chess,poker,bridge,scrabble,monopoly,puzzle,crossword,sudoku,video games,console,PCgaming,arcade,VRgaming,mobilegaming,boardgames,cardgames,television,computer,smartphone,laptop,tablet,camera,headphones,speaker,monitor,keyboard,mouse,printer,router,drone,microphone,beach,mountain,forest,desert,island,ocean,river,lake,park,doctor,teacher,engineer,programmer,designer,artist,chef,nurse,architect,scientist,collecting,woodworking,origami,pottery,calligraphy,jewelry,metalwork,glassblowing,astronomy,volunteering,physics,chemistry,biology,mathematics,history,geography,literature,language,economics,philosophy,yoga,meditation,fitness,nutrition,mindfulness,stretching,massage,aromatherapy,pilates,therapy,birthday,wedding,graduation,anniversary,holiday,festival,concert,near,google,where,how,what,can,best,cheapest,top,top10,find,search,locate,discover,explore,lookup,seek,identify,track,uncover,nearby,closest,guide,tutorial,review,comparison,versus,information,directions,recommendations,alternatives,solutions,help,advice,instructions,tips,examples,resources,techniques,methods,how to,ways to,places to,things to do,restaurants near me,best time to,cheap,popular,famous,hidden gems,activities,events,today,tonight,open now,family friendly,pet friendly,with kids,for couples,solo travel,budget travel,luxury,free,local,near me,what is,who is,can I,should I,when to,why is,how much,how long,how far,how many,does,is it safe,easy,quick,simple,step by step,nearby attractions,must see,reviews,testimonials,rating,map,price,schedule,availability,book now,tickets,opening hours,closed,weather,forecast,cheap flights,best hotels,cuisine,menu,food near me,best place for,best way to,directions to,get to,how do I,plan trip,vacation ideas,top rated,most popular,things to avoid,tips for,travel guide,insider tips,how it works,learn about,overview,explained,definition,meaning,origin,background,history of,basics of,beginner guide,example of,sample,template,walkthrough,demo';
var wordArray = wordStrings.split(',');
function randomWord(n = 3) {
  var length = Math.floor(Math.random() * n) + 2;
  var rand = () => Math.floor(Math.random() * wordArray.length);
  return Array.from({length}, () => wordArray[rand()]).join(' ');
}
// console.log(randomWord());

