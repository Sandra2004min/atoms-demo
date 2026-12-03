export type Message = { id: string; role: "user" | "assistant"; text: string };
export type Version = {
  id: string;
  createdAt: string;
  code: string;
  prompt: string;
  plan: string[];
};
export type Project = {
  id: string;
  name: string;
  updatedAt: string;
  messages: Message[];
  versions: Version[];
  activeVersionId: string;
  appData: Record<string, string>;
};
export type AgentEvent =
  | { type: "stage"; stage: "plan" | "build" | "check"; text: string }
  | { type: "plan"; items: string[] }
  | { type: "result"; code: string; plan: string[] }
  | { type: "error"; message: string };

export function newProject(name = "未命名应用"): Project {
  return {
    id: crypto.randomUUID(),
    name,
    updatedAt: new Date().toISOString(),
    messages: [],
    versions: [],
    activeVersionId: "",
    appData: {},
  };
}
