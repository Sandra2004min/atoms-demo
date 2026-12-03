import type { Project } from "./types";

const KEY = "atoms-workspace-v1";
export function loadWorkspace(): { projects: Project[]; activeId: string } {
  const raw = localStorage.getItem(KEY);
  if (!raw) return { projects: [], activeId: "" };
  const data = JSON.parse(raw);
  if (
    data.schema !== 1 ||
    !Array.isArray(data.projects) ||
    !data.projects.every(isProject)
  ) {
    throw new Error(
      "项目记录无法读取，请先导出浏览器存储中的 atoms-workspace-v1 数据后再重置。",
    );
  }
  return {
    projects: data.projects,
    activeId: typeof data.activeId === "string" ? data.activeId : "",
  };
}

function isProject(value: Project): boolean {
  return Boolean(
    value &&
      typeof value.id === "string" &&
      typeof value.name === "string" &&
      Array.isArray(value.messages) &&
      value.messages.every(
        (m) =>
          typeof m.id === "string" &&
          ["user", "assistant"].includes(m.role) &&
          typeof m.text === "string",
      ) &&
      Array.isArray(value.versions) &&
      value.versions.every(
        (v) =>
          typeof v.id === "string" &&
          typeof v.code === "string" &&
          typeof v.prompt === "string" &&
          Array.isArray(v.plan) &&
          v.plan.every((p) => typeof p === "string"),
      ) &&
      typeof value.activeVersionId === "string" &&
      value.appData &&
      typeof value.appData === "object" &&
      !Array.isArray(value.appData) &&
      Object.values(value.appData).every((v) => typeof v === "string"),
  );
}

export function saveWorkspace(projects: Project[], activeId: string) {
  localStorage.setItem(KEY, JSON.stringify({ schema: 1, projects, activeId }));
}
