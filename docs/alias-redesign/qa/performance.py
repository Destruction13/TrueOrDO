"""Measure the real Alias entry on a local production build. Usage: python performance.py URL output.json"""
import json
import platform
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

def sample(browser, base, motion):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion=motion)
    page.add_init_script("""localStorage.setItem('app_settings', JSON.stringify({gameMenuTheme:'night'}));
      window.auditCLS=0; window.auditTasks=[];
      new PerformanceObserver(list=>{for(const e of list.getEntries()) if(!e.hadRecentInput) window.auditCLS+=e.value}).observe({type:'layout-shift', buffered:true});
      new PerformanceObserver(list=>window.auditTasks.push(...list.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});""")
    page.goto(base.rstrip('/') + '/alias')
    create = page.get_by_role("button", name="Создать комнату", exact=True)
    create.wait_for()
    page.evaluate('document.fonts.ready')
    timing = page.evaluate("""async () => {
      const frames = []; let prev = performance.now();
      await new Promise(done=>{ function step(t) { if(t>prev) frames.push(t-prev); prev=t; frames.length<90 ? requestAnimationFrame(step) : done(); } requestAnimationFrame(step); });
      const resources=performance.getEntriesByType('resource').filter(e=>!e.name.includes('/socket.io/')&&!e.name.includes('/api/'));
      const sizeByType = {};
      for (const resource of resources) {
        const path = new URL(resource.name).pathname;
        const ext = path.split('.').pop();
        const group = ({js:'JavaScript',css:'CSS',woff2:'fonts',webp:'illustrations',svg:'SVG'})[ext] || 'other';
        sizeByType[group] = (sizeByType[group] || 0) + resource.encodedBodySize;
      }
      return {sizeByType,frameIntervalMedianMs:frames.sort((a,b)=>a-b)[45], frameIntervalP95Ms:frames[85], cls:window.auditCLS, longTasksMs:window.auditTasks, resourceBodyBytes:resources.reduce((s,e)=>s+e.encodedBodySize,0), requests:resources.length, viewport:[innerWidth,innerHeight], devicePixelRatio, sampledFrames:90, heapBytes:performance.memory?.usedJSHeapSize}; }""")
    page.evaluate("""document.addEventListener('click',()=>{ const started=performance.now();
      requestAnimationFrame(()=>requestAnimationFrame(()=>window.auditReaction=performance.now()-started)); },{capture:true,once:true})""")
    create.click()
    page.get_by_role('textbox',name='Ваше имя').wait_for()
    page.wait_for_function("typeof window.auditReaction === 'number'")
    timing["clickToPaintEstimateMs"] = page.evaluate("window.auditReaction")
    page.close()
    return timing

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        result = {"host":platform.platform(),"processor":platform.processor(),"browser":browser.version,
                  "network":"loopback, fresh browser context for each sample","entry":{}}
        for motion in ['no-preference','reduce']:
            result["entry"][motion] = sample(browser, sys.argv[1], motion)
        target = Path(sys.argv[2]); target.parent.mkdir(parents=True,exist_ok=True)
        target.write_text(json.dumps(result,indent=2),encoding='utf8')
        print(target)
        browser.close()
