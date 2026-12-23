import { describe, expect, it } from "vitest";
import { assertApprovedForExecution, evaluateAgentTask } from "../src/agents/policy.js";

const agent = {
  status: "active" as const,
  organizationId: "org-a",
  projectId: "project-a",
  allowedTools: ["read_documents", "summarize"],
  allowedActions: ["read", "summarize", "send_external_message"],
  maxTaskSeconds: 300
};

describe("AI agent task governance", () => {
  it("allows tasks inside organization, project, tool and time scope", () => {
    expect(evaluateAgentTask(agent, {
      organizationId: "org-a", projectId: "project-a",
      requestedTools: ["read_documents"], requestedActions: ["read"],
      requestedDurationSeconds: 120
    })).toEqual({ allowed: true, requiresApproval: false, restrictedActions: [] });
  });

  it("denies cross-organization and cross-project tasks", () => {
    expect(evaluateAgentTask(agent, {
      organizationId: "org-b", projectId: "project-a",
      requestedTools: [], requestedActions: [], requestedDurationSeconds: 30
    })).toMatchObject({ allowed: false, reason: "organization_scope_mismatch" });
    expect(evaluateAgentTask(agent, {
      organizationId: "org-a", projectId: "project-b",
      requestedTools: [], requestedActions: [], requestedDurationSeconds: 30
    })).toMatchObject({ allowed: false, reason: "project_scope_mismatch" });
  });

  it("denies tools, actions and durations outside the agent policy", () => {
    for (const request of [
      { requestedTools: ["admin"], requestedActions: ["read"], requestedDurationSeconds: 30 },
      { requestedTools: [], requestedActions: ["delete_data"], requestedDurationSeconds: 30 },
      { requestedTools: [], requestedActions: ["read"], requestedDurationSeconds: 301 }
    ]) {
      expect(evaluateAgentTask(agent, {
        organizationId: "org-a", projectId: "project-a", ...request
      })).toMatchObject({ allowed: false });
    }
  });

  it("requires approval before restricted actions can execute", () => {
    const decision = evaluateAgentTask(agent, {
      organizationId: "org-a", projectId: "project-a",
      requestedTools: [], requestedActions: ["send_external_message"],
      requestedDurationSeconds: 30
    });
    expect(decision).toMatchObject({
      allowed: true, requiresApproval: true,
      restrictedActions: ["send_external_message"]
    });
    expect(assertApprovedForExecution(true, "pending")).toBe(false);
    expect(assertApprovedForExecution(true, "approved")).toBe(true);
    expect(assertApprovedForExecution(false, null)).toBe(true);
  });

  it("rejects disabled agents", () => {
    expect(evaluateAgentTask({ ...agent, status: "disabled" }, {
      organizationId: "org-a", projectId: "project-a",
      requestedTools: [], requestedActions: [], requestedDurationSeconds: 1
    })).toMatchObject({ allowed: false, reason: "agent_inactive" });
  });
});
