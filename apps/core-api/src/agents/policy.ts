export type AgentPolicy = {
  status: "disabled" | "active" | "suspended" | "retired";
  organizationId: string;
  projectId: string | null;
  allowedTools: string[];
  allowedActions: string[];
  maxTaskSeconds: number;
};

export type AgentTaskRequest = {
  organizationId: string;
  projectId: string | null;
  requestedTools: string[];
  requestedActions: string[];
  requestedDurationSeconds: number;
};

export type AgentPolicyDecision =
  | { allowed: true; requiresApproval: boolean; restrictedActions: string[] }
  | { allowed: false; reason: "agent_inactive" | "organization_scope_mismatch" | "project_scope_mismatch" | "tool_not_allowed" | "action_not_allowed" | "task_duration_exceeded" };

const RESTRICTED_ACTIONS = new Set([
  "external_payment",
  "send_external_message",
  "publish_content",
  "delete_data",
  "change_access_control",
  "production_deploy"
]);

export function evaluateAgentTask(
  agent: AgentPolicy,
  task: AgentTaskRequest
): AgentPolicyDecision {
  if (agent.status !== "active") return { allowed: false, reason: "agent_inactive" };
  if (agent.organizationId !== task.organizationId) {
    return { allowed: false, reason: "organization_scope_mismatch" };
  }
  if (agent.projectId !== null && agent.projectId !== task.projectId) {
    return { allowed: false, reason: "project_scope_mismatch" };
  }
  if (task.requestedTools.some(tool => !agent.allowedTools.includes(tool))) {
    return { allowed: false, reason: "tool_not_allowed" };
  }
  if (task.requestedActions.some(action => !agent.allowedActions.includes(action))) {
    return { allowed: false, reason: "action_not_allowed" };
  }
  if (task.requestedDurationSeconds < 1 ||
      task.requestedDurationSeconds > agent.maxTaskSeconds) {
    return { allowed: false, reason: "task_duration_exceeded" };
  }
  const restrictedActions = task.requestedActions.filter(action => RESTRICTED_ACTIONS.has(action));
  return { allowed: true, requiresApproval: restrictedActions.length > 0, restrictedActions };
}

export function assertApprovedForExecution(
  requiresApproval: boolean,
  approvalStatus: string | null
): boolean {
  return !requiresApproval || approvalStatus === "approved";
}
