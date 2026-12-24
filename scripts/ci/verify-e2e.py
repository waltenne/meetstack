"""Check R2 JUnit coverage without publishing traces or browser state."""
import json
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree

report = ElementTree.parse(sys.argv[1]).getroot()
expected = {
    path.removeprefix("e2e/")
    for path in subprocess.check_output(
        ["git", "ls-files", "-z", "e2e/*.spec.ts"], text=True
    ).split("\0")
    if path and not path.endswith(("-evidence.spec.ts", "-screenshots.spec.ts"))
}
conditional = {
    "live-presentations/iframe-security.spec.ts",
    "live-presentations/slidev-confirmed-navigation.spec.ts",
    "live-presentations/slidev-title-discovery-and-welcome.spec.ts",
}
covered = set()
skips = {}
passed = 0
for case in report.iter("testcase"):
    name = case.get("classname")
    covered.add(name)
    if case.find("failure") is not None or case.find("error") is not None:
        sys.exit("Failed Playwright case")
    if case.find("skipped") is None:
        passed += 1
    elif name in conditional and not Path("artifacts/slidev-qa/fixture/fixture.meetstack.zip").exists():
        skips[name] = skips.get(name, 0) + 1
    else:
        sys.exit("Unexpected Playwright skip")
if not passed or expected != covered:
    sys.exit("Incomplete Playwright suite inventory")
print(json.dumps({"passed": passed, "missing_slidev_fixture": skips}))
