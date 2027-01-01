"""Browser regression for the real Shop-IQ UI; requires disposable seeded localhost + Playwright."""
import os, re, uuid
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("SHOPIQ_TEST_URL", "http://127.0.0.1:3986")
assert urlparse(base).hostname in {"localhost", "127.0.0.1"} and os.environ.get("SHOPIQ_SEED_LOCAL") == "yes"
expect.set_options(timeout=45000)
with sync_playwright() as play:
    browser = play.chromium.launch(executable_path=os.environ.get("SHOPIQ_CHROME", "/usr/bin/chromium"),
        args=["--no-sandbox","--disable-setuid-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    ctx = browser.new_context(base_url=base,viewport={"width":390,"height":844})
    ctx.set_default_timeout(45000)
    assert ctx.request.post("/api/auth/login", data={"email":"restaurant@demo.invalid","password":os.environ["SHOPIQ_DEMO_PASSWORD"]}).ok
    page=ctx.new_page()
    page.set_default_navigation_timeout(120000)
    page.add_init_script("""window.flights=[]; document.addEventListener('animationstart', e=>{
      const n=e.target;if(n instanceof HTMLElement && n.dataset.originMotion){
        const s=getComputedStyle(n);
        let edge=null;
        const anim=n.getAnimations().find(a=>a.animationName===e.animationName);
        if(anim && n.classList.contains("sq-mobile-panel")){
          const old=anim.currentTime;
          anim.currentTime=n.dataset.originMotion==='out'?anim.effect.getTiming().duration:0;
          const b=n.getBoundingClientRect(); edge=[b.x,b.y,b.width,b.height];
          anim.currentTime=old;
        }
        window.flights.push({edge,phase:n.dataset.originMotion,tag:n.tagName,cls:n.className,
          dx:parseFloat(s.getPropertyValue('--modal-dx')),dy:parseFloat(s.getPropertyValue('--modal-dy')),
          sx:parseFloat(s.getPropertyValue('--modal-origin-scale-x')),sy:parseFloat(s.getPropertyValue('--modal-origin-scale-y'))});
      }},true)""")
    # Exercise the owner's actual appearance controls; not just root CSS set by a fixture.
    if os.environ.get("SHOPIQ_TEST_APPEARANCE"):
        page.goto("/admin/settings")
        page.get_by_role("button",name=re.compile(r"Appearance.*Themes",re.I)).click()
        page.get_by_role("button",name=re.compile(r"^Dark",re.I)).click()
        page.get_by_role("button",name=re.compile(r"^Classic",re.I)).click()
        page.get_by_role("button",name=re.compile(r"^TweakCN Claymorphism",re.I)).click()
        page.wait_for_function("document.documentElement.dataset.shadcnTheme==='tweakcn-claymorphism' && document.documentElement.dataset.uiMode==='classic'")
    # Prime pages so development transpilation isn't mistaken for a slow interaction.
    page.goto("/admin/restaurant?view=menu"); main=page.locator(".rk"); expect(main.get_by_role("button",name="Add a dish",exact=True)).to_be_visible()
    page.goto("/admin/dashboard"); expect(page.locator(".sq-home a.sq-primary")).to_be_visible()
    opener=page.get_by_role("button",name="More",exact=True); opener.focus()
    button_box=opener.bounding_box(); assert button_box
    page.keyboard.press("Enter"); menu=page.locator(".sq-mobile-panel"); expect(menu).to_be_visible()
    page.wait_for_function("flights.some(x=>x.cls==='sq-mobile-panel' && x.phase==='in')")
    page.keyboard.press("Escape"); expect(menu).not_to_be_visible()
    expect(page.get_by_role("button",name="More",exact=True)).to_be_focused()
    page.wait_for_function("flights.some(x=>x.cls==='sq-mobile-panel' && x.phase==='out')")
    for phase in ["in","out"]:
        edge=page.evaluate("phase=>flights.filter(x=>x.phase===phase && x.cls==='sq-mobile-panel').at(-1).edge",phase)
        assert max(abs(a-b) for a,b in zip(edge,[button_box[k] for k in ("x","y","width","height")]))<1.5, f"incorrect {phase} endpoint"
    print("PASS phone More keyboard open and close match exact button rectangle within 1.5 CSS px; focus restored",flush=True)
    card=page.locator(".sq-home a.sq-secondary").filter(has_text="Menu")
    if card.count()==0: card=page.locator(".sq-home a").filter(has_text="Dishes on the menu").first
    expect(card).to_be_visible(); card.click(); expect(page.locator(".rk")).to_be_visible()
    page.wait_for_function("flights.some(x=>x.phase==='in' && x.cls==='rk-head')")
    page.go_back(); expect(card).to_be_visible()
    page.wait_for_function("flights.some(x=>x.phase==='return' && x.tag==='A')")
    print("PASS dashboard card → restaurant header → native Back returns to original card",flush=True)
    card.click(); expect(main).to_be_visible(); editor=page.locator("dialog.sq-origin-editor")
    dish="Motion QA "+uuid.uuid4().hex[:8]
    main.get_by_role("button",name="Add a dish",exact=True).click()
    editor.get_by_label("Dish name").fill(dish);editor.get_by_label("Price · Rs").fill("150")
    editor.get_by_role("button",name="Save dish").click();expect(main.get_by_text("Dish added.",exact=True)).to_be_visible();expect(editor).not_to_be_visible()
    row=main.locator(".rk-row").filter(has_text=dish);edit=row.get_by_role("button",name="Edit",exact=True);edit.click()
    expect(editor.get_by_label("Dish name")).to_have_value(dish)
    editor.get_by_role("button",name="Cancel",exact=True).click();expect(edit).to_be_focused()
    print("PASS dish editor opens from correct row and returns focus to that same row",flush=True)
    main.get_by_role("link",name="New order",exact=True).click()
    main.get_by_role("button",name="Add "+dish,exact=True).click()
    page.get_by_role("button",name="Send to kitchen").click();expect(main.get_by_text("Sent to the kitchen.",exact=True)).to_be_visible()
    main.get_by_role("link",name="Kitchen",exact=True).click()
    ticket=main.locator(".rk-ticket").filter(has_text=dish); ticket.get_by_role("button",name="Start cooking").click()
    ticket.get_by_role("button",name="Mark ready").click()
    cash=ticket.get_by_role("button",name="Cash received");cash.click()
    confirm=page.get_by_role("dialog");expect(confirm).to_be_visible()
    expect(confirm.get_by_role("button",name="Go back")).to_be_focused()
    page.keyboard.press("Escape");expect(confirm).not_to_be_visible();expect(cash).to_be_focused()
    expect(ticket.get_by_text("Ready",exact=True)).to_be_visible()
    print("PASS Escape on cash confirmation dismissed without payment and focused its ticket",flush=True)
    if os.environ.get("SHOPIQ_TEST_APPEARANCE"):
        # Same ticket under the selected palette and alternate language; cancellation remains harmless.
        page.get_by_role("button",name=re.compile("Display language: English",re.I)).click()
        roman=ticket.get_by_role("button",name=re.compile("Naqad|Nag(a)?d|Cash mil",re.I))
        if roman.count()==0:
            print("Observed translated ticket actions:", ticket.get_by_role("button").all_text_contents(),flush=True)
        roman.click();expect(confirm).to_be_visible()
        assert "Record cash payment" not in confirm.inner_text()
        assert page.evaluate("document.documentElement.dataset.shadcnTheme==='tweakcn-claymorphism' && document.documentElement.dataset.uiMode==='classic'")
        assert confirm.get_by_role("button").last.evaluate("""e=>{const probe=document.createElement('span');
          probe.style.color='hsl(var(--primary))';e.append(probe);const color=getComputedStyle(probe).color;probe.remove();
          return color===getComputedStyle(e).backgroundColor;}""")
        page.keyboard.press("Escape");expect(confirm).not_to_be_visible();expect(roman).to_be_focused()
        page.get_by_role("button",name=re.compile("Zaban: Roman Urdu",re.I)).click()
        print("PASS original Dark + Classic + Clay preset styles the new Roman Urdu cash dialog; Escape restored localized ticket",flush=True)
    page.emulate_media(reduced_motion="reduce"); page.evaluate("flights.length=0")
    cash.click();expect(confirm).to_be_visible();confirm.get_by_role("button",name="Record cash payment").click()
    expect(confirm).not_to_be_visible();expect(main.get_by_text("Paid",exact=True).first).to_be_visible()
    assert page.evaluate("flights.filter(x=>x.cls==='sq-confirm-card').length")==0
    print("PASS reduced-motion performs no morph, manual cash records after confirmation",flush=True)
    browser.close()
