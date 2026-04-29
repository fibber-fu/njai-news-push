import asyncio
import json
import logging
import mimetypes
import os
import re
import tempfile
import time
from pathlib import Path
from typing import Optional

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

logging.basicConfig(
    level=getattr(logging, os.getenv("LOG_LEVEL", "INFO").upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
LOGGER = logging.getLogger("neuraljunction.douyin")

SILICONFLOW_API_BASE = os.getenv("SILICONFLOW_API_BASE", "https://api.siliconflow.cn/v1").rstrip("/")
SILICONFLOW_ASR_MODEL = os.getenv("SILICONFLOW_ASR_MODEL", "FunAudioLLM/SenseVoiceSmall")

app = FastAPI(title="Neural Junction Douyin Fetch Service")


class ExtractRequest(BaseModel):
    input: Optional[str] = None
    url: Optional[str] = None


@app.get("/health")
async def health():
    return {
        "ok": True,
        "service": "neuraljunction-douyin-fetch",
        "hasAsrKey": bool(os.getenv("SILICONFLOW_API_KEY", "").strip()),
    }


@app.post("/api/extract/douyin")
async def extract_douyin(payload: ExtractRequest):
    raw_input = str(payload.input or payload.url or "").strip()
    if not raw_input:
        raise HTTPException(status_code=400, detail="缺少抖音分享文案或链接")

    source_url = extract_first_http_url(raw_input)
    if not source_url:
        raise HTTPException(status_code=400, detail="没有在分享文案里识别到抖音链接")

    resolved_url = await resolve_final_url(source_url)
    video_id = (
        extract_douyin_video_id(raw_input)
        or extract_douyin_video_id(resolved_url)
        or extract_douyin_video_id(source_url)
    )
    normalized_video_url = f"https://www.douyin.com/video/{video_id}" if video_id else (resolved_url or source_url)
    share_text = derive_douyin_share_text(raw_input, normalized_video_url)

    with tempfile.TemporaryDirectory(prefix="neuraljunction-douyin-") as temp_dir:
        temp_root = Path(temp_dir)
        download_result = await download_douyin_video(normalized_video_url, video_id, temp_root)
        transcript = await transcribe_media(download_result["video_path"])
        title = build_douyin_clip_title(
            title=download_result.get("title", ""),
            share_text=share_text,
            description=download_result.get("description", ""),
            transcript=transcript,
            video_id=download_result.get("video_id", video_id or ""),
        )
        source_name = (
            f"抖音 · {download_result['uploader']}"
            if str(download_result.get("uploader", "")).strip()
            else "抖音视频"
        )
        content = "\n\n".join(
            filter(
                None,
                [
                    f"分享文案：{share_text}" if share_text else "",
                    (
                        f"原视频文案：{str(download_result.get('description', '')).strip()}"
                        if str(download_result.get("description", "")).strip()
                        else ""
                    ),
                    "视频字幕转写：",
                    transcript.strip(),
                ],
            )
        )[:20000]

        return {
            "ok": True,
            "title": title,
            "content": content,
            "sourceName": source_name,
            "sourceUrl": normalized_video_url,
            "publishedAt": normalize_video_date(str(download_result.get("upload_date", "")).strip()),
            "tool": download_result.get("tool", "cloud-douyin-video-fetch"),
            "mediaType": "douyin-video",
        }


async def download_douyin_video(source_url: str, video_id: str, temp_root: Path):
    fallback = await download_with_ytdlp(source_url, temp_root)
    if fallback:
        return fallback
    raise HTTPException(status_code=502, detail="抖音视频下载失败")


async def download_with_ytdlp(source_url: str, temp_root: Path):
    output_template = str(temp_root / "%(id)s.%(ext)s")
    process = await asyncio.create_subprocess_exec(
        "yt-dlp",
        "--no-playlist",
        "-o",
        output_template,
        source_url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, stderr = await process.communicate()
    if process.returncode != 0:
        LOGGER.warning("yt-dlp download failed: %s", (stderr or stdout).decode("utf-8", "ignore").strip())
        return None

    video_path = find_first_media_file(temp_root)
    if not video_path:
        return None
    metadata = await read_yt_dlp_metadata(source_url)
    return {
        "video_path": str(video_path),
        "video_id": str(metadata.get("id", "")).strip(),
        "title": str(metadata.get("title", "")).strip(),
        "uploader": str(metadata.get("uploader", "")).strip(),
        "description": str(metadata.get("description", "")).strip(),
        "upload_date": str(metadata.get("upload_date", "")).strip(),
        "tool": "cloud-yt-dlp",
    }


async def read_yt_dlp_metadata(source_url: str):
    process = await asyncio.create_subprocess_exec(
        "yt-dlp",
        "--dump-single-json",
        "--no-playlist",
        source_url,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    stdout, _stderr = await process.communicate()
    if process.returncode != 0:
        return {}
    try:
        return json.loads(stdout.decode("utf-8", "ignore") or "{}")
    except json.JSONDecodeError:
        return {}


async def transcribe_media(file_path: str) -> str:
    api_key = os.getenv("SILICONFLOW_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="未配置硅基流动转写密钥")

    filename = Path(file_path).name
    content_type = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    async with httpx.AsyncClient(timeout=300) as client:
        with open(file_path, "rb") as handle:
            response = await client.post(
                f"{SILICONFLOW_API_BASE}/audio/transcriptions",
                headers={"Authorization": f"Bearer {api_key}"},
                data={"model": SILICONFLOW_ASR_MODEL},
                files={"file": (filename, handle, content_type)},
            )
    payload = response.json() if response.content else {}
    if response.status_code >= 400:
        message = (
            payload.get("error", {}).get("message")
            or payload.get("message")
            or "音频/视频转写失败"
        )
        raise HTTPException(status_code=response.status_code, detail=message)
    text = str(payload.get("text") or payload.get("result") or "").strip()
    if not text:
        raise HTTPException(status_code=502, detail="转写结果为空")
    return text


async def resolve_final_url(source_url: str) -> str:
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=30) as client:
            response = await client.get(
                source_url,
                headers={
                    "User-Agent": "Mozilla/5.0",
                    "Referer": source_url,
                },
            )
        return str(response.url)
    except Exception:
        return source_url


def extract_first_http_url(value: str) -> str:
    match = re.search(r"https?://[^\s]+", str(value or ""), flags=re.I)
    if not match:
        return ""
    return re.sub(r"[)\]}>》】），。,!！?？;；:'\"“”‘’]+$", "", match.group(0).strip())


def extract_douyin_video_id(value: str) -> str:
    text = str(value or "")
    match = (
        re.search(r"[?&](?:modal_id|aweme_id)=([0-9]{12,})", text, flags=re.I)
        or re.search(r"/(?:video|note)/([0-9]{12,})", text, flags=re.I)
        or re.search(r"\b([0-9]{16,})\b", text)
    )
    return match.group(1) if match else ""


def normalize_video_date(value: str) -> str:
    raw = str(value or "").strip()
    if re.fullmatch(r"\d{8}", raw):
        return f"{raw[:4]}-{raw[4:6]}-{raw[6:8]}"
    return raw


def derive_douyin_share_text(raw_input: str, resolved_url: str) -> str:
    headline = extract_douyin_share_headline(raw_input)
    text = re.sub(re.escape(str(resolved_url or "")), " ", str(raw_input or ""), flags=re.I)
    text = re.sub(r"https?://[^\s]+", " ", text, flags=re.I)
    text = re.sub(r"^\s*\d+(?:\.\d+)?\s*", " ", text)
    text = re.sub(r"复制打开抖音[，,。.\s]*", " ", text)
    text = re.sub(r"看看【[^】]*】", " ", text)
    text = re.sub(r"\s+\d{2}/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$", " ", text)
    text = re.sub(r"\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$", " ", text)
    text = re.sub(r"[\/|]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    cleaned = re.sub(r"^[^\w\u4e00-\u9fff]+|[^\w\u4e00-\u9fff]+$", "", text).strip()
    cleaned = re.sub(r"[：:]\s*$", "", cleaned).strip()
    return headline or cleaned[:80]


def extract_douyin_share_headline(value: str) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    cleaned = re.sub(r"^\s*\d+(?:\.\d+)?\s*", " ", text)
    cleaned = re.sub(r"复制打开抖音[，,。.\s]*", " ", cleaned)
    cleaned = re.sub(r"看看【[^】]*】", " ", cleaned)
    cleaned = re.sub(r"https?://[^\s]+", " ", cleaned, flags=re.I)
    cleaned = re.sub(r"\s+\d{2}/\d{2}\s+[A-Za-z0-9]{2,8}[:/@.].*$", " ", cleaned)
    cleaned = re.sub(r"\s+[A-Za-z0-9]{2,8}[:/@.][^\s]*\s*$", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:80] if cleaned else ""


def build_douyin_clip_title(*, title: str, share_text: str, description: str, transcript: str, video_id: str) -> str:
    candidates = [
        extract_douyin_share_headline(share_text),
        str(title or "").strip(),
        str(share_text or "").strip(),
        str(description or "").strip(),
        first_sentence(transcript),
        f"抖音视频 {video_id}" if video_id else "",
    ]
    for candidate in candidates:
        normalized = re.sub(r'^["“”\'‘’]+|["“”\'‘’]+$', "", str(candidate or "").strip())
        normalized = re.sub(r"^[^\w\u4e00-\u9fff]+|[^\w\u4e00-\u9fff]+$", "", normalized).strip()
        if is_useful_douyin_title(normalized):
            return normalized[:80]
    return "抖音视频转写"


def is_useful_douyin_title(value: str) -> bool:
    title = str(value or "").strip()
    if not title or title == "/":
        return False
    if len(title) < 4:
        return False
    return not re.fullmatch(r"(ai|视频|抖音视频|douyin)", title, flags=re.I)


def first_sentence(text: str) -> str:
    normalized = re.sub(r"\s+", " ", str(text or "").strip())
    if not normalized:
        return ""
    parts = re.split(r"[。！？!?]", normalized, maxsplit=1)
    return (parts[0] if parts else normalized)[:40].strip()


def find_first_media_file(root: Path) -> Optional[Path]:
    for path in root.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".mp4", ".mov", ".m4v", ".webm"}:
            return path
    return None
