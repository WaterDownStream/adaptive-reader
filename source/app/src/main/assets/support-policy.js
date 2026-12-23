/* Pure policy. Monetization never decides whether a document may be opened. */
(function(){'use strict';
 const state=value=>({count:Math.max(0,Math.floor(Number(value?.count)||0)),nextAt:Math.max(50,Math.floor(Number(value?.nextAt)||50)),rewardAppliedUntil:Math.max(0,Number(value?.rewardAppliedUntil)||0)});
 window.SupportPromptPolicy={DAY:86400000,state,
  imported(value){const s=state(value);s.count++;return s;},
  opened(value){const s=state(value);s.count++;return s;},
  eligible(value,entitlement={},now=Date.now()){const s=state(value);return !entitlement.pro&&now>=(entitlement.rewardUntil||0)&&s.count>=s.nextAt;},
  decline(value){const s=state(value);s.nextAt=Math.max(50,s.count+15);return s;},
  earned(value){const s=state(value);s.nextAt=Math.max(50,s.count+15);return s;},
  closed(value={},now=Date.now()){
   const s={count:Math.max(0,Number(value.count)||0)+1,lastAt:Math.max(0,Number(value.lastAt)||0),day:Math.floor(now/86400000),today:0};
   if(value.day===s.day)s.today=Math.max(0,Number(value.today)||0);return s;
  },
  closeAdEligible(s,entitlement={},now=Date.now(),uptime=0){return !entitlement.pro&&s.count>=5&&s.today<2&&now-s.lastAt>=1200000&&uptime>=120000;},
  reserveCloseAd(s,now=Date.now()){return {...s,count:0,lastAt:now,today:s.today+1};},
  adsAllowed(entitlement,surface,idle=true){return !entitlement.pro&&['support','home','library','settings'].includes(surface)&&idle;}
 };
})();
