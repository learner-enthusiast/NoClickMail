import "./env";
import assert from "node:assert/strict";
import { test } from "node:test";

test("the chat agent accepts Corsair's real tools", async () => {
  const { default: TenantCorsairAgent } = await import(
    "../../../packages/corsair-agent/corsair-agent"
  );
  const { corsairAgent } = new TenantCorsairAgent("11111111-1111-4111-8111-111111111111") as never as {
    corsairAgent: { tools: { name: string; parameters: { type: string } }[] };
  };
  const tools = corsairAgent.tools;
  assert.ok(tools.some((tool) => tool.name === "run_script"));
  assert.ok(tools.some((tool) => tool.name === "list_events"));
  assert.ok(!tools.some((tool) => tool.name === "corsair_setup"), "chat must not change the setup");
  assert.ok(tools.every((tool) => tool.parameters.type === "object"));
});
