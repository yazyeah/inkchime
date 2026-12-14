"""Optional offline browser regression. Run after npm run build.

Requires Python 3.10+ and the Playwright Python package. Run with an installed
Chromium browser, or supply --channel msedge / chrome.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "examples"
APP = (ROOT / "dist" / "index.html").as_uri()
REPORT = json.loads((EXAMPLES / "round-trip.json").read_text("utf8"))
expect.set_options(timeout=20000)


def run(browser, viewport, reduced):
    context = browser.new_context(
        viewport=viewport, accept_downloads=True, offline=True,
        reduced_motion="reduce" if reduced else "no-preference",
    )
    page = context.new_page()
    page.set_default_timeout(60000)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: requests.append(r.url) if r.url.startswith(("https:", "http:")) else None)

    def action(name):
        page.locator(f'[data-do="{name}"]').first.click()

    def draw():
        sketch = page.locator("#sketch")
        sketch.scroll_into_view_if_needed()
        box = sketch.bounding_box()
        for i, (x, y) in enumerate([(.15, .85), (.36, .71), (.47, .75), (.6, .88), (.87, .75)]):
            page.mouse.move(box["x"] + x * box["width"], box["y"] + y * box["height"], steps=5)
            if not i:
                page.mouse.down()
        page.mouse.up()

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    page.goto(APP)
    expect(page.locator("body")).to_have_class(re.compile(r"\bready\b"))
    fit()
    initial = page.locator("#info").inner_text()
    action("gift")
    for name, value in [("to", "June"), ("from", "Sam"), ("message", "A tune for you")]:
        page.locator(f'#fields [name="{name}"]').fill(value)
    action("preview")
    expect(page.locator(".address h2")).to_have_text("June")
    action("return")
    expect(page.locator('[name="message"]')).to_have_value("A tune for you")
    action("reset-gift")
    fields = page.locator("#fields [name]")
    assert fields.evaluate_all("a => a.map(f => f.value)") == ["", "", ""]
    page.locator('[name="message"]').fill("Temporary")
    action("preview")
    page.reload()
    expect(page.locator("body")).to_have_class(re.compile(r"\bready\b"))
    action("gift")
    assert fields.evaluate_all("a => a.map(f => f.value)") == ["", "", ""]
    action("dismiss")
    action("erase")
    sketch = page.locator("#sketch")
    sketch.scroll_into_view_if_needed()
    b = sketch.bounding_box()
    page.mouse.click(b["x"] + b["width"] * 438 / 1024, b["y"] + b["height"] * 107 / 544)
    assert page.locator("#info").inner_text() != initial
    action("restore-original")
    expect(page.locator("#info")).to_have_text(initial)
    action("undo")
    assert page.locator("#info").inner_text() != initial
    page.reload()
    expect(page.locator("#info")).to_have_text(initial)
    expect(page.locator('[data-do="pen"]')).to_have_attribute("aria-pressed", "true")
    action("clear")
    draw()
    draft = page.locator("#info").inner_text()
    action("clear")
    page.reload()
    expect(page.locator("#info")).to_have_text(initial)
    action("resume-draft")
    expect(page.locator("#info")).to_have_text(draft)
    action("restore-original")
    expect(page.locator("#info")).to_have_text(initial)
    print("Gift reset, eraser recovery and reopening a drawing", viewport, flush=True)
    action("export")
    action("reader")
    expect(page.locator("#load-strip")).to_be_enabled()
    page.locator("#strip-file").set_input_files(str(EXAMPLES / "angled-strip.jpg"))
    expect(page.locator("#read-state")).to_have_text("Checksum verified · 52 notes · 84 BPM")
    page.locator("#load-strip").click()
    expect(page.locator("#info")).to_contain_text("52 notes")
    action("export")
    with page.expect_download() as download:
        action("audio")
    sound = download.value.path().read_bytes()
    assert sound[:4] == b"RIFF" and hashlib.sha256(sound).hexdigest() == REPORT["wavSHA256"]
    print("Perspective JPEG → 52 notes at 84 BPM → WAV matched", flush=True)
    action("undo")
    action("help")
    action("demo")
    page.wait_for_selector("body.gift .stamp-button")
    expect(page.locator(".address h2")).to_have_text("Sam")
    fit()
    stamp = page.locator(".stamp-button")
    stamp.focus()
    for key in "1432":
        page.keyboard.press(key)
    expect(page.locator(".envelope")).to_have_attribute("data-corners","15")
    expect(page.locator(".corner-status")).to_contain_text("paper crane")
    if reduced:
        expect(page.locator(".folded-bird")).to_be_visible()
    page.keyboard.press("Enter")
    page.wait_for_selector("body.unwrapped")
    action("reply")
    expect(page.locator('[data-part="original"] small')).to_have_text("19")
    expect(page.locator('[data-part="reply"] small')).to_have_text("0")
    draw()
    counts = page.locator("#voices small").all_text_contents()
    assert int(counts[1]) > 0 and int(counts[2]) == int(counts[0]) + int(counts[1])
    action("language")
    page.wait_for_selector('html[lang="zh-CN"] body.ready.duet', state="attached")
    assert page.locator("#voices small").all_text_contents() == counts
    fit()
    page.keyboard.press("n")
    page.wait_for_selector("body.night .dusk")
    fit()
    page.keyboard.press("Escape")
    page.wait_for_selector("body.duet:not(.night)")
    action("clear")
    expect(page.locator('[data-part="reply"] small')).to_have_text("0")
    action("undo")
    assert page.locator("#voices small").all_text_contents() == counts
    print("Letter, keyboard, reply, translation, night, undo", viewport, counts, flush=True)
    assert not errors, errors
    assert not requests, requests
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--channel")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            channel=args.channel, headless=True,
            args=["--enable-webgl", "--enable-unsafe-swiftshader"],
        )
        try:
            run(browser, {"width": 1440, "height": 900}, False)
            run(browser, {"width": 390, "height": 844}, True)
        finally:
            browser.close()
