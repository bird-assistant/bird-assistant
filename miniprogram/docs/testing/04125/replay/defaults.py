# Reserve WeChat layout footprints. The switch represents only its size and checked state.
def apply_defaults(page):
    page.add_style_tag(
        content="""
      @layer native_projection {
        :where(img[data-wx-default]) { width:300px; height:225px }
        :where(img[data-wx-default="widthFix"]) { height:auto }
        :where(img[data-wx-default="heightFix"]) { width:auto }
        switch {display:inline-block;position:relative;box-sizing:border-box;width:51px;height:31px;
                border-radius:16px;background:#778780}
        switch[checked=true] {background:#31715b}
        switch::after {content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;
                       border-radius:50%;background:white}
        switch[checked=true]::after {left:auto;right:2px}
      }
    """
    )
