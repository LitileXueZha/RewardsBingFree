import puppeteer,{KnownDevices} from "puppeteer-core";
import path from 'path';

var executablePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
// console.log(puppeteer.defaultArgs(), Object.keys(KnownDevices));process.exit()
var homepage = 'https://rewards.bing.com/welcome?rh=243F1351&ref=rafsrchae';
var searchTimes = 30;
var searchTimeout = () => 60_000 * (Math.random() + 0.3);

async function main() {
  var browser = await puppeteer.launch({
    // https://peter.sh/experiments/chromium-command-line-switches/
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--lang=en', '--accept-lang=en-US,en','--no-pings',
      '--window-size=1280,720',
      '--disable-features=msWorkspaces,msTabSearch,msCopilotVision,msBrowserSignin',
      '--disable-blink-features=AutomationControlled',
      '--fast-start','--no-sandbox','--disk-cache-dir='+path.resolve('./browser_data/cache'),
      '--profile-directory=Account 4',
      // '--proxy-server=socks5://127.0.0.1:1080',
    ],
    executablePath,
    timeout: 0,
    headless: false,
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
  // await page.setDefaultTimeout(0);
  await page.setBypassCSP(true);
  await page.goto(homepage, {waitUntil:'domcontentloaded'});
  console.log('Opened %o', homepage);return;
  await page.locator('text/Accept',).setTimeout(1000).click().catch(dummy).finally(() => console.log('Accepted cookies'));
  await page.locator('#rewards-header-sign-in').setTimeout(1000).click().catch(dummy);
  console.log('Waiting for sign in...');
  await page.waitForSelector('#redirect_info_link', {timeout: 0});
  var username = await page.$eval('#redirect_info_link', el => el.innerText);
  // await page.click('#rewards-header-sign-in');
  // var signin = await page.$eval('#rewards-header-sign-in', el => el.href);
  // console.log('Sign-in URL: %o', signin);
  console.log('Currrent user: %o', username.trim());
  await page.locator('#start-earning-rewards-link').setTimeout(1000).click().catch(dummy)
  await page.waitForNavigation().catch(dummy);

  
  // await page.goto('https://rewards.bing.com/',{waitUntil:'domcontentloaded'});
  var dashboard = await page.evaluate(() => dashboard);
  var {dailySetPromotions,userStatus} = dashboard;
  var {availablePoints,counters,levelInfo:{activeLevel,pointsPerSearch},redeemGoal} = userStatus;
  var count = Object.keys(counters).map(k => `${k}(${counters[k][0].pointProgress}/${counters[k][0].pointProgressMax})`).join(' ');
  console.log('%s, %o availablePoints, %s', activeLevel, availablePoints, count);
  if (redeemGoal) {
    console.log('redeemGoal: %o %o points,', redeemGoal.title, redeemGoal.price, (availablePoints/redeemGoal.price*100).toFixed(2)+'%');
  }
  var {pcSearch,mobileSearch} = counters;
  var pcSearchTimes = (pcSearch[0].pointProgressMax - pcSearch[0].pointProgress) / pointsPerSearch;
  var mobileSearchTimes = (mobileSearch[0].pointProgressMax - mobileSearch[0].pointProgress) / pointsPerSearch;
  // console.log(pcSearchTimes, mobileSearchTimes);
  var [today, tomorrow] = Object.keys(dailySetPromotions);
  dailySetPromotions[today].forEach(async (promo,i) => {
    var {complete,pointProgressMax,promotionType} = promo;
    if (complete) {
      return;
    }
    await page.locator(`#daily-sets .m-card-group .c-card:nth-child(${i+1}) a.ds-card-sec`).setTimeout(3000).click().catch(dummy);
    if (promotionType === 'quiz') {}
    console.log('dailySet +%s points', pointProgressMax, promotionType);
  });
  
  async function search(i) {
    if (i <= 0) return page.close();
    // await page.$eval('#rewards-suggestedSearch-searchbox', el => el.value = '');
    // page.setDefaultTimeout(0);
    await page.locator('#rewards-suggestedSearch-searchbox').fill(randomWord(0));
    await sleep(250);
    await page.locator('#suggestion-item-0').click();
    var searchTarget = await browser.waitForTarget(t => t.opener() === page.target());
    var searchPage = await searchTarget.page();
    await searchPage.locator('#id_l').click();
    try {
      // quiz
      await searchPage.locator('#rqStartQuiz').setTimeout(3000).click().catch(dummy)
      await searchPage.locator('.rqOption:not(.optionDisable)').setTimeout(3000).click().catch(dummy)
    } catch (error) {      
      var timeout = searchTimeout();
      page.setDefaultTimeout(timeout + 3000);
      await sleep(timeout);
    } finally {      
      searchPage.close();
      console.log('search +3 points');
    }
    return search(i - 1);
  }
  async function searchMobile(i) {
    if (i <= 0) return;
    var [page] = await browser.pages();
    await page.goto(`https://www.bing.com/search?q=${randomWord()}&PC=SANSAAND&safesearch=off&form=NPII01`)
    await sleep(5000);
    console.log('searchMobile +3 points');
    // await page.close();
    await sleep(searchTimeout());
    return searchMobile(i - 1);
  }
  await Promise.all([
    search(pcSearchTimes),
    searchMobile(mobileSearchTimes),
  ]);  
  await browser.close();
}
main();

async function checkip(browser) {
  var [page] = await browser.pages();
  await page.emulate(KnownDevices['iPhone 15 Pro Max']);
  await page.goto('https://ipinfo.io/ip');
  var ip = await page.evaluate(() => document.body.textContent);
  console.log('Current IP: %o', ip);
}
function dummy() {}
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

