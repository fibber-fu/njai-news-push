import asyncio
import json
import logging
import time
from typing import Optional
from urllib.parse import unquote

import aiohttp
from playwright.async_api import async_playwright


LOGGER = logging.getLogger(__name__)
CHALLENGE_CHECK_INTERVAL_MS = 2000
CHALLENGE_MAX_WAIT_SECONDS = 45
DETAIL_WAIT_MS = 8000


def _looks_like_waf_challenge(html: str) -> bool:
    if not html:
      return True
    text = html.lower()
    markers = [
        "please wait",
        "waf-jschallenge",
        "_wafchallengeid",
        "argus-csp-token",
    ]
    return any(marker in text for marker in markers)


async def _wait_until_page_ready(page, max_wait_seconds: int = CHALLENGE_MAX_WAIT_SECONDS) -> bool:
    deadline = time.monotonic() + max_wait_seconds
    while time.monotonic() < deadline:
        try:
            html = await page.content()
        except Exception as exc:  # pragma: no cover - defensive against playwright timing
            message = str(exc).lower()
            if "navigating" in message or "execution context was destroyed" in message:
                await page.wait_for_timeout(CHALLENGE_CHECK_INTERVAL_MS)
                continue
            return False
        if not _looks_like_waf_challenge(html):
            return True
        await page.wait_for_timeout(CHALLENGE_CHECK_INTERVAL_MS)
    return False


def _first_http_url(urls) -> Optional[str]:
    if not isinstance(urls, list):
        return None
    for url in urls:
        if isinstance(url, str) and url.startswith("http"):
            return url
    return None


def _extract_src_from_aweme_detail(detail_payload) -> Optional[str]:
    if not isinstance(detail_payload, dict):
        return None
    aweme = detail_payload.get("aweme_detail")
    if not isinstance(aweme, dict):
        return None
    video = aweme.get("video")
    if not isinstance(video, dict):
        return None

    bit_rates = video.get("bit_rate")
    if isinstance(bit_rates, list):
        candidates = []
        for item in bit_rates:
            if not isinstance(item, dict):
                continue
            score = item.get("bit_rate", 0)
            play_addr = item.get("play_addr")
            urls = play_addr.get("url_list") if isinstance(play_addr, dict) else []
            src = _first_http_url(urls)
            if src:
                candidates.append((score, src))
        if candidates:
            candidates.sort(key=lambda entry: entry[0], reverse=True)
            return candidates[0][1]

    for key in ["play_addr_h264", "play_addr", "download_addr", "play_addr_265"]:
        addr = video.get(key)
        if isinstance(addr, dict):
            src = _first_http_url(addr.get("url_list"))
            if src:
                return src
    return None


def _deep_find_aweme_detail(obj):
    if isinstance(obj, dict):
        if "aweme_detail" in obj and isinstance(obj.get("aweme_detail"), dict):
            return obj
        for value in obj.values():
            found = _deep_find_aweme_detail(value)
            if found:
                return found
    elif isinstance(obj, list):
        for item in obj:
            found = _deep_find_aweme_detail(item)
            if found:
                return found
    return None


def _extract_src_from_sigi_state(state) -> Optional[str]:
    if not isinstance(state, dict):
        return None
    item_module = state.get("ItemModule") or state.get("itemModule") or {}
    if isinstance(item_module, dict):
        for value in item_module.values():
            if not isinstance(value, dict):
                continue
            video = value.get("video") or {}
            if not isinstance(video, dict):
                continue
            for key in ["playAddr", "play_addr", "downloadAddr", "download_addr"]:
                addr = video.get(key)
                if isinstance(addr, dict):
                    src = _first_http_url(addr.get("urlList") or addr.get("url_list") or [])
                    if src:
                        return src
    return None


def _extract_from_html_fallback(html: str) -> Optional[str]:
    if not html:
        return None

    sigi_match = __import__("re").search(r'<script[^>]+id="SIGI_STATE"[^>]*>(.*?)</script>', html, __import__("re").S)
    if sigi_match:
        try:
            state = json.loads(sigi_match.group(1))
            src = _extract_src_from_sigi_state(state)
            if src:
                LOGGER.info("extracted src from SIGI_STATE")
                return src
        except Exception:
            pass

    render_match = __import__("re").search(r"RENDER_DATA=([^&]+)&", html)
    if render_match:
        try:
            decoded = unquote(render_match.group(1))
            data = json.loads(decoded)
            found = _deep_find_aweme_detail(data)
            src = _extract_src_from_aweme_detail(found) if found else None
            if src:
                LOGGER.info("extracted src from RENDER_DATA")
                return src
        except Exception:
            pass

    return None


async def download_video(video_url: str, output_path: str) -> bool:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            ),
            locale="zh-CN",
        )
        page = await context.new_page()
        try:
            aweme_detail_payload = None
            media_candidates = []
            response_tasks = []

            async def route_handler(route):
                if route.request.resource_type in ["image", "font", "stylesheet"]:
                    await route.abort()
                else:
                    await route.continue_()

            await page.route("**/*", route_handler)

            async def handle_response(response):
                nonlocal aweme_detail_payload
                try:
                    url = response.url
                    if response.status in [200, 206] and "douyinvod.com" in url and url.startswith("http"):
                        media_candidates.append(url)
                    if response.status == 200 and "/aweme/v1/web/aweme/detail/" in url and aweme_detail_payload is None:
                        aweme_detail_payload = await response.json()
                except Exception:
                    return

            def on_response(response):
                response_tasks.append(asyncio.create_task(handle_response(response)))

            page.on("response", on_response)
            await page.goto(video_url, wait_until="domcontentloaded", timeout=60000)

            try:
                current_url = (page.url or "").lower()
                if "web_video_404_link" in current_url or "item_non_existent" in current_url:
                    LOGGER.warning("douyin video looks unavailable: %s", page.url)
                    return False
            except Exception:
                pass

            if not await _wait_until_page_ready(page):
                LOGGER.warning("douyin WAF challenge did not clear in time")
                return False

            await page.wait_for_timeout(DETAIL_WAIT_MS)
            if response_tasks:
                await asyncio.gather(*response_tasks, return_exceptions=True)

            src = _extract_src_from_aweme_detail(aweme_detail_payload) if aweme_detail_payload else None
            if not src and media_candidates:
                src = media_candidates[0]
            if not src:
                try:
                    src = _extract_from_html_fallback(await page.content())
                except Exception:
                    src = None
            if not src:
                try:
                    src = await page.evaluate(
                        """() => {
                          const video = document.querySelector('video');
                          if (!video) return null;
                          if (video.src && video.src.startsWith('http')) return video.src;
                          const sources = Array.from(video.querySelectorAll('source'));
                          const mp4 = sources.find((entry) => entry.type === 'video/mp4');
                          return mp4 ? mp4.src : (sources[0] ? sources[0].src : null);
                        }"""
                    )
                except Exception:
                    src = None
            if not src or not src.startswith("http"):
                LOGGER.warning("unable to extract douyin media src")
                return False

            headers = {
                "User-Agent": await page.evaluate("navigator.userAgent"),
                "Referer": "https://www.douyin.com/",
            }
            timeout = aiohttp.ClientTimeout(total=180)
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(src, headers=headers) as response:
                    if response.status not in [200, 206]:
                        LOGGER.warning("douyin media download failed with status %s", response.status)
                        return False
                    with open(output_path, "wb") as handle:
                        while True:
                            chunk = await response.content.read(1024 * 1024)
                            if not chunk:
                                break
                            handle.write(chunk)
                    return True
        finally:
            await page.close()
            await context.close()
            await browser.close()
