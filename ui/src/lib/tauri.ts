import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  AppConfig,
  BridgeState,
  McpState,
  CliState,
  PtyBacklog,
  PollResult,
  PtyInfo,
  StartServiceResult,
  GitRepoInfo,
  ProjectMeta,
  WorktreeDef,
  DbConnectionDef,
  DbSchema,
  DbQueryOutput,
  DbBrowseRequest,
  DbBrowseOutput,
  DbError,
  DbRowChange,
  DbApplyOutput,
  DbValueSearchSummary,
} from "../types";

// ---------------------------------------------------------------------------
// Project ID detection — derived from window label
// ---------------------------------------------------------------------------

let _projectId: string | null = null;

export function initProjectId(): string | null {
  const label = getCurrentWindow().label;
  if (label.startsWith("project-")) {
    _projectId = label.slice(8);
  }
  return _projectId;
}

export function getProjectId(): string | null {
  return _projectId;
}

export function isScratch(): boolean {
  return !!_projectId && _projectId.startsWith("scratch-");
}

// ---------------------------------------------------------------------------
// Project management commands (no projectId needed)
// ---------------------------------------------------------------------------

export function listProjects(): Promise<ProjectMeta[]> {
  return invoke<ProjectMeta[]>("list_projects");
}

export function createProject(name: string, repoPath?: string): Promise<ProjectMeta> {
  return invoke<ProjectMeta>("create_project", { name, repoPath: repoPath ?? null });
}

export function checkIsGitRepo(path: string): Promise<boolean> {
  return invoke<boolean>("check_is_git_repo", { path });
}

export function writeTextFile(path: string, contents: string): Promise<void> {
  return invoke<void>("write_text_file", { path, contents });
}

export function deleteProject(id: string): Promise<void> {
  return invoke<void>("delete_project", { id });
}

export function renameProject(id: string, name: string): Promise<void> {
  return invoke<void>("rename_project", { id, name });
}

export function cloneProject(sourceId: string, name: string): Promise<ProjectMeta> {
  return invoke<ProjectMeta>("clone_project", { sourceId, name });
}

export function importProject(
  name: string,
  configJson: string,
  repoPath?: string,
): Promise<ProjectMeta> {
  return invoke<ProjectMeta>("import_project", {
    name,
    configJson,
    repoPath: repoPath ?? null,
  });
}

export function openProject(id: string): Promise<void> {
  return invoke<void>("open_project", { id });
}

export function openScratchTerminal(): Promise<void> {
  return invoke<void>("open_scratch_terminal");
}

export function showStartPage(): Promise<void> {
  return invoke<void>("show_start_page");
}

// ---------------------------------------------------------------------------
// Config commands (project-scoped)
// ---------------------------------------------------------------------------

export function getConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_config", { projectId: _projectId });
}

export function saveConfig(config: AppConfig): Promise<void> {
  return invoke<void>("save_config", { projectId: _projectId, config });
}

// ---------------------------------------------------------------------------
// Service commands (project-scoped)
// ---------------------------------------------------------------------------

export function startService(id: string): Promise<StartServiceResult> {
  return invoke<StartServiceResult>("start_service", { projectId: _projectId, id });
}

export function stopService(id: string): Promise<void> {
  return invoke<void>("stop_service", { projectId: _projectId, id });
}

export function poll(): Promise<PollResult> {
  return invoke<PollResult>("poll", { projectId: _projectId });
}

// ---------------------------------------------------------------------------
// PTY commands (project-scoped)
// ---------------------------------------------------------------------------

export function createPty(cols: number, rows: number, cwd?: string): Promise<PtyInfo> {
  return invoke<PtyInfo>("create_pty", { projectId: _projectId, cols, rows, cwd: cwd ?? null });
}

export function writePty(id: string, data: string): Promise<void> {
  return invoke<void>("write_pty", { projectId: _projectId, id, data });
}

export function resizePty(
  id: string,
  cols: number,
  rows: number
): Promise<void> {
  return invoke<void>("resize_pty", { projectId: _projectId, id, cols, rows });
}

export function closePty(id: string): Promise<void> {
  return invoke<void>("close_pty", { projectId: _projectId, id });
}

// ---------------------------------------------------------------------------
// Chat agents (ACP) — the backend is only the pipe; see lib/acpChat.ts
// ---------------------------------------------------------------------------

export function acpStart(chatId: string, cwd: string, agent: string): Promise<void> {
  return invoke<void>("acp_start", { chatId, cwd, agent });
}

/** Run one of the agent's terminal sign-ins; settles when the CLI exits. */
export function acpLogin(chatId: string, cwd: string, agent: string, method: string): Promise<void> {
  return invoke<void>("acp_login", { chatId, cwd, agent, method });
}

export function acpLoginCancel(chatId: string): Promise<void> {
  return invoke<void>("acp_login_cancel", { chatId });
}

export function acpSessionBranches(cwd: string, sessionIds: string[]): Promise<Record<string, string>> {
  return invoke<Record<string, string>>("acp_session_branches", { cwd, sessionIds });
}

export function acpReadImage(path: string): Promise<{ mimeType: string; data: string }> {
  return invoke<{ mimeType: string; data: string }>("acp_read_image", { path });
}

/** A small text file's contents, or null when it should go as a link. */
export function acpReadText(path: string): Promise<string | null> {
  return invoke<string | null>("acp_read_text", { path });
}

/** Undo one of a chat's edits, if the file still holds it exactly. */
export function acpRevertEdit(path: string, oldText: string | null, newText: string): Promise<void> {
  return invoke<void>("acp_revert_edit", { path, oldText, newText });
}

export function acpListFiles(cwd: string): Promise<string[]> {
  return invoke<string[]>("acp_list_files", { cwd });
}

export function acpSend(chatId: string, line: string): Promise<void> {
  return invoke<void>("acp_send", { chatId, line });
}

export function acpStop(chatId: string): Promise<void> {
  return invoke<void>("acp_stop", { chatId });
}

// ---------------------------------------------------------------------------
// Project repo path commands
// ---------------------------------------------------------------------------

export function setRepoPath(id: string, repoPath: string): Promise<void> {
  return invoke<void>("set_repo_path", { id, repoPath });
}

export function getRepoPath(id: string): Promise<string> {
  return invoke<string>("get_repo_path", { id });
}

/** Mirror the "stop services on quit" preference down to the backend, which is
 *  the only side still running when the window close is handled. */
export function setStopServicesOnQuit(enabled: boolean): Promise<void> {
  return invoke<void>("set_stop_services_on_quit", { enabled });
}

// ---------------------------------------------------------------------------
// Claude Code statusLine bridge (global, not project-scoped)
// ---------------------------------------------------------------------------

/** Focusing a pane counts as having seen its agent finish. */
export function clearAgentAttention(ptyId: string): Promise<void> {
  return invoke<void>("clear_agent_attention", { ptyId });
}

/** Asks Claude Code for a fresh plan-usage reading; it shows up on a later poll. */
export function refreshPlanUsage(): Promise<void> {
  return invoke("refresh_plan_usage");
}

export function agentBridgeState(): Promise<BridgeState> {
  return invoke<BridgeState>("agent_bridge_state");
}

export function installAgentBridge(): Promise<BridgeState> {
  return invoke<BridgeState>("install_agent_bridge");
}

export function uninstallAgentBridge(): Promise<BridgeState> {
  return invoke<BridgeState>("uninstall_agent_bridge");
}

// ---------------------------------------------------------------------------
// MCP server (global, not project-scoped)
// ---------------------------------------------------------------------------

export function mcpState(): Promise<McpState> {
  return invoke<McpState>("mcp_state");
}

export function enableMcp(): Promise<McpState> {
  return invoke<McpState>("enable_mcp");
}

export function disableMcp(): Promise<McpState> {
  return invoke<McpState>("disable_mcp");
}

export function cliState(): Promise<CliState> {
  return invoke<CliState>("cli_state");
}

export function installCli(): Promise<CliState> {
  return invoke<CliState>("install_cli");
}

export function uninstallCli(): Promise<CliState> {
  return invoke<CliState>("uninstall_cli");
}

export function ptyBacklog(ptyId: string): Promise<PtyBacklog | null> {
  return invoke<PtyBacklog | null>("pty_backlog", { ptyId });
}

// ---------------------------------------------------------------------------
// Worktree commands
// ---------------------------------------------------------------------------

export function createWorktree(
  projectId: string, branch: string, path: string, baseBranch?: string, replaceStale?: boolean,
): Promise<WorktreeDef> {
  return invoke<WorktreeDef>("create_worktree", { projectId, branch, path, baseBranch, replaceStale });
}

export function getDefaultBranch(projectId: string): Promise<string | null> {
  return invoke<string | null>("get_default_branch", { projectId });
}

export function removeWorktree(projectId: string, worktreeId: string, cleanup: boolean): Promise<void> {
  return invoke<void>("remove_worktree", { projectId, worktreeId, cleanup });
}

export interface BranchEntry {
  /** Local branch name — remote-only branches use the name they'd get locally. */
  name: string;
  /** Set when the branch exists only on a remote, e.g. "origin/na/fix". */
  remoteRef: string | null;
}

export function listBranches(projectId: string): Promise<BranchEntry[]> {
  return invoke<BranchEntry[]>("list_branches", { projectId });
}

export interface ExistingWorktree {
  path: string;
  branch: string | null;
}

export function listExistingWorktrees(projectId: string): Promise<ExistingWorktree[]> {
  return invoke<ExistingWorktree[]>("list_existing_worktrees", { projectId });
}

// ---------------------------------------------------------------------------
// Git commands (unchanged — path-based, not project-scoped)
// ---------------------------------------------------------------------------

export function gitInfo(path: string): Promise<GitRepoInfo> {
  return invoke<GitRepoInfo>("git_info", { path });
}

export function gitFetch(path: string): Promise<void> {
  return invoke<void>("git_fetch", { path });
}

export function gitDiff(path: string, filePath: string, staged: boolean): Promise<string> {
  return invoke<string>("git_diff", { path, filePath, staged });
}

export function gitStage(path: string, filePath: string): Promise<void> {
  return invoke<void>("git_stage", { path, filePath });
}

export function gitStageMany(path: string, filePaths: string[]): Promise<void> {
  return invoke<void>("git_stage_many", { path, filePaths });
}

export function gitStageAll(path: string): Promise<void> {
  return invoke<void>("git_stage_all", { path });
}

export function gitUnstage(path: string, filePath: string): Promise<void> {
  return invoke<void>("git_unstage", { path, filePath });
}

export function gitUnstageMany(path: string, filePaths: string[]): Promise<void> {
  return invoke<void>("git_unstage_many", { path, filePaths });
}

export function gitUnstageAll(path: string): Promise<void> {
  return invoke<void>("git_unstage_all", { path });
}

export function gitDiscard(path: string, filePath: string): Promise<void> {
  return invoke<void>("git_discard", { path, filePath });
}

export function gitPull(path: string): Promise<string> {
  return invoke<string>("git_pull", { path });
}

// ---------------------------------------------------------------------------
// Event listener helper
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Databases
// ---------------------------------------------------------------------------

/** Database commands reject with a DbError; anything else becomes one. */
export function toDbError(e: unknown): DbError {
  if (e && typeof e === "object" && "message" in e) return e as DbError;
  return { message: String(e), detail: null, hint: null, position: null, cancelled: false };
}

export function dbTest(connection: DbConnectionDef, password: string | null, worktreeId: string | null): Promise<string> {
  return invoke<string>("db_test", { projectId: _projectId, connection, password, worktreeId });
}

export function dbHasPassword(connId: string): Promise<boolean> {
  return invoke<boolean>("db_has_password", { projectId: _projectId, connId });
}

export function dbSetPassword(connId: string, password: string | null): Promise<void> {
  return invoke<void>("db_set_password", { projectId: _projectId, connId, password });
}

export function dbDisconnect(connId: string, remove = false): Promise<void> {
  return invoke<void>("db_disconnect", { projectId: _projectId, connId, remove });
}

/** The server's other databases (Postgres), and which one the URL names. */
export function dbListDatabases(connId: string, worktreeId: string | null): Promise<{ home: string; databases: { name: string; size: string | null }[] }> {
  return invoke("db_list_databases", { projectId: _projectId, connId, worktreeId });
}

export function dbSchema(connId: string, worktreeId: string | null, database: string | null, refresh = false): Promise<DbSchema> {
  return invoke<DbSchema>("db_schema", { projectId: _projectId, connId, worktreeId, database, refresh });
}

export function dbQuery(connId: string, worktreeId: string | null, database: string | null, sql: string, maxRows?: number): Promise<DbQueryOutput> {
  return invoke<DbQueryOutput>("db_query", { projectId: _projectId, connId, worktreeId, database, sql, maxRows: maxRows ?? null });
}

export function dbBrowse(connId: string, worktreeId: string | null, database: string | null, request: DbBrowseRequest): Promise<DbBrowseOutput> {
  return invoke<DbBrowseOutput>("db_browse", { projectId: _projectId, connId, worktreeId, database, request });
}

export function dbApply(
  connId: string,
  worktreeId: string | null,
  database: string | null,
  namespace: string,
  table: string,
  changes: DbRowChange[],
  dryRun = false
): Promise<DbApplyOutput> {
  return invoke<DbApplyOutput>("db_apply", { projectId: _projectId, connId, worktreeId, database, namespace, table, changes, dryRun });
}

export function dbSearchValues(
  connId: string,
  worktreeId: string | null,
  database: string | null,
  searchId: string,
  query: string,
  exact: boolean,
  skipLarge: boolean
): Promise<DbValueSearchSummary> {
  return invoke<DbValueSearchSummary>("db_search_values", { projectId: _projectId, connId, worktreeId, database, searchId, query, exact, skipLarge });
}

export function dbCancelValueSearch(connId: string, worktreeId: string | null, database: string | null, searchId: string): Promise<void> {
  return invoke<void>("db_cancel_value_search", { projectId: _projectId, connId, worktreeId, database, searchId });
}

export function dbCancel(connId: string, worktreeId: string | null, database: string | null): Promise<void> {
  return invoke<void>("db_cancel", { projectId: _projectId, connId, worktreeId, database });
}

export function tauriListen<T>(
  event: string,
  callback: (payload: T) => void
): Promise<UnlistenFn> {
  return listen<T>(event, (e) => callback(e.payload));
}

export interface DebugLogEvent {
  category: string;
  kind: "action" | "cmd" | "stdout" | "stderr" | "info" | "error";
  text: string;
}

export function onDebugLog(
  callback: (payload: DebugLogEvent) => void
): Promise<UnlistenFn> {
  return tauriListen<DebugLogEvent>("debug-log", callback);
}
