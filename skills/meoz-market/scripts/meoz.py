#!/usr/bin/env python3
"""Cross-platform MeoZ Skill runtime using only the Python standard library."""

from __future__ import annotations

import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import random
import re
import shutil
import socket
import ssl
import sys
import tempfile
import time
from typing import Any, Iterable
import urllib.error
import urllib.parse
import urllib.request
import zipfile


DEFAULT_ENVIRONMENT = "prod"  # The pre archive replaces this at build time.
SKILL_NAME = "meoz-market"  # The market archive replaces this at build time.
ENVIRONMENT = os.getenv("MEOZ_ENV", DEFAULT_ENVIRONMENT).strip().lower()
if ENVIRONMENT not in {"prod", "pre", "dev"}:
    raise RuntimeError("MEOZ_ENV must be prod, pre or dev")
if DEFAULT_ENVIRONMENT in {"pre", "dev"} and ENVIRONMENT != DEFAULT_ENVIRONMENT:
    raise RuntimeError("验收 Skill 不允许切换到其他环境线路")
MANIFEST_URL = "https://pre-t.meoz.cn/api/docs/manifest" if ENVIRONMENT == "pre" else "https://t.meoz.cn/api/docs/manifest"
INTRADAY_API_URLS = (
    ("https://pre-sz.meoz.cn:6688/api",) if ENVIRONMENT == "pre" else (
        "https://sz.meoz.cn:6688/api", "https://sh.meoz.cn:6688/api"
    )
)
HISTORY_API_URLS = (
    {"normal": "https://pre-hist.meoz.cn:6688/api"} if ENVIRONMENT == "pre" else {
        "normal": "https://hist.meoz.cn:6688/api",
        "vip": "https://hist-vip.meoz.cn:6688/api",
    }
)
if ENVIRONMENT == "dev":
    default_origin = "http://127.0.0.1:5073" if SKILL_NAME == "meoz-market" else "http://127.0.0.1:5072"
    MANIFEST_URL = os.getenv("MEOZ_DEV_DOCS_ORIGIN", default_origin).rstrip("/") + "/api/docs/manifest"
    INTRADAY_API_URLS = (os.getenv("MEOZ_DEV_LIVE_API_URL", "http://127.0.0.1:5059/api"),)
    HISTORY_API_URLS = {"normal": os.getenv("MEOZ_DEV_HISTORY_API_URL", "http://127.0.0.1:6695/api")}
    for endpoint in (MANIFEST_URL, *INTRADAY_API_URLS, *HISTORY_API_URLS.values()):
        parsed = urllib.parse.urlsplit(endpoint)
        if parsed.scheme not in {"http", "https"} or parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
            raise RuntimeError("dev Skill 仅允许本机验收地址")
CHECK_INTERVAL_SECONDS = 3600
CONNECT_TIMEOUT_SECONDS = 45 if ENVIRONMENT == "dev" else 15
MAX_RESPONSE_BYTES = 64 * 1024 * 1024
USER_AGENT = "MeoZ-Skill/0.1"
API_KEY_RE = re.compile(r"^nc_[A-Za-z0-9_-]{32}$")
SEARCH_KEYWORDS = tuple(
    sorted(
        {
            "全球指数", "交易日历", "集合竞价", "实时分笔", "涨停", "跌停",
            "可转债", "股票", "ETF", "指数", "行情", "日线", "周线", "月线",
            "分钟", "分笔", "逐笔", "历史", "基础信息", "估值", "资金", "筛选", "公告", "龙虎榜",
        },
        key=len,
        reverse=True,
    )
)
PATH_SEARCH_ALIASES = {
    "/stock/": "股票",
    "/convertible/": "可转债",
    "/etf/": "ETF 基金",
    "/index/": "指数",
    "/global-index/": "全球指数",
    "/calendar/": "交易日历",
}

APP_DIR = Path.home() / (f".{SKILL_NAME}-{ENVIRONMENT}" if ENVIRONMENT != "prod" else f".{SKILL_NAME}")
CONFIG_PATH = APP_DIR / "config.json"
STATE_PATH = APP_DIR / "state.json"
CACHE_DIR = APP_DIR / "cache"
OPENAPI_PATH = CACHE_DIR / "openapi.json"
SKILL_ROOT = Path(__file__).resolve().parents[1]
SKILL_VERSION_PATH = SKILL_ROOT / "VERSION"


class MeozError(RuntimeError):
    exit_code = 4


class UsageError(MeozError):
    exit_code = 2


class AuthError(MeozError):
    exit_code = 3


class NetworkError(MeozError):
    exit_code = 5


LAST_SYNC_RESULT: dict[str, Any] | None = None


def emit(value: Any) -> None:
    # ASCII-only JSON avoids Windows console code-page corruption. Agents still
    # decode the escaped Unicode values as normal JSON strings.
    if LAST_SYNC_RESULT is not None and isinstance(value, dict):
        value = {**value, "updates": LAST_SYNC_RESULT}
    print(json.dumps(value, ensure_ascii=True, separators=(",", ":")))


def load_json_file(path: Path, *, missing: Any) -> Any:
    if not path.exists():
        return missing
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise UsageError(f"配置或缓存文件无法读取：{path}") from exc


def atomic_write(path: Path, data: bytes, *, private: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    temporary = Path(temporary_name)
    try:
        with os.fdopen(handle, "wb") as output:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        if private:
            try:
                temporary.chmod(0o600)
            except OSError:
                pass
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def save_json(path: Path, value: Any, *, private: bool = False) -> None:
    atomic_write(
        path,
        (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
        private=private,
    )


def load_config() -> dict[str, Any]:
    value = load_json_file(CONFIG_PATH, missing={})
    if not isinstance(value, dict):
        raise UsageError(f"配置文件必须是 JSON 对象：{CONFIG_PATH}")
    return value


def load_state() -> dict[str, Any]:
    value = load_json_file(STATE_PATH, missing={})
    if not isinstance(value, dict):
        return {}
    return value


def save_state(value: dict[str, Any]) -> None:
    save_json(STATE_PATH, value, private=True)


def validate_api_key(value: str) -> str:
    key = value.strip()
    if not API_KEY_RE.fullmatch(key):
        raise UsageError("API Key 格式无效")
    return key


def resolve_api_key() -> tuple[str | None, str]:
    environment = os.getenv("MEOZ_API_KEY", "").strip()
    if environment:
        return validate_api_key(environment), "environment"
    configured = str(load_config().get("api_key") or "").strip()
    if configured:
        return validate_api_key(configured), "config"
    return None, "none"


def resolve_history_line() -> str:
    line = (os.getenv("MEOZ_HISTORY_LINE") or load_config().get("history_line") or "normal").strip().lower()
    if line not in HISTORY_API_URLS:
        raise UsageError("预发环境只开放 normal 历史线路" if ENVIRONMENT == "pre" else "历史线路必须是 normal 或 vip")
    return line


def set_history_line(line: str) -> dict[str, Any]:
    if line not in HISTORY_API_URLS:
        raise UsageError("预发环境只开放 normal 历史线路" if ENVIRONMENT == "pre" else "历史线路必须是 normal 或 vip")
    config = load_config()
    config["history_line"] = line
    save_json(CONFIG_PATH, config, private=True)
    return {"configured_history_line": line, "effective_history_line": resolve_history_line()}


def configure_key() -> None:
    key = validate_api_key(getpass.getpass("MeoZ API Key: "))
    config = load_config()
    config["api_key"] = key
    save_json(CONFIG_PATH, config, private=True)


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def read_limited(response: Any, limit: int = MAX_RESPONSE_BYTES) -> bytes:
    body = response.read(limit + 1)
    if len(body) > limit:
        raise NetworkError("响应内容超过安全大小限制")
    return body


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def open_request(request: urllib.request.Request, timeout: float):
    if ENVIRONMENT == "pre":
        return urllib.request.build_opener(_NoRedirect).open(request, timeout=timeout)
    return urllib.request.urlopen(request, timeout=timeout)


def http_get(
    url: str,
    *,
    etag: str | None = None,
    timeout: float = CONNECT_TIMEOUT_SECONDS,
) -> tuple[int, bytes, dict[str, str]]:
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    if etag:
        headers["If-None-Match"] = etag
    request = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with open_request(request, timeout) as response:
            return response.status, read_limited(response), dict(response.headers.items())
    except urllib.error.HTTPError as exc:
        if exc.code == 304:
            return 304, b"", dict(exc.headers.items())
        raise NetworkError(f"下载返回 HTTP {exc.code}") from exc
    except (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError) as exc:
        raise NetworkError(f"下载连接失败：{exc.reason if hasattr(exc, 'reason') else exc}") from exc


def parse_json_bytes(body: bytes, source: str) -> Any:
    try:
        return json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise NetworkError(f"{source} 返回了无效 JSON") from exc


def manifest_asset(manifest: dict[str, Any], asset_id: str) -> dict[str, Any] | None:
    assets = manifest.get("assets")
    if not isinstance(assets, list):
        raise NetworkError("Manifest 缺少 assets")
    for asset in assets:
        if isinstance(asset, dict) and asset.get("id") == asset_id:
            return asset
    return None


def validate_asset(asset: dict[str, Any], body: bytes) -> None:
    digest = str(asset.get("sha256") or "").lower()
    size = asset.get("size_bytes")
    if not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise NetworkError("Manifest 资产 SHA256 无效")
    if not isinstance(size, int) or size < 0:
        raise NetworkError("Manifest 资产大小无效")
    if len(body) != size or sha256_bytes(body) != digest:
        raise NetworkError("下载资产与 Manifest 校验值不一致")


def require_docs_origin(url: str) -> None:
    actual = urllib.parse.urlsplit(url)
    if ENVIRONMENT == "dev":
        expected = urllib.parse.urlsplit(MANIFEST_URL)
        if actual.scheme not in {"http", "https"} or actual.netloc != expected.netloc or actual.scheme != expected.scheme:
            raise NetworkError("dev 文档资产必须来自当前本机文档站")
        return
    if actual.scheme != "https":
        raise NetworkError("文档资产必须使用 HTTPS")
    if ENVIRONMENT == "pre" and actual.netloc != urllib.parse.urlsplit(MANIFEST_URL).netloc:
        raise NetworkError("文档资产必须来自当前环境的官方文档站")


def fetch_manifest(state: dict[str, Any], *, force: bool = False) -> tuple[dict[str, Any] | None, bool]:
    now = int(time.time())
    last_check = int(state.get("last_manifest_check") or 0)
    if not force and now - last_check < CHECK_INTERVAL_SECONDS:
        cached = state.get("manifest")
        return (cached if isinstance(cached, dict) else None), False
    status, body, headers = http_get(MANIFEST_URL, etag=str(state.get("manifest_etag") or "") or None)
    state["last_manifest_check"] = now
    if status == 304:
        save_state(state)
        cached = state.get("manifest")
        return (cached if isinstance(cached, dict) else None), False
    manifest = parse_json_bytes(body, "Manifest")
    if not isinstance(manifest, dict) or manifest.get("schema_version") != "1":
        raise NetworkError("不支持的 Manifest 格式")
    validate_interface_index(manifest)
    state["manifest"] = manifest
    state["manifest_etag"] = headers.get("ETag") or headers.get("Etag") or f'"{manifest.get("revision", "")}"'
    save_state(state)
    return manifest, True


def version_number(value: Any) -> tuple[int, ...] | None:
    return tuple(map(int, value.split("."))) if isinstance(value, str) and re.fullmatch(r"\d+\.\d+\.\d+", value) else None


def normalize_service(value: Any) -> str:
    if isinstance(value, str) and value in {"ordinary", "live"}:
        return "live"
    if value == "history":
        return "history"
    raise NetworkError("接口服务分类无效")


def validate_interface_index(manifest: dict[str, Any]) -> list[dict[str, Any]] | None:
    if "interfaces" not in manifest:
        return None  # Old aggregate-only Manifest remains supported.
    index = manifest["interfaces"]
    if not isinstance(index, list):
        raise NetworkError("逐接口 Manifest 清单无效")
    aggregate = manifest_asset(manifest, 'openapi')
    if aggregate is None or not version_number(aggregate.get('version')) or not re.fullmatch(r'[a-f0-9]{64}', str(aggregate.get('sha256',''))) or type(aggregate.get('size_bytes')) is not int or aggregate['size_bytes'] <= 0:
        raise NetworkError('逐接口 Manifest 汇总资产无效')
    require_docs_origin(str(aggregate.get('url','')))
    edition = "market" if SKILL_NAME == "meoz-market" else "core"
    identifiers, operations = set(), set()
    for item in index:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"] or not version_number(item.get("version")) or not re.fullmatch(r"[a-f0-9]{64}", str(item.get("sha256", ""))) or type(item.get("size_bytes")) is not int or item["size_bytes"] <= 0 or not isinstance(item.get("operation_id"), str) or not item["operation_id"]:
            raise NetworkError("逐接口 Manifest 清单无效")
        if item["id"] in identifiers or item["operation_id"] in operations:
            raise NetworkError("逐接口 Manifest 标识重复")
        identifiers.add(item["id"]); operations.add(item["operation_id"])
        if item.get("edition", edition) != edition:
            raise NetworkError("逐接口 Manifest 包含其他网站接口")
        if "published" in item and type(item["published"]) is not bool:
            raise NetworkError("接口公开状态无效")
        normalize_service(item.get("service"))
        if not isinstance(item.get("docs_path"), str) or not item["docs_path"].startswith("/docs/"):
            raise NetworkError("接口文档地址无效")
        require_docs_origin(str(item.get("url", "")))
    return index


def intermediate_notes(manifest: dict[str, Any], previous: str, current: str) -> list[dict[str, Any]]:
    """Read official cursor pages until the previously installed release is reached."""
    old, new = version_number(previous), version_number(current)
    if not old or not new or new <= old:
        return []
    url = manifest.get("links", {}).get("api_docs_changelog")
    if not isinstance(url, str):
        return []
    require_docs_origin(url)
    base = urllib.parse.urlsplit(url)
    query = dict(urllib.parse.parse_qsl(base.query))
    query["limit"] = "50"
    result, seen = [], set()
    for _ in range(100):
        page_url = urllib.parse.urlunsplit(base._replace(query=urllib.parse.urlencode(query)))
        _, body, _ = http_get(page_url)
        page = parse_json_bytes(body, "更新日志")
        data = page.get("data", page) if isinstance(page, dict) else {}
        items = data.get("items", [])
        if not isinstance(items, list):
            raise NetworkError("更新日志结构无效")
        reached = False
        for item in items:
            number = version_number(item.get("version")) if isinstance(item, dict) else None
            if number and number <= old:
                reached = True
            if number and old < number <= new:
                result.append(item)
        cursor = data.get("next_cursor")
        if reached or not cursor or not data.get("has_more", True):
            return result
        if cursor in seen:
            raise NetworkError("更新日志游标重复")
        seen.add(cursor)
        query["cursor"] = cursor
    raise NetworkError("更新日志分页超过限制")


def sync_docs(*, force: bool = False) -> dict[str, Any]:
    state = load_state()
    warning: str | None = None
    try:
        manifest, checked = fetch_manifest(state, force=force)
        state = load_state()
        if manifest is None:
            manifest = state.get("manifest") if isinstance(state.get("manifest"), dict) else None
        if manifest is None:
            raise NetworkError("本地没有可用 Manifest")
        asset = manifest_asset(manifest, "openapi")
        if asset is None:
            raise NetworkError("Manifest 没有 OpenAPI 资产")
        expected = str(asset.get("sha256") or "").lower()
        current = str(state.get("openapi_sha256") or "").lower()
        previous_version = state.get("docs_version")
        remote_version = asset.get("version")
        index = validate_interface_index(manifest)
        if index is not None:
            initialized = not isinstance(state.get("interface_index"), list)
            previous_index={item["id"]:item for item in state.get("interface_index",[]) if item.get("published",True)}
            current_index={item["id"]:item for item in index if item.get("published",True)}
            changed = index != state.get("interface_index") or remote_version!=previous_version
            added = sorted(current_index.keys() - previous_index.keys()) if not initialized else []
            removed = sorted(previous_index.keys() - current_index.keys())
            updated = sorted(identifier for identifier in current_index.keys() & previous_index.keys()
                if (previous_index[identifier]['sha256'],previous_index[identifier]['version']) != (current_index[identifier]['sha256'],current_index[identifier]['version']))
            changed_ids = sorted(added + updated)
            state["interface_index"]=index; state["docs_version"]=remote_version; state["openapi_sha256"]=expected
            save_state(state)
            result={"ok":True,"checked":checked,"updated":changed,"mode":"on_demand","docs_version":remote_version,"initialized":initialized,"interface_count":len(current_index),
                "added_interfaces":added,"updated_interfaces":updated,"removed_interfaces":removed,"changed_interfaces":changed_ids,"release_notes":asset.get("release_notes"),"skill_update":skill_asset_status(manifest,state)}
            if changed and previous_version and remote_version:
                try: result["changes"]=intermediate_notes(manifest,previous_version,remote_version)
                except MeozError as exc: result["changelog_warning"]=str(exc)
            return result
        changed = expected != current or (remote_version is not None and remote_version != previous_version) or not OPENAPI_PATH.exists()
        if changed:
            url = str(asset.get("url") or "")
            require_docs_origin(url)
            _, body, _ = http_get(url)
            validate_asset(asset, body)
            document = parse_json_bytes(body, "OpenAPI")
            if not isinstance(document, dict) or not isinstance(document.get("paths"), dict):
                raise NetworkError("OpenAPI 文档结构无效")
            atomic_write(OPENAPI_PATH, body, private=True)
            state["docs_version"] = remote_version or document.get("info", {}).get("version")
            state["openapi_sha256"] = expected
            state.pop("interface_index", None)
            save_state(state)
        result = {
            "ok": True,
            "checked": checked,
            "updated": changed,
            "openapi_sha256": expected,
            "path": str(OPENAPI_PATH),
        }
        result["docs_version"] = state.get("docs_version")
        result["release_notes"] = asset.get("release_notes")
        if changed and previous_version and remote_version:
            try:
                result["changes"] = intermediate_notes(manifest, previous_version, remote_version)
            except MeozError as exc:
                result["changelog_warning"] = str(exc)
        result["skill_update"] = skill_asset_status(manifest, state)
        return result
    except MeozError as exc:
        if OPENAPI_PATH.exists() or isinstance(state.get("interface_index"),list):
            warning = str(exc)
            return {"ok": True, "checked": False, "updated": False, "offline": True, "warning": warning, "path": str(OPENAPI_PATH)}
        raise


def load_openapi() -> dict[str, Any]:
    if not OPENAPI_PATH.exists():
        sync_docs()
    value = load_json_file(OPENAPI_PATH, missing=None)
    if not isinstance(value, dict) or not isinstance(value.get("paths"), dict):
        raise UsageError("本地 OpenAPI 文档无效，请执行 sync --force")
    return value


def operation_rows(document: dict[str, Any]) -> Iterable[dict[str, Any]]:
    for reference_path, path_item in document.get("paths", {}).items():
        if not isinstance(path_item, dict):
            continue
        for method in ("get", "post", "put", "patch", "delete"):
            operation = path_item.get(method)
            if not isinstance(operation, dict):
                continue
            content = operation.get("requestBody", {}).get("content", {}).get("application/json", {})
            schema = content.get("schema") if isinstance(content, dict) else {}
            properties = schema.get("properties", {}) if isinstance(schema, dict) else {}
            api_schema = properties.get("apiname", {}) if isinstance(properties, dict) else {}
            example = content.get("example", {}) if isinstance(content, dict) else {}
            apiname = api_schema.get("default") if isinstance(api_schema, dict) else None
            if not apiname and isinstance(example, dict):
                apiname = example.get("apiname")
            service = normalize_service(operation.get("x-service") or ("history" if reference_path.startswith("/api/reference-proxy/history/") else "live"))
            slug = reference_path.removeprefix("/api/reference-proxy/")
            docs_origin = urllib.parse.urlsplit(MANIFEST_URL)
            origin = f"{docs_origin.scheme}://{docs_origin.netloc}"
            realtime_ticket = reference_path.rsplit("/", 1)[-1] in {
                "tick_stream_v1", "stream_limit_event_v2",
            }
            api_path = operation.get("x-api-path") or ("/api/v2/realtime/ws-ticket" if realtime_ticket else "/api")
            yield {
                "operation_id": operation.get("operationId"),
                "method": method.upper(),
                "path": api_path,
                "api_urls": [str(server.get("url", "")).rstrip("/") + api_path for server in operation.get("servers", [])],
                "_reference_path": reference_path,
                "service": service,
                "edition": "market" if SKILL_NAME == "meoz-market" else "core",
                "kind": "history" if service == "history" else "intraday",
                "tags": operation.get("tags") or [],
                "summary": operation.get("summary") or "",
                "description": operation.get("description") or "",
                "apiname": apiname,
                "servers": operation.get("servers", []),
                "docs_url": origin + operation["x-docs-path"] if operation.get("x-docs-path") else None,
                "openapi_url": origin + "/api/openapi?slug=" + urllib.parse.quote(slug, safe=""),
                "operation": operation,
            }


def operation_summary(row: dict[str, Any]) -> dict[str, Any]:
    return {key: row[key] for key in ("operation_id", "method", "path", "kind", "service", "edition", "tags", "summary", "apiname", "api_urls", "docs_url", "openapi_url")}


def catalog_operations() -> Iterable[dict[str,Any]]:
    index=load_state().get("interface_index")
    if not isinstance(index,list):
        yield from operation_rows(load_openapi())
        return
    docs_origin=urllib.parse.urlsplit(MANIFEST_URL)
    origin=f"{docs_origin.scheme}://{docs_origin.netloc}"
    for item in index:
        if not item.get("published",True): continue
        service = normalize_service(item.get("service"))
        historical=service=="history"
        yield {"operation_id":item["operation_id"],"method":"POST","path":item.get("api_path") or "/api",
            "service":service,"edition":item.get("edition","market" if SKILL_NAME=="meoz-market" else "core"),
            "kind":"history" if historical else "intraday","tags":[item["tag"]] if item.get("tag") else [],
            "summary":item.get("summary",item.get("title","")),"description":item.get("description",""),"apiname":item.get("apiname"),
            "api_urls":[],"docs_url":origin+item["docs_path"],"openapi_url":item["url"],"_reference_path":"/api/reference-proxy/"+item["id"]}


def interface_operation(operation_id: str) -> dict[str,Any] | None:
    index=load_state().get("interface_index")
    if not isinstance(index,list): return None
    matches=[item for item in index if item["operation_id"]==operation_id and item.get("published",True)]
    if len(matches)!=1: raise UsageError(f"接口标识不存在或不唯一：{operation_id}")
    asset=matches[0]
    cache_path=CACHE_DIR/"interfaces"/(hashlib.sha256(asset["id"].encode()).hexdigest()+".json")
    receipt_path=cache_path.with_suffix('.receipt.json')
    cached=None
    if cache_path.exists():
        try:
            body = cache_path.read_bytes()
            receipt = load_json_file(receipt_path, missing=None)
            if receipt is not None:
                if not isinstance(receipt,dict) or receipt.get('id') != asset['id'] or receipt.get('edition') != ("market" if SKILL_NAME=="meoz-market" else "core"):
                    raise NetworkError('缓存接口归属无效')
                validate_asset(receipt, body)
            else:
                validate_asset(asset, body)  # Older caches can be adopted only against the current Manifest.
            cached=parse_json_bytes(body,"缓存接口文档")
            validate_asset(asset,body)
            if receipt is None:
                save_json(receipt_path, {"id":asset['id'],"edition":"market" if SKILL_NAME=="meoz-market" else "core","version":asset['version'],"sha256":asset['sha256'],"size_bytes":asset['size_bytes']}, private=True)
            needs_download=False
        except MeozError:
            needs_download=True
    else: needs_download=True
    warning=None
    if needs_download:
        try:
            require_docs_origin(asset["url"])
            _,body,_=http_get(asset["url"])
            validate_asset(asset,body)
            doc=parse_json_bytes(body,"接口 OpenAPI")
            rows=[row for row in operation_rows(doc) if row["operation_id"]==operation_id]
            if len(rows)!=1 or doc.get("info",{}).get("version")!=asset["version"]: raise NetworkError("单接口文档标识或版本不一致")
            atomic_write(cache_path,body,private=True)
            save_json(receipt_path, {"id":asset['id'],"edition":"market" if SKILL_NAME=="meoz-market" else "core","version":asset['version'],"sha256":asset['sha256'],"size_bytes":asset['size_bytes']}, private=True)
            cached=doc
        except MeozError as exc:
            if cached is None: raise
            warning=str(exc)
    rows=[row for row in operation_rows(cached) if row["operation_id"]==operation_id]
    if len(rows)!=1: raise NetworkError("缓存接口文档标识无效")
    row=rows[0];row["openapi_url"]=asset["url"]
    row["document_version"]=cached.get("info",{}).get("version")
    if warning: row["document_update_warning"]=warning
    if LAST_SYNC_RESULT is not None:
        LAST_SYNC_RESULT["interface_update"]={"id":asset["id"],"version":row["document_version"],"updated":needs_download and warning is None,"warning":warning}
    return row


def list_operations(kind: str | None = None) -> list[dict[str, Any]]:
    return [operation_summary(row) for row in catalog_operations() if kind is None or row["kind"] == kind]


def search_operations(query: str, limit: int) -> list[dict[str, Any]]:
    normalized_query = query.strip()
    whitespace_terms = [term.lower() for term in re.split(r"\s+", normalized_query) if term]
    keyword_terms = [keyword.lower() for keyword in SEARCH_KEYWORDS if keyword.lower() in normalized_query.lower()]
    terms = list(dict.fromkeys(keyword_terms or whitespace_terms))
    if not terms:
        raise UsageError("搜索关键词不能为空")
    matches: list[tuple[int, int, dict[str, Any]]] = []
    for row in catalog_operations():
        path_aliases = " ".join(alias for marker, alias in PATH_SEARCH_ALIASES.items() if marker in row["_reference_path"])
        strong = " ".join(str(row.get(key) or "") for key in ("operation_id", "apiname", "summary", "path", "_reference_path")).lower()
        broad = strong + " " + " ".join(row["tags"]).lower() + " " + row["description"].lower() + " " + path_aliases.lower()
        term_scores = [5 if term in strong else 1 if term in broad else 0 for term in terms]
        coverage = sum(1 for score in term_scores if score)
        score = sum(term_scores)
        if coverage:
            result = operation_summary(row)
            matches.append((coverage, score, result))
    matches.sort(key=lambda item: (-item[0], -item[1], str(item[2].get("operation_id") or "")))
    return [item[2] for item in matches[:limit]]


def show_operation(operation_id: str) -> dict[str, Any]:
    individual=interface_operation(operation_id)
    rows = [individual] if individual else [row for row in operation_rows(load_openapi()) if row["operation_id"] == operation_id]
    if len(rows) != 1:
        raise UsageError(f"接口标识不存在或不唯一：{operation_id}，请执行 sync --force 并重新 search")
    row = rows[0]
    operation = row.pop("operation")
    row.pop("_reference_path")
    row.pop("service")
    return {
        **row,
        "request_body": operation.get("requestBody"),
        "responses": operation.get("responses"),
        "code_samples": operation.get("x-codeSamples", []),
    }


def request_payload(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise UsageError("请求必须是 JSON 对象")
    if "apikey" in value:
        raise UsageError("请求文件不得包含 apikey")
    apiname = value.get("apiname")
    if not isinstance(apiname, str) or not apiname.strip():
        raise UsageError("请求缺少 apiname")
    allowed = {"apiname", "fields", "params"}
    extra = set(value) - allowed
    if extra:
        raise UsageError(f"请求包含不支持的顶级字段：{', '.join(sorted(extra))}")
    params = value.get("params")
    if params is not None and not isinstance(params, dict):
        raise UsageError("params 必须是 JSON 对象")
    fields = value.get("fields")
    if fields is not None and not isinstance(fields, str):
        raise UsageError("fields 必须是字符串")
    return dict(value)


def ticket_payload(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise UsageError("票据请求必须是 JSON 对象")
    if "apikey" in value:
        raise UsageError("请求文件不得包含 apikey")
    allowed = {"channel", "symbols", "groups", "fields", "event_types", "ttl_seconds", "stream_version"}
    extra = set(value) - allowed
    if extra:
        raise UsageError(f"票据请求包含不支持的字段：{', '.join(sorted(extra))}")
    symbols = value.get("symbols")
    groups = value.get("groups")
    fields = value.get("fields")
    if symbols is not None and not isinstance(symbols, list):
        raise UsageError("symbols 必须是数组")
    if groups is not None and not isinstance(groups, list):
        raise UsageError("groups 必须是数组")
    if fields is not None and not isinstance(fields, list):
        raise UsageError("fields 必须是数组")
    events = value.get("event_types")
    if events is not None and (not isinstance(events, list) or any(
        not isinstance(event, int) or isinstance(event, bool) or not 1 <= event <= 12
        for event in events
    )):
        raise UsageError("event_types 必须是由 1 至 12 的整数组成的数组")
    ttl = value.get("ttl_seconds")
    if ttl is not None and (not isinstance(ttl, int) or isinstance(ttl, bool) or not 30 <= ttl <= 600):
        raise UsageError("ttl_seconds 必须是 30 至 600 的整数")
    return dict(value)


def intraday_urls(
    rng: random.Random | random.SystemRandom | None = None,
    task_id: str | None = None,
) -> list[str]:
    urls = list(INTRADAY_API_URLS)
    if task_id:
        if hashlib.sha256(task_id.encode("utf-8")).digest()[0] & 1:
            urls.reverse()
    else:
        (rng or random.SystemRandom()).shuffle(urls)
    return urls


def is_connection_error(exc: BaseException) -> bool:
    if isinstance(exc, urllib.error.HTTPError):
        return False
    return isinstance(exc, (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError, ssl.SSLError))


def retry_after_seconds(headers: Any, attempt: int) -> float:
    raw = headers.get("Retry-After") if headers else None
    try:
        return min(max(float(raw), 0.0), 30.0)
    except (TypeError, ValueError):
        return min(2 ** attempt, 8)


def redact_secret(value: str, secret: str | None) -> str:
    return value.replace(secret, "****") if secret else value


def redact_value(value: Any, secret: str | None) -> Any:
    if isinstance(value, str):
        return redact_secret(value, secret)
    if isinstance(value, list):
        return [redact_value(item, secret) for item in value]
    if isinstance(value, dict):
        return {key: redact_value(item, secret) for key, item in value.items()}
    return value


def post_json(url: str, payload: dict[str, Any], *, timeout: float = 30) -> dict[str, Any]:
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        headers={"Accept": "application/json", "Content-Type": "application/json", "User-Agent": USER_AGENT},
        method="POST",
    )
    last_error: BaseException | None = None
    for attempt in range(3):
        try:
            with open_request(request, timeout) as response:
                result = parse_json_bytes(read_limited(response), "API")
                if not isinstance(result, dict):
                    raise MeozError("API 响应不是 JSON 对象")
                safe_result = redact_value(result, str(payload.get("apikey") or "") or None)
                code = safe_result.get("code")
                if isinstance(code, int) and not isinstance(code, bool) and code != 200:
                    message = str(safe_result.get("message") or f"API 返回业务状态码 {code}")
                    raise MeozError(message)
                return safe_result
        except urllib.error.HTTPError as exc:
            body = read_limited(exc, 2 * 1024 * 1024)
            try:
                result = parse_json_bytes(body, "API") if body else {}
            except NetworkError:
                result = {}
            raw_message = str(result.get("message") or result.get("detail") or f"HTTP {exc.code}") if isinstance(result, dict) else f"HTTP {exc.code}"
            message = redact_secret(raw_message, str(payload.get("apikey") or "") or None)
            if exc.code in {401, 403}:
                raise AuthError(message) from exc
            if exc.code == 429 and attempt < 2:
                time.sleep(retry_after_seconds(exc.headers, attempt))
                continue
            if 500 <= exc.code < 600 and attempt < 2:
                time.sleep(min(2 ** attempt, 4))
                continue
            raise MeozError(message) from exc
        except (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError, ssl.SSLError) as exc:
            last_error = exc
            break
    raise NetworkError(f"连接失败：{last_error}") from last_error


def query_urls(operation_id: str | None, requests: list[dict[str, Any]], task_id: str | None) -> list[str]:
    if not operation_id:
        raise UsageError("请用 --operation-id 指定 search/show 选中的接口")
    operation = show_operation(operation_id)
    if operation["method"] != "POST" or operation["path"] != "/api":
        raise UsageError("此操作不是 POST /api 查询接口，请使用对应票据或文件下载方式")
    if any(item.get("apiname") != operation["apiname"] for item in requests):
        raise UsageError("请求 apiname 与选中的接口不一致")
    historical = operation["kind"] == "history"
    candidates = [HISTORY_API_URLS[resolve_history_line()]] if historical else intraday_urls(task_id=task_id)
    servers = operation["servers"]
    if not servers:
        return candidates
    documented = {str(server.get("url", "")).rstrip("/") + operation["path"] for server in servers}
    urls = [url for url in candidates if url in documented]
    if not urls:
        raise UsageError("接口文档地址与当前环境或线路不一致，请同步文档并检查线路")
    return urls


def execute_requests(
    requests: list[dict[str, Any]],
    *,
    payload_validator: Any = request_payload,
    endpoint_suffix: str = "",
    task_id: str | None = None,
    operation_id: str | None = None,
) -> dict[str, Any]:
    payloads = [payload_validator(item) for item in requests]
    urls = intraday_urls(task_id=task_id) if endpoint_suffix else query_urls(operation_id, payloads, task_id)
    key, source = resolve_api_key()
    if not key:
        raise AuthError("尚未配置 API Key，请设置 MEOZ_API_KEY 或执行 configure-key")
    endpoint_index = 0
    endpoints_used: list[str] = []
    results: list[dict[str, Any]] = []
    last_endpoint = urls[0] + endpoint_suffix
    for payload in payloads:
        payload["apikey"] = key
        request_index = endpoint_index
        while True:
            endpoint = urls[request_index] + endpoint_suffix
            if endpoint not in endpoints_used:
                endpoints_used.append(endpoint)
            try:
                results.append(post_json(endpoint, payload))
                last_endpoint = endpoint
                endpoint_index = request_index
                break
            except NetworkError:
                if request_index + 1 >= len(urls):
                    raise
                request_index += 1
                endpoint_index = request_index
    return {
        "endpoint": last_endpoint,
        "endpoints_used": endpoints_used,
        "key_source": source,
        "task_id": task_id,
        "results": results,
    }


def download_file(value: dict[str, Any], output: str, operation_id: str, task_id: str | None = None) -> dict[str, Any]:
    payload = request_payload(value)
    urls = query_urls(operation_id, [payload], task_id)
    target = Path(output)
    if target.exists():
        raise UsageError("输出文件已存在，请选择新的文件名")
    key, _ = resolve_api_key()
    if not key:
        raise AuthError("尚未配置 API Key")
    payload["apikey"] = key
    target.parent.mkdir(parents=True, exist_ok=True)
    for index, endpoint in enumerate(urls):
        handle, name = tempfile.mkstemp(prefix=f".{target.name}.", dir=target.parent)
        temporary = Path(name)
        try:
            request = urllib.request.Request(endpoint, data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json", "User-Agent": USER_AGENT}, method="POST")
            with os.fdopen(handle, "wb") as file, open_request(request, 60) as response:
                if "json" in response.headers.get("Content-Type", "").lower():
                    error = parse_json_bytes(read_limited(response), "文件下载")
                    raise MeozError(redact_secret(f"接口未返回文件：{error}", key))
                digest = hashlib.sha256()
                size = 0
                while chunk := response.read(1024 * 1024):
                    file.write(chunk)
                    digest.update(chunk)
                    size += len(chunk)
                file.flush()
                os.fsync(file.fileno())
            if str((payload.get("params") or {}).get("format", "parquet")).lower() == "parquet":
                with temporary.open("rb") as file:
                    head = file.read(4)
                    file.seek(max(0, size - 4))
                    tail = file.read(4)
                if size < 12 or head != b"PAR1" or tail != b"PAR1":
                    raise MeozError("接口未返回完整 Parquet 文件")
            # Exclusive creation prevents a file appearing during download from being overwritten.
            os.link(temporary, target)
            return {"downloaded": True, "path": str(target.resolve()), "endpoint": endpoint,
                "size_bytes": size, "sha256": digest.hexdigest()}
        except urllib.error.HTTPError as exc:
            raise MeozError(f"文件下载 HTTP {exc.code}") from exc
        except FileExistsError as exc:
            raise UsageError("输出文件已存在，请选择新的文件名") from exc
        except (urllib.error.URLError, TimeoutError, ConnectionError, ssl.SSLError) as exc:
            if index + 1 >= len(urls):
                raise NetworkError(redact_secret(f"文件下载连接失败：{exc}", key)) from exc
        finally:
            temporary.unlink(missing_ok=True)
    raise NetworkError("文件下载失败")


def load_request_file(path: str) -> Any:
    value = load_json_file(Path(path), missing=None)
    if value is None:
        raise UsageError(f"请求文件不存在或为空：{path}")
    return value


def status_result() -> dict[str, Any]:
    key, key_source = resolve_api_key()
    state = load_state()
    return {
        "environment": ENVIRONMENT,
        "skill_version": SKILL_VERSION_PATH.read_text(encoding="utf-8").strip() if SKILL_VERSION_PATH.exists() else None,
        "api_key_configured": key is not None,
        "api_key_source": key_source,
        "intraday_urls": list(INTRADAY_API_URLS),
        "history_urls": dict(HISTORY_API_URLS),
        "manifest_url": MANIFEST_URL,
        "history_line": resolve_history_line(),
        "openapi_cached": OPENAPI_PATH.exists(),
        "openapi_path": str(OPENAPI_PATH),
        "last_manifest_check": state.get("last_manifest_check"),
        "openapi_sha256": state.get("openapi_sha256"),
    }


def health_url(api_url: str) -> str:
    return api_url[:-4] + "/health" if api_url.endswith("/api") else api_url.rstrip("/") + "/health"


def test_endpoints(kind: str) -> list[dict[str, Any]]:
    results = []
    urls = [HISTORY_API_URLS[resolve_history_line()]] if kind == "history" else list(INTRADAY_API_URLS)
    for api_url in urls:
        started = time.monotonic()
        try:
            status, _, _ = http_get(health_url(api_url), timeout=5)
            results.append({"endpoint": api_url, "ok": 200 <= status < 300, "status": status, "elapsed_ms": round((time.monotonic() - started) * 1000)})
        except MeozError as exc:
            results.append({"endpoint": api_url, "ok": False, "error": str(exc), "elapsed_ms": round((time.monotonic() - started) * 1000)})
    return results


def current_manifest(*, force: bool = False) -> dict[str, Any]:
    state = load_state()
    manifest, _ = fetch_manifest(state, force=force)
    if manifest is None:
        cached = load_state().get("manifest")
        if not isinstance(cached, dict):
            raise NetworkError("没有可用 Manifest")
        manifest = cached
    return manifest


def skill_update_status() -> dict[str, Any]:
    manifest = current_manifest(force=True)
    return skill_asset_status(manifest, load_state(), include_url=True)


def skill_asset_status(
    manifest: dict[str, Any],
    state: dict[str, Any],
    *,
    include_url: bool = False,
) -> dict[str, Any]:
    asset = manifest_asset(manifest, "skill")
    if asset is None:
        return {"available": False, "published": False, "message": "Manifest 尚未发布 Skill 资产"}
    installed_digest = str(state.get("skill_sha256") or "") or None
    result = {
        "available": (version_number(asset.get("version")) > version_number(SKILL_VERSION_PATH.read_text().strip())
            if version_number(asset.get("version")) and SKILL_VERSION_PATH.exists() and version_number(SKILL_VERSION_PATH.read_text().strip())
            else installed_digest != asset.get("sha256")) or bool(installed_digest and installed_digest != asset.get("sha256")),
        "installed_version": SKILL_VERSION_PATH.read_text().strip() if SKILL_VERSION_PATH.exists() else None,
        "remote_version": asset.get("version"),
        "release_notes": asset.get("release_notes"),
        "published": True,
        "installed_sha256": installed_digest,
        "remote_sha256": asset.get("sha256"),
        "description": asset.get("description"),
    }
    if include_url:
        result["url"] = asset.get("url")
    return result


def safe_zip_members(archive: zipfile.ZipFile) -> list[zipfile.ZipInfo]:
    members = archive.infolist()
    if not members:
        raise NetworkError("Skill 压缩包为空")
    if len(members) > 200 or sum(member.file_size for member in members) > 32 * 1024 * 1024:
        raise NetworkError("Skill 压缩包展开后超过安全限制")
    for member in members:
        path = Path(member.filename.replace("\\", "/"))
        if path.is_absolute() or ".." in path.parts:
            raise NetworkError("Skill 压缩包包含不安全路径")
        mode = member.external_attr >> 16
        if (mode & 0o170000) == 0o120000:
            raise NetworkError("Skill 压缩包不得包含符号链接")
    return members


def find_extracted_skill(root: Path) -> Path:
    direct = root / "SKILL.md"
    nested = root / SKILL_NAME / "SKILL.md"
    candidate = root if direct.exists() else root / SKILL_NAME if nested.exists() else None
    if candidate is None:
        raise NetworkError("Skill 压缩包缺少 SKILL.md")
    text = (candidate / "SKILL.md").read_text(encoding="utf-8")
    if not re.search(rf"(?m)^name:\s*{re.escape(SKILL_NAME)}\s*$", text):
        raise NetworkError(f"Skill 压缩包名称不是 {SKILL_NAME}")
    return candidate


def update_skill() -> dict[str, Any]:
    manifest = current_manifest(force=True)
    asset = manifest_asset(manifest, "skill")
    if asset is None:
        raise UsageError("Manifest 尚未发布 Skill 资产")
    url = str(asset.get("url") or "")
    require_docs_origin(url)
    _, body, _ = http_get(url)
    validate_asset(asset, body)
    parent = SKILL_ROOT.parent
    stage_root = Path(tempfile.mkdtemp(prefix=".meoz-update-", dir=parent))
    backup = parent / f".meoz-backup-{int(time.time())}"
    try:
        archive_path = stage_root / "skill.zip"
        archive_path.write_bytes(body)
        unpacked = stage_root / "unpacked"
        unpacked.mkdir()
        with zipfile.ZipFile(archive_path) as archive:
            safe_zip_members(archive)
            archive.extractall(unpacked)
        candidate = find_extracted_skill(unpacked)
        candidate_version = (candidate / "VERSION").read_text().strip() if (candidate / "VERSION").exists() else None
        if version_number(candidate_version) is None or (asset.get("version") and candidate_version != asset["version"]):
            raise NetworkError("Skill 安装包版本与 Manifest 不一致")
        replacement = stage_root / "replacement"
        shutil.copytree(candidate, replacement)
        os.replace(SKILL_ROOT, backup)
        try:
            os.replace(replacement, SKILL_ROOT)
        except BaseException:
            os.replace(backup, SKILL_ROOT)
            raise
        shutil.rmtree(backup, ignore_errors=True)
        state = load_state()
        state["skill_sha256"] = str(asset.get("sha256") or "")
        save_state(state)
        return {"updated": True, "sha256": asset.get("sha256"), "message": "Skill 已更新，将从下一次调用开始生效"}
    finally:
        shutil.rmtree(stage_root, ignore_errors=True)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="meoz.py")
    subcommands = parser.add_subparsers(dest="command", required=True)
    subcommands.add_parser("status")
    subcommands.add_parser("configure-key")
    history_route_parser = subcommands.add_parser("set-history-line")
    history_route_parser.add_argument("line", choices=("normal", "vip"))
    endpoints_parser = subcommands.add_parser("test-endpoints")
    endpoints_parser.add_argument("--kind", choices=("intraday", "history"), default="intraday")
    sync_parser = subcommands.add_parser("sync")
    sync_parser.add_argument("--force", action="store_true")
    list_parser = subcommands.add_parser("list")
    list_parser.add_argument("--kind", choices=("intraday", "history"))
    search_parser = subcommands.add_parser("search")
    search_parser.add_argument("query")
    search_parser.add_argument("--limit", type=int, default=10)
    show_parser = subcommands.add_parser("show")
    show_parser.add_argument("operation_id")
    query_parser = subcommands.add_parser("query")
    query_parser.add_argument("--operation-id", required=True)
    query_parser.add_argument("--request-file", required=True)
    query_parser.add_argument("--task-id")
    batch_parser = subcommands.add_parser("query-batch")
    batch_parser.add_argument("--operation-id", required=True)
    batch_parser.add_argument("--request-file", required=True)
    batch_parser.add_argument("--task-id")
    download_parser = subcommands.add_parser("download")
    download_parser.add_argument("--operation-id", required=True)
    download_parser.add_argument("--request-file", required=True)
    download_parser.add_argument("--output", required=True)
    download_parser.add_argument("--task-id")
    ticket_parser = subcommands.add_parser("ticket")
    ticket_parser.add_argument("--request-file", required=True)
    ticket_parser.add_argument("--task-id")
    subcommands.add_parser("check-skill-update")
    update_parser = subcommands.add_parser("update-skill")
    update_parser.add_argument("--confirm", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    global LAST_SYNC_RESULT
    LAST_SYNC_RESULT = None
    args = build_parser().parse_args(argv)
    try:
        if args.command in {"list", "search", "show", "query", "query-batch", "download", "ticket"}:
            LAST_SYNC_RESULT = sync_docs()
        if args.command == "status":
            emit(status_result())
        elif args.command == "configure-key":
            configure_key()
            emit({"configured": True, "source": "config"})
        elif args.command == "set-history-line":
            emit(set_history_line(args.line))
        elif args.command == "test-endpoints":
            emit({"kind": args.kind, "results": test_endpoints(args.kind)})
        elif args.command == "sync":
            emit(sync_docs(force=args.force))
        elif args.command == "search":
            emit({"items": search_operations(args.query, max(1, min(args.limit, 50)))})
        elif args.command == "list":
            items = list_operations(args.kind)
            emit({"skill": SKILL_NAME, "count": len(items), "items": items})
        elif args.command == "show":
            emit(show_operation(args.operation_id))
        elif args.command == "query":
            emit(execute_requests([load_request_file(args.request_file)], operation_id=args.operation_id, task_id=args.task_id))
        elif args.command == "query-batch":
            value = load_request_file(args.request_file)
            if not isinstance(value, list) or not value:
                raise UsageError("批量请求文件必须是非空 JSON 数组")
            emit(execute_requests(value, operation_id=args.operation_id, task_id=args.task_id))
        elif args.command == "download":
            emit(download_file(load_request_file(args.request_file), args.output, args.operation_id, args.task_id))
        elif args.command == "ticket":
            emit(
                execute_requests(
                    [ticket_payload(load_request_file(args.request_file))],
                    payload_validator=ticket_payload,
                    endpoint_suffix="/v2/realtime/ws-ticket",
                    task_id=args.task_id,
                )
            )
        elif args.command == "check-skill-update":
            emit(skill_update_status())
        elif args.command == "update-skill":
            if not args.confirm:
                raise UsageError("更新 Skill 必须在用户明确同意后传入 --confirm")
            emit(update_skill())
        return 0
    except MeozError as exc:
        emit({"ok": False, "error": str(exc), "error_type": exc.__class__.__name__})
        return exc.exit_code


if __name__ == "__main__":
    raise SystemExit(main())
