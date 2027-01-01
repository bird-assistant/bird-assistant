"""Offline Android web UI with local files and a synthetic bridge."""
from fixtures import assets, handler, mock


class FieldUI:
    def __init__(self, browser, group, w, h, dark=False, motion='reduce'):
        self.prefix = assets.parent / group
        self.prefix.mkdir(exist_ok=True)
        self.w = w
        self.errors = []
        page = browser.new_page(viewport=dict(width=w, height=h),
                                is_mobile=True, has_touch=True, locale='zh-CN', reduced_motion=motion)
        self.page = page
        self.ev = page.evaluate
        page.set_default_timeout(3800)
        page.on('pageerror', lambda err: self.errors.append(err.stack))
        page.add_init_script(mock)
        page.route('**/*', handler)
        page.goto('https://appassets.androidplatform.net/index.html')
        page.wait_for_selector('.hero')
        if dark:
            self.ev('patch({dark:true});render()')

    def tap(self, key):
        assert not self.errors, self.errors
        self.page.locator('[data-act="'+key+'"]:visible').last.click()

    def shot(self, name):
        self.page.wait_for_timeout(120)
        self.page.screenshot(path=self.prefix/f'{self.w}-{name}.png')
        assert not self.errors, self.errors
        assert self.ev("""()=>[document.documentElement,...document.querySelectorAll('.field-scroll,.sheet')].every(
             n=>n.scrollWidth<=n.clientWidth+1)"""), (self.w, name)

    def close(self):
        self.page.close()
        assert not self.errors, self.errors
