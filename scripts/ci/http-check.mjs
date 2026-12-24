// Fixed loopback destinations of the isolated R2 stack. Do not follow redirects.
import { strict as assert } from "node:assert";
for (const port of [3102, 3100]) {
  const response = await fetch(`http://127.0.0.1:${port}/health/ready`, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200);
  assert.match(
    response.headers.get("x-content-type-options") ?? "",
    /^nosniff(, nosniff)*$/,
  );
  assert.match(
    response.headers.get("content-security-policy") ?? "",
    /object-src 'none'/,
  );
}
