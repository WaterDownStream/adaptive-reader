(function(){'use strict';let full=false,controls=false;
 function sync(){document.body.classList.toggle('reading-fullscreen',full);document.body.classList.toggle('reader-reveal',full&&controls);const handle=document.getElementById('fullscreenHandle');if(handle){handle.hidden=!full;handle.setAttribute('aria-expanded',String(controls));handle.setAttribute('aria-label',controls?'Hide reading controls':'Show reading controls');}document.querySelectorAll('[data-action="fullscreen"]').forEach(button=>{button.setAttribute('aria-label',full?'Exit full screen':'Full screen');button.setAttribute('aria-pressed',String(full));button.innerHTML=ReaderUI.icon(full?'collapse':'expand');});window.AndroidFiles?.setFullscreen(full);window.dispatchEvent(new Event('adaptive-reading-layout'));}
 function set(value){full=!!value;controls=false;sync();}
 const Mode={get full(){return full;},enter(){if(ReaderApp.route!=='reader')return;set(true);ReaderApp.showToast('Tap the page for controls');},leave(){if(full)set(false);},toggle(){full?this.leave():this.enter();},reveal(){if(full){controls=!controls;sync();}}};
 window.ReadingMode=Mode;
 addEventListener('adaptive-reader-rendered',sync);
 document.addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(button?.dataset.action==='fullscreen'){Mode.toggle();return;}if(button?.dataset.action==='fullscreen-controls'){Mode.reveal();return;}if(full&&e.target.closest('#readerScroller')&&!e.target.closest('button,input,textarea,select,a')&&!window.getSelection()?.toString())Mode.reveal();});
})();
