"""AC-3852/3853 in the Python SDK (goes through the CLI): writes the same reports as the Node
tests to reports-out/python/ so scripts/compare-languages.js can compare the shape, and runs the
shared validator on them.

Run from sdk-tests/ (so the SDK finds accessflow.config.json):
    pytest python/ --base-url "$BASE_URL"
"""
import json
import os
import subprocess
from pathlib import Path

import pytest
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
OUT = ROOT / "reports-out" / "python"
REMEDIATION = os.environ.get("REMEDIATION", "on") != "off"

pytestmark = pytest.mark.skipif(not os.environ.get("ACCESSFLOW_SDK_API_KEY"), reason="ACCESSFLOW_SDK_API_KEY is not set")

PAGES = [
    "/emptyLinksFailures.html",
    "/fieldLabelFailures.html",
    "/decorativeContentFailures.html",
    "/sdk-tests/fixtures/fix-types.html",
    "/sdk-tests/fixtures/large-elements.html",
    "/sdk-tests/fixtures/escaping.html",
]


def validate(path: Path) -> list:
    # Reuse the JS validator so Node and Python are checked by the same rules.
    code = (
        "const {validateReport}=require('./lib/validate-report');"
        f"const r=require({json.dumps(str(path))});"
        f"console.log(JSON.stringify(validateReport(r,{{remediation:{'true' if REMEDIATION else 'false'}}})))"
    )
    out = subprocess.run(["node", "-e", code], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


@pytest.mark.parametrize("url", PAGES)
def test_report_schema(page, base_url, url):
    from accessflow_sdk import AccessFlowSDK

    sdk = AccessFlowSDK(page)
    page.goto((base_url or os.environ.get("BASE_URL", "https://adizimhi.github.io")) + url)
    report = sdk.generate_report(sdk.audit())

    OUT.mkdir(parents=True, exist_ok=True)
    name = Path(url).stem + ("" if REMEDIATION else ".no-remediation")
    target = OUT / f"{name}.json"
    target.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    problems = validate(target)
    assert problems == [], "\n".join(problems[:20])
