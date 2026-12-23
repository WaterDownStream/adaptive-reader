(function(){'use strict';let active=null,next=0;
 function cancelled(){return new DOMException('Operation cancelled','AbortError');}
 const Jobs={get active(){return active;},cancel(){if(active){const job=active;active=null;job.controller.abort();}},
  begin(label){this.cancel();const controller=new AbortController(),job={id:++next,label,controller,signal:controller.signal,
   check(){if(controller.signal.aborted)throw cancelled();},finish(){if(active===job)active=null;}};active=job;return job;},cancelled};
 window.ReaderJobs=Jobs;
})();
